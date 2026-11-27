import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { getClientIP, checkRateLimit, RATE_LIMITS } from "../_shared/rate-limit.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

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

    // Verify the caller's session from the JWT
    const token = authHeader.replace("Bearer ", "");
    const { data: userData } = await supabase.auth.getUser(token);
    if (!userData?.user) {
      return new Response(JSON.stringify({ error: "Unauthorized." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userId = userData.user.id;

    // Rate limit frame actions
    const { allowed } = await checkRateLimit(
      `frame:${userId}`,
      "like", // reuse like rate limit (60/min) — equip/unequip is similarly lightweight
      RATE_LIMITS.like.max,
      RATE_LIMITS.like.window,
    );
    if (!allowed) {
      return new Response(
        JSON.stringify({ error: "Too many actions. Please slow down.", rate_limited: true }),
        { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const body = await req.json();
    const { action, frameId } = body;

    if (action === "equip") {
      if (!frameId || typeof frameId !== "string") {
        return new Response(JSON.stringify({ error: "Frame ID is required." }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Look up the frame
      const { data: frame, error: frameError } = await supabase
        .from("avatar_frames")
        .select("id, style, image_url, is_published")
        .eq("id", frameId)
        .maybeSingle();

      if (frameError || !frame) {
        return new Response(JSON.stringify({ error: "Frame not found." }), {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (!frame.is_published) {
        return new Response(JSON.stringify({ error: "This frame is not available." }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Verify the user owns this frame
      const { data: ownership } = await supabase
        .from("user_frames")
        .select("user_id")
        .eq("user_id", userId)
        .eq("frame_id", frameId)
        .maybeSingle();

      if (!ownership) {
        return new Response(JSON.stringify({ error: "You do not own this frame." }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Determine the frame_style value: img:<url> if image exists, otherwise style key
      const frameStyle = frame.image_url
        ? `img:${frame.image_url}`
        : frame.style;

      const { error: updateError } = await supabase
        .from("profiles")
        .update({ frame_style: frameStyle })
        .eq("id", userId);

      if (updateError) {
        return new Response(JSON.stringify({ error: "Failed to equip frame." }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify({ success: true, frame_style: frameStyle }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "unequip") {
      const { error: updateError } = await supabase
        .from("profiles")
        .update({ frame_style: null })
        .eq("id", userId);

      if (updateError) {
        return new Response(JSON.stringify({ error: "Failed to unequip frame." }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Unknown action. Use 'equip' or 'unequip'." }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch {
    return new Response(JSON.stringify({ error: "An unexpected error occurred." }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
