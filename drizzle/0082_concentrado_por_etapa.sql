-- drizzle/0082_concentrado_por_etapa.sql
-- Siembra `stage_keys_json`: qué etapa de `src/lib/configuration/stage-nutrition-references.json` cubre cada
-- concentrado del maestro. Es la columna que le falta al formulario para cumplir la regla de que un plato
-- lleva UN solo balanceado por animal, no dos compitiendo a $/kg de materia seca.
--
-- Por qué hace falta una columna y no una deducción. `feed_master_items` no tiene ninguna referencia de etapa
-- (las 43 columnas están en `src/db/schema.ts:2005-2065`; hay `group`, `default_category`, `target_species_json`
-- y `max_inclusion_pct_species`, pero nada que diga «esto es de postura»). El LP, por su parte, recibe
-- `IngredienteFormulable` (`src/lib/feeding/diet-formulator.ts:28-54`) y solo ve `clase` y `categoria`, así que
-- dos concentrados distintos compiten exactamente igual que cualquier par de granos: por precio por kilo seco.
-- Nada en el modelo impide que los dos entren, y el mezclador lineal no puede expresar «como mucho uno de
-- estos renglones» — la cardinalidad no es una restricción lineal. Sin la etiqueta, la única forma de aplicar
-- la regla sería parear el texto del nombre, que es frágil y cambia con cada curación del catálogo.
--
-- Qué se siembra, y por qué ahí. Cada clave va tomada de las 15 reales del archivo de etapas, y cada asignación
-- sigue el nombre del producto, su `target_species_json` y el ajuste numérico contra la banda de proteína y
-- energía de la etapa:
--   · IG-001 ponedoras (PB 16,67 · EM 3.056) → gallina_postura. La bolsa dice ponedoras y solo sirve a gallina.
--   · IG-002 prepostura (18,11 · 2.944) → gallina_prepostura, la banda 17,5-20,5 y 2.850-3.250 la cubre.
--   · IG-003 desarrollo (16,11 · 2.889) → gallina_levante (16-19,5 · 2.800-3.250). Su `target_species` incluye
--     gallo y pollo, pero gallo solo tiene la etapa reproductor —cubre IG-005— y pollo tiene su bolsa propia.
--   · IG-004 iniciación (20,00 · 3.111) → gallina_cria, pollo_inicio y pato_cria: es el único arranque
--     multiespecie del maestro (`target_species` = gallina, gallo, pollo, codorniz, pato) y codorniz tiene la
--     suya (IG-121). Queda por debajo del piso de proteína de pollo inicio (22,5) y de codorniz cría (24): la
--     bolsa de arranque no llega sola a esas etapas y el plato necesita el complemento proteico, que es un
--     hecho de la formulación, no un error de la etiqueta.
--   · IG-005 reproductoras (15,56 · 3.056) → gallo_reproductor, la única etapa de gallo (13,5-17,5 · 2.850-3.250).
--   · IG-120 pollo de engorde (20,00 · 3.278) → pollo_engorde (19-23,5 · 3.200-3.650), el ajuste más limpio del
--     bloque: proteína y energía caen dentro sin ayuda.
--   · IG-121 codorniz cría (20,00) → codorniz_cria; IG-122 codorniz postura (17,78) → codorniz_postura.
--   · IG-123 patos (17,78 · 3.222) → pato_cria y pato_engorde: `target_species` es solo pato y no hay segunda
--     bolsa de pato en el maestro, así que la misma fila cubre sus dos etapas.
--   · IG-124 conejos (fibra 11,24) → conejo_gazapo y conejo_engorde; IG-125 cuyes → cuy_cria y cuy_engorde.
--   · IG-126 mixto conejos y cuyes → las cuatro etapas de esas dos especies. Es la única fila declarada para
--     etapas que ya tiene otra bolsa: un costal para los dos animales es un producto real y el productor
--     elige entre IG-124/125 y este a mano. El desempate lo hace el motor (`src/lib/feeding/pool-raciones.ts`)
--     por costo por kilo seco y se ofrece como intercambio, no se decide aquí.
--
-- `null` en las otras 114 filas no significa «sin etapa»: significa que la fila no es un balanceado, así que la
-- regla no la mira. El filtro se activa por `default_category = 'Concentrado'` y una fila concentrado con la
-- etiqueta vacía se trata como universal (compite en toda etapa y pierde contra la declarada).
--
-- Guardas `IS DISTINCT FROM`: volver a aplicar no mueve filas. `scripts/load-feed-master-csv.ts` inserta con
-- `onConflictDoNothing`, así que una reimportación del CSV no borra la siembra.

--> statement-breakpoint
alter table public.feed_master_items
  add column if not exists "stage_keys_json" jsonb;

--> statement-breakpoint
comment on column public.feed_master_items.stage_keys_json is
  'Claves de etapa (stageKey de src/lib/configuration/stage-nutrition-references.json) que cubre este alimento balanceado. Solo aplica a default_category = ''Concentrado''; null = no es balanceado o es universal. Un plato lleva una sola de estas filas (drizzle/0082, src/lib/feeding/pool-raciones.ts).';

--> statement-breakpoint
update public.feed_master_items
   set stage_keys_json = '["gallina_postura"]'::jsonb
 where id = 'IG-001'
   and stage_keys_json is distinct from '["gallina_postura"]'::jsonb;

--> statement-breakpoint
update public.feed_master_items
   set stage_keys_json = '["gallina_prepostura"]'::jsonb
 where id = 'IG-002'
   and stage_keys_json is distinct from '["gallina_prepostura"]'::jsonb;

--> statement-breakpoint
update public.feed_master_items
   set stage_keys_json = '["gallina_levante"]'::jsonb
 where id = 'IG-003'
   and stage_keys_json is distinct from '["gallina_levante"]'::jsonb;

--> statement-breakpoint
update public.feed_master_items
   set stage_keys_json = '["gallina_cria","pollo_inicio","pato_cria"]'::jsonb
 where id = 'IG-004'
   and stage_keys_json is distinct from '["gallina_cria","pollo_inicio","pato_cria"]'::jsonb;

--> statement-breakpoint
update public.feed_master_items
   set stage_keys_json = '["gallo_reproductor"]'::jsonb
 where id = 'IG-005'
   and stage_keys_json is distinct from '["gallo_reproductor"]'::jsonb;

--> statement-breakpoint
update public.feed_master_items
   set stage_keys_json = '["pollo_engorde"]'::jsonb
 where id = 'IG-120'
   and stage_keys_json is distinct from '["pollo_engorde"]'::jsonb;

--> statement-breakpoint
update public.feed_master_items
   set stage_keys_json = '["codorniz_cria"]'::jsonb
 where id = 'IG-121'
   and stage_keys_json is distinct from '["codorniz_cria"]'::jsonb;

--> statement-breakpoint
update public.feed_master_items
   set stage_keys_json = '["codorniz_postura"]'::jsonb
 where id = 'IG-122'
   and stage_keys_json is distinct from '["codorniz_postura"]'::jsonb;

--> statement-breakpoint
update public.feed_master_items
   set stage_keys_json = '["pato_cria","pato_engorde"]'::jsonb
 where id = 'IG-123'
   and stage_keys_json is distinct from '["pato_cria","pato_engorde"]'::jsonb;

--> statement-breakpoint
update public.feed_master_items
   set stage_keys_json = '["conejo_gazapo","conejo_engorde"]'::jsonb
 where id = 'IG-124'
   and stage_keys_json is distinct from '["conejo_gazapo","conejo_engorde"]'::jsonb;

--> statement-breakpoint
update public.feed_master_items
   set stage_keys_json = '["cuy_cria","cuy_engorde"]'::jsonb
 where id = 'IG-125'
   and stage_keys_json is distinct from '["cuy_cria","cuy_engorde"]'::jsonb;

--> statement-breakpoint
update public.feed_master_items
   set stage_keys_json = '["conejo_gazapo","conejo_engorde","cuy_cria","cuy_engorde"]'::jsonb
 where id = 'IG-126'
   and stage_keys_json is distinct from '["conejo_gazapo","conejo_engorde","cuy_cria","cuy_engorde"]'::jsonb;

--> statement-breakpoint
-- Comprobación: toda clave sembrada existe en el catálogo de etapas, y las 12 filas balanceadas quedan
-- etiquetadas. Debe devolver cero filas en cada consulta.
--   select id, k from feed_master_items,
--          jsonb_array_elements_text(stage_keys_json) as k
--    where id like 'IG-%' and k not in (/* las 15 stageKey del JSON, copiadas a mano en el test focal */);
--   select id from feed_master_items
--    where default_category = 'Concentrado' and stage_keys_json is null;
