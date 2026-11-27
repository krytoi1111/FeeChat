import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

type PushType = "message" | "call";

interface ConversationRow {
  id: string;
  user1_id: string;
  user2_id: string;
}

interface PushSubscriptionRow {
  endpoint: string;
  p256dh: string;
  auth: string;
}

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return jsonResponse({ error: "Unauthorized." }, 401);

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
    const token = authHeader.replace(/^Bearer\s+/i, "");
    const { data: userData } = await supabase.auth.getUser(token);
    const senderId = userData.user?.id;
    if (!senderId) return jsonResponse({ error: "Unauthorized." }, 401);

    if (req.method === "GET") {
      const publicKey = Deno.env.get("VAPID_PUBLIC_KEY");
      if (!publicKey) return jsonResponse({ error: "Push delivery is not configured." }, 503);
      return jsonResponse({ publicKey });
    }
    if (req.method !== "POST") return jsonResponse({ error: "Method not allowed." }, 405);

    const body = await req.json() as {
      type?: PushType;
      conversationId?: string;
      messageId?: string;
    };
    const type = body.type;
    const conversationId = body.conversationId;
    if ((type !== "message" && type !== "call") || !conversationId) {
      return jsonResponse({ error: "Invalid notification request." }, 400);
    }

    const { data: conversation } = await supabase
      .from("conversations")
      .select("id, user1_id, user2_id")
      .eq("id", conversationId)
      .or(`user1_id.eq.${senderId},user2_id.eq.${senderId}`)
      .maybeSingle();
    const conv = conversation as ConversationRow | null;
    if (!conv) return jsonResponse({ error: "Conversation not found." }, 404);

    const recipientId = conv.user1_id === senderId ? conv.user2_id : conv.user1_id;
    const { data: sender } = await supabase
      .from("profiles")
      .select("username")
      .eq("id", senderId)
      .maybeSingle();
    const username = (sender as { username?: string } | null)?.username ?? "Пользователь";

    let notification: { title: string; body: string; tag: string; data: Record<string, string>; actions?: { action: string; title: string }[] };
    if (type === "message") {
      if (!body.messageId) return jsonResponse({ error: "Message is required." }, 400);
      const { data: message } = await supabase
        .from("messages")
        .select("id, conversation_id, sender_id, content")
        .eq("id", body.messageId)
        .eq("conversation_id", conversationId)
        .eq("sender_id", senderId)
        .maybeSingle();
      if (!message) return jsonResponse({ error: "Message not found." }, 404);
      const content = String(message.content ?? "").trim() || "Новое сообщение";
      notification = {
        title: "FeeChat",
        body: `@${username}: ${content.slice(0, 180)}`,
        tag: `message-${message.id}`,
        data: { url: `/#/chat/${conversationId}` },
      };
    } else {
      notification = {
        title: "Входящий вызов — FeeChat",
        body: `@${username} звонит вам`,
        tag: `call-${conversationId}`,
        data: { type: "call", conversationId },
        actions: [
          { action: "accept", title: "Принять" },
          { action: "decline", title: "Отклонить" },
        ],
      };
    }

    const publicKey = Deno.env.get("VAPID_PUBLIC_KEY");
    const privateKey = Deno.env.get("VAPID_PRIVATE_KEY");
    const subject = Deno.env.get("VAPID_SUBJECT") || "mailto:notifications@feechat.app";
    if (!publicKey || !privateKey) return jsonResponse({ error: "Push delivery is not configured." }, 503);

    webpush.setVapidDetails(subject, publicKey, privateKey);
    const { data: subscriptions } = await supabase
      .from("push_subscriptions")
      .select("endpoint, p256dh, auth")
      .eq("user_id", recipientId);

    const rows = (subscriptions ?? []) as PushSubscriptionRow[];
    const results = await Promise.allSettled(rows.map((subscription) => webpush.sendNotification(
      {
        endpoint: subscription.endpoint,
        keys: { p256dh: subscription.p256dh, auth: subscription.auth },
      },
      JSON.stringify(notification),
    )));

    const expiredEndpoints = rows
      .filter((_, index) => results[index].status === "rejected" && [404, 410].includes(Number((results[index] as PromiseRejectedResult).reason?.statusCode)))
      .map((subscription) => subscription.endpoint);
    if (expiredEndpoints.length > 0) {
      await supabase.from("push_subscriptions").delete().in("endpoint", expiredEndpoints);
    }

    const sent = results.filter((result) => result.status === "fulfilled").length;
    return jsonResponse({ success: true, sent });
  } catch {
    return jsonResponse({ error: "Could not deliver notification." }, 500);
  }
});
