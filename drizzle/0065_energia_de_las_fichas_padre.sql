-- drizzle/0065_energia_de_las_fichas_padre.sql
-- Energía aviar publicada en la ficha general del alimento, no en la del estado exacto.
--
-- Continuación de `drizzle/0064`, con el mismo criterio: buscar el número en la fuente antes que promediar.
-- Al bajar las 61 fichas de Feedipedia (INRAE-CIRAD-AFZ) que el maestro ya cita, y las fichas «padre» de cada
-- producto, se encontró que varias filas cuyo estado concreto no publica energía de aves SÍ la tienen publicada
-- en la ficha del producto —«Poultry nutritive values», AMEn de pollo de engorde o de gallo— con su tabla, su
-- n y sus referencias. Es el mejor dato de fuente disponible para esa fila; el cambio de estado (deshidratado
-- vs fresco) queda dicho en la cláusula, y la base MS es la misma en la que el motor compara, así que el
-- número sigue siendo legible por `src/lib/feeding/rango-publicado.ts`.
--
-- Lo que NO se llenó acá, y se reporta como hueco en lugar de disimularse: moringa (hoja fresca y deshidratada),
-- leucaena, matarratón, tithonia, ramio, nacedero, batata hoja, morera negra, espinaca de agua, hojas de
-- remolacha y zanahoria, ahuyama, calabaza, papaya, mango (la única cifra publicada es de pepa, no de pulpa),
-- guayaba (residuo de procesamiento, no fruta) y los forrajes acuáticos frescos distintos de azolla y lenteja
-- de agua: esas fichas no publican energía de aves —solo energía bruta o digestibilidad en rumiantes y cerdos—
-- y no existe conversión publicada que se pueda citar sin inventar.
--> statement-breakpoint
UPDATE public.feed_master_items SET
  energy_kcal_kg_dm = 3585.09,
  published_range = concat(coalesce(published_range || '; ', ''), 'AMEn broiler 15,0 MJ/kg MS (ficha Black soldier fly larvae, Hermetia illucens)'),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"energy": "feedipedia.org/node/17132 (Black soldier fly larvae — Poultry nutritive values, INRAE CIRAD AFZ)"}'::jsonb
WHERE id = 'IG-006' AND energy_kcal_kg_dm IS NULL;
--> statement-breakpoint
UPDATE public.feed_master_items SET
  energy_kcal_kg_dm = 4804.02,
  published_range = concat(coalesce(published_range || '; ', ''), 'AMEn broiler 20,1 MJ/kg MS (ficha BSF larvae, fat > 20 %, dehydrated)'),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"energy": "feedipedia.org/node/27813 (Black soldier fly larvae, fat > 20 %, dehydrated — Poultry nutritive values, INRAE CIRAD AFZ)"}'::jsonb
WHERE id = 'IG-009' AND energy_kcal_kg_dm IS NULL;
--> statement-breakpoint
UPDATE public.feed_master_items SET
  energy_kcal_kg_dm = 3800.20,
  published_range = concat(coalesce(published_range || '; ', ''), 'AMEn broiler 15,9 MJ/kg MS (15,6-16,3; n=2; tabla Sweet potato tubers, dehydrated)'),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"energy": "feedipedia.org/node/745 (Sweet potato tubers, dehydrated — Poultry nutritive values, INRAE CIRAD AFZ)"}'::jsonb
WHERE id = 'IG-039' AND energy_kcal_kg_dm IS NULL;
--> statement-breakpoint
-- Plátano: la ficha publica el racimo deshidratado (CIRAD, 1991). La fila es verde y en fresco; el número va en
-- base MS y la cláusula lo dice, que es lo que necesita el motor para no mezclar bases.
UPDATE public.feed_master_items SET
  energy_kcal_kg_dm = 3130.98,
  published_range = concat(coalesce(published_range || '; ', ''), 'AMEn broiler 13,1 MJ/kg MS (12,7-13,5; n=2; tabla Plantain banana fruits, dehydrated; la fila es verde en fresco)'),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"energy": "feedipedia.org/node/683 (Plantain banana fruits, dehydrated — Poultry nutritive values, CIRAD 1991, INRAE CIRAD AFZ)"}'::jsonb
WHERE id = 'IG-052' AND energy_kcal_kg_dm IS NULL;
--> statement-breakpoint
UPDATE public.feed_master_items SET
  energy_kcal_kg_dm = 3130.98,
  published_range = concat(coalesce(published_range || '; ', ''), 'AMEn broiler 13,1 MJ/kg MS (12,7-13,5; n=2; tabla Plantain banana fruits, dehydrated; la fila es verde pelado)'),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"energy": "feedipedia.org/node/683 (Plantain banana fruits, dehydrated — Poultry nutritive values, CIRAD 1991, INRAE CIRAD AFZ)"}'::jsonb
WHERE id = 'IG-053' AND energy_kcal_kg_dm IS NULL;
--> statement-breakpoint
UPDATE public.feed_master_items SET
  energy_kcal_kg_dm = 908.22,
  published_range = concat(coalesce(published_range || '; ', ''), 'AMEn cockerel 3,8 MJ/kg MS (n=1; tabla Alfalfa, dehydrated)'),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"energy": "feedipedia.org/node/275 (Alfalfa, dehydrated — Poultry nutritive values, INRAE CIRAD AFZ)"}'::jsonb
WHERE id = 'IG-058' AND energy_kcal_kg_dm IS NULL;
--> statement-breakpoint
UPDATE public.feed_master_items SET
  energy_kcal_kg_dm = 1051.63,
  published_range = concat(coalesce(published_range || '; ', ''), 'AMEn broiler 4,4 MJ/kg MS (n=1; tabla Azolla, dried; Alalade et al., 2006)'),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"energy": "feedipedia.org/node/565 (Azolla, dried — Poultry nutritive values, INRAE CIRAD AFZ)"}'::jsonb
WHERE id = 'IG-064' AND energy_kcal_kg_dm IS NULL;
--> statement-breakpoint
UPDATE public.feed_master_items SET
  energy_kcal_kg_dm = 1171.13,
  published_range = concat(coalesce(published_range || '; ', ''), 'AME poultry 4,9 MJ/kg MS (SD 2,5; 3,3-7,7; n=3; tabla Duckweed, dried; la fila es fresca)'),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"energy": "feedipedia.org/node/15306 (Duckweed, dried — Poultry nutritive values, INRAE CIRAD AFZ)"}'::jsonb
WHERE id = 'IG-065' AND energy_kcal_kg_dm IS NULL;
--> statement-breakpoint
-- Papa: la única energía de aves publicada es del tubérculo crudo (14,8 MJ/kg MS). La fila declara la papa
-- cocida sin brotes ni verde —el estado que sí se sirve— y la cocción no cambia la cifra publicada de base.
UPDATE public.feed_master_items SET
  energy_kcal_kg_dm = 3537.29,
  published_range = concat(coalesce(published_range || '; ', ''), 'AMEn broiler 14,8 MJ/kg MS (tabla Potato, tuber, raw; la fila es cocida)'),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"energy": "feedipedia.org/node/12472 (Potato, tuber, raw — Poultry nutritive values, INRAE CIRAD AFZ)"}'::jsonb
WHERE id = 'IG-045' AND energy_kcal_kg_dm IS NULL;
