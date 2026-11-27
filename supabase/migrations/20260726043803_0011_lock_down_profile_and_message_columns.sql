/*
# Pixo - Lock down sensitive columns (privilege escalation fix)

## Problem
The profiles_owner_update RLS policy is WITH CHECK (auth.uid() = id) with no
column restriction. Combined with Supabase's default table-level UPDATE grant
to authenticated, ANY signed-in user can run:
    update profiles set role='owner', banned=false, verified=true where id=auth.uid()
and promote themselves to owner / unban themselves / self-verify, completely
bypassing the admin edge function. This is a critical privilege escalation.

Same class of bug on support_messages: the support_messages_owner_update policy
has no WITH CHECK, so a user can rewrite sender_id or flip is_from_support on
messages in their own chat (impersonation).

## Fix
Revoke the broad table-level UPDATE grants and re-grant UPDATE on only the safe
columns. RLS still governs row access; column grants now govern column access.
Admin actions go through the service-role admin edge function, which bypasses
both RLS and column grants, so admin workflows are unaffected.

- profiles: authenticated may only update username, display_name, bio,
  avatar_url, banner_url. The role, verified, banned, muted, ban_reason,
  ban_expires_at, mute_reason, mute_expires_at columns are server-only.
- support_messages: authenticated may only update the read column.
- notifications: authenticated may only update the read column.
*/

REVOKE UPDATE ON profiles FROM anon, authenticated;
GRANT UPDATE (username, display_name, bio, avatar_url, banner_url) ON profiles TO authenticated;

REVOKE UPDATE ON support_messages FROM anon, authenticated;
GRANT UPDATE (read) ON support_messages TO authenticated;

REVOKE UPDATE ON notifications FROM anon, authenticated;
GRANT UPDATE (read) ON notifications TO authenticated;
