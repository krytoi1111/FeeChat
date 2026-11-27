/*
# Fix EXECUTE permissions on add_badge and remove_badge

CREATE FUNCTION grants EXECUTE to PUBLIC by default. REVOKE from anon/authenticated
alone doesn't help because PUBLIC still has the grant. This revokes from PUBLIC
and grants only to the service_role.
*/

REVOKE EXECUTE ON FUNCTION add_badge(text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION remove_badge(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION add_badge(text, text) TO service_role;
GRANT EXECUTE ON FUNCTION remove_badge(text, text) TO service_role;
