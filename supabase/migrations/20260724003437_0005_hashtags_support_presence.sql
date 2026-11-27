/*
# Pixo — Hashtags, Support Chat, and User Presence

## Overview
Adds three systems: hashtag extraction and search, a support chat system,
and user presence tracking for online status.

## New Tables

### hashtags
Stores unique hashtags extracted from posts.
- `id` (uuid, PK)
- `tag` (text, UNIQUE, NOT NULL) — the tag text without the # symbol, lowercased.
- `created_at` (timestamptz)

### post_hashtags
Junction table linking posts to hashtags (many-to-many).
- `post_id` (uuid, FK → posts, ON DELETE CASCADE)
- `tag` (text, FK → hashtags.tag, ON DELETE CASCADE)
- `created_at` (timestamptz)
- PK (post_id, tag)

### support_chats
One support chat per user.
- `id` (uuid, PK)
- `user_id` (uuid, FK → profiles, UNIQUE, ON DELETE CASCADE)
- `created_at` (timestamptz)
- `last_message_at` (timestamptz, DEFAULT now()) — for sorting

### support_messages
Messages in support chats.
- `id` (uuid, PK)
- `chat_id` (uuid, FK → support_chats, ON DELETE CASCADE)
- `sender_id` (uuid, FK → profiles, ON DELETE CASCADE) — who sent the message
- `content` (text, NOT NULL)
- `is_from_support` (boolean, DEFAULT false) — true if sent by support team
- `read` (boolean, DEFAULT false)
- `created_at` (timestamptz)

### user_presence
Tracks which users are currently online.
- `user_id` (uuid, PK, FK → profiles, ON DELETE CASCADE)
- `last_seen` (timestamptz, DEFAULT now()) — updated every 30s by the client
- A user is "online" if last_seen is within the last 2 minutes.

## Security (RLS)
- hashtags: public read, no client writes (populated by trigger).
- post_hashtags: public read, no client writes (populated by trigger).
- support_chats: owner can read/insert their own chat.
- support_messages: chat participant can read; owner can insert; support (owner/mod) can read all and insert as support.
- user_presence: owner can read/upsert their own row; anyone can read (for online status).

## Triggers
- `extract_hashtags` — after INSERT/UPDATE on posts, parses content for #hashtags
  and inserts into hashtags + post_hashtags tables.
*/
-- ============================================================
-- HASHTAGS
-- ============================================================
CREATE TABLE IF NOT EXISTS hashtags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tag text UNIQUE NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE hashtags ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "hashtags_public_read" ON hashtags;
CREATE POLICY "hashtags_public_read"
ON hashtags FOR SELECT
TO anon, authenticated USING (true);

CREATE TABLE IF NOT EXISTS post_hashtags (
  post_id uuid NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  tag text NOT NULL REFERENCES hashtags(tag) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, tag)
);

ALTER TABLE post_hashtags ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "post_hashtags_public_read" ON post_hashtags;
CREATE POLICY "post_hashtags_public_read"
ON post_hashtags FOR SELECT
TO anon, authenticated USING (true);

CREATE INDEX IF NOT EXISTS post_hashtags_tag_idx ON post_hashtags (tag);

-- ============================================================
-- HASHTAG EXTRACTION TRIGGER
-- ============================================================
CREATE OR REPLACE FUNCTION public.extract_hashtags()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  tag_text text;
  lower_tag text;
BEGIN
  -- Remove old hashtag links for this post
  DELETE FROM public.post_hashtags WHERE post_id = NEW.id;

  -- Extract hashtags using regex: # followed by word characters
  FOR tag_text IN
    SELECT LOWER(match[1])
    FROM regexp_matches(NEW.content, '#([A-Za-z0-9_А-Яа-яёЁ]+)', 'g') AS match
  LOOP
    -- Insert hashtag if not exists
    INSERT INTO public.hashtags (tag) VALUES (tag_text)
    ON CONFLICT (tag) DO NOTHING;

    -- Link post to hashtag
    INSERT INTO public.post_hashtags (post_id, tag)
    VALUES (NEW.id, tag_text)
    ON CONFLICT DO NOTHING;
  END LOOP;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_post_hashtag_extract ON posts;
CREATE TRIGGER on_post_hashtag_extract
AFTER INSERT OR UPDATE OF content ON posts
FOR EACH ROW EXECUTE FUNCTION public.extract_hashtags();

-- ============================================================
-- SUPPORT CHATS
-- ============================================================
CREATE TABLE IF NOT EXISTS support_chats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_message_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE support_chats ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "support_chats_owner_select" ON support_chats;
CREATE POLICY "support_chats_owner_select"
ON support_chats FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "support_chats_owner_insert" ON support_chats;
CREATE POLICY "support_chats_owner_insert"
ON support_chats FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

-- Admins (owner/moderator) can read all support chats
DROP POLICY IF EXISTS "support_chats_admin_select" ON support_chats;
CREATE POLICY "support_chats_admin_select"
ON support_chats FOR SELECT
TO authenticated USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role IN ('owner', 'moderator'))
);

CREATE INDEX IF NOT EXISTS support_chats_last_msg_idx ON support_chats (last_message_at DESC);

-- ============================================================
-- SUPPORT MESSAGES
-- ============================================================
CREATE TABLE IF NOT EXISTS support_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_id uuid NOT NULL REFERENCES support_chats(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  content text NOT NULL,
  is_from_support boolean NOT NULL DEFAULT false,
  read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE support_messages ENABLE ROW LEVEL SECURITY;

-- Users can read messages in their own chat
DROP POLICY IF EXISTS "support_messages_owner_select" ON support_messages;
CREATE POLICY "support_messages_owner_select"
ON support_messages FOR SELECT
TO authenticated USING (
  EXISTS (SELECT 1 FROM public.support_chats WHERE id = support_messages.chat_id AND user_id = auth.uid())
);

-- Admins can read all support messages
DROP POLICY IF EXISTS "support_messages_admin_select" ON support_messages;
CREATE POLICY "support_messages_admin_select"
ON support_messages FOR SELECT
TO authenticated USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role IN ('owner', 'moderator'))
);

-- Users can insert messages in their own chat (is_from_support = false)
DROP POLICY IF EXISTS "support_messages_owner_insert" ON support_messages;
CREATE POLICY "support_messages_owner_insert"
ON support_messages FOR INSERT
TO authenticated WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.support_chats
    WHERE id = support_messages.chat_id
    AND user_id = auth.uid()
  )
  AND sender_id = auth.uid()
  AND is_from_support = false
);

-- Admins can insert messages as support
DROP POLICY IF EXISTS "support_messages_admin_insert" ON support_messages;
CREATE POLICY "support_messages_admin_insert"
ON support_messages FOR INSERT
TO authenticated WITH CHECK (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role IN ('owner', 'moderator'))
  AND is_from_support = true
);

-- Admins can update messages (mark as read)
DROP POLICY IF EXISTS "support_messages_admin_update" ON support_messages;
CREATE POLICY "support_messages_admin_update"
ON support_messages FOR UPDATE
TO authenticated USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role IN ('owner', 'moderator'))
);

-- Users can update read status of messages in their own chat
DROP POLICY IF EXISTS "support_messages_owner_update" ON support_messages;
CREATE POLICY "support_messages_owner_update"
ON support_messages FOR UPDATE
TO authenticated USING (
  EXISTS (SELECT 1 FROM public.support_chats WHERE id = support_messages.chat_id AND user_id = auth.uid())
);

CREATE INDEX IF NOT EXISTS support_messages_chat_idx ON support_messages (chat_id, created_at);

-- ============================================================
-- USER PRESENCE
-- ============================================================
CREATE TABLE IF NOT EXISTS user_presence (
  user_id uuid PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  last_seen timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE user_presence ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "presence_public_read" ON user_presence;
CREATE POLICY "presence_public_read"
ON user_presence FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "presence_owner_upsert" ON user_presence;
CREATE POLICY "presence_owner_upsert"
ON user_presence FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "presence_owner_update" ON user_presence;
CREATE POLICY "presence_owner_update"
ON user_presence FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ============================================================
-- HELPER: update support chat last_message_at
-- ============================================================
CREATE OR REPLACE FUNCTION public.update_chat_timestamp()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.support_chats
  SET last_message_at = NEW.created_at
  WHERE id = NEW.chat_id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_support_message_insert ON support_messages;
CREATE TRIGGER on_support_message_insert
AFTER INSERT ON support_messages
FOR EACH ROW EXECUTE FUNCTION public.update_chat_timestamp();
