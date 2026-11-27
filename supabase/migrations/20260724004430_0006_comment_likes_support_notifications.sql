/*
# Pixo — Comment Likes, Nested Replies, Support Reply Notifications

## Overview
1. Adds a `comment_likes` table so users can like any comment or reply.
2. Adds a `support_reply` notification type for when support replies to a user.
3. Adds a trigger to create that notification automatically when support sends a message.

## New Table: `comment_likes`
Likes on comments (one per user per comment).
- `comment_id` (uuid, FK → comments, ON DELETE CASCADE)
- `user_id` (uuid, FK → profiles, ON DELETE CASCADE)
- `created_at` (timestamptz)
- PK (comment_id, user_id)

## Changes to `notifications` table
- Adds 'support_reply' to the allowed `type` values.
- Adds `chat_id` (uuid, FK → support_chats, nullable) for support notifications.

## Trigger: `notify_on_support_reply`
After INSERT on `support_messages` where `is_from_support = true`, creates
a 'support_reply' notification to the chat owner.
*/

-- ============================================================
-- COMMENT LIKES
-- ============================================================
CREATE TABLE IF NOT EXISTS comment_likes (
  comment_id uuid NOT NULL REFERENCES comments(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (comment_id, user_id)
);

ALTER TABLE comment_likes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "comment_likes_public_read" ON comment_likes;
CREATE POLICY "comment_likes_public_read"
ON comment_likes FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "comment_likes_owner_insert" ON comment_likes;
CREATE POLICY "comment_likes_owner_insert"
ON comment_likes FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "comment_likes_owner_delete" ON comment_likes;
CREATE POLICY "comment_likes_owner_delete"
ON comment_likes FOR DELETE
TO authenticated USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS comment_likes_comment_idx ON comment_likes (comment_id);
CREATE INDEX IF NOT EXISTS comment_likes_user_idx ON comment_likes (user_id);

-- ============================================================
-- NOTIFICATION: support_reply type + chat_id column
-- ============================================================

-- Add chat_id column
ALTER TABLE notifications
  ADD COLUMN IF NOT EXISTS chat_id uuid REFERENCES support_chats(id) ON DELETE CASCADE;

-- Update the CHECK constraint to include 'support_reply'
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'notifications_type_check'
  ) THEN
    ALTER TABLE notifications DROP CONSTRAINT notifications_type_check;
  END IF;
END $$;

ALTER TABLE notifications
  ADD CONSTRAINT notifications_type_check
  CHECK (type IN ('like', 'comment', 'reply', 'follow', 'support_reply'));

-- Update the UNIQUE constraint to account for chat_id
-- Drop old, create new that includes chat_id
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'notifications_user_id_actor_id_type_post_id_comment_id_key'
  ) THEN
    ALTER TABLE notifications DROP CONSTRAINT notifications_user_id_actor_id_type_post_id_comment_id_key;
  END IF;
END $$;

-- Add new unique constraint including chat_id (use COALESCE for nullable columns)
CREATE UNIQUE INDEX IF NOT EXISTS notifications_unique_idx
  ON notifications (user_id, actor_id, type, COALESCE(post_id, '00000000-0000-0000-0000-000000000000'::uuid), COALESCE(comment_id, '00000000-0000-0000-0000-000000000000'::uuid), COALESCE(chat_id, '00000000-0000-0000-0000-000000000000'::uuid));

-- ============================================================
-- TRIGGER: notify on support reply
-- ============================================================
CREATE OR REPLACE FUNCTION public.notify_on_support_reply()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  chat_owner uuid;
  chat_id_val uuid;
BEGIN
  -- Only notify when support sends a message
  IF NEW.is_from_support = false THEN RETURN NEW; END IF;

  SELECT user_id, id INTO chat_owner, chat_id_val FROM public.support_chats WHERE id = NEW.chat_id;
  IF chat_owner IS NULL THEN RETURN NEW; END IF;

  -- Don't notify yourself (shouldn't happen, but safe)
  IF chat_owner = NEW.sender_id THEN RETURN NEW; END IF;

  PERFORM public.create_notification(chat_owner, NEW.sender_id, 'support_reply', NULL, NULL, chat_id_val);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_support_reply_insert ON support_messages;
CREATE TRIGGER on_support_reply_insert
AFTER INSERT ON support_messages
FOR EACH ROW EXECUTE FUNCTION public.notify_on_support_reply();

-- ============================================================
-- Update create_notification to accept chat_id
-- ============================================================
CREATE OR REPLACE FUNCTION public.create_notification(
  p_user_id uuid,
  p_actor_id uuid,
  p_type text,
  p_post_id uuid DEFAULT NULL,
  p_comment_id uuid DEFAULT NULL,
  p_chat_id uuid DEFAULT NULL
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_user_id = p_actor_id THEN RETURN; END IF;

  INSERT INTO public.notifications (user_id, actor_id, type, post_id, comment_id, chat_id)
  VALUES (p_user_id, p_actor_id, p_type, p_post_id, p_comment_id, p_chat_id)
  ON CONFLICT DO NOTHING;
END;
$$;
