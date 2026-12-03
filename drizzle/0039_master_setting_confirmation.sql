ALTER TABLE public.app_settings ADD COLUMN IF NOT EXISTS confirmed_at timestamp;

ALTER TABLE public.app_settings NO FORCE ROW LEVEL SECURITY;

UPDATE public.app_settings
SET confirmed_at = updated_at
WHERE confirmed_at IS NULL AND updated_by IS NOT NULL AND btrim(value) <> '';

ALTER TABLE public.app_settings FORCE ROW LEVEL SECURITY;

ALTER TABLE public.app_settings
  DROP CONSTRAINT IF EXISTS app_settings_updated_by_users_id_fk,
  ADD CONSTRAINT app_settings_updated_by_users_id_fk
    FOREIGN KEY (updated_by) REFERENCES public.users(id) ON DELETE SET NULL;
