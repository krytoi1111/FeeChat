/*
# Avatar Frame Shop

## 1. Avatar Frames catalog
- `avatar_frames` table: id, name, style, price, description, created_at
  - Stores frame definitions. `style` is a text key (gold, silver, neon, etc.) used by the frontend for CSS rendering.
  - Seeded with 6 frames across 3 styles (Gold, Silver, Neon).

## 2. User frame ownership
- `user_frames` table: user_id (FK profiles), frame_id (FK avatar_frames), purchased_at
  - Composite PK (user_id, frame_id) — one ownership record per user per frame.
  - RLS: users can read and insert their own rows only.

## 3. Active frame on profile
- `profiles.frame_style` text column (nullable)
  - Denormalized style key of the currently equipped frame, so avatar rendering needs no extra join.
  - Updated when a user equips a frame. Revoked from anon/authenticated UPDATE (goes through a SECURITY DEFINER function or edge function).

## 4. Security
- RLS enabled on avatar_frames: public SELECT (anon + authenticated), no client INSERT/UPDATE/DELETE.
- RLS enabled on user_frames: users read/insert own rows only.
- profiles.frame_style UPDATE revoked from anon/authenticated (managed via edge function with service_role).
*/

-- 1. Avatar frames catalog
CREATE TABLE IF NOT EXISTS avatar_frames (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  style text NOT NULL,
  price integer NOT NULL DEFAULT 0,
  description text NOT NULL DEFAULT '',
  created_at timestamptz DEFAULT now()
);

ALTER TABLE avatar_frames ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_read_avatar_frames" ON avatar_frames;
CREATE POLICY "public_read_avatar_frames" ON avatar_frames
  FOR SELECT TO anon, authenticated USING (true);

-- 2. User frame ownership
CREATE TABLE IF NOT EXISTS user_frames (
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  frame_id uuid NOT NULL REFERENCES avatar_frames(id) ON DELETE CASCADE,
  purchased_at timestamptz DEFAULT now(),
  PRIMARY KEY (user_id, frame_id)
);

ALTER TABLE user_frames ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_user_frames" ON user_frames;
CREATE POLICY "select_own_user_frames" ON user_frames
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_user_frames" ON user_frames;
CREATE POLICY "insert_own_user_frames" ON user_frames
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_user_frames" ON user_frames;
CREATE POLICY "delete_own_user_frames" ON user_frames
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- 3. Active frame style on profiles
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS frame_style text;
REVOKE UPDATE (frame_style) ON profiles FROM anon, authenticated;

-- 4. Seed frames
INSERT INTO avatar_frames (name, style, price, description) VALUES
  ('Gold',     'gold',   500, 'A luxurious golden frame that signals prestige.'),
  ('Gold Pro', 'gold2',  1000, 'An elevated golden frame with a radiant double-ring finish.'),
  ('Silver',   'silver', 300, 'A sleek silver frame with a polished metallic look.'),
  ('Silver Pro', 'silver2', 600, 'A refined silver frame with a brilliant dual-tone shine.'),
  ('Neon',     'neon',   400, 'A vibrant neon frame with an electric glowing edge.'),
  ('Neon Pro', 'neon2',  800, 'An intensified neon frame with a pulsing, animated glow.')
ON CONFLICT DO NOTHING;
