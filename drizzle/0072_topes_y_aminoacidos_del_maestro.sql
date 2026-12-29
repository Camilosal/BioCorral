-- drizzle/0072_topes_y_aminoacidos_del_maestro.sql
-- Cierra las dos columnas que el maestro venía dejando a medias: el tope de uso de cada fila
-- alimento y los dos aminoácidos digestibles de las filas con tabla publicada citable.
--
-- Lo que estaba medido antes de esta tanda: 5 de 126 filas traían `max_inclusion_pct` (las cinco
-- minerales IG-114/115/116/117/119, curadas en la tanda previa) y las otras 121 estaban en null,
-- que el formulador lee como "hasta el 100 %". En aminoácidos, 30 filas traían lisina y 29
-- Met+Cys, con seis balanceados y varios insectos en no_generalizable por falta de tabla propia.
--
-- MÉTODO DE CURADURÍA (idéntico al de las cinco minerales, declarado aquí porque rige 121 filas).
--
-- Regla A — jerarquía de la fuente del techo. Se prefiere el techo publicado para PONEDORAS o ave
--   adulta; si no existe, el de otra especie aviar; si tampoco, el piso de la banda FAO de
--   residuos y forrajes, y entonces la cláusula lo dice con la palabra "prudencial". Ningún techo
--   de rumiantes o de cerda llega a una fila del maestro.
-- Regla B — se descartan los límites estéticos o de logística (color de yema, durabilidad del
--   pellet, camado de la cama) cuando la misma fuente da también un límite zootécnico.
-- Regla C — dentro de una fuente con etapas se guarda la columna de ponedoras y la cláusula nombra
--   las cifras mayores descartadas con su etapa, para que la revisión no tenga que volver a la
--   página.
-- Regla D — el valor guardado es % de la MS, no % tal cual. La conversión es la de la casa:
--
--     a = p · d / 100          ;   m = 100 · a / (a + 0,88 · (100 − p))
--     guardado = piso₁( mínimo(p, m) )        con d = MS de la fila y 88 % = MS de la ración
--
--   El convertido solo recorta cuando d < 88 (m < p); con d > 88 el ingrediente seco entra a la MS
--   de la ración en proporción mayor que a la ración húmeda, m > p y manda el tal cual. Las filas
--   sin MS curada no son convertibles: guardan p como referencia documental y la cláusula lo dice.
--   Nota de integridad: la variante que estaba en los comentarios de la tanda anterior,
--   ROUND(LEAST(p, 100·p·d / (p·d + 0,88·(100−p))), 2), no es esta fórmula y devuelve valores
--   sistemáticamente más bajos (para maíz 60 % tal cual daría 9,46 en vez de 59,5); no se usó.
-- Regla AA — para lisina y Met+Cys se guarda el mínimo de las tablas citables del producto exacto
--   (subdeclarar es conservador en un límite máximo) y el valor es el DIGESTIBLE: % de dieta tal
--   cual ÷ fracción de MS de la fila con piso₂, o g/kg MS ÷ 10 cuando la fuente ya publica en base
--   MS. Se anotan los niveles mayores ensayados y por qué no mandan.
--
-- PARTE 1 — 121 sentencias de tope. 112 filas alimento reciben un número, 9 filas que no son
-- ingrediente (condicion/referencia) reciben NULL con la cláusula que explica por qué no se
-- dosifican, y las 12 balanceadas guardan 100 explícito para distinguir "curado en 100" de
-- "nunca mirado". La cláusula se inserta antes de `Lis:` con regexp_replace, no se reescribe el
-- veredicto: el resto del texto de cada fila queda byte a byte como estaba.
--
-- PARTE 2 — 19 sentencias de aminoácidos: 10 valores nuevos (IG-006 lis y Met+Cys, IG-010 lis y
-- Met+Cys, IG-011 Met+Cys, IG-121/122/123/124 según la tabla que ampara) y 9 reescrituras de
-- cláusula no_generalizable que nombran la prueba que falta (la fuente de pato y de conejo publica
-- metionina sola, la de grillo es un objetivo de dieta y no un perfil, la de prepupa está tras un
-- 403). Cada valor nuevo entra también en `field_sources` con las claves cerradas `lysine` y
-- `met_cys`.
--
-- Asimetría conocida y NO corregida en esta tanda: IG-007 e IG-008 guardan 2,05 y 2,69 que son el
-- aminoácido TOTAL de la ficha de Feedtables mal etiquetado como digestible en la cláusula. Las
-- filas nuevas de insecto sí guardan digestible estricto, así que la columna no es homogénea en su
-- lectura: la cláusula de cada fila dice qué está guardando. Remover ese 0,84 de diferencia en
-- IG-007 tocaría una fila curada por otra tanda y su propia prueba de procedencia; queda como
-- trabajo declarado.
--
-- Verificación al cierre (bloque DO): las 126 filas tienen cláusula `Uso:`, 117 filas alimento
-- tienen tope no nulo, las 9 no-alimento tienen null, ningún tope sale de (0, 100], y lisina sube
-- de 30 a 36 filas y Met+Cys de 29 a 33.

-- IG-001 Concentrado comercial de ponedoras: tope 100 % tal cual -> 100 % guardado [definicional]
--   Uso: sin tope funcional — la fila ES el alimento completo de su propia etiqueta, el límite lo ponen la
--   especie y la etapa y no el ingrediente, se guarda 100 % explícito para no confundir curado con sin
--   curar (null)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 100,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: sin tope funcional — la fila ES el alimento completo de su propia etiqueta, el límite lo ponen la especie y la etapa y no el ingrediente, se guarda 100 % explícito para no confundir curado con sin curar (null); \2')
WHERE id = 'IG-001'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-002 Concentrado comercial prepostura: tope 100 % tal cual -> 100 % guardado [definicional]
--   Uso: sin tope funcional — la fila ES el alimento completo de su propia etiqueta, el límite lo ponen la
--   especie y la etapa y no el ingrediente, se guarda 100 % explícito para no confundir curado con sin
--   curar (null)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 100,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: sin tope funcional — la fila ES el alimento completo de su propia etiqueta, el límite lo ponen la especie y la etapa y no el ingrediente, se guarda 100 % explícito para no confundir curado con sin curar (null); \2')
WHERE id = 'IG-002'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-003 Concentrado comercial de desarrollo: tope 100 % tal cual -> 100 % guardado [definicional]
--   Uso: sin tope funcional — la fila ES el alimento completo de su propia etiqueta, el límite lo ponen la
--   especie y la etapa y no el ingrediente, se guarda 100 % explícito para no confundir curado con sin
--   curar (null)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 100,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: sin tope funcional — la fila ES el alimento completo de su propia etiqueta, el límite lo ponen la especie y la etapa y no el ingrediente, se guarda 100 % explícito para no confundir curado con sin curar (null); \2')
WHERE id = 'IG-003'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-004 Concentrado comercial de iniciación: tope 100 % tal cual -> 100 % guardado [definicional]
--   Uso: sin tope funcional — la fila ES el alimento completo de su propia etiqueta, el límite lo ponen la
--   especie y la etapa y no el ingrediente, se guarda 100 % explícito para no confundir curado con sin
--   curar (null)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 100,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: sin tope funcional — la fila ES el alimento completo de su propia etiqueta, el límite lo ponen la especie y la etapa y no el ingrediente, se guarda 100 % explícito para no confundir curado con sin curar (null); \2')
WHERE id = 'IG-004'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-005 Concentrado comercial para reproductoras: tope 100 % tal cual -> 100 % guardado [definicional]
--   Uso: sin tope funcional — la fila ES el alimento completo de su propia etiqueta, el límite lo ponen la
--   especie y la etapa y no el ingrediente, se guarda 100 % explícito para no confundir curado con sin
--   curar (null)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 100,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: sin tope funcional — la fila ES el alimento completo de su propia etiqueta, el límite lo ponen la especie y la etapa y no el ingrediente, se guarda 100 % explícito para no confundir curado con sin curar (null); \2')
WHERE id = 'IG-005'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-120 Concentrado comercial de pollo de engorde: tope 100 % tal cual -> 100 % guardado [definicional]
--   Uso: sin tope funcional — la fila ES el alimento completo de su propia etiqueta, el límite lo ponen la
--   especie y la etapa y no el ingrediente, se guarda 100 % explícito para no confundir curado con sin
--   curar (null)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 100,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: sin tope funcional — la fila ES el alimento completo de su propia etiqueta, el límite lo ponen la especie y la etapa y no el ingrediente, se guarda 100 % explícito para no confundir curado con sin curar (null); \2')
WHERE id = 'IG-120'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-121 Concentrado comercial codorniz cría / iniciación: tope 100 % tal cual -> 100 % guardado [definicional]
--   Uso: sin tope funcional — la fila ES el alimento completo de su propia etiqueta, el límite lo ponen la
--   especie y la etapa y no el ingrediente, se guarda 100 % explícito para no confundir curado con sin
--   curar (null)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 100,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: sin tope funcional — la fila ES el alimento completo de su propia etiqueta, el límite lo ponen la especie y la etapa y no el ingrediente, se guarda 100 % explícito para no confundir curado con sin curar (null); \2')
WHERE id = 'IG-121'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-122 Concentrado comercial codorniz postura: tope 100 % tal cual -> 100 % guardado [definicional]
--   Uso: sin tope funcional — la fila ES el alimento completo de su propia etiqueta, el límite lo ponen la
--   especie y la etapa y no el ingrediente, se guarda 100 % explícito para no confundir curado con sin
--   curar (null)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 100,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: sin tope funcional — la fila ES el alimento completo de su propia etiqueta, el límite lo ponen la especie y la etapa y no el ingrediente, se guarda 100 % explícito para no confundir curado con sin curar (null); \2')
WHERE id = 'IG-122'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-123 Concentrado comercial para patos: tope 100 % tal cual -> 100 % guardado [definicional]
--   Uso: sin tope funcional — la fila ES el alimento completo de su propia etiqueta, el límite lo ponen la
--   especie y la etapa y no el ingrediente, se guarda 100 % explícito para no confundir curado con sin
--   curar (null)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 100,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: sin tope funcional — la fila ES el alimento completo de su propia etiqueta, el límite lo ponen la especie y la etapa y no el ingrediente, se guarda 100 % explícito para no confundir curado con sin curar (null); \2')
WHERE id = 'IG-123'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-124 Concentrado peletizado para conejos: tope 100 % tal cual -> 100 % guardado [definicional]
--   Uso: sin tope funcional — la fila ES el alimento completo de su propia etiqueta, el límite lo ponen la
--   especie y la etapa y no el ingrediente, se guarda 100 % explícito para no confundir curado con sin
--   curar (null)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 100,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: sin tope funcional — la fila ES el alimento completo de su propia etiqueta, el límite lo ponen la especie y la etapa y no el ingrediente, se guarda 100 % explícito para no confundir curado con sin curar (null); \2')
WHERE id = 'IG-124'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-125 Concentrado peletizado para cuyes / curíes: tope 100 % tal cual -> 100 % guardado [definicional]
--   Uso: sin tope funcional — la fila ES el alimento completo de su propia etiqueta, el límite lo ponen la
--   especie y la etapa y no el ingrediente, se guarda 100 % explícito para no confundir curado con sin
--   curar (null)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 100,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: sin tope funcional — la fila ES el alimento completo de su propia etiqueta, el límite lo ponen la especie y la etapa y no el ingrediente, se guarda 100 % explícito para no confundir curado con sin curar (null); \2')
WHERE id = 'IG-125'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-126 Concentrado peletizado mixto conejos y cuyes: tope 100 % tal cual -> 100 % guardado [definicional]
--   Uso: sin tope funcional — la fila ES el alimento completo de su propia etiqueta, el límite lo ponen la
--   especie y la etapa y no el ingrediente, se guarda 100 % explícito para no confundir curado con sin
--   curar (null)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 100,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: sin tope funcional — la fila ES el alimento completo de su propia etiqueta, el límite lo ponen la especie y la etapa y no el ingrediente, se guarda 100 % explícito para no confundir curado con sin curar (null); \2')
WHERE id = 'IG-126'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-006 Larvas BSF frescas: tope 9 % tal cual -> 4,3 % guardado [citado]
--   Uso: tope 4,3 % de la MS (9 % de la ración tal cual con 40 % de MS de la fila y ración al 88 % de MS =
--   4,30 % de la MS) — práctica citada en mdpi.com/2304-8158/15/11/1966, larva integral de BSF en pollo de
--   engorde (mínimo publicado del producto exacto, se nombran y descartan 12 % de Baderuddin y 20 % de
--   Vilela PMC10516104 y PMC8379420 por ser desgrasada o de otra etapa)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 4.3,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 4,3 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 4,3 % de la MS (9 % de la ración tal cual con 40 % de MS de la fila y ración al 88 % de MS = 4,30 % de la MS) — práctica citada en mdpi.com/2304-8158/15/11/1966, larva integral de BSF en pollo de engorde (mínimo publicado del producto exacto, se nombran y descartan 12 % de Baderuddin y 20 % de Vilela PMC10516104 y PMC8379420 por ser desgrasada o de otra etapa); \2')
WHERE id = 'IG-006'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-007 Larvas BSF integrales deshidratadas: tope 9 % tal cual -> 9 % guardado [citado]
--   Uso: tope 9 % de la MS (9 % de la ración tal cual con 91,7 % de MS de la fila y ración al 88 % de MS =
--   9,34 % de la MS, el convertido no acota y manda el tal cual) — práctica citada en
--   mdpi.com/2304-8158/15/11/1966, larva integral de BSF deshidratada, mismo techo de la fila fresca (se
--   nombran 12 % y 20 % de las harinas desgrasadas, no aplican a integral)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 9,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 9 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 9 % de la MS (9 % de la ración tal cual con 91,7 % de MS de la fila y ración al 88 % de MS = 9,34 % de la MS, el convertido no acota y manda el tal cual) — práctica citada en mdpi.com/2304-8158/15/11/1966, larva integral de BSF deshidratada, mismo techo de la fila fresca (se nombran 12 % y 20 % de las harinas desgrasadas, no aplican a integral); \2')
WHERE id = 'IG-007'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-008 Harina BSF parcialmente desgrasada: tope 9 % tal cual -> 9 % guardado [citado]
--   Uso: tope 9 % de la MS (9 % de la ración tal cual con 91,7 % de MS de la fila y ración al 88 % de MS =
--   9,34 % de la MS, el convertido no acota y manda el tal cual) — práctica citada en
--   pmc.ncbi.nlm.nih.gov/articles/PMC12202231/, harina BSF parcialmente desgrasada en ponedoras (G3/G6/G9
--   sobre 288 Hy-Line Brown, 9 % sin efecto) y Khan citado en la misma fuente fija 9 % como el nivel que
--   aún no reduce postura (se descartan 18 % que sí reduce, 20 % de Vilela lrrd36/5/3652LKad y 22,5 % de
--   annexpublishers JVSAH 13102, ambos en engorde)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 9,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 9 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 9 % de la MS (9 % de la ración tal cual con 91,7 % de MS de la fila y ración al 88 % de MS = 9,34 % de la MS, el convertido no acota y manda el tal cual) — práctica citada en pmc.ncbi.nlm.nih.gov/articles/PMC12202231/, harina BSF parcialmente desgrasada en ponedoras (G3/G6/G9 sobre 288 Hy-Line Brown, 9 % sin efecto) y Khan citado en la misma fuente fija 9 % como el nivel que aún no reduce postura (se descartan 18 % que sí reduce, 20 % de Vilela lrrd36/5/3652LKad y 22,5 % de annexpublishers JVSAH 13102, ambos en engorde); \2')
WHERE id = 'IG-008'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-009 Prepupas BSF secas: tope 9 % tal cual -> 9 % guardado [analogo]
--   Uso: tope 9 % de la MS (9 % de la ración tal cual con 91,7 % de MS de la fila y ración al 88 % de MS =
--   9,34 % de la MS, el convertido no acota y manda el tal cual) — práctica citada en
--   mdpi.com/2304-8158/15/11/1966, prepupa del mismo insecto, sin techo publicado propio en el registro (se
--   aplica el de la larva integral por analogía de producto, no por dato de prepupa)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 9,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 9 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 9 % de la MS (9 % de la ración tal cual con 91,7 % de MS de la fila y ración al 88 % de MS = 9,34 % de la MS, el convertido no acota y manda el tal cual) — práctica citada en mdpi.com/2304-8158/15/11/1966, prepupa del mismo insecto, sin techo publicado propio en el registro (se aplica el de la larva integral por analogía de producto, no por dato de prepupa); \2')
WHERE id = 'IG-009'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-010 Gusano de harina Tenebrio fresco: tope 8 % tal cual -> 3,9 % guardado [citado]
--   Uso: tope 3,9 % de la MS (8 % de la ración tal cual con 41,1 % de MS de la fila y ración al 88 % de MS
--   = 3,90 % de la MS) — práctica citada en
--   www.cambridge.org/core/journals/renewable-agriculture-and-food-systems/article/partial-replacement-of-soybean-meal-with-tenebrio-molitor-larvae-meal-in-broiler-finishing-diets-growth-performance-and-meat-quality/6E080FEBA50A65CFB7243B395E9D413F,
--   Tenebrio molitor en pollo de engorde (se nombran 10 % de researchgate 400727205 donde Petkov muestra
--   daño, por eso el mínimo es 8)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 3.9,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 3,9 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 3,9 % de la MS (8 % de la ración tal cual con 41,1 % de MS de la fila y ración al 88 % de MS = 3,90 % de la MS) — práctica citada en www.cambridge.org/core/journals/renewable-agriculture-and-food-systems/article/partial-replacement-of-soybean-meal-with-tenebrio-molitor-larvae-meal-in-broiler-finishing-diets-growth-performance-and-meat-quality/6E080FEBA50A65CFB7243B395E9D413F, Tenebrio molitor en pollo de engorde (se nombran 10 % de researchgate 400727205 donde Petkov muestra daño, por eso el mínimo es 8); \2')
WHERE id = 'IG-010'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-011 Gusano de harina Tenebrio deshidratado: tope 8 % tal cual -> 8 % guardado [citado]
--   Uso: tope 8 % de la MS (8 % de la ración tal cual con 94,6 % de MS de la fila y ración al 88 % de MS =
--   8,55 % de la MS, el convertido no acota y manda el tal cual) — práctica citada en
--   www.cambridge.org/core/journals/renewable-agriculture-and-food-systems/article/partial-replacement-of-soybean-meal-with-tenebrio-molitor-larvae-meal-in-broiler-finishing-diets-growth-performance-and-meat-quality/6E080FEBA50A65CFB7243B395E9D413F,
--   gusano de harina deshidratado, mismo techo que la forma fresca de la misma especie (se nombra 10 % con
--   daño de Petkov)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 8,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 8 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 8 % de la MS (8 % de la ración tal cual con 94,6 % de MS de la fila y ración al 88 % de MS = 8,55 % de la MS, el convertido no acota y manda el tal cual) — práctica citada en www.cambridge.org/core/journals/renewable-agriculture-and-food-systems/article/partial-replacement-of-soybean-meal-with-tenebrio-molitor-larvae-meal-in-broiler-finishing-diets-growth-performance-and-meat-quality/6E080FEBA50A65CFB7243B395E9D413F, gusano de harina deshidratado, mismo techo que la forma fresca de la misma especie (se nombra 10 % con daño de Petkov); \2')
WHERE id = 'IG-011'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-012 Lombriz roja fresca: tope 6 % tal cual -> 0,9 % guardado [citado]
--   Uso: tope 0,9 % de la MS (6 % de la ración tal cual con 13,4 % de MS de la fila y ración al 88 % de MS
--   = 0,96 % de la MS) — práctica citada en www.feedipedia.org/node/665, lombriz roja en aves (la ficha
--   publica up to 6-10 % en growers y se guarda el piso de la banda)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 0.9,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 0,9 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 0,9 % de la MS (6 % de la ración tal cual con 13,4 % de MS de la fila y ración al 88 % de MS = 0,96 % de la MS) — práctica citada en www.feedipedia.org/node/665, lombriz roja en aves (la ficha publica up to 6-10 % en growers y se guarda el piso de la banda); \2')
WHERE id = 'IG-012'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-013 Harina de lombriz deshidratada: tope 6 % tal cual -> 6 % guardado [citado]
--   Uso: tope 6 % de la MS (6 % de la ración tal cual con 90,2 % de MS de la fila y ración al 88 % de MS =
--   6,14 % de la MS, el convertido no acota y manda el tal cual) — práctica citada en
--   www.feedipedia.org/node/665, harina de lombriz, mismo techo de la especie fresca (se nombra 10 % como
--   extremo alto de la misma banda)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 6,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 6 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 6 % de la MS (6 % de la ración tal cual con 90,2 % de MS de la fila y ración al 88 % de MS = 6,14 % de la MS, el convertido no acota y manda el tal cual) — práctica citada en www.feedipedia.org/node/665, harina de lombriz, mismo techo de la especie fresca (se nombra 10 % como extremo alto de la misma banda); \2')
WHERE id = 'IG-013'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-014 Grillos enteros secos: tope 7,5 % tal cual -> 7,5 % guardado [citado]
--   Uso: tope 7,5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es
--   convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en
--   www.mdpi.com/2079-7737/15/20/1898, grillo entero seco (el ensayo citado es en conejos a 7,5 %, único
--   nivel publicado con el producto exacto en el registro; Regla A tier 2 otra especie)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 7.5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 7,5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 7,5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en www.mdpi.com/2079-7737/15/20/1898, grillo entero seco (el ensayo citado es en conejos a 7,5 %, único nivel publicado con el producto exacto en el registro; Regla A tier 2 otra especie); \2')
WHERE id = 'IG-014'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-015 Maíz amarillo seco en grano: tope 60 % tal cual -> 59,5 % guardado [citado]
--   Uso: tope 59,5 % de la MS (60 % de la ración tal cual con 86,3 % de MS de la fila y ración al 88 % de
--   MS = 59,53 % de la MS) — práctica citada en
--   sau.edu.bd/uploads/pdf/dept/class_lecture/21_2020-09-08_5f578709d57ac.pdf, Maize 60 en la columna
--   layers (se nombran y descartan 70 % de ITP/Lees adult layer y 62 % de CWSR researchgate tbl2_322015022,
--   ambos mayores)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 59.5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 59,5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 59,5 % de la MS (60 % de la ración tal cual con 86,3 % de MS de la fila y ración al 88 % de MS = 59,53 % de la MS) — práctica citada en sau.edu.bd/uploads/pdf/dept/class_lecture/21_2020-09-08_5f578709d57ac.pdf, Maize 60 en la columna layers (se nombran y descartan 70 % de ITP/Lees adult layer y 62 % de CWSR researchgate tbl2_322015022, ambos mayores); \2')
WHERE id = 'IG-015'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-016 Maíz blanco seco en grano: tope 60 % tal cual -> 59,5 % guardado [citado]
--   Uso: tope 59,5 % de la MS (60 % de la ración tal cual con 86,3 % de MS de la fila y ración al 88 % de
--   MS = 59,53 % de la MS) — práctica citada en
--   sau.edu.bd/uploads/pdf/dept/class_lecture/21_2020-09-08_5f578709d57ac.pdf, Maize 60 en la columna
--   layers, mismo grano que la fila amarilla (se nombran 70 % de ITP y 62 % de CWSR)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 59.5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 59,5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 59,5 % de la MS (60 % de la ración tal cual con 86,3 % de MS de la fila y ración al 88 % de MS = 59,53 % de la MS) — práctica citada en sau.edu.bd/uploads/pdf/dept/class_lecture/21_2020-09-08_5f578709d57ac.pdf, Maize 60 en la columna layers, mismo grano que la fila amarilla (se nombran 70 % de ITP y 62 % de CWSR); \2')
WHERE id = 'IG-016'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-017 Maíz partido o molido: tope 60 % tal cual -> 59,5 % guardado [citado]
--   Uso: tope 59,5 % de la MS (60 % de la ración tal cual con 86,3 % de MS de la fila y ración al 88 % de
--   MS = 59,53 % de la MS) — práctica citada en
--   sau.edu.bd/uploads/pdf/dept/class_lecture/21_2020-09-08_5f578709d57ac.pdf, maíz partido o molido, mismo
--   grano que el entero y mismo techo layers 60 (se nombran 70 % de ITP y 62 % de CWSR)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 59.5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 59,5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 59,5 % de la MS (60 % de la ración tal cual con 86,3 % de MS de la fila y ración al 88 % de MS = 59,53 % de la MS) — práctica citada en sau.edu.bd/uploads/pdf/dept/class_lecture/21_2020-09-08_5f578709d57ac.pdf, maíz partido o molido, mismo grano que el entero y mismo techo layers 60 (se nombran 70 % de ITP y 62 % de CWSR); \2')
WHERE id = 'IG-017'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-018 Sorgo en grano: tope 10 % tal cual -> 9,9 % guardado [citado]
--   Uso: tope 9,9 % de la MS (10 % de la ración tal cual con 87,8 % de MS de la fila y ración al 88 % de MS
--   = 9,98 % de la MS) — práctica citada en
--   sau.edu.bd/uploads/pdf/dept/class_lecture/21_2020-09-08_5f578709d57ac.pdf, Sorghum 50 en layers pero el
--   remark de la misma fila condiciona a 10 % con tanino desconocido y el maestro no registra tanino por
--   lote (se nombran 40 % de ITP adult layer y 20 % de ITP para aves jóvenes, y 22 % de researchgate
--   table-4)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 9.9,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 9,9 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 9,9 % de la MS (10 % de la ración tal cual con 87,8 % de MS de la fila y ración al 88 % de MS = 9,98 % de la MS) — práctica citada en sau.edu.bd/uploads/pdf/dept/class_lecture/21_2020-09-08_5f578709d57ac.pdf, Sorghum 50 en layers pero el remark de la misma fila condiciona a 10 % con tanino desconocido y el maestro no registra tanino por lote (se nombran 40 % de ITP adult layer y 20 % de ITP para aves jóvenes, y 22 % de researchgate table-4); \2')
WHERE id = 'IG-018'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-019 Trigo blando en grano: tope 25 % tal cual -> 24,7 % guardado [citado]
--   Uso: tope 24,7 % de la MS (25 % de la ración tal cual con 86,9 % de MS de la fila y ración al 88 % de
--   MS = 24,76 % de la MS) — práctica citada en
--   itpnews.com/uploads/2014/02/ITP_Commercial_Poultry_Nutrition.pdf, Wheat adult layer max 25 % sin
--   xilanasa (se nombran y descartan 60 % condicional a xilanasa sintética y 50 % de SAU layers)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 24.7,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 24,7 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 24,7 % de la MS (25 % de la ración tal cual con 86,9 % de MS de la fila y ración al 88 % de MS = 24,76 % de la MS) — práctica citada en itpnews.com/uploads/2014/02/ITP_Commercial_Poultry_Nutrition.pdf, Wheat adult layer max 25 % sin xilanasa (se nombran y descartan 60 % condicional a xilanasa sintética y 50 % de SAU layers); \2')
WHERE id = 'IG-019'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-020 Avena con cascarilla: tope 20 % tal cual -> 19,9 % guardado [citado]
--   Uso: tope 19,9 % de la MS (20 % de la ración tal cual con 87,6 % de MS de la fila y ración al 88 % de
--   MS = 19,93 % de la MS) — práctica citada en
--   sau.edu.bd/uploads/pdf/dept/class_lecture/21_2020-09-08_5f578709d57ac.pdf, Oats 20 en layers con el
--   remark High fibre low energy (no aplica el 40 ni el 50-66 % de ITP porque son avena DESNUDA, producto
--   distinto, y SAU no publica banda por cáscara)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 19.9,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 19,9 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 19,9 % de la MS (20 % de la ración tal cual con 87,6 % de MS de la fila y ración al 88 % de MS = 19,93 % de la MS) — práctica citada en sau.edu.bd/uploads/pdf/dept/class_lecture/21_2020-09-08_5f578709d57ac.pdf, Oats 20 en layers con el remark High fibre low energy (no aplica el 40 ni el 50-66 % de ITP porque son avena DESNUDA, producto distinto, y SAU no publica banda por cáscara); \2')
WHERE id = 'IG-020'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-021 Cebada en grano: tope 15 % tal cual -> 14,8 % guardado [citado]
--   Uso: tope 14,8 % de la MS (15 % de la ración tal cual con 87,2 % de MS de la fila y ración al 88 % de
--   MS = 14,88 % de la MS) — práctica citada en
--   itpnews.com/uploads/2014/02/ITP_Commercial_Poultry_Nutrition.pdf, Barley adult layer 15 % sin enzima
--   (se nombran y descartan 30 % condicional a beta-glucanasa, 20 % de Perera/Nahas en Animals 12:2525 y 50
--   % de SAU)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 14.8,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 14,8 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 14,8 % de la MS (15 % de la ración tal cual con 87,2 % de MS de la fila y ración al 88 % de MS = 14,88 % de la MS) — práctica citada en itpnews.com/uploads/2014/02/ITP_Commercial_Poultry_Nutrition.pdf, Barley adult layer 15 % sin enzima (se nombran y descartan 30 % condicional a beta-glucanasa, 20 % de Perera/Nahas en Animals 12:2525 y 50 % de SAU); \2')
WHERE id = 'IG-021'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-022 Arroz partido: tope 40 % tal cual -> 39,8 % guardado [citado]
--   Uso: tope 39,8 % de la MS (40 % de la ración tal cual con 87,5 % de MS de la fila y ración al 88 % de
--   MS = 39,86 % de la MS) — práctica citada en www.feedipedia.org/node/748, A maximum of 40-45 % dietary
--   inclusion of broken rice, se guarda el piso de la banda (no aplica el adult layer 20 % de ITP porque
--   esa ficha es de arroz con cáscara, grano distinto)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 39.8,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 39,8 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 39,8 % de la MS (40 % de la ración tal cual con 87,5 % de MS de la fila y ración al 88 % de MS = 39,86 % de la MS) — práctica citada en www.feedipedia.org/node/748, A maximum of 40-45 % dietary inclusion of broken rice, se guarda el piso de la banda (no aplica el adult layer 20 % de ITP porque esa ficha es de arroz con cáscara, grano distinto); \2')
WHERE id = 'IG-022'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-023 Salvado de arroz con aceite: tope 20 % tal cual -> 20 % guardado [citado]
--   Uso: tope 20 % de la MS (20 % de la ración tal cual con 89,6 % de MS de la fila y ración al 88 % de MS
--   = 20,29 % de la MS, el convertido no acota y manda el tal cual) — práctica citada en
--   sau.edu.bd/uploads/pdf/dept/class_lecture/21_2020-09-08_5f578709d57ac.pdf, Rice bran 10 con banda por
--   fibra de la misma celda (menos de 9 fibra 30 %, 9-15 fibra 20 %, más de 15 fibra 10 %) y la fila tiene
--   9,0 % de fibra de la MS, cae en la banda 9-15 (se nombran 25 % de ITP adult y 10 % de ITP 0-4 wk por
--   enranciamiento)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 20,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 20 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 20 % de la MS (20 % de la ración tal cual con 89,6 % de MS de la fila y ración al 88 % de MS = 20,29 % de la MS, el convertido no acota y manda el tal cual) — práctica citada en sau.edu.bd/uploads/pdf/dept/class_lecture/21_2020-09-08_5f578709d57ac.pdf, Rice bran 10 con banda por fibra de la misma celda (menos de 9 fibra 30 %, 9-15 fibra 20 %, más de 15 fibra 10 %) y la fila tiene 9,0 % de fibra de la MS, cae en la banda 9-15 (se nombran 25 % de ITP adult y 10 % de ITP 0-4 wk por enranciamiento); \2')
WHERE id = 'IG-023'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-024 Salvado de trigo: tope 10 % tal cual -> 9,8 % guardado [citado]
--   Uso: tope 9,8 % de la MS (10 % de la ración tal cual con 86,9 % de MS de la fila y ración al 88 % de MS
--   = 9,89 % de la MS) — práctica citada en
--   itpnews.com/uploads/2014/02/ITP_Commercial_Poultry_Nutrition.pdf, Wheat by-products, el bloque Bran 4
--   wk+ Max 10 % con Energy will be the limiting factor (se nombra 30 % de Shorts and Screenings,
--   subproducto distinto, y se anula el 13 % de Boudouma porque la ficha CABI devolvió 403)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 9.8,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 9,8 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 9,8 % de la MS (10 % de la ración tal cual con 86,9 % de MS de la fila y ración al 88 % de MS = 9,89 % de la MS) — práctica citada en itpnews.com/uploads/2014/02/ITP_Commercial_Poultry_Nutrition.pdf, Wheat by-products, el bloque Bran 4 wk+ Max 10 % con Energy will be the limiting factor (se nombra 30 % de Shorts and Screenings, subproducto distinto, y se anula el 13 % de Boudouma porque la ficha CABI devolvió 403); \2')
WHERE id = 'IG-024'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-025 Harina de soya solvente 48 %: tope 30 % tal cual -> 30 % guardado [citado]
--   Uso: tope 30 % de la MS (30 % de la ración tal cual con 88 % de MS de la fila y ración al 88 % de MS =
--   30,00 % de la MS, el convertido no acota y manda el tal cual) — práctica citada en
--   itpnews.com/uploads/2014/02/ITP_Commercial_Poultry_Nutrition.pdf, Soybean meal 30 % en todas las etapas
--   con el comentario de cama húmeda por potasio (se nombran y descartan 35 % de SAU layers y 48 % de Pope
--   2023; la banda 20-30 % de Poultry Hub es recomendación de formulación, no techo publicado)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 30,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 30 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 30 % de la MS (30 % de la ración tal cual con 88 % de MS de la fila y ración al 88 % de MS = 30,00 % de la MS, el convertido no acota y manda el tal cual) — práctica citada en itpnews.com/uploads/2014/02/ITP_Commercial_Poultry_Nutrition.pdf, Soybean meal 30 % en todas las etapas con el comentario de cama húmeda por potasio (se nombran y descartan 35 % de SAU layers y 48 % de Pope 2023; la banda 20-30 % de Poultry Hub es recomendación de formulación, no techo publicado); \2')
WHERE id = 'IG-025'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-026 Soya entera tostada: tope 20 % tal cual -> 20 % guardado [citado]
--   Uso: tope 20 % de la MS (20 % de la ración tal cual con 88,6 % de MS de la fila y ración al 88 % de MS
--   = 20,11 % de la MS, el convertido no acota y manda el tal cual) — práctica citada en
--   sau.edu.bd/uploads/pdf/dept/class_lecture/21_2020-09-08_5f578709d57ac.pdf, Soybean full fat 20 con el
--   remark Not more due to oil (se nombran 30 % de ITP adult con advertencia de grasa blanda y se anula el
--   22 % de engormix FFSB, URL muerta verificada esta sesión)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 20,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 20 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 20 % de la MS (20 % de la ración tal cual con 88,6 % de MS de la fila y ración al 88 % de MS = 20,11 % de la MS, el convertido no acota y manda el tal cual) — práctica citada en sau.edu.bd/uploads/pdf/dept/class_lecture/21_2020-09-08_5f578709d57ac.pdf, Soybean full fat 20 con el remark Not more due to oil (se nombran 30 % de ITP adult con advertencia de grasa blanda y se anula el 22 % de engormix FFSB, URL muerta verificada esta sesión); \2')
WHERE id = 'IG-026'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-028 Semilla de girasol entera: tope 5 % tal cual -> 5 % guardado [prudencial]
--   Uso: tope 5 % de la MS (5 % de la ración tal cual con 92,8 % de MS de la fila y ración al 88 % de MS =
--   5,26 % de la MS, el convertido no acota y manda el tal cual) — práctica citada en
--   fao.org/4/i3273e/i3273e.pdf, sin techo del producto exacto en aves dentro del registro (se aplica el
--   piso de la banda 5-10 % de la fuente y se nombran la banda de fibra de SAU Sunflower non-dehulled 5 por
--   40 % de fibra y el 5,6 % de Tsuzuki, descartado porque la página de scielo no fue verificable)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 5 % de la MS (5 % de la ración tal cual con 92,8 % de MS de la fila y ración al 88 % de MS = 5,26 % de la MS, el convertido no acota y manda el tal cual) — práctica citada en fao.org/4/i3273e/i3273e.pdf, sin techo del producto exacto en aves dentro del registro (se aplica el piso de la banda 5-10 % de la fuente y se nombran la banda de fibra de SAU Sunflower non-dehulled 5 por 40 % de fibra y el 5,6 % de Tsuzuki, descartado porque la página de scielo no fue verificable); \2')
WHERE id = 'IG-028'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-029 Torta de girasol: tope 10 % tal cual -> 10 % guardado [citado]
--   Uso: tope 10 % de la MS (10 % de la ración tal cual con 89 % de MS de la fila y ración al 88 % de MS =
--   10,10 % de la MS, el convertido no acota y manda el tal cual) — práctica citada en
--   www.sunflowernsa.com/wholeseed/sunflower-as-a-feed/, torta de girasol (se nombran 15 % en mash y 30 %
--   en pellet y en ponedoras de la misma fuente y de researchgate 378101101, y se guarda el mínimo citado
--   para la forma sin cáscara quitar del maestro)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 10,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 10 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 10 % de la MS (10 % de la ración tal cual con 89 % de MS de la fila y ración al 88 % de MS = 10,10 % de la MS, el convertido no acota y manda el tal cual) — práctica citada en www.sunflowernsa.com/wholeseed/sunflower-as-a-feed/, torta de girasol (se nombran 15 % en mash y 30 % en pellet y en ponedoras de la misma fuente y de researchgate 378101101, y se guarda el mínimo citado para la forma sin cáscara quitar del maestro); \2')
WHERE id = 'IG-029'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-030 Semillas de calabaza limpias: tope 5 % tal cual -> 5 % guardado [prudencial]
--   Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es
--   convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en
--   fao.org/4/i3273e/i3273e.pdf, semilla de calabaza sin techo aviar publicado en el registro (piso de la
--   banda 5-10 %, se nombra 10 % de cjascience.com/index.php/CJAS/article/view/137)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en fao.org/4/i3273e/i3273e.pdf, semilla de calabaza sin techo aviar publicado en el registro (piso de la banda 5-10 %, se nombra 10 % de cjascience.com/index.php/CJAS/article/view/137); \2')
WHERE id = 'IG-030'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-031 Maíz germinado 2–4 días: tope 23 % tal cual -> 23 % guardado [citado]
--   Uso: tope 23 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es
--   convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en
--   forageresearch.in/wp-content/uploads/2020/07/98-100.pdf, maíz germinado en aves (se nombran las
--   recomendaciones mayores de la misma línea de investigación y se guarda el nivel afirmado)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 23,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 23 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 23 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en forageresearch.in/wp-content/uploads/2020/07/98-100.pdf, maíz germinado en aves (se nombran las recomendaciones mayores de la misma línea de investigación y se guarda el nivel afirmado); \2')
WHERE id = 'IG-031'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-032 Forraje verde hidropónico de maíz 7–10 días: tope 23 % tal cual -> 23 % guardado [citado]
--   Uso: tope 23 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es
--   convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en
--   forageresearch.in/wp-content/uploads/2020/07/98-100.pdf, forraje verde hidropónico de maíz, mismo
--   producto afirmado en la misma fuente (se nombran los niveles mayores citados en ella)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 23,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 23 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 23 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en forageresearch.in/wp-content/uploads/2020/07/98-100.pdf, forraje verde hidropónico de maíz, mismo producto afirmado en la misma fuente (se nombran los niveles mayores citados en ella); \2')
WHERE id = 'IG-032'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-033 Arveja cocida: tope 10 % tal cual -> 10 % guardado [citado]
--   Uso: tope 10 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es
--   convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en
--   sau.edu.bd/uploads/pdf/dept/class_lecture/21_2020-09-08_5f578709d57ac.pdf, Peas 10 en layers con el
--   remark ANF tanin (se nombran y descartan 25 % de eorganic para capas, 30 % de Farrell en broilers, 40 %
--   de poultry.extension donde la misma página dice 10 % is a more practical level, y el aviso de ITP a
--   partir de 15 %)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 10,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 10 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 10 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en sau.edu.bd/uploads/pdf/dept/class_lecture/21_2020-09-08_5f578709d57ac.pdf, Peas 10 en layers con el remark ANF tanin (se nombran y descartan 25 % de eorganic para capas, 30 % de Farrell en broilers, 40 % de poultry.extension donde la misma página dice 10 % is a more practical level, y el aviso de ITP a partir de 15 %); \2')
WHERE id = 'IG-033'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-034 Fríjol común bien cocido: tope 5 % tal cual -> 5 % guardado [citado]
--   Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es
--   convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en
--   sau.edu.bd/uploads/pdf/dept/class_lecture/21_2020-09-08_5f578709d57ac.pdf, Beans toasted 5 en layers
--   con el remark ANF lactin (se nombran 10 % de lrrd.org/lrrd36/6/3679seme.html para torta de maní y la
--   banda 5-10 % de Balaiel, no verificada como techo)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en sau.edu.bd/uploads/pdf/dept/class_lecture/21_2020-09-08_5f578709d57ac.pdf, Beans toasted 5 en layers con el remark ANF lactin (se nombran 10 % de lrrd.org/lrrd36/6/3679seme.html para torta de maní y la banda 5-10 % de Balaiel, no verificada como techo); \2')
WHERE id = 'IG-034'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-035 Yuca raíz fresca pelada TRATADA: tope 20 % tal cual -> 20 % guardado [citado]
--   Uso: tope 20 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es
--   convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en
--   sau.edu.bd/uploads/pdf/dept/class_lecture/21_2020-09-08_5f578709d57ac.pdf, Cassava 30 en layers con el
--   remark In mash feeds 10 % less y la app formula mash de ponedoras (se nombran 25 % de Garcia en UE,
--   30-40 % de academia.edu 41854233 y la banda 10-12 % de Mbajiorgu, todas citadas en el registro)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 20,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 20 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 20 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en sau.edu.bd/uploads/pdf/dept/class_lecture/21_2020-09-08_5f578709d57ac.pdf, Cassava 30 en layers con el remark In mash feeds 10 % less y la app formula mash de ponedoras (se nombran 25 % de Garcia en UE, 30-40 % de academia.edu 41854233 y la banda 10-12 % de Mbajiorgu, todas citadas en el registro); \2')
WHERE id = 'IG-035'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-038 Harina de yuca procesada: tope 20 % tal cual -> 20 % guardado [citado]
--   Uso: tope 20 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es
--   convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en
--   sau.edu.bd/uploads/pdf/dept/class_lecture/21_2020-09-08_5f578709d57ac.pdf, harina de yuca procesada,
--   mismo techo de la raíz tratada de la misma fuente (se nombran 25 % de Garcia y 30-40 % de la revisión
--   de biotecnología de la yuca)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 20,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 20 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 20 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en sau.edu.bd/uploads/pdf/dept/class_lecture/21_2020-09-08_5f578709d57ac.pdf, harina de yuca procesada, mismo techo de la raíz tratada de la misma fuente (se nombran 25 % de Garcia y 30-40 % de la revisión de biotecnología de la yuca); \2')
WHERE id = 'IG-038'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-039 Batata / camote raíz fresca: tope 15 % tal cual -> 5,6 % guardado [citado]
--   Uso: tope 5,6 % de la MS (15 % de la ración tal cual con 30 % de MS de la fila y ración al 88 % de MS =
--   5,67 % de la MS) — práctica citada en
--   sau.edu.bd/uploads/pdf/dept/class_lecture/21_2020-09-08_5f578709d57ac.pdf, Sweet potatoes 15 en layers
--   con el remark Sugar laxative (se nombran y descartan 30 % de researchgate 274458813 en engorde, 17-27 %
--   y 30-40 % de Cambridge WPSJ y 50 % de sustitución de maíz en Katiyatiya 2026)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 5.6,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 5,6 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 5,6 % de la MS (15 % de la ración tal cual con 30 % de MS de la fila y ración al 88 % de MS = 5,67 % de la MS) — práctica citada en sau.edu.bd/uploads/pdf/dept/class_lecture/21_2020-09-08_5f578709d57ac.pdf, Sweet potatoes 15 en layers con el remark Sugar laxative (se nombran y descartan 30 % de researchgate 274458813 en engorde, 17-27 % y 30-40 % de Cambridge WPSJ y 50 % de sustitución de maíz en Katiyatiya 2026); \2')
WHERE id = 'IG-039'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-040 Batata / camote raíz deshidratada: tope 15 % tal cual -> 15 % guardado [citado]
--   Uso: tope 15 % de la MS (15 % de la ración tal cual con 88 % de MS de la fila y ración al 88 % de MS =
--   15,00 % de la MS, el convertido no acota y manda el tal cual) — práctica citada en
--   sau.edu.bd/uploads/pdf/dept/class_lecture/21_2020-09-08_5f578709d57ac.pdf, batata deshidratada, mismo
--   techo layers 15 de la raíz en la misma tabla (se nombran 30 % de researchgate 274458813 y 50 % de
--   sustitución en hen)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 15,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 15 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 15 % de la MS (15 % de la ración tal cual con 88 % de MS de la fila y ración al 88 % de MS = 15,00 % de la MS, el convertido no acota y manda el tal cual) — práctica citada en sau.edu.bd/uploads/pdf/dept/class_lecture/21_2020-09-08_5f578709d57ac.pdf, batata deshidratada, mismo techo layers 15 de la raíz en la misma tabla (se nombran 30 % de researchgate 274458813 y 50 % de sustitución en hen); \2')
WHERE id = 'IG-040'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-041 Bore (Alocasia) rizoma tratado: tope 5 % tal cual -> 5 % guardado [prudencial]
--   Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es
--   convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en
--   fao.org/4/i3273e/i3273e.pdf
UPDATE public.feed_master_items SET
  max_inclusion_pct = 5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en fao.org/4/i3273e/i3273e.pdf; \2')
WHERE id = 'IG-041'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-042 Bore (Alocasia) hojas tratadas: tope 5 % tal cual -> 5 % guardado [prudencial]
--   Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es
--   convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en
--   fao.org/4/i3273e/i3273e.pdf
UPDATE public.feed_master_items SET
  max_inclusion_pct = 5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en fao.org/4/i3273e/i3273e.pdf; \2')
WHERE id = 'IG-042'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-043 Malanga / taro cormo procesado: tope 5 % tal cual -> 5 % guardado [prudencial]
--   Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es
--   convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en
--   fao.org/4/i3273e/i3273e.pdf
UPDATE public.feed_master_items SET
  max_inclusion_pct = 5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en fao.org/4/i3273e/i3273e.pdf; \2')
WHERE id = 'IG-043'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-044 Malanga / taro hojas procesadas: tope 5 % tal cual -> 5 % guardado [prudencial]
--   Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es
--   convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en
--   fao.org/4/i3273e/i3273e.pdf
UPDATE public.feed_master_items SET
  max_inclusion_pct = 5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en fao.org/4/i3273e/i3273e.pdf; \2')
WHERE id = 'IG-044'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-045 Papa cocida sin brotes ni verde: tope 5 % tal cual -> 5 % guardado [prudencial]
--   Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es
--   convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en
--   fao.org/4/i3273e/i3273e.pdf, papa cocida sin techo del producto exacto (se nombran 25 % de papa seca de
--   cabidigitallibrary.org/doi/pdf/10.5555/20133319911, 15 % de cáscaras con enzimas de
--   journals.sagepub.com/doi/10.1177/00368504211061972 y 50 % de harina de papa cruda de researchgate
--   371092229, productos y estados distintos de esta fila)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en fao.org/4/i3273e/i3273e.pdf, papa cocida sin techo del producto exacto (se nombran 25 % de papa seca de cabidigitallibrary.org/doi/pdf/10.5555/20133319911, 15 % de cáscaras con enzimas de journals.sagepub.com/doi/10.1177/00368504211061972 y 50 % de harina de papa cruda de researchgate 371092229, productos y estados distintos de esta fila); \2')
WHERE id = 'IG-045'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-047 Ñame cocido: tope 5 % tal cual -> 5 % guardado [prudencial]
--   Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es
--   convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en
--   fao.org/4/i3273e/i3273e.pdf
UPDATE public.feed_master_items SET
  max_inclusion_pct = 5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en fao.org/4/i3273e/i3273e.pdf; \2')
WHERE id = 'IG-047'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-048 Arracacha cocida: tope 5 % tal cual -> 5 % guardado [prudencial]
--   Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es
--   convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en
--   fao.org/4/i3273e/i3273e.pdf
UPDATE public.feed_master_items SET
  max_inclusion_pct = 5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en fao.org/4/i3273e/i3273e.pdf; \2')
WHERE id = 'IG-048'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-049 Zanahoria raíz fresca: tope 8 % tal cual -> 1 % guardado [citado]
--   Uso: tope 1 % de la MS (8 % de la ración tal cual con 10,7 % de MS de la fila y ración al 88 % de MS =
--   1,05 % de la MS) — práctica citada en fao.org/4/i3273e/i3273e.pdf, 4-8 percent dried carrot meal in the
--   diet of laying hens, se guarda el techo de la banda para la raíz fresca de la fila y la conversión a MS
--   lo recorta (se nombra el piso 5 % de la banda general de residuos hortícolas de la misma fuente)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 1,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 1 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 1 % de la MS (8 % de la ración tal cual con 10,7 % de MS de la fila y ración al 88 % de MS = 1,05 % de la MS) — práctica citada en fao.org/4/i3273e/i3273e.pdf, 4-8 percent dried carrot meal in the diet of laying hens, se guarda el techo de la banda para la raíz fresca de la fila y la conversión a MS lo recorta (se nombra el piso 5 % de la banda general de residuos hortícolas de la misma fuente); \2')
WHERE id = 'IG-049'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-050 Zanahoria raíz deshidratada: tope 8 % tal cual -> 8 % guardado [citado]
--   Uso: tope 8 % de la MS (8 % de la ración tal cual con 90 % de MS de la fila y ración al 88 % de MS =
--   8,17 % de la MS, el convertido no acota y manda el tal cual) — práctica citada en
--   fao.org/4/i3273e/i3273e.pdf, harina de zanahoria deshidratada, el mismo techo 8 % de la fuente citado
--   en ponedoras
UPDATE public.feed_master_items SET
  max_inclusion_pct = 8,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 8 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 8 % de la MS (8 % de la ración tal cual con 90 % de MS de la fila y ración al 88 % de MS = 8,17 % de la MS, el convertido no acota y manda el tal cual) — práctica citada en fao.org/4/i3273e/i3273e.pdf, harina de zanahoria deshidratada, el mismo techo 8 % de la fuente citado en ponedoras; \2')
WHERE id = 'IG-050'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-051 Remolacha forrajera raíz fresca: tope 2 % tal cual -> 0,3 % guardado [citado]
--   Uso: tope 0,3 % de la MS (2 % de la ración tal cual con 16,1 % de MS de la fila y ración al 88 % de MS
--   = 0,37 % de la MS) — práctica citada en pmc.ncbi.nlm.nih.gov/articles/PMC12962069/, remolacha
--   deshidratada, moderate inclusion levels 0,2-2 % de la dieta basal, se guarda el techo (se nombra el
--   piso 5 % de la banda FAO como valor de clase, no de este producto)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 0.3,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 0,3 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 0,3 % de la MS (2 % de la ración tal cual con 16,1 % de MS de la fila y ración al 88 % de MS = 0,37 % de la MS) — práctica citada en pmc.ncbi.nlm.nih.gov/articles/PMC12962069/, remolacha deshidratada, moderate inclusion levels 0,2-2 % de la dieta basal, se guarda el techo (se nombra el piso 5 % de la banda FAO como valor de clase, no de este producto); \2')
WHERE id = 'IG-051'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-052 Plátano verde fresco: tope 15 % tal cual -> 4,2 % guardado [citado]
--   Uso: tope 4,2 % de la MS (15 % de la ración tal cual con 22 % de MS de la fila y ración al 88 % de MS =
--   4,23 % de la MS) — práctica citada en ajol.info/index.php/tjas/article/view/49588/35918, Fanimo 1999,
--   plantain peel at a level of 15 % en pollo (se nombran y descartan 25 % de discovery.researcher.life,
--   37,5 % de ijagbio Uwalaka 2013 y 75 % de Agubosi 2019)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 4.2,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 4,2 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 4,2 % de la MS (15 % de la ración tal cual con 22 % de MS de la fila y ración al 88 % de MS = 4,23 % de la MS) — práctica citada en ajol.info/index.php/tjas/article/view/49588/35918, Fanimo 1999, plantain peel at a level of 15 % en pollo (se nombran y descartan 25 % de discovery.researcher.life, 37,5 % de ijagbio Uwalaka 2013 y 75 % de Agubosi 2019); \2')
WHERE id = 'IG-052'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-053 Plátano verde pelado: tope 15 % tal cual -> 5,4 % guardado [citado]
--   Uso: tope 5,4 % de la MS (15 % de la ración tal cual con 28,6 % de MS de la fila y ración al 88 % de MS
--   = 5,42 % de la MS) — práctica citada en ajol.info/index.php/tjas/article/view/49588/35918, plátano
--   verde pelado, mismo techo de la cáscara en la misma fuente (se nombran los niveles mayores descartados
--   de la misma línea)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 5.4,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 5,4 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 5,4 % de la MS (15 % de la ración tal cual con 28,6 % de MS de la fila y ración al 88 % de MS = 5,42 % de la MS) — práctica citada en ajol.info/index.php/tjas/article/view/49588/35918, plátano verde pelado, mismo techo de la cáscara en la misma fuente (se nombran los niveles mayores descartados de la misma línea); \2')
WHERE id = 'IG-053'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-054 Moringa hojas frescas: tope 5 % tal cual -> 1,5 % guardado [citado]
--   Uso: tope 1,5 % de la MS (5 % de la ración tal cual con 26,2 % de MS de la fila y ración al 88 % de MS
--   = 1,54 % de la MS) — práctica citada en pmc.ncbi.nlm.nih.gov/articles/PMC13314038/, moringa en
--   ponedoras, nivel óptimo publicado 5 % (se nombra 10 % de PMC11687879 y ccsenet.org como techo de
--   seguridad de la misma hoja)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 1.5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 1,5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 1,5 % de la MS (5 % de la ración tal cual con 26,2 % de MS de la fila y ración al 88 % de MS = 1,54 % de la MS) — práctica citada en pmc.ncbi.nlm.nih.gov/articles/PMC13314038/, moringa en ponedoras, nivel óptimo publicado 5 % (se nombra 10 % de PMC11687879 y ccsenet.org como techo de seguridad de la misma hoja); \2')
WHERE id = 'IG-054'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-055 Moringa hojas deshidratadas: tope 5 % tal cual -> 5 % guardado [citado]
--   Uso: tope 5 % de la MS (5 % de la ración tal cual con 91,2 % de MS de la fila y ración al 88 % de MS =
--   5,17 % de la MS, el convertido no acota y manda el tal cual) — práctica citada en
--   pmc.ncbi.nlm.nih.gov/articles/PMC13314038/, harina de hoja de moringa deshidratada, mismo óptimo de la
--   especie (se nombra 10 % de PMC11687879)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 5 % de la MS (5 % de la ración tal cual con 91,2 % de MS de la fila y ración al 88 % de MS = 5,17 % de la MS, el convertido no acota y manda el tal cual) — práctica citada en pmc.ncbi.nlm.nih.gov/articles/PMC13314038/, harina de hoja de moringa deshidratada, mismo óptimo de la especie (se nombra 10 % de PMC11687879); \2')
WHERE id = 'IG-055'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-056 Morera blanca hojas frescas: tope 9 % tal cual -> 3,2 % guardado [citado]
--   Uso: tope 3,2 % de la MS (9 % de la ración tal cual con 30,2 % de MS de la fila y ración al 88 % de MS
--   = 3,28 % de la MS) — práctica citada en jst.hstu.ac.bd/assets_vcc/files/vol_12/3_jst%2013-21.pdf,
--   mulberry leaf meal up to 9 % in the diet of laying hen has no detrimental effect (se nombran y
--   descartan 10 % de Mwai y 15-20 %)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 3.2,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 3,2 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 3,2 % de la MS (9 % de la ración tal cual con 30,2 % de MS de la fila y ración al 88 % de MS = 3,28 % de la MS) — práctica citada en jst.hstu.ac.bd/assets_vcc/files/vol_12/3_jst%2013-21.pdf, mulberry leaf meal up to 9 % in the diet of laying hen has no detrimental effect (se nombran y descartan 10 % de Mwai y 15-20 %); \2')
WHERE id = 'IG-056'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-057 Morera negra follaje fresco: tope 9 % tal cual -> 3,7 % guardado [citado]
--   Uso: tope 3,7 % de la MS (9 % de la ración tal cual con 34,7 % de MS de la fila y ración al 88 % de MS
--   = 3,75 % de la MS) — práctica citada en jst.hstu.ac.bd/assets_vcc/files/vol_12/3_jst%2013-21.pdf,
--   follaje de morera negra, mismo techo de la hoja de morera en ponedoras (se nombran 10 % de Mwai y 15-20
--   %)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 3.7,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 3,7 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 3,7 % de la MS (9 % de la ración tal cual con 34,7 % de MS de la fila y ración al 88 % de MS = 3,75 % de la MS) — práctica citada en jst.hstu.ac.bd/assets_vcc/files/vol_12/3_jst%2013-21.pdf, follaje de morera negra, mismo techo de la hoja de morera en ponedoras (se nombran 10 % de Mwai y 15-20 %); \2')
WHERE id = 'IG-057'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-058 Alfalfa parte aérea fresca: tope 2,5 % tal cual -> 0,5 % guardado [citado]
--   Uso: tope 0,5 % de la MS (2,5 % de la ración tal cual con 19,9 % de MS de la fila y ración al 88 % de
--   MS = 0,58 % de la MS) — práctica citada en
--   sau.edu.bd/uploads/pdf/dept/class_lecture/21_2020-09-08_5f578709d57ac.pdf, Alfalfa meal 5 en layers con
--   el remark explícito High fibre only use 2,5 % for layer (se nombran 5 % de ITP como fuente de
--   xantofilas, 20 % con problemas de ITP, 9 % de researchgate 311738435 y 10 % de sciencedirect
--   S0003909826000445, todos mayores)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 0.5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 0,5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 0,5 % de la MS (2,5 % de la ración tal cual con 19,9 % de MS de la fila y ración al 88 % de MS = 0,58 % de la MS) — práctica citada en sau.edu.bd/uploads/pdf/dept/class_lecture/21_2020-09-08_5f578709d57ac.pdf, Alfalfa meal 5 en layers con el remark explícito High fibre only use 2,5 % for layer (se nombran 5 % de ITP como fuente de xantofilas, 20 % con problemas de ITP, 9 % de researchgate 311738435 y 10 % de sciencedirect S0003909826000445, todos mayores); \2')
WHERE id = 'IG-058'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-060 Follaje de yuca tratado: tope 5 % tal cual -> 5 % guardado [citado]
--   Uso: tope 5 % de la MS (5 % de la ración tal cual con 89,6 % de MS de la fila y ración al 88 % de MS =
--   5,09 % de la MS, el convertido no acota y manda el tal cual) — práctica citada en
--   fao.org/4/t0554e/T0554E08.htm, cassava leaf meal 5-10 % en aves, se guarda el piso de la banda
--   publicada (la misma fuente es la que sostiene el bloqueo sanitario de la fila IG-059 por cianuro)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 5 % de la MS (5 % de la ración tal cual con 89,6 % de MS de la fila y ración al 88 % de MS = 5,09 % de la MS, el convertido no acota y manda el tal cual) — práctica citada en fao.org/4/t0554e/T0554E08.htm, cassava leaf meal 5-10 % en aves, se guarda el piso de la banda publicada (la misma fuente es la que sostiene el bloqueo sanitario de la fila IG-059 por cianuro); \2')
WHERE id = 'IG-060'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-061 Hojas de batata frescas: tope 10 % tal cual -> 1,6 % guardado [citado]
--   Uso: tope 1,6 % de la MS (10 % de la ración tal cual con 13 % de MS de la fila y ración al 88 % de MS =
--   1,61 % de la MS) — práctica citada en lrrd.cipav.org.co/lrrd21/12/wude21208.htm, diets containing dried
--   leaves of sweet potato up to 10 % inclusion was similar with the control group, corroborado por
--   Kagya-Agyemang 2008 optimum 10 % (el maestro tiene la hoja FRESCA al 13 % de MS, la conversión recorta
--   el valor guardado)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 1.6,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 1,6 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 1,6 % de la MS (10 % de la ración tal cual con 13 % de MS de la fila y ración al 88 % de MS = 1,61 % de la MS) — práctica citada en lrrd.cipav.org.co/lrrd21/12/wude21208.htm, diets containing dried leaves of sweet potato up to 10 % inclusion was similar with the control group, corroborado por Kagya-Agyemang 2008 optimum 10 % (el maestro tiene la hoja FRESCA al 13 % de MS, la conversión recorta el valor guardado); \2')
WHERE id = 'IG-061'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-062 Botón de oro (Tithonia) fresco: tope 4 % tal cual -> 0,9 % guardado [citado]
--   Uso: tope 0,9 % de la MS (4 % de la ración tal cual con 19,8 % de MS de la fila y ración al 88 % de MS
--   = 0,93 % de la MS) — práctica citada en pmc.ncbi.nlm.nih.gov/articles/PMC4893713/, Tithonia
--   diversifolia en aves (se nombran 5 % de feedipedia.org/node/15645, 15 % de lrrd y 20 % de eurekamag,
--   todos mayores)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 0.9,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 0,9 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 0,9 % de la MS (4 % de la ración tal cual con 19,8 % de MS de la fila y ración al 88 % de MS = 0,93 % de la MS) — práctica citada en pmc.ncbi.nlm.nih.gov/articles/PMC4893713/, Tithonia diversifolia en aves (se nombran 5 % de feedipedia.org/node/15645, 15 % de lrrd y 20 % de eurekamag, todos mayores); \2')
WHERE id = 'IG-062'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-063 Botón de oro (Tithonia) seco: tope 4 % tal cual -> 3,9 % guardado [citado]
--   Uso: tope 3,9 % de la MS (4 % de la ración tal cual con 86,7 % de MS de la fila y ración al 88 % de MS
--   = 3,94 % de la MS) — práctica citada en pmc.ncbi.nlm.nih.gov/articles/PMC4893713/, harina seca de botón
--   de oro, mismo techo de la hoja verde de la misma planta (se nombran 5 % de Feedipedia, 15 % de lrrd y
--   20 % de eurekamag)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 3.9,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 3,9 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 3,9 % de la MS (4 % de la ración tal cual con 86,7 % de MS de la fila y ración al 88 % de MS = 3,94 % de la MS) — práctica citada en pmc.ncbi.nlm.nih.gov/articles/PMC4893713/, harina seca de botón de oro, mismo techo de la hoja verde de la misma planta (se nombran 5 % de Feedipedia, 15 % de lrrd y 20 % de eurekamag); \2')
WHERE id = 'IG-063'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-064 Azolla fresca: tope 5 % tal cual -> 0,3 % guardado [citado]
--   Uso: tope 0,3 % de la MS (5 % de la ración tal cual con 6,7 % de MS de la fila y ración al 88 % de MS =
--   0,40 % de la MS) — práctica citada en
--   www.seraph-technologies.com/blog/azolla-vs-duckweed-protein-content/, azolla por debajo de 15 % en
--   poultry y 5 % en broiler, se guarda el menor de los publicados para ave (se nombran 7,5 % de Seid y la
--   banda 5-10 % de Yuan)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 0.3,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 0,3 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 0,3 % de la MS (5 % de la ración tal cual con 6,7 % de MS de la fila y ración al 88 % de MS = 0,40 % de la MS) — práctica citada en www.seraph-technologies.com/blog/azolla-vs-duckweed-protein-content/, azolla por debajo de 15 % en poultry y 5 % en broiler, se guarda el menor de los publicados para ave (se nombran 7,5 % de Seid y la banda 5-10 % de Yuan); \2')
WHERE id = 'IG-064'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-065 Lenteja de agua fresca: tope 5 % tal cual -> 0,3 % guardado [citado]
--   Uso: tope 0,3 % de la MS (5 % de la ración tal cual con 5,6 % de MS de la fila y ración al 88 % de MS =
--   0,33 % de la MS) — práctica citada en www.cabidigitallibrary.org/doi/full/10.5555/20230185260, lenteja
--   de agua fresca en aves, piso de la banda publicada (se nombra el techo mayor de la misma ficha y el
--   below 15 percent de azolla, producto distinto)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 0.3,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 0,3 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 0,3 % de la MS (5 % de la ración tal cual con 5,6 % de MS de la fila y ración al 88 % de MS = 0,33 % de la MS) — práctica citada en www.cabidigitallibrary.org/doi/full/10.5555/20230185260, lenteja de agua fresca en aves, piso de la banda publicada (se nombra el techo mayor de la misma ficha y el below 15 percent de azolla, producto distinto); \2')
WHERE id = 'IG-065'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-066 Lenteja de agua deshidratada: tope 5 % tal cual -> 4,5 % guardado [citado]
--   Uso: tope 4,5 % de la MS (5 % de la ración tal cual con 80,2 % de MS de la fila y ración al 88 % de MS
--   = 4,58 % de la MS) — práctica citada en www.cabidigitallibrary.org/doi/full/10.5555/20230185260,
--   lenteja de agua deshidratada, mismo techo de la planta fresca (se nombran los niveles mayores de la
--   misma ficha)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 4.5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 4,5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 4,5 % de la MS (5 % de la ración tal cual con 80,2 % de MS de la fila y ración al 88 % de MS = 4,58 % de la MS) — práctica citada en www.cabidigitallibrary.org/doi/full/10.5555/20230185260, lenteja de agua deshidratada, mismo techo de la planta fresca (se nombran los niveles mayores de la misma ficha); \2')
WHERE id = 'IG-066'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-067 Leucaena follaje fresco: tope 7 % tal cual -> 2,4 % guardado [citado]
--   Uso: tope 2,4 % de la MS (7 % de la ración tal cual con 29,9 % de MS de la fila y ración al 88 % de MS
--   = 2,49 % de la MS) — práctica citada en www.lrrd.org/lrrd15/8/muta158.htm, Leucaena leucocephala en
--   aves (se nombran 7 % de De Angelis y 10 % de cjascience.com/index.php/CJAS/article/view/137, y se
--   aplica el menor techo del producto; el bloqueo por mimosina sigue en published_range)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 2.4,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 2,4 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 2,4 % de la MS (7 % de la ración tal cual con 29,9 % de MS de la fila y ración al 88 % de MS = 2,49 % de la MS) — práctica citada en www.lrrd.org/lrrd15/8/muta158.htm, Leucaena leucocephala en aves (se nombran 7 % de De Angelis y 10 % de cjascience.com/index.php/CJAS/article/view/137, y se aplica el menor techo del producto; el bloqueo por mimosina sigue en published_range); \2')
WHERE id = 'IG-067'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-068 Matarratón hojas frescas: tope 5 % tal cual -> 1,5 % guardado [citado]
--   Uso: tope 1,5 % de la MS (5 % de la ración tal cual con 26,3 % de MS de la fila y ración al 88 % de MS
--   = 1,55 % de la MS) — práctica citada en journaljalsi.com/index.php/JALSI/article/view/18, Gliricidia
--   sepium en aves (se nombran 25 % de researchgate 327668202 y 15 % de lrrd, ambos mayores, y el mismo
--   registro documenta toxicidad documentada en la ficha)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 1.5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 1,5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 1,5 % de la MS (5 % de la ración tal cual con 26,3 % de MS de la fila y ración al 88 % de MS = 1,55 % de la MS) — práctica citada en journaljalsi.com/index.php/JALSI/article/view/18, Gliricidia sepium en aves (se nombran 25 % de researchgate 327668202 y 15 % de lrrd, ambos mayores, y el mismo registro documenta toxicidad documentada en la ficha); \2')
WHERE id = 'IG-068'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-069 Nacedero hojas frescas: tope 5 % tal cual -> 1 % guardado [prudencial]
--   Uso: tope 1 % de la MS (5 % de la ración tal cual con 17,5 % de MS de la fila y ración al 88 % de MS =
--   1,04 % de la MS) — práctica citada en fao.org/4/i3273e/i3273e.pdf, nacedero sin techo aviar publicado
--   en el registro (piso de la banda 5-10 %)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 1,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 1 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 1 % de la MS (5 % de la ración tal cual con 17,5 % de MS de la fila y ración al 88 % de MS = 1,04 % de la MS) — práctica citada en fao.org/4/i3273e/i3273e.pdf, nacedero sin techo aviar publicado en el registro (piso de la banda 5-10 %); \2')
WHERE id = 'IG-069'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-070 Ramio hojas frescas: tope 9 % tal cual -> 1,5 % guardado [citado]
--   Uso: tope 1,5 % de la MS (9 % de la ración tal cual con 14 % de MS de la fila y ración al 88 % de MS =
--   1,55 % de la MS) — práctica citada en pmc.ncbi.nlm.nih.gov/articles/PMC8887865/, ramio en ponedoras,
--   niveles ensayados 0/3/6/9 % con la conclusión ramie in a diet of less than 9 % sin impacto negativo (se
--   nombra que el mismo artículo reporta que hasta 9 % redujo energía metabolizable aparente y
--   digestibilidad de MS y materia orgánica, razón por la que se guarda el límite bajo de la conversión a
--   MS)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 1.5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 1,5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 1,5 % de la MS (9 % de la ración tal cual con 14 % de MS de la fila y ración al 88 % de MS = 1,55 % de la MS) — práctica citada en pmc.ncbi.nlm.nih.gov/articles/PMC8887865/, ramio en ponedoras, niveles ensayados 0/3/6/9 % con la conclusión ramie in a diet of less than 9 % sin impacto negativo (se nombra que el mismo artículo reporta que hasta 9 % redujo energía metabolizable aparente y digestibilidad de MS y materia orgánica, razón por la que se guarda el límite bajo de la conversión a MS); \2')
WHERE id = 'IG-070'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-071 Pasto elefante tierno: tope 5 % tal cual -> 5 % guardado [prudencial]
--   Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es
--   convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en
--   fao.org/4/i3273e/i3273e.pdf
UPDATE public.feed_master_items SET
  max_inclusion_pct = 5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en fao.org/4/i3273e/i3273e.pdf; \2')
WHERE id = 'IG-071'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-072 Espinaca de agua hojas frescas: tope 5 % tal cual -> 0,8 % guardado [prudencial]
--   Uso: tope 0,8 % de la MS (5 % de la ración tal cual con 13,6 % de MS de la fila y ración al 88 % de MS
--   = 0,81 % de la MS) — práctica citada en fao.org/4/i3273e/i3273e.pdf
UPDATE public.feed_master_items SET
  max_inclusion_pct = 0.8,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 0,8 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 0,8 % de la MS (5 % de la ración tal cual con 13,6 % de MS de la fila y ración al 88 % de MS = 0,81 % de la MS) — práctica citada en fao.org/4/i3273e/i3273e.pdf; \2')
WHERE id = 'IG-072'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-073 Hojas de remolacha: tope 5 % tal cual -> 1 % guardado [prudencial]
--   Uso: tope 1 % de la MS (5 % de la ración tal cual con 17,9 % de MS de la fila y ración al 88 % de MS =
--   1,06 % de la MS) — práctica citada en fao.org/4/i3273e/i3273e.pdf
UPDATE public.feed_master_items SET
  max_inclusion_pct = 1,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 1 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 1 % de la MS (5 % de la ración tal cual con 17,9 % de MS de la fila y ración al 88 % de MS = 1,06 % de la MS) — práctica citada en fao.org/4/i3273e/i3273e.pdf; \2')
WHERE id = 'IG-073'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-074 Hojas de zanahoria: tope 5 % tal cual -> 0,9 % guardado [prudencial]
--   Uso: tope 0,9 % de la MS (5 % de la ración tal cual con 16,4 % de MS de la fila y ración al 88 % de MS
--   = 0,97 % de la MS) — práctica citada en fao.org/4/i3273e/i3273e.pdf
UPDATE public.feed_master_items SET
  max_inclusion_pct = 0.9,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 0,9 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 0,9 % de la MS (5 % de la ración tal cual con 16,4 % de MS de la fila y ración al 88 % de MS = 0,97 % de la MS) — práctica citada en fao.org/4/i3273e/i3273e.pdf; \2')
WHERE id = 'IG-074'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-075 Hojas de acelga: tope 5 % tal cual -> 5 % guardado [prudencial]
--   Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es
--   convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en
--   fao.org/4/i3273e/i3273e.pdf
UPDATE public.feed_master_items SET
  max_inclusion_pct = 5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en fao.org/4/i3273e/i3273e.pdf; \2')
WHERE id = 'IG-075'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-076 Espinaca común: tope 5 % tal cual -> 5 % guardado [prudencial]
--   Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es
--   convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en
--   fao.org/4/i3273e/i3273e.pdf
UPDATE public.feed_master_items SET
  max_inclusion_pct = 5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en fao.org/4/i3273e/i3273e.pdf; \2')
WHERE id = 'IG-076'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-077 Lechuga romana: tope 5 % tal cual -> 5 % guardado [prudencial]
--   Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es
--   convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en
--   fao.org/4/i3273e/i3273e.pdf
UPDATE public.feed_master_items SET
  max_inclusion_pct = 5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en fao.org/4/i3273e/i3273e.pdf; \2')
WHERE id = 'IG-077'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-078 Repollo verde hojas: tope 5 % tal cual -> 0,5 % guardado [prudencial]
--   Uso: tope 0,5 % de la MS (5 % de la ración tal cual con 10 % de MS de la fila y ración al 88 % de MS =
--   0,59 % de la MS) — práctica citada en fao.org/4/i3273e/i3273e.pdf
UPDATE public.feed_master_items SET
  max_inclusion_pct = 0.5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 0,5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 0,5 % de la MS (5 % de la ración tal cual con 10 % de MS de la fila y ración al 88 % de MS = 0,59 % de la MS) — práctica citada en fao.org/4/i3273e/i3273e.pdf; \2')
WHERE id = 'IG-078'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-079 Col rizada / kale: tope 5 % tal cual -> 5 % guardado [prudencial]
--   Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es
--   convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en
--   fao.org/4/i3273e/i3273e.pdf
UPDATE public.feed_master_items SET
  max_inclusion_pct = 5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en fao.org/4/i3273e/i3273e.pdf; \2')
WHERE id = 'IG-079'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-080 Hojas de brócoli: tope 5 % tal cual -> 5 % guardado [prudencial]
--   Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es
--   convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en
--   fao.org/4/i3273e/i3273e.pdf
UPDATE public.feed_master_items SET
  max_inclusion_pct = 5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en fao.org/4/i3273e/i3273e.pdf; \2')
WHERE id = 'IG-080'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-081 Hojas de coliflor: tope 5 % tal cual -> 0,7 % guardado [prudencial]
--   Uso: tope 0,7 % de la MS (5 % de la ración tal cual con 13 % de MS de la fila y ración al 88 % de MS =
--   0,77 % de la MS) — práctica citada en fao.org/4/i3273e/i3273e.pdf
UPDATE public.feed_master_items SET
  max_inclusion_pct = 0.7,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 0,7 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 0,7 % de la MS (5 % de la ración tal cual con 13 % de MS de la fila y ración al 88 % de MS = 0,77 % de la MS) — práctica citada en fao.org/4/i3273e/i3273e.pdf; \2')
WHERE id = 'IG-081'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-082 Ahuyama / calabaza pulpa fresca: tope 5 % tal cual -> 0,4 % guardado [prudencial]
--   Uso: tope 0,4 % de la MS (5 % de la ración tal cual con 7,6 % de MS de la fila y ración al 88 % de MS =
--   0,45 % de la MS) — práctica citada en fao.org/4/i3273e/i3273e.pdf
UPDATE public.feed_master_items SET
  max_inclusion_pct = 0.4,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 0,4 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 0,4 % de la MS (5 % de la ración tal cual con 7,6 % de MS de la fila y ración al 88 % de MS = 0,45 % de la MS) — práctica citada en fao.org/4/i3273e/i3273e.pdf; \2')
WHERE id = 'IG-082'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-083 Subproducto de cosecha de calabaza: tope 5 % tal cual -> 0,8 % guardado [prudencial]
--   Uso: tope 0,8 % de la MS (5 % de la ración tal cual con 14 % de MS de la fila y ración al 88 % de MS =
--   0,83 % de la MS) — práctica citada en fao.org/4/i3273e/i3273e.pdf
UPDATE public.feed_master_items SET
  max_inclusion_pct = 0.8,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 0,8 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 0,8 % de la MS (5 % de la ración tal cual con 14 % de MS de la fila y ración al 88 % de MS = 0,83 % de la MS) — práctica citada en fao.org/4/i3273e/i3273e.pdf; \2')
WHERE id = 'IG-083'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-084 Calabacín / zucchini: tope 5 % tal cual -> 5 % guardado [prudencial]
--   Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es
--   convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en
--   fao.org/4/i3273e/i3273e.pdf
UPDATE public.feed_master_items SET
  max_inclusion_pct = 5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en fao.org/4/i3273e/i3273e.pdf; \2')
WHERE id = 'IG-084'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-085 Pepino cohombro: tope 5 % tal cual -> 5 % guardado [prudencial]
--   Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es
--   convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en
--   fao.org/4/i3273e/i3273e.pdf
UPDATE public.feed_master_items SET
  max_inclusion_pct = 5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en fao.org/4/i3273e/i3273e.pdf; \2')
WHERE id = 'IG-085'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-086 Tomate rojo maduro: tope 5 % tal cual -> 0,4 % guardado [prudencial]
--   Uso: tope 0,4 % de la MS (5 % de la ración tal cual con 7,3 % de MS de la fila y ración al 88 % de MS =
--   0,43 % de la MS) — práctica citada en fao.org/4/i3273e/i3273e.pdf
UPDATE public.feed_master_items SET
  max_inclusion_pct = 0.4,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 0,4 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 0,4 % de la MS (5 % de la ración tal cual con 7,3 % de MS de la fila y ración al 88 % de MS = 0,43 % de la MS) — práctica citada en fao.org/4/i3273e/i3273e.pdf; \2')
WHERE id = 'IG-086'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-088 Pimentón rojo maduro: tope 5 % tal cual -> 5 % guardado [prudencial]
--   Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es
--   convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en
--   fao.org/4/i3273e/i3273e.pdf
UPDATE public.feed_master_items SET
  max_inclusion_pct = 5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en fao.org/4/i3273e/i3273e.pdf; \2')
WHERE id = 'IG-088'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-089 Brócoli inflorescencia: tope 5 % tal cual -> 5 % guardado [prudencial]
--   Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es
--   convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en
--   fao.org/4/i3273e/i3273e.pdf
UPDATE public.feed_master_items SET
  max_inclusion_pct = 5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en fao.org/4/i3273e/i3273e.pdf; \2')
WHERE id = 'IG-089'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-090 Coliflor inflorescencia: tope 5 % tal cual -> 5 % guardado [prudencial]
--   Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es
--   convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en
--   fao.org/4/i3273e/i3273e.pdf
UPDATE public.feed_master_items SET
  max_inclusion_pct = 5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en fao.org/4/i3273e/i3273e.pdf; \2')
WHERE id = 'IG-090'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-091 Habichuela tierna cocida: tope 5 % tal cual -> 5 % guardado [prudencial]
--   Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es
--   convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en
--   fao.org/4/i3273e/i3273e.pdf
UPDATE public.feed_master_items SET
  max_inclusion_pct = 5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en fao.org/4/i3273e/i3273e.pdf; \2')
WHERE id = 'IG-091'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-092 Apio tallos frescos: tope 5 % tal cual -> 5 % guardado [prudencial]
--   Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es
--   convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en
--   fao.org/4/i3273e/i3273e.pdf
UPDATE public.feed_master_items SET
  max_inclusion_pct = 5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en fao.org/4/i3273e/i3273e.pdf; \2')
WHERE id = 'IG-092'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-093 Cilantro hojas: tope 5 % tal cual -> 5 % guardado [prudencial]
--   Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es
--   convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en
--   fao.org/4/i3273e/i3273e.pdf
UPDATE public.feed_master_items SET
  max_inclusion_pct = 5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en fao.org/4/i3273e/i3273e.pdf; \2')
WHERE id = 'IG-093'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-094 Albahaca hojas: tope 5 % tal cual -> 5 % guardado [prudencial]
--   Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es
--   convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en
--   fao.org/4/i3273e/i3273e.pdf
UPDATE public.feed_master_items SET
  max_inclusion_pct = 5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en fao.org/4/i3273e/i3273e.pdf; \2')
WHERE id = 'IG-094'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-095 Remolacha de mesa raíz fresca: tope 2 % tal cual -> 0,3 % guardado [citado]
--   Uso: tope 0,3 % de la MS (2 % de la ración tal cual con 16,1 % de MS de la fila y ración al 88 % de MS
--   = 0,37 % de la MS) — práctica citada en pmc.ncbi.nlm.nih.gov/articles/PMC12962069/, remolacha de mesa
--   deshidratada en aves, techo de la banda 0,2-2 % (la misma fuente es la que el registro usa para
--   discriminar variedad forrajera contra de mesa)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 0.3,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 0,3 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 0,3 % de la MS (2 % de la ración tal cual con 16,1 % de MS de la fila y ración al 88 % de MS = 0,37 % de la MS) — práctica citada en pmc.ncbi.nlm.nih.gov/articles/PMC12962069/, remolacha de mesa deshidratada en aves, techo de la banda 0,2-2 % (la misma fuente es la que el registro usa para discriminar variedad forrajera contra de mesa); \2')
WHERE id = 'IG-095'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-096 Ají picante: tope 5 % tal cual -> 5 % guardado [prudencial]
--   Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es
--   convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en
--   fao.org/4/i3273e/i3273e.pdf
UPDATE public.feed_master_items SET
  max_inclusion_pct = 5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en fao.org/4/i3273e/i3273e.pdf; \2')
WHERE id = 'IG-096'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-097 Rábano raíz fresca: tope 5 % tal cual -> 5 % guardado [prudencial]
--   Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es
--   convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en
--   fao.org/4/i3273e/i3273e.pdf
UPDATE public.feed_master_items SET
  max_inclusion_pct = 5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en fao.org/4/i3273e/i3273e.pdf; \2')
WHERE id = 'IG-097'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-098 Banano maduro entero: tope 5 % tal cual -> 1,2 % guardado [prudencial]
--   Uso: tope 1,2 % de la MS (5 % de la ración tal cual con 21,9 % de MS de la fila y ración al 88 % de MS
--   = 1,29 % de la MS) — práctica citada en fao.org/4/i3273e/i3273e.pdf, banano entero, piso de la banda
--   5-10 % de residuos frutales (se nombra el 15 % de Fanimo, que es de CÁSCARA de plátano y no de la fruta
--   entera de esta fila)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 1.2,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 1,2 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 1,2 % de la MS (5 % de la ración tal cual con 21,9 % de MS de la fila y ración al 88 % de MS = 1,29 % de la MS) — práctica citada en fao.org/4/i3273e/i3273e.pdf, banano entero, piso de la banda 5-10 % de residuos frutales (se nombra el 15 % de Fanimo, que es de CÁSCARA de plátano y no de la fruta entera de esta fila); \2')
WHERE id = 'IG-098'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-099 Banano maduro sin cáscara: tope 5 % tal cual -> 1,7 % guardado [prudencial]
--   Uso: tope 1,7 % de la MS (5 % de la ración tal cual con 30,5 % de MS de la fila y ración al 88 % de MS
--   = 1,79 % de la MS) — práctica citada en fao.org/4/i3273e/i3273e.pdf
UPDATE public.feed_master_items SET
  max_inclusion_pct = 1.7,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 1,7 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 1,7 % de la MS (5 % de la ración tal cual con 30,5 % de MS de la fila y ración al 88 % de MS = 1,79 % de la MS) — práctica citada en fao.org/4/i3273e/i3273e.pdf; \2')
WHERE id = 'IG-099'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-100 Papaya madura: tope 5 % tal cual -> 0,4 % guardado [prudencial]
--   Uso: tope 0,4 % de la MS (5 % de la ración tal cual con 8,2 % de MS de la fila y ración al 88 % de MS =
--   0,49 % de la MS) — práctica citada en fao.org/4/i3273e/i3273e.pdf
UPDATE public.feed_master_items SET
  max_inclusion_pct = 0.4,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 0,4 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 0,4 % de la MS (5 % de la ración tal cual con 8,2 % de MS de la fila y ración al 88 % de MS = 0,49 % de la MS) — práctica citada en fao.org/4/i3273e/i3273e.pdf; \2')
WHERE id = 'IG-100'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-101 Mango maduro: tope 5 % tal cual -> 1 % guardado [prudencial]
--   Uso: tope 1 % de la MS (5 % de la ración tal cual con 17,5 % de MS de la fila y ración al 88 % de MS =
--   1,04 % de la MS) — práctica citada en fao.org/4/i3273e/i3273e.pdf
UPDATE public.feed_master_items SET
  max_inclusion_pct = 1,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 1 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 1 % de la MS (5 % de la ración tal cual con 17,5 % de MS de la fila y ración al 88 % de MS = 1,04 % de la MS) — práctica citada en fao.org/4/i3273e/i3273e.pdf; \2')
WHERE id = 'IG-101'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-102 Guayaba madura: tope 5 % tal cual -> 1,1 % guardado [prudencial]
--   Uso: tope 1,1 % de la MS (5 % de la ración tal cual con 18,6 % de MS de la fila y ración al 88 % de MS
--   = 1,10 % de la MS) — práctica citada en fao.org/4/i3273e/i3273e.pdf
UPDATE public.feed_master_items SET
  max_inclusion_pct = 1.1,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 1,1 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 1,1 % de la MS (5 % de la ración tal cual con 18,6 % de MS de la fila y ración al 88 % de MS = 1,10 % de la MS) — práctica citada en fao.org/4/i3273e/i3273e.pdf; \2')
WHERE id = 'IG-102'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-103 Sandía pulpa fresca: tope 5 % tal cual -> 5 % guardado [prudencial]
--   Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es
--   convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en
--   fao.org/4/i3273e/i3273e.pdf
UPDATE public.feed_master_items SET
  max_inclusion_pct = 5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en fao.org/4/i3273e/i3273e.pdf; \2')
WHERE id = 'IG-103'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-104 Melón pulpa: tope 5 % tal cual -> 5 % guardado [prudencial]
--   Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es
--   convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en
--   fao.org/4/i3273e/i3273e.pdf
UPDATE public.feed_master_items SET
  max_inclusion_pct = 5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en fao.org/4/i3273e/i3273e.pdf; \2')
WHERE id = 'IG-104'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-105 Piña pulpa fresca: tope 5 % tal cual -> 5 % guardado [prudencial]
--   Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es
--   convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en
--   fao.org/4/i3273e/i3273e.pdf
UPDATE public.feed_master_items SET
  max_inclusion_pct = 5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en fao.org/4/i3273e/i3273e.pdf; \2')
WHERE id = 'IG-105'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-106 Aguacate cáscara, pepa y hojas: tope 5 % tal cual -> 5 % guardado [prudencial]
--   Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es
--   convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en
--   fao.org/4/i3273e/i3273e.pdf, aguacate (se nombra la restricción de saponinas y taninos de
--   article.scholarena.com y nutrinews.com/en/fruit-processing-waste-finds-new-value-in-broiler-feed/, que
--   no publican techo numérico aviar)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en fao.org/4/i3273e/i3273e.pdf, aguacate (se nombra la restricción de saponinas y taninos de article.scholarena.com y nutrinews.com/en/fruit-processing-waste-finds-new-value-in-broiler-feed/, que no publican techo numérico aviar); \2')
WHERE id = 'IG-106'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-107 Descarte limpio de hortalizas segregado: tope 5 % tal cual -> 5 % guardado [prudencial]
--   Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es
--   convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en
--   fao.org/4/i3273e/i3273e.pdf
UPDATE public.feed_master_items SET
  max_inclusion_pct = 5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en fao.org/4/i3273e/i3273e.pdf; \2')
WHERE id = 'IG-107'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-108 Restos alimentarios aptos sin sal: tope 5 % tal cual -> 5 % guardado [citado]
--   Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es
--   convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en
--   www.researchgate.net/publication/395343356_Kitchen_Waste_A_Sustainable_Approach_for_Backyard_Poultry_Farming,
--   restos aptos en aves de tras patio (se nombran y descartan 30 % de la misma ficha y 75 % de Bughio, y
--   el piso de la banda FAO 5-10 % coincide)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 5,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 5 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en www.researchgate.net/publication/395343356_Kitchen_Waste_A_Sustainable_Approach_for_Backyard_Poultry_Farming, restos aptos en aves de tras patio (se nombran y descartan 30 % de la misma ficha y 75 % de Bughio, y el piso de la banda FAO 5-10 % coincide); \2')
WHERE id = 'IG-108'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-111 Fracciones de germinación / raíz de bandeja: tope 23 % tal cual -> 23 % guardado [citado]
--   Uso: tope 23 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es
--   convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en
--   forageresearch.in/wp-content/uploads/2020/07/98-100.pdf, fracciones de germinación y raíz de bandeja,
--   mismo producto y fuente del germinado (se nombran los niveles mayores citados en ella)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 23,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 23 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 23 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en forageresearch.in/wp-content/uploads/2020/07/98-100.pdf, fracciones de germinación y raíz de bandeja, mismo producto y fuente del germinado (se nombran los niveles mayores citados en ella); \2')
WHERE id = 'IG-111'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-112 Pulpa de tomate deshidratada: tope 10 % tal cual -> 10 % guardado [citado]
--   Uso: tope 10 % de la MS (10 % de la ración tal cual con 92,7 % de MS de la fila y ración al 88 % de MS
--   = 10,48 % de la MS, el convertido no acota y manda el tal cual) — práctica citada en
--   www.lrrd.org/lrrd34/1/3405shalu.html, Shalu et al. 2022 en ponedoras, cita dentro de la fuente los
--   niveles de harina de pomace sin efecto (Nobakht y Safamehr 10 %, Dotas 12 %, Mansoori 10-15 %,
--   Gregoriades 15 %, Salajegheh 19 %) y se guarda el mínimo (se nombra el 19,5 % de la propia conclusión,
--   que es de tomato waste meal y no de pulpa deshidratada, y coincide con el techo de la banda FAO 5-10 %)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 10,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 10 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 10 % de la MS (10 % de la ración tal cual con 92,7 % de MS de la fila y ración al 88 % de MS = 10,48 % de la MS, el convertido no acota y manda el tal cual) — práctica citada en www.lrrd.org/lrrd34/1/3405shalu.html, Shalu et al. 2022 en ponedoras, cita dentro de la fuente los niveles de harina de pomace sin efecto (Nobakht y Safamehr 10 %, Dotas 12 %, Mansoori 10-15 %, Gregoriades 15 %, Salajegheh 19 %) y se guarda el mínimo (se nombra el 19,5 % de la propia conclusión, que es de tomato waste meal y no de pulpa deshidratada, y coincide con el techo de la banda FAO 5-10 %); \2')
WHERE id = 'IG-112'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-118 Premezcla vitamínico-mineral para ponedoras: tope 0,25 % tal cual -> 0,25 % guardado [citado]
--   Uso: tope 0,25 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es
--   convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en
--   asp-inc.com/products/documents/prodinfo/p/poulscie.pdf, datasheet de fabricante, Mix at the rate of 5
--   pounds per ton of finished feed (se nombran y descartan el 1,0 % del extremo alto de la banda
--   vitamínico-mineral y la dilución 1:100 de viwors.com/products/poultry-premix)
UPDATE public.feed_master_items SET
  max_inclusion_pct = 0.25,
  published_range = CASE WHEN published_range IS NULL THEN published_range
    ELSE published_range || ' → tope 0,25 %' END,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: tope 0,25 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en asp-inc.com/products/documents/prodinfo/p/poulscie.pdf, datasheet de fabricante, Mix at the rate of 5 pounds per ton of finished feed (se nombran y descartan el 1,0 % del extremo alto de la banda vitamínico-mineral y la dilución 1:100 de viwors.com/products/poultry-premix); \2')
WHERE id = 'IG-118'
  AND max_inclusion_pct IS NULL
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-027 Soya cruda sin tratamiento: tope sin valor (fila no es ingrediente) -> null [nulo]
--   Uso: sin tope numérico — es una condición de proceso (soya cruda sin tostar, tripsin inhibidor activo)
--   y no un ingrediente, el techo del ingrediente sí curado está en IG-026
UPDATE public.feed_master_items SET
  max_inclusion_pct = NULL,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: sin tope numérico — es una condición de proceso (soya cruda sin tostar, tripsin inhibidor activo) y no un ingrediente, el techo del ingrediente sí curado está en IG-026; \2')
WHERE id = 'IG-027'
  AND field_verdict !~ '(^|; )Uso:'
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-036 Yuca raíz fresca sin tratar: tope sin valor (fila no es ingrediente) -> null [nulo]
--   Uso: sin tope numérico — es una condición de proceso (yuca sin tratar, riesgo de cianuro) y no un
--   ingrediente, el techo del ingrediente sí curado está en IG-035
UPDATE public.feed_master_items SET
  max_inclusion_pct = NULL,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: sin tope numérico — es una condición de proceso (yuca sin tratar, riesgo de cianuro) y no un ingrediente, el techo del ingrediente sí curado está en IG-035; \2')
WHERE id = 'IG-036'
  AND field_verdict !~ '(^|; )Uso:'
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-037 Yuca tubérculo fresco - referencia SIN habilitar: tope sin valor (fila no es ingrediente) -> null [nulo]
--   Uso: sin tope numérico — es una fila de referencia marcada SIN habilitar, no entra a la fórmula, el
--   techo del ingrediente sí curado está en IG-035
UPDATE public.feed_master_items SET
  max_inclusion_pct = NULL,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: sin tope numérico — es una fila de referencia marcada SIN habilitar, no entra a la fórmula, el techo del ingrediente sí curado está en IG-035; \2')
WHERE id = 'IG-037'
  AND field_verdict !~ '(^|; )Uso:'
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-046 Papa cruda verde o brotada: tope sin valor (fila no es ingrediente) -> null [nulo]
--   Uso: sin tope numérico — es una condición sanitaria (papa verde o brotada, solanina) y no un
--   ingrediente, el techo del ingrediente sí curado está en IG-045
UPDATE public.feed_master_items SET
  max_inclusion_pct = NULL,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: sin tope numérico — es una condición sanitaria (papa verde o brotada, solanina) y no un ingrediente, el techo del ingrediente sí curado está en IG-045; \2')
WHERE id = 'IG-046'
  AND field_verdict !~ '(^|; )Uso:'
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-059 Follaje de yuca fresco SIN tratar: tope sin valor (fila no es ingrediente) -> null [nulo]
--   Uso: sin tope numérico — es una condición de proceso (follaje de yuca sin tratar) y no un ingrediente,
--   el techo del ingrediente sí curado está en IG-060
UPDATE public.feed_master_items SET
  max_inclusion_pct = NULL,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: sin tope numérico — es una condición de proceso (follaje de yuca sin tratar) y no un ingrediente, el techo del ingrediente sí curado está en IG-060; \2')
WHERE id = 'IG-059'
  AND field_verdict !~ '(^|; )Uso:'
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-087 Tomate verde / tallos y hojas: tope sin valor (fila no es ingrediente) -> null [nulo]
--   Uso: sin tope numérico — es una condición sanitaria (tomate verde, tallos y hojas con glicoalcaloides)
--   y no un ingrediente, el techo del ingrediente sí curado está en IG-086
UPDATE public.feed_master_items SET
  max_inclusion_pct = NULL,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: sin tope numérico — es una condición sanitaria (tomate verde, tallos y hojas con glicoalcaloides) y no un ingrediente, el techo del ingrediente sí curado está en IG-086; \2')
WHERE id = 'IG-087'
  AND field_verdict !~ '(^|; )Uso:'
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-109 Restos de cocina salados/condimentados: tope sin valor (fila no es ingrediente) -> null [nulo]
--   Uso: sin tope numérico — es una condición de proceso (restos salados o condimentados) y no un
--   ingrediente, el techo del ingrediente sí curado está en IG-108
UPDATE public.feed_master_items SET
  max_inclusion_pct = NULL,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: sin tope numérico — es una condición de proceso (restos salados o condimentados) y no un ingrediente, el techo del ingrediente sí curado está en IG-108; \2')
WHERE id = 'IG-109'
  AND field_verdict !~ '(^|; )Uso:'
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-110 Alimento con moho o en fermentación no controlada: tope sin valor (fila no es ingrediente) -> null [nulo]
--   Uso: sin tope numérico — es una condición sanitaria (moho o fermentación no controlada), aplica a
--   cualquier fila y no se dosifica
UPDATE public.feed_master_items SET
  max_inclusion_pct = NULL,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: sin tope numérico — es una condición sanitaria (moho o fermentación no controlada), aplica a cualquier fila y no se dosifica; \2')
WHERE id = 'IG-110'
  AND field_verdict !~ '(^|; )Uso:'
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';
--> statement-breakpoint
-- IG-113 Fruto de cacao/chocolate/café: tope sin valor (fila no es ingrediente) -> null [nulo]
--   Uso: sin tope numérico — es una condición sanitaria (cacao, chocolate y café por teobromina y cafeína)
--   y no se dosifica
UPDATE public.feed_master_items SET
  max_inclusion_pct = NULL,
  field_verdict = regexp_replace(field_verdict, '(^|; )(Lis:|Met\+Cys:)',
    '\1Uso: sin tope numérico — es una condición sanitaria (cacao, chocolate y café por teobromina y cafeína) y no se dosifica; \2')
WHERE id = 'IG-113'
  AND field_verdict !~ '(^|; )Uso:'
  AND field_verdict ~ '(^|; )(Lis:|Met\+Cys:)';

--> statement-breakpoint
-- ============================ PARTE 2 — lisina y Met+Cys digestibles ============================
--
-- La primera corrida de esta parte escribió el patrón «no_generalizable (...) » sin permitir el
-- espacio que en el maestro separa la marca de su paréntesis, así que en las instancias donde ya
-- había corrido quedó la cláusula nueva seguida del paréntesis viejo: dos paréntesis adosados y el
-- dato curado del hueco fuera de la cláusula. Las sentencias de restitución devuelven cada una de
-- esas cláusulas a la forma del respaldo y liberan la columna para que la sentencia corregida la
-- reescriba una sola vez; sobre una instancia limpia no encuentran nada y no hacen nada. Las
-- cláusulas nuevas incorporan la cifra que traía el hueco (los gramos por 16 g N, el porcentaje
-- total de proteína), de modo que restituir no borra información curada.

-- IG-006 Larvas BSF frescas Lis: restituye la cláusula del respaldo, dejada doble por la primera corrida
--   forma original: Lis: no_generalizable (6-8 % de la proteina, total, sin digestibilidad aviar)
UPDATE public.feed_master_items SET
  lysine_dig_dm_pct = NULL,
  field_verdict = regexp_replace(field_verdict, '(^|; )Lis: [^;]*',
    '\1Lis: no_generalizable (6-8 % de la proteina, total, sin digestibilidad aviar)')
WHERE id = 'IG-006'
  AND field_verdict ~ 'Lis: [^;]*\) \(';
--> statement-breakpoint
-- IG-010 Gusano de harina Tenebrio fresco Lis: restituye la cláusula del respaldo, dejada doble por la primera corrida
--   forma original: Lis: no_generalizable (5,5 g/16 g N total)
UPDATE public.feed_master_items SET
  lysine_dig_dm_pct = NULL,
  field_verdict = regexp_replace(field_verdict, '(^|; )Lis: [^;]*',
    '\1Lis: no_generalizable (5,5 g/16 g N total)')
WHERE id = 'IG-010'
  AND field_verdict ~ 'Lis: [^;]*\) \(';
--> statement-breakpoint
-- IG-010 Gusano de harina Tenebrio fresco Met+Cys: restituye la cláusula del respaldo, dejada doble por la primera corrida
--   forma original: Met+Cys: no_generalizable (2,4 g/16 g N total)
UPDATE public.feed_master_items SET
  met_cys_dig_dm_pct = NULL,
  field_verdict = regexp_replace(field_verdict, '(^|; )Met\+Cys: [^;]*',
    '\1Met+Cys: no_generalizable (2,4 g/16 g N total)')
WHERE id = 'IG-010'
  AND field_verdict ~ 'Met\+Cys: [^;]*\) \(';
--> statement-breakpoint
-- IG-011 Gusano de harina Tenebrio deshidratado Met+Cys: restituye la cláusula del respaldo, dejada doble por la primera corrida
--   forma original: Met+Cys: no_generalizable (la ficha agrega cistina con media 33,4 g/kg MS, desviación 25,2 y rango 3,5-87, n 19)
UPDATE public.feed_master_items SET
  met_cys_dig_dm_pct = NULL,
  field_verdict = regexp_replace(field_verdict, '(^|; )Met\+Cys: [^;]*',
    '\1Met+Cys: no_generalizable (la ficha agrega cistina con media 33,4 g/kg MS, desviación 25,2 y rango 3,5-87, n 19)')
WHERE id = 'IG-011'
  AND field_verdict ~ 'Met\+Cys: [^;]*\) \(';
--> statement-breakpoint
-- IG-013 Harina de lombriz deshidratada Lis: restituye la cláusula del respaldo, dejada doble por la primera corrida
--   forma original: Lis: no_generalizable (7,0 g/16 g N total)
UPDATE public.feed_master_items SET
  field_verdict = regexp_replace(field_verdict, '(^|; )Lis: [^;]*',
    '\1Lis: no_generalizable (7,0 g/16 g N total)')
WHERE id = 'IG-013'
  AND field_verdict ~ 'Lis: [^;]*\) \(';
--> statement-breakpoint
-- IG-014 Grillos enteros secos Lis: restituye la cláusula del respaldo, dejada doble por la primera corrida
--   forma original: Lis: no_generalizable (5,4 % de la proteina, total)
UPDATE public.feed_master_items SET
  field_verdict = regexp_replace(field_verdict, '(^|; )Lis: [^;]*',
    '\1Lis: no_generalizable (5,4 % de la proteina, total)')
WHERE id = 'IG-014'
  AND field_verdict ~ 'Lis: [^;]*\) \(';

--> statement-breakpoint
-- IG-006 Larvas BSF frescas Lis: valor 2,31 % de la MS
--    tabla SID aviar (23,2 g/kg MS digestible = 25,5 g/kg MS de lisina total x 90,8 % de digestibilidad
--   ileal estandarizada, las dos cifras de la misma columna de la tabla, el hueco anterior traía 6-8 %
--   de la proteina total sin digestibilidad aviar y la fuente ya la publica)
UPDATE public.feed_master_items SET
  lysine_dig_dm_pct = 2.31,
  field_verdict = regexp_replace(field_verdict, '(^|; )Lis: *no_generalizable *(\([^)]*\))?',
    '\1Lis: tabla SID aviar (23,2 g/kg MS digestible = 25,5 g/kg MS de lisina total x 90,8 % de digestibilidad ileal estandarizada, las dos cifras de la misma columna de la tabla, el hueco anterior traía 6-8 % de la proteina total sin digestibilidad aviar y la fuente ya la publica)'),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"lysine": "mdpi.com/2076-2615/16/3/461 (doi 10.3390/ani16030461, Animals 16(3):461, tabla de perfil g/kg MS y tabla de SID ileal estandarizada de Black Soldier Fly Larvae)"}'::jsonb
WHERE id = 'IG-006'
  AND field_verdict ~ '(^|; )Lis: *no_generalizable'
  AND lysine_dig_dm_pct IS NULL;
--> statement-breakpoint
-- IG-006 Larvas BSF frescas Met+Cys: valor 0,67 % de la MS
--    tabla SID aviar (6,7 g/kg MS digestible = metionina 6,4 x 90,4 % = 5,79 + cistina 1,1 x 83,6 % =
--   0,92, mismos bloques de tabla)
UPDATE public.feed_master_items SET
  met_cys_dig_dm_pct = 0.67,
  field_verdict = regexp_replace(field_verdict, '(^|; )Met\+Cys: *no_generalizable *(\([^)]*\))?',
    '\1Met+Cys: tabla SID aviar (6,7 g/kg MS digestible = metionina 6,4 x 90,4 % = 5,79 + cistina 1,1 x 83,6 % = 0,92, mismos bloques de tabla)'),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"met_cys": "mdpi.com/2076-2615/16/3/461 (doi 10.3390/ani16030461, Animals 16(3):461, tabla de perfil g/kg MS y tabla de SID ileal estandarizada de Black Soldier Fly Larvae)"}'::jsonb
WHERE id = 'IG-006'
  AND field_verdict ~ '(^|; )Met\+Cys: *no_generalizable'
  AND met_cys_dig_dm_pct IS NULL;
--> statement-breakpoint
-- IG-010 Gusano de harina Tenebrio fresco Lis: valor 2,52 % de la MS
--    proxy de razon (la tabla SID de Tenebrio da 35,6 g de lisina digestible por 755 g de proteina,
--   razon minima 0,0472 g/g entre las cuatro variantes de larva, x PB 53,5 % MS de la fila = 25,2 g/kg
--   MS, la razon se transfiere porque la misma fuente afirma que las concentraciones relativas a la
--   proteina fueron similares entre las variantes, el hueco traía 5,5 g por 16 g N de lisina total)
UPDATE public.feed_master_items SET
  lysine_dig_dm_pct = 2.52,
  field_verdict = regexp_replace(field_verdict, '(^|; )Lis: *no_generalizable *(\([^)]*\))?',
    '\1Lis: proxy de razon (la tabla SID de Tenebrio da 35,6 g de lisina digestible por 755 g de proteina, razon minima 0,0472 g/g entre las cuatro variantes de larva, x PB 53,5 % MS de la fila = 25,2 g/kg MS, la razon se transfiere porque la misma fuente afirma que las concentraciones relativas a la proteina fueron similares entre las variantes, el hueco traía 5,5 g por 16 g N de lisina total)'),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"lysine": "doi.org/10.1002/jsfa.70196 (J. Sci. Food Agric., tablas digestible amino acids and crude fat of Tenebrio molitor variants g/kg DM, L60/L80/L100/L120/P125)"}'::jsonb
WHERE id = 'IG-010'
  AND field_verdict ~ '(^|; )Lis: *no_generalizable'
  AND lysine_dig_dm_pct IS NULL;
--> statement-breakpoint
-- IG-010 Gusano de harina Tenebrio fresco Met+Cys: valor 0,97 % de la MS
--    proxy de razon (13,9 g de Met+Cys digestible por 760 g de proteina = 0,0183 g/g, x PB 53,5 % MS de
--   la fila = 9,7 g/kg MS, el hueco traía 2,4 g por 16 g N de Met+Cys total)
UPDATE public.feed_master_items SET
  met_cys_dig_dm_pct = 0.97,
  field_verdict = regexp_replace(field_verdict, '(^|; )Met\+Cys: *no_generalizable *(\([^)]*\))?',
    '\1Met+Cys: proxy de razon (13,9 g de Met+Cys digestible por 760 g de proteina = 0,0183 g/g, x PB 53,5 % MS de la fila = 9,7 g/kg MS, el hueco traía 2,4 g por 16 g N de Met+Cys total)'),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"met_cys": "doi.org/10.1002/jsfa.70196 (J. Sci. Food Agric., tablas digestible amino acids and crude fat of Tenebrio molitor variants g/kg DM, L60/L80/L100/L120/P125)"}'::jsonb
WHERE id = 'IG-010'
  AND field_verdict ~ '(^|; )Met\+Cys: *no_generalizable'
  AND met_cys_dig_dm_pct IS NULL;
--> statement-breakpoint
-- IG-011 Gusano de harina Tenebrio deshidratado Met+Cys: valor 0,92 % de la MS
--    proxy de razon (0,0183 g de Met+Cys digestible por g de proteina de la tabla SID de Tenebrio x PB
--   50,4 % MS de la fila = 9,2 g/kg MS, el motivo del hueco sigue vigente: la ficha de la fila agrega
--   cistina con media 33,4 g/kg MS, desviación típica 25,2 y rango 3,5-87 en n 19)
UPDATE public.feed_master_items SET
  met_cys_dig_dm_pct = 0.92,
  field_verdict = regexp_replace(field_verdict, '(^|; )Met\+Cys: *no_generalizable *(\([^)]*\))?',
    '\1Met+Cys: proxy de razon (0,0183 g de Met+Cys digestible por g de proteina de la tabla SID de Tenebrio x PB 50,4 % MS de la fila = 9,2 g/kg MS, el motivo del hueco sigue vigente: la ficha de la fila agrega cistina con media 33,4 g/kg MS, desviación típica 25,2 y rango 3,5-87 en n 19)'),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"met_cys": "doi.org/10.1002/jsfa.70196 (J. Sci. Food Agric., tablas digestible amino acids and crude fat of Tenebrio molitor variants g/kg DM, L60/L80/L100/L120/P125)"}'::jsonb
WHERE id = 'IG-011'
  AND field_verdict ~ '(^|; )Met\+Cys: *no_generalizable'
  AND met_cys_dig_dm_pct IS NULL;
--> statement-breakpoint
-- IG-121 Concentrado comercial codorniz cría / iniciación Lis: valor 1,48 % de la MS
--    requerimiento publicado (1,34 % de la dieta tal cual en la ventana 7-21 d, el menor de los dos
--   niveles de la misma fuente, / 0,90 de MS de la fila = 1,4889 % MS, se nombra y descarta 1,36 % de
--   la ventana 21-35 d)
UPDATE public.feed_master_items SET
  lysine_dig_dm_pct = 1.48,
  field_verdict = regexp_replace(field_verdict, '(^|; )Lis: *no_generalizable *(\([^)]*\))?',
    '\1Lis: requerimiento publicado (1,34 % de la dieta tal cual en la ventana 7-21 d, el menor de los dos niveles de la misma fuente, / 0,90 de MS de la fila = 1,4889 % MS, se nombra y descarta 1,36 % de la ventana 21-35 d)'),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"lysine": "researchgate.net/publication/301831736_Digestible_lysine_requirement_for_growing_Japanese_quails"}'::jsonb
WHERE id = 'IG-121'
  AND field_verdict ~ '(^|; )Lis: *no_generalizable'
  AND lysine_dig_dm_pct IS NULL;
--> statement-breakpoint
-- IG-122 Concentrado comercial codorniz postura Lis: valor 0,98 % de la MS
--    requerimiento publicado (0,885 % de la dieta tal cual, el nivel con los mejores rasgos de la tabla
--   0,690-1,015, / 0,90 = 0,9833 % MS, se nombran 0,932 % de pico de postura y 1,015 % ensayado)
UPDATE public.feed_master_items SET
  lysine_dig_dm_pct = 0.98,
  field_verdict = regexp_replace(field_verdict, '(^|; )Lis: *no_generalizable *(\([^)]*\))?',
    '\1Lis: requerimiento publicado (0,885 % de la dieta tal cual, el nivel con los mejores rasgos de la tabla 0,690-1,015, / 0,90 = 0,9833 % MS, se nombran 0,932 % de pico de postura y 1,015 % ensayado)'),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"lysine": "doi.org/10.1002/vms3.70038 (PMC11452902, Vet. Med. Sci., digestible lysine en codorniz japonesa en postura)"}'::jsonb
WHERE id = 'IG-122'
  AND field_verdict ~ '(^|; )Lis: *no_generalizable'
  AND lysine_dig_dm_pct IS NULL;
--> statement-breakpoint
-- IG-122 Concentrado comercial codorniz postura Met+Cys: valor 1,04 % de la MS
--    requerimiento publicado (0,942 % de la dieta tal cual para el pico de postura, / 0,90 = 1,0467 %
--   MS)
UPDATE public.feed_master_items SET
  met_cys_dig_dm_pct = 1.04,
  field_verdict = regexp_replace(field_verdict, '(^|; )Met\+Cys: *no_generalizable *(\([^)]*\))?',
    '\1Met+Cys: requerimiento publicado (0,942 % de la dieta tal cual para el pico de postura, / 0,90 = 1,0467 % MS)'),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"met_cys": "researchgate.net/publication/390169700_Nutritional_requirements_of_digestible_methioninecystine_for_laying_Japanese_quails"}'::jsonb
WHERE id = 'IG-122'
  AND field_verdict ~ '(^|; )Met\+Cys: *no_generalizable'
  AND met_cys_dig_dm_pct IS NULL;
--> statement-breakpoint
-- IG-123 Concentrado comercial para patos Lis: valor 1,15 % de la MS
--    requerimiento publicado (1,04 % de la dieta tal cual, el minimo de los tres niveles recomendados
--   1,05 / 1,05 / 1,04 por ventana, / 0,90 = 1,1556 % MS, se nombran y descartan 1,11 del plateau
--   cuadratico y 1,12 del maximo ensayado)
UPDATE public.feed_master_items SET
  lysine_dig_dm_pct = 1.15,
  field_verdict = regexp_replace(field_verdict, '(^|; )Lis: *no_generalizable *(\([^)]*\))?',
    '\1Lis: requerimiento publicado (1,04 % de la dieta tal cual, el minimo de los tres niveles recomendados 1,05 / 1,05 / 1,04 por ventana, / 0,90 = 1,1556 % MS, se nombran y descartan 1,11 del plateau cuadratico y 1,12 del maximo ensayado)'),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"lysine": "doi.org/10.5187/jast.2024.e25 (PMC12010226, SID lysine de pato Pekin 21 dias post-eclosion)"}'::jsonb
WHERE id = 'IG-123'
  AND field_verdict ~ '(^|; )Lis: *no_generalizable'
  AND lysine_dig_dm_pct IS NULL;
--> statement-breakpoint
-- IG-124 Concentrado peletizado para conejos Lis: valor 0,64 % de la MS
--    requerimiento publicado (6,4 g/kg MS de lisina digestible ileal verdadera, ya en base MS, / 10 =
--   0,64 % MS, se descarta 7,4 g/kg de dieta de Monteiro-Motta que daria 0,83)
UPDATE public.feed_master_items SET
  lysine_dig_dm_pct = 0.64,
  field_verdict = regexp_replace(field_verdict, '(^|; )Lis: *no_generalizable *(\([^)]*\))?',
    '\1Lis: requerimiento publicado (6,4 g/kg MS de lisina digestible ileal verdadera, ya en base MS, / 10 = 0,64 % MS, se descarta 7,4 g/kg de dieta de Monteiro-Motta que daria 0,83)'),
  field_sources = coalesce(field_sources, '{}'::jsonb) || '{"lysine": "doi.org/10.3390/ani13091471 (PMC10177110, Animals 13:1471, conejo de crecimiento rapido)"}'::jsonb
WHERE id = 'IG-124'
  AND field_verdict ~ '(^|; )Lis: *no_generalizable'
  AND lysine_dig_dm_pct IS NULL;
--> statement-breakpoint
-- IG-121 Concentrado comercial codorniz cría / iniciación Met+Cys: hueco declarado con la prueba que falta
--    no_generalizable (la unica cifra de aminoacidos azufrados de codorniz en crianza que esta en el
--   registro es metionina sola, sin cistina, y sumar una cistina de otra especie seria inventar el par)
UPDATE public.feed_master_items SET
  field_verdict = regexp_replace(field_verdict, '(^|; )Met\+Cys: *no_generalizable *(\([^)]*\))?',
    '\1Met+Cys: no_generalizable (la unica cifra de aminoacidos azufrados de codorniz en crianza que esta en el registro es metionina sola, sin cistina, y sumar una cistina de otra especie seria inventar el par)')
WHERE id = 'IG-121'
  AND field_verdict ~ '(^|; )Met\+Cys: *no_generalizable';
--> statement-breakpoint
-- IG-123 Concentrado comercial para patos Met+Cys: hueco declarado con la prueba que falta
--    no_generalizable (la bibliografia de pato publica SID de metionina sola, Chathuranga 0,50 %, Wu
--   0,349-0,362 % y An 2024, ninguna entrega Met+Cys digestible del producto)
UPDATE public.feed_master_items SET
  field_verdict = regexp_replace(field_verdict, '(^|; )Met\+Cys: *no_generalizable *(\([^)]*\))?',
    '\1Met+Cys: no_generalizable (la bibliografia de pato publica SID de metionina sola, Chathuranga 0,50 %, Wu 0,349-0,362 % y An 2024, ninguna entrega Met+Cys digestible del producto)')
WHERE id = 'IG-123'
  AND field_verdict ~ '(^|; )Met\+Cys: *no_generalizable';
--> statement-breakpoint
-- IG-124 Concentrado peletizado para conejos Met+Cys: hueco declarado con la prueba que falta
--    no_generalizable (la fuente de la fila publica 5,4 g/kg MS de metionina digestible verdadera, que
--   no es el par Met+Cys y no hay cistina de conejo en el registro)
UPDATE public.feed_master_items SET
  field_verdict = regexp_replace(field_verdict, '(^|; )Met\+Cys: *no_generalizable *(\([^)]*\))?',
    '\1Met+Cys: no_generalizable (la fuente de la fila publica 5,4 g/kg MS de metionina digestible verdadera, que no es el par Met+Cys y no hay cistina de conejo en el registro)')
WHERE id = 'IG-124'
  AND field_verdict ~ '(^|; )Met\+Cys: *no_generalizable';
--> statement-breakpoint
-- IG-125 Concentrado peletizado para cuyes / curíes Lis: hueco declarado con la prueba que falta
--    no_generalizable (las guias de cuy y conejo del registro publican proteina y fibra, ninguna
--   publica lisina digestible del balanceado)
UPDATE public.feed_master_items SET
  field_verdict = regexp_replace(field_verdict, '(^|; )Lis: *no_generalizable *(\([^)]*\))?',
    '\1Lis: no_generalizable (las guias de cuy y conejo del registro publican proteina y fibra, ninguna publica lisina digestible del balanceado)')
WHERE id = 'IG-125'
  AND field_verdict ~ '(^|; )Lis: *no_generalizable';
--> statement-breakpoint
-- IG-126 Concentrado peletizado mixto conejos y cuyes Lis: hueco declarado con la prueba que falta
--    no_generalizable (fila mixta de dos especies con requerimientos distintos y ninguna publicacion de
--   lisina digestible comun)
UPDATE public.feed_master_items SET
  field_verdict = regexp_replace(field_verdict, '(^|; )Lis: *no_generalizable *(\([^)]*\))?',
    '\1Lis: no_generalizable (fila mixta de dos especies con requerimientos distintos y ninguna publicacion de lisina digestible comun)')
WHERE id = 'IG-126'
  AND field_verdict ~ '(^|; )Lis: *no_generalizable';
--> statement-breakpoint
-- IG-009 Prepupas BSF secas Lis: hueco declarado con la prueba que falta
--    no_generalizable (no hay tabla SID de PREPUPA de BSF verificable en el registro, la de Kaewtapee
--   es de larva y la de tandfonline 10.1080/00071668.2025.2467938 devolvio 403)
UPDATE public.feed_master_items SET
  field_verdict = regexp_replace(field_verdict, '(^|; )Lis: *no_generalizable *(\([^)]*\))?',
    '\1Lis: no_generalizable (no hay tabla SID de PREPUPA de BSF verificable en el registro, la de Kaewtapee es de larva y la de tandfonline 10.1080/00071668.2025.2467938 devolvio 403)')
WHERE id = 'IG-009'
  AND field_verdict ~ '(^|; )Lis: *no_generalizable';
--> statement-breakpoint
-- IG-012 Lombriz roja fresca Lis: hueco declarado con la prueba que falta
--    no_generalizable (la ficha de lombriz del registro publica proteina y energia, no perfil de
--   aminoacidos digestibles)
UPDATE public.feed_master_items SET
  field_verdict = regexp_replace(field_verdict, '(^|; )Lis: *no_generalizable *(\([^)]*\))?',
    '\1Lis: no_generalizable (la ficha de lombriz del registro publica proteina y energia, no perfil de aminoacidos digestibles)')
WHERE id = 'IG-012'
  AND field_verdict ~ '(^|; )Lis: *no_generalizable';
--> statement-breakpoint
-- IG-013 Harina de lombriz deshidratada Lis: hueco declarado con la prueba que falta
--    no_generalizable (sin tabla SID de harina de lombriz en el registro, Crosbie 2020 y cdnsciencepub
--   10.1139/cjas-2018-0111 quedaron tras muro de pago, el hueco traía 7,0 g por 16 g N de lisina total)
UPDATE public.feed_master_items SET
  field_verdict = regexp_replace(field_verdict, '(^|; )Lis: *no_generalizable *(\([^)]*\))?',
    '\1Lis: no_generalizable (sin tabla SID de harina de lombriz en el registro, Crosbie 2020 y cdnsciencepub 10.1139/cjas-2018-0111 quedaron tras muro de pago, el hueco traía 7,0 g por 16 g N de lisina total)')
WHERE id = 'IG-013'
  AND field_verdict ~ '(^|; )Lis: *no_generalizable';
--> statement-breakpoint
-- IG-014 Grillos enteros secos Lis: hueco declarado con la prueba que falta
--    no_generalizable (el articulo de grillo del registro es de digestibilidad en conejo y sus Lys 2,3
--   y Met+Cys 1,5 son objetivos de la dieta experimental, no el perfil del ingrediente, el hueco traía
--   5,4 % de la proteina de lisina total)
UPDATE public.feed_master_items SET
  field_verdict = regexp_replace(field_verdict, '(^|; )Lis: *no_generalizable *(\([^)]*\))?',
    '\1Lis: no_generalizable (el articulo de grillo del registro es de digestibilidad en conejo y sus Lys 2,3 y Met+Cys 1,5 son objetivos de la dieta experimental, no el perfil del ingrediente, el hueco traía 5,4 % de la proteina de lisina total)')
WHERE id = 'IG-014'
  AND field_verdict ~ '(^|; )Lis: *no_generalizable';

--> statement-breakpoint
-- Red de seguridad: si alguna cláusula no entró (texto divergente en una instancia), la migración
-- falla en vez de dejar un maestro a medias. Los conteos son los de la tabla anterior.
DO $$
DECLARE
  sin_uso integer;
  alimento_con_tope integer;
  no_alimento_con_tope integer;
  fuera integer;
  lis integer;
  mc integer;
BEGIN
  SELECT count(*) INTO sin_uso FROM public.feed_master_items
    WHERE field_verdict !~ '(^|; )Uso:';
  SELECT count(*) INTO alimento_con_tope FROM public.feed_master_items
    WHERE row_role = 'alimento' AND max_inclusion_pct IS NOT NULL;
  SELECT count(*) INTO no_alimento_con_tope FROM public.feed_master_items
    WHERE row_role <> 'alimento' AND max_inclusion_pct IS NOT NULL;
  SELECT count(*) INTO fuera FROM public.feed_master_items
    WHERE max_inclusion_pct IS NOT NULL AND (max_inclusion_pct <= 0 OR max_inclusion_pct > 100);
  SELECT count(*) INTO lis FROM public.feed_master_items WHERE lysine_dig_dm_pct IS NOT NULL;
  SELECT count(*) INTO mc FROM public.feed_master_items WHERE met_cys_dig_dm_pct IS NOT NULL;

  IF sin_uso <> 0 THEN
    RAISE EXCEPTION '0072: % filas del maestro quedaron sin cláusula de uso (se esperaban 0)', sin_uso;
  END IF;
  IF alimento_con_tope <> 117 THEN
    RAISE EXCEPTION '0072: filas alimento con tope = % (se esperaban 117)', alimento_con_tope;
  END IF;
  IF no_alimento_con_tope <> 0 THEN
    RAISE EXCEPTION '0072: % filas no-alimento recibieron tope numérico (se esperaban 0)', no_alimento_con_tope;
  END IF;
  IF fuera <> 0 THEN
    RAISE EXCEPTION '0072: % topes fuera del intervalo (0, 100]', fuera;
  END IF;
  IF lis < 36 THEN
    RAISE EXCEPTION '0072: lisina digestible en % filas (se esperaban al menos 36)', lis;
  END IF;
  IF mc < 33 THEN
    RAISE EXCEPTION '0072: Met+Cys digestible en % filas (se esperaban al menos 33)', mc;
  END IF;
END
$$;
