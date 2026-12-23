-- drizzle/0059_finance_quick_capture_family.sql
-- La lista de "1 toque" de QuickCapture estaba quemada como 9 nombres de familia en
-- finance-conventions.ts:76. Esos nombres son datos (repiten finance_concept_families.name),
-- así que pasan a la tabla de familias como bandera de curación. Sin tabla nueva y sin
-- cambio de privilegios: la tabla ya la cura gallinero_control_role y el tenant solo la lee
-- (REVOKE de 0057), así que no aplica el orden GRANT-antes-del-REVOKE de 0058.
--> statement-breakpoint
ALTER TABLE public.finance_concept_families
  ADD COLUMN IF NOT EXISTS is_quick_capture boolean NOT NULL DEFAULT false;
--> statement-breakpoint
-- Solo el maestro global (farm_id IS NULL): una granja no decide qué familias se ofrecen de
-- 1 toque en una UI compartida; si quiere otra lista, edita sus LOC (eso ya puede hoy).
UPDATE public.finance_concept_families
SET is_quick_capture = true, updated_at = now()
WHERE farm_id IS NULL
  AND kind = 'egresos'
  AND name IN (
    '01 Sanidad preventiva', '03 Bioseguridad', '04 Cama y limpieza',
    '06 Energía y clima', '07 Equipos e infraestructura', '08 Clasificación y empaque',
    '14 Comercialización', '15 Transporte y logística', '16 Administración y TIC'
  );
