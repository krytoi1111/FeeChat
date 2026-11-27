/*
# Fix EXECUTE permissions on set_dev_badge

CREATE FUNCTION grants EXECUTE to PUBLIC by default. REVOKE from anon/authenticated
alone doesn't help because PUBLIC still has the grant. This revokes from PUBLIC
and then grants only to the service_role.
*/

REVOKE EXECUTE ON FUNCTION set_dev_badge(text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION set_dev_badge(text, boolean) TO service_role;
