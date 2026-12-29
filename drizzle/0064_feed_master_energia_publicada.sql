-- drizzle/0064_feed_master_energia_publicada.sql
-- Energía de aves que la fuente ya publicó y la columna no tenía.
--
-- El maestro declara 117 filas ofrecidas como alimento y solo 27 entran en la mezcla: a 98 les falta el número
-- de energía. Medido fila por fila contra el documento que la propia fila cita (`source_url` en 126 de 126),
-- resultó que SIX de ellas sí tienen energía de aves publicada en su ficha de Feedipedia (INRAE-CIRAD-AFZ) —
-- la sección «Poultry nutritive values», con AMEn de gallo o de pollo de engorde— y ese número nunca se copió
-- a la columna. No es un promedio ni una estimación: es el valor publicado, en base materia seca, con su tabla
-- y su n. Rellenar estos seis es buscar el dato en la fuente, que es lo que el productor pide, y no un acto de
-- curación.
--
-- La conversión es la misma que ya usa `src/lib/feeding/rango-publicado.ts`: 1 MJ/kg = 239,006 kcal/kg. Cada
-- UPDATE está condicionado a `energy_kcal_kg_dm IS NULL` —no pisa un número afirmado— y deja la cláusula y el
-- documento donde el motor los vuelve a encontrar: la cláusula va a `published_range` (así el texto y la
-- columna dicen lo mismo, una sola fuente) y el documento a `field_sources->'energy'`.
--> statement-breakpoint
UPDATE public.feed_master_items SET
  energy_kcal_kg_dm = 3632.89,
  published_range = concat(coalesce(published_range || '; ', ''), 'AMEn broiler 15,2 MJ/kg MS (tabla Cassava tubers, fresh)'),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"energy": "feedipedia.org/node/527 (Cassava tubers, fresh — Poultry nutritive values, INRAE CIRAD AFZ)"}'::jsonb
WHERE id = 'IG-035' AND energy_kcal_kg_dm IS NULL;
--> statement-breakpoint
UPDATE public.feed_master_items SET
  energy_kcal_kg_dm = 3609.00,
  published_range = concat(coalesce(published_range || '; ', ''), 'AMEn broiler 15,1 MJ/kg MS (SD 1,3; 13,4-15,8; n=3; tabla Cassava tubers, dehydrated)'),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"energy": "feedipedia.org/node/527 (Cassava tubers, dehydrated — Poultry nutritive values, INRAE CIRAD AFZ)"}'::jsonb
WHERE id = 'IG-038' AND energy_kcal_kg_dm IS NULL;
--> statement-breakpoint
UPDATE public.feed_master_items SET
  energy_kcal_kg_dm = 1864.25,
  published_range = concat(coalesce(published_range || '; ', ''), 'AMEn broiler 7,8 MJ/kg MS (n=1; tabla Cassava foliage, dehydrated)'),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"energy": "feedipedia.org/node/528 (Cassava foliage, dehydrated — Poultry nutritive values, INRAE CIRAD AFZ)"}'::jsonb
WHERE id = 'IG-060' AND energy_kcal_kg_dm IS NULL;
--> statement-breakpoint
UPDATE public.feed_master_items SET
  energy_kcal_kg_dm = 2581.26,
  published_range = concat(coalesce(published_range || '; ', ''), 'AMEn broiler 10,8 MJ/kg MS (SD 1,6; 8,7-12,3; n=6; tabla Taro, tuber, dried)'),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"energy": "feedipedia.org/node/537 (Taro tuber, dried — Poultry nutritive values, INRAE CIRAD AFZ)"}'::jsonb
WHERE id = 'IG-043' AND energy_kcal_kg_dm IS NULL;
--> statement-breakpoint
UPDATE public.feed_master_items SET
  energy_kcal_kg_dm = 1171.13,
  published_range = concat(coalesce(published_range || '; ', ''), 'AME poultry 4,9 MJ/kg MS (SD 2,5; 3,3-7,7; n=3; tabla Duckweed, dried)'),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"energy": "feedipedia.org/node/15722 (Duckweed, dried — Poultry nutritive values, INRAE CIRAD AFZ)"}'::jsonb
WHERE id = 'IG-066' AND energy_kcal_kg_dm IS NULL;
--> statement-breakpoint
-- La única energía de aves publicada para morera es la de la hoja deshidratada. Se declara en base MS, que es
-- la base en la que el motor compara, y la nota dice de qué estado salió el número para que la pantalla no lo
-- haga pasar por medida en hoja fresca.
UPDATE public.feed_master_items SET
  energy_kcal_kg_dm = 1338.43,
  published_range = concat(coalesce(published_range || '; ', ''), 'AMEn broiler 5,6 MJ/kg MS (tabla White mulberry leaf meal; la fila es hoja fresca)'),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"energy": "feedipedia.org/node/123 (White mulberry leaf meal — Poultry nutritive values, INRAE CIRAD AFZ)"}'::jsonb
WHERE id = 'IG-056' AND energy_kcal_kg_dm IS NULL;
