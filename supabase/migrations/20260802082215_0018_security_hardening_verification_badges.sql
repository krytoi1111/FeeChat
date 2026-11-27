/*
# Security hardening: verification badge types + rate limiting infrastructure
*/

-- ============================================================
-- 1. Verification badge types on profiles
-- ============================================================
-- Replace the simple boolean `verified` with a typed badge system.
-- Keep the `verified` boolean for backward compat (true when verification_type is non-null).

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS verification_type text;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS verification_reason text;

-- Backfill: existing verified users get 'official' as their type
UPDATE profiles SET verification_type = 'official' WHERE verified = true AND verification_type IS NULL;

-- Ensure verified flag stays in sync with verification_type
CREATE OR REPLACE FUNCTION sync_verified_flag()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.verification_type IS NOT NULL THEN
    NEW.verified := true;
  ELSE
    NEW.verified := false;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_sync_verified ON profiles;
CREATE TRIGGER profiles_sync_verified
  BEFORE INSERT OR UPDATE OF verification_type ON profiles
  FOR EACH ROW EXECUTE FUNCTION sync_verified_flag();

-- Revoke client writes on verification columns (already revoked on verified/banned/muted/role)
REVOKE UPDATE ON profiles FROM authenticated;
GRANT UPDATE (username, display_name, bio, avatar_url, banner_url, language) ON profiles TO authenticated;

-- ============================================================
-- 2. Rate limiting table
-- ============================================================
CREATE TABLE IF NOT EXISTS rate_limits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  identifier text NOT NULL,
  action text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS rate_limits_identifier_action_created_idx
  ON rate_limits (identifier, action, created_at DESC);

-- Enable RLS so the table is not exposed via the Data API
ALTER TABLE rate_limits ENABLE ROW LEVEL SECURITY;

-- Revoke all access from client roles
REVOKE ALL ON rate_limits FROM anon, authenticated;

-- ============================================================
-- 3. SECURITY DEFINER function for rate limiting checks
-- ============================================================
-- Called by edge functions via a service-role client.
-- Returns true if the action should be allowed, false if rate-limited.
-- Also cleans up old entries (older than 1 hour) opportunistically.
CREATE OR REPLACE FUNCTION check_rate_limit(
  p_identifier text,
  p_action text,
  p_max_count int DEFAULT 5,
  p_window_seconds int DEFAULT 60
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_count int;
  v_window_start timestamptz := now() - (p_window_seconds || ' seconds')::interval;
BEGIN
  -- Clean up old entries (older than 1 hour)
  DELETE FROM rate_limits WHERE created_at < now() - interval '1 hour';

  -- Count recent actions for this identifier+action
  SELECT count(*) INTO v_count
  FROM rate_limits
  WHERE identifier = p_identifier
    AND action = p_action
    AND created_at >= v_window_start;

  IF v_count >= p_max_count THEN
    RETURN false;
  END IF;

  -- Record this action
  INSERT INTO rate_limits (identifier, action) VALUES (p_identifier, p_action);

  RETURN true;
END;
$$;

REVOKE EXECUTE ON FUNCTION check_rate_limit FROM PUBLIC;
-- Only the service role (postgres) can call this, which edge functions use

-- ============================================================
-- 4. SECURITY DEFINER function to set verification badge
-- ============================================================
-- Only callable by owner/admin via edge function (service role).
CREATE OR REPLACE FUNCTION set_verification_badge(
  p_target_username text,
  p_verification_type text,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_target record;
  v_valid_types text[] := ARRAY['official', 'content_creator', 'sponsor', 'dev'];
BEGIN
  SELECT id, role INTO v_target FROM profiles WHERE lower(username) = lower(p_target_username);
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'User not found.');
  END IF;

  IF v_target.role = 'owner' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Cannot modify the owner''s verification badge.');
  END IF;

  IF p_verification_type IS NOT NULL AND p_verification_type != '' THEN
    IF NOT (p_verification_type = ANY(v_valid_types)) THEN
      RETURN jsonb_build_object('success', false, 'error', 'Invalid verification type.');
    END IF;
    UPDATE profiles SET verification_type = p_verification_type, verification_reason = p_reason WHERE id = v_target.id;
    RETURN jsonb_build_object('success', true, 'message', 'Verification badge updated.');
  ELSE
    UPDATE profiles SET verification_type = NULL, verification_reason = NULL WHERE id = v_target.id;
    RETURN jsonb_build_object('success', true, 'message', 'Verification badge removed.');
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION set_verification_badge FROM PUBLIC, anon, authenticated;

-- ============================================================
-- 5. SECURITY DEFINER function to set community verification
-- ============================================================
CREATE OR REPLACE FUNCTION set_community_verification(
  p_target_username text,
  p_verified boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_comm record;
BEGIN
  SELECT id INTO v_comm FROM communities WHERE lower(username) = lower(p_target_username);
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Community not found.');
  END IF;

  UPDATE communities SET verified = p_verified WHERE id = v_comm.id;
  RETURN jsonb_build_object('success', true, 'message', CASE WHEN p_verified THEN 'Community verified.' ELSE 'Community verification removed.' END);
END;
$$;

REVOKE EXECUTE ON FUNCTION set_community_verification FROM PUBLIC, anon, authenticated;
