CREATE TABLE public.registration_receipts (
    intent_key_hash varchar(64) PRIMARY KEY,
    intent_hash varchar(64) NOT NULL,
    farm_id uuid NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
    owner_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    completed_at timestamp
);

CREATE TABLE public.auth_session_receipts (
    intent_key_hash varchar(64) PRIMARY KEY,
    intent_hash varchar(64) NOT NULL,
    user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    farm_id uuid NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
    expires_at timestamp NOT NULL
);

REVOKE ALL PRIVILEGES ON public.registration_receipts, public.auth_session_receipts
  FROM PUBLIC, gallinero_tenant_role;
ALTER TABLE public.registration_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.registration_receipts FORCE ROW LEVEL SECURITY;
ALTER TABLE public.auth_session_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auth_session_receipts FORCE ROW LEVEL SECURITY;
CREATE POLICY registration_control_access ON public.registration_receipts
    TO gallinero_control_role USING (true);
CREATE POLICY session_identity_access ON public.auth_session_receipts
    TO gallinero_identity_role USING (true);
GRANT SELECT, INSERT ON public.registration_receipts TO gallinero_control_role;
GRANT UPDATE (completed_at) ON public.registration_receipts TO gallinero_control_role;
GRANT SELECT, INSERT ON public.auth_session_receipts TO gallinero_identity_role;

CREATE TABLE public.registration_seed_receipts (
    farm_id uuid PRIMARY KEY REFERENCES public.farms(id) ON DELETE CASCADE
);
REVOKE ALL PRIVILEGES ON public.registration_seed_receipts FROM PUBLIC, gallinero_tenant_role;
GRANT SELECT, INSERT ON public.registration_seed_receipts TO gallinero_tenant_role;
ALTER TABLE public.registration_seed_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.registration_seed_receipts FORCE ROW LEVEL SECURITY;
CREATE POLICY registration_seed_tenant_access ON public.registration_seed_receipts
    TO gallinero_tenant_role
    USING (farm_id = NULLIF(current_setting('app.current_farm_id', true), '')::uuid);
