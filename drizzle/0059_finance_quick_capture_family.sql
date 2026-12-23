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
-- El backfill casa por `code`, no por `name`: el nombre es texto curable y Superadmin lo
-- cambia (la familia 24 ya aparece como "Alimentación", sin el prefijo numérico), así que
-- una renormalización de nombres convertiría este UPDATE en un no-op silencioso que dejaría
-- QuickCapture sin lista. `code` es la clave estable que el dump regenera desde la BD curada
-- y la que usa el loader para sobre-escribir los flags de familia.
UPDATE public.finance_concept_families
SET is_quick_capture = true, updated_at = now()
WHERE farm_id IS NULL
  AND kind = 'egresos'
  AND code IN (
    '01', '03', '04', '06', '07', '08', '14', '15', '16'
  );
