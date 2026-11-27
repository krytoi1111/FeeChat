import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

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

    const token = authHeader.replace("Bearer ", "");
    const { data: userData } = await supabase.auth.getUser(token);
    if (!userData?.user) {
      return new Response(JSON.stringify({ error: "Unauthorized." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const callerId = userData.user.id;

    const { data: callerProfile } = await supabase
      .from("profiles")
      .select("id, role")
      .eq("id", callerId)
      .maybeSingle();

    if (!callerProfile) {
      return new Response(JSON.stringify({ error: "Unauthorized." }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const { action, communityId, targetUserId, role } = body;

    if (!action) {
      return new Response(JSON.stringify({ error: "Action is required." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ============================================================
    // Admin-only: verify / unverify community
    // ============================================================
    if (action === "verify_community" || action === "unverify_community") {
      const callerRole = callerProfile.role as string;
      if (callerRole !== "owner" && callerRole !== "moderator") {
        return new Response(JSON.stringify({ error: "Only admins can verify communities." }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (!communityId) {
        return new Response(JSON.stringify({ error: "Community ID is required." }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const newVerified = action === "verify_community";
      const { error } = await supabase
        .from("communities")
        .update({ verified: newVerified })
        .eq("id", communityId);

      if (error) {
        return new Response(JSON.stringify({ error: "Failed to update community." }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify({
        success: true,
        message: newVerified ? "Community has been verified." : "Community verification removed.",
      }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ============================================================
    // Helper: check caller is community staff
    // ============================================================
    async function checkStaff(cid: string) {
      const { data: membership } = await supabase
        .from("community_members")
        .select("role")
        .eq("community_id", cid)
        .eq("user_id", callerId)
        .maybeSingle();
      return membership && ["owner", "admin", "moderator"].includes(membership.role);
    }

    // ============================================================
    // Join request actions (approve / reject / approve_all)
    // ============================================================
    if (action === "approve_request" || action === "reject_request" || action === "approve_all_requests") {
      if (!communityId) {
        return new Response(JSON.stringify({ error: "Community ID is required." }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const isStaff = await checkStaff(communityId);
      if (!isStaff) {
        return new Response(JSON.stringify({ error: "You do not have permission to manage this community." }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (action === "approve_request") {
        if (!targetUserId) {
          return new Response(JSON.stringify({ error: "Target user ID is required." }), {
            status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        // Update request status
        const { error: updateErr } = await supabase
          .from("community_join_requests")
          .update({ status: "approved" })
          .eq("community_id", communityId)
          .eq("user_id", targetUserId)
          .eq("status", "pending");

        if (updateErr) {
          return new Response(JSON.stringify({ error: "Failed to approve request." }), {
            status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        // Add user as member
        const { error: memberErr } = await supabase
          .from("community_members")
          .upsert({ community_id: communityId, user_id: targetUserId, role: "member" }, { onConflict: "community_id,user_id", ignoreDuplicates: true });

        if (memberErr) {
          return new Response(JSON.stringify({ error: "Failed to add member." }), {
            status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        return new Response(JSON.stringify({ success: true }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (action === "reject_request") {
        if (!targetUserId) {
          return new Response(JSON.stringify({ error: "Target user ID is required." }), {
            status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        const { error: updateErr } = await supabase
          .from("community_join_requests")
          .update({ status: "rejected" })
          .eq("community_id", communityId)
          .eq("user_id", targetUserId)
          .eq("status", "pending");

        if (updateErr) {
          return new Response(JSON.stringify({ error: "Failed to reject request." }), {
            status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        return new Response(JSON.stringify({ success: true }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (action === "approve_all_requests") {
        // Get all pending requests
        const { data: pending, error: fetchErr } = await supabase
          .from("community_join_requests")
          .select("user_id")
          .eq("community_id", communityId)
          .eq("status", "pending");

        if (fetchErr) {
          return new Response(JSON.stringify({ error: "Failed to fetch requests." }), {
            status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        if (!pending || pending.length === 0) {
          return new Response(JSON.stringify({ success: true, approved: 0 }), {
            status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        // Update all to approved
        await supabase
          .from("community_join_requests")
          .update({ status: "approved" })
          .eq("community_id", communityId)
          .eq("status", "pending");

        // Insert all as members
        const members = pending.map((r: { user_id: string }) => ({
          community_id: communityId,
          user_id: r.user_id,
          role: "member",
        }));

        const { error: memberErr } = await supabase
          .from("community_members")
          .upsert(members, { onConflict: "community_id,user_id", ignoreDuplicates: true });

        if (memberErr) {
          return new Response(JSON.stringify({ error: "Failed to add members." }), {
            status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        return new Response(JSON.stringify({ success: true, approved: pending.length }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // ============================================================
    // Chat moderation: ban / unban / toggle chat
    // ============================================================
    if (action === "chat_ban" || action === "chat_unban" || action === "toggle_chat") {
      if (!communityId) {
        return new Response(JSON.stringify({ error: "Community ID is required." }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const isStaff = await checkStaff(communityId);
      if (!isStaff) {
        return new Response(JSON.stringify({ error: "You do not have permission to manage this community." }), {
          status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (action === "chat_ban") {
        if (!targetUserId) {
          return new Response(JSON.stringify({ error: "Target user ID is required." }), {
            status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        const reason = body.reason as string | null;
        const durationMinutes = body.durationMinutes as number | null;
        const bannedUntil = durationMinutes
          ? new Date(Date.now() + durationMinutes * 60_000).toISOString()
          : null;

        const { error: banErr } = await supabase
          .from("community_chat_bans")
          .upsert({
            community_id: communityId,
            user_id: targetUserId,
            reason: reason || null,
            banned_by: callerId,
            banned_until: bannedUntil,
          }, { onConflict: "community_id,user_id" });

        if (banErr) {
          return new Response(JSON.stringify({ error: "Failed to ban user from chat." }), {
            status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        return new Response(JSON.stringify({ success: true }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (action === "chat_unban") {
        if (!targetUserId) {
          return new Response(JSON.stringify({ error: "Target user ID is required." }), {
            status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        const { error: delErr } = await supabase
          .from("community_chat_bans")
          .delete()
          .eq("community_id", communityId)
          .eq("user_id", targetUserId);

        if (delErr) {
          return new Response(JSON.stringify({ error: "Failed to unban user." }), {
            status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        return new Response(JSON.stringify({ success: true }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (action === "toggle_chat") {
        const chatEnabled = body.chatEnabled as boolean;
        const { error: toggleErr } = await supabase
          .from("communities")
          .update({ chat_enabled: chatEnabled })
          .eq("id", communityId);

        if (toggleErr) {
          return new Response(JSON.stringify({ error: "Failed to toggle chat." }), {
            status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        return new Response(JSON.stringify({ success: true }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // ============================================================
    // Community management actions (require community admin/owner)
    // ============================================================
    if (!communityId || !targetUserId) {
      return new Response(JSON.stringify({ error: "Community ID and target user ID are required." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Check caller's role in the community
    const { data: callerMembership } = await supabase
      .from("community_members")
      .select("role")
      .eq("community_id", communityId)
      .eq("user_id", callerId)
      .maybeSingle();

    if (!callerMembership || !["owner", "admin"].includes(callerMembership.role)) {
      return new Response(JSON.stringify({ error: "You do not have permission to manage this community." }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get target's current membership
    const { data: targetMembership } = await supabase
      .from("community_members")
      .select("role")
      .eq("community_id", communityId)
      .eq("user_id", targetUserId)
      .maybeSingle();

    switch (action) {
      case "set_role": {
        if (!role || !["admin", "moderator", "member"].includes(role)) {
          return new Response(JSON.stringify({ error: "Invalid role." }), {
            status: 400,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        if (targetMembership?.role === "owner") {
          return new Response(JSON.stringify({ error: "Cannot change the owner's role." }), {
            status: 403,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        if (role === "admin" && callerMembership.role !== "owner") {
          return new Response(JSON.stringify({ error: "Only the owner can assign admins." }), {
            status: 403,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        if (!targetMembership) {
          const { error } = await supabase
            .from("community_members")
            .insert({ community_id: communityId, user_id: targetUserId, role });
          if (error) {
            return new Response(JSON.stringify({ error: "Failed to add member." }), {
              status: 500,
              headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
          }
        } else {
          const { error } = await supabase
            .from("community_members")
            .update({ role })
            .eq("community_id", communityId)
            .eq("user_id", targetUserId);
          if (error) {
            return new Response(JSON.stringify({ error: "Failed to update role." }), {
              status: 500,
              headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
          }
        }

        return new Response(JSON.stringify({ success: true, message: `Role updated to ${role}.` }), {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      case "kick": {
        if (!targetMembership) {
          return new Response(JSON.stringify({ error: "User is not a member." }), {
            status: 400,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        if (targetMembership.role === "owner") {
          return new Response(JSON.stringify({ error: "Cannot kick the owner." }), {
            status: 403,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        if (callerMembership.role === "admin" && targetMembership.role === "admin") {
          return new Response(JSON.stringify({ error: "Admins cannot kick other admins." }), {
            status: 403,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        const { error } = await supabase
          .from("community_members")
          .delete()
          .eq("community_id", communityId)
          .eq("user_id", targetUserId);

        if (error) {
          return new Response(JSON.stringify({ error: "Failed to kick member." }), {
            status: 500,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        return new Response(JSON.stringify({ success: true, message: "Member has been removed." }), {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      default:
        return new Response(JSON.stringify({ error: "Unknown action." }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
    }
  } catch {
    return new Response(JSON.stringify({ error: "An unexpected error occurred." }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
