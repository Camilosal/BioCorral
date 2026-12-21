-- Catálogo DIVIPOLA de referencia geográfico/climático global.
-- La constante TS COLOMBIA_DIVIPOLA_CATALOG queda como seed_fallback.

CREATE TABLE IF NOT EXISTS public.divipola_municipalities (
  dane_code varchar(5) PRIMARY KEY,
  department_code varchar(2) NOT NULL,
  department text NOT NULL,
  municipality text NOT NULL,
  region varchar(16) NOT NULL,
  latitude numeric(9, 4) NOT NULL,
  longitude numeric(9, 4) NOT NULL,
  altitude_meters integer NOT NULL,
  thermal_floor varchar(8) NOT NULL,
  avg_temp_c numeric(4, 1) NOT NULL,
  avg_humidity_pct integer NOT NULL,
  nearest_market_hub text NOT NULL,
  status varchar(16) NOT NULL DEFAULT 'published',
  synced_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_divipola_municipalities_department ON public.divipola_municipalities (department);

GRANT SELECT ON public.divipola_municipalities TO gallinero_tenant_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.divipola_municipalities TO gallinero_control_role;
