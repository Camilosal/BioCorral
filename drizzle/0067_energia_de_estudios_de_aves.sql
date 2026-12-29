-- drizzle/0067_energia_de_estudios_de_aves.sql
-- Energía de aves publicada en estudios de alimentación, para las filas cuya ficha no la publica.
--
-- Cierre de la búsqueda en Feedipedia (`drizzle/0064`, `0065`, `0066`): tithonia, matarratón y nacedero tienen
-- ficha con materia seca, proteína y calcio, pero su tabla de valor nutritivo no publica energía para aves —
-- solo energía bruta o digestibilidad en rumiantes y cerdos. Para esas filas la fuente siguiente no era un
-- promedio del catálogo sino ensayos publicados de aves alimentadas con el mismo forraje, bajados uno por uno
-- y leídos en su tabla de resultados.
--
-- Tres documentos, tres números, ninguno estimado:
--
-- 1. Olmo-González, C., Verdecia-Acosta, D. M., Hernández-Montiel, L. G., Ojeda-Rodríguez, A. y Ramírez-de la
--    Ribera, J. L. «Composición química de la harina de follaje de Tithonia diversifolia». Enfoque UTE (redalyc
--    572271855001). Tabla 1: MS 88,91 %; PB 22,23 %; Ca 2,62 %; P 0,013 %; FDN 45,7 %; FDA 29,8 %; EM 6,09 MJ/kg
--    ± 0,049. La energía la calculan «according to the E.F.B.S.E.W.G (1989)», la European table of energy values
--    for Poultry feedstuffs — es decir, energía de aves, no de rumiantes.
-- 2. Santos Herrera, G. y Aslam Díaz, C. 2016. «Productive performance of naked neck chickens that were fed leaf
--    meals of Gliricidia sepium, Cajanus cajan and Morus alba». Revista MVZ Córdoba 21(1): 5145-5153. Frase
--    textual de resultados: «The average chemical composition of flours M. alba, G. sepium and C. cajan were:
--    92.80; 89 and 94.66% dry matter (DM), 24.80; 22.90 and 25.27% crude protein (CP), 2.96; 1.94 and 1.13%
--    calcium (Ca), 0.38; 0.23 and 0.33% phosphorus (P), 12.68; 27.22 and 39.14% crude fiber (CF) and 7.10; 8.74
--    and 7.64 MJ/kg of metabolizable energy (ME)». Pollos criollos, harinas de hoja.
-- 3. Rohaida Abdul Rashid, Lokman Hakim Idris, Hasliza Abu Hassim y Mohd Hezmee Mohd Noor. 2025. «Effect of
--    Trichanthera gigantea Leaf Harvested at Different Stages of Maturity on Its Nutrient and Secondary
--    Metabolites Compounds». Pertanika J. Trop. Agric. Sci. 48(6): 2119-2136. Cita de Berdos, Martin, Celestino
--    y Paragas 2019 (Philipp. J. Vet. Anim. Sci. 45(1): 48-57, patos): «on dry matter basis, the leaves presented
--    93.3% DM, 19.59% CP, 11.89% CF, 2.33% EE, 20.15% ash, 39.34% NFE, 3665 kcal/kg gross GE and 2310 kcal/kg ME».
--
-- La base: las columnas guardan kcal por kg de materia seca, así que un MJ/kg de harina se divide por la fracción
-- de MS de ESA harina publicada en la misma frase y se multiplica por 239,006 kcal/MJ. La división está escrita
-- en la cláusula `published_range` — que es lo que muestra la pantalla — para que quien lea el número vea de qué
-- producto y de qué estado viene, y no lo confunda con energía del forraje fresco.
--
-- Lo que NO se llenó: morera (IG-056, IG-057) ya tenía energía publicada en su propia ficha de Feedipedia y este
-- estudio da otra cifra; no se duplica el número ni se pisa el dato afirmado. Cajanus cajan no tiene fila en el
-- maestro. Ramio, batata hoja, espinaca de agua, hojas de remolacha y zanahoria, zanahoria raíz, ahuyama,
-- calabaza, tomate maduro, papaya, mango y guayaba siguen sin energía de aves: no hay AMEn publicado para esos
-- estados, y se reportan como hueco en lugar de rellenarse con una fórmula de conversión no citable.
--> statement-breakpoint
-- IG-062 Botón de oro (Tithonia) fresco: EM 6,09 MJ/kg de harina con MS 88,91 % -> 6,85 MJ/kg MS.
UPDATE public.feed_master_items SET
  energy_kcal_kg_dm = coalesce(energy_kcal_kg_dm, 1637.10),
  published_range = concat(coalesce(published_range || '; ', ''), 'EM 6,09 MJ/kg de harina de follaje (MS 88,91 %) = 6,85 MJ/kg MS, por la European table of energy values for Poultry Feedstuffs 1989; la fila es hoja fresca'),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"energy": "Olmo-González et al. — Composición química de la harina de follaje de Tithonia diversifolia, Enfoque UTE, Tabla 1 (redalyc.org/journal/5722/572271855001/) — ME por E.F.B.S.E.W.G. 1989, tabla europea de energía para aves"}'::jsonb
WHERE id = 'IG-062' AND energy_kcal_kg_dm IS NULL;
--> statement-breakpoint
-- IG-063 Botón de oro (Tithonia) seco: mismo estudio, misma base MS; la fila ya declara MS 86,7 %.
UPDATE public.feed_master_items SET
  energy_kcal_kg_dm = coalesce(energy_kcal_kg_dm, 1637.10),
  published_range = concat(coalesce(published_range || '; ', ''), 'EM 6,09 MJ/kg de harina de follaje (MS 88,91 %) = 6,85 MJ/kg MS, por la European table of energy values for Poultry Feedstuffs 1989; la fila es harina de hoja seca'),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"energy": "Olmo-González et al. — Composición química de la harina de follaje de Tithonia diversifolia, Enfoque UTE, Tabla 1 (redalyc.org/journal/5722/572271855001/) — ME por E.F.B.S.E.W.G. 1989, tabla europea de energía para aves"}'::jsonb
WHERE id = 'IG-063' AND energy_kcal_kg_dm IS NULL;
--> statement-breakpoint
-- IG-068 Matarratón hojas frescas: EM 8,74 MJ/kg de harina de Gliricidia sepium con MS 89 % -> 9,82 MJ/kg MS.
UPDATE public.feed_master_items SET
  energy_kcal_kg_dm = coalesce(energy_kcal_kg_dm, 2347.09),
  published_range = concat(coalesce(published_range || '; ', ''), 'EM 8,74 MJ/kg de harina de hoja (MS 89 %) = 9,82 MJ/kg MS, en pollos criollos; la fila es hoja fresca'),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"energy": "Santos Herrera G. y Aslam Díaz C. 2016 — Productive performance of naked neck chickens fed leaf meals of Gliricidia sepium, Cajanus cajan and Morus alba, Rev. MVZ Córdoba 21(1):5145-5153 (redalyc 69343172006)"}'::jsonb
WHERE id = 'IG-068' AND energy_kcal_kg_dm IS NULL;
--> statement-breakpoint
-- IG-069 Nacedero hojas frescas: Berdos et al. 2019, citado textualmente en Pertanika JTAS 48(6) 2025,
-- 2310 kcal/kg ME ya expresados «on dry matter basis» para la hoja deshidratada (MS 93,3 %). No requiere
-- conversión: la columna guarda exactamente esa unidad.
UPDATE public.feed_master_items SET
  energy_kcal_kg_dm = coalesce(energy_kcal_kg_dm, 2310.00),
  published_range = concat(coalesce(published_range || '; ', ''), 'EM 2310 kcal/kg MS (9,67 MJ/kg MS) para hoja deshidratada con MS 93,3 %, en aves; la fila es hoja fresca'),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"energy": "Berdos, Martin, Celestino y Paragas 2019 (Philipp. J. Vet. Anim. Sci. 45(1):48-57) citado en Rohaida Abdul Rashid et al. 2025, Pertanika J. Trop. Agric. Sci. 48(6):2119-2136, resultado de Trichanthera gigantea en base materia seca"}'::jsonb
WHERE id = 'IG-069' AND energy_kcal_kg_dm IS NULL;
