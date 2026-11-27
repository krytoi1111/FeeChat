/*
# Pixo — Comment Replies & Notification System

## Overview
Adds nested replies to comments (one level deep) and a full notification system
that tracks likes, comments, replies, and follows.

## Changes to `comments` table
- Adds `parent_comment_id` (uuid, nullable, FK → comments.id ON DELETE CASCADE).
  When NULL, the comment is a top-level comment. When set, it's a reply to
  another comment.

## New Table: `notifications`
Stores permanent notifications for each user.
- `id` (uuid, PK)
- `user_id` (uuid, FK → profiles) — the recipient of the notification.
- `actor_id` (uuid, FK → profiles) — who triggered the notification.
- `type` (text) — one of: 'like', 'comment', 'reply', 'follow'.
- `post_id` (uuid, FK → posts, nullable) — related post (for like/comment/reply).
- `comment_id` (uuid, FK → comments, nullable) — related comment (for reply).
- `read` (boolean, DEFAULT false) — whether the user has seen it.
- `created_at` (timestamptz, DEFAULT now())
- UNIQUE (user_id, actor_id, type, post_id, comment_id) — prevents duplicate
  notifications for the same action (e.g. liking/unliking/liking again only
  creates one notification).

## Security (RLS)
- notifications: owner-scoped — users can only read/update their own notifications.
  INSERT is done via triggers (SECURITY DEFINER), not by the client directly.
- comments: existing policies already cover replies since they use the same table.

## Triggers
- `notify_on_like` — after INSERT on likes, creates a 'like' notification
  (skipped if user likes their own post).
- `notify_on_comment` — after INSERT on comments, creates a 'comment' notification
  (skipped if user comments on their own post; skipped if comment has a parent —
  that's a reply, handled by the reply trigger).
- `notify_on_reply` — after INSERT on comments with parent_comment_id set,
  creates a 'reply' notification to the parent comment's author (skipped if
  replying to own comment).
- `notify_on_follow` — after INSERT on follows, creates a 'follow' notification
  (skipped if following yourself, which is prevented by a CHECK constraint anyway).
*/

-- ============================================================
-- Add parent_comment_id to comments for replies
-- ============================================================
ALTER TABLE comments
  ADD COLUMN IF NOT EXISTS parent_comment_id uuid REFERENCES comments(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS comments_parent_idx ON comments (parent_comment_id) WHERE parent_comment_id IS NOT NULL;

-- ============================================================
-- Notifications table
-- ============================================================
CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  actor_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('like', 'comment', 'reply', 'follow')),
  post_id uuid REFERENCES posts(id) ON DELETE CASCADE,
  comment_id uuid REFERENCES comments(id) ON DELETE CASCADE,
  read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, actor_id, type, post_id, comment_id)
);

ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "notifications_owner_select" ON notifications;
CREATE POLICY "notifications_owner_select"
ON notifications FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "notifications_owner_update" ON notifications;
CREATE POLICY "notifications_owner_update"
ON notifications FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "notifications_owner_delete" ON notifications;
CREATE POLICY "notifications_owner_delete"
ON notifications FOR DELETE
TO authenticated USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS notifications_user_unread_idx ON notifications (user_id) WHERE read = false;
CREATE INDEX IF NOT EXISTS notifications_user_created_idx ON notifications (user_id, created_at DESC);

-- ============================================================
-- Helper: create notification (skip self-notifications)
-- ============================================================
CREATE OR REPLACE FUNCTION public.create_notification(
  p_user_id uuid,
  p_actor_id uuid,
  p_type text,
  p_post_id uuid DEFAULT NULL,
  p_comment_id uuid DEFAULT NULL
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Don't notify yourself
  IF p_user_id = p_actor_id THEN RETURN; END IF;

  INSERT INTO public.notifications (user_id, actor_id, type, post_id, comment_id)
  VALUES (p_user_id, p_actor_id, p_type, p_post_id, p_comment_id)
  ON CONFLICT (user_id, actor_id, type, post_id, comment_id) DO NOTHING;
END;
$$;

-- ============================================================
-- Trigger: notify on like
-- ============================================================
CREATE OR REPLACE FUNCTION public.notify_on_like()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  post_owner uuid;
BEGIN
  SELECT user_id INTO post_owner FROM public.posts WHERE id = NEW.post_id;
  IF post_owner IS NULL THEN RETURN NEW; END IF;
  PERFORM public.create_notification(post_owner, NEW.user_id, 'like', NEW.post_id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_like_insert ON likes;
CREATE TRIGGER on_like_insert
AFTER INSERT ON likes
FOR EACH ROW EXECUTE FUNCTION public.notify_on_like();

-- ============================================================
-- Trigger: notify on comment (top-level comment on a post)
-- ============================================================
CREATE OR REPLACE FUNCTION public.notify_on_comment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  post_owner uuid;
BEGIN
  -- Only for top-level comments (no parent)
  IF NEW.parent_comment_id IS NOT NULL THEN RETURN NEW; END IF;

  SELECT user_id INTO post_owner FROM public.posts WHERE id = NEW.post_id;
  IF post_owner IS NULL THEN RETURN NEW; END IF;
  PERFORM public.create_notification(post_owner, NEW.user_id, 'comment', NEW.post_id, NEW.id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_comment_insert ON comments;
CREATE TRIGGER on_comment_insert
AFTER INSERT ON comments
FOR EACH ROW EXECUTE FUNCTION public.notify_on_comment();

-- ============================================================
-- Trigger: notify on reply (reply to another comment)
-- ============================================================
CREATE OR REPLACE FUNCTION public.notify_on_reply()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  parent_author uuid;
BEGIN
  -- Only for replies (has parent)
  IF NEW.parent_comment_id IS NULL THEN RETURN NEW; END IF;

  SELECT user_id INTO parent_author FROM public.comments WHERE id = NEW.parent_comment_id;
  IF parent_author IS NULL THEN RETURN NEW; END IF;
  PERFORM public.create_notification(parent_author, NEW.user_id, 'reply', NEW.post_id, NEW.id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_reply_insert ON comments;
CREATE TRIGGER on_reply_insert
AFTER INSERT ON comments
FOR EACH ROW EXECUTE FUNCTION public.notify_on_reply();

-- ============================================================
-- Trigger: notify on follow
-- ============================================================
CREATE OR REPLACE FUNCTION public.notify_on_follow()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.create_notification(NEW.following_id, NEW.follower_id, 'follow');
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_follow_insert ON follows;
CREATE TRIGGER on_follow_insert
AFTER INSERT ON follows
FOR EACH ROW EXECUTE FUNCTION public.notify_on_follow();
