-- Fix 1: Remove the broad SELECT policy on frame-images bucket.
-- Public bucket object URLs work without any SELECT policy; the policy
-- allowed clients to LIST all files in the bucket, exposing more than intended.
DROP POLICY IF EXISTS "public_read_frame_images" ON storage.objects;

-- Fix 2 & 3: Drop the SECURITY DEFINER functions for equip/unequip.
-- These are being replaced by an edge function that verifies the user's
-- session and uses the service role key to update profiles.frame_style.
-- This eliminates the attack surface of SECURITY DEFINER functions callable
-- via the REST API.

DROP FUNCTION IF EXISTS public.equip_frame(uuid);
DROP FUNCTION IF EXISTS public.unequip_frame();
