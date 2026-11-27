/*
# Pixo - Harden storage and SECURITY DEFINER functions

## 1. Public bucket SELECT policies allow listing all files
The avatars, banners, and post-images buckets are public, so object URLs are
served without RLS. The broad SELECT policies on storage.objects
(avatars_read, banners_read, post_images_read) only enable LIST operations,
which exposes every uploaded file path to any client. Drop them - getPublicUrl
access is unaffected.

## 2. SECURITY DEFINER functions callable via REST by anon and authenticated
Trigger/helper functions (create_notification, extract_hashtags,
handle_new_user, notify_on_comment, notify_on_follow, notify_on_like,
notify_on_reply, notify_on_support_reply, update_chat_timestamp) are
SECURITY DEFINER and inherited a default EXECUTE grant to PUBLIC, so anyone
could invoke them over /rest/v1/rpc/ and forge notifications, run hashtag
extraction out of context, etc. They are only meant to be called by database
triggers, not by clients. Revoke EXECUTE from anon and authenticated; trigger
invocation runs as the function owner and is unaffected.
*/

-- ============================================================
-- 1. Drop broad SELECT policies on public storage buckets
-- ============================================================
DROP POLICY IF EXISTS "avatars_read" ON storage.objects;
DROP POLICY IF EXISTS "banners_read" ON storage.objects;
DROP POLICY IF EXISTS "post_images_read" ON storage.objects;

-- ============================================================
-- 2. Revoke EXECUTE on SECURITY DEFINER functions from clients
-- ============================================================
REVOKE EXECUTE ON FUNCTION public.create_notification(uuid, uuid, text, uuid, uuid, uuid) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.extract_hashtags() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_on_comment() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_on_follow() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_on_like() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_on_reply() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_on_support_reply() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.update_chat_timestamp() FROM anon, authenticated;
