/*
# Pixo — Initial Schema

## Overview
Creates the full database schema for Pixo, a social media platform. Includes user
profiles (extending Supabase Auth), posts, comments, likes, and follows. Also sets up
storage buckets for avatars and banners, plus a trigger to auto-create a profile row
whenever a new auth user signs up.

## Tables

### profiles
Extends `auth.users` with public profile data.
- `id` (uuid, PK, FK → auth.users) — one-to-one with the auth user.
- `username` (text, UNIQUE, NOT NULL) — login handle, must be unique.
- `display_name` (text, NOT NULL) — shown publicly, does not need to be unique.
- `email` (text, nullable) — optional linked email.
- `bio` (text, nullable) — user biography.
- `avatar_url` (text, nullable) — public URL of avatar image.
- `banner_url` (text, nullable) — public URL of banner image.
- `created_at` (timestamptz) — registration date.

### posts
User-authored posts.
- `id` (uuid, PK)
- `user_id` (uuid, FK → profiles, DEFAULT auth.uid())
- `content` (text, NOT NULL)
- `image_url` (text, nullable)
- `created_at` (timestamptz)

### comments
Comments on posts.
- `id` (uuid, PK)
- `post_id` (uuid, FK → posts, ON DELETE CASCADE)
- `user_id` (uuid, FK → profiles, DEFAULT auth.uid())
- `content` (text, NOT NULL)
- `created_at` (timestamptz)

### likes
Likes on posts (one per user per post).
- `post_id` (uuid, FK → posts, ON DELETE CASCADE)
- `user_id` (uuid, FK → profiles, DEFAULT auth.uid())
- `created_at` (timestamptz)
- Composite PK (post_id, user_id).

### follows
Follow relationships between users.
- `follower_id` (uuid, FK → profiles, ON DELETE CASCADE)
- `following_id` (uuid, FK → profiles, ON DELETE CASCADE)
- `created_at` (timestamptz)
- Composite PK (follower_id, following_id).

## Security (RLS)
- profiles: public read; owners can update their own row.
- posts: public read; owners can insert/update/delete their own.
- comments: public read; owners can insert/delete their own.
- likes: public read; owners can insert/delete their own.
- follows: public read; owners (follower) can insert/delete their own.

## Storage
- `avatars` bucket (public) for avatar images.
- `banners` bucket (public) for banner images.
- `post-images` bucket (public) for post images.
- Storage policies allow authenticated users to manage their own files.

## Triggers
- `handle_new_user` — after INSERT on auth.users, creates a matching profiles row.
*/

-- ============================================================
-- PROFILES
-- ============================================================
CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username text UNIQUE NOT NULL,
  display_name text NOT NULL,
  email text,
  bio text,
  avatar_url text,
  banner_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "profiles_public_read" ON profiles;
CREATE POLICY "profiles_public_read"
ON profiles FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "profiles_owner_update" ON profiles;
CREATE POLICY "profiles_owner_update"
ON profiles FOR UPDATE
TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- ============================================================
-- POSTS
-- ============================================================
CREATE TABLE IF NOT EXISTS posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES profiles(id) ON DELETE CASCADE,
  content text NOT NULL,
  image_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE posts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "posts_public_read" ON posts;
CREATE POLICY "posts_public_read"
ON posts FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "posts_owner_insert" ON posts;
CREATE POLICY "posts_owner_insert"
ON posts FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "posts_owner_update" ON posts;
CREATE POLICY "posts_owner_update"
ON posts FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "posts_owner_delete" ON posts;
CREATE POLICY "posts_owner_delete"
ON posts FOR DELETE
TO authenticated USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS posts_created_at_idx ON posts (created_at DESC);
CREATE INDEX IF NOT EXISTS posts_user_id_idx ON posts (user_id);

-- ============================================================
-- COMMENTS
-- ============================================================
CREATE TABLE IF NOT EXISTS comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES profiles(id) ON DELETE CASCADE,
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE comments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "comments_public_read" ON comments;
CREATE POLICY "comments_public_read"
ON comments FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "comments_owner_insert" ON comments;
CREATE POLICY "comments_owner_insert"
ON comments FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "comments_owner_delete" ON comments;
CREATE POLICY "comments_owner_delete"
ON comments FOR DELETE
TO authenticated USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS comments_post_id_idx ON comments (post_id, created_at);

-- ============================================================
-- LIKES
-- ============================================================
CREATE TABLE IF NOT EXISTS likes (
  post_id uuid NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);

ALTER TABLE likes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "likes_public_read" ON likes;
CREATE POLICY "likes_public_read"
ON likes FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "likes_owner_insert" ON likes;
CREATE POLICY "likes_owner_insert"
ON likes FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "likes_owner_delete" ON likes;
CREATE POLICY "likes_owner_delete"
ON likes FOR DELETE
TO authenticated USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS likes_user_id_idx ON likes (user_id);

-- ============================================================
-- FOLLOWS
-- ============================================================
CREATE TABLE IF NOT EXISTS follows (
  follower_id uuid NOT NULL DEFAULT auth.uid() REFERENCES profiles(id) ON DELETE CASCADE,
  following_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_id, following_id),
  CHECK (follower_id <> following_id)
);

ALTER TABLE follows ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "follows_public_read" ON follows;
CREATE POLICY "follows_public_read"
ON follows FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "follows_owner_insert" ON follows;
CREATE POLICY "follows_owner_insert"
ON follows FOR INSERT
TO authenticated WITH CHECK (auth.uid() = follower_id);

DROP POLICY IF EXISTS "follows_owner_delete" ON follows;
CREATE POLICY "follows_owner_delete"
ON follows FOR DELETE
TO authenticated USING (auth.uid() = follower_id);

CREATE INDEX IF NOT EXISTS follows_following_id_idx ON follows (following_id);

-- ============================================================
-- TRIGGER: auto-create profile on signup
-- ============================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, username, display_name, email)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'username', split_part(NEW.email, '@', 1)),
    COALESCE(NEW.raw_user_meta_data->>'display_name', COALESCE(NEW.raw_user_meta_data->>'username', 'New User')),
    NULLIF(NEW.email, '')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================
-- STORAGE BUCKETS
-- ============================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('avatars', 'avatars', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public)
VALUES ('banners', 'banners', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public)
VALUES ('post-images', 'post-images', true)
ON CONFLICT (id) DO NOTHING;

-- Storage policies: authenticated users can manage their own folder
DROP POLICY IF EXISTS "avatars_read" ON storage.objects;
CREATE POLICY "avatars_read" ON storage.objects
  FOR SELECT TO anon, authenticated USING (bucket_id = 'avatars');

DROP POLICY IF EXISTS "avatars_insert" ON storage.objects;
CREATE POLICY "avatars_insert" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (bucket_id = 'avatars' AND auth.uid()::text = (storage.foldername(name))[1]);

DROP POLICY IF EXISTS "avatars_update" ON storage.objects;
CREATE POLICY "avatars_update" ON storage.objects
  FOR UPDATE TO authenticated USING (bucket_id = 'avatars' AND auth.uid()::text = (storage.foldername(name))[1]);

DROP POLICY IF EXISTS "avatars_delete" ON storage.objects;
CREATE POLICY "avatars_delete" ON storage.objects
  FOR DELETE TO authenticated USING (bucket_id = 'avatars' AND auth.uid()::text = (storage.foldername(name))[1]);

DROP POLICY IF EXISTS "banners_read" ON storage.objects;
CREATE POLICY "banners_read" ON storage.objects
  FOR SELECT TO anon, authenticated USING (bucket_id = 'banners');

DROP POLICY IF EXISTS "banners_insert" ON storage.objects;
CREATE POLICY "banners_insert" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (bucket_id = 'banners' AND auth.uid()::text = (storage.foldername(name))[1]);

DROP POLICY IF EXISTS "banners_update" ON storage.objects;
CREATE POLICY "banners_update" ON storage.objects
  FOR UPDATE TO authenticated USING (bucket_id = 'banners' AND auth.uid()::text = (storage.foldername(name))[1]);

DROP POLICY IF EXISTS "banners_delete" ON storage.objects;
CREATE POLICY "banners_delete" ON storage.objects
  FOR DELETE TO authenticated USING (bucket_id = 'banners' AND auth.uid()::text = (storage.foldername(name))[1]);

DROP POLICY IF EXISTS "post_images_read" ON storage.objects;
CREATE POLICY "post_images_read" ON storage.objects
  FOR SELECT TO anon, authenticated USING (bucket_id = 'post-images');

DROP POLICY IF EXISTS "post_images_insert" ON storage.objects;
CREATE POLICY "post_images_insert" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (bucket_id = 'post-images' AND auth.uid()::text = (storage.foldername(name))[1]);

DROP POLICY IF EXISTS "post_images_delete" ON storage.objects;
CREATE POLICY "post_images_delete" ON storage.objects
  FOR DELETE TO authenticated USING (bucket_id = 'post-images' AND auth.uid()::text = (storage.foldername(name))[1]);
