-- Provision the login separately from migrations. Grant it membership in this
-- role without ownership of the database, tables, or any domain runtime role.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gallinero_identity_role') THEN
    CREATE ROLE gallinero_identity_role NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO gallinero_identity_role;
GRANT SELECT ON public.users, public.farms, public.sessions, public.export_tokens TO gallinero_identity_role;
GRANT INSERT, DELETE ON public.sessions TO gallinero_identity_role;
GRANT UPDATE (farm_id) ON public.sessions TO gallinero_identity_role;
GRANT UPDATE (password_hash, recovery_code_hash, recovery_code_issued_at) ON public.users TO gallinero_identity_role;
GRANT UPDATE (last_used_at) ON public.export_tokens TO gallinero_identity_role;
