/*
# Pixo — Permissions, Verification, and Ban System

## Overview
Adds role-based access control (owner/moderator/normal), verification badges,
and user banning to the profiles table. The owner account (@arsenezh) gets
full admin access automatically.

## Changes to `profiles` table
- `role` (text, NOT NULL, DEFAULT 'normal') — one of 'owner', 'moderator', 'normal'.
  Determines which admin panel (if any) the user can see.
- `verified` (boolean, NOT NULL, DEFAULT false) — whether the user has a
  verification badge. Purely visual; grants no extra permissions.
- `banned` (boolean, NOT NULL, DEFAULT false) — whether the user is banned.
  Banned users cannot use the platform.

## Security
- The existing `profiles_owner_update` policy already allows users to update
  their own row. The new columns are covered by this policy since it uses
  `WITH CHECK (auth.uid() = id)` with no column restriction.
- Admin actions (setting role/verified/banned on OTHER users) are handled via
  the `admin` edge function using the service role key, which bypasses RLS.

## Data
- Sets the user with username 'arsenezh' to role='owner' if they exist.
*/

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'normal',
  ADD COLUMN IF NOT EXISTS verified boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS banned boolean NOT NULL DEFAULT false;

-- Ensure @arsenezh gets owner role if the account exists
UPDATE profiles SET role = 'owner' WHERE username = 'arsenezh';

-- Add a CHECK constraint on role values
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'profiles_role_check'
  ) THEN
    ALTER TABLE profiles ADD CONSTRAINT profiles_role_check
      CHECK (role IN ('owner', 'moderator', 'normal'));
  END IF;
END $$;
