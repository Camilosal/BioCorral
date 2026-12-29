-- drizzle/0070_zanahoria_seca_no_es_alimento_de_finca.sql
-- Recategoriza IG-050 «Zanahoria raíz deshidratada» de «En Fresco» a «Preparados» y lo dice en su propia nota.
--
-- Por qué importa, medido en `el_gallinero_test` tras la fusión del maestro (drizzle/0069), gallina en postura,
-- precio de referencia $2.800/kg y precio de finca $200/kg:
--   · sin forraje de finca, la mezcla sale a $3.030 por kilo de materia seca y 0 % de fresco.
--   · con tope de fresco al 20 %, la mezcla baja a $2.464/kg MS (−18,7 %) y reporta 20 % de fresco sin traer
--     agua: `consumoDiarioGTalCual` queda idéntico a lo declarado (125 g), o sea que el ancla energética
--     (`diet-calculator.ts`, rama `ancla`) no se activa y la ración deja de compensar el agua real.
-- El 20 % del plato lo ocupa esta fila, y `isFreshFeedCategory` (`src/lib/feed-classification.ts:152`) decide por
-- `default_category`. Con 90 % de materia seca, a $200/kg tal cual la hojuela cuesta $222/kg MS: se vuelve el
-- ingrediente más barato del plato por una clasificación, no por un dato.
--
-- La categoría es un residuo de la importación masiva, no una decisión curada: `feed_master_edits` no tiene ni
-- una fila para IG-050 ni en la base de curación ni en la de la pantalla (medido con SELECT por item_id). Y la
-- propia celda la desmiente. `state` = «deshidratado», `presentation` = «hojuelas secas», `dry_matter_pct` = 90,
-- y el `state_note` curado dice textualmente «Raiz deshidratada en hojuelas secas: la forma concentrada, casi
-- nueve decimas partes de materia seca ... No se intercambia kilo por kilo con la raiz fresca». La nota describe
-- un producto procesado en saco; la categoría lo trata como lo que se corta en el galpón.
--
-- Escaneo de la misma contradicción sobre las 68 filas «En Fresco» del maestro fusionado (estado o presentación
-- con seco/deshidratado/polvo/molido/harina/pellet/prensado, grupo mineral o de insectos, o materia seca >= 70):
-- salen cuatro filas y tres son correctas — IG-006 larvas de BSF frescas (MS 40), IG-010 gusano de harina fresco
-- (MS 41,1) e IG-012 lombriz roja fresca (MS 13,4), que SÍ son alimento de finca húmedo aunque su grupo no lo
-- sugiera. IG-050 es la unica contradiccion real del catalogo.
--
-- No se toca ningun numero: la energia 3.146,81 kcal/kg MS que trajo `drizzle/0068` sale de Hashem 2012
-- (AME 2.840 kcal/kg tal cual sobre MS 90,25 %, verificado 2 840 / 0,9025 = 3 146,8) y sigue valida. Cambia solo
-- como se valora y como se cuenta en el tope de forraje.
--
-- Guardas `IS DISTINCT FROM` y `NOT LIKE`: volver a aplicar no mueve filas ni duplica la nota.

--> statement-breakpoint
-- IG-050 Zanahoria raíz deshidratada: deja de consumir el tope de forraje y el precio de finca
UPDATE public.feed_master_items SET
  "default_category" = CASE WHEN "default_category" IS DISTINCT FROM 'Preparados' THEN 'Preparados' ELSE "default_category" END,
  "state_note" = CASE WHEN "state_note" NOT LIKE '%no consumen el tope de forraje%'
    THEN coalesce("state_note" || ' ', '') || 'Categoría «Preparados», no «En Fresco»: las hojuelas secas vienen en saco, así que no consumen el tope de forraje del plato ni se valoran con el precio de finca del forraje cortado.'
    ELSE "state_note" END
WHERE id = 'IG-050'
  AND ("default_category" IS DISTINCT FROM 'Preparados'
     OR "state_note" NOT LIKE '%no consumen el tope de forraje%');
