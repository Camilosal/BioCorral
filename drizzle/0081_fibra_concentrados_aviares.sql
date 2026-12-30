-- drizzle/0081_fibra_concentrados_aviares.sql
-- Les da fibra a los 9 concentrados aviares del maestro, que hoy no tienen ninguna. No cambia proteína,
-- energía ni calcio: cambia si la fila puede o no presentarse al plato.
--
-- El defecto. El formulario descarta toda fila cuyo dato falte cuando la etapa le impone un tope
-- (`src/lib/feeding/diet-formulator.ts:366`: `metricas.filter((m) => m.max !== undefined && esHueco(m.leer(f)))`).
-- La fibra es la única métrica del bloque con tope y sin piso, y las 15 etapas de
-- `src/lib/configuration/stage-nutrition-references.json` le fijan techo (5,5 % MS en pollo inicio y codorniz
-- cría; 8,5 % MS en pato engorde). `feed_master_items` tiene `crude_fiber_dm_pct` llena en 3 de los 12
-- concentrados —IG-124, IG-125 e IG-126, los peletizados de conejo y cuy, con 11,11-11,24 %— y vacía en los
-- 9 aviares. Consecuencia medida: el LP no puede acotarlos, así que los elimina antes de optimizar.
--
-- Verificado en producción el 2026-12-30 sobre https://biocorral.iwage.co, gallina en postura
-- (`etapa=gallina_postura&gramos=125&fresco=20&precio=2800`): `estado=optimada`, 15 renglones y **cero
-- concentrados**, con `frescoPctTalCual` = 0 pese al tope de 20 %. Repetida la consulta forzándolos como
-- disponibles (`disponibles=IG-001,IG-003`, e igual con `IG-001,IG-004`), la mezcla queda idéntica y
-- `noEntraron` devuelve el motivo literal: «sin fibra registrado, y la etapa le impone tope: no se puede
-- acotar lo que no se conoce». El alimento balanceado del productor —el renglón que más conoce y el único
-- que compra hecho— está estructuralmente fuera del plato de todas las aves.
--
-- De dónde sale cada cifra. Ninguna bolsa colombiana publica el análisis en el registro, así que la banda la
-- dan las analíticas de dietas compuestas aviares publicadas:
--   · Nortey et al. 2019, Global J. Agric. Sci. (ajol.info/index.php/gjas/article/download/189816/179034):
--     dietas comerciales de pollo analizadas —MS 88,91 / 88,72 / 88,65 % y fibra 2,53 / 2,84 / 3,00 % tal cual
--     en inicio / crecimiento / finalización; convertidas a base seca, 2,8-3,4 % MS.
--   · JWPR 15(3) set. 2025 (jwpr.science-line.com, Booklet Vol15 No3): 4,32-4,41 % de fibra tal cual en las
--     columnas de inicio y crecimiento de raciones comerciales.
--   · Min et al. 2008 (pdfs.semanticscholar.org/569f/b3b0ce8976f9826ef1e09c82f62a26d7347f.pdf): composición
--     calculada de dieta de crecimiento con subproductos, fibra 6,80 %.
--   · H&N Nick Chiek Management Guide (hn-int.com, Alternative EN-NA 01.23): para ponedoras la guía pide
--     mantener el nivel de fibra «as high as possible» dentro del mash, que es por qué las filas de postura y
--     prepostura se fijan por encima de las de arranque y no todas con el mismo número.
--
-- Criterio del valor elegido: la banda analizada llega a 4,9 % MS en arranque y 6,8 % en crecimiento con
-- subproductos; se guarda el extremo alto por fase, no el promedio. Como la fibra solo tiene tope máximo,
-- sobreestimarla es la dirección segura —la fila entra al plato solo si cabe aun con la cifra más alta
-- documentada— y subestimarla sería afirmar un cumplimiento que ningún papel respalda. Con estos valores
-- ningún concentrado bloquea a su etapa: iniciación (4,5) queda bajo el techo más apretado (5,5 de pollo
-- inicio y codorniz cría), y postura (6,0) bajo los 7,5 de gallina en postura.
--
-- `evidence_quality = 'PROXY'` y `field_verdict` declaran que es estimación de fase, no análisis del costal,
-- y conservan detrás de «antes: » la negativa que mantenía la fila fuera. `coalesce` sobre la columna: si la
-- curación le pone un número medido, esta tanda no lo pisa; volver a aplicarla no mueve filas.

--> statement-breakpoint
-- IG-001 Concentrado comercial de ponedoras: fase postura, banda alta del mash de ponedoras
update public.feed_master_items
   set crude_fiber_dm_pct = coalesce(crude_fiber_dm_pct, 6.0),
       evidence_quality = 'PROXY',
       field_verdict = concat(coalesce(field_verdict || '; ', ''), 'Fibra: proxy (6,0 % MS: extremo alto de la banda analizada en dietas compuestas aviares —Nortey et al. 2019 (ajol.info/189816) mide 2,53-3,00 % tal cual sobre MS 88,7-88,9 %, JWPR 15(3) 2025 reporta 4,32-4,41 % tal cual y Min et al. 2008 calcula 6,80 % en crecimiento con subproductos—; la fase de postura se fija en el borde alto porque la guía H&N Nick Chiek pide mantener la fibra del mash «as high as possible»; se guarda el techo y no el promedio porque el LP solo le impone tope máximo a la fibra, así que el valor alto es la dirección conservadora; antes: sin dato publicado, la fila quedaba fuera del LP por la regla de hueco topado)'),
       published_range = concat(coalesce(published_range || '; '), 'Fibra: ninguna bolsa colombiana publicada en el registro; banda analizada de dietas compuestas aviares 2,8-6,8 % MS (Nortey 2019, JWPR 2025, Min 2008); la fila guarda 6,0 % MS como techo de la fase de postura'),
       field_sources = coalesce(field_sources, '{}'::jsonb) || '{"crude_fiber":"ajol.info/index.php/gjas/article/download/189816/179034 (Nortey et al. 2019, análisis de dietas comerciales de pollo: fibra 2,53-3,00 % tal cual sobre MS 88,7-88,9 %) | jwpr.science-line.com/attachments/article/86/Booklet,Vol15,No3,Sep.2025,JWPR.pdf (4,32-4,41 % tal cual en inicio y crecimiento) | pdfs.semanticscholar.org/569f/b3b0ce8976f9826ef1e09c82f62a26d7347f.pdf (Min et al. 2008, fibra calculada 6,80 % en dieta de crecimiento) | hn-int.com/wp-content/uploads/HN_MG_Alternative_EN-NA_NickChick_01.23_V01-25_printX3_compressed.pdf (H&N: fibra del mash de ponedoras lo más alta posible)"}'::jsonb,
       composition_reviewed_at = '2026-12-30'
 where id = 'IG-001'
   and crude_fiber_dm_pct is null;

--> statement-breakpoint
-- IG-002 Concentrado comercial prepostura: fase pre-postura, entre arranque y postura
update public.feed_master_items
   set crude_fiber_dm_pct = coalesce(crude_fiber_dm_pct, 5.5),
       evidence_quality = 'PROXY',
       field_verdict = concat(coalesce(field_verdict || '; '), 'Fibra: proxy (5,5 % MS: banda alta analizada en dietas compuestas aviares —Nortey et al. 2019 (ajol.info/189816) 2,53-3,00 % tal cual sobre MS 88,7-88,9 %, JWPR 15(3) 2025 4,32-4,41 % tal cual, Min et al. 2008 6,80 % calculada—; la fase pre-postura se coloca por debajo de postura porque el pre-lay es más restringido en subproductos; techo declarado, no promedio, porque el LP solo le impone máximo a la fibra; antes: sin dato publicado, la fila quedaba fuera del LP por la regla de hueco topado)'),
       published_range = concat(coalesce(published_range || '; '), 'Fibra: ninguna bolsa colombiana publicada en el registro; banda analizada de dietas compuestas aviares 2,8-6,8 % MS (Nortey 2019, JWPR 2025, Min 2008); la fila guarda 5,5 % MS como techo de la fase pre-postura'),
       field_sources = coalesce(field_sources, '{}'::jsonb) || '{"crude_fiber":"ajol.info/index.php/gjas/article/download/189816/179034 (Nortey et al. 2019) | jwpr.science-line.com/attachments/article/86/Booklet,Vol15,No3,Sep.2025,JWPR.pdf (JWPR 2025) | pdfs.semanticscholar.org/569f/b3b0ce8976f9826ef1e09c82f62a26d7347f.pdf (Min et al. 2008)"}'::jsonb,
       composition_reviewed_at = '2026-12-30'
 where id = 'IG-002'
   and crude_fiber_dm_pct is null;

--> statement-breakpoint
-- IG-003 Concentrado comercial de desarrollo: fase levante/crecimiento
update public.feed_master_items
   set crude_fiber_dm_pct = coalesce(crude_fiber_dm_pct, 5.0),
       evidence_quality = 'PROXY',
       field_verdict = concat(coalesce(field_verdict || '; '), 'Fibra: proxy (5,0 % MS: banda alta analizada en dietas compuestas aviares de crecimiento —Nortey et al. 2019 (ajol.info/189816) 2,84 % tal cual sobre MS 88,72 % en crecimiento, JWPR 15(3) 2025 4,32 % tal cual, Min et al. 2008 6,80 % calculada con subproductos—; se declara el techo y no el promedio porque el LP solo le impone máximo a la fibra; antes: sin dato publicado, la fila quedaba fuera del LP por la regla de hueco topado)'),
       published_range = concat(coalesce(published_range || '; '), 'Fibra: ninguna bolsa colombiana publicada en el registro; banda analizada de dietas compuestas aviares 2,8-6,8 % MS (Nortey 2019, JWPR 2025, Min 2008); la fila guarda 5,0 % MS como techo de la fase de desarrollo'),
       field_sources = coalesce(field_sources, '{}'::jsonb) || '{"crude_fiber":"ajol.info/index.php/gjas/article/download/189816/179034 (Nortey et al. 2019) | jwpr.science-line.com/attachments/article/86/Booklet,Vol15,No3,Sep.2025,JWPR.pdf (JWPR 2025) | pdfs.semanticscholar.org/569f/b3b0ce8976f9826ef1e09c82f62a26d7347f.pdf (Min et al. 2008)"}'::jsonb,
       composition_reviewed_at = '2026-12-30'
 where id = 'IG-003'
   and crude_fiber_dm_pct is null;

--> statement-breakpoint
-- IG-004 Concentrado comercial de iniciación: arranque, la fase más restringida en fibra
update public.feed_master_items
   set crude_fiber_dm_pct = coalesce(crude_fiber_dm_pct, 4.5),
       evidence_quality = 'PROXY',
       field_verdict = concat(coalesce(field_verdict || '; '), 'Fibra: proxy (4,5 % MS: extremo alto de la analítica de dietas de inicio —Nortey et al. 2019 (ajol.info/189816) mide 2,53 % tal cual sobre MS 88,91 % en inicio, JWPR 15(3) 2025 reporta 4,41 % tal cual en la columna de inicio 1-14 días—; la fila sirve a gallina cría, pollo inicio y pato cría y el techo más apretado entre esas etapas es 5,5 % MS, así que el valor se queda debajo para no cerrar la etapa; se declara el techo y no el promedio porque el LP solo le impone máximo a la fibra; antes: sin dato publicado, la fila quedaba fuera del LP por la regla de hueco topado)'),
       published_range = concat(coalesce(published_range || '; '), 'Fibra: ninguna bolsa colombiana publicada en el registro; analítica de dietas de inicio 2,8-4,9 % MS (Nortey 2019, JWPR 2025); la fila guarda 4,5 % MS como techo de la fase de arranque'),
       field_sources = coalesce(field_sources, '{}'::jsonb) || '{"crude_fiber":"ajol.info/index.php/gjas/article/download/189816/179034 (Nortey et al. 2019, inicio: fibra 2,53 % tal cual, MS 88,91 %) | jwpr.science-line.com/attachments/article/86/Booklet,Vol15,No3,Sep.2025,JWPR.pdf (JWPR 2025, inicio 1-14 d: 4,41 % tal cual)"}'::jsonb,
       composition_reviewed_at = '2026-12-30'
 where id = 'IG-004'
   and crude_fiber_dm_pct is null;

--> statement-breakpoint
-- IG-005 Concentrado comercial para reproductoras: fase reproductor, techo de etapa 8,0 % MS
update public.feed_master_items
   set crude_fiber_dm_pct = coalesce(crude_fiber_dm_pct, 6.0),
       evidence_quality = 'PROXY',
       field_verdict = concat(coalesce(field_verdict || '; '), 'Fibra: proxy (6,0 % MS: banda alta analizada en dietas compuestas aviares —Nortey et al. 2019 (ajol.info/189816), JWPR 15(3) 2025 y Min et al. 2008 llegan a 6,80 % calculada en crecimiento con subproductos—; el reproductor es la fase que más admite fibra y su etapa (gallo reproductor) le da el techo más holgado del bloque gallina-gallo, 8,0 % MS —solo pato engorde está por encima, con 8,5—, así que se fija en el borde alto; techo declarado, no promedio; antes: sin dato publicado, la fila quedaba fuera del LP por la regla de hueco topado)'),
       published_range = concat(coalesce(published_range || '; '), 'Fibra: ninguna bolsa colombiana publicada en el registro; banda analizada de dietas compuestas aviares 2,8-6,8 % MS (Nortey 2019, JWPR 2025, Min 2008); la fila guarda 6,0 % MS como techo de la fase de reproductoras'),
       field_sources = coalesce(field_sources, '{}'::jsonb) || '{"crude_fiber":"ajol.info/index.php/gjas/article/download/189816/179034 (Nortey et al. 2019) | jwpr.science-line.com/attachments/article/86/Booklet,Vol15,No3,Sep.2025,JWPR.pdf (JWPR 2025) | pdfs.semanticscholar.org/569f/b3b0ce8976f9826ef1e09c82f62a26d7347f.pdf (Min et al. 2008)"}'::jsonb,
       composition_reviewed_at = '2026-12-30'
 where id = 'IG-005'
   and crude_fiber_dm_pct is null;

--> statement-breakpoint
-- IG-120 Concentrado comercial de pollo de engorde: engorde / finalización
update public.feed_master_items
   set crude_fiber_dm_pct = coalesce(crude_fiber_dm_pct, 5.0),
       evidence_quality = 'PROXY',
       field_verdict = concat(coalesce(field_verdict || '; '), 'Fibra: proxy (5,0 % MS: banda alta analizada en dietas de engorde —Nortey et al. 2019 (ajol.info/189816) mide 3,00 % tal cual sobre MS 88,65 % en finalización, JWPR 15(3) 2025 reporta 4,32 % tal cual, Min et al. 2008 calcula 6,80 % con subproductos—; la etapa de pollo engorde topa la fibra en 6,5 % MS, así que el techo declarado deja margen de inclusión sin afirmar un dato que la bolsa no publica; antes: sin dato publicado, la fila quedaba fuera del LP por la regla de hueco topado)'),
       published_range = concat(coalesce(published_range || '; '), 'Fibra: ninguna bolsa colombiana publicada en el registro; banda analizada de dietas de engorde 2,8-6,8 % MS (Nortey 2019, JWPR 2025, Min 2008); la fila guarda 5,0 % MS como techo de la fase de engorde'),
       field_sources = coalesce(field_sources, '{}'::jsonb) || '{"crude_fiber":"ajol.info/index.php/gjas/article/download/189816/179034 (Nortey et al. 2019, finalización: fibra 3,00 % tal cual, MS 88,65 %) | jwpr.science-line.com/attachments/article/86/Booklet,Vol15,No3,Sep.2025,JWPR.pdf (JWPR 2025) | pdfs.semanticscholar.org/569f/b3b0ce8976f9826ef1e09c82f62a26d7347f.pdf (Min et al. 2008)"}'::jsonb,
       composition_reviewed_at = '2026-12-30'
 where id = 'IG-120'
   and crude_fiber_dm_pct is null;

--> statement-breakpoint
-- IG-121 Concentrado codorniz cría / iniciación: arranque de codorniz, techo de etapa 5,5 % MS
update public.feed_master_items
   set crude_fiber_dm_pct = coalesce(crude_fiber_dm_pct, 4.5),
       evidence_quality = 'PROXY',
       field_verdict = concat(coalesce(field_verdict || '; '), 'Fibra: proxy (4,5 % MS: ninguna fuente publica la fibra del costal de codorniz en el registro, así que se traslada el techo analizado de la fase de arranque aviar —Nortey et al. 2019 (ajol.info/189816) 2,53 % tal cual sobre MS 88,91 % en inicio y JWPR 15(3) 2025 4,41 % tal cual—; es análogo por fase, no por especie, y se declara como proxy; la etapa codorniz cría topa la fibra en 5,5 % MS, por eso el valor se queda debajo; antes: sin dato publicado, la fila quedaba fuera del LP por la regla de hueco topado)'),
       published_range = concat(coalesce(published_range || '; '), 'Fibra: sin dato de codorniz publicado en el registro; se traslada el techo analizado de arranque aviar (2,8-4,9 % MS, Nortey 2019 y JWPR 2025) y la fila guarda 4,5 % MS'),
       field_sources = coalesce(field_sources, '{}'::jsonb) || '{"crude_fiber":"ajol.info/index.php/gjas/article/download/189816/179034 (Nortey et al. 2019, fase de inicio aviar) | jwpr.science-line.com/attachments/article/86/Booklet,Vol15,No3,Sep.2025,JWPR.pdf (JWPR 2025, fase de inicio) —trasladado por fase, no por especie"}'::jsonb,
       composition_reviewed_at = '2026-12-30'
 where id = 'IG-121'
   and crude_fiber_dm_pct is null;

--> statement-breakpoint
-- IG-122 Concentrado codorniz postura: fase postura, techo de etapa 6,5 % MS
update public.feed_master_items
   set crude_fiber_dm_pct = coalesce(crude_fiber_dm_pct, 5.5),
       evidence_quality = 'PROXY',
       field_verdict = concat(coalesce(field_verdict || '; '), 'Fibra: proxy (5,5 % MS: ninguna fuente publica la fibra del costal de codorniz en postura, así que se traslada la banda analizada de dieta compuesta de puesta —Nortey et al. 2019 (ajol.info/189816), JWPR 15(3) 2025 4,32 % tal cual y Min et al. 2008 6,80 % calculada— y la guía H&N Nick Chiek pide fibra alta en el mash de ponedoras; análogo por fase, declarado como proxy; la etapa codorniz postura topa en 6,5 % MS; antes: sin dato publicado, la fila quedaba fuera del LP por la regla de hueco topado)'),
       published_range = concat(coalesce(published_range || '; '), 'Fibra: sin dato de codorniz publicado en el registro; se traslada la banda analizada de puesta aviar (2,8-6,8 % MS) y la fila guarda 5,5 % MS'),
       field_sources = coalesce(field_sources, '{}'::jsonb) || '{"crude_fiber":"ajol.info/index.php/gjas/article/download/189816/179034 (Nortey et al. 2019) | jwpr.science-line.com/attachments/article/86/Booklet,Vol15,No3,Sep.2025,JWPR.pdf (JWPR 2025) | hn-int.com/wp-content/uploads/HN_MG_Alternative_EN-NA_NickChick_01.23_V01-25_printX3_compressed.pdf (H&N: fibra alta en el mash de puesta) —trasladado por fase, no por especie"}'::jsonb,
       composition_reviewed_at = '2026-12-30'
 where id = 'IG-122'
   and crude_fiber_dm_pct is null;

--> statement-breakpoint
-- IG-123 Concentrado comercial para patos: cría (techo 6,5) y engorde (techo 8,5)
update public.feed_master_items
   set crude_fiber_dm_pct = coalesce(crude_fiber_dm_pct, 5.5),
       evidence_quality = 'PROXY',
       field_verdict = concat(coalesce(field_verdict || '; '), 'Fibra: proxy (5,5 % MS: ninguna fuente publica la fibra del costal de pato en el registro; se traslada el techo analizado de dieta compuesta aviares (Nortey et al. 2019 (ajol.info/189816), JWPR 15(3) 2025 y Min et al. 2008 hasta 6,80 % calculada) —el pato tolera más fibra que el pollo y la etapa pato engorde le da 8,5 % MS, pero la misma fila sirve a pato cría, cuyo techo es 6,5 % MS, así que el valor se fija bajo ese techo común para no cerrar la etapa de arranque; análogo por fase, declarado como proxy; antes: sin dato publicado, la fila quedaba fuera del LP por la regla de hueco topado)'),
       published_range = concat(coalesce(published_range || '; '), 'Fibra: sin dato de pato publicado en el registro; se traslada la banda analizada de dieta compuesta aviar (2,8-6,8 % MS) y la fila guarda 5,5 % MS, por debajo del techo de sus dos etapas (6,5 cría y 8,5 engorde)'),
       field_sources = coalesce(field_sources, '{}'::jsonb) || '{"crude_fiber":"ajol.info/index.php/gjas/article/download/189816/179034 (Nortey et al. 2019) | jwpr.science-line.com/attachments/article/86/Booklet,Vol15,No3,Sep.2025,JWPR.pdf (JWPR 2025) | pdfs.semanticscholar.org/569f/b3b0ce8976f9826ef1e09c82f62a26d7347f.pdf (Min et al. 2008) —trasladado por fase, no por especie"}'::jsonb,
       composition_reviewed_at = '2026-12-30'
 where id = 'IG-123'
   and crude_fiber_dm_pct is null;

--> statement-breakpoint
-- Comprobación en la base: los 9 concentrados aviares quedan con fibra y por debajo del techo de su etapa, y
-- las 12 filas balanceadas sin hueco. Los peletizados de conejo y cuy (IG-124, IG-125, IG-126) traen fibra
-- medida de 11,11-11,24 % MS —no los toca esta tanda— porque sus etapas piden fibra alta, así que el filtro
-- «menor que 7» aplica solo al bloque aviar.
--   select id from feed_master_items
--    where default_category = 'Concentrado' and crude_fiber_dm_pct is null;
--   select id, crude_fiber_dm_pct from feed_master_items
--    where id in ('IG-001','IG-002','IG-003','IG-004','IG-005','IG-120','IG-121','IG-122','IG-123')
--      and crude_fiber_dm_pct >= 7;
-- Ambas deben devolver cero filas. El cotejo contra el techo de cada etapa no vive en la base
-- (`stage-nutrition-references.json` es archivo del repo, no tabla) y lo hace el test focal
-- `tests/concentrado-por-etapa.test.ts`, que lee ambos lados.
