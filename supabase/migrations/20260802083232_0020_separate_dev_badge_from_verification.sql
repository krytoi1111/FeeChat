/*
# Fix verification badge system: separate DEV badge from verification badges

## Problem
The DEV badge was stored as a `verification_type` value ('dev'), which meant it
replaced the user's verification badge. Users could not have both a verification
badge (Official, Content Creator, Sponsor) AND the DEV badge simultaneously.
Additionally, the `set_verification_badge` function blocked ALL modifications to
owner accounts, preventing admins from managing the owner's badges.

## Changes

### 1. New column: `profiles.is_dev`
- `is_dev boolean NOT NULL DEFAULT false`
- Stores the DEV badge independently from `verification_type`
- Allows a user to have both a verification badge AND the DEV badge

### 2. Updated trigger: `sync_verified_flag`
- Now also considers `is_dev` when setting `verified`
- `verified` is true if `verification_type IS NOT NULL OR is_dev = true`

### 3. Updated function: `set_verification_badge`
- Removed the owner block — admins can now set verification badges on any user
- Removed 'dev' from the valid verification types (now: official, content_creator, sponsor)
- The function now only manages `verification_type` and `verification_reason`

### 4. New function: `set_dev_badge`
- Manages the `is_dev` column independently
- Takes `p_target_username` and `p_is_dev` (boolean)
- Owner-only restriction is enforced in the edge function, not the DB function

### 5. Column privileges
- `is_dev` is added to the column-level privilege lockdown (no client UPDATE)

### 6. Security
- RLS already enabled on profiles; no policy changes needed
- `is_dev` column has UPDATE revoked from anon and authenticated roles
*/

-- 1. Add is_dev column
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS is_dev boolean NOT NULL DEFAULT false;

-- 2. Migrate existing 'dev' verification_type to is_dev
UPDATE profiles SET is_dev = true WHERE verification_type = 'dev';
UPDATE profiles SET verification_type = NULL, verification_reason = NULL WHERE verification_type = 'dev';

-- 3. Revoke client UPDATE on is_dev (column-level privilege lockdown)
REVOKE UPDATE (is_dev) ON profiles FROM anon, authenticated;

-- 4. Update sync_verified_flag to consider is_dev
CREATE OR REPLACE FUNCTION sync_verified_flag()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.verification_type IS NOT NULL OR NEW.is_dev = true THEN
    NEW.verified := true;
  ELSE
    NEW.verified := false;
  END IF;
  RETURN NEW;
END;
$$;

-- 5. Update the trigger to fire on is_dev changes too
DROP TRIGGER IF EXISTS profiles_sync_verified ON profiles;
CREATE TRIGGER profiles_sync_verified
  BEFORE INSERT OR UPDATE OF verification_type, is_dev ON profiles
  FOR EACH ROW EXECUTE FUNCTION sync_verified_flag();

-- 6. Update set_verification_badge: remove owner block, remove 'dev' from valid types
CREATE OR REPLACE FUNCTION set_verification_badge(
  p_target_username text,
  p_verification_type text,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target record;
  v_valid_types text[] := ARRAY['official', 'content_creator', 'sponsor'];
BEGIN
  SELECT id, role INTO v_target FROM profiles WHERE lower(username) = lower(p_target_username);
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'User not found.');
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

-- 7. Create set_dev_badge function
CREATE OR REPLACE FUNCTION set_dev_badge(
  p_target_username text,
  p_is_dev boolean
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

  UPDATE profiles SET is_dev = p_is_dev WHERE id = v_target.id;
  RETURN jsonb_build_object('success', true, 'message', CASE WHEN p_is_dev THEN 'DEV badge assigned.' ELSE 'DEV badge removed.' END);
END;
$$;

-- Revoke EXECUTE on set_dev_badge from anon and authenticated
REVOKE EXECUTE ON FUNCTION set_dev_badge(text, boolean) FROM anon, authenticated;
