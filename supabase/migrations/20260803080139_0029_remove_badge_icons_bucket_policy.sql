-- Remove the broad public SELECT policy on storage.objects for the badge-icons bucket.
-- The custom badges system that used this bucket has been removed entirely,
-- so the policy (which allowed anyone to list all files in the bucket) is no longer needed.

DROP POLICY IF EXISTS "public_read_badge_icons" ON storage.objects;
