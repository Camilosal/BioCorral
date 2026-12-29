-- 0077: cerrar las dos filas de forraje que seguían sin perfil, con el dataset oficial AGROSAVIA.
--
-- AlimenTro (datos.gov.co 6arb-d547, AGROSAVIA) trae análisis bromatológicos colombianos estratificados por
-- edad de corte y por fracción de la planta, algo que ni Feedipedia ni FeedTables publican para estos dos
-- productos. No se inventa ningún número: proteína, grasa, cenizas y fibra detergente de `IG-032` salen de los
-- dos registros de plántula entera de maíz hidropónico al día 10 (ids 14848 y 7060), y los de `IG-071` de los
-- ocho cortes de hoja y tallo de 21 a 42 días. La materia seca en fresco y el calcio no están en ese dataset
-- (todas sus columnas son base seca y no publica minerales), así que vienen de Salas-Pérez 2010 y de Cuesta &
-- Machado 2009 para el FVH, y del promedio publicado de la ficha de Feedipedia para el pasto elefante.
--
-- IG-032 entra a la mezcla: ya tiene las cuatro columnas duras. Su energía es proxy —ecuación aviar de Wiseman
-- 1987 sobre las celdas de la propia fila— porque ninguna fuente publica energía metabolizable aviar para
-- brotes de maíz en bandeja, y la regla A-9 prohíbe anclar la columna en la energía de rumiantes que sí publica
-- AGROSAVIA. El término de fibra se resuelve con fibra ácido detergente (la fuente no publica fibra cruda de
-- Weende), que es mayor que Weende, así que la cifra queda sesgada a la baja: piso conservador declarado.
--
-- IG-071 NO entra, y esta tanda corrige por qué estaba escrito: no es que falten datos de forraje joven —AGROSAVIA
-- sí los estratifica por edad—, es que no existe energía metabolizable aviar publicada para pasto elefante. Se
-- completan materia seca, proteína, calcio, fósforo total, grasa y fibra, y la cláusula EM declara el bloqueo
-- real con la aritmética que lo muestra: la ecuación aviar sobre los promedios de la ficha da 294,69 kcal/kg MS,
-- 7 % de su propia energía bruta, o sea la ecuación sale de su dominio de calibración, no de que el pasto sea inerte.
--
-- Los topes de uso estaban guardados en tal cual porque la fila no tenía materia seca; ahora que la tienen
-- pasan a base materia seca, que es como los lee el formulador. Se usa la conversión de la casa (regla D de
-- drizzle/0072): m = 100·p·d / (p·d + 88·(100 − p)) y guardado = piso₁(mínimo(p, m)), con d = MS de la fila y
-- 88 % = MS del resto de la ración. IG-032: p 23, d 15,79 → m 5,09 → guardado 5. IG-071: p 5, d 17,9 →
-- m 1,06 → guardado 1. La misma fórmula reproduce los 4,3 de IG-006 y los 9 de IG-007 ya en producción.
--
-- Cada cláusula conserva el rechazo anterior detrás de «antes: ». Cada sentencia va protegida con
-- `and dry_matter_pct is null` y el fence del veredicto leído, de modo que re-ejecutar la migración no cambia
-- nada ni pisa curaduría posterior. El `published_range` se escribe para que `rango-publicado.ts` lea de él
-- exactamente los valores de las columnas: ninguna cláusula arranca con una etiqueta de nutriente que
-- el analizador pudiera interpretar como un número distinto, y la cláusula de energía de IG-071 no existe.
--> statement-breakpoint
-- IG-032 Forraje verde hidropónico de maíz 7–10 días  ←  AGROSAVIA 6arb-d547 ids 14848, 7060 + Salas-Pérez 2010 + Cuesta & Machado 2009
update public.feed_master_items
   set field_verdict = 'MS: tabla (15,79 % tal cual: promedio del corte al día 12 en el Cuadro 2 de Salas-Pérez 2010, Terra Latinoamericana 28(4):355-360, que en la misma tabla registra 18,13 % al día 14 y 21,55 % al día 16; Lorenzo trae 25,55 % al día 10 y 19,24 % al día 12, es decir sentido contrario del cambio con la edad, así que se fija el extremo bajo y la banda publicada queda en 15,79-25,55 %; antes: no hay ficha publicada; los datos de forrajes de cebada o de maiz de campo no son trasladables a brotes de bandeja); PB: tabla (13,28 % MS: promedio de los dos registros de maíz forrajero hidropónico hoja-tallo-raíz al día 10 del dataset oficial AGROSAVIA AlimenTro 6arb-d547, ids 14848 Casanare con 10,89 y 7060 La Guajira con 15,66 % MS. Coherente con los 15,04 % MS del día 12 del Cuadro 2 de Salas-Pérez. Descartado como ancla el 26,9 % de follaje y 15,3 % de raíz de Cuesta & Machado 2009: son fracciones separadas y el estudio no publica el rendimiento que las combine); EM: proxy (2.193,28 kcal/kg MS; ecuación aviar de Wiseman 1987 (3951 + 54,4·grasa − 88,7·fibra − 40,8·cenizas) con las celdas de esos dos mismos registros de AGROSAVIA: grasa 2,69 % MS, cenizas 5,34 % MS y 19,01 % MS de fibra ácido detergente como sustituto de la fibra cruda, que la fuente no publica. Sesgo declarado: el coeficiente de fibra está calibrado en fibra cruda de Weende y el FDA es mayor, así que el término castiga de más y el número queda como piso conservador. La única energía que AGROSAVIA publica para esta fila es de rumiantes (2,00-2,27 Mcal EM/kg MS) y la regla A-9 prohíbe anclar la columna en energía de otra especie. Cifra rechazada: 3.216 kcal/kg EM de las tablas circulantes de FVH, cuyo control de maíz sin germinar es imposible en base seca; antes: no generalizable); Ca: tabla (0,16 % MS: Cuesta & Machado 2009, Revista Bioetnia 6(2):127-134, miden el forraje verde hidropónico de maíz para pollos de engorde en Colombia y publican calcio por fracción y corte —follaje 0,13 / 0,19 / 0,19 % y raíz 0,19 / 0,11 / 0,19 % a los días 10, 12 y 15—; el valor de la fila es el promedio simple de las dos fracciones del corte del día 10, 0,13 y 0,19 %, porque el artículo no publica el rendimiento que las pese. Corrobora Carballido 2005 con 0,10 %, citado en la misma discusión. Rechazado: 0,33-0,34 % de las tablas derivadas de IJAT, cuyo maíz sin germinar queda varias veces por encima del calcio normal del grano, 0,02-0,03 % MS, o sea no están en base seca); P total: tabla (0,17 % MS: mismo estudio y mismo corte, fósforo de follaje 0,19 % y de raíz 0,15 %, promedio simple. El propio artículo cita 0,48 % de Carballido 2005 y 0,16-0,18 % en los cortes 12 y 15; se fija el dato medido para este producto. La columna no la consume el formulador, que usa el fósforo disponible; antes: no generalizable); P disp: no_generalizable (ninguna de las tres fuentes declara digestibilidad aviar del fósforo para brotes de maíz en bandeja, y la que la menciona lo hace sobre fósforo total; el requerimiento de la etapa sigue cubriéndose con la fuente mineral de la receta; antes: no publicada); Uso: tope 5 % de la MS (23 % de la ración tal cual con 15,79 % de MS de la fila y ración al 88 % de MS = 5,09 % de la MS, guardado al piso 5 %) — práctica citada en forageresearch.in/wp-content/uploads/2020-07-98-100.pdf, forraje verde hidropónico de maíz, mismo producto afirmado en la misma fuente (se nombran los niveles mayores citados en ella); antes: tope 23 % de la ración tal cual porque la fila no tenía materia seca curada; Lis: no_generalizable (ninguna fuente de esta fila publica lisina con digestibilidad ileal estandarizada aviar para el producto exacto; antes: no generalizable); Met+Cys: no_generalizable (igual que la lisina: sin tabla SID aviar del producto específico; antes: no generalizable); Grasa: tabla (2,69 % MS: promedio del extracto etéreo de los dos registros de AGROSAVIA del día 10, 2,63 y 2,74 % MS. Salas-Pérez publica 3,36 % de grasa al día 12 en la misma tabla; antes: no generalizable); Fibra: no_generalizable (AGROSAVIA publica fibra ácido detergente 19,01 % y fibra neutro detergente 44,66 % MS para estos cortes, y Salas-Pérez 10,08 % de FAD con 38,26 % de FND al día 12, pero ninguna declara fibra cruda de Weende, que es la columna; Cuesta & Machado la midieron por fracción sin publicar el reparto de materia seca que combine follaje y raíz; antes: no generalizable)',
       dry_matter_pct = coalesce(dry_matter_pct, 15.79),
       crude_protein_dm_pct = coalesce(crude_protein_dm_pct, 13.28),
       energy_kcal_kg_dm = coalesce(energy_kcal_kg_dm, 2193.28),
       calcium_dm_pct = coalesce(calcium_dm_pct, 0.16),
       total_phosphorus_dm_pct = coalesce(total_phosphorus_dm_pct, 0.17),
       fat_dm_pct = coalesce(fat_dm_pct, 2.69),
       composition_notes = 'El perfil viene de tres fuentes primarias colombianas. AGROSAVIA (dataset oficial AlimenTro 6arb-d547, ids 14848 y 7060, plántula entera hoja-tallo-raíz al corte día 10) da proteína 13,28, grasa 2,69, cenizas 5,34, fibra ácido detergente 19,01 y fibra neutro detergente 44,66 % MS. Salas-Pérez 2010 (Terra Latinoamericana 28(4):355-360, Cuadro 2) da la materia seca en fresco: 15,79 % al corte día 12, en banda 15,79-25,55 % según autor y edad de corte. Cuesta & Machado 2009 (Bioetnia 6(2):127-134) da calcio 0,16 y fósforo total 0,17 % MS, promedio simple de follaje y raíz del corte día 10. Ninguna publica energía metabolizable para aves: la columna de 2.193,28 kcal/kg MS es la ecuación aviar de Wiseman 1987 aplicada a las celdas de AGROSAVIA con FDA en lugar de fibra cruda de Weende, así que es un piso declarado y no una medición. Quedan sin valor la fibra cruda (la fuente solo trae FDN y FDA) y el fósforo disponible. Con esto la fila entra a la mezcla con tope 5 % de la MS. El análisis propio de la bandeja de la finca sigue siendo preferible: el rendimiento en materia seca del forraje hidropónico cambia con la semilla, el agua y la luz.',
       max_inclusion_pct = 5,
       evidence_quality = 'PROXY',
       composition_reviewed_at = '2026-12-29',
       source_url = 'https://bioetnia.iiap.org.co/index.php/bioetnia/article/view/76',
       published_range = concat(coalesce(published_range || '; ', ''),
         'MS 15,79 % tal cual (Salas-Pérez 2010, Terra Latinoam 28(4):355-360, Cuadro 2, corte día 12: 18,13 % al día 14 y 21,55 % al día 16',
         ' Lorenzo reporta 25,55 % al día 10 y 19,24 % al día 12, sentido inverso del cambio con la edad, banda publicada 15,79-25,55 %)',
         '; PB 13,28 % MS (AGROSAVIA AlimenTro 6arb-d547 ids 14848 y 7060, plántula entera al día 10: 10,89 y 15,66 % MS)',
         '; Grasa 2,69 % MS (extracto etéreo de esos dos registros: 2,63 y 2,74 % MS; Salas-Pérez publica 3,36 % al día 12)',
         '; Cenizas 5,34 % MS (5,85 y 4,83 % MS en los mismos registros)',
         '; FDA 19,01 % MS (23,40 y 14,62) y FDN 44,66 % MS (47,42 y 41,89), la fuente no publica fibra cruda de Weende',
         '; Ca 0,16 % MS (Cuesta & Machado 2009, Bioetnia 6(2):127-134, corte día 10: follaje 0,13 y raíz 0,19 % MS, promedio simple',
         ' Carballido 2005 citado en el propio artículo reporta 0,10 %)',
         '; P total 0,17 % MS (mismo estudio y corte: follaje 0,19 y raíz 0,15 % MS',
         ' el artículo cita 0,48 % de Carballido 2005, no usado)',
         '; EM estimada 2193,28 kcal/kg MS (Wiseman 1987 sobre grasa 2,69, FDA 19,01 y cenizas 5,34 % MS de AGROSAVIA)',
         '; energía rumiante publicada AGROSAVIA 2,00-2,27 Mcal EM/kg MS, no usada como ancla',
         '; Uso: tope 5 % de la MS (23 % de la ración tal cual con 15,79 % de MS de la fila y ración al 88 % de MS = 5,09 % de la MS, guardado al piso 5 %) — práctica citada en forageresearch.in/wp-content/uploads/2020-07-98-100.pdf'),
       field_sources = coalesce(field_sources, '{}'::jsonb) || '{
         "dry_matter": "redalyc.org/pdf/573/57318502007.pdf (Salas-Pérez 2010, Terra Latinoamericana 28(4):355-360, Cuadro 2, días a cosecha 12)",
         "crude_protein": "datos.gov.co/d/6arb-d547 (AGROSAVIA AlimenTro, ids 14848 y 7060, Maíz forrajero hidroponico Hoja-Tallo-Raíz, edad de corte 10 d)",
         "fat": "datos.gov.co/d/6arb-d547 (AGROSAVIA AlimenTro, extracto etéreo g/100 g MS, ids 14848 y 7060)",
         "energy": "datos.gov.co/d/6arb-d547 (AGROSAVIA AlimenTro, ids 14848 y 7060) + Wiseman 1987, ecuación aviar con FDA como sustituto de fibra cruda",
         "calcium": "bioetnia.iiap.org.co/index.php/bioetnia/article/view/76 (Cuesta & Machado 2009, Bioetnia 6(2):127-134, tabla de calcio por fracción y corte)",
         "total_phosphorus": "bioetnia.iiap.org.co/index.php/bioetnia/article/view/76 (Cuesta & Machado 2009, fósforo de follaje y raíz al corte día 10)"
       }'::jsonb
 where id = 'IG-032'
   and dry_matter_pct is null
   and field_verdict like 'MS: no_generalizable (no hay ficha publicada%';
--> statement-breakpoint
-- IG-071 Pasto elefante tierno  ←  AGROSAVIA 6arb-d547 (8 cortes 21-42 d) + Feedipedia node/395
update public.feed_master_items
   set field_verdict = 'MS: tabla (17,9 % tal cual: promedio publicado de las 1.036 muestras de la ficha de Feedipedia node/395 «Elephant grass (Pennisetum purpureum), aerial part, fresh», con SD 5,9 y banda 8,6-41,0 %. La ficha no tiene sub-tabla de hoja tierna: es el promedio de todas las edades de corte, y un corte joven de pasto elefante cae en el tercio bajo de esa banda, así que el número usado va al alza en materia seca; antes: la ficha agrega cortes de todas las edades: DM 8,6-41,0 % tal cual); PB: tabla (14,12 % MS: promedio de los ocho cortes de hoja y tallo de 21 a 42 días del dataset oficial AGROSAVIA AlimenTro 6arb-d547, ids 14799, 216, 212, 218, 43165, 214, 69 y 377, que van de 8,33 a 19,44 % MS. Se descarta como perfil de forraje joven el promedio agregado de Feedipedia, 9,7 % MS con n=2.209 y banda 2,8-22,7, porque mezcla todas las madureces; antes: CP 2,8-22,7 % MS segun madurez; el promedio 9,7 no es perfil de hoja tierna); EM: no_generalizable (la única energía aviar que publica la ficha es energía bruta: 17,4 MJ/kg MS con n=5, y energía bruta no es energía metabolizable. AGROSAVIA publica para estos mismos cortes energía digestible 2,02-2,77 Mcal/kg MS y energía metabolizable de rumiantes 1,59-2,21 Mcal/kg MS, y la regla A-9 prohíbe anclar la columna en energía de otra especie. La ecuación aviar de Wiseman 1987 tampoco es trasladable: con los promedios de la propia ficha (grasa 2,0, fibra 36,1, cenizas 13,8 % MS) su término de fibra, 88,7 × 36,1 = 3.202 kcal, anula el término de partida y deja 294,69 kcal/kg MS, apenas 7 % de su energía bruta de 4.158,7 kcal —la ecuación sale de su dominio de calibración en dietas de concentrado, no de que el pasto sea inerte—. Mientras no exista una energía metabolizable medida en aves, la fila queda fuera de la mezcla y el forraje se cuenta como libre; antes: solo energia bruta y digestibilidad ruminal); Ca: tabla (0,36 % MS: 3,6 g/kg MS es el promedio publicado de 1.160 muestras de la ficha agregada de Feedipedia, con SD 1,3 y banda 1,4-7,6 g/kg MS, o sea 0,14-0,76 % MS. AGROSAVIA no publica minerales en sus 29 registros de hoja y tallo, así que no existe un calcio estratificado por edad de corte para este forraje; el extremo alto de la banda corresponde a cortes maduros y bien fertilizados; antes: 0,14-0,76 % MS); P total: tabla (0,29 % MS: 2,9 g/kg MS promedio de 1.762 muestras de la misma ficha, SD 1,2, banda 0,7-6,6 g/kg MS, o sea 0,07-0,66 % MS. La columna de fósforo total no la consume el formulador, que usa el fósforo disponible; antes: 0,07-0,66 % MS); P disp: no_generalizable (ninguna de las dos fuentes declara fósforo disponible para aves en pasto elefante: la ficha publica fósforo total y el dataset no publica minerales; antes: no publicada); Uso: tope 1 % de la MS (5 % de la ración tal cual con 17,9 % de MS de la fila y ración al 88 % de MS = 1,06 % de la MS, guardado al piso 1 %) — práctica citada en fao.org/4/i3273e/i3273e.pdf; antes: tope 5 % de la ración tal cual porque la fila no tenía materia seca curada; Lis: no_generalizable (la fuente no publica digestibilidad aviar para este alimento); Met+Cys: no_generalizable (la fuente no publica digestibilidad aviar para este alimento); Grasa: tabla (1,86 % MS: promedio del extracto etéreo de los mismos ocho cortes jóvenes de AGROSAVIA, de 1,42 a 2,31 % MS. Corrobora el promedio agregado de Feedipedia: 2,0 % MS con SD 0,6, banda 1,0-3,8 y n=1.022; antes: 1,0-3,8 % MS); Fibra: tabla (36,1 % MS: fibra cruda promedio publicada de 1.091 muestras de la ficha de Feedipedia, SD 3,9, banda 25,5-43,2 % MS. Es promedio de todas las edades de corte; AGROSAVIA solo publica FDN 60,17 y FDA 32,56 % MS en los cortes de 21-42 días, que no son fibra cruda de Weende; antes: 25,5-43,2 % MS)',
       dry_matter_pct = coalesce(dry_matter_pct, 17.9),
       crude_protein_dm_pct = coalesce(crude_protein_dm_pct, 14.12),
       calcium_dm_pct = coalesce(calcium_dm_pct, 0.36),
       total_phosphorus_dm_pct = coalesce(total_phosphorus_dm_pct, 0.29),
       fat_dm_pct = coalesce(fat_dm_pct, 1.86),
       crude_fiber_dm_pct = coalesce(crude_fiber_dm_pct, 36.1),
       max_inclusion_pct = 1,
       evidence_quality = 'TABLA PARCIAL',
       composition_reviewed_at = '2026-12-29',
       published_range = concat(coalesce(published_range || '; ', ''),
         'MS 17,9 % tal cual (Feedipedia node/395, aerial part fresh: SD 5,9, banda 8,6-41,0, n=1036',
         ' el forraje joven cae en el tercio bajo de la banda)',
         '; PB 14,12 % MS (AGROSAVIA AlimenTro 6arb-d547, promedio de los cortes de hoja y tallo de 21-42 días ids 14799 216 212 218 43165 214 69 377: banda 8,33-19,44 % MS)',
         '; Grasa 1,86 % MS (extracto etéreo de esos ocho cortes: banda 1,42-2,31 % MS; el promedio agregado de Feedipedia es 2,0, SD 0,6, n=1022)',
         '; Cenizas 12,17 % MS (10,19-14,15 % MS en los mismos cortes)',
         '; Fibra bruta 36,1 % MS (Feedipedia, SD 3,9, banda 25,5-43,2, n=1091',
         ' AGROSAVIA publica FDN 60,17 y FDA 32,56 % MS en los cortes jóvenes y no fibra cruda de Weende)',
         '; Ca 3,6 g/kg MS = 0,36 % MS (Feedipedia, SD 1,3, banda 1,4-7,6 g/kg MS, n=1160)',
         '; P total 2,9 g/kg MS = 0,29 % MS (Feedipedia, SD 1,2, banda 0,7-6,6 g/kg MS, n=1762)',
         '; energía bruta 17,4 MJ/kg MS (SD 1,1, n=5) y energía de rumiantes AGROSAVIA ED 2,02-2,77 Mcal/kg MS con EM rumiante 1,59-2,21 Mcal/kg MS',
         '; ninguna fuente publica energía metabolizable para aves en este forraje',
         '; Uso: tope 1 % de la MS (5 % de la ración tal cual con 17,9 % de MS de la fila y ración al 88 % de MS = 1,06 % de la MS, guardado al piso 1 %) — práctica citada en fao.org/4/i3273e/i3273e.pdf'),
       field_sources = coalesce(field_sources, '{}'::jsonb) || '{
         "dry_matter": "feedipedia.org/node/395 (Elephant grass, aerial part, fresh — Dry matter % as fed: avg 17,9, SD 5,9, min 8,6, max 41,0, n=1036)",
         "crude_protein": "datos.gov.co/d/6arb-d547 (AGROSAVIA AlimenTro, proteína cruda g/100 g MS, cortes de hoja y tallo de 21-42 d: ids 14799, 216, 212, 218, 43165, 214, 69, 377)",
         "fat": "datos.gov.co/d/6arb-d547 (AGROSAVIA AlimenTro, extracto etéreo g/100 g MS, los mismos ocho cortes) — corrobora feedipedia.org/node/395 (Ether extract avg 2,0, n=1022)",
         "crude_fiber": "feedipedia.org/node/395 (Crude fibre % DM: avg 36,1, SD 3,9, min 25,5, max 43,2, n=1091)",
         "calcium": "feedipedia.org/node/395 (Calcium g/kg DM: avg 3,6, SD 1,3, min 1,4, max 7,6, n=1160)",
         "total_phosphorus": "feedipedia.org/node/395 (Phosphorus g/kg DM: avg 2,9, SD 1,2, min 0,7, max 6,6, n=1762)"
       }'::jsonb,
       composition_notes = 'AGROSAVIA (dataset oficial AlimenTro 6arb-d547) sí estratifica el pasto elefante por edad de corte: 29 registros de hoja y tallo de 21 a 91 días, con proteína 14,12 % MS en los ocho cortes de 21-42 días frente a 10,39 % en el conjunto, y grasa 1,86 % MS en los cortes jóvenes. Feedipedia (node/395) agrega más de 2.000 muestras de todas las madureces, sin sub-tabla de hoja tierna (materia seca 8,6-41,0 % en fresco, media 17,9). Lo que no publica ninguna de las dos es la energía metabolizable para aves: la ficha trae energía bruta 17,4 MJ/kg MS y AGROSAVIA energía de rumiantes (EM 1,59-2,21 Mcal/kg MS), que la regla A-9 no deja usar como ancla. Aplicar la ecuación aviar de Wiseman 1987 a los promedios de la ficha da 294,69 kcal/kg MS, 7 % de su propia energía bruta: la ecuación sale de su dominio de calibración con fibra de forraje, no de que el pasto sea inerte. Por eso la fila entra al maestro con materia seca, proteína, calcio, fósforo total, grasa y fibra, pero sigue fuera de la mezcla calculada: el pasto elefante se cuenta como forraje libre de pastoreo o corte directo, no como ingrediente de ración.'
 where id = 'IG-071'
   and dry_matter_pct is null
   and field_verdict like 'MS: no_generalizable (la ficha agrega cortes de todas las edades%';
--> statement-breakpoint
do $$
declare
  fila record;
  citado numeric;
  lista text[] := array['IG-032', 'IG-071'];
begin
  -- IG-032 quedó con las cuatro columnas duras y su calidad de evidencia coherente con la cláusula EM.
  select * into fila from public.feed_master_items where id = 'IG-032';
  if fila.dry_matter_pct is null or fila.crude_protein_dm_pct is null
     or fila.energy_kcal_kg_dm is null or fila.calcium_dm_pct is null then
    raise exception '0077: IG-032 sigue sin las cuatro columnas duras del portillo';
  end if;
  if fila.evidence_quality <> 'PROXY' or fila.row_role <> 'alimento' then
    raise exception '0077: IG-032 quedó con evidencia % y rol %', fila.evidence_quality, fila.row_role;
  end if;

  -- IG-071 no puede haber ganado energía: no existe EM aviar publicada para pasto elefante.
  select * into fila from public.feed_master_items where id = 'IG-071';
  if fila.energy_kcal_kg_dm is not null then
    raise exception '0077: IG-071 publicó una energía que ninguna fuente aviaria respalda';
  end if;
  if not (fila.field_verdict ~* '(^|; )EM: *no_generalizable') then
    raise exception '0077: IG-071 perdió la cláusula EM que explica por qué queda fuera de la mezcla';
  end if;

  -- Ninguna fila de la tanda puede publicar un valor cuya cláusula lo siga rehusando.
  for fila in
    select f.id, string_agg(u.cl, ', ' order by u.cl) as campos
      from public.feed_master_items f
      join lateral unnest(
        array['MS', 'PB', 'EM', 'Ca', 'P total', 'P disp', 'Lis', 'Met+Cys', 'Grasa', 'Fibra'],
        array['dry_matter_pct', 'crude_protein_dm_pct', 'energy_kcal_kg_dm', 'calcium_dm_pct',
              'total_phosphorus_dm_pct', 'available_phosphorus_dm_pct', 'lysine_dig_dm_pct',
              'met_cys_dig_dm_pct', 'fat_dm_pct', 'crude_fiber_dm_pct']
      ) as u(cl, col) on true
     where f.id = any(lista)
       and (to_jsonb(f) ->> u.col) is not null
       and f.field_verdict ~ ('(^|; )' || replace(u.cl, '+', '\+') || ': *no_generalizable')
     group by f.id
  loop
    raise exception '0077: % publicó valor en % pero su veredicto sigue rehusándolo', fila.id, fila.campos;
  end loop;

  -- La cifra de energía escrita en la cláusula es exactamente la de la columna.
  for fila in
    select id, energy_kcal_kg_dm,
           substring(field_verdict from '([0-9][0-9 .,]{1,12}) *kcal/kg MS') as texto
      from public.feed_master_items
     where id = any(lista)
       and energy_kcal_kg_dm is not null
       and field_verdict ~* '(^|; )EM: *(tabla|proxy)'
  loop
    if fila.texto is null then
      raise exception '0077: % declara EM: tabla/proxy sin cifra en kcal/kg MS', fila.id;
    end if;
    citado := replace(replace(replace(fila.texto, ' ', ''), '.', ''), ',', '.')::numeric;
    if abs(fila.energy_kcal_kg_dm - citado) > 0.005 then
      raise exception '0077: % cita % kcal/kg MS pero la columna guarda %', fila.id, fila.texto, fila.energy_kcal_kg_dm;
    end if;
  end loop;

  -- El tope de uso de la tanda está en base materia seca con la conversión de la casa (regla D de 0072):
  -- m = 100·p·d / (p·d + 88·(100 − p)) y guardado = piso₁(mínimo(p, m)). La misma fórmula reproduce los
  -- 4,3 de IG-006 y los 9 de IG-007 que ya están en producción, así que no es una regla nueva de esta tanda.
  for fila in
    select id, max_inclusion_pct, dry_matter_pct, field_verdict,
           case id when 'IG-032' then 23 when 'IG-071' then 5 end as tal_cual
      from public.feed_master_items
     where id = any(lista)
  loop
    if fila.max_inclusion_pct is null or fila.dry_matter_pct is null then
      raise exception '0077: % quedó sin tope o sin materia seca, no es convertible', fila.id;
    end if;
    if fila.max_inclusion_pct <> floor(least(fila.tal_cual,
         100.0 * fila.tal_cual * fila.dry_matter_pct
         / (fila.tal_cual * fila.dry_matter_pct + 88.0 * (100 - fila.tal_cual))) * 10) / 10 then
      raise exception '0077: % guarda tope % de la MS y la regla D de 0072 da % para % %% tal cual con % %%MS',
        fila.id, fila.max_inclusion_pct,
        floor(least(fila.tal_cual, 100.0 * fila.tal_cual * fila.dry_matter_pct
          / (fila.tal_cual * fila.dry_matter_pct + 88.0 * (100 - fila.tal_cual))) * 10) / 10,
        fila.tal_cual, fila.dry_matter_pct;
    end if;
    if position('Uso: tope ' || fila.max_inclusion_pct::text || ' % de la MS ('
                || fila.tal_cual::text || ' % de la ración tal cual' in fila.field_verdict) = 0 then
      raise exception '0077: % no documenta en la cláusula Uso el tope convertido que guarda', fila.id;
    end if;
  end loop;

  if exists (
    select 1 from public.feed_master_items
     where id = any(lista)
       and source_url ~ '^https?://(www\.)?(feedtables\.com|feedipedia\.org|www\.fao\.org)/?$'
  ) then
    raise exception '0077: alguna fila de la tanda quedó citando una raíz';
  end if;
end $$;
