/*
# Pixo — Enforce mute restrictions on posts

Muted users cannot create posts either. This updates the posts insert
RLS policy to block muted users.
*/

DROP POLICY IF EXISTS "posts_owner_insert" ON posts;

CREATE POLICY "posts_owner_insert"
ON posts FOR INSERT
TO authenticated WITH CHECK (
  auth.uid() = user_id
  AND NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND muted = true
  )
);
