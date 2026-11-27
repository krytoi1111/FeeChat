/*
# Pixo — Ban/Mute reasons and expiration

## Overview
Adds reason and expiration columns for bans and mutes so admins must provide
a reason, and users can see why they were banned/muted and when it expires.

## Changes to `profiles`
- ban_reason (text, nullable) — reason for the ban
- ban_expires_at (timestamptz, nullable) — when the ban expires (NULL = permanent)
- mute_reason (text, nullable) — reason for the mute
- mute_expires_at (timestamptz, nullable) — when the mute expires (NULL = permanent)
*/

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS ban_reason text,
  ADD COLUMN IF NOT EXISTS ban_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS mute_reason text,
  ADD COLUMN IF NOT EXISTS mute_expires_at timestamptz;
