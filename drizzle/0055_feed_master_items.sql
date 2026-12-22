-- Maestro global de alimentos (IG-###). Tabla de control SIN farm_id: dato de
-- referencia global como ica_vademecum_items. El seed canónico vive en
-- db/seed/feed-master-canonical.sql (generado desde la BD curada con
-- scripts/generate-reference-catalog-dumps.ts). Los datos quemados en
-- standard-feed-catalog-data.ts se retiran con este plan.
CREATE TABLE IF NOT EXISTS public.feed_master_items (
  id varchar(20) PRIMARY KEY,
  "group" varchar(80) NOT NULL,
  name varchar(200) NOT NULL,
  botanical_name varchar(200),
  presentation varchar(120),
  origin varchar(40),
  sanitary_status varchar(24) NOT NULL DEFAULT 'CONDICIONAL',
  preparation text,
  dry_matter_pct numeric,
  crude_protein_dm_pct numeric,
  energy_kcal_kg_dm numeric,
  calcium_dm_pct numeric,
  lysine_dig_dm_pct numeric,
  met_cys_dig_dm_pct numeric,
  available_phosphorus_dm_pct numeric,
  total_phosphorus_dm_pct numeric,
  fat_dm_pct numeric,
  crude_fiber_dm_pct numeric,
  evidence_quality text,
  risks text,
  source_url text,
  composition_notes text,
  formulation_status varchar(40),
  priority varchar(20),
  default_category varchar(40),
  default_feed_type varchar(40),
  target_species_json jsonb NOT NULL DEFAULT '[]',
  regional_names_json jsonb NOT NULL DEFAULT '[]',
  description text,
  image_url text,
  status varchar(24) NOT NULL DEFAULT 'published',
  synced_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT feed_master_items_id_check CHECK (id ~ '^IG-[0-9]{3}$'),
  CONSTRAINT feed_master_items_sanitary_check CHECK (sanitary_status IN ('CONDICIONAL', 'RESTRINGIDO', 'NO USAR'))
);

CREATE INDEX IF NOT EXISTS idx_feed_master_items_group ON public.feed_master_items ("group");
CREATE INDEX IF NOT EXISTS idx_feed_master_items_status ON public.feed_master_items (status);

GRANT SELECT ON public.feed_master_items TO gallinero_tenant_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.feed_master_items TO gallinero_control_role;
