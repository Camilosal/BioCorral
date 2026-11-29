-- Purpose preferences are personal; project intent and consent are not inferred from legacy arrays.
CREATE UNIQUE INDEX IF NOT EXISTS users_farm_id_id_unique_idx
  ON public.users (farm_id, id);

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
        'hogar', 'ingresos', 'aprendizaje', 'reproduccion', 'sostenibilidad', 'proyecto'
      )
    )
  END;
$$;

CREATE TABLE IF NOT EXISTS public.onboarding_purpose_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id uuid NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  purposes jsonb NOT NULL DEFAULT '[]'::jsonb,
  primary_purpose varchar(40),
  version integer NOT NULL DEFAULT 1,
  updated_at timestamp NOT NULL DEFAULT now(),
  CONSTRAINT onboarding_purpose_profiles_actor_farm_fk
    FOREIGN KEY (farm_id, user_id) REFERENCES public.users(farm_id, id) ON DELETE CASCADE,
  CONSTRAINT onboarding_purpose_profiles_farm_user_unique
    UNIQUE (farm_id, user_id),
  CONSTRAINT onboarding_purpose_profiles_purposes_valid
    CHECK (public.onboarding_purpose_values_valid(purposes)),
  CONSTRAINT onboarding_purpose_profiles_version_positive
    CHECK (version > 0),
  CONSTRAINT onboarding_purpose_profiles_primary_in_purposes
    CHECK (
      primary_purpose IS NULL OR (
        primary_purpose IN ('hogar', 'ingresos', 'aprendizaje', 'reproduccion', 'sostenibilidad', 'proyecto')
        AND purposes @> jsonb_build_array(primary_purpose)
      )
    )
);

-- Best-effort migration only attributes legacy personal purposes to the recorded same-tenant updater.
-- Shared project-purpose and consent arrays are discarded: they have no proposal or acceptance provenance.
DO $$
DECLARE
  setting_row record;
  legacy jsonb;
  cleaned jsonb;
  legacy_primary text;
  chosen_primary text;
BEGIN
  FOR setting_row IN
    SELECT a.farm_id, a.updated_by, a.value, a.updated_at
    FROM public.app_settings a
    JOIN public.users u ON u.farm_id = a.farm_id AND u.id = a.updated_by
    WHERE a.key = 'onboarding.progressive_config.v1'
  LOOP
    BEGIN
      legacy := setting_row.value::jsonb;
    EXCEPTION WHEN others THEN
      CONTINUE;
    END;
    IF jsonb_typeof(legacy) <> 'object' THEN CONTINUE; END IF;

    cleaned := '[]'::jsonb;
    IF jsonb_typeof(legacy->'purposes') = 'array' THEN
      SELECT COALESCE(jsonb_agg(to_jsonb(purpose) ORDER BY first_order), '[]'::jsonb)
      INTO cleaned
      FROM (
        SELECT purpose, min(ord) AS first_order
        FROM (
          SELECT item.value #>> '{}' AS purpose, item.ord
          FROM jsonb_array_elements(legacy->'purposes') WITH ORDINALITY AS item(value, ord)
          WHERE jsonb_typeof(item.value) = 'string'
            AND item.value #>> '{}' IN (
              'hogar', 'ingresos', 'aprendizaje', 'reproduccion', 'sostenibilidad', 'proyecto'
            )
        ) valid
        GROUP BY purpose
      ) deduplicated;
    END IF;

    legacy_primary := legacy->>'primaryPurpose';
    chosen_primary := NULL;
    IF legacy_primary IS NOT NULL AND cleaned @> jsonb_build_array(legacy_primary) THEN
      chosen_primary := legacy_primary;
    ELSE
      SELECT item.value #>> '{}' INTO chosen_primary
      FROM jsonb_array_elements(cleaned) AS item(value)
      LIMIT 1;
    END IF;

    INSERT INTO public.onboarding_purpose_profiles
      (farm_id, user_id, purposes, primary_purpose, version, updated_at)
    VALUES
      (setting_row.farm_id, setting_row.updated_by, cleaned, chosen_primary, 1, setting_row.updated_at)
    ON CONFLICT (farm_id, user_id) DO NOTHING;
  END LOOP;
END
$$;

-- Remove all legacy scope-ambiguous arrays so later reads cannot re-expose them as farm settings.
DO $$
DECLARE
  setting_row record;
  legacy jsonb;
BEGIN
  FOR setting_row IN
    SELECT id, value FROM public.app_settings
    WHERE key = 'onboarding.progressive_config.v1'
  LOOP
    BEGIN
      legacy := setting_row.value::jsonb;
    EXCEPTION WHEN others THEN
      CONTINUE;
    END;
    IF jsonb_typeof(legacy) = 'object' THEN
      UPDATE public.app_settings
      SET value = (legacy - 'purposes' - 'primaryPurpose' - 'projectPurposes' - 'acceptedSharedPurposes')::text
      WHERE id = setting_row.id;
    END IF;
  END LOOP;
END
$$;

ALTER TABLE public.onboarding_purpose_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.onboarding_purpose_profiles FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS onboarding_purpose_profiles_tenant_isolation
  ON public.onboarding_purpose_profiles;
CREATE POLICY onboarding_purpose_profiles_tenant_isolation
  ON public.onboarding_purpose_profiles TO gallinero_tenant_role
  USING (farm_id = NULLIF(current_setting('app.current_farm_id', true), '')::uuid)
  WITH CHECK (farm_id = NULLIF(current_setting('app.current_farm_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.onboarding_purpose_profiles TO gallinero_tenant_role;
