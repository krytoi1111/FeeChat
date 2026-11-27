/*
# Pixo — Fix ambiguous create_notification function

## Problem
Migration 0006 created a 6-arg version of create_notification but did NOT drop
the original 5-arg version. PostgreSQL now sees two functions with overlapping
signatures, making calls like create_notification(uuid, uuid, unknown, uuid, uuid)
ambiguous. This causes:
- notify_on_reply trigger to fail → replies never get inserted (Bug 1)
- notify_on_comment trigger to fail → top-level comments also fail
- notify_on_like trigger to fail → likes may fail silently

## Fix
Drop the 5-arg version so only the 6-arg version (with p_chat_id default NULL)
remains. All existing callers pass 3-5 args, which resolve to the 6-arg version
with the remaining params defaulting to NULL.
*/

DROP FUNCTION IF EXISTS public.create_notification(uuid, uuid, text, uuid, uuid);

-- Verify only one version remains
DO $$
DECLARE
  fn_count int;
BEGIN
  SELECT count(*) INTO fn_count FROM pg_proc
  WHERE proname = 'create_notification' AND pronamespace = 'public'::regnamespace;
  IF fn_count <> 1 THEN
    RAISE EXCEPTION 'Expected 1 create_notification function, found %', fn_count;
  END IF;
END $$;
