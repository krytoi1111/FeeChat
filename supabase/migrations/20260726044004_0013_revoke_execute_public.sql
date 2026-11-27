/*
# Pixo - Revoke EXECUTE on SECURITY DEFINER functions from PUBLIC

The previous migration revoked EXECUTE from anon and authenticated, but
PostgreSQL functions default to GRANT EXECUTE TO PUBLIC, which both roles
inherit. Revoke from PUBLIC so no client role can invoke them; trigger
invocation runs as the function owner and is unaffected.
*/

REVOKE EXECUTE ON FUNCTION public.create_notification(uuid, uuid, text, uuid, uuid, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.extract_hashtags() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.notify_on_comment() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.notify_on_follow() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.notify_on_like() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.notify_on_reply() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.notify_on_support_reply() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.update_chat_timestamp() FROM PUBLIC;
