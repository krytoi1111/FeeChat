/*
# Add muted column to profiles

Adds a `muted` boolean column to the profiles table for the moderator mute feature.
Muted users can browse but cannot create posts or comments.
*/

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS muted boolean NOT NULL DEFAULT false;
