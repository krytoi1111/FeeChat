/*
# Multi-badge system: replace single verification_type + is_dev with badges array

## Problem
The badge system was limited to 2 badges: one `verification_type` (text, single value)
and one `is_dev` (boolean). Assigning a third badge replaced the first one.

## Solution
Add a `badges text[]` array column that can hold any number of badge types.
Badge types: 'official', 'content_creator', 'sponsor', 'dev'.

## Changes

### 1. New column: `profiles.badges`
- `badges text[] NOT NULL DEFAULT '{}'`
- Stores all badges a user has, e.g. `['official', 'dev']` or `['content_creator', 'sponsor', 'dev']`

### 2. Data migration
- Convert existing `verification_type` and `is_dev` values into the `badges` array
- Old columns are kept (never drop columns) but `badges` becomes the source of truth

### 3. Updated trigger: `sync_verified_flag`
- `verified` is true if `badges` array is non-empty
- Fires on INSERT or UPDATE of `badges`

### 4. New functions: `add_badge` and `remove_badge`
- `add_badge(p_target_username, p_badge)` — adds a badge to the array (idempotent)
- `remove_badge(p_target_username, p_badge)` — removes a badge from the array
- Both are SECURITY DEFINER, EXECUTE revoked from anon/authenticated/public

### 5. Column privileges
- `badges` column: UPDATE revoked from anon and authenticated (admin-only via edge function)

### 6. Security
- RLS already enabled on profiles; no policy changes needed
- New functions are SECURITY DEFINER with EXECUTE revoked from public roles
*/

-- 1. Add badges column
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS badges text[] NOT NULL DEFAULT '{}';

-- 2. Migrate existing verification_type + is_dev into badges array
UPDATE profiles
SET badges = ARRAY_REMOVE(ARRAY[
    verification_type,
    CASE WHEN is_dev THEN 'dev' ELSE NULL END
], NULL)
WHERE badges = '{}' AND (verification_type IS NOT NULL OR is_dev = true);

-- 3. Revoke client UPDATE on badges column
REVOKE UPDATE (badges) ON profiles FROM anon, authenticated;

-- 4. Update sync_verified_flag to use badges array
CREATE OR REPLACE FUNCTION sync_verified_flag()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF array_length(NEW.badges, 1) > 0 THEN
    NEW.verified := true;
  ELSE
    NEW.verified := false;
  END IF;
  RETURN NEW;
END;
$$;

-- 5. Update trigger to fire on badges changes
DROP TRIGGER IF EXISTS profiles_sync_verified ON profiles;
CREATE TRIGGER profiles_sync_verified
  BEFORE INSERT OR UPDATE OF badges ON profiles
  FOR EACH ROW EXECUTE FUNCTION sync_verified_flag();

-- 6. Create add_badge function
CREATE OR REPLACE FUNCTION add_badge(
  p_target_username text,
  p_badge text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target record;
  v_valid_badges text[] := ARRAY['official', 'content_creator', 'sponsor', 'dev'];
BEGIN
  SELECT id INTO v_target FROM profiles WHERE lower(username) = lower(p_target_username);
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'User not found.');
  END IF;

  IF p_badge IS NULL OR p_badge = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Badge type is required.');
  END IF;

  IF NOT (p_badge = ANY(v_valid_badges)) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid badge type.');
  END IF;

  -- Add badge if not already present (idempotent)
  IF NOT (p_badge = ANY((SELECT badges FROM profiles WHERE id = v_target.id))) THEN
    UPDATE profiles SET badges = array_append(badges, p_badge) WHERE id = v_target.id;
  END IF;

  RETURN jsonb_build_object('success', true, 'message', 'Badge added.');
END;
$$;

-- 7. Create remove_badge function
CREATE OR REPLACE FUNCTION remove_badge(
  p_target_username text,
  p_badge text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target record;
BEGIN
  SELECT id INTO v_target FROM profiles WHERE lower(username) = lower(p_target_username);
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'User not found.');
  END IF;

  UPDATE profiles SET badges = array_remove(badges, p_badge) WHERE id = v_target.id;

  RETURN jsonb_build_object('success', true, 'message', 'Badge removed.');
END;
$$;

-- 8. Revoke EXECUTE on both functions from public roles
REVOKE EXECUTE ON FUNCTION add_badge(text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION remove_badge(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION add_badge(text, text) TO service_role;
GRANT EXECUTE ON FUNCTION remove_badge(text, text) TO service_role;
