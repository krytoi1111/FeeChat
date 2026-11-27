/*
# Remove broad SELECT policies from community storage buckets

## Overview
The `community-avatars` and `community-banners` buckets are public, meaning
files are accessible via their public URL without any RLS policy. The broad
SELECT policies (`community_avatars_read`, `community_banners_read`) on
`storage.objects` allowed clients to LIST all files in those buckets, exposing
more data than intended. This migration drops those unnecessary SELECT policies.

## Security Changes
- Drop `community_avatars_read` SELECT policy on storage.objects.
- Drop `community_banners_read` SELECT policy on storage.objects.
- Public URL access to individual files is unaffected (public buckets don't
  require a SELECT policy for direct object URL access).
*/

DROP POLICY IF EXISTS "community_avatars_read" ON storage.objects;
DROP POLICY IF EXISTS "community_banners_read" ON storage.objects;
