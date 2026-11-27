import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { getClientIP, checkRateLimit, RATE_LIMITS } from "../_shared/rate-limit.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const VALID_BADGE_TYPES = ["official", "content_creator", "sponsor", "dev"];
const OWNER_ONLY_BADGES = ["dev"];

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

    // Get the caller's profile to check role
    const { data: callerProfile } = await supabase
      .from("profiles")
      .select("id, role")
      .eq("id", userData.user.id)
      .maybeSingle();

    if (!callerProfile) {
      return new Response(JSON.stringify({ error: "Unauthorized." }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const callerRole = callerProfile.role as string;
    if (callerRole !== "owner" && callerRole !== "moderator") {
      return new Response(JSON.stringify({ error: "You do not have permission to access this." }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Rate limit admin actions
    const clientIP = getClientIP(req);
    const { allowed } = await checkRateLimit(
      `admin:${callerProfile.id}`,
      "admin",
      RATE_LIMITS.admin.max,
      RATE_LIMITS.admin.window,
    );
    if (!allowed) {
      return new Response(
        JSON.stringify({ error: "Too many actions. Please slow down.", rate_limited: true }),
        { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const body = await req.json();
    const { action, targetUsername, reason, expiresAt, badgeType } = body;

    if (!action) {
      return new Response(JSON.stringify({ error: "Action is required." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ============================================================
    // Test Statistics: follower & member count offsets
    // ============================================================
    if (action === "adjust_followers") {
      if (!targetUsername) {
        return new Response(JSON.stringify({ error: "Username is required." }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const amount = body.amount as number;
      if (typeof amount !== "number" || isNaN(amount)) {
        return new Response(JSON.stringify({ error: "Amount must be a number." }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: target } = await supabase
        .from("profiles")
        .select("id, follower_offset")
        .eq("username", targetUsername.toLowerCase().trim())
        .maybeSingle();

      if (!target) {
        return new Response(JSON.stringify({ error: "User not found." }), {
          status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const newOffset = (target.follower_offset ?? 0) + amount;
      const { error } = await supabase
        .from("profiles")
        .update({ follower_offset: newOffset })
        .eq("id", target.id);

      if (error) {
        return new Response(JSON.stringify({ error: "Failed to update follower count." }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify({ success: true, follower_offset: newOffset }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "restore_followers") {
      if (!targetUsername) {
        return new Response(JSON.stringify({ error: "Username is required." }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: target } = await supabase
        .from("profiles")
        .select("id")
        .eq("username", targetUsername.toLowerCase().trim())
        .maybeSingle();

      if (!target) {
        return new Response(JSON.stringify({ error: "User not found." }), {
          status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { error } = await supabase
        .from("profiles")
        .update({ follower_offset: 0 })
        .eq("id", target.id);

      if (error) {
        return new Response(JSON.stringify({ error: "Failed to restore follower count." }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify({ success: true, follower_offset: 0 }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "adjust_members") {
      if (!targetUsername) {
        return new Response(JSON.stringify({ error: "Community username is required." }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const amount = body.amount as number;
      if (typeof amount !== "number" || isNaN(amount)) {
        return new Response(JSON.stringify({ error: "Amount must be a number." }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: target } = await supabase
        .from("communities")
        .select("id, member_offset")
        .eq("username", targetUsername.toLowerCase().trim())
        .maybeSingle();

      if (!target) {
        return new Response(JSON.stringify({ error: "Community not found." }), {
          status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const newOffset = (target.member_offset ?? 0) + amount;
      const { error } = await supabase
        .from("communities")
        .update({ member_offset: newOffset })
        .eq("id", target.id);

      if (error) {
        return new Response(JSON.stringify({ error: "Failed to update member count." }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify({ success: true, member_offset: newOffset }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "restore_members") {
      if (!targetUsername) {
        return new Response(JSON.stringify({ error: "Community username is required." }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: target } = await supabase
        .from("communities")
        .select("id")
        .eq("username", targetUsername.toLowerCase().trim())
        .maybeSingle();

      if (!target) {
        return new Response(JSON.stringify({ error: "Community not found." }), {
          status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { error } = await supabase
        .from("communities")
        .update({ member_offset: 0 })
        .eq("id", target.id);

      if (error) {
        return new Response(JSON.stringify({ error: "Failed to restore member count." }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify({ success: true, member_offset: 0 }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "get_test_stats") {
      if (!targetUsername) {
        return new Response(JSON.stringify({ error: "Username is required." }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("id, username, display_name, follower_offset")
        .eq("username", targetUsername.toLowerCase().trim())
        .maybeSingle();

      const { data: community } = await supabase
        .from("communities")
        .select("id, username, display_name, member_offset")
        .eq("username", targetUsername.toLowerCase().trim())
        .maybeSingle();

      return new Response(JSON.stringify({
        success: true,
        profile: profile || null,
        community: community || null,
      }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ============================================================
    // Shop visibility management (owner only)
    // ============================================================
    if (action === "get_shop_visibility") {
      const { data: setting } = await supabase
        .from("app_settings")
        .select("value")
        .eq("key", "shop_visibility")
        .maybeSingle();

      return new Response(JSON.stringify({
        success: true,
        visibility: setting?.value || "hidden",
      }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "set_shop_visibility") {
      if (callerRole !== "owner") {
        return new Response(JSON.stringify({ error: "Only the owner can change shop visibility." }), {
          status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const visibility = body.visibility as string;
      if (visibility !== "hidden" && visibility !== "published") {
        return new Response(JSON.stringify({ error: "Invalid visibility value." }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { error: upsertError } = await supabase
        .from("app_settings")
        .upsert({ key: "shop_visibility", value: visibility, updated_at: new Date().toISOString() }, { onConflict: "key" });

      if (upsertError) {
        return new Response(JSON.stringify({ error: "Failed to update shop visibility." }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify({ success: true, visibility }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ============================================================
    // Avatar Frame management (owner only)
    // ============================================================
    if (action === "list_frames") {
      const { data, error } = await supabase
        .from("avatar_frames")
        .select("*")
        .order("created_at", { ascending: true });

      if (error) {
        return new Response(JSON.stringify({ error: "Failed to list frames." }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify({ success: true, frames: data || [] }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "create_frame") {
      if (callerRole !== "owner") {
        return new Response(JSON.stringify({ error: "Only the owner can manage frames." }), {
          status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const { name, style, price, description, imageUrl } = body;
      if (!name || !style) {
        return new Response(JSON.stringify({ error: "Name and style are required." }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data, error } = await supabase
        .from("avatar_frames")
        .insert({
          name: name.trim(),
          style: style.trim(),
          price: typeof price === "number" ? price : 0,
          description: description?.trim() || "",
          image_url: imageUrl || null,
          is_published: true,
        })
        .select()
        .single();

      if (error) {
        return new Response(JSON.stringify({ error: "Failed to create frame." }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify({ success: true, frame: data }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "update_frame") {
      if (callerRole !== "owner") {
        return new Response(JSON.stringify({ error: "Only the owner can manage frames." }), {
          status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const { frameId, name, style, price, description, imageUrl, isPublished } = body;
      if (!frameId) {
        return new Response(JSON.stringify({ error: "Frame ID is required." }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const updateData: Record<string, unknown> = {};
      if (name !== undefined) updateData.name = name.trim();
      if (style !== undefined) updateData.style = style.trim();
      if (price !== undefined) updateData.price = price;
      if (description !== undefined) updateData.description = description?.trim() || "";
      if (imageUrl !== undefined) updateData.image_url = imageUrl || null;
      if (isPublished !== undefined) updateData.is_published = isPublished;

      const { error } = await supabase
        .from("avatar_frames")
        .update(updateData)
        .eq("id", frameId);

      if (error) {
        return new Response(JSON.stringify({ error: "Failed to update frame." }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify({ success: true, message: "Frame updated." }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "delete_frame") {
      if (callerRole !== "owner") {
        return new Response(JSON.stringify({ error: "Only the owner can manage frames." }), {
          status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const { frameId } = body;
      if (!frameId) {
        return new Response(JSON.stringify({ error: "Frame ID is required." }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Clear frame_style for anyone who has this frame equipped
      const { data: frame } = await supabase
        .from("avatar_frames")
        .select("style")
        .eq("id", frameId)
        .maybeSingle();

      if (frame) {
        await supabase
          .from("profiles")
          .update({ frame_style: null })
          .eq("frame_style", frame.style);
      }

      // Delete user_frames ownership records (cascade will handle this, but be explicit)
      await supabase.from("user_frames").delete().eq("frame_id", frameId);

      const { error } = await supabase
        .from("avatar_frames")
        .delete()
        .eq("id", frameId);

      if (error) {
        return new Response(JSON.stringify({ error: "Failed to delete frame." }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify({ success: true, message: "Frame deleted." }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ============================================================
    // Badge actions (add/remove badges from the badges array)
    // ============================================================
    if (action === "add_badge" || action === "remove_badge") {
      if (!badgeType || !VALID_BADGE_TYPES.includes(badgeType)) {
        return new Response(JSON.stringify({ error: "Invalid badge type." }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // DEV badge is owner-only
      if (OWNER_ONLY_BADGES.includes(badgeType) && callerRole !== "owner") {
        return new Response(JSON.stringify({ error: "Only the owner can assign the DEV badge." }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const rpcName = action === "add_badge" ? "add_badge" : "remove_badge";
      const { data: result } = await supabase.rpc(rpcName, {
        p_target_username: targetUsername.toLowerCase().trim(),
        p_badge: badgeType,
      });

      const res = result as { success: boolean; error?: string; message?: string } | null;
      if (!res?.success) {
        return new Response(JSON.stringify({ error: res?.error || "Failed to update badge." }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ success: true, message: res.message }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "get_badges") {
      const { data: target } = await supabase
        .from("profiles")
        .select("id, username, display_name, badges, custom_badges")
        .eq("username", targetUsername.toLowerCase().trim())
        .maybeSingle();

      if (!target) {
        return new Response(JSON.stringify({ error: "User not found." }), {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify({
        success: true,
        user: {
          id: target.id,
          username: target.username,
          display_name: target.display_name,
          badges: target.badges || [],
          custom_badges: target.custom_badges || [],
        },
      }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ============================================================
    // Community verification (owner + moderator)
    // ============================================================
    if (action === "verify_community" || action === "unverify_community") {
      const { data: result } = await supabase.rpc("set_community_verification", {
        p_target_username: targetUsername.toLowerCase().trim(),
        p_verified: action === "verify_community",
      });

      const res = result as { success: boolean; error?: string; message?: string } | null;
      if (!res?.success) {
        return new Response(JSON.stringify({ error: res?.error || "Failed to update community." }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ success: true, message: res.message }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ============================================================
    // Privacy Policy management (owner only)
    // ============================================================
    if (action === "save_privacy_policy") {
      if (callerRole !== "owner") {
        return new Response(JSON.stringify({ error: "Only the owner can edit the Privacy Policy." }), {
          status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const content = body.content as string;
      if (content === undefined) {
        return new Response(JSON.stringify({ error: "Content is required." }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const { error: upsertError } = await supabase
        .from("app_content")
        .upsert({ key: "privacy_policy", content, updated_at: new Date().toISOString() }, { onConflict: "key" });
      if (upsertError) {
        return new Response(JSON.stringify({ error: "Failed to save Privacy Policy." }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ success: true, message: "Privacy Policy saved." }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "get_privacy_policy") {
      const { data } = await supabase
        .from("app_content")
        .select("content")
        .eq("key", "privacy_policy")
        .maybeSingle();
      return new Response(JSON.stringify({ success: true, content: data?.content || "" }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ============================================================
    // Admin Password management (owner only)
    // ============================================================
    if (action === "set_admin_password") {
      if (callerRole !== "owner") {
        return new Response(JSON.stringify({ error: "Only the owner can set the admin password." }), {
          status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const password = body.password as string;
      if (!password) {
        return new Response(JSON.stringify({ error: "Password is required." }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      // Validate: exactly 4 digits or 5 letters
      if (!/^\d{4}$/.test(password) && !/^[a-zA-Z]{5}$/.test(password)) {
        return new Response(JSON.stringify({ error: "Password must be exactly 4 digits or 5 letters." }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      // Check if password already exists
      const { data: existing } = await supabase
        .from("admin_password")
        .select("id")
        .eq("id", 1)
        .maybeSingle();
      if (existing) {
        return new Response(JSON.stringify({ error: "Admin password is already set. Use change_admin_password instead." }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const hash = crypto.hashWithSalt ? null : null; // placeholder
      // Use pgcrypto's crypt function via RPC
      const { error: insertError } = await supabase
        .from("admin_password")
        .insert({ id: 1, password_hash: "pending" });
      if (insertError) {
        return new Response(JSON.stringify({ error: "Failed to set admin password." }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      // Update with proper hash using raw SQL via RPC
      const { error: hashError } = await supabase.rpc("set_admin_password_hash", { p_password: password });
      if (hashError) {
        // Fallback: delete the placeholder row
        await supabase.from("admin_password").delete().eq("id", 1);
        return new Response(JSON.stringify({ error: "Failed to hash password." }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ success: true, message: "Admin password set." }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "change_admin_password") {
      if (callerRole !== "owner") {
        return new Response(JSON.stringify({ error: "Only the owner can change the admin password." }), {
          status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const oldPassword = body.oldPassword as string;
      const newPassword = body.newPassword as string;
      if (!oldPassword || !newPassword) {
        return new Response(JSON.stringify({ error: "Old and new passwords are required." }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      // Validate new password: exactly 4 digits or 5 letters
      if (!/^\d{4}$/.test(newPassword) && !/^[a-zA-Z]{5}$/.test(newPassword)) {
        return new Response(JSON.stringify({ error: "New password must be exactly 4 digits or 5 letters." }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      // Verify old password
      const { data: verifyResult } = await supabase.rpc("verify_admin_password", { p_password: oldPassword });
      if (!verifyResult) {
        return new Response(JSON.stringify({ error: "Old password is incorrect." }), {
          status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      // Set new hash
      const { error: hashError } = await supabase.rpc("set_admin_password_hash", { p_password: newPassword });
      if (hashError) {
        return new Response(JSON.stringify({ error: "Failed to update password." }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ success: true, message: "Admin password changed." }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "remove_admin_password") {
      if (callerRole !== "owner") {
        return new Response(JSON.stringify({ error: "Only the owner can remove the admin password." }), {
          status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const oldPassword = body.oldPassword as string;
      if (!oldPassword) {
        return new Response(JSON.stringify({ error: "Password is required." }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      // Verify password before removing
      const { data: verifyResult } = await supabase.rpc("verify_admin_password", { p_password: oldPassword });
      if (!verifyResult) {
        return new Response(JSON.stringify({ error: "Password is incorrect." }), {
          status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const { error: deleteError } = await supabase
        .from("admin_password")
        .delete()
        .eq("id", 1);
      if (deleteError) {
        return new Response(JSON.stringify({ error: "Failed to remove admin password." }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ success: true, message: "Admin password removed." }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ============================================================
    // User management actions
    // ============================================================
    // Find the target user
    const { data: target } = await supabase
      .from("profiles")
      .select("id, username, role, verified, banned")
      .eq("username", targetUsername.toLowerCase().trim())
      .maybeSingle();

    if (!target) {
      return new Response(JSON.stringify({ error: "User not found." }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Permission checks per action
    const ownerOnlyActions = ["verify", "unverify", "give_mod", "remove_mod", "give_dev", "remove_dev"];
    if (ownerOnlyActions.includes(action) && callerRole !== "owner") {
      return new Response(JSON.stringify({ error: "Only the owner can perform this action." }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Prevent acting on the owner
    if (target.role === "owner" && action !== "verify" && action !== "unverify") {
      return new Response(JSON.stringify({ error: "Cannot perform this action on the owner." }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Ban and mute require a reason
    if ((action === "ban" || action === "mute") && (!reason || !reason.trim())) {
      return new Response(JSON.stringify({ error: "A reason is required." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let updateData: Record<string, unknown> = {};
    let successMsg = "";

    switch (action) {
      case "verify":
        // Add 'official' badge via RPC (idempotent)
        await supabase.rpc("add_badge", { p_target_username: target.username, p_badge: "official" });
        successMsg = "User has been verified.";
        break;
      case "unverify":
        // Remove all verification badges
        await supabase.rpc("remove_badge", { p_target_username: target.username, p_badge: "official" });
        await supabase.rpc("remove_badge", { p_target_username: target.username, p_badge: "content_creator" });
        await supabase.rpc("remove_badge", { p_target_username: target.username, p_badge: "sponsor" });
        successMsg = "Verification badge removed.";
        break;
      case "ban":
        updateData = { banned: true, ban_reason: reason.trim(), ban_expires_at: expiresAt ?? null };
        successMsg = "User has been banned.";
        break;
      case "unban":
        updateData = { banned: false, ban_reason: null, ban_expires_at: null };
        successMsg = "User has been unbanned.";
        break;
      case "mute":
        updateData = { muted: true, mute_reason: reason.trim(), mute_expires_at: expiresAt ?? null };
        successMsg = "User has been muted.";
        break;
      case "unmute":
        updateData = { muted: false, mute_reason: null, mute_expires_at: null };
        successMsg = "User has been unmuted.";
        break;
      case "give_mod":
        updateData = { role: "moderator" };
        successMsg = "User has been given moderator access.";
        break;
      case "remove_mod":
        updateData = { role: "normal" };
        successMsg = "Moderator access has been removed.";
        break;
      case "give_dev":
        updateData = { role: "developer" };
        successMsg = "User has been given developer panel access.";
        break;
      case "remove_dev":
        updateData = { role: "normal" };
        successMsg = "Developer panel access has been removed.";
        break;
      default:
        return new Response(JSON.stringify({ error: "Unknown action." }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
    }

    // verify/unverify use RPC calls, not updateData — skip the table update for those
    if (action !== "verify" && action !== "unverify") {
      const { error } = await supabase
        .from("profiles")
        .update(updateData)
        .eq("id", target.id);

      if (error) {
        return new Response(JSON.stringify({ error: "Failed to update user." }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // If banning, revoke all sessions for the user
    if (action === "ban") {
      try {
        await supabase.auth.admin.signOut(target.id, "global");
      } catch {
        // Best effort — the ban itself succeeded
      }
    }

    return new Response(JSON.stringify({ success: true, message: successMsg }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch {
    return new Response(JSON.stringify({ error: "An unexpected error occurred." }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
