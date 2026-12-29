-- drizzle/0073_topes_por_especie.sql
-- El tope de uso deja de ser un número universal: pasa a declarar para qué especies se derivó.
--
-- POR QUÉ EXISTE (medido sobre `drizzle/0072`, no supuesto).
-- Las 105 cláusulas `Uso: tope` de la tanda anterior citan práctica aviar: 0 mencionan el cuy y 1 menciona el
-- conejo (IG-068). Aun así el tope se aplicaba a las siete especies, y el maestro permite conejo y cuy en la
-- mayoría de esas filas. Para una gallina ponedora un techo de 0,5 % de forraje oreado (IG-058) es una
-- restricción razonable; para un herbívoro de intestino grueso, cuya dieta se construye sobre heno y forraje,
-- ese mismo techo corta el ingrediente base: la mezcla necesita más volumen del que cabe en la ventana de
-- ingesta de la etapa (medido 29-dic: conejo gazapo quedaba `infeasible` forzando las filas de la finca, y las
-- raciones de cuy subían de densidad de materia seca hasta desbordar el comedero).
--
-- QUÉ HACE ESTA TANDA.
-- No re-cura ningún techo ni relaja la biología: registra de dónde salió cada número. Se añade
-- `max_inclusion_pct_species` y el formulador solo ata la fila LP cuando la especie formulada está en esa
-- lista. Fuera de ella la fila queda como «sin tope curado para esta especie» y se reporta en `supuestos`, que
-- es exactamente el estado honesto: para cuy y conejo no hay techo citado todavía.
--
-- DOS GRUPOS, y la frontera es textual:
-- - Las cinco minerales (IG-114/115/116/117/119, curadas en la tanda previa) y IG-068 reciben el
--   `target_species_json` de su propia fila: sus cláusulas sí nombran a los herbívoros, así que el techo
--   aplica a las especies que el maestro les reconoce. Son techos de calcio y fósforo, que no son aviares.
-- - Las 112 restantes reciben el clúster aviar (gallina, gallo, pollo, codorniz, pato), que es lo que citan.
--   Cuatro de esas filas ni siquiera tienen aves en `target_species_json`: con este cambio su techo deja de
--   atar a las especies que sí se ofrecen, que es lo correcto mientras no exista una cita para ellas.
--
-- El `feed_inventory` de la finca no cambia: un tope que el productor escribió a mano es suyo para todas sus
-- especies, y esa distinción se respeta en `prepararCandidatos`, que solo filtra por especie las filas del
-- catálogo.

ALTER TABLE public.feed_master_items
  ADD COLUMN IF NOT EXISTS max_inclusion_pct_species jsonb;
--> statement-breakpoint
COMMENT ON COLUMN public.feed_master_items.max_inclusion_pct_species IS
  'Especies para las que se derivó `max_inclusion_pct`. null = el tope aplica a todas (fila curada sin clúster); lista = solo ata a esas.';
--> statement-breakpoint
UPDATE public.feed_master_items
   SET max_inclusion_pct_species = target_species_json
 WHERE max_inclusion_pct IS NOT NULL
   AND id IN ('IG-114', 'IG-115', 'IG-116', 'IG-117', 'IG-119', 'IG-068');
--> statement-breakpoint
UPDATE public.feed_master_items
   SET max_inclusion_pct_species = '["gallina", "gallo", "pollo", "codorniz", "pato"]'::jsonb
 WHERE max_inclusion_pct IS NOT NULL
   AND id NOT IN ('IG-114', 'IG-115', 'IG-116', 'IG-117', 'IG-119', 'IG-068');
--> statement-breakpoint
DO $$
DECLARE
  huerfanas int;
  vacias int;
  aviares int;
BEGIN
  SELECT count(*) INTO huerfanas FROM public.feed_master_items
   WHERE max_inclusion_pct IS NOT NULL AND max_inclusion_pct_species IS NULL;
  IF huerfanas <> 0 THEN
    RAISE EXCEPTION 'filas con tope sin especies de procedencia: %', huerfanas;
  END IF;

  SELECT count(*) INTO vacias FROM public.feed_master_items
   WHERE max_inclusion_pct IS NOT NULL
     AND COALESCE(jsonb_array_length(max_inclusion_pct_species), 0) = 0;
  IF vacias <> 0 THEN
    RAISE EXCEPTION 'ningún tope puede quedar declarado para cero especies, medido: %', vacias;
  END IF;

  -- Las 112 de la tanda aviar no pueden reclamar herbívoros: si una cláusula futura cita conejo o cuy, su
  -- techo entra en este grupo y la prueba de procedencia lo tiene que ver, no asumirlo.
  SELECT count(*) INTO aviares FROM public.feed_master_items
   WHERE max_inclusion_pct_species @> '["gallina"]'::jsonb AND max_inclusion_pct IS NOT NULL;
  IF aviares < 100 THEN
    RAISE EXCEPTION 'el clúster aviar debería cubrir la tanda de 0072, medido: %', aviares;
  END IF;
END
$$;
