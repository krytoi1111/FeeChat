-- App-level settings table for feature visibility toggles.
-- Currently used for: shop_visibility = 'hidden' | 'published'
-- When 'hidden', only the owner can access the Frame Shop (test mode).
-- When 'published', all users can access the Frame Shop.

CREATE TABLE IF NOT EXISTS app_settings (
  key text PRIMARY KEY,
  value text NOT NULL,
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE app_settings ENABLE ROW LEVEL SECURITY;

-- Everyone can read app settings (they're non-sensitive feature flags)
DROP POLICY IF EXISTS "public_read_app_settings" ON app_settings;
CREATE POLICY "public_read_app_settings" ON app_settings
  FOR SELECT TO anon, authenticated USING (true);

-- No client INSERT/UPDATE/DELETE — only the admin edge function
-- (using service role) can modify settings.
REVOKE ALL ON app_settings FROM anon, authenticated;
GRANT SELECT ON app_settings TO anon, authenticated;

-- Default: shop is hidden
INSERT INTO app_settings (key, value)
VALUES ('shop_visibility', 'hidden')
ON CONFLICT (key) DO NOTHING;
