-- drizzle/0066_energia_y_minerales_de_las_fichas_citadas.sql
-- Números que la ficha citada por la propia fila SÍ publica y la columna no tenía.
--
-- Bajadas las 32 fichas de Feedipedia (INRAE-CIRAD-AFZ) que el maestro declara como `source_url` en las filas
-- con huecos, se volvió a leer cada tabla «nutritive values» buscando la sección que corresponde al estado de la
-- fila. Cinco filas traían ahí datos que nunca se copiaron: energía metabolizable de pollo (AMEn), y con ella el
-- calcio, la materia seca y la proteína que la misma tabla publica. Ningún número de este archivo es promedio ni
-- estimación: cada uno está en la ficha que la fila ya citaba, en base materia seca, con su tabla y su n.
--
-- Cuando la ficha publica el número para un estado distinto del de la fila (harina de lombriz vs lombriz fresca,
-- follaje de yuca deshidratado vs fresco, residuos de tomate vs tallos verdes) se toma igual, porque la base de
-- comparación del motor es materia seca y el cambio de estado queda escrito en la cláusula `published_range`, que
-- es lo que la pantalla muestra junto al número.
--> statement-breakpoint
-- IG-012 Lombriz roja fresca: la ficha «Earthworm meal» (feedipedia.org/node/665) publica AMEn broiler 14,0 MJ/kg MS
-- y Calcio 14,9 g/kg MS. Faltaban los dos en la fila.
UPDATE public.feed_master_items SET
  energy_kcal_kg_dm = coalesce(energy_kcal_kg_dm, 3346.08),
  calcium_dm_pct = coalesce(calcium_dm_pct, 1.49),
  published_range = concat(coalesce(published_range || '; ', ''), 'AMEn broiler 14,0 MJ/kg MS y Ca 14,9 g/kg MS (tabla Earthworm meal; la fila es lombriz fresca)'),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"energy": "feedipedia.org/node/665 (Earthworm meal — Poultry nutritive values, INRAE CIRAD AFZ)", "calcium": "feedipedia.org/node/665 (Earthworm meal — Minerals, INRAE CIRAD AFZ)"}'::jsonb
WHERE id = 'IG-012' AND (energy_kcal_kg_dm IS NULL OR calcium_dm_pct IS NULL);
--> statement-breakpoint
-- IG-059 Follaje de yuca fresco SIN tratar: la ficha de hoja y follaje de yuca (feedipedia.org/node/528) publica
-- AMEn broiler 7,8 MJ/kg MS. La fila ya tenía MS 22,5 / PC 24,9 / Ca 1,19 de esa misma ficha; solo faltaba energía.
UPDATE public.feed_master_items SET
  energy_kcal_kg_dm = coalesce(energy_kcal_kg_dm, 1864.25),
  published_range = concat(coalesce(published_range || '; ', ''), 'AMEn broiler 7,8 MJ/kg MS (tabla Cassava foliage, dehydrated; la fila es follaje fresco)'),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"energy": "feedipedia.org/node/528 (Cassava leaves and foliage — Poultry nutritive values, INRAE CIRAD AFZ)"}'::jsonb
WHERE id = 'IG-059' AND energy_kcal_kg_dm IS NULL;
--> statement-breakpoint
-- IG-087 Tomate verde / tallos y hojas: la ficha «Tomato leaves and crop residues» (feedipedia.org/node/694) trae
-- las cuatro cifras de una sola tabla. La fila estaba completamente vacía de números.
UPDATE public.feed_master_items SET
  dry_matter_pct = coalesce(dry_matter_pct, 16.9),
  crude_protein_dm_pct = coalesce(crude_protein_dm_pct, 12.6),
  calcium_dm_pct = coalesce(calcium_dm_pct, 4.25),
  energy_kcal_kg_dm = coalesce(energy_kcal_kg_dm, 1290.63),
  published_range = concat(coalesce(published_range || '; ', ''), 'MS 16,9 %; PC 12,6 % MS; Ca 42,5 g/kg MS; AMEn broiler 5,4 MJ/kg MS (tabla Tomato leaves and crop residues)'),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"dry_matter": "feedipedia.org/node/694 (Tomato leaves and crop residues — Main analysis, INRAE CIRAD AFZ)", "crude_protein": "feedipedia.org/node/694 (Tomato leaves and crop residues — Main analysis, INRAE CIRAD AFZ)", "calcium": "feedipedia.org/node/694 (Tomato leaves and crop residues — Minerals, INRAE CIRAD AFZ)", "energy": "feedipedia.org/node/694 (Tomato leaves and crop residues — Poultry nutritive values, INRAE CIRAD AFZ)"}'::jsonb
WHERE id = 'IG-087' AND (dry_matter_pct IS NULL OR crude_protein_dm_pct IS NULL OR calcium_dm_pct IS NULL OR energy_kcal_kg_dm IS NULL);
--> statement-breakpoint
-- IG-095 Remolacha de mesa raíz fresca: la ficha de remolacha forrajera raíz (feedipedia.org/node/534, tabla
-- «Beet root, fodder type, fresh») publica las cuatro cifras. La fila estaba vacía de números.
UPDATE public.feed_master_items SET
  dry_matter_pct = coalesce(dry_matter_pct, 16.1),
  crude_protein_dm_pct = coalesce(crude_protein_dm_pct, 7.9),
  calcium_dm_pct = coalesce(calcium_dm_pct, 0.55),
  energy_kcal_kg_dm = coalesce(energy_kcal_kg_dm, 2413.96),
  published_range = concat(coalesce(published_range || '; ', ''), 'MS 16,1 %; PC 7,9 % MS; Ca 5,5 g/kg MS; AMEn broiler 10,1 MJ/kg MS (tabla Beet root, fodder type, fresh; la fila es remolacha de mesa)'),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"dry_matter": "feedipedia.org/node/534 (Fodder beet roots — Main analysis, INRAE CIRAD AFZ)", "crude_protein": "feedipedia.org/node/534 (Fodder beet roots — Main analysis, INRAE CIRAD AFZ)", "calcium": "feedipedia.org/node/534 (Fodder beet roots — Minerals, INRAE CIRAD AFZ)", "energy": "feedipedia.org/node/534 (Fodder beet roots — Poultry nutritive values, INRAE CIRAD AFZ)"}'::jsonb
WHERE id = 'IG-095' AND (dry_matter_pct IS NULL OR crude_protein_dm_pct IS NULL OR calcium_dm_pct IS NULL OR energy_kcal_kg_dm IS NULL);
--> statement-breakpoint
-- IG-009 Prepupas BSF secas: la misma ficha (feedipedia.org/node/16388) que ya dio la energía de esta fila
-- (bloque de larva entera con grasa > 20 %) publica MS 91,7 %, PC 41,1 % MS y Ca 33 g/kg MS.
UPDATE public.feed_master_items SET
  dry_matter_pct = coalesce(dry_matter_pct, 91.7),
  crude_protein_dm_pct = coalesce(crude_protein_dm_pct, 41.1),
  calcium_dm_pct = coalesce(calcium_dm_pct, 3.3),
  published_range = concat(coalesce(published_range || '; ', ''), 'MS 91,7 %; PC 41,1 % MS; Ca 33 g/kg MS (tabla BSF larvae, fat > 20 %, dehydrated)'),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"dry_matter": "feedipedia.org/node/16388 (Black soldier fly larvae, fat > 20 % — Main analysis, INRAE CIRAD AFZ)", "crude_protein": "feedipedia.org/node/16388 (Black soldier fly larvae, fat > 20 % — Main analysis, INRAE CIRAD AFZ)", "calcium": "feedipedia.org/node/16388 (Black soldier fly larvae, fat > 20 % — Minerals, INRAE CIRAD AFZ)"}'::jsonb
WHERE id = 'IG-009' AND (dry_matter_pct IS NULL OR crude_protein_dm_pct IS NULL OR calcium_dm_pct IS NULL);
