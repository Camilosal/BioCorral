-- drizzle/0079_araceas_secas_no_son_alimento_de_finca.sql
-- Saca IG-041 «Bore (Alocasia) rizoma tratado» e IG-044 «Malanga / taro hojas procesadas» de la categoría
-- «En Fresco». No cambia ningún número de composición: cambia cómo se valora la fila y si consume el tope de forraje.
--
-- Por qué es un defecto y no un matiz. `isFreshFeedCategory` (`src/lib/feed-classification.ts:152`) decide por
-- `default_category`, y esa categoría hace tres cosas sobre el plato: la fila consume el tope de fresco del LP
-- (`diet-formulator.ts:414` y `:467`, que convierten a tal cual con `100 / materiaSecaPct`), recibe el precio de
-- finca antes que el de bodega (`diet-calculator.ts:419`) y se reporta al productor como «de la finca»
-- (`public-ration.ts:176`). Con 93,9 % y 89,7 % de materia seca, esas dos filas son hojuela en saco: ocupan cupo
-- de agua que no traen y se valoran al kilo del forraje cortado en el galpón.
--
-- Medido en `el_gallinero_test` tras `drizzle/0078`, gallina en postura, precio de referencia $2.800/kg, sin
-- precio de finca declarado: `frescoPctTalCual` = 4,88 % y `consumoDiarioGTalCual` = 126 g contra los 125 g
-- declarados. La ancla energética de `diet-calculator.ts:784` se activa por una fila que no tiene agua, y el
-- plato de la calculadora pública queda re-anclado sobre un porcentaje que es materia seca disfrazada.
--
-- `drizzle/0070` hizo esta misma corrección para IG-050 (zanahoria deshidratada, MS 90) y su escaneo concluyó que
-- IG-050 era «la unica contradiccion real del catalogo». Lo era en ese momento: el escaneo corrió sobre el maestro
-- fusionado de `drizzle/0069`, cuando estas dos filas aún no tenían materia seca. `drizzle/0075` se la dio con
-- tablas de producto procesado y reintrodujo la contradicción sin repetir el escaneo. Repetido hoy sobre las
-- 68 filas «En Fresco» (materia seca >= 70): salen exactamente IG-041 (93,9) e IG-044 (89,7); la siguiente es
-- IG-010 gusano de harina fresco con 41,1 %, que sí es húmedo.
--
-- De dónde sale cada cifra, para que la reclasificación no sea invento:
--   · IG-041: Diarra et al., MJAS 19(2), «rizoma procesado» — MS 93,9 % tal cual, es decir 6 % de humedad. Ningún
--     órgano fresco de arácea llega ahí; el ñame cocido de la misma casa (IG-047) tiene 29,9 % y la raíz procesada
--     (IG-035) 28,5 %. El análisis corresponde a rizoma seco y molido.
--   · IG-044: el propio `published_range` de la fila documenta dos estados — hoja fresca MS 7,0-23,5 % y
--     «Parte aerea DESHIDRATADA: MS 88,0-92,2 % (n=4)» (feedipedia.org/node/537). La columna guarda 89,7, el punto
--     medio del estado deshidratado. La categoría decía lo contrario del número.
--
-- El estado húmedo del bore sigue existiendo en la vida real y por eso queda escrito en `state_note`: kilo por
-- kilo no se intercambia con esta fila. Cambiar la materia seca a un valor de hoja o rizoma fresco habría exigido
-- re-bajar proteína, grasa, fibra y calcio al estado cocido, que ninguna fuente publica; preferimos que la fila
-- diga qué producto midió el papel.
--
-- Guardas `IS DISTINCT FROM` y `NOT LIKE`: volver a aplicar no mueve filas ni duplica la nota. `scripts/load-feed-master-csv.ts`
-- inserta con `onConflictDoNothing`, así que una reimportación del CSV no devuelve la categoría.

--> statement-breakpoint
-- IG-041 Bore (Alocasia) rizoma tratado: el análisis es de rizoma seco, no de lo que se corta en el galpón
UPDATE public.feed_master_items SET
  "default_category" = CASE WHEN "default_category" IS DISTINCT FROM 'Preparados' THEN 'Preparados' ELSE "default_category" END,
  "state_note" = CASE WHEN "state_note" NOT LIKE '%no consumen el tope de forraje%'
    THEN coalesce("state_note" || ' ', '') || 'Actualizado por drizzle/0075 y drizzle/0079: la fila SI tiene numeros citados (MS 93,9 %, PB 12,7 % MS, energia 2.928,25 kcal/kg MS, calcio 0,06 % MS de Diarra et al., MJAS 19(2)) y con ellos entra a la mezcla. Son del rizoma procesado y seco, no del rizoma cocido que se da en el galpon: Categoria «Preparados», no «En Fresco», para que el polvo de rizoma no consuma el tope de forraje del plato ni se valore con el precio de finca del forraje cortado. Quien de bore cocido pesa un producto con cerca de 70 % de agua (los parientes humedos de la casa: raiz procesada 28,5 %, name cocido 29,9 %), asi que no se intercambia kilo por kilo con esta fila.'
    ELSE "state_note" END
WHERE id = 'IG-041'
  AND ("default_category" IS DISTINCT FROM 'Preparados'
     OR "state_note" NOT LIKE '%no consumen el tope de forraje%');

--> statement-breakpoint
-- IG-044 Malanga / taro hojas procesadas: la materia seca curada es la de la hoja deshidratada
UPDATE public.feed_master_items SET
  "default_category" = CASE WHEN "default_category" IS DISTINCT FROM 'Preparados' THEN 'Preparados' ELSE "default_category" END,
  "state_note" = CASE WHEN "state_note" NOT LIKE '%harina de hoja secada en saco%'
    THEN coalesce("state_note" || ' ', '') || 'Actualizado por drizzle/0075 y drizzle/0079: la fila toma MS 89,7 %, PB y fibra del estado «parte aerea DESHIDRATADA: MS 88,0-92,2 % (n=4)» de feedipedia.org/node/537, y con esos numeros entra a la mezcla. Eso es harina de hoja secada en saco, no ensilado ni hoja cocida: Categoria «Preparados» para que no consuma el tope de forraje ni reciba el precio de finca. El ensilado y la hoja cocida quedan con MS 7,0-23,5 % tal cual publicado en la misma ficha, y no se pesan igual que la harina de hoja secada.'
    ELSE "state_note" END
WHERE id = 'IG-044'
  AND ("default_category" IS DISTINCT FROM 'Preparados'
     OR "state_note" NOT LIKE '%harina de hoja secada en saco%');
