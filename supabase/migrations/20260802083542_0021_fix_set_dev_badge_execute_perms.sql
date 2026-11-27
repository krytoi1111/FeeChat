/*
# Fix EXECUTE permissions on set_dev_badge

The previous migration created set_dev_badge but the REVOKE didn't take effect
because the function was recreated after the REVOKE statement. This migration
re-applies the REVOKE to ensure anon and authenticated roles cannot execute it.
*/

REVOKE EXECUTE ON FUNCTION set_dev_badge(text, boolean) FROM anon, authenticated;
