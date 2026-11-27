/*
# Fix: Allow users to update their own language column

## Problem
The `authenticated` role has column-level UPDATE privileges on `profiles`
restricted to (username, display_name, bio, avatar_url, banner_url).
The `language` column is missing, so `updateLanguage()` silently fails
(RLS allows the row but column privilege denies the write). The profile
never gets updated, so on next login the DB overrides localStorage with
the old language.

## Fix
Grant UPDATE on the `language` column to the `authenticated` role.
*/
GRANT UPDATE (language) ON profiles TO authenticated;
