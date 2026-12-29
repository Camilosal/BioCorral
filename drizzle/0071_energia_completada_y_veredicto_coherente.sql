-- drizzle/0071_energia_completada_y_veredicto_coherente.sql
-- Cierra los seis huecos que `drizzle/0068` dejó declarados y deja el veredicto de energía diciendo lo mismo
-- que la columna: una sola fuente para el número.
--
-- MEDIDO el 29-dic-2026 en las tres instancias, idénticas entre sí (`el_gallinero`, `el_gallinero_test` y la CI):
-- 126 filas en el maestro, 74 con `energy_kcal_kg_dm`, y 21 de esas 74 con una cláusula `EM: no_generalizable (…)`
-- en `field_verdict`. Ese es el defecto que el productor ve: el formulador usa el número de la columna —no lee
-- `field_verdict` en ningún punto del resolutor (cero apariciones de `fieldVerdict` en `diet-calculator.ts`,
-- `diet-formulator.ts`, `public-ration.ts` y `rango-publicado.ts`)— y la ficha, en cuanto la fila no tiene ninguna
-- celda vacía, pinta el texto que desautoriza ese mismo número. Dieciséis de las veintiuna filas pasan el gate de
-- completitud del LP, así que la contradicción no es cosmética: la ración se arma con energía que la pantalla
-- declara no generalizable.
--
-- PARTE 1 — los seis huecos. `drizzle/0068` rehusó llenarlos porque ninguna de las seis fichas de Feedipedia
-- publica sección de aves (verificado el 29-dic: cero coincidencias de poultry/broiler/cockerel/chicken en las
-- seis páginas). Lo que sí publican es la ecuación aviar con la que el propio 0068 ancló IG-083 e IG-100
-- — Wiseman 1987: ME = 3951 + 54,4·EE − 88,7·fibra − 40,8·cenizas — y los tres insumos de esa ecuación están en
-- la misma tabla de composición que ya sostiene la grasa y la fibra guardadas en la fila. Se verificó celda por
-- celda contra la página descargada, y las cenizas —que el maestro no tiene como columna— se copian de ahí y
-- quedan escritas dentro de la cláusula, que es lo que permite recalcular el número años después:
--
-- | fila  | grasa % MS | fibra % MS | cenizas % MS | ME kcal/kg MS | energía bruta publicada |
-- |-------|-----------|-----------|--------------|---------------|--------------------------|
-- | IG-070 ramio            | 3,8 (n=7) | 24,9 (n=7) | 16,8 (n=7) | 1 263,65 | 17,2 MJ/kg MS; ME rumiantes 6,4 |
-- | IG-072 espinaca de agua | 2,9 (n=2) | 14,2 (n=3) | 18,3 (n=4) | 2 102,58 | 16,4 MJ/kg MS |
-- | IG-073 hojas de remolacha | 4,5 (n=2) | 12,3 (n=3) | 22,4 (n=3) | 2 190,87 | 15,6 MJ/kg MS |
-- | IG-074 hojas de zanahoria | 2,3 (n=1) | 16,7 (n=1) | 17,4 (n=2) | 1 884,91 | 16,1 MJ/kg MS; ME rumiantes 10,2 |
-- | IG-082 pulpa de ahuyama | 2,6 (n=1) | 13,2 (n=1) | 7,9 (n=1)  | 2 599,28 | 17,8 MJ/kg MS; DE cerdo 12,4 / ME rumiantes 13,6 |
-- | IG-101 mango maduro     | 2,4 (n=5) |  6,9 (n=6) |  3,3 (n=5)  | 3 334,89 | 17,8 MJ/kg MS; DE cerdo 14,1 |
--
-- La dirección cuadra con lo publicado en las cuatro fichas que dan referencia de otra especie: la estimación de
-- ave queda por debajo (el ave digiere peor la fibra y las hojas son exactamente eso), así que el número no está
-- inflado. Donde la ficha no publica más que energía bruta —IG-072 e IG-073— no se afirma la corroboración, solo
-- se escribe la ecuación y sus insumos.
--
-- Los seis valores son recalculados desde las celdas de esta fila, no copiados de un artículo. Importa: la
-- Tabla 5 de Getahun et al. 2026 reporta mango 2,58 Mcal/kg y el propio 0068 dejó escrito que al rehacer la
-- ecuación con sus propios insumos salen 2 746,8 kcal/kg — otra fila, otras cifras de entrada. Aquí los insumos
-- son los del maestro y por eso el resultado es 3 334,89.
--
-- PARTE 2 — las 21 filas que guardan un número y lo niegan. En las veintiuna el número tiene su cláusula en
-- `published_range` y su documento en `field_sources->>'energy'`; lo que no tiene es el veredicto actualizado,
-- porque `drizzle/0064` a `drizzle/0068` escribieron columna, rango y cita y nunca tocaron `field_verdict`
-- (medido: `grep -l field_verdict drizzle/*.sql` solo devuelve 0060, 0061 y 0069). Las veintiuna son
-- transferencias: otro estado del mismo material (harina o cormo seco aplicado a la fila fresca), otra variedad
-- (remolacha forrajera sobre remolacha de mesa) o un valor salido de ecuación y marcado con asterisco por la
-- fuente. Eso es exactamente lo que la convención de la casa llama `proxy` (`feed-master-curation-batches.ts`:
-- «el número no viene de un ensayo aviar de esta forma»), y ninguna de las veintiuna viola el ruling A-9: las dos
-- que citan energía de cerdo (IG-049, IG-050) guardan la cifra de la ecuación de Carpenter y Clegg aplicada en
-- aves, y el DE de cerdo queda solo como referencia en el rango, como ya estaba.
--
-- No se borra nada. Las cláusulas se reescriben con `replace` sobre el prefijo `EM: no_generalizable (`, de modo
-- que el motivo original —la frase larga que explica de dónde viene cada cifra— queda intacta al final de la
-- cláusula nueva. Las tres filas cuya cláusula no traía motivo (IG-009, IG-087, IG-095) reciben el suyo escrito
-- acá, tomado de su propio `published_range`. El número citado en la cláusula se genera desde la columna con
-- `to_char`, no a mano: no puede despegarse de lo guardado.
--
-- `evidence_quality` pasa a `PROXY` en las filas que se ofrecen como alimento (`row_role = 'alimento'`), que es
-- la convención declarada de la tanda y ya la cumplen 15 de las 16 filas con cláusula proxy. Las dos de
-- `row_role = 'condicion'` (IG-059 follaje de yuca fresco sin tratar, IG-087 tomate bloqueado por estado sanitario) conservan su
-- marcador: «RESTRICCION» dice más que «PROXY» en una fila que no es un ingrediente. Las otras columnas de esas
-- filas no se tocan; `evidence_quality` es texto libre sin rama de código que lo consuma (solo se pinta en
-- `MaestroAlimentosTable` y viaja en la ficha).
--
-- Lo que NO hace este archivo:
-- · No llena calcio, materia seca ni proteína de las filas que siguen huecas (IG-014, IG-027, IG-030-IG-034,
--   IG-041/042, IG-048, IG-071, IG-075-IG-097, IG-103-IG-113, IG-118). No es un problema de energía.
-- · No escribe `max_inclusion_pct`, que sigue ausente en casi todo el catálogo.
-- · No toca ninguna fila cuya cláusula `EM: no_generalizable` siga siendo cierta porque la columna está vacía.
--> statement-breakpoint
-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════
-- PARTE 1 · los seis huecos de drizzle/0068, estimados con la ecuación aviar de Wiseman 1987
-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════
--> statement-breakpoint
-- IG-070 Ramio hojas frescas: 3951 + 54,4·3,8 − 88,7·24,9 − 40,8·16,8 = 1 263,65 kcal/kg MS (5,29 MJ/kg MS).
UPDATE public.feed_master_items SET
  energy_kcal_kg_dm = coalesce(energy_kcal_kg_dm, 1263.65),
  evidence_quality = 'PROXY',
  published_range = concat(coalesce(published_range || '; ', ''), 'ME 1 263,65 kcal/kg MS (5,29 MJ/kg MS) estimada con la ecuación aviar de Wiseman 1987 — ME = 3951 + 54,4·grasa − 88,7·fibra − 40,8·cenizas — sobre grasa 3,8 %, fibra 24,9 % y cenizas 16,8 % MS de la propia tabla de la ficha (n=7); es estimación, no ensayo aviar. La ficha publica energía bruta 17,2 MJ/kg MS y ME de rumiantes 6,4 MJ/kg DM (n=2), por encima de la cifra de ave, que es la dirección esperable'),
  field_verdict = replace(field_verdict, 'EM: no_generalizable (', 'EM: proxy (1 263,65 kcal/kg MS; estimada con la ecuación aviar de Wiseman 1987 sobre grasa 3,8 %, fibra 24,9 % y cenizas 16,8 % MS de la misma tabla; no hay ensayo aviar de la hoja fresca; '),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"energy": "feedipedia.org/node/179 (Boehmeria nivea, aerial part, fresh) — grasa 3,8 %, fibra 24,9 % y cenizas 16,8 % MS verificados celda por celda en su tabla de composición (n=7); energía estimada con la ecuación aviar de Wiseman 1987 (3951 + 54,4·EE − 88,7·fibra − 40,8·cenizas), la que transcribe drizzle/0068 de Getahun et al. 2026; la ficha no publica sección de aves"}'::jsonb,
  composition_reviewed_at = '2026-12-29'
WHERE id = 'IG-070' AND energy_kcal_kg_dm IS NULL;
--> statement-breakpoint
-- IG-072 Espinaca de agua hojas frescas: 3951 + 54,4·2,9 − 88,7·14,2 − 40,8·18,3 = 2 102,58 kcal/kg MS (8,80 MJ).
UPDATE public.feed_master_items SET
  energy_kcal_kg_dm = coalesce(energy_kcal_kg_dm, 2102.58),
  evidence_quality = 'PROXY',
  published_range = concat(coalesce(published_range || '; ', ''), 'ME 2 102,58 kcal/kg MS (8,80 MJ/kg MS) estimada con la ecuación aviar de Wiseman 1987 — ME = 3951 + 54,4·grasa − 88,7·fibra − 40,8·cenizas — sobre grasa 2,9 % (n=2), fibra 14,2 % (n=3) y cenizas 18,3 % MS (n=4, rango 13,3-28,7) de la propia tabla de la ficha; es estimación, no ensayo aviar'),
  field_verdict = replace(field_verdict, 'EM: no_generalizable (', 'EM: proxy (2 102,58 kcal/kg MS; estimada con la ecuación aviar de Wiseman 1987 sobre grasa 2,9 %, fibra 14,2 % y cenizas 18,3 % MS de la misma tabla; no hay ensayo aviar de la hoja fresca; '),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"energy": "feedipedia.org/node/12738 (Ipomoea aquatica, leaves, fresh) — grasa 2,9 %, fibra 14,2 % y cenizas 18,3 % MS verificados celda por celda en su tabla de composición; energía estimada con la ecuación aviar de Wiseman 1987 (3951 + 54,4·EE − 88,7·fibra − 40,8·cenizas), la que transcribe drizzle/0068; la ficha no publica sección de aves"}'::jsonb,
  composition_reviewed_at = '2026-12-29'
WHERE id = 'IG-072' AND energy_kcal_kg_dm IS NULL;
--> statement-breakpoint
-- IG-073 Hojas de remolacha: 3951 + 54,4·4,5 − 88,7·12,3 − 40,8·22,4 = 2 190,87 kcal/kg MS (9,17 MJ).
UPDATE public.feed_master_items SET
  energy_kcal_kg_dm = coalesce(energy_kcal_kg_dm, 2190.87),
  evidence_quality = 'PROXY',
  published_range = concat(coalesce(published_range || '; ', ''), 'ME 2 190,87 kcal/kg MS (9,17 MJ/kg MS) estimada con la ecuación aviar de Wiseman 1987 — ME = 3951 + 54,4·grasa − 88,7·fibra − 40,8·cenizas — sobre grasa 4,5 % (n=2), fibra 12,3 % (n=3) y cenizas 22,4 % MS (n=3, rango 17,9-29,2) de la propia tabla de la ficha; es estimación, no ensayo aviar'),
  field_verdict = replace(field_verdict, 'EM: no_generalizable (', 'EM: proxy (2 190,87 kcal/kg MS; estimada con la ecuación aviar de Wiseman 1987 sobre grasa 4,5 %, fibra 12,3 % y cenizas 22,4 % MS de la misma tabla; no hay ensayo aviar de la hoja fresca; '),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"energy": "feedipedia.org/node/11836 (Beet leaves, fresh) — grasa 4,5 %, fibra 12,3 % y cenizas 22,4 % MS verificados celda por celda en su tabla de composición; energía estimada con la ecuación aviar de Wiseman 1987 (3951 + 54,4·EE − 88,7·fibra − 40,8·cenizas), la que transcribe drizzle/0068; la ficha no publica sección de aves"}'::jsonb,
  composition_reviewed_at = '2026-12-29'
WHERE id = 'IG-073' AND energy_kcal_kg_dm IS NULL;
--> statement-breakpoint
-- IG-074 Hojas de zanahoria: 3951 + 54,4·2,3 − 88,7·16,7 − 40,8·17,4 = 1 884,91 kcal/kg MS (7,89 MJ).
UPDATE public.feed_master_items SET
  energy_kcal_kg_dm = coalesce(energy_kcal_kg_dm, 1884.91),
  evidence_quality = 'PROXY',
  published_range = concat(coalesce(published_range || '; ', ''), 'ME 1 884,91 kcal/kg MS (7,89 MJ/kg MS) estimada con la ecuación aviar de Wiseman 1987 — ME = 3951 + 54,4·grasa − 88,7·fibra − 40,8·cenizas — sobre grasa 2,3 % (n=1), fibra 16,7 % (n=1) y cenizas 17,4 % MS (n=2, rango 16,6-18,2) de la propia tabla de la ficha; es estimación, no ensayo aviar. La ficha publica energía bruta 16,1 MJ/kg MS y ME de rumiantes 10,2 MJ/kg DM (n=1), por encima de la cifra de ave'),
  field_verdict = replace(field_verdict, 'EM: no_generalizable (', 'EM: proxy (1 884,91 kcal/kg MS; estimada con la ecuación aviar de Wiseman 1987 sobre grasa 2,3 %, fibra 16,7 % y cenizas 17,4 % MS de la misma tabla; no hay ensayo aviar de la hoja fresca; '),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"energy": "feedipedia.org/node/11939 (Carrot tops, fresh) — grasa 2,3 %, fibra 16,7 % y cenizas 17,4 % MS verificados celda por celda en su tabla de composición (la ficha declara un solo análisis para MS, fibra y grasa); energía estimada con la ecuación aviar de Wiseman 1987 (3951 + 54,4·EE − 88,7·fibra − 40,8·cenizas), la que transcribe drizzle/0068; la ficha no publica sección de aves"}'::jsonb,
  composition_reviewed_at = '2026-12-29'
WHERE id = 'IG-074' AND energy_kcal_kg_dm IS NULL;
--> statement-breakpoint
-- IG-082 Ahuyama / calabaza pulpa fresca: 3951 + 54,4·2,6 − 88,7·13,2 − 40,8·7,9 = 2 599,28 kcal/kg MS (10,88 MJ).
UPDATE public.feed_master_items SET
  energy_kcal_kg_dm = coalesce(energy_kcal_kg_dm, 2599.28),
  evidence_quality = 'PROXY',
  published_range = concat(coalesce(published_range || '; ', ''), 'ME 2 599,28 kcal/kg MS (10,88 MJ/kg MS) estimada con la ecuación aviar de Wiseman 1987 — ME = 3951 + 54,4·grasa − 88,7·fibra − 40,8·cenizas — sobre grasa 2,6 %, fibra 13,2 % y cenizas 7,9 % MS de la propia tabla de la ficha (cada celda es el promedio de una determinación, Nb 1); es estimación, no ensayo aviar. La ficha publica energía bruta 17,8 MJ/kg MS, ME de rumiantes 13,6 MJ/kg DM y DE de cerdo 12,4 MJ/kg DM, todos por encima de la cifra de ave'),
  field_verdict = replace(field_verdict, 'EM: no_generalizable (', 'EM: proxy (2 599,28 kcal/kg MS; estimada con la ecuación aviar de Wiseman 1987 sobre grasa 2,6 %, fibra 13,2 % y cenizas 7,9 % MS de la misma tabla, un solo análisis; no hay ensayo aviar de la pulpa fresca; '),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"energy": "feedipedia.org/node/12480 (Pumpkin (Cucurbita sp.), fruits, fresh) — grasa 2,6 %, fibra 13,2 % y cenizas 7,9 % MS verificados celda por celda en su tabla de composición; energía estimada con la ecuación aviar de Wiseman 1987 (3951 + 54,4·EE − 88,7·fibra − 40,8·cenizas), la que transcribe drizzle/0068; la ficha no publica sección de aves, y la de Getahun et al. 2026 mide cáscara, no pulpa"}'::jsonb,
  composition_reviewed_at = '2026-12-29'
WHERE id = 'IG-082' AND energy_kcal_kg_dm IS NULL;
--> statement-breakpoint
-- IG-101 Mango maduro: 3951 + 54,4·2,4 − 88,7·6,9 − 40,8·3,3 = 3 334,89 kcal/kg MS (13,96 MJ).
UPDATE public.feed_master_items SET
  energy_kcal_kg_dm = coalesce(energy_kcal_kg_dm, 3334.89),
  evidence_quality = 'PROXY',
  published_range = concat(coalesce(published_range || '; ', ''), 'ME 3 334,89 kcal/kg MS (13,96 MJ/kg MS) estimada con la ecuación aviar de Wiseman 1987 — ME = 3951 + 54,4·grasa − 88,7·fibra − 40,8·cenizas — sobre grasa 2,4 % MS (n=5), fibra 6,9 % MS (n=6) y cenizas 3,3 % MS (n=5, rango 1,8-4,8) de la propia tabla de la ficha; es estimación, no ensayo aviar. La ficha publica energía bruta 17,8 MJ/kg MS y DE de cerdo 14,1 MJ/kg DM, por encima de la cifra de ave'),
  field_verdict = replace(field_verdict, 'EM: no_generalizable (', 'EM: proxy (3 334,89 kcal/kg MS; estimada con la ecuación aviar de Wiseman 1987 sobre grasa 2,4 %, fibra 6,9 % y cenizas 3,3 % MS de la misma tabla; no hay ensayo aviar del fruto maduro; '),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"energy": "feedipedia.org/node/12308 (Mango (Mangifera indica), pulp, fresh) — grasa 2,4 %, fibra 6,9 % y cenizas 3,3 % MS verificados celda por celda en su tabla de composición; energía estimada con la ecuación aviar de Wiseman 1987 (3951 + 54,4·EE − 88,7·fibra − 40,8·cenizas), la que transcribe drizzle/0068; la ficha no publica sección de aves, y Getahun et al. 2026 mide cáscara, no pulpa"}'::jsonb,
  composition_reviewed_at = '2026-12-29'
WHERE id = 'IG-101' AND energy_kcal_kg_dm IS NULL;
--> statement-breakpoint
-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════
-- PARTE 2 · el veredicto de las filas que ya guardan el número deja de contradecirlo
-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════
--> statement-breakpoint
-- Dieciocho filas con motivo declarado: se cambia el prefijo y el motivo queda intacto al final de la cláusula.
UPDATE public.feed_master_items SET
  field_verdict = replace(
    field_verdict,
    'EM: no_generalizable (',
    'EM: proxy (' || replace(to_char(round(energy_kcal_kg_dm, 2), 'FM9999999990.00'), '.', ',') || ' kcal/kg MS; '
  ),
  evidence_quality = CASE WHEN row_role = 'alimento' THEN 'PROXY' ELSE evidence_quality END
WHERE energy_kcal_kg_dm IS NOT NULL
  AND field_verdict ~ 'EM: *no_generalizable \(';
--> statement-breakpoint
-- IG-009 Prepupas BSF secas: la cláusula no traía motivo. Su rango dice «AMEn broiler 20,1 MJ/kg MS (ficha BSF
-- larvae, fat > 20 %, dehydrated)», o sea tabla de larva deshidratada aplicada a prepupa seca de la propia fila.
UPDATE public.feed_master_items SET
  field_verdict = replace(
    field_verdict,
    'EM: no_generalizable',
    'EM: proxy (' || replace(to_char(round(energy_kcal_kg_dm, 2), 'FM9999999990.00'), '.', ',')
      || ' kcal/kg MS; AMEn de la tabla de larvas BSF (fat > 20 %, dehydrated) aplicado a esta fila de prepupa seca; no hay ensayo de prepupa)'
  ),
  evidence_quality = 'PROXY'
WHERE id = 'IG-009' AND energy_kcal_kg_dm IS NOT NULL AND field_verdict ~ 'EM: *no_generalizable(;|$)';
--> statement-breakpoint
-- IG-087 Tomate verde / tallos y hojas: fila de condición bloqueada por estado sanitario; la cifra viene de la
-- tabla «Tomato leaves and crop residues» (AMEn broiler 5,4 MJ/kg MS). Conserva su marcador RESTRICCION.
UPDATE public.feed_master_items SET
  field_verdict = replace(
    field_verdict,
    'EM: no_generalizable',
    'EM: proxy (' || replace(to_char(round(energy_kcal_kg_dm, 2), 'FM9999999990.00'), '.', ',')
      || ' kcal/kg MS; AMEn broiler 5,4 MJ/kg MS de la tabla Tomato leaves and crop residues; la fila está bloqueada por estado sanitario NO USAR)'
  )
WHERE id = 'IG-087' AND energy_kcal_kg_dm IS NOT NULL AND field_verdict ~ 'EM: *no_generalizable(;|$)';
--> statement-breakpoint
-- IG-095 Remolacha de mesa raíz fresca: la tabla enlazada es de remolacha FORRAJERA, variedad distinta.
UPDATE public.feed_master_items SET
  field_verdict = replace(
    field_verdict,
    'EM: no_generalizable',
    'EM: proxy (' || replace(to_char(round(energy_kcal_kg_dm, 2), 'FM9999999990.00'), '.', ',')
      || ' kcal/kg MS; AMEn broiler 10,1 MJ/kg MS de la tabla Beet root, fodder type — variedad forrajera, no la de mesa de esta fila)'
  ),
  evidence_quality = 'PROXY'
WHERE id = 'IG-095' AND energy_kcal_kg_dm IS NOT NULL AND field_verdict ~ 'EM: *no_generalizable(;|$)';
--> statement-breakpoint
-- Red de seguridad para instancias cuyo texto diverja (medido: las tres instancias tienen las mismas 21 filas,
-- así que esta sentencia no debería tocar nada). Solo reescribe las cláusulas SIN paréntesis —las con motivo ya
-- las cubrió la sentencia genérica— y cierra el suyo, porque un paréntesis desbalanceado rompe `dividirClausulas`
-- y el veredicto entero se leería como una sola cláusula.
UPDATE public.feed_master_items SET
  field_verdict = regexp_replace(
    field_verdict,
    'EM: *no_generalizable(?!\s*\()',
    'EM: proxy (' || replace(to_char(round(energy_kcal_kg_dm, 2), 'FM9999999990.00'), '.', ',')
      || ' kcal/kg MS; número transferido de otra forma, otro estado o variedad distinta, ver published_range)'
  ),
  evidence_quality = CASE WHEN row_role = 'alimento' THEN 'PROXY' ELSE evidence_quality END
WHERE energy_kcal_kg_dm IS NOT NULL
  AND field_verdict ~ 'EM: *no_generalizable'
  AND field_verdict !~ 'EM: *no_generalizable *\(';
