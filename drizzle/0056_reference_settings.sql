-- drizzle/0056_reference_settings.sql
-- Referencia curada de parámetros (programa Elementos Quemados, P1). Tabla de control
-- global sin farm_id, como feed_master_items: el runtime lee por SELECT y no puede
-- escribir. previous_value la mantiene el trigger para que la propagación distinga una
-- granja que sigue la referencia de una desviada a mano. La siembra de las 216 claves
-- se agrega en el Task C2 (mismo ON CONFLICT DO NOTHING que el dump canónico).
CREATE TABLE IF NOT EXISTS "reference_settings" (
  "key" varchar(120) NOT NULL,
  "value" text NOT NULL,
  "previous_value" text,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "reference_settings_pkey" PRIMARY KEY ("key")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "reference_settings_family_idx" ON "reference_settings" (split_part("key", '.', 1));
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.reference_settings_track_previous() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.value IS DISTINCT FROM OLD.value THEN
    NEW.previous_value := OLD.value;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS reference_settings_track_previous ON public.reference_settings;
--> statement-breakpoint
CREATE TRIGGER reference_settings_track_previous BEFORE UPDATE ON public.reference_settings
FOR EACH ROW EXECUTE FUNCTION public.reference_settings_track_previous();
--> statement-breakpoint
GRANT SELECT ON public.reference_settings TO gallinero_tenant_role;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reference_settings TO gallinero_control_role;
