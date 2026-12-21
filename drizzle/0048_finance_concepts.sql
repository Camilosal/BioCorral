-- Catálogo maestro de egresos/CAPEX gestionable desde la app: filas farm_id NULL son el
-- maestro global (lo escribe super-admin como superuser); farm_id NOT NULL son conceptos
-- propios del tenant (LOC-###). Los constants TS quedan solo como fuente de seed.

CREATE TABLE finance_concepts (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id                uuid REFERENCES farms(id) ON DELETE CASCADE, -- NULL = maestro global
  code                   varchar(20) NOT NULL,
  name                   varchar(200) NOT NULL,
  family                 varchar(120) NOT NULL,
  family_code            varchar(10) NOT NULL DEFAULT '',
  family_label           varchar(120) NOT NULL DEFAULT '',
  treatment              varchar(30) NOT NULL,
  driver                 varchar(30) NOT NULL,
  cost_unit              varchar(60) NOT NULL DEFAULT '',
  measurement_evidence   varchar(500) NOT NULL DEFAULT '',
  csv_state              varchar(20) NOT NULL DEFAULT 'PENDIENTE',
  poultry_allocation_pct numeric(5,2) NOT NULL DEFAULT 100,
  control_note           varchar(500) NOT NULL DEFAULT '',
  no_duplicate_with      varchar(500) NOT NULL DEFAULT '',
  source_url             varchar(500) NOT NULL DEFAULT '',
  priority               varchar(2) NOT NULL DEFAULT 'P2',
  is_active              boolean NOT NULL DEFAULT true,
  sort_order             integer NOT NULL DEFAULT 0,
  created_at             timestamptz NOT NULL DEFAULT now(),
  updated_at             timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT finance_concepts_code_format CHECK (code ~ '^[A-Z]{2,3}-[0-9]{3}$'),
  CONSTRAINT finance_concepts_treatment_valid CHECK (treatment IN
    ('VARIABLE','FIJO','EXISTENTE_V4','CAPEX','BIOLOGICO','ALIMENTO','FINANCIERO','MERMA','NO_COSTO')),
  CONSTRAINT finance_concepts_driver_valid CHECK (driver IN
    ('UNIDAD_MENSUAL','EVENTO','MES','HUEVO_VENDIDO')),
  CONSTRAINT finance_concepts_priority_valid CHECK (priority IN ('P1','P2'))
);
CREATE UNIQUE INDEX finance_concepts_master_code_key ON finance_concepts (code) WHERE farm_id IS NULL;
CREATE UNIQUE INDEX finance_concepts_farm_code_key ON finance_concepts (farm_id, code) WHERE farm_id IS NOT NULL;

CREATE TABLE finance_capex_items (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id                 uuid REFERENCES farms(id) ON DELETE CASCADE, -- NULL = maestro global
  code                    varchar(20) NOT NULL,
  name                    varchar(200) NOT NULL,
  family                  varchar(120) NOT NULL,
  family_code             varchar(10) NOT NULL DEFAULT '',
  family_label            varchar(120) NOT NULL DEFAULT '',
  subfamily               varchar(120) NOT NULL DEFAULT '',
  classification          varchar(40) NOT NULL,
  destination             varchar(40) NOT NULL DEFAULT '',
  unit                    varchar(60) NOT NULL DEFAULT '',
  suggested_life_months   integer NOT NULL DEFAULT 0,
  suggested_residual_rate numeric(5,2) NOT NULL DEFAULT 0,
  driver                  varchar(60) NOT NULL DEFAULT '',
  priority                varchar(2) NOT NULL DEFAULT 'P2',
  csv_state               varchar(20) NOT NULL DEFAULT 'CANDIDATO',
  classification_note     varchar(500) NOT NULL DEFAULT '',
  source_url              varchar(500) NOT NULL DEFAULT '',
  no_duplicate_with       varchar(500) NOT NULL DEFAULT '',
  evidence                varchar(500) NOT NULL DEFAULT '',
  price_hint              varchar(120) NOT NULL DEFAULT '',
  is_active               boolean NOT NULL DEFAULT true,
  sort_order              integer NOT NULL DEFAULT 0,
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT finance_capex_items_code_format CHECK (code ~ '^[A-Z]{2,3}-[0-9]{3}$'),
  CONSTRAINT finance_capex_classification_valid CHECK (classification IN
    ('CAPEX_DEPRECIABLE','CAPEX_NO_DEPRECIABLE','INTANGIBLE_AMORTIZABLE','ACTIVO_BIOLOGICO','INVENTARIO','OPEX_NO_CAPEX','FINANCIACION')),
  CONSTRAINT finance_capex_destination_valid CHECK (destination IN
    ('','Compartido','Huevos','Aves/carne','Reproducción','Gallinaza/compost')),
  CONSTRAINT finance_capex_priority_valid CHECK (priority IN ('P1','P2','P3'))
);
CREATE UNIQUE INDEX finance_capex_items_master_code_key ON finance_capex_items (code) WHERE farm_id IS NULL;
CREATE UNIQUE INDEX finance_capex_items_farm_code_key ON finance_capex_items (farm_id, code) WHERE farm_id IS NOT NULL;

CREATE TABLE finance_concept_families (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id               uuid REFERENCES farms(id) ON DELETE CASCADE, -- NULL = maestro global
  kind                  varchar(10) NOT NULL CHECK (kind IN ('egresos','capex')),
  code                  varchar(10) NOT NULL,
  name                  varchar(120) NOT NULL,
  label                 varchar(120) NOT NULL DEFAULT '',
  default_treatment     varchar(30),
  default_driver        varchar(30),
  default_classification varchar(40),
  default_destination   varchar(40),
  is_opex               boolean NOT NULL DEFAULT true,
  is_non_feed_expense   boolean NOT NULL DEFAULT true,
  sort_order            integer NOT NULL DEFAULT 0,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX finance_families_master_key ON finance_concept_families (kind, code) WHERE farm_id IS NULL;
CREATE UNIQUE INDEX finance_families_farm_key ON finance_concept_families (farm_id, kind, code) WHERE farm_id IS NOT NULL;

-- RLS con el mismo patrón de catalogos: lectura compartida del maestro + propia finca;
-- escritura solo de la propia finca (el maestro lo escribe super-admin como superuser, BYPASSRLS).
ALTER TABLE finance_concepts ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance_concepts FORCE ROW LEVEL SECURITY;
CREATE POLICY finance_concepts_tenant_select ON finance_concepts FOR SELECT
  USING (farm_id IS NULL OR farm_id = COALESCE(NULLIF(current_setting('app.current_farm_id', true), '')::uuid, '00000000-0000-0000-0000-000000000001'::uuid));
CREATE POLICY finance_concepts_tenant_insert ON finance_concepts FOR INSERT
  WITH CHECK (farm_id = COALESCE(NULLIF(current_setting('app.current_farm_id', true), '')::uuid, '00000000-0000-0000-0000-000000000001'::uuid));
CREATE POLICY finance_concepts_tenant_update ON finance_concepts FOR UPDATE
  USING (farm_id = COALESCE(NULLIF(current_setting('app.current_farm_id', true), '')::uuid, '00000000-0000-0000-0000-000000000001'::uuid))
  WITH CHECK (farm_id = COALESCE(NULLIF(current_setting('app.current_farm_id', true), '')::uuid, '00000000-0000-0000-0000-000000000001'::uuid));
CREATE POLICY finance_concepts_tenant_delete ON finance_concepts FOR DELETE
  USING (farm_id = COALESCE(NULLIF(current_setting('app.current_farm_id', true), '')::uuid, '00000000-0000-0000-0000-000000000001'::uuid));

ALTER TABLE finance_capex_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance_capex_items FORCE ROW LEVEL SECURITY;
CREATE POLICY finance_capex_items_tenant_select ON finance_capex_items FOR SELECT
  USING (farm_id IS NULL OR farm_id = COALESCE(NULLIF(current_setting('app.current_farm_id', true), '')::uuid, '00000000-0000-0000-0000-000000000001'::uuid));
CREATE POLICY finance_capex_items_tenant_insert ON finance_capex_items FOR INSERT
  WITH CHECK (farm_id = COALESCE(NULLIF(current_setting('app.current_farm_id', true), '')::uuid, '00000000-0000-0000-0000-000000000001'::uuid));
CREATE POLICY finance_capex_items_tenant_update ON finance_capex_items FOR UPDATE
  USING (farm_id = COALESCE(NULLIF(current_setting('app.current_farm_id', true), '')::uuid, '00000000-0000-0000-0000-000000000001'::uuid))
  WITH CHECK (farm_id = COALESCE(NULLIF(current_setting('app.current_farm_id', true), '')::uuid, '00000000-0000-0000-0000-000000000001'::uuid));
CREATE POLICY finance_capex_items_tenant_delete ON finance_capex_items FOR DELETE
  USING (farm_id = COALESCE(NULLIF(current_setting('app.current_farm_id', true), '')::uuid, '00000000-0000-0000-0000-000000000001'::uuid));

ALTER TABLE finance_concept_families ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance_concept_families FORCE ROW LEVEL SECURITY;
CREATE POLICY finance_concept_families_tenant_select ON finance_concept_families FOR SELECT
  USING (farm_id IS NULL OR farm_id = COALESCE(NULLIF(current_setting('app.current_farm_id', true), '')::uuid, '00000000-0000-0000-0000-000000000001'::uuid));
CREATE POLICY finance_concept_families_tenant_insert ON finance_concept_families FOR INSERT
  WITH CHECK (farm_id = COALESCE(NULLIF(current_setting('app.current_farm_id', true), '')::uuid, '00000000-0000-0000-0000-000000000001'::uuid));
CREATE POLICY finance_concept_families_tenant_update ON finance_concept_families FOR UPDATE
  USING (farm_id = COALESCE(NULLIF(current_setting('app.current_farm_id', true), '')::uuid, '00000000-0000-0000-0000-000000000001'::uuid))
  WITH CHECK (farm_id = COALESCE(NULLIF(current_setting('app.current_farm_id', true), '')::uuid, '00000000-0000-0000-0000-000000000001'::uuid));
CREATE POLICY finance_concept_families_tenant_delete ON finance_concept_families FOR DELETE
  USING (farm_id = COALESCE(NULLIF(current_setting('app.current_farm_id', true), '')::uuid, '00000000-0000-0000-0000-000000000001'::uuid));

-- Permisos por tabla para gallinero_tenant_role (patrón de las migraciones recientes:
-- grants explícitos por tabla, sin GRANT ALL sobre todo el schema).
GRANT SELECT, INSERT, UPDATE, DELETE ON public.finance_concepts TO gallinero_tenant_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.finance_capex_items TO gallinero_tenant_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.finance_concept_families TO gallinero_tenant_role;

-- Códigos locales LOC-### aceptados en transacciones y activos.
ALTER TABLE transactions DROP CONSTRAINT transactions_expense_catalog_id_valid;
ALTER TABLE transactions ADD CONSTRAINT transactions_expense_catalog_id_valid
  CHECK (expense_catalog_id IS NULL OR expense_catalog_id ~ '^(CST|LOC)-[0-9]{3}$');
ALTER TABLE farm_assets DROP CONSTRAINT farm_assets_capex_catalog_id_valid;
ALTER TABLE farm_assets ADD CONSTRAINT farm_assets_capex_catalog_id_valid
  CHECK (capex_catalog_id IS NULL OR capex_catalog_id ~ '^(CAP|LOC)-[0-9]{3}$');