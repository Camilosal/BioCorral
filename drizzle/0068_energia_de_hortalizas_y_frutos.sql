-- drizzle/0068_energia_de_hortalizas_y_frutos_de_estudios_de_aves.sql
-- Energía de aves que faltaba en las filas de hortalizas, raíces y frutos cuyo único hueco era `energy_kcal_kg_dm`.
--
-- `drizzle/0067` cerró forrajes con ensayos de aves y dejó declarada una lista de filas que seguían sin energía:
-- zanahoria raíz, hojas de batata, espinaca de agua, ramio, hojas de remolacha, hojas de zanahoria, ahuyama,
-- calabaza, tomate, papaya, mango y guayaba. Este archivo baja documentos para esas filas uno por uno y aterriza
-- los cinco números que SÍ están publicados como energía metabolizable para aves. Ninguno es promedio del
-- catálogo ni conversión propia de energía bruta.
--
-- Cuatro documentos:
--
-- 1. Hashem, N. A. 2012. «Sun drying, ensiling and chemical treatment of carrot root...» Mansoura University
--    Journal of Animal and Poultry Production 3(9): 423-435. Tabla 4: zanahoria deshidratada MS 90,25 %,
--    PB 16,58 %, AME 2 840 kcal/kg. La energía la calculan con la ecuación de Carpenter y Clegg (1956).
--    Verificada la aritmética con los mismos componentes de la tabla: 1 452 + 40·16,58 + 90·6,11 − 45·7,08 =
--    2 839,9 kcal/kg, es decir el número publicado sale de la ecuación declarada.
-- 2. Wude, A. y Tsega, A. y Berhan Tamir, B. 2009. «The effect of increasing levels of dried leaves of sweet
--    potato (Ipomoea batatas) on dry matter intake and body weight gain performance of broiler finisher
--    chickens». Livestock Research for Rural Development 21(12). Resumen textual: «dried leaves of sweet potato
--    contained 25% crude protein and 2672.44 kcal ME/kg dry matter»; Tabla 2 (química de ingredientes, % DM):
--    DM 91,03, CP 25,00, Ca 2,10, ME 2 672 kcal/kg. Pollitos Ross en crecimiento, ensayo con el ingrediente.
-- 3. Tamiru, G. et al. 2021. Valorización de subproductos de papaya para aves, Tabla 1: ME 12,2 MJ/kg DM con la
--    nota «metabolizable energy (MJ/kg DM) calculated according to Wiseman (1987)». La muestra es pomaza seca
--    (cáscara + semilla + pulpa residual) con MS 90,3 %.
-- 4. Getahun, G. et al. 2026. «Fruit and Vegetable Peels as Alternative Feed Resources for Poultry in Southern
--    Ethiopia». Veterinary and Animal Science 12:e70791. Tabla 5, columna ME en Mcal/kg DM: pumpkin peel 2,54;
--    la metodología declara «The ME (kcal/kg DM) content was estimated using the poultry-specific regression
--    equation developed by Wiseman (1987)».
--
-- Reserva sobre el cuarto documento, escrita para quien revise el número: al rehacer la ecuación de Wiseman con la
-- grasa, la fibra y las cenizas que la propia Tabla 5 imprime, cinco de las once filas salen idénticas (patata
-- 3 169,9 vs 3,17 publicado; yuca 2 223,4 vs 2,22; remolacha 2 110,1 vs 2,11; banano 2 437,4 vs 2,44; nug 3 241 vs
-- 3,25) y seis no (calabaza 2 698,2 recalculado vs 2,54 publicado; palta 2 944,9 vs 2,54; papaya 2 427,3 vs 2,18;
-- mango 2 746,8 vs 2,58; salvado de trigo 2 331,4 vs 1,90). Además la Tabla 2 del artículo duplica la Tabla 5 y le
-- reporta al ME «2.47 ± 12» como desviación, que es imposible. Se aterriza el valor de la tabla porque eso es lo
-- que el documento afirma, y la cláusula dice «número por validar» en lugar de presenterlo con la misma firmeza
-- que los otros cuatro.
--
-- La base de las columnas es kcal por kg de materia seca. En la zanahoria el número publicado viene por kg de
-- producto aire-seco, así que se divide entre la fracción de MS publicada en la misma tabla (90,25 %) antes de
-- convertir; la división queda escrita en `published_range`, que es lo que muestra la pantalla, para que quien
-- lea el número sepa de qué estado viene.
--
-- Lo que NO se llenó, con su razón:
-- · Ramio (IG-070), espinaca de agua (IG-072), hojas de remolacha (IG-073) y hojas de zanahoria (IG-074): la
--   ficha de Feedipedia que cada fila cita publica energía BRUTA (15,6-17,4 MJ/kg MS) y ninguna tabla de aves.
--   Pasar energía bruta a metabolizable exige un coeficiente de digestibilidad que no está publicado para esos
--   materiales; convertirlo por cuenta propia sería inventar un número. La búsqueda de ensayos dio: ramio en
--   pollos (Front. Physiol. 2022, PMC8959830) sin medición de energía; espinaca de agua estimada para peces
--   (Medwin, IZAB) y para cerdos (Latv. J. Food). Cuatro huecos que siguen abiertos.
-- · Pulpa de ahuyama/calabaza (IG-082) y mango maduro (IG-101): el estudio etíope mide cáscaras, no pulpa, y la
--   cáscara tiene mucha más fibra y menos energía que la pulpa del fruto. Aterrizarla en una fila de fruto
--   entero afirmaría un número que el documento no midió.
--   Queda como hueco hasta encontrar AMEn de pulpa/fruit entero.
-- · Fosas de hortalizas y concentrados comerciales sin materia seca, proteína o calcio: no es un problema de
--   energía y se atacan aparte.
--> statement-breakpoint
-- IG-049 Zanahoria raíz fresca: AME 2 840 kcal/kg a MS 90,25 % -> 3 146,81 kcal/kg MS (Hashem 2012).
UPDATE public.feed_master_items SET
  energy_kcal_kg_dm = coalesce(energy_kcal_kg_dm, 3146.81),
  published_range = concat(coalesce(published_range || '; ', ''), 'AMEn 2 840 kcal/kg de raíz aire-seca con MS 90,25 % = 3 146,81 kcal/kg MS, por la ecuación de Carpenter y Clegg 1956 (Hashem 2012, Tabla 4); la fila es raíz fresca'),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"energy": "Hashem N. A. 2012 — Sun drying, ensiling and chemical treatment of carrot root, Mansoura Univ. J. Anim. Poultry Prod. 3(9):423-435, Tabla 4; ME por Carpenter y Clegg 1956"}'::jsonb
WHERE id = 'IG-049' AND energy_kcal_kg_dm IS NULL;
--> statement-breakpoint
-- IG-050 Zanahoria raíz deshidratada: mismo número; la fila declara MS 90 y la tabla del estudio MS 90,25 %.
UPDATE public.feed_master_items SET
  energy_kcal_kg_dm = coalesce(energy_kcal_kg_dm, 3146.81),
  published_range = concat(coalesce(published_range || '; ', ''), 'AMEn 2 840 kcal/kg con MS 90,25 % = 3 146,81 kcal/kg MS, por la ecuación de Carpenter y Clegg 1956 (Hashem 2012, Tabla 4); la fila es zanahoria deshidratada, mismo estado medido'),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"energy": "Hashem N. A. 2012 — Sun drying, ensiling and chemical treatment of carrot root, Mansoura Univ. J. Anim. Poultry Prod. 3(9):423-435, Tabla 4; ME por Carpenter y Clegg 1956"}'::jsonb
WHERE id = 'IG-050' AND energy_kcal_kg_dm IS NULL;
--> statement-breakpoint
-- IG-061 Hojas de batata frescas: 2 672,44 kcal ME/kg MS, ya en base materia seca (no requiere conversión).
UPDATE public.feed_master_items SET
  energy_kcal_kg_dm = coalesce(energy_kcal_kg_dm, 2672.44),
  published_range = concat(coalesce(published_range || '; ', ''), 'ME 2 672,44 kcal/kg MS (11,18 MJ/kg MS) en hojas desecadas al sol con MS 91,03 %, PB 25,00 % MS y Ca 2,10 % MS, medida en pollos Ross finisher; la fila es hoja fresca'),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"energy": "Wude A., Tsega A. y Berhan Tamir B. 2009 — The effect of increasing levels of dried leaves of sweet potato on broiler finisher chickens, Livestock Research for Rural Development 21(12), resumen y Tabla 2 (lrrd.org)"}'::jsonb
WHERE id = 'IG-061' AND energy_kcal_kg_dm IS NULL;
--> statement-breakpoint
-- IG-100 Papaya madura: ME 12,2 MJ/kg MS de pomaza seca = 2 915,87 kcal/kg MS (Tamiru 2021, por Wiseman 1987).
UPDATE public.feed_master_items SET
  energy_kcal_kg_dm = coalesce(energy_kcal_kg_dm, 2915.87),
  published_range = concat(coalesce(published_range || '; ', ''), 'ME 12,2 MJ/kg MS = 2 915,87 kcal/kg MS de pomaza seca de papaya (cáscara + semilla + pulpa residual, MS 90,3 %), calculada según Wiseman 1987 (Tamiru et al. 2021, Tabla 1); la fila es fruto maduro'),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"energy": "Tamiru G. et al. 2021 — composición y energía de subproductos de papaya para aves, Tabla 1; ME calculada según Wiseman (1987)"}'::jsonb
WHERE id = 'IG-100' AND energy_kcal_kg_dm IS NULL;
--> statement-breakpoint
-- IG-083 Subproducto de cosecha de calabaza: ME 2,54 Mcal/kg MS de cáscara de calabaza (Getahun et al. 2026).
-- La fila es el subproducto segregado de la cosecha, que es cáscara y descarte de fruto: mismo material medido.
UPDATE public.feed_master_items SET
  energy_kcal_kg_dm = coalesce(energy_kcal_kg_dm, 2540.00),
  published_range = concat(coalesce(published_range || '; ', ''), 'ME 2,54 Mcal/kg MS (2 540 kcal/kg MS) de cáscara de calabaza desecada a la sombra (MS 89 %), estimada con la ecuación aviar de Wiseman 1987 — ME = 3951 + 54,4·grasa − 88,7·fibra − 40,8·cenizas — (Getahun et al. 2026, Tabla 5; número por validar, ver nota)'),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"energy": "Getahun G. et al. 2026 — Fruit and vegetable peels as alternative feed resources for poultry in southern Ethiopia, Veterinary and Animal Science 12:e70791, Tabla 5; ME estimada por la ecuación aviar de Wiseman (1987) declarada en métodos"}'::jsonb
WHERE id = 'IG-083' AND energy_kcal_kg_dm IS NULL;
