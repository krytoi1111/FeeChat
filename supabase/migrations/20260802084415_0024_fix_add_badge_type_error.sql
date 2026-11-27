/*
# Fix add_badge function: type error in array check

The subquery `(SELECT badges FROM profiles WHERE id = v_target.id)` returns text[]
but the ANY() operator needs a properly typed array variable. Fix by using a
DECLARE variable instead.
*/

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
  v_current_badges text[];
BEGIN
  SELECT id, badges INTO v_target FROM profiles WHERE lower(username) = lower(p_target_username);
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'User not found.');
  END IF;

  IF p_badge IS NULL OR p_badge = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Badge type is required.');
  END IF;

  IF NOT (p_badge = ANY(v_valid_badges)) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid badge type.');
  END IF;

  v_current_badges := v_target.badges;

  IF NOT (p_badge = ANY(v_current_badges)) THEN
    UPDATE profiles SET badges = array_append(badges, p_badge) WHERE id = v_target.id;
  END IF;

  RETURN jsonb_build_object('success', true, 'message', 'Badge added.');
END;
$$;

-- Revoke and re-grant
REVOKE EXECUTE ON FUNCTION add_badge(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION add_badge(text, text) TO service_role;
