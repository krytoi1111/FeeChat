-- 1. Fix: SECURITY DEFINER functions for equip/unequip frame
-- The profiles.frame_style column was revoked from authenticated UPDATE,
-- so client-side equip/unequip silently failed. These RPC functions run
-- as the database owner and can update frame_style safely.

CREATE OR REPLACE FUNCTION equip_frame(p_frame_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_style text;
  v_user_id uuid := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN
    RETURN false;
  END IF;

  -- Get the frame style
  SELECT style INTO v_style FROM avatar_frames WHERE id = p_frame_id;
  IF NOT FOUND THEN
    RETURN false;
  END IF;

  -- Verify the user owns this frame
  IF NOT EXISTS (
    SELECT 1 FROM user_frames WHERE user_id = v_user_id AND frame_id = p_frame_id
  ) THEN
    RETURN false;
  END IF;

  -- Equip the frame
  UPDATE profiles SET frame_style = v_style WHERE id = v_user_id;
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION unequip_frame()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN
    RETURN false;
  END IF;

  UPDATE profiles SET frame_style = NULL WHERE id = v_user_id;
  RETURN true;
END;
$$;

-- Grant execute to authenticated only
REVOKE ALL ON FUNCTION equip_frame(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION equip_frame(uuid) TO authenticated;

REVOKE ALL ON FUNCTION unequip_frame() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION unequip_frame() TO authenticated;

-- 2. Add image_url column to avatar_frames for admin-managed frame images
ALTER TABLE avatar_frames ADD COLUMN IF NOT EXISTS image_url text;
ALTER TABLE avatar_frames ADD COLUMN IF NOT EXISTS is_published boolean NOT NULL DEFAULT true;

-- 3. Create frame-images storage bucket for admin-uploaded frame images
INSERT INTO storage.buckets (id, name, public)
VALUES ('frame-images', 'frame-images', true)
ON CONFLICT (id) DO NOTHING;

-- Public read for frame images (public bucket, no listing)
DROP POLICY IF EXISTS "public_read_frame_images" ON storage.objects;
CREATE POLICY "public_read_frame_images" ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (bucket_id = 'frame-images');

-- Only authenticated can upload to frame-images (admin will use service role via edge function)
-- But we also allow authenticated to upload so the admin UI can upload directly
DROP POLICY IF EXISTS "auth_insert_frame_images" ON storage.objects;
CREATE POLICY "auth_insert_frame_images" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (bucket_id = 'frame-images');

-- Allow update/delete by authenticated (admin manages these)
DROP POLICY IF EXISTS "auth_update_frame_images" ON storage.objects;
CREATE POLICY "auth_update_frame_images" ON storage.objects
  FOR UPDATE TO authenticated USING (bucket_id = 'frame-images');

DROP POLICY IF EXISTS "auth_delete_frame_images" ON storage.objects;
CREATE POLICY "auth_delete_frame_images" ON storage.objects
  FOR DELETE TO authenticated USING (bucket_id = 'frame-images');

-- 4. Add 'developer' role support (alongside owner, moderator, normal)
-- The role column already exists as text; no schema change needed.
-- The admin edge function will handle give_dev / remove_dev actions.

-- 5. Allow admin edge function to manage avatar_frames (via service role, no RLS change needed)
-- But we need INSERT/UPDATE/DELETE policies for avatar_frames so the admin UI
-- (which uses the service role key via edge function) can manage them.
-- Since the admin edge function uses service_role, it bypasses RLS entirely.
-- No additional policies needed for avatar_frames management.
