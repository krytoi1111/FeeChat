/*
# Fix EXECUTE permissions on add_badge and remove_badge (attempt 2)

The functions still have explicit EXECUTE grants to anon and authenticated roles.
This migration revokes those explicit grants.
*/

REVOKE EXECUTE ON FUNCTION add_badge(text, text) FROM anon;
REVOKE EXECUTE ON FUNCTION add_badge(text, text) FROM authenticated;
REVOKE EXECUTE ON FUNCTION remove_badge(text, text) FROM anon;
REVOKE EXECUTE ON FUNCTION remove_badge(text, text) FROM authenticated;
REVOKE EXECUTE ON FUNCTION add_badge(text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION remove_badge(text, text) FROM PUBLIC;
