-- Update equip_frame to store img:<url> when frame has an image_url
CREATE OR REPLACE FUNCTION equip_frame(p_frame_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_style text;
  v_image_url text;
  v_frame_style text;
  v_user_id uuid := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN
    RETURN false;
  END IF;

  -- Get the frame style and image_url
  SELECT style, image_url INTO v_style, v_image_url FROM avatar_frames WHERE id = p_frame_id;
  IF NOT FOUND THEN
    RETURN false;
  END IF;

  -- Verify the user owns this frame
  IF NOT EXISTS (
    SELECT 1 FROM user_frames WHERE user_id = v_user_id AND frame_id = p_frame_id
  ) THEN
    RETURN false;
  END IF;

  -- If frame has an image, store img:<url>, otherwise store the style key
  IF v_image_url IS NOT NULL AND v_image_url <> '' THEN
    v_frame_style := 'img:' || v_image_url;
  ELSE
    v_frame_style := v_style;
  END IF;

  UPDATE profiles SET frame_style = v_frame_style WHERE id = v_user_id;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION equip_frame(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION equip_frame(uuid) TO authenticated;
