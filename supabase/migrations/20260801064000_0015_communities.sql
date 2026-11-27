/*
# Pixo — Communities Feature

## Overview
Adds a full Communities system to Pixo. Users can create communities with
their own name, unique username, avatar, banner, and description. Communities
have members (followers), roles (owner/admin/moderator/member), and their own
posts. Admins/owners of Pixo can verify communities with a special badge.

## New Tables

### communities
- `id` (uuid, PK)
- `username` (text, UNIQUE, NOT NULL) — unique community handle
- `display_name` (text, NOT NULL) — community name
- `description` (text, nullable) — community bio
- `avatar_url` (text, nullable)
- `banner_url` (text, nullable)
- `owner_id` (uuid, FK → profiles, NOT NULL) — community creator
- `verified` (boolean, DEFAULT false) — verification badge
- `created_at` (timestamptz, DEFAULT now())

### community_members
- `community_id` (uuid, FK → communities, ON DELETE CASCADE)
- `user_id` (uuid, FK → profiles, ON DELETE CASCADE)
- `role` (text, NOT NULL DEFAULT 'member') — 'owner' | 'admin' | 'moderator' | 'member'
- `created_at` (timestamptz, DEFAULT now())
- Composite PK (community_id, user_id)

### community_posts
- `id` (uuid, PK)
- `community_id` (uuid, FK → communities, ON DELETE CASCADE)
- `user_id` (uuid, FK → profiles, NOT NULL) — who posted
- `content` (text, NOT NULL)
- `image_url` (text, nullable)
- `created_at` (timestamptz, DEFAULT now())

## Security (RLS)
- communities: public read; owner can update; insert by authenticated (creator becomes owner).
- community_members: public read; authenticated can join (insert as member); owners/admins can delete members.
- community_posts: public read; community members with role admin/owner/moderator can insert; post author or community admin/owner can delete.

## Storage
- `community-avatars` bucket (public)
- `community-banners` bucket (public)
*/

-- ============================================================
-- COMMUNITIES (table first, policies after community_members exists)
-- ============================================================
CREATE TABLE IF NOT EXISTS communities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username text UNIQUE NOT NULL,
  display_name text NOT NULL,
  description text,
  avatar_url text,
  banner_url text,
  owner_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  verified boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE communities ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "communities_public_read" ON communities;
CREATE POLICY "communities_public_read"
ON communities FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "communities_authenticated_insert" ON communities;
CREATE POLICY "communities_authenticated_insert"
ON communities FOR INSERT
TO authenticated WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "communities_owner_delete" ON communities;
CREATE POLICY "communities_owner_delete"
ON communities FOR DELETE
TO authenticated USING (auth.uid() = owner_id);

CREATE INDEX IF NOT EXISTS communities_username_idx ON communities (username);
CREATE INDEX IF NOT EXISTS communities_owner_id_idx ON communities (owner_id);

-- ============================================================
-- COMMUNITY MEMBERS
-- ============================================================
CREATE TABLE IF NOT EXISTS community_members (
  community_id uuid NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member',
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (community_id, user_id)
);

ALTER TABLE community_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "community_members_public_read" ON community_members;
CREATE POLICY "community_members_public_read"
ON community_members FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "community_members_self_insert" ON community_members;
CREATE POLICY "community_members_self_insert"
ON community_members FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "community_members_update" ON community_members;
CREATE POLICY "community_members_update"
ON community_members FOR UPDATE
TO authenticated USING (
  auth.uid() = user_id
  OR EXISTS (
    SELECT 1 FROM community_members cm
    WHERE cm.community_id = community_members.community_id
    AND cm.user_id = auth.uid()
    AND cm.role IN ('owner', 'admin')
  )
) WITH CHECK (
  auth.uid() = user_id
  OR EXISTS (
    SELECT 1 FROM community_members cm
    WHERE cm.community_id = community_members.community_id
    AND cm.user_id = auth.uid()
    AND cm.role IN ('owner', 'admin')
  )
);

DROP POLICY IF EXISTS "community_members_delete" ON community_members;
CREATE POLICY "community_members_delete"
ON community_members FOR DELETE
TO authenticated USING (
  auth.uid() = user_id
  OR EXISTS (
    SELECT 1 FROM community_members cm
    WHERE cm.community_id = community_members.community_id
    AND cm.user_id = auth.uid()
    AND cm.role IN ('owner', 'admin', 'moderator')
  )
);

CREATE INDEX IF NOT EXISTS community_members_user_id_idx ON community_members (user_id);
CREATE INDEX IF NOT EXISTS community_members_community_id_idx ON community_members (community_id);

-- Now add the UPDATE policy on communities that references community_members
DROP POLICY IF EXISTS "communities_owner_update" ON communities;
CREATE POLICY "communities_owner_update"
ON communities FOR UPDATE
TO authenticated USING (
  auth.uid() = owner_id
  OR EXISTS (
    SELECT 1 FROM community_members
    WHERE community_members.community_id = communities.id
    AND community_members.user_id = auth.uid()
    AND community_members.role IN ('owner', 'admin')
  )
) WITH CHECK (
  auth.uid() = owner_id
  OR EXISTS (
    SELECT 1 FROM community_members
    WHERE community_members.community_id = communities.id
    AND community_members.user_id = auth.uid()
    AND community_members.role IN ('owner', 'admin')
  )
);

-- ============================================================
-- COMMUNITY POSTS
-- ============================================================
CREATE TABLE IF NOT EXISTS community_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id uuid NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES profiles(id) ON DELETE CASCADE,
  content text NOT NULL,
  image_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE community_posts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "community_posts_public_read" ON community_posts;
CREATE POLICY "community_posts_public_read"
ON community_posts FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "community_posts_insert" ON community_posts;
CREATE POLICY "community_posts_insert"
ON community_posts FOR INSERT
TO authenticated WITH CHECK (
  EXISTS (
    SELECT 1 FROM community_members
    WHERE community_members.community_id = community_posts.community_id
    AND community_members.user_id = auth.uid()
    AND community_members.role IN ('owner', 'admin', 'moderator')
  )
);

DROP POLICY IF EXISTS "community_posts_delete" ON community_posts;
CREATE POLICY "community_posts_delete"
ON community_posts FOR DELETE
TO authenticated USING (
  auth.uid() = user_id
  OR EXISTS (
    SELECT 1 FROM community_members
    WHERE community_members.community_id = community_posts.community_id
    AND community_members.user_id = auth.uid()
    AND community_members.role IN ('owner', 'admin')
  )
);

CREATE INDEX IF NOT EXISTS community_posts_community_id_idx ON community_posts (community_id, created_at DESC);

-- ============================================================
-- STORAGE BUCKETS for communities
-- ============================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('community-avatars', 'community-avatars', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public)
VALUES ('community-banners', 'community-banners', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "community_avatars_read" ON storage.objects;
CREATE POLICY "community_avatars_read" ON storage.objects
  FOR SELECT TO anon, authenticated USING (bucket_id = 'community-avatars');

DROP POLICY IF EXISTS "community_avatars_insert" ON storage.objects;
CREATE POLICY "community_avatars_insert" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (bucket_id = 'community-avatars' AND auth.uid()::text = (storage.foldername(name))[1]);

DROP POLICY IF EXISTS "community_avatars_update" ON storage.objects;
CREATE POLICY "community_avatars_update" ON storage.objects
  FOR UPDATE TO authenticated USING (bucket_id = 'community-avatars' AND auth.uid()::text = (storage.foldername(name))[1]);

DROP POLICY IF EXISTS "community_avatars_delete" ON storage.objects;
CREATE POLICY "community_avatars_delete" ON storage.objects
  FOR DELETE TO authenticated USING (bucket_id = 'community-avatars' AND auth.uid()::text = (storage.foldername(name))[1]);

DROP POLICY IF EXISTS "community_banners_read" ON storage.objects;
CREATE POLICY "community_banners_read" ON storage.objects
  FOR SELECT TO anon, authenticated USING (bucket_id = 'community-banners');

DROP POLICY IF EXISTS "community_banners_insert" ON storage.objects;
CREATE POLICY "community_banners_insert" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (bucket_id = 'community-banners' AND auth.uid()::text = (storage.foldername(name))[1]);

DROP POLICY IF EXISTS "community_banners_update" ON storage.objects;
CREATE POLICY "community_banners_update" ON storage.objects
  FOR UPDATE TO authenticated USING (bucket_id = 'community-banners' AND auth.uid()::text = (storage.foldername(name))[1]);

DROP POLICY IF EXISTS "community_banners_delete" ON storage.objects;
CREATE POLICY "community_banners_delete" ON storage.objects
  FOR DELETE TO authenticated USING (bucket_id = 'community-banners' AND auth.uid()::text = (storage.foldername(name))[1]);
