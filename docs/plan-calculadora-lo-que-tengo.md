# Calculadora con «lo que tengo» — spec: la despensa del productor y el rediseño de intuitividad

> **Para los trabajadores del agente:** se ejecuta con `superpowers:subagent-driven-development` o
> `superpowers:executing-plans`, tarea por tarea. Este documento es el spec; el plan de tareas se escribe
> después, con `superpowers:writing-plans`, y no antes de que este spec sea aprobado.

**Objetivo:** que el productor construya la ración *con lo que ya tiene o produce* —alimentos que ya están
en el maestro—, tanto en la calculadora pública (`/recursos/herramientas/calculadora-de-raciones`) como en
`/formulador`. Marcar alimentos define la despensa; el optimizador da opciones cuando la mezcla no cierra o
cuando algo de lo marcado no se consigue todo el año. En el mismo incremento se aplica el rediseño de
intuitividad aprobado antes y diferido por tocar la misma pantalla.

**Arquitectura:** un parámetro nuevo `disponibles` restringe el candidato del LP en `prepararCandidatos`;
el resultado del motor gana tres listas nombradas (`fueraDeTuLista`, `noEntraron`, `sugerencias`) y un
diagnóstico de huecos (`brechas`). Un módulo nuevo `diet-options.ts` re-resuelve el LP para tres familias de
variantes («Ver opciones»). Un picker público nuevo (`/api/public/alimentos`) entrega solo identidad
(`id`, `nombre`, `alias`, `deLaFinca`, `pendiente`) para que la pantalla pueda marcar filas del maestro sin
abrir la tabla nutricional. La pantalla pública se rediseña a cinco campos primarios con dinero de rebaño;
`/formulador` gana el panel de despensa premarcado desde bodega.

**Stack:** TypeScript estricto, Next.js App Router 16.4.6 (leer `node_modules/next/dist/docs/` antes de
tocar código), Vitest 4.1.10 (`--reporter=dot`), Drizzle ORM. Sin dependencias nuevas.

**Fuera de alcance (diferido al final):** cantidades de inventario y días de cobertura reales, inclusión
forzada («sí o sí»), estacionalidad regional curada, chips de etapa en jerga, FCR.

---

## 1. Lo que se midió antes de decidir

Todo lo siguiente se leyó del código en esta sesión; nada se da por supuesto.

- **El LP no tiene noción de «lo que tengo».** `prepararCandidatos` (`src/lib/feeding/diet-calculator.ts:121`)
  arma el candidato con las reglas que ya rigen toda la app (`rowRole === "alimento"`, sanidad, especie,
  nutrientes completos) y con precios (`:170-180`): `sinBodega = isFreshFeedCategory(item.defaultCategory)
  ? args.precioFincaKg ?? args.precioReferenciaKg : args.precioReferenciaKg` y
  `precioKgTalCual: args.precios[item.id] ?? sinBodega ?? 0`. Un precio `$0` significa «sin precio» y el LP
  excluye la fila. Los únicos mandos por finca son `precioFincaKg` y `frescoMaxPct`: ninguno nombra un
  alimento concreto.
- **Contrato de consulta compartido** (`src/lib/feeding/diet-query.ts:39`): `leerConsultaRacion(params,
  {precioObligatorio})` valida `especie`, `etapa`, `gramos` 1–5000, `fresco` 0–100, `precio` 1–100000,
  `finca` 1–100000, `fecha` AAAA-MM-DD y el flag `sinReferencia` como `params.get("sinReferencia") === "1"`
  (`:92`). El piso de `finca` es 1 y no 0 por el mismo motivo del precio `$0`, y el mensaje lo dice
  (`:66-75`). El validador es puro: no consulta el maestro.
- **Forma del item del maestro** (`src/lib/feeding/standard-feed-catalog.ts:21-89`): `RawStandardFeedEntry`
  (id, name, origin `"comprado"|"finca"|string`, rowRole, maxInclusionPct, dryMatterPct,
  crudeProteinDmPct, energyKcalKgDm, calciumDmPct, …) y `StandardFeedItem` que agrega `defaultCategory`,
  `isBlocked`, `targetSpecies`, `regionalNames: string[]`, `missingCriticalFields: string[]`, `description`,
  `imageUrl`. De aquí sale el DTO del picker.
- **Payload público** (`src/lib/feeding/public-ration.ts`): `ResultadoRacionPublica` lleva
  `estado`/`motivo` (`:49-50`), `consumoDeclaradoGTalCual` y `consumoDiarioGTalCual`, `materiaSecaDiaG`
  (`:58`), `mezcla` de `LineaRacionPublica` = `{nombre, participacionTalCualPct, gramosPorAnimalDia,
  deLaFinca}` (`:26`), `costo: CostoReferencial = {bulto40, animalDia}` (`:40`) con `KILOS_POR_BULTO = 40`
  (`:21`), `supuestos` pasados por `sinCodigosDelMaestro` (`:84`) y textos de fallo en `MOTIVO_PUBLICO`
  (`:91`). `FUENTES_PUBLICAS = {precios: {}, valoresConfirmados: {}}` (`:18`) — la bodega nunca participa
  fuera de la app.
- **Lista de prohibidos del payload público** (`tests/public-racion-tool.test.ts:80-87`), literal: `'"ig":'`,
  `"IG-"`, `'"perfil":'`, `'"restricciones":'`, `'"descartes":'`, `'"excluidas":'`, `'"proteinaDmPct":'`,
  `'"energiaKcalKgDm":'`, `'"calcioDmPct":'`, `'"fosforoDisponibleDmPct":'`, `'"lisinaDmPct":'`,
  `'"metCistinaDmPct":'`, `'"fibraDmPct":'`, `'"materiaSecaPct":'`, `'"costoKgMateriaSeca":'`,
  `'"filasConPrecioDeBodega":'`, `'"conversion":'`, `'"kiloRacion":'`. Más invariantes ya fijados: claves de
  `mezcla[0]` exactamente `["deLaFinca","gramosPorAnimalDia","nombre","participacionTalCualPct"]`
  (`:75-77`), `costo === null` ssi no hay mezcla (`:93-94`), y `frescoPctTalCual` = suma de las filas
  marcadas `deLaFinca` (`:102-109`).
- **Resultados del motor** (`src/lib/feeding/diet-calculator.ts:72-95`): `ResultadoCalculadora` lleva
  `descartes: CandidaturaRechazada[]`, `filasMaestro`, `filasFormulables`, `filasConPrecioDeBodega`,
  `filasConPrecioIndicado`, `ingesta`, `conversion`. El invariant que fija el contrato autenticado es
  `descartes.length + filasFormulables === filasMaestro` (`tests/formulador-dieta.test.ts:118`).
- **El formulador** (`src/lib/feeding/diet-formulator.ts`): `formularDieta` (`:281`) sobre simplex de
  Bland con `maximoPivotes = 5000` (`:135`), restricción de fresco (`:385-391`) y topes
  `maximoInclusionPct` por fila (`:394-401`); `excluidas: Array<{ig, nombre, motivo}>` (`:105`) y estados
  `sin_candidatos`/`infeasible`.
- **Ya existe lógica de sugerencias, pero para otra pantalla.** `src/lib/feeding/nutrition-validator.ts`
  propone sustitutos (`DietSubstituteCandidate`, `:67-75`; `suggestSafeSubstitutesForStandardId`, `:121`)
  con listas fijas de ids (`SAFE_SUBSTITUTE_IDS`, `:108-119` y `fallbackStdIds`) y un anotador de riqueza
  nutricional con umbrales (cierre local en `:595-612`, ej. «Rico en calcio (…% MS)»). Eso pertenece al
  panel de validación de dieta, no al LP. Este spec **reutiliza el anotador exportándolo** y no copia las
  listas fijas.
- **Rutas:** `GET /api/public/racion` (`src/app/api/public/racion/route.ts:17`) aplica
  `rateLimitResponse(..., {namespace: "public-racion", windowMs: 900000, maxAttempts: 60})` y llama
  `leerConsultaRacion(..., {precioObligatorio: true})` (`:25`); `GET /api/formulador/dieta` llama
  `leerConsultaRacion(..., {precioObligatorio: false})` (`src/app/api/formulador/dieta/route.ts:22`) y
  `FINANCE_ONLY_FIELDS` borra claves de costo por rol (`tests/formulador-dieta.test.ts:149-178`).
- **La pantalla pública** (`src/app/recursos/herramientas/calculadora-de-raciones/page.tsx`): `STEPS`
  (`:14-40`) alimenta el HowTo JSON-LD (`:59-72`); el texto del programador lineal está hoy a la vista
  (`:115-165`) y hay una advertencia preexistente `no-img-element` (`:86`) que no se toca.
- **No hay campo de estacionalidad ni de disponibilidad regional en el maestro.** Solo `regionalNames`
  (alias) y `maxInclusionPct`. La estacionalidad se declara por chip en la pantalla, nunca se inventa.

---

## 2. Semántica: la despensa (lo que marcaste)

1. **Lo marcado ES la despensa.** Cuando hay `disponibles`, solo esas filas entran al LP. No es una lista de
   preferencias: es una restricción. Dentro de la despensa nada se fuerza —el optimizador sigue minimizando
   costo y puede dejar una fila en 0 %— y ese 0 % se reporta en `noEntraron`.
2. **Lo no marcado no es un descarte.** Las filas del maestro que el productor no marcó van a
   `fueraDeTuLista`, con mensaje de pantalla «no la marcaste», y **no** a `descartes`. `descartes` sigue
   reservado a lo que hoy significa: filas del maestro que no pueden entrar antes del LP (rol, sanidad,
   especie, nutriente faltante) con su motivo. Una fila marcada que no cumple esos requisitos va a
   `descartes` con ese motivo; y la que pasa al LP pero queda sin precio sigue yendo a
   `formulacion.excluidas` como hoy (`diet-formulator.ts:288-342`), sin mezclar las dos listas.
3. **Sin `disponibles`, la calculadora es exactamente la de hoy.** `fueraDeTuLista`, `noEntraron`,
   `sugerencias` y `brechas` existen pero valen `[]`/`null`; ningún test vigente se toca.
4. **Identidad de filas del maestro:** una id marcada que no existe en el maestro **es un 400** de la ruta
   («…no está en el maestro de alimentos»), no una fila fantasma. La comprobación vive en el validador
   compartido —una sola copia, la razón de `diet-query.ts:1-9`— que recibe el conjunto de ids del snapshot
   (`idsDelMaestro: ReadonlySet<string>`, exportado por el repositorio del maestro y cacheado con él); las
   dos rutas se lo pasan. Así la partición del maestro queda limpia: ninguna lista nombrada contiene filas
   que no existen. Una id de **otra especie** sí es una fila del maestro y va a `descartes` con el motivo de
   incompatibilidad que ya tiene.
5. **Invariante generalizada:** `filasMaestro = filasFormulables + descartes.length +
   fueraDeTuLista.length` (con `fueraDeTuLista = []` sin `disponibles`, es la ecuación de dos términos que
   fija `tests/formulador-dieta.test.ts:118`). `noEntraron ⊆ filasFormulables` (fueron candidatas; el LP
   les dio 0).
6. **«A veces» es honestidad, no curaduría.** Cada chip marcado puede llevar el sello `estacional` («a
   veces»). Es una declaración del productor, viaja como `estacionales=IG-…` (subconjunto de `disponibles`)
   y solo se usa para la variante «sin lo estacional». El maestro no afirma estacionalidad.

## 3. Huecos y sugerencias verificadas

Cuando la mezcla no cierra (`infeasible` o `sin_candidatos`) **y** hay `disponibles`, el motor diagnostica y
sugiere. Sin `disponibles`, nada cambia.

1. **Rango alcanzable por nutriente.** La mezcla del LP es una combinación convexa de las filas candidatas
   (las variables son fracciones de materia seca que suman 1, `diet-formulator.ts:135`), así que la
   densidad de cada nutriente de cualquier mezcla vive en `[mín, máx]` de las filas de la despensa que
   pueden entrar de verdad (candidatas **con precio > 0**). Si el rango de la etapa no interseca ese
   intervalo, la despensa no puede llegar: el hueco está probado, no adivinado. Los topes
   `maxInclusionPct` y el tope de fresco solo achican el conjunto alcanzable, de modo que el criterio sigue
   siendo un **certificado de imposibilidad** en un solo sentido: si no interseca, es imposible; si interseca
   y el LP igual falla, la causa son los topes o el fresco y el texto lo dice («los topes de uso no dejan
   cerrar la mezcla con lo que marcaste»), sin nombrar un nutriente que no está en falta.
2. **Salida del diagnóstico.** `brechas: Array<{nutriente, rangoEtapa: [number, number], alcanzable:
   [number, number]}>`, con `nutriente` tomando las mismas claves de métrica que `nutrition-validator.ts`
   (`"protein_dm" | "energy_dm" | "calcium_dm" | "phosphorus_dm" | "fiber_dm"`). Es numérica y **no viaja al
   público**.
3. **Sugerencias verificadas, no prometidas.** Se ordenan candidatas del maestro fuera de la despensa por
   el puntaje del anotador (descendente, empate por `id` ascendente) y se re-resuelve en ese orden hasta
   juntar **dos** que cierren o agotar **diez** intentos; se publican como máximo **tres** (las que cierran
   primero). Cada sugerencia lleva `cierraLaMezcla: boolean` y el texto se escribe sobre esa verdad: «Si la
   agregas, la mezcla sí cierra.» vs «Podría ayudar con la proteína.» **Ninguna sugerencia afirma un cierre
   que no se verificó re-resolviendo.**
4. **Origen de los candidatos y texto.** La riqueza por nutriente sale del anotador de
   `nutrition-validator.ts`, que este incremento **exporta** como `scoreNutrientContribution(metric,
   profile)` (mismos umbrales, sin duplicarlos) y del que solo se toma el puntaje para ordenar; el texto
   público de la sugerencia se escribe en el módulo nuevo y **sin cifras de nutrientes**. Las listas fijas
   `SAFE_SUBSTITUTE_IDS`/`fallbackStdIds` no se reutilizan ni se extienden: pertenecen a la validación de
   dieta y son declaradas «lista fija» en su propio comentario.
5. **Tipo de sugerencia:** propio de este dominio, `SugerenciaDespensa = {ig, nombre, motivo,
   cierraLaMezcla}` en el motor; el mapper público publica `{id, nombre, motivo}`. **No** se reutiliza
   `DietSubstituteCandidate` (`nutrition-validator.ts:67-75`): esa forma está hecha para el panel de
   validación (`feedId`, `suggestedGrams`, `condition`) y su `reason` lleva cifras de nutrientes, justo lo
   que el paywall prohíbe. Lo único compartido es el puntaje del anotador (§3.4).
6. **Una pulsación para agregar.** La sugerencia lleva la id para que la pantalla la agregue a la despensa
   y reconsulte; ver §7 sobre el único `IG-` que viaja en el payload público y por qué.

## 4. «Ver opciones»: la segunda capa

Petición perezosa, aparte de la mezcla principal (`opciones=1`), porque el productor no siempre la necesita
y cuesta re-resoluciones. Tres familias de variantes; cada una es **el mismo motor re-resuelto** con otra
restricción, no una tabla curada.

1. **Plan B por ingrediente:** por cada fila de la mezcla actual, re-resolver con esa fila fuera de la
   despensa. Si cierra, la variante muestra la mezcla alternativa y su costo; si no, la tarjeta dice «Sin
   X es insustituible con lo que tienes» (sin mezcla, sin costo). Es honesto por construcción: el motor no
   adivina sustitutos, los calcula.
2. **La más barata sin restricción:** re-resolver **sin** `disponibles` (todo el maestro). Su propósito es
   económico: enseñar cuánto cuesta limitarse. Sin mezcla posible → lo dice.
3. **Sin lo estacional:** re-resolver con `disponibles` menos las filas marcadas `estacionales`. Solo se
   ofrece si hay al menos un chip «a veces»; si no, la tarjeta no aparece.
4. **Forma de cada variante:** `{clave: "plan_b" | "sin_restriccion" | "sin_estacional", titulo, motivo,
   mezcla, costo}` donde `titulo` nombra el caso («Sin maíz amarillo», «Lo más barato del maestro», «Sin lo
   estacional»), `motivo` es el texto honesto del caso y `mezcla`/`costo` son **exactamente la forma
   recortada de la mezcla principal** (ver §7). Las variantes no son aplicables con un botón: el productor
   ajusta sus chips y re-resuelve. La familia `plan_b` produce una tarjeta por ingrediente de la mezcla.
5. **Qué no lleva una variante.** Lleva `ingesta` (la ventana del comedero es válida para cualquier mezcla)
   y **no** lleva `conversion` (el FCR pertenece a la dieta que el productor eligió, no a planes hipotéticos
   — misma razón por la que la app se niega a escalar un FCR sin la dieta que lo produjo).
6. **Arriba del rebaño.** Cada variante con costo se muestra con el mismo dinero de rebaño que la mezcla
   principal (§5.5) y con los días que rinde un bulto comprado, para que la comparación sea en la unidad que
   el productor compra.

## 5. Pantalla pública: rediseño de intuitividad

Superficie: `/recursos/herramientas/calculadora-de-raciones` (`page.tsx` + `RacionCalculator.tsx`). Persona:
productor pequeño, a menudo con el teléfono al sol. Se aplica la identidad Agroeditorial Ilustrada
(tokens de `tokens/tokens.json`; **sin hexadecimales nuevos ni tipografías nuevas**).

1. **La herramienta arriba, la lectura abajo.** Orden nuevo de la página: encabezado (h1 + intro) →
   `RacionCalculator` → lectura (pasos y límites) → texto técnico tras disclosure. La estructura del HowTo
   JSON-LD se conserva (`@type: HowTo`, `@id` estable, un `HowToStep` por paso, hoy cinco) y **el texto de
   los pasos se actualiza al flujo nuevo** —incluido «¿Qué les das?»— para que el JSON-LD describa lo que
   la pantalla de verdad hace; la copia deja de decir «Cuatro datos».
2. **Cinco campos primarios**, en este orden y en estas palabras:
   - «¿Qué crías?» (especie),
   - «¿Para qué las tienes o qué edad tienen?» (etapa — se mantiene selector, ver §10),
   - «¿Cuántos tienes?» (aves; opcional, alimenta el dinero de rebaño),
   - «¿Qué les das?» (chips sugeridos por especie + búsqueda del maestro con nombres regionales —
     «ahuyama», «cuido» vía `regionalNames`), cada chip con sello «a veces» y sin sello;
   - «¿Cuánto te costó el saco de 40 kg?» — la consulta manda `precio = saco / 40` (la conversión es en el
     cliente, con `KILOS_POR_BULTO = 40` como fuente del 40) y la pantalla muestra «$ el kilo (de tu saco
     de 40 kg)».
3. **Campo condicional:** «¿A cuánto te sale el kilo de lo que crías?» **solo si** hay chips marcados de
   finca (`deLaFinca`); viaja como `finca`. Sin precio de finca, el supuesto ya escrito en
   `public-ration.ts` se mantiene: lo propio se valora al precio de referencia y la pantalla lo dice.
4. **Ajustes finos plegados** («Ajustes»): gramos por animal y tope de fresco, con la nota de valor
   asumido («Asumimos 118 g, el punto medio de la etapa»). El dato asumido nunca se esconde.
5. **Dinero de rebaño en la cabecera del resultado** (el ejemplo es de formato; la pantalla lo calcula en
   vivo): «Tus 30 gallinas: $7.530 al día · $225.900 al mes · 5,1 bultos comprados al mes». Los números son
   del motor y del helper puro §7.6; nada de cifras de ejemplo en copy estática (regla de oro: ninguna cifra
   sin dato propio). Bultos = solo filas **no** `deLaFinca`; «un bulto preparado te rinde N días»; si todo
   sale de la finca, la cabecera dice que no hay que comprar alimento con lo que marcaste.
6. **Capa de opciones:** «Ver opciones» pide `opciones=1` y despliega las tarjetas de §4 bajo la mezcla.
7. **Diagnóstico bajo la mezcla cuando no cierra:** motivo público (nombra el nutriente en falta, sin
   cifras), sugerencias con botón «Agregar y recalcular» que añade la id a la despensa y reconsulta.
8. **La explicación del LP** queda en tres frases de lenguaje llano a la vista y el resto detrás de
   «Cómo se calcula (versión técnica)» (`<details>`). La copia que pasa al disclosure no se devalúa:
   sigue nombrando el programador lineal, el maestro citado y el ancla de energía («cuando entra alimento
   de tu finca, la calculadora corrige hacia arriba»), porque son promesas verificables del motor.
9. **Paywall intacto:** la pantalla pública no muestra `%MS`, proteína, energía, calcio ni fósforo por
   ingrediente, ni precios de bodega. La tabla nutricional por fila sigue siendo exclusiva de `/formulador`.
10. **Metadatos:** `description` y los `STEPS` del HowTo describen el flujo nuevo (marcar lo que tienes, el
    saco, el dinero de rebaño) sin prometer nada que el motor no haga.

## 6. `/formulador` (app autenticada)

1. **Panel de despensa** sobre la pantalla existente: lo que hay en bodega
   (`feed_inventory.standard_catalog_id`, leído por `leerDespensa`) es **sello y atajo, no lista de candidatas**.
   Marcar un alimento lo *fuerza* dentro del plato —`disponibles` restringe el pool y fija piso de inclusión—, así
   que premarcar la bodega obligaba a mezclar todos los sacos de la granja aunque existiera un grano más barato y
   cumplidor: la calculadora dejaba de calcular. Hoy la bodega aparece como `· en tu bodega` en el buscador y como
   el botón «Usar solo mis…» para quien de verdad quiere eso; el formulario arranca abierto al catálogo completo.
   La página (server component) sigue pasando los ids de bodega como props y añade los lotes vivos
   (`leerLotesVivos`, `src/lib/feeding/lote-etapa.ts`), que resuelven especie, etapa y número de animales.
   El sentido contrario también está cerrado: una fila `porConseguir` se registra en el inventario desde la misma
   tarjeta (`POST /api/produccion/alimentacion`, `unit: "kg"`, el $/kg que declara el productor y
   `currentStock: 0` — no se inventa stock) y la mezcla se recalcula con ese precio.
2. **La consulta gana `disponibles=IG-013,IG-045`** en `GET /api/formulador/dieta`, con el mismo validador
   compartido. La respuesta muestra `fueraDeTuLista`, `noEntraron`, `brechas`, `sugerencias` y `opciones`
   junto a las tablas que ya existen (mezcla, ancla, conversión, descartes).
3. **Roles:** `brechas` son rangos de etapa y densidades de maestro, las mismas cifras que el operario ya
    ve en `perfil` (contrato en `tests/formulador-dieta.test.ts:162-168`), así que viajan para todos los
    roles. Los costos de las variantes usan **las mismas claves de costo de la app**, de modo que
    `FINANCE_ONLY_FIELDS` los borra para `operario` sin tocar el redactor.
4. **Sin `disponibles`, el panel muestra hoy igual la mezcla de todo el maestro** (compatibilidad total) y
    el productor puede marcar desde cero.

## 7. Contratos

### 7.1 Consulta (`src/lib/feeding/diet-query.ts`)

`ConsultaRacion` gana:

```ts
disponibles?: string[];   // ids IG-### marcados; undefined = sin despensa (hoy)
estacionales?: string[];  // subconjunto de `disponibles` con sello «a veces»
opciones?: boolean;       // flag como sinReferencia: params.get("opciones") === "1"
```

- `disponibles=IG-013,IG-045`: se parte por `,`, se recorta, se normaliza a mayúsculas, se valida con
  `^IG-\d{3}$`, máximo **40** ids. Vacío = ausente. Formato inválido o exceso → 400 con mensaje que nombra
  el caso («…no es un id del maestro: usa el código IG-###»).
- `estacionales=IG-013`: mismo parser; **subconjunto** de `disponibles` o 400 («marcaste X como estacional
  sin tenerlo en tu lista»). Sin `disponibles`, `estacionales` no vacío también es 400.
- **Existencia en el maestro:** `leerConsultaRacion` gana un segundo campo en `args`,
  `idsDelMaestro: ReadonlySet<string>`, que las dos rutas obtienen de un export nuevo del repositorio del
  maestro (`idsDelMaestro()`, cacheado con el snapshot de 60 s de `getFeedMasterSnapshot`). Una id marcada
  que no está en el conjunto → 400 «…no está en el maestro de alimentos» (§2.4). El validador sigue siendo
  **una sola copia** y sigue sin consultar la base de datos por su cuenta: solo recibe lo que necesita para
  validar una frontera de entrada. Las dos rutas lo invocan siempre con el conjunto, y los tests de ruta
  fijan el 400.

### 7.2 Motor (`src/lib/feeding/diet-calculator.ts`)

`calcularRacion` gana `disponibles?: string[]` y `estacionales?: string[]`, que `prepararCandidatos` usa
para restringir el candidato. `ResultadoCalculadora` gana:

```ts
fueraDeTuLista: Array<{ ig: string; nombre: string }>;   // [] sin disponibles
noEntraron: Array<{ ig: string; nombre: string }>;      // [] sin disponibles
brechas: Array<{
  nutriente: "protein_dm" | "energy_dm" | "calcium_dm" | "phosphorus_dm" | "fiber_dm";
  rangoEtapa: [number, number];
  alcanzable: [number, number];
}>;
sugerencias: Array<{ ig: string; nombre: string; motivo: string; cierraLaMezcla: boolean }>;
```

Los motivos de `descartes` existentes no cambian. `gramosDiaParaLaMismaEnergia`
(`src/lib/feeding/diet-conversion.ts:104`) y el ancla no se tocan: el ancla corre igual sobre la mezcla
restringida.

### 7.3 Variantes (`src/lib/feeding/diet-options.ts`, nuevo)

```ts
export type VarianteCalculadora = {
  clave: "plan_b" | "sin_restriccion" | "sin_estacional";
  titulo: string;
  motivo: string;
  resultado: ResultadoCalculadora | null;   // null = «insustituible»/infeasible honesto
};
export function explorarOpciones(args: {/* mismos args de calcularRacion + mix actual */}): VarianteCalculadora[];
```

Cada variante es `calcularRacion` re-resuelto (el snapshot del maestro está cacheado 60 s). Se recorta
`conversion` de los resultados de variante (§4.5).

### 7.4 Picker (`src/app/api/public/alimentos/route.ts`, nuevo)

`GET /api/public/alimentos?especie=gallina&q=ahuyama`

- `especie` obligatoria y formulable (mismos mensajes que `leerConsultaRacion`); `q` opcional, busca en
  `name` y `regionalNames` con normalización sin acentos y minúsculas.
- Filtra `rowRole === "alimento"`, `!isBlocked`, especie compatible. Las filas con
  `missingCriticalFields` **sí** se listan, con su sello.
- Respuesta, en español y con claves exactas:
  `{ alimentos: Array<{ id, nombre, alias: string[], deLaFinca: boolean, pendiente: boolean }> }`,
  ordenadas por `nombre` y luego `id` (determinismo para tests).
  `deLaFinca = isFreshFeedCategory(defaultCategory)` — **la misma** función que define `deLaFinca` en
  `LineaRacionPublica` y el fresco, para que un chip no mienta sobre el ancla.
  `pendiente = missingCriticalFields.length > 0`.
- **Nada más**: sin `%MS`, proteína, energía, calcio, precios, fuentes ni `description`.
- `rateLimitResponse` con namespace `public-alimentos`, `windowMs` 900000 y `maxAttempts` 60 (patrón del
  hermano `public-racion`), y `export const dynamic = "force-dynamic"`.

### 7.5 Paywall público (`src/lib/feeding/public-ration.ts`)

`ResultadoRacionPublica` gana:

```ts
noEntraron: Array<{ nombre: string, motivo: string }>;
sugerencias: Array<{ id: string, nombre: string, motivo: string }>;
opciones: Array<{ clave: string, titulo: string, motivo: string, mezcla: LineaRacionPublica[] | null, costo: CostoReferencial | null }>;
```

- `fueraDeTuLista` y `brechas` **no** viajan: las filas no marcadas son una lista absurda para un visitante
  (117 filas) y los rangos son cifras de la tabla que se reserva. El motivo público de no-cierre nombra el
  nutriente en falta **en palabras, sin números** (rama nueva de `MOTIVO_PUBLICO` para despensa).
- Cada variante usa `LineaRacionPublica` y `CostoReferencial`, la misma forma recortada que la mezcla.
- **Único `IG-` del payload:** `sugerencias[].id`, porque la pulsación «Agregar y recalcular» necesita la
  identidad y el picker público ya publica ids por diseño (§7.4). Esto es una evolución deliberada del
  contrato y se refleja en el test (§8): se conserva **literalmente** cada cadena prohibida, se le aplica
  al payload **con los `id` de sugerencias recortados**, y se agrega la lista blanca de claves de
  `sugerencias` (`["id","motivo","nombre"]`) y de `opciones` (claves exactas de §7.5). La garantía se
  refuerza, no se afloja: la lista negra queda intacta y encima hay listas blancas por objeto.
- `mezcla[0]` conserva exactamente sus cuatro claves; `frescoPctTalCual` sigue cuadrando con las filas
  `deLaFinca` de la mezcla; `costo === null` ssi no hay mezcla, también en variantes.

### 7.6 Dinero de rebaño (`src/lib/feeding/racion-rebano.ts`, nuevo, puro)

```ts
export function resumenRebano(args: {
  costoAnimalDia: number;            // CostoReferencial.animalDia
  gramosCompradosAnimalDia: number;  // suma de gramosPorAnimalDia de filas NO deLaFinca
  animales: number;                  // >= 1, entero
}): {
  costoDia: number; costoMes: number;     // mes = 30 días, como la copia
  bultosAlMes: number;                     // gramos comprados × 30 / 40000
  diasPorBulto: number | null;             // null si no hay nada comprado
};
```

Sin imports de servidor ni del maestro: lo usan `RacionCalculator.tsx` y `FormuladorRacionClient.tsx` y se
prueba solo. `KILOS_POR_BULTO` **se mueve** a este módulo (es puro y cliente-safe) y `public-ration.ts` lo
importa de aquí: una sola fuente del 40, y el lado cliente no arrastra el módulo que consulta la base de
datos.

## 8. Pruebas

Comando de corrida por archivo (exportar la URL de CI en cada uno):
`NODE_ENV=test DATABASE_URL="postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci" npx vitest run <archivo> --reporter=dot`

1. **`tests/dieta-disponibles.test.ts`** (nuevo): la despensa restringe el candidato (una fila no marcada
   no aparece ni en mezcla ni en `filasFormulables`); `fueraDeTuLista` ≠ `descartes` (una no marcada no es
   un descarte y una marcada incompleta sí lo es, con su motivo); una id de otra especie va a `descartes`
   con el motivo de incompatibilidad; 0 % → `noEntraron` y no se fuerza; invariante de tres términos;
   determinismo con `fuentes: {precios: {}, valoresConfirmados: {}}` + etapa confirmada (patrón del comedero
   en `tests/formulador-dieta.test.ts:75-109`, que fija la etapa desde `NUTRITION_SETTINGS` y no desde
   constantes del test); sin `disponibles` → `[]`/`null` y resultado idéntico al de hoy (misma consulta con
   y sin el parámetro: mismas filas de mezcla y mismos contadores).
2. **`tests/diet-options.test.ts`** (nuevo): Plan B por ingrediente (con y sin cierre; el «insustituible»
   tiene `resultado: null` y su motivo); «sin restricción» ignora la despensa; «sin lo estacional» excluye
   exactamente los sellados y no aparece sin ningún sello; ninguna variante arrastra `conversion`; orden
   determinista de las tarjetas.
3. **`tests/diet-sugerencias.test.ts`** (nuevo): el hueco se nombra con la métrica correcta cuando el
   rango de la etapa no interseca el alcanzable de la despensa; toda sugerencia con `cierraLaMezcla: true`
   **cierra de verdad** al re-resolver con ella agregada (la prueba es la re-resolución, no el texto); si
   ninguna cierra, todas dicen «podría ayudar»; nada de sugerencias con `disponibles` cuando la mezcla es
   `optimada`.
4. **`tests/racion-rebano.test.ts`** (nuevo, puro): dinero por día y mes, bultos al mes, días por bulto,
   y el borde «todo de la finca» (`diasPorBulto === null`, bultos 0).
5. **`tests/public-racion-tool.test.ts`** (extender, sin tocar lo existente): las 18 cadenas prohibidas se
   aplican al payload sin los `id` de sugerencias (verbatim); lista blanca de claves de `sugerencias` y de
   `opciones`; mezcla de variante con las mismas 4 claves; `noEntraron` solo con `nombre` y `motivo`;
   `costo === null` ssi `mezcla === null` por variante; motivo de despensa sin cifras de nutrientes.
6. **`tests/public-alimentos.test.ts`** (nuevo): lista blanca de claves de cada fila (`id`, `nombre`,
   `alias`, `deLaFinca`, `pendiente`) — y ninguna otra; filtra `rowRole`/`isBlocked`/especie; `q=ahuyama`
   encuentra por `regionalNames`; `pendiente` true solo con campos críticos faltantes; 400 sin especie o
   con especie no formulable; límite de tasa con namespace propio (el patrón de
   `tests/public-racion-tool.test.ts` para `x-enforce-rate-limit: 1`).
7. **`tests/formulador-dieta.test.ts`** (extender): `disponibles` viaja y restringe; `fueraDeTuLista` y
   `noEntraron` en la respuesta; `operario` recibe `sugerencias` sin costos (variantes incluidas, las
   claves de costo siguen ausentes del payload crudo) y `brechas` sí; id desconocida en `disponibles`
   responde **400** con el mensaje que la nombra; la invariante de dos términos existente se conserva
   **literal**.
8. **`tests/diet-query.test.ts`** (extender): formato de `disponibles`/`estacionales`, máximo 40,
   `estacionales ⊄ disponibles` → 400, id fuera de `idsDelMaestro` → 400, flag `opciones` al estilo
   `sinReferencia`.

Máximo dos corridas de suite completa por incremento (una antes del commit final y una sobre el
resultado); entre tareas, solo tests focales.

## 9. Diferido (explícito, no olvidado)

Revisado el 2026-12-31 contra lo que quedó después de §11, §12 y las mejoras de uso de la pública; un renglón
más cambió de estado y se dice cuánto:

1. **Cantidades de inventario y duración real — ABIERTO, y ya no donde decía este renglón.** La cita estaba
   desactualizada: `diasDeCobertura` **ya no existe** en la ventana de alimentos (el archivo citado,
   `calculadora-de-raciones/MisAlimentosModal.tsx`, fue reemplazado por `src/components/racion/AlimentosModal.tsx`).
   Se quitó la caja de kilos y la
   promesa de «alcanza para N días» porque la cifra era falsa —la mezcla se recalcula con cada cambio, así que los
   gramos de hoy no son los del lunes, y «alcanza para 7 716 días» no sirve para decidir (comentario en ese
   archivo, líneas 14-18)—. Lo que sí cerró `aab26af` es el otro lado del dato: la cuenta **lee** la despensa
   (sello «en tu bodega», atajo «Usar solo mis…») y **escribe** en ella (registrar la fila que falta con su clase,
   su $/kg y `currentStock: 0`). Lo que sigue abierto es el cálculo de días contra el stock real: necesita decidir
   en qué unidad se cuenta cada saco (`kg` frente al `bulto` histórico de 40 kg) y qué lote consume qué clases,
   que no es una columna que ya exista. **Parcialmente cerrado el 2027-01-01 con las mezclas guardadas**: la
   cifra diaria ya no depende de la pantalla —`GET /api/formulador/dietas` entrega `gramosPorAnimal`, `animales`
   y `descontaraDesde` de la dieta activa de la etapa (`src/lib/feeding/saved-diets.ts`), que es exactamente el
   denominador que faltaba y sale del mismo código que el catch-up cumple. Lo que sigue abierto es lo que este
   incremento no toca: la unidad en que se cuenta cada saco (`kg` frente al `bulto` histórico de 40 kg) y qué
   lote consume qué clases.
2. **Inclusión forzada — CERRADO.** El chip `Permanente` de la ventana «Mis alimentos» fuerza la fila dentro del
   plato (`diet-calculator.ts:839-846`, `forzadas = marcadas.filter((m) => !estacional.has(m))`); `A veces` se
   prefiere sin exigirla, y si esta mezcla no lo necesitó se dice con su motivo en vez de reclamarse. Lo que sigue
   sin existir es un **mínimo por fila** (`el LP solo conoce maximoInclusionPct`): forzar la entrada no fija cuánto.
3. **Estacionalidad regional curada** en el maestro (hoy es declaración del productor, §2.6).
4. **Chips de etapa en jerga** («recría», «pico de postura»): la etapa sigue siendo el selector de hoy.
5. **Aplicar una variante con un botón — CERRADO el 2026-12-31.** La tarjeta de alternativa tiene «Usar esta
   mezcla» (`components/racion/OpcionesModal.tsx`), en las dos pantallas. Lo que escribe no es una orden que el
   motor ignore: el explorador publica el trío exacto con que calculó esa variante (`aplicar.disponibles` /
   `.estacionales` / `.excluidos`) y el formulario lo vuelca tal cual, por eso la prueba de ida y vuelta puede
   comparar los `ig` ordenados y el `costoKgMateriaSeca` en vez de conformarse con «probablemente salga igual»
   (`tests/diet-options.test.ts`). Con eso se cerraron también dos huecos que hacían inútil el botón: en el estado
   por defecto de la calculadora (catálogo abierto, `disponibles` vacío) `explorarOpciones` salía antes de
   buscarlas y no había nada que aplicar, y las variantes no heredaban los descartes que el productor ya había
   hecho —aplicar una tarjeta devolvía ingredientes que él había quitado a propósito.
6. **El tope de 10 alimentos no es un campo del formulario**: vive en `MAXIMO_ALIMENTOS_POR_MEZCLA`. Subirlo no
   es un preference del productor —la mezcla sigue cerrando igual de barata con más renglones—, y el motivo del
   tope es que el plato se pueda pesar en el galpón: más de diez filas vuelve el reparto lento y propenso a error.
   Si alguna vez se ofrece, tiene que ser con esa advertencia, no como un número suelto.

7. **El precio escrito en el formulador vive en la sesión (`precios=`), no en la bodega — CERRADO el 31-dic.** El
   productor lo pidió como defecto («cambiar el precio de los alimentos seleccionados») y lo era: la fila de un saco
   registrado ni siquiera ofrecía el campo editable, porque el motor siempre prefirió el número del saco
   (`diet-calculator.ts:509`, `fila.precioKgTalCual ?? sinBodega ?? 0`) sobre lo escrito en pantalla. Ahora la
   pantalla lee la despensa (`GET /api/produccion/alimentacion?days=30`), resuelve el saco de la clase
   (`sacoDe`, con preferencia por el que tiene stock) y escribe por la misma autoridad que inventarios
   (`PUT /api/produccion/alimentacion`, convirtiendo $/kg ↔ la unidad del costal con `normalizeFeedQuantityToKg`),
   refresca página y mezcla, y **dice** cuando el número no pudo quedar guardado —rol sin permiso, sin saco, o
   unidad que no declara su peso— en vez de callarlo.
8. **Los seleccionados se administran en la ventana compartida, y la ficha de cada alimento se abre desde su
   nombre — CERRADO el 31-dic.** `/formulador` dejó de tener buscador propio: consume `AlimentosEntrada`,
   `AlimentosModal` y `FichaAlimento` de `src/components/racion`, y `src/components/FeedPicker.tsx` se borró
   (estaba en el commit pero ninguna pantalla lo importaba). Lo que solo tiene la cuenta entra por props
   opcionales (`enBodega`, `notaPrecio`, `guardandoPrecio`, `onAbrirFicha`) y no por un segundo componente, para
   que la regla del alimento —un precio, un origen, una frecuencia— siga escrita una vez. El primer commit dejó el
   acceso solo desde «Ver mi lista»; `07f77e5` añade el que el pedido nombraba literalmente: el **nombre de la fila
   dentro del plato** es botón y abre la misma ficha (`ListaIngredientes` gana `onAbrirFicha` opcional; la pública
   no lo pasa, así que su renglón sigue siendo texto porque no hay saco de la finca que corregir sin sesión).
9. **Duplicado de `ListaExcluidos` en la cuenta — CERRADO el 31-dic.** Se renderizaba dentro de la tarjeta del
   plato y también dentro del buscador compartido; quedó solo en `AlimentosEntrada`, que es la columna fija de las
   dos pantallas.

Abiertos que esta tanda **no** cerró, para que no se lean como hechos: **(a)** la mezcla buena no se queda
guardada —aplicar una alternativa cambia el plato de la sesión, no crea una formulación en `feed_diets`, así que
se pierde al cerrar la pestaña; **(b)** la marca «de mi finca» de la calculadora pública no aterriza en
`feed_inventory` cuando el productor se registra, porque la pública no tiene cuenta ni sesión que la escriba; y
**(c)** la ventana de alternativas es controlada desde `RacionCalculator` (el panel ya no decide cuándo se abre),
que es lo que impide que reaparezca encima del plato recién elegido —medido en producción con el diseño anterior,
`dialogoCerrado: false`— pero deja como contrato de fuente, no como prueba de render, porque no hay arnés de React en
el repo. **(d)** la ficha del formulador muestra el maestro y no lo edita: `MaestroAlimentosTable` escribe con
`expectedUpdatedAt` y exige fuente por número; reimplementar ese candado dentro de la calculadora partiría la
curaduría en dos pantallas que se pisan. Quien puede curar el maestro recibe el enlace a su pantalla (el mismo gate
de `/configuracion/maestro-alimentos`, `canManagePlatformTenants`, dicho desde el servidor) y llega **con la clase
buscada** (`?q=IG-013`, sembrado en el mismo `useState` que escribe el productor, como `initialQuery` del
inventario de alimentación). **(e)** la
ficha no funda un saco que no existe: sin `feed_inventory.id` no hay editor, y el alta sigue viviendo en «Qué hay
que conseguir», que ya pide clase, $/kg y stock inicial. Dos caminos de alta en la misma pantalla serían dos
validaciones del mismo número.

## 10. Decisiones tomadas en nombre del usuario (para vetar)

1. **Restricción, no preferencia** (§2.1): «lo que marcaste» limita el candidato. Se eligió por coherencia
   con «la mezcla solo usa lo que marcaste»; si se quiere que sea un priorizar y no un filtro, cambia
   `prepararCandidatos` y las invariantes, no la pantalla.
2. **La zona la decides tú marcando** (§2.6): nada de regionalidad inventada en el maestro.
3. **«A veces» por chip** como única estacionalidad honesta.
4. **La etapa sigue siendo selector** (§5.2).
5. **`sugerencias[].id` viaja al público** (§7.5): única pieza de identidad del maestro en el payload de
   ración, necesaria para la pulsación «Agregar»; el picker público ya publica ids. Si se veta, la
   alternativa es que la sugerencia lleve solo `nombre` y la pantalla resuelva la id contra el picker — con
   riesgo de empate de nombres.
6. **El dinero de rebaño es aritmética de pantalla sobre el DTO recortado** (§7.6): el número de aves no se
   envía al servidor, así que la consulta pública sigue sin guardar nada del rebaño.

## 11. Criterio de aceptación reemplazado por las seis correcciones (2026-12-30)

§8 pedía «resultado idéntico al de hoy» como prueba de no regresión. Ese criterio queda **sin efecto** para las
mezclas: cinco de las seis correcciones cambian el plato deliberadamente, y un test que exija igualdad con la
mezcla anterior congelaría exactamente el defecto que el productor reportó. Lo que se verifica ahora son
invariantes estructurales, más el antes/después dicho con número en los casos guardados.

1. **Un solo balanceado por etapa** — la mezcla contiene cero o una fila de clase concentrada, y si el productor
   marcó alguna válida para la etapa, esa (y solo esa) entra. Escalera de elección: marcado > declarado para la
   etapa > universal; un marcado «a veces» no bloquea el de la etapa, y un marcado excluido no deja el plato sin
   balanceado: entra otro válido. (`tests/concentrado-por-etapa.test.ts`)
2. **Tope de 10 alimentos por mezcla** — `mezcla.length <= MAXIMO_ALIMENTOS_POR_MEZCLA`, no igualdad. El tope no
   es lineal, así que se poda y se resolvió de nuevo; medir «igual que antes» era imposible por construcción.
   (`tests/public-racion-tool.test.ts`)
3. **Cero familias repetidas en dos presentaciones** — la fresca gana: si la misma familia llega fresca y seca,
   la fresca se calcula en fresco y la conversión a materia seca queda dicha en la nota, no silenciada.
4. **El kilo fresco no se tasa como deshidratado** — nunca por encima del 50 % del precio de su hermana seca; el
   dato que le falta a una presentación se estima desde la otra y se publica como supuesto. Sin ancla afirmada no
   se infla un costo: se baja el que estaba mal tasado.
5. **Toda candidata nombrada** — cada fila que el motor recibió está en la mezcla o en `excluidas` con su motivo,
   incluidas las que llegaron al optimizador y salieron en cero o no cerraron. El panel promete eso y antes se
   rompía en silencio.
6. **Lo que el productor quita se ve y se devuelve** — la exclusión manual es reversible desde la misma pantalla
   (fila por fila y en bloque) en las dos interfaces; antes era estado invisible.

**Se retiró «Reemplazar por…» de la tarjeta del ingrediente** (decisión del productor, 2026-12-30): elegía un
alimento a ciegas —sin decir a cuánto ni qué cambia en el plato— y dejaba la exclusión de la fila original detrás,
así que confundía más de lo que aportaba. El mismo caso se cubre con «Quitar» + agregar desde el buscador, que ya
tiene el precio y la nota a la vista; `ReemplazarPor.tsx` se borró y ninguna de las dos pantallas ofrece el botón.

Pruebas de las invariantes: `tests/concentrado-por-etapa.test.ts`, `tests/diet-calculator.test.ts` (el puente de
precio por escalera completa, no solo la función pura), `tests/formulador-dieta.test.ts`,
`tests/public-racion-tool.test.ts`, `tests/lo-que-tengo-ui.test.ts`. Las expectativas que §8 fijaba sobre cifras
de mezcla concretas se reescribieron como invariantes (gramos compensados, etiqueta dinámica de consumo, tolerancia
numérica) y cada una dice en el comentario la fecha y el número medido.

## 12. La limpieza de una sola vista (2026-12-30, diez puntos del productor)

Petición: «que la interfaz esté limpia pero entregue los datos necesarios de una sola vista». Diez puntos, cada
uno con su superficie:

1. **`De tu finca / comprado` → `Origen`** — `TarjetasResumen.tsx` (`const TITULO_ORIGEN = "Origen"`). El nombre
   viejo describía dos valores de un campo en vez de nombrar el campo.
2. **Notas a tooltip en campo y resultado** — el `Tooltip` compartido de `components/ui.tsx` es ahora la única
   forma de decir qué es cada cifra: `Campo.tsx` (ayuda del campo), `PerfilMezcla.tsx` (las nueve cifras, con la
   etiqueta como disparador y subrayado punteado), `BarraPromedios.tsx`, `ListaIngredientes.tsx` (la nota del
   renglón: fresco equivalente, «secar» y dato prestado de la hermana, todo en UN tooltip), `PasoAlimentos.tsx`,
   `MisAlimentosModal.tsx`, `ListaExcluidos.tsx`. Regla que se respetó: el disparador con `children` nunca lleva
   `aria-label`, así que el hijo siempre aporta texto visible, y ningún tooltip vive dentro de un `<button>` —por
   eso «qué significa dato pendiente» se dice al lado de las píldoras, no dentro de ellas.
3. **Las tres tarjetas del resultado, en una fila en PC** — `TarjetasResumen.tsx`. El defecto era de Tailwind 4:
   un elemento nunca es su propio contenedor, así que `@container` y la rejilla `@md:grid-cols-3` tienen que ir en
   elementos distintos. El test lo fija con una expresión regular sobre el fuente, no con una captura.
4. **Barra de los dos promedios debajo de las tarjetas** — `BarraPromedios.tsx`: qué cuesta el kilo de alimento que
   entra y qué cuesta el kilo de producto que sale, con la conversión escrita entre los dos. Ninguno de los dos se
   rellena a la fuerza: si la curva de la raza no llega a la etapa, dice «Sin dato» y el por qué.
5. **Tarjeta de ingrediente en dos líneas** — `ListaIngredientes.tsx`, rejilla `@xl:grid-cols-2 @4xl:grid-cols-3`
   dentro de `@container`: la columna pública estrena dos por fila y la de la cuenta, tres.
6. **Los pasos al inicio** — franja `Cinco pasos, en orden` en el encabezado (`page.tsx`, vía el nuevo
   `headerAside` de `LegalPage.tsx`). Los cinco nombres son los títulos reales de las tarjetas y las mismas
   `name` del `HowTo` del JSON-LD: lo que se lee arriba, lo que se toca en el medio y lo que Google ve son la
   misma frase, escrita una vez.
7. **Subtítulo y viñetas reales en las notas del resultado** — `FranjaMetodo.tsx` gana «Lo que se tuvo en cuenta»
   con puntos terracota del mismo marcador que usan el llamado a la acción y los límites; el bloque de cifras del
   plato lleva su título («Cómo quedó el plato») en `PanelResultado.tsx`.
8. **La invitación sin rodeos** — «¿Y esto con tus números?» con cuatro bullets de qué hace la cuenta y el botón
   «Crear mi granja gratis». Salió la frase anterior («Lo que falta aquí es lo que hace la cuenta»), que era un
   acertijo.
9. **El bloque bajo el acordeón técnico** — pasó a `<section>` con título propio («Lo que hay que saber antes de
   usar la cifra»), seis límites en negrita y cero siglas fuera del `<details>`; la versión técnica quedó como
   `<dl>` de cuatro términos en vez de columna de párrafos.
10. **Título y descripción como gancho, sin el hueco del lado** — `heading` nuevo, descripción que dice qué hace,
    y el espacio vacío del encabezado ocupado por la franja de pasos en rejilla
    `xl:grid-cols-[minmax(0,44rem)_minmax(0,22rem)]`.

**Falla propia, corregida antes de commitear:** los tooltips de varias líneas se escribieron como
`<Tooltip text="…" + "…">`, que no es JSX válido (la concatenación necesita llaves). `tsc` lo devolvió como 14
errores de parseo en cuatro archivos; la suite de contratos NO lo detecta porque lee el fuente como texto, y ese
es el límite de este tipo de prueba — hay que correr el verificador de tipos, no solo los tests. Además
`alerta: fila.requiereProceso` chocó contra el tipo (`boolean | undefined` en un campo opcional).

**Verificado:** `tsc --noEmit` en 0; 31 contratos de `tests/lo-que-tengo-ui.test.ts` y 5 de
`tests/costo-producto.test.ts` verdes; `eslint` sin errores en los 12 archivos tocados (queda el aviso preexistente
del `<img>` de la ilustración); en vivo, la página pública en 200 con el título nuevo, la franja de pasos y el
bloque de límites, y los 18 chunks del resultado compilados con la copia nueva. La verificación visual del panel de
resultado se hizo contra producción después del despliegue (§13 en `docs/deployment.md`). El motivo declarado
entonces —que `/api/public/racion` respondía 503 por faltar `RATE_LIMIT_HMAC_SECRET`— **estaba mal medido**: en
no-producción sin host de Redis el límite se abre (`src/lib/rate-limit.ts:169-174`), así que el cortocircuito no
es ese. Medido el 2026-12-31 sobre el mismo `next dev -p 3005`: `/api/health` responde `{"ok":false}` en 500 y
`/api/public/alimentos` en 503, mientras el `DATABASE_URL` de `.env.local` conecta bien desde el host. El bloqueo
real son las variables que ese archivo no define —`TENANT_DATABASE_URL` y `CONTROL_DATABASE_URL`—, que hacen que
`runtimePool` rechace conectar antes de cualquier consulta (`src/db/runtime-pool.ts:36-42`, «es obligatorio»).
Queda como hueco de configuración local, no del producto: para ver la pantalla en desarrollo hay que definir esas
dos URLs con roles que pasen la verificación de `runtimePool`.
