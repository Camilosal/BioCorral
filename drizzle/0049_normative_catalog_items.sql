-- Catálogo normativo global (maestro) gestionable en BD; la constante TS NORMATIVE_CATALOG
-- queda como seed_fallback. Los ítems propios por granja siguen en app_settings (normative.custom_items_json).

CREATE TABLE IF NOT EXISTS public.normative_catalog_items (
  id varchar(64) PRIMARY KEY,
  code text NOT NULL,
  kind varchar(16) NOT NULL,
  kind_label text NOT NULL,
  legal_binding varchar(32) NOT NULL,
  authority text NOT NULL,
  jurisdiction text NOT NULL,
  title text NOT NULL,
  version text NOT NULL,
  applicable_scope text NOT NULL,
  published_at text,
  effective_from text,
  last_verified_at text,
  verified_by text,
  verification_status varchar(16) NOT NULL DEFAULT 'pendiente',
  verification_note text,
  source_kind varchar(32) NOT NULL,
  update_frequency_label text NOT NULL,
  species_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  module text NOT NULL,
  module_label text NOT NULL,
  app_route text NOT NULL,
  app_route_label text NOT NULL,
  source_url text NOT NULL,
  source_label text NOT NULL,
  summary text NOT NULL,
  key_references_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  compliance_checklist_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  gina_prompts_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_master boolean NOT NULL DEFAULT true,
  status varchar(16) NOT NULL DEFAULT 'published',
  synced_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_normative_catalog_items_status ON public.normative_catalog_items (status);

GRANT SELECT ON public.normative_catalog_items TO gallinero_tenant_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.normative_catalog_items TO gallinero_control_role;
