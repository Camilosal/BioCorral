-- Unificación de 7 propósitos (conservando 'reproduccion' como alias legacy retrocompatible en filas previas)
-- y creación de la colección gestionable de módulos y microlecciones sincronizada con Formación.

CREATE OR REPLACE FUNCTION public.onboarding_purpose_values_valid(value jsonb)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN jsonb_typeof(value) <> 'array' THEN false
    ELSE NOT EXISTS (
      SELECT 1
      FROM jsonb_array_elements_text(value) AS item(purpose)
      WHERE item.purpose NOT IN (
        'hogar',
        'diversificacion',
        'ingresos',
        'sanidad_bienestar',
        'reproduccion',
        'aprendizaje',
        'proyecto',
        'sostenibilidad'
      )
    )
  END;
$$;

ALTER TABLE public.onboarding_purpose_profiles
  DROP CONSTRAINT IF EXISTS onboarding_purpose_profiles_primary_in_purposes;

ALTER TABLE public.onboarding_purpose_profiles
  ADD CONSTRAINT onboarding_purpose_profiles_primary_in_purposes
  CHECK (
    primary_purpose IS NULL OR (
      primary_purpose IN (
        'hogar',
        'diversificacion',
        'ingresos',
        'sanidad_bienestar',
        'reproduccion',
        'aprendizaje',
        'proyecto',
        'sostenibilidad'
      )
      AND purposes @> jsonb_build_array(primary_purpose)
    )
  );

CREATE TABLE IF NOT EXISTS public.school_modules (
  module_key varchar(16) PRIMARY KEY,
  route_id varchar(64) NOT NULL UNIQUE,
  stage_key varchar(32) NOT NULL,
  title text NOT NULL,
  objective text NOT NULL,
  coupling_mode varchar(24) NOT NULL DEFAULT 'app_native',
  connected_routes_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  purpose_keys_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  formacion_route_slug text,
  default_level varchar(32) NOT NULL DEFAULT 'L2_intro_gratis',
  inaugural_lesson_key varchar(24) NOT NULL,
  sort_order integer NOT NULL DEFAULT 1,
  status varchar(24) NOT NULL DEFAULT 'published',
  updated_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS school_modules_stage_order_idx
  ON public.school_modules (stage_key, sort_order);

CREATE TABLE IF NOT EXISTS public.school_microlessons (
  canonical_key varchar(24) PRIMARY KEY,
  legacy_key varchar(80) UNIQUE,
  module_key varchar(16) NOT NULL REFERENCES public.school_modules(module_key) ON DELETE CASCADE,
  title text NOT NULL,
  duration_minutes integer NOT NULL DEFAULT 4,
  access_level varchar(32) NOT NULL DEFAULT 'L2_intro_gratis',
  purpose_keys_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  species_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  field_question text NOT NULL,
  learning_benefit text NOT NULL,
  plain_explanation text NOT NULL,
  species_stage_example text NOT NULL DEFAULT '',
  checklist_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  practice_task text NOT NULL,
  practice_module_href text NOT NULL,
  insight_family varchar(32) NOT NULL,
  network_category varchar(32) NOT NULL DEFAULT 'tecnicos',
  app_guide_slug text NOT NULL DEFAULT '',
  formacion_lesson_slug text,
  formacion_program_slug text NOT NULL DEFAULT 'escuela-operacion-iwagranja',
  editorial_meta_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  editorial_version varchar(32) NOT NULL DEFAULT '1.0.0',
  status varchar(24) NOT NULL DEFAULT 'published',
  sort_order integer NOT NULL DEFAULT 1,
  synced_at timestamp,
  updated_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS school_microlessons_module_order_idx
  ON public.school_microlessons (module_key, sort_order);

GRANT SELECT ON public.school_modules, public.school_microlessons TO gallinero_tenant_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.school_modules, public.school_microlessons TO gallinero_control_role;
