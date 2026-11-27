/*
# Test Statistics + Custom Badges

## 1. Test Statistics (follower & member count offsets)
- `profiles.follower_offset` integer NOT NULL DEFAULT 0
  - Adjusts the displayed follower count. Displayed = real_count + offset.
  - Increase = offset + N, Decrease = offset - N, Restore = offset = 0.
- `communities.member_offset` integer NOT NULL DEFAULT 0
  - Same concept for community member counts.
- UPDATE revoked from anon/authenticated on both columns (admin-only via edge function).

## 2. Custom Badges system
- `custom_badges` table: id, name, tooltip, icon_url, created_at
  - Stores badge definitions created by the owner.
- `profiles.custom_badges` jsonb NOT NULL DEFAULT '[]'
  - Denormalized array of custom badge objects {id, name, tooltip, icon_url}
  - Populated by the edge function when assigning badges
- `communities.custom_badges` jsonb NOT NULL DEFAULT '[]'
  - Same for communities
- UPDATE revoked from anon/authenticated on custom_badges columns.
- RLS enabled on custom_badges table: public SELECT, no client INSERT/UPDATE/DELETE.

## 3. Storage bucket for badge icons
- `badge-icons` bucket (public read, owner-only write)
- Policies for SELECT (public) and INSERT/UPDATE/DELETE (owner only)

## Security
- All offset and custom_badges column updates go through the admin edge function (service_role)
- Storage uploads restricted to owner role via RLS check
*/

-- 1. Test Statistics columns
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS follower_offset integer NOT NULL DEFAULT 0;
ALTER TABLE communities ADD COLUMN IF NOT EXISTS member_offset integer NOT NULL DEFAULT 0;

REVOKE UPDATE (follower_offset) ON profiles FROM anon, authenticated;
REVOKE UPDATE (member_offset) ON communities FROM anon, authenticated;

-- 2. Custom badges table
CREATE TABLE IF NOT EXISTS custom_badges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  tooltip text NOT NULL,
  icon_url text NOT NULL,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE custom_badges ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_read_custom_badges" ON custom_badges;
CREATE POLICY "public_read_custom_badges" ON custom_badges
  FOR SELECT TO anon, authenticated USING (true);

-- 3. Denormalized custom_badges jsonb columns on profiles and communities
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS custom_badges jsonb NOT NULL DEFAULT '[]';
ALTER TABLE communities ADD COLUMN IF NOT EXISTS custom_badges jsonb NOT NULL DEFAULT '[]';

REVOKE UPDATE (custom_badges) ON profiles FROM anon, authenticated;
REVOKE UPDATE (custom_badges) ON communities FROM anon, authenticated;

-- 4. Storage bucket for badge icons
INSERT INTO storage.buckets (id, name, public)
VALUES ('badge-icons', 'badge-icons', true)
ON CONFLICT (id) DO NOTHING;

-- Storage policies for badge-icons bucket
DROP POLICY IF EXISTS "public_read_badge_icons" ON storage.objects;
CREATE POLICY "public_read_badge_icons" ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (bucket_id = 'badge-icons');

DROP POLICY IF EXISTS "owner_insert_badge_icons" ON storage.objects;
CREATE POLICY "owner_insert_badge_icons" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'badge-icons' AND
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'owner')
  );

DROP POLICY IF EXISTS "owner_update_badge_icons" ON storage.objects;
CREATE POLICY "owner_update_badge_icons" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'badge-icons' AND
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'owner')
  )
  WITH CHECK (
    bucket_id = 'badge-icons' AND
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'owner')
  );

DROP POLICY IF EXISTS "owner_delete_badge_icons" ON storage.objects;
CREATE POLICY "owner_delete_badge_icons" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'badge-icons' AND
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'owner')
  );
