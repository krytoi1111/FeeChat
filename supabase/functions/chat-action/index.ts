// Chat action edge function — handles conversations, messages, replies, reactions, photos, story replies, delivery receipts
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const MESSAGE_SELECT = `
  id, content, sender_id, read, created_at, delivered_at, shared_post_id, reply_to_id, image_url, image_urls, audio_url, audio_duration, story_reply_to_id,
  sender:profiles!messages_sender_id_fkey(id, username, display_name, avatar_url, frame_style, badges),
  story_reply:stories!messages_story_reply_to_id_fkey(id, type, media_url, text_content, bg_color, text_color, expires_at, created_at)
`;

async function requestPushNotification(
  authHeader: string,
  payload: { type: "message"; conversationId: string; messageId: string },
): Promise<void> {
  try {
    await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/push-notify`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: authHeader },
      body: JSON.stringify(payload),
    });
  } catch {
    // Message delivery must not fail because a push provider is unavailable.
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // Verify the caller's session
    const token = authHeader.replace("Bearer ", "");
    const { data: userData } = await supabase.auth.getUser(token);
    if (!userData?.user) {
      return new Response(JSON.stringify({ error: "Unauthorized." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const senderId = userData.user.id;
    const body = await req.json();
    const { action } = body;

    // ============================================================
    // CREATE CONVERSATION — checks recipient's privacy settings
    // ============================================================
    if (action === "create_conversation") {
      const recipientUsername = body.recipientUsername as string;
      if (!recipientUsername) {
        return new Response(JSON.stringify({ error: "Recipient username is required." }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Find the recipient
      const { data: recipient, error: recipientError } = await supabase
        .from("profiles")
        .select("id, username, display_name, avatar_url, frame_style, is_private, dm_permission, banned")
        .eq("username", recipientUsername.toLowerCase().trim())
        .maybeSingle();

      if (recipientError || !recipient) {
        return new Response(JSON.stringify({ error: "User not found." }), {
          status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (recipient.banned) {
        return new Response(JSON.stringify({ error: "This user is banned and cannot receive messages." }), {
          status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (recipient.id === senderId) {
        return new Response(JSON.stringify({ error: "You cannot start a conversation with yourself." }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Check if conversation already exists
      const { data: existing } = await supabase
        .from("conversations")
        .select("id")
        .or(`and(user1_id.eq.${senderId},user2_id.eq.${recipient.id}),and(user1_id.eq.${recipient.id},user2_id.eq.${senderId})`)
        .maybeSingle();

      if (existing) {
        return new Response(JSON.stringify({ success: true, conversationId: existing.id, existing: true }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Check privacy: can the sender start a conversation with this recipient?
      const { data: canMessage, error: canMsgError } = await supabase
        .rpc("can_message_user", { p_sender_id: senderId, p_recipient_id: recipient.id });

      if (canMsgError || !canMessage) {
        const dmPerm = recipient.dm_permission;
        let errorMsg = "This user does not accept new conversations.";
        if (dmPerm === "nobody") {
          errorMsg = "This user does not accept messages from anyone.";
        } else if (dmPerm === "friends") {
          errorMsg = "This user only accepts messages from friends.";
        } else if (dmPerm === "selected") {
          errorMsg = "This user only accepts messages from selected friends.";
        }
        return new Response(JSON.stringify({ error: errorMsg }), {
          status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Create the conversation
      const { data: conv, error: convError } = await supabase
        .from("conversations")
        .insert({ user1_id: senderId, user2_id: recipient.id })
        .select("id")
        .single();

      if (convError) {
        const { data: retry } = await supabase
          .from("conversations")
          .select("id")
          .or(`and(user1_id.eq.${senderId},user2_id.eq.${recipient.id}),and(user1_id.eq.${recipient.id},user2_id.eq.${senderId})`)
          .maybeSingle();
        if (retry) {
          return new Response(JSON.stringify({ success: true, conversationId: retry.id, existing: true }), {
            status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        return new Response(JSON.stringify({ error: "Failed to create conversation." }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify({ success: true, conversationId: conv.id, existing: false }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ============================================================
    // SEND FIRST MESSAGE — creates conversation + first message
    // ============================================================
    if (action === "send_first_message") {
      const recipientUsername = body.recipientUsername as string;
      const content = body.content as string;
      const sharedPostId = body.sharedPostId as string | undefined;
      const replyToId = body.replyToId as string | undefined;
      const imageUrl = body.imageUrl as string | undefined;
      const audioUrl = body.audioUrl as string | undefined;
      const audioDuration = body.audioDuration as number | undefined;
      const storyReplyToId = body.storyReplyToId as string | undefined;
      const imageUrls = body.imageUrls as string[] | undefined;
      if (!recipientUsername || (!content?.trim() && !sharedPostId && !imageUrl && !audioUrl && !imageUrls?.length)) {
        return new Response(JSON.stringify({ error: "Recipient username and content, shared post, image, or audio are required." }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Find the recipient
      const { data: recipient, error: recipientError } = await supabase
        .from("profiles")
        .select("id, username, display_name, avatar_url, frame_style, is_private, dm_permission, banned")
        .eq("username", recipientUsername.toLowerCase().trim())
        .maybeSingle();

      if (recipientError || !recipient) {
        return new Response(JSON.stringify({ error: "User not found." }), {
          status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (recipient.banned) {
        return new Response(JSON.stringify({ error: "This user is banned and cannot receive messages." }), {
          status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (recipient.id === senderId) {
        return new Response(JSON.stringify({ error: "You cannot start a conversation with yourself." }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Check if either user has blocked the other
      const { data: blockExists } = await supabase
        .from("user_blocks")
        .select("blocker_id")
        .or(`and(blocker_id.eq.${senderId},blocked_id.eq.${recipient.id}),and(blocker_id.eq.${recipient.id},blocked_id.eq.${senderId})`)
        .maybeSingle();
      if (blockExists) {
        return new Response(JSON.stringify({ error: "Blocking prevents this message." }), {
          status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Check if conversation already exists
      const { data: existing } = await supabase
        .from("conversations")
        .select("id")
        .or(`and(user1_id.eq.${senderId},user2_id.eq.${recipient.id}),and(user1_id.eq.${recipient.id},user2_id.eq.${senderId})`)
        .maybeSingle();

      let conversationId: string;

      if (existing) {
        conversationId = existing.id;
      } else {
        // Check privacy
        const { data: canMessage, error: canMsgError } = await supabase
          .rpc("can_message_user", { p_sender_id: senderId, p_recipient_id: recipient.id });

        if (canMsgError || !canMessage) {
          const dmPerm = recipient.dm_permission;
          let errorMsg = "This user does not accept new conversations.";
          if (dmPerm === "nobody") {
            errorMsg = "This user does not accept messages from anyone.";
          } else if (dmPerm === "friends") {
            errorMsg = "This user only accepts messages from friends.";
          } else if (dmPerm === "selected") {
            errorMsg = "This user only accepts messages from selected friends.";
          }
          return new Response(JSON.stringify({ error: errorMsg }), {
            status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        // Create the conversation
        const { data: conv, error: convError } = await supabase
          .from("conversations")
          .insert({ user1_id: senderId, user2_id: recipient.id })
          .select("id")
          .single();

        if (convError) {
          const { data: retry } = await supabase
            .from("conversations")
            .select("id")
            .or(`and(user1_id.eq.${senderId},user2_id.eq.${recipient.id}),and(user1_id.eq.${recipient.id},user2_id.eq.${senderId})`)
            .maybeSingle();
          if (retry) {
            conversationId = retry.id;
          } else {
            return new Response(JSON.stringify({ error: "Failed to create conversation." }), {
              status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
          }
        } else {
          conversationId = conv.id;
        }
      }

      // Insert the message
      const insertData: Record<string, unknown> = {
        conversation_id: conversationId,
        sender_id: senderId,
        content: content?.trim() || "",
      };
      if (sharedPostId) insertData.shared_post_id = sharedPostId;
      if (replyToId) insertData.reply_to_id = replyToId;
      if (imageUrl) insertData.image_url = imageUrl;
      if (audioUrl) insertData.audio_url = audioUrl;
      if (audioDuration !== undefined) insertData.audio_duration = audioDuration;
      if (storyReplyToId) insertData.story_reply_to_id = storyReplyToId;
      if (imageUrls && imageUrls.length > 0) insertData.image_urls = imageUrls;

      const { data: msg, error: msgError } = await supabase
        .from("messages")
        .insert(insertData)
        .select(MESSAGE_SELECT)
        .single();

      if (msgError) {
        return new Response(JSON.stringify({ error: "Failed to send message." }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Update conversation's last_message_at and reset recipient's deleted flag
      const recipientIsUser1First = senderId !== recipient.id;
      const firstResetData: Record<string, unknown> = { last_message_at: new Date().toISOString() };
      if (recipientIsUser1First) firstResetData.deleted_for_user1 = false;
      else firstResetData.deleted_for_user2 = false;
      await supabase
        .from("conversations")
        .update(firstResetData)
        .eq("id", conversationId);
      await requestPushNotification(authHeader, { type: "message", conversationId, messageId: msg.id as string });

      return new Response(JSON.stringify({ success: true, conversationId, message: msg }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ============================================================
    // GET CONVERSATIONS — list all conversations for the user
    // ============================================================
    if (action === "get_conversations") {
      const { data: convs, error: convError } = await supabase
        .from("conversations")
        .select(`
          id, last_message_at, created_at, deleted_for_user1, deleted_for_user2,
          user1:profiles!conversations_user1_id_fkey(id, username, display_name, avatar_url, frame_style, is_private, banned),
          user2:profiles!conversations_user2_id_fkey(id, username, display_name, avatar_url, frame_style, is_private, banned)
        `)
        .or(`user1_id.eq.${senderId},user2_id.eq.${senderId}`)
        .order("last_message_at", { ascending: false });

      if (convError) {
        return new Response(JSON.stringify({ error: "Failed to load conversations." }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Filter out conversations the current user has deleted
      const visibleConvs = (convs || []).filter((conv: Record<string, unknown>) => {
        const isUser1 = (conv.user1 as { id: string }).id === senderId;
        return isUser1 ? !conv.deleted_for_user1 : !conv.deleted_for_user2;
      });

      // For each conversation, get the last message and unread count
      const enriched = await Promise.all(visibleConvs.map(async (conv: Record<string, unknown>) => {
        const convId = conv.id as string;
        const user1 = conv.user1 as Record<string, unknown>;
        const user2 = conv.user2 as Record<string, unknown>;
        const otherUser = (user1 as { id: string }).id === senderId ? user2 : user1;

        const { data: lastMsg } = await supabase
          .from("messages")
          .select("content, created_at, sender_id, image_url")
          .eq("conversation_id", convId)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        const { count: unreadCount } = await supabase
          .from("messages")
          .select("*", { count: "exact", head: true })
          .eq("conversation_id", convId)
          .eq("read", false)
          .neq("sender_id", senderId);

        return {
          id: convId,
          other_user: otherUser,
          last_message: lastMsg || null,
          unread_count: unreadCount ?? 0,
          last_message_at: conv.last_message_at,
          created_at: conv.created_at,
        };
      }));

      return new Response(JSON.stringify({ success: true, conversations: enriched }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ============================================================
    // GET MESSAGES — get all messages in a conversation
    // ============================================================
    if (action === "get_messages") {
      const conversationId = body.conversationId as string;
      if (!conversationId) {
        return new Response(JSON.stringify({ error: "Conversation ID is required." }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Verify the user is a participant
      const { data: conv } = await supabase
        .from("conversations")
        .select("id, user1_id, user2_id, deleted_for_user1, deleted_for_user2")
        .eq("id", conversationId)
        .or(`user1_id.eq.${senderId},user2_id.eq.${senderId}`)
        .maybeSingle();

      if (!conv) {
        return new Response(JSON.stringify({ error: "Conversation not found." }), {
          status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // If the user deleted this conversation, don't show messages
      const convRecord = conv as Record<string, unknown>;
      const isUser1Deleted = convRecord.deleted_for_user1 === true && convRecord.user1_id === senderId;
      const isUser2Deleted = convRecord.deleted_for_user2 === true && convRecord.user2_id === senderId;
      if (isUser1Deleted || isUser2Deleted) {
        return new Response(JSON.stringify({ error: "Conversation not found." }), {
          status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: messages, error: msgError } = await supabase
        .from("messages")
        .select(MESSAGE_SELECT)
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: true });

      if (msgError) {
        return new Response(JSON.stringify({ error: "Failed to load messages." }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Fetch reply_to data for messages that have reply_to_id
      const replyIds = (messages || [])
        .map((m: Record<string, unknown>) => m.reply_to_id as string | null)
        .filter(Boolean) as string[];

      let replyMap: Record<string, Record<string, unknown>> = {};
      if (replyIds.length > 0) {
        const { data: replyMsgs } = await supabase
          .from("messages")
          .select(MESSAGE_SELECT)
          .in("id", [...new Set(replyIds)]);
        for (const rm of (replyMsgs || []) as Record<string, unknown>[]) {
          replyMap[rm.id as string] = rm;
        }
      }

      // Fetch reactions for all messages
      const messageIds = (messages || []).map((m: Record<string, unknown>) => m.id as string);
      let reactionsMap: Record<string, unknown[]> = {};
      if (messageIds.length > 0) {
        const { data: reactions } = await supabase
          .from("message_reactions")
          .select("message_id, user_id, emoji, created_at")
          .in("message_id", messageIds);
        for (const r of (reactions || []) as Record<string, unknown>[]) {
          const mid = r.message_id as string;
          if (!reactionsMap[mid]) reactionsMap[mid] = [];
          reactionsMap[mid].push(r);
        }
      }

      // Attach reply_to and reactions to each message
      const enrichedMessages = (messages || []).map((m: Record<string, unknown>) => {
        const replyToId = m.reply_to_id as string | null;
        if (replyToId && replyMap[replyToId]) {
          m.reply_to = replyMap[replyToId];
        } else {
          m.reply_to = null;
        }
        m.reactions = reactionsMap[m.id as string] || [];
        return m;
      });

      // Mark messages from the other user as read
      await supabase
        .from("messages")
        .update({ read: true })
        .eq("conversation_id", conversationId)
        .neq("sender_id", senderId)
        .eq("read", false);

      return new Response(JSON.stringify({ success: true, messages: enrichedMessages }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ============================================================
    // SEND MESSAGE — send a message in a conversation
    // ============================================================
    if (action === "send_message") {
      const conversationId = body.conversationId as string;
      const content = body.content as string;
      const sharedPostId = body.sharedPostId as string | undefined;
      const replyToId = body.replyToId as string | undefined;
      const imageUrl = body.imageUrl as string | undefined;
      const audioUrl = body.audioUrl as string | undefined;
      const audioDuration = body.audioDuration as number | undefined;
      const storyReplyToId = body.storyReplyToId as string | undefined;
      const imageUrls = body.imageUrls as string[] | undefined;
      if (!conversationId || (!content?.trim() && !sharedPostId && !imageUrl && !audioUrl && !imageUrls?.length)) {
        return new Response(JSON.stringify({ error: "Conversation ID and content, shared post, image, or audio are required." }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Verify the user is a participant
      const { data: conv } = await supabase
        .from("conversations")
        .select("id, user1_id, user2_id")
        .eq("id", conversationId)
        .or(`user1_id.eq.${senderId},user2_id.eq.${senderId}`)
        .maybeSingle();

      if (!conv) {
        return new Response(JSON.stringify({ error: "Conversation not found." }), {
          status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Check if either user has blocked the other
      const recipientId = conv.user1_id === senderId ? conv.user2_id : conv.user1_id;
      const { data: blockExists } = await supabase
        .from("user_blocks")
        .select("blocker_id")
        .or(`and(blocker_id.eq.${senderId},blocked_id.eq.${recipientId}),and(blocker_id.eq.${recipientId},blocked_id.eq.${senderId})`)
        .maybeSingle();
      if (blockExists) {
        return new Response(JSON.stringify({ error: "Blocking prevents this message." }), {
          status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // If replyToId is provided, verify it belongs to the same conversation
      if (replyToId) {
        const { data: replyMsg } = await supabase
          .from("messages")
          .select("id, conversation_id")
          .eq("id", replyToId)
          .eq("conversation_id", conversationId)
          .maybeSingle();
        if (!replyMsg) {
          return new Response(JSON.stringify({ error: "Reply target message not found in this conversation." }), {
            status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }

      const insertData: Record<string, unknown> = {
        conversation_id: conversationId,
        sender_id: senderId,
        content: content?.trim() || "",
      };
      if (sharedPostId) insertData.shared_post_id = sharedPostId;
      if (replyToId) insertData.reply_to_id = replyToId;
      if (imageUrl) insertData.image_url = imageUrl;
      if (audioUrl) insertData.audio_url = audioUrl;
      if (audioDuration !== undefined) insertData.audio_duration = audioDuration;
      if (storyReplyToId) insertData.story_reply_to_id = storyReplyToId;
      if (imageUrls && imageUrls.length > 0) insertData.image_urls = imageUrls;

      const { data: msg, error: msgError } = await supabase
        .from("messages")
        .insert(insertData)
        .select(MESSAGE_SELECT)
        .single();

      if (msgError) {
        return new Response(JSON.stringify({ error: "Failed to send message." }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Update conversation's last_message_at and reset recipient's deleted flag
      const recipientIsUser1 = conv.user1_id !== senderId;
      const resetData: Record<string, unknown> = { last_message_at: new Date().toISOString() };
      if (recipientIsUser1) resetData.deleted_for_user1 = false;
      else resetData.deleted_for_user2 = false;
      await supabase
        .from("conversations")
        .update(resetData)
        .eq("id", conversationId);
      await requestPushNotification(authHeader, { type: "message", conversationId, messageId: msg.id as string });

      return new Response(JSON.stringify({ success: true, message: msg }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ============================================================
    // TOGGLE REACTION — add or remove an emoji reaction
    // ============================================================
    if (action === "toggle_reaction") {
      const messageId = body.messageId as string;
      const emoji = body.emoji as string;
      if (!messageId || !emoji) {
        return new Response(JSON.stringify({ error: "Message ID and emoji are required." }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Verify the user is a participant in the conversation
      const { data: msg } = await supabase
        .from("messages")
        .select("conversation_id")
        .eq("id", messageId)
        .maybeSingle();

      if (!msg) {
        return new Response(JSON.stringify({ error: "Message not found." }), {
          status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: conv } = await supabase
        .from("conversations")
        .select("id")
        .eq("id", msg.conversation_id as string)
        .or(`user1_id.eq.${senderId},user2_id.eq.${senderId}`)
        .maybeSingle();

      if (!conv) {
        return new Response(JSON.stringify({ error: "Not authorized." }), {
          status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Check if reaction already exists
      const { data: existing } = await supabase
        .from("message_reactions")
        .select("message_id, user_id, emoji")
        .eq("message_id", messageId)
        .eq("user_id", senderId)
        .eq("emoji", emoji)
        .maybeSingle();

      if (existing) {
        // Remove the reaction
        await supabase
          .from("message_reactions")
          .delete()
          .eq("message_id", messageId)
          .eq("user_id", senderId)
          .eq("emoji", emoji);
        return new Response(JSON.stringify({ success: true, action: "removed" }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      } else {
        // Add the reaction
        const { error: insertError } = await supabase
          .from("message_reactions")
          .insert({ message_id: messageId, user_id: senderId, emoji });
        if (insertError) {
          return new Response(JSON.stringify({ error: "Failed to add reaction." }), {
            status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        return new Response(JSON.stringify({ success: true, action: "added" }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // ============================================================
    // CHECK CAN MESSAGE — check if the current user can start a
    // conversation with a target user
    // ============================================================
    if (action === "check_can_message") {
      const recipientUsername = body.recipientUsername as string;
      if (!recipientUsername) {
        return new Response(JSON.stringify({ error: "Recipient username is required." }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: recipient } = await supabase
        .from("profiles")
        .select("id, banned")
        .eq("username", recipientUsername.toLowerCase().trim())
        .maybeSingle();

      if (!recipient) {
        return new Response(JSON.stringify({ canMessage: false, reason: "not_found" }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (recipient.id === senderId) {
        return new Response(JSON.stringify({ canMessage: false, reason: "self" }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (recipient.banned) {
        return new Response(JSON.stringify({ canMessage: false, reason: "banned" }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: canMessage } = await supabase
        .rpc("can_message_user", { p_sender_id: senderId, p_recipient_id: recipient.id });

      return new Response(JSON.stringify({ canMessage: !!canMessage, reason: canMessage ? "ok" : "blocked" }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ============================================================
    // MARK DELIVERED — recipient confirms message arrived on their device
    // ============================================================
    if (action === "mark_delivered") {
      const messageIds = body.messageIds as string[];
      if (!messageIds || !Array.isArray(messageIds) || messageIds.length === 0) {
        return new Response(JSON.stringify({ error: "messageIds array is required." }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Verify the user is a participant in the conversation of these messages
      // and that they are NOT the sender (only recipient can mark as delivered)
      const { data: msgs } = await supabase
        .from("messages")
        .select("id, conversation_id, sender_id")
        .in("id", messageIds)
        .neq("sender_id", senderId);

      if (!msgs || msgs.length === 0) {
        return new Response(JSON.stringify({ success: true, updated: 0 }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Filter to only messages in conversations the user participates in
      const convIds = [...new Set(msgs.map((m: Record<string, unknown>) => m.conversation_id as string))];
      const { data: userConvs } = await supabase
        .from("conversations")
        .select("id")
        .in("id", convIds)
        .or(`user1_id.eq.${senderId},user2_id.eq.${senderId}`);

      const validConvIds = new Set((userConvs ?? []).map((c: Record<string, unknown>) => c.id as string));
      const validMsgIds = msgs
        .filter((m: Record<string, unknown>) => validConvIds.has(m.conversation_id as string))
        .map((m: Record<string, unknown>) => m.id as string);

      if (validMsgIds.length === 0) {
        return new Response(JSON.stringify({ success: true, updated: 0 }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const now = new Date().toISOString();
      const { error: updateError } = await supabase
        .from("messages")
        .update({ delivered_at: now })
        .in("id", validMsgIds)
        .is("delivered_at", null);

      if (updateError) {
        return new Response(JSON.stringify({ error: "Failed to mark delivered." }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify({ success: true, updated: validMsgIds.length }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ============================================================
    // DELETE CONVERSATION — per-user soft delete (hide from list)
    // ============================================================
    if (action === "delete_conversation") {
      const conversationId = body.conversationId as string;
      if (!conversationId) {
        return new Response(JSON.stringify({ error: "Conversation ID is required." }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: conv } = await supabase
        .from("conversations")
        .select("id, user1_id, user2_id, deleted_for_user1, deleted_for_user2")
        .eq("id", conversationId)
        .or(`user1_id.eq.${senderId},user2_id.eq.${senderId}`)
        .maybeSingle();

      if (!conv) {
        return new Response(JSON.stringify({ error: "Conversation not found." }), {
          status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const isUser1 = conv.user1_id === senderId;
      const updateData: Record<string, unknown> = isUser1
        ? { deleted_for_user1: true }
        : { deleted_for_user2: true };

      const { error: updateError } = await supabase
        .from("conversations")
        .update(updateData)
        .eq("id", conversationId);

      if (updateError) {
        return new Response(JSON.stringify({ error: "Failed to delete conversation." }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify({ success: true }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Unknown action." }), {
      status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch {
    return new Response(JSON.stringify({ error: "An unexpected error occurred." }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
