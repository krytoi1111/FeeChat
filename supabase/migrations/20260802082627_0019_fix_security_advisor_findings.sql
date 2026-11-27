/*
# Fix security advisor findings from migration 0018
*/

-- 1. Fix sync_verified_flag: add SET search_path
CREATE OR REPLACE FUNCTION sync_verified_flag()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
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

-- 2. Revoke EXECUTE on check_rate_limit from anon and authenticated
-- (only the service role / postgres should call it, via edge functions)
REVOKE EXECUTE ON FUNCTION check_rate_limit(text, text, int, int) FROM anon, authenticated;

-- 3. Add a deny-all policy on rate_limits so the advisor stops reporting "no policy"
-- (All access already revoked via GRANT, this is belt-and-suspenders)
CREATE POLICY "rate_limits_deny_all" ON rate_limits
  FOR ALL TO anon, authenticated
  USING (false)
  WITH CHECK (false);
