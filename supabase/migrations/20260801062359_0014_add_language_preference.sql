/*
# Pixo - Add language preference column to profiles

Stores the user's UI language preference so it persists across sessions
and devices. Default is 'en'. The app reads this on login and applies
the selected language to the entire interface.
*/

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS language text NOT NULL DEFAULT 'en';

-- Backfill existing rows
UPDATE profiles SET language = 'en' WHERE language IS NULL;
