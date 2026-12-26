-- drizzle/0062_feed_master_max_inclusion.sql
-- Tope de uso por ingrediente en el maestro de alimentos.
--
-- El optimizador ya sabe acotar inclusiones (`maximoInclusionPct`, declarado en
-- `src/lib/feeding/diet-formulator.ts:38` y convertido en la fila `x_ig ≤ tope` en
-- `:313-321`), pero el dato no tenía dónde vivir: ninguna columna del maestro lo
-- guardaba y `prepararCandidatos` nunca lo llenaba. Medido en `gallinero_ci` con la
-- etapa gallina_postura y un precio de referencia uniforme, el LP respondió 29,59 %
-- de sal de mesa (IG-119) y 12,02 % de carbonato de calcio (IG-115) en una ración de
-- postura: la sal no aporta proteína, energía ni calcio, así que le sale barato al
-- minimizador rellenar con ella. Sin tope, la pantalla puede devolver una
-- recomendación letal.
--
-- Es columna del maestro y no constante en código por la regla del sub-proyecto: el
-- dato viaja con el ingrediente y se cura con su propia procedencia, como las demás
-- columnas de `feed_master_items`. Se declara `numeric`, sin scale fijo, como las
-- demás medidas de la tabla, y no `varchar`: es un número que entra a una restricción.
--> statement-breakpoint
ALTER TABLE public.feed_master_items
  ADD COLUMN IF NOT EXISTS max_inclusion_pct numeric;
--> statement-breakpoint
-- Un tope de 0 vaciaría la fila del LP y uno mayor que 100 no significa nada. El
-- bloque DO hace re-ejecutable el archivo, como en 0060.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'feed_master_items_max_inclusion_chk'
  ) THEN
    ALTER TABLE public.feed_master_items
      ADD CONSTRAINT feed_master_items_max_inclusion_chk
      CHECK (max_inclusion_pct IS NULL OR (max_inclusion_pct > 0 AND max_inclusion_pct <= 100));
  END IF;
END $$;
