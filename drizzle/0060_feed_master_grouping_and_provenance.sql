-- drizzle/0060_feed_master_grouping_and_provenance.sql
-- Agrupación y procedencia del maestro de alimentos (sub-proyecto A de
-- docs/plan-formulador-dietas-a-catalogo.md). Las 126 filas son 85 bases distintas:
-- el alimento padre, la fracción y el estado pasan a columnas de la misma tabla
-- porque feed_inventory.standard_catalog_id ya referencia los IG-### y una tabla
-- padre con FK exigiría relleno retrospectivo, cambios en builders, ficha, API y
-- tests antes de aportar un solo dato nutricional.
-- Ningún id cambia y ninguna fila se borra: lo que hoy es una advertencia pegada a
-- un estado deja de ofrecerse como alimento con row_role = 'condicion', pero sigue
-- existiendo como fila y como nota del padre.
-- Sin cambio de privilegios: el candado de 0057 es a nivel de tabla, no de columna,
-- así que no aplica el orden GRANT-antes-del-REVOKE de 0058.
--> statement-breakpoint
ALTER TABLE public.feed_master_items
  ADD COLUMN IF NOT EXISTS base_label varchar(120),
  ADD COLUMN IF NOT EXISTS fraction varchar(60),
  ADD COLUMN IF NOT EXISTS state varchar(60),
  ADD COLUMN IF NOT EXISTS row_role varchar(24) NOT NULL DEFAULT 'alimento',
  ADD COLUMN IF NOT EXISTS state_note text,
  ADD COLUMN IF NOT EXISTS composition_reviewed_at date,
  ADD COLUMN IF NOT EXISTS published_range text,
  ADD COLUMN IF NOT EXISTS field_verdict text,
  ADD COLUMN IF NOT EXISTS field_sources jsonb;
--> statement-breakpoint
-- ADD CONSTRAINT no admite IF NOT EXISTS: el bloque DO hace la migración
-- re-ejecutable, que es la convención de los archivos 0001, 0014 y 0019.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'feed_master_items_row_role_chk'
  ) THEN
    ALTER TABLE public.feed_master_items
      ADD CONSTRAINT feed_master_items_row_role_chk
      CHECK (row_role IN ('alimento', 'condicion', 'referencia'));
  END IF;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS feed_master_items_base_label_idx
  ON public.feed_master_items (base_label);
