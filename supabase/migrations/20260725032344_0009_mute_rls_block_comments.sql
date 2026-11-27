/*
# Pixo — Enforce mute restrictions at the database level

## Overview
Muted users must not be able to write comments or replies. This migration
adds RLS policies that block comment inserts from muted users.

## Approach
Drop the existing comments_owner_insert policy and replace it with one
that also checks the user is not muted.
*/

DROP POLICY IF EXISTS "comments_owner_insert" ON comments;

CREATE POLICY "comments_owner_insert"
ON comments FOR INSERT
TO authenticated WITH CHECK (
  auth.uid() = user_id
  AND NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND muted = true
  )
);
