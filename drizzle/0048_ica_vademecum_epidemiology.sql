-- Catálogos de referencia sanitarios globales (no por tenant): vademécum ICA y boletín epidemiológico.
-- Fuente de verdad en BD; las constantes TS de wave2-standards-sanitary-ica.ts quedan como seed_fallback.

CREATE TABLE IF NOT EXISTS public.ica_vademecum_items (
  id varchar(64) PRIMARY KEY,
  commercial_name text NOT NULL,
  active_ingredient text NOT NULL,
  ica_registration text NOT NULL,
  laboratory text NOT NULL,
  category varchar(24) NOT NULL,
  species_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  route varchar(32) NOT NULL,
  withdrawal_days_meat integer NOT NULL,
  withdrawal_days_eggs integer NOT NULL,
  contraindicated_in_laying_hens boolean NOT NULL DEFAULT false,
  notes text NOT NULL DEFAULT '',
  status varchar(16) NOT NULL DEFAULT 'published',
  synced_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.epidemiological_alerts (
  id varchar(64) PRIMARY KEY,
  department text NOT NULL,
  disease text NOT NULL,
  species_affected_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  risk_level varchar(16) NOT NULL,
  authority text NOT NULL,
  resolution_ref text NOT NULL,
  recommendation text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  status varchar(16) NOT NULL DEFAULT 'published',
  synced_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ica_vademecum_items_status ON public.ica_vademecum_items (status);
CREATE INDEX IF NOT EXISTS idx_epidemiological_alerts_active ON public.epidemiological_alerts (active);

GRANT SELECT ON public.ica_vademecum_items, public.epidemiological_alerts TO gallinero_tenant_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ica_vademecum_items, public.epidemiological_alerts TO gallinero_control_role;