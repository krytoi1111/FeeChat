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
    const clientIP = getClientIP(req);

    // Rate limit: 10 login attempts per minute per IP
    const { allowed } = await checkRateLimit(
      clientIP,
      "login",
      RATE_LIMITS.login.max,
      RATE_LIMITS.login.window,
    );
    if (!allowed) {
      return new Response(
        JSON.stringify({
          error: "Too many login attempts. Please wait a minute and try again.",
          rate_limited: true,
        }),
        { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json", "Retry-After": "60" } },
      );
    }

    const { identifier, password } = await req.json();

    if (!identifier || !password) {
      return new Response(
        JSON.stringify({ error: "Username/email and password are required." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const cleanId = identifier.trim().toLowerCase();

    let profileId: string | null = null;
    const { data: byUsername } = await supabase
      .from("profiles")
      .select("id")
      .eq("username", cleanId)
      .maybeSingle();
    if (byUsername) {
      profileId = byUsername.id;
    } else {
      const { data: byEmail } = await supabase
        .from("profiles")
        .select("id")
        .eq("email", cleanId)
        .maybeSingle();
      if (byEmail) profileId = byEmail.id;
    }

    let authEmail: string | null = null;

    if (profileId) {
      const { data: userData } = await supabase.auth.admin.getUserById(profileId);
      if (userData?.user?.email) {
        authEmail = userData.user.email;
      }
    } else {
      authEmail = cleanId;
    }

    if (!authEmail) {
      return new Response(
        JSON.stringify({ error: "Invalid username or password." }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const anonClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
    );

    const { data, error } = await anonClient.auth.signInWithPassword({
      email: authEmail,
      password,
    });

    if (error || !data.session) {
      return new Response(
        JSON.stringify({ error: "Invalid username or password." }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Check if the user is banned
    const { data: userProfile } = await supabase
      .from("profiles")
      .select("banned")
      .eq("id", data.user.id)
      .maybeSingle();

    if (userProfile?.banned) {
      await supabase.auth.admin.signOut(data.session.access_token);
      return new Response(
        JSON.stringify({ error: "Your account has been banned. You cannot use Pixo." }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    return new Response(
      JSON.stringify({
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
        expires_at: data.session.expires_at,
        user_id: data.user?.id,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch {
    return new Response(
      JSON.stringify({ error: "An unexpected error occurred. Please try again." }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
