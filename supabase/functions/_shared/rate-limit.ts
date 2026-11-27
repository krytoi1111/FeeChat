import { createClient } from "jsr:@supabase/supabase-js@2";

/**
 * Get the client IP address, respecting Cloudflare's CF-Connecting-IP header.
 * Falls back to X-Forwarded-For, then the connection remote address.
 */
export function getClientIP(req: Request): string {
  const cfIP = req.headers.get("CF-Connecting-IP");
  if (cfIP) return cfIP;

  const xff = req.headers.get("X-Forwarded-For");
  if (xff) return xff.split(",")[0].trim();

  return "unknown";
}

/**
 * Check rate limit via the database function.
 * Returns { allowed: boolean, remaining: number }.
 */
export async function checkRateLimit(
  identifier: string,
  action: string,
  maxCount: number,
  windowSeconds: number,
): Promise<{ allowed: boolean; remaining: number }> {
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const { data, error } = await supabase.rpc("check_rate_limit", {
    p_identifier: identifier,
    p_action: action,
    p_max_count: maxCount,
    p_window_seconds: windowSeconds,
  });

  if (error || data === null) {
    // On error, allow the request through (fail open) to avoid blocking legitimate users
    return { allowed: true, remaining: maxCount };
  }

  return { allowed: data as boolean, remaining: maxCount - 1 };
}

/**
 * Rate limit configuration per action.
 */
export const RATE_LIMITS = {
  login: { max: 10, window: 60 },          // 10 login attempts per minute per IP
  register: { max: 3, window: 3600 },       // 3 registrations per hour per IP
  post: { max: 10, window: 60 },            // 10 posts per minute per user
  comment: { max: 20, window: 60 },         // 20 comments per minute per user
  like: { max: 60, window: 60 },            // 60 likes per minute per user
  follow: { max: 30, window: 60 },          // 30 follows per minute per user
  admin: { max: 20, window: 60 },            // 20 admin actions per minute per admin
} as const;

export type RateLimitAction = keyof typeof RATE_LIMITS;
