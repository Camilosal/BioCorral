# Dietas guardadas — spec: la mezcla elegida deja de ser efímera

**Estado:** diseño aprobado, sin implementar. Este documento es la fuente del plan de ejecución
(`docs/plan-dietas-guardadas-ejecucion.md`), no un resumen de él.

**Objetivo:** que «esta es la ración que voy a dar» quede registrado en la base de datos y produzca
consumo, sin sesión en la calculadora pública y sin una tabla `feed_diets` que hoy no existe.

## 0. Lo que pidió el productor y las dos decisiones que cierran el diseño

El hueco quedó nombrado en `docs/plan-calculadora-lo-que-tengo.md` §9.1: la pantalla calcula, muestra y
nunca guarda. Quien formula hoy anota el plato en papel y después tiene que repetir la mezcla, renglón por
renglón, en Inventarios → Alimentación.

Dos decisiones tomadas por el productor, no por quien escribe:

1. **Guardar = activar programa.** Al guardar, el plato reemplaza las filas `feed_programs` de esa etapa y
   desde el día siguiente el catch-up materializa `consumo_programa` y descuenta stock. Se descartó
   «registrar y activar aparte» y «solo `feed_programs` sin tabla nueva».
2. **Borrador anónimo en servidor.** La calculadora pública guarda el plato en una tabla sin `farm_id` y
   entrega un enlace; al crear cuenta, el borrador se importa. Se descartó «URL compartible + CTA» y
   «localStorage + sincronizar».

## 1. Lo que ya existe y no se reimplementa

Cada renglón verificado en el árbol actual; si una de estas afirmaciones falla al implementar, el plan está
mal y hay que corregirlo acá, no rodear el hecho.

| Pieza | Dónde | Qué aporta |
|---|---|---|
| Activación de un programa por etapa | `src/app/api/produccion/etapas/[id]/programa/route.ts:36-88` | POST con `body.entries = [{feedId, dailyAmountPerHen}]`, valida, **borra y reinserta** todas las filas de la etapa, llama `markFeedingProgramsReviewed()` y devuelve 201. Eso es exactamente «activar». |
| Validación de entradas | `src/lib/feeding/program-validation.ts` (`normalizeProgramEntries`, `withDerivedPercentages`, `findMissingFeeds`, `findBlockedFeeds`, `MAX_GRAMS = 9999.99`) | Deriva el porcentaje de los gramos, rechaza alimentos inexistentes o `NO USAR`, tope por fila. |
| Ejecución del programa | `src/lib/feeding/runProgram.ts:100-229` | Catch-up con `pg_advisory_xact_lock(hashtextextended('feed-program:' + farmId, 0))`, arranca de `max(appSettings['feeding.program_checkpoint_date'], MAX(feed_movements.date))`, salta días ya cubiertos por `consumo_manual`, escribe `movementType: "consumo_programa"` y descuenta stock **permitiendo saldo negativo** (`deductStockWithoutFloor`, L213-218). |
| Crear el saco que falta | `src/app/api/produccion/alimentacion/route.ts:153-270` | POST `{standardCatalogId, name, unit, costPerUnit, currentStock}`. Un saco vinculado a clase **no** guarda categoría ni tipo (`drizzle/0080`). Siempre inserta: no deduplica. |
| Consulta de la calculadora | `src/lib/feeding/diet-query.ts` (`leerConsultaRacion`) | parsea y valida los parámetros de URL, con `idsDelMaestro` para rechazar códigos inventados. |
| Fila de mezcla | `src/lib/feeding/diet-calculator.ts:64-65, 90-101` y el mapeo en `src/app/(app)/formulador/_components/FormuladorRacionClient.tsx:680-696` | `ig` (clave de cálculo), `clase` = código del maestro `IG-###` o `null`, `nombre`, `participacionTalCualPct`, `precioKgTalCual`, `deLaFinca`, `origen` (`ficha`/`catalogo`), `camposEstimados`. |
| Especies y etapas canónicas | `src/lib/configuration/stage-nutrition-references.json` (15 filas: `species`, `stageKey`, `stageLabel`, `minWeeks`, `maxWeeks`) y `NUTRITION_STAGES` | El vocabulario estable. Las etapas de finca son filas `catalogos` con `category='etapa_crecimiento'`, `tipo`=especie y `unique (farm_id, category, value)` (`src/db/schema.ts:881-910`). |
| Escudo de costos | `src/lib/api-handler.ts:43-60` (`FINANCE_ONLY_FIELDS`) | Ya incluye `costokgtalcual`, `costokgmateriaseca`, `costoporkilogramomateriaseca`, `costokiloproducto`, `preciokgtalcual`, `producto`. La redacción compara el nombre de campo **en minúsculas** del JSON de respuesta: basta nombrar el DTO con esos nombres para heredarla. |
| Límite por IP | `src/lib/rate-limit.ts:58` (`getClientIp`), `:81` (`buildRateLimitKey` con HMAC de `RATE_LIMIT_HMAC_SECRET`), `:202` (`rateLimitResponse`) | Usado por `src/app/api/public/racion/route.ts:20-26`. |
| Token anónimo | `src/lib/export/auth.ts:119-121, 156-160` | `crypto.randomBytes(24).toString("base64url")`, se guarda `sha256` (`hashExportToken`) y un `tokenPrefix` de 12 chars para mostrarlo. |
| Alcance por finca | `src/db/schema.ts:114-119` (`farmIdCol`) + `runWithFarmContext` en `api-handler.ts:395` | `farm_id` sale del GUC `app.current_farm_id`; ninguna ruta recibe `farmId` en el cuerpo. |

**Lo que NO existe y este incremento crea:** las tres tablas, el resolver `(especie, stage_key) →
catalogos.id`, las seis rutas y el permiso de escritura de `/api/formulador`.

## 2. Tablas

`drizzle/0083_dietas_guardadas.sql`, número libre verificado (`ls drizzle/*.sql | tail -1` → 0082).

### 2.1 `feed_diets` — el plato, con su intención

```sql
create table if not exists public.feed_diets (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null default coalesce(nullif(current_setting('app.current_farm_id', true), '')::uuid,
                                          '00000000-0000-0000-0000-000000000001'::uuid),
  nombre varchar(120) not null,
  especie varchar(20) not null,
  stage_key varchar(40) not null,
  stage_catalogo_id uuid references public.catalogos(id) on delete set null,
  batch_id uuid references public.broiler_batches(id) on delete set null,
  gramos_por_animal numeric(6,2) not null,
  animales integer not null,
  costo_kg_tal_cual numeric(12,4) not null,
  costo_animal_dia numeric(12,4) not null,
  insumos jsonb not null,
  revision integer not null default 1,
  estado varchar(12) not null default 'guardada',
  origen_borrador_hash char(64),
  created_by uuid references public.users(id) on delete set null,
  created_at timestamp not null default now(),
  updated_at timestamp not null default now(),
  activated_at timestamp,
  constraint feed_diets_estado_check check (estado in ('guardada', 'activa', 'reemplazada')),
  constraint feed_diets_gramos_check check (gramos_por_animal > 0 and gramos_por_animal <= 9999.99),
  constraint feed_diets_animales_check check (animales > 0)
);

create index if not exists feed_diets_stage_idx on public.feed_diets (farm_id, stage_key, revision desc);
create index if not exists feed_diets_batch_idx on public.feed_diets (batch_id) where batch_id is not null;
create unique index if not exists feed_diets_unica_activa_idx
  on public.feed_diets (farm_id, stage_catalogo_id) where estado = 'activa';
```

Por qué cada columna, y por qué no más:

- **`stage_key` además de `stage_catalogo_id`.** La fila de catálogo la borra el productor o la renombra; la
  clave canónica es lo que permite decir «postura» dentro de tres años y resolver el costo histórico. El FK
  es `set null`, no `cascade`: borrar una etapa no debe borrar el registro de lo que se dio de comer. Si la
  etapa muere, la dieta queda huérfana de etapa pero viva como testimonio, y el índice
  parcial de unicidad simplemente deja de aplicarle (dos `null` conviven en un índice único de Postgres, que
  es correcto: sin etapa no hay programa que pisar).
- **`insumos jsonb`.** Es la consulta validada entera (`disponibles`, `excluidos`, `precios`, `fresco`,
  `tope`, `opciones`, `gramos`), no el resultado. Con el resultado solo se podría mostrar el plato; con la
  consulta se puede recalcular dentro de seis meses y ver qué cambió.
- **`revision`.** Por `(farm_id, stage_key)`单调 creciente. La pantalla lista «Postura · rev 3 (activa)», y el
  historial de una etapa se lee sin tabla aparte.
- **`costo_kg_tal_cual` / `costo_animal_dia`.** Se guardan porque son la promesa económica que motivó el
  cambio: si mañana el precio del maíz sube, hay que poder decir «esta mezcla se activó costando X».
- **`origen_borrador_hash`.** Liga la dieta guardada con el `public_ration_drafts.token_hash` del que vino,
  para que el embudo «calculó sin cuenta → creó cuenta → guardó» sea medible sin tabla intermedia.
- **Sin `nutrientes jsonb`.** El detalle proteica/energía/calcio se recalcula desde `insumos`; guardarlo
  sería la segunda copia del mismo número, que es exactamente el defecto que cerró `drizzle/0080`.

### 2.2 `feed_diet_items` — por qué una tabla y no un `jsonb`

```sql
create table if not exists public.feed_diet_items (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null default coalesce(nullif(current_setting('app.current_farm_id', true), '')::uuid,
                                          '00000000-0000-0000-0000-000000000001'::uuid),
  diet_id uuid not null references public.feed_diets(id) on delete cascade,
  ordinal smallint not null,
  ig varchar(12) not null,
  feed_inventory_id uuid references public.feed_inventory(id) on delete set null,
  nombre varchar(200) not null,
  gramos_por_animal numeric(6,2) not null,
  participacion_tal_cual_pct numeric(5,2) not null,
  precio_kg_tal_cual numeric(12,4),
  de_la_finca boolean not null default false,
  origen_precio varchar(12) not null,
  campos_estimados jsonb not null default '[]'::jsonb,
  constraint feed_diet_items_ordinal_unique unique (diet_id, ordinal),
  constraint feed_diet_items_gramos_check check (gramos_por_animal >= 0),
  constraint feed_diet_items_origen_check
    check (origen_precio in ('bodega', 'declarado', 'referencia'))
);

create index if not exists feed_diet_items_ig_idx on public.feed_diet_items (ig);
create index if not exists feed_diet_items_saco_idx on public.feed_diet_items (feed_inventory_id)
  where feed_inventory_id is not null;
```

Dos preguntas que el `jsonb` no deja responder y el productor sí va a hacer:

1. «¿Cuántos lotes comieron maíz desde que activé esto?» → `select … where ig = 'IG-012'`.
2. «¿Qué filas del maestro se curaron después de que yo las copiara?» → `feed_inventory_id set null` señala
   el saco que ya no existe; con un blob, la fila muerta es invisible.

`ig` es la clave de cálculo (`IG-###` o el id del producto propio), `feed_inventory_id` el saco concreto que
se abrió en el momento de activar. Los dos: el primero sobrevive al saco. `nombre`,
`gramos_por_animal` y `precio_kg_tal_cual` son **instantánea**, no referencia: lo que el plato prometía al
activarse es un hecho histórico aunque el saco cambie.

`gramos_por_animal` admite `0` porque el plato muestra esa fila (`FormuladorRacionClient.tsx:684` usa
`gramosPorAve.get(l.ig) ?? 0`); lo que no admite el motor es enviarla al programa, y por eso §4.1 paso 6 la
descarta antes de aplicar. La tabla guarda lo que se vio, el programa escribe lo que se come.

**`farm_id` acá no es redundancia con el cascade de `diet_id`.** Medido sobre `el_gallinero`: de las **107**
FKs que apuntan a una tabla con `farm_id`, **cero** salen de una tabla que no lo tenga. Es un invariante
forzado por `prepare_farm_lifecycle_purge` (`drizzle/0036_farm_lifecycle.sql:292-319`): cuando el hijo no tiene
`farm_id`, la función no puede distinguir un cruce de inquilino de una referencia normal y aborta con
`FARM_LIFECYCLE_CROSS_TENANT_REFERENCE`, o sea que **borrar una finca dejaría de ser posible** en cuanto
alguien tuviera una dieta guardada. La columna además es gratis: la escribe el mismo `farmIdCol()` que escriben
las demás y la llenan el GUC de sesión.

### 2.3 `public_ration_drafts` — el plato de quien no tiene cuenta

```sql
create table if not exists public.public_ration_drafts (
  id uuid primary key default gen_random_uuid(),
  token_hash char(64) not null unique,
  token_prefix varchar(12) not null,
  consulta jsonb not null,
  resultado jsonb not null,
  nombre varchar(120),
  ip_hash char(64) not null,
  expires_at timestamptz not null,
  claimed_farm_id uuid,
  claimed_diet_id uuid,
  created_at timestamptz not null default now(),
  constraint public_ration_drafts_nombre_check check (nombre is null or char_length(nombre) <= 120)
);

create index if not exists public_ration_drafts_expires_idx on public_ration_drafts (expires_at);
create index if not exists public_ration_drafts_ip_idx on public_ration_drafts (ip_hash, created_at desc);
```

**Sin `farm_id`, a propósito.** No hay finca todavía; poner la columna vacía obligaría a un `null` que todo
consumidor tendría que manejar. `claimed_farm_id` es `uuid` sin FK: la tabla vive antes que la sesión y no
puede prometer que esa finca exista mañana.

- `claimed_farm_id` y `claimed_diet_id` son `uuid` pelados, sin FK, por la misma razón que §2.2: esta tabla
  **no tiene `farm_id`** —no hay finca todavía— y una FK suya hacia una tabla que sí lo tiene activaría el
  aborto del purgado de fincas. Son punteros informativos; lo que se borra en cascada es lo otro. Antes de
  escribir esta línea se verificó el invariante (0 de 107) y no se decidió por gusto.
- `token_hash` (sha256 del token) y nunca el token: si alguien lee la tabla, no obtiene acceso a los
  borradores. El token se entrega una sola vez, en la respuesta del POST.
- `ip_hash` = HMAC con `RATE_LIMIT_HMAC_SECRET` (el mismo material que `buildRateLimitKey`), no la IP cruda:
  es dato personal de un visitante anónimo y solo se necesita para agrupar abuso.
- `expires_at` = 90 días. Se purga con `delete … where expires_at < now()` en la misma ruta que crea, sin
  cron nuevo.
- `consulta` y `resultado` se guardan los dos: la consulta es lo que se importa al crear cuenta; el resultado
  es lo que el visitante vio y lo que hace creíble el enlace compartido.

## 3. El resolver de etapa: `(especie, stage_key) → catalogos.id`

No existe y es obligatorio: `feed_programs` cuelga de `catalogos.id`, pero la calculadora entera trabaja con
`stageKey` canónico (`FormuladorRacionClient.tsx:120-123, 837-840`). Nadie une los dos mundos hoy.

Módulo nuevo `src/lib/feeding/stage-catalog-resolver.ts`:

```ts
export type ResolucionEtapa =
  | { ok: true; stageCatalogoId: string; etapa: { id: string; value: string } }
  | { ok: false; motivo: "sin_etapa" | "ambigua"; etapas: Array<{ id: string; value: string; minWeeks: number | null; maxWeeks: number | null }> };

export async function resolverEtapaDeStageKey(
  farmId: string, especie: FeedingSpecies, stageKey: string,
): Promise<ResolucionEtapa>;
```

Regla, en este orden y sin excepciones:

1. Leer `catalogos` con `category = 'etapa_crecimiento'`, `is_active = true` y especie resuelta con
   `getStageSpecies` (`src/lib/feeding/stage-species.ts:19-36`) — no comparar `tipo` a mano, que la función
   ya cubre las filas legacy sin `tipo`.
2. Ventana canónica de `stageKey` desde `NUTRITION_STAGES`; `maxWeeks` nulo = `Infinity` en ambos lados.
3. Candidata = fila cuyo solapamiento de semanas con la ventana canónica sea `> 0`.
4. Elegir el solapamiento máximo. **Empate → `ambigua`.** Cero candidatos → `sin_etapa`.
5. Nunca crear la fila de `catalogos`. La app no inventa etapas del productor; le devuelve la lista y le
   pide que publique la etapa que falta (`POST /api/produccion/etapas`).

Por qué solapamiento y no pareo de texto: sembrado y canónico coinciden al día —`Pollito` 0-6 =
`gallina_cria` 0-6, `Juvenil` 6-18 = `gallina_levante` 6-18, `Pre-postura` 18-20 y `Postura` 20+ (`src/lib/feeding/default-tenant-seed.ts:381-440`)—
y el pareo por nombre se rompe con el primer «Levante 6-20» que escriba una finca, que empata con dos etapas
y debe preguntar, no adivinar. El solapamiento se equivoca hacia la pregunta, que es el error barato.

El error devuelto lleva `etapas` siempre, para que la pantalla nombre qué elegir en vez de decir «etapa no
válida».

## 4. Endpoints

Seis rutas. La séptima que contempló el diseño (`POST /api/formulador/dietas/desde-borrador`) se eliminó:
era un segundo camino de escritura, más débil que el primero. Importar un borrador ahora solo rellena el
formulario y recalcula con la despensa real; el写 final es siempre `POST /api/formulador/dietas`. Así el
precio declarado por un anónimo nunca entra en un saco sin que la pantalla lo muestre recalculado.

### 4.1 `POST /api/formulador/dietas` — guardar y activar

`withApiHandler`, permiso `production:write` (nueva línea en la rama de escritura de `api-rbac.ts`, ver §6).
Cuerpo:

```jsonc
{
  "nombre": "Postura económica 2026-12",
  "especie": "gallina",
  "stageKey": "gallina_postura",
  "lote": "8b1c…",                    // opcional, broiler_batches.id
  "animales": 120,
  "gramosPorAnimal": 118,
  "consulta": { /* la consulta validada de diet-query, tal cual */ },
  "lineas": [
    { "ig": "IG-012", "clase": "IG-012", "nombre": "Maíz amarillo", "gramosPorAnimal": 55,
      "participacionTalCualPct": 46.6, "precioKgTalCual": 2100, "deLaFinca": true,
      "origenPrecio": "bodega", "camposEstimados": [] }
  ],
  "costoKgTalCual": 2035.4,
  "costoAnimalDia": 240.2,
  "origenBorradorToken": "rac_…"      // opcional; la marca como reclamada
}
```

Validaciones y orden dentro de una transacción que toma
`pg_advisory_xact_lock(hashtextextended('feed-program:' + farmId, 0))` — la **misma llave** que
`runProgram.ts:106`, para que una activación no se intercale con un catch-up en curso:

1. `lineas` no vacía, ≤ 40 filas, cada `gramosPorAnimal ≤ 9999.99` (respeta `MAX_GRAMS` y el tope de
   ingredientes que ya fija `dieta-disponibles.test.ts`).
2. `resolverEtapaDeStageKey` → si no es `ok`, **409** con `{ error, motivo, etapas }`.
3. Insertar/identificar sacos: por cada línea con `clase` no nula, buscar
   `feed_inventory` de la finca con `standard_catalog_id = clase`; si no hay, crearlo con `unit='kg'`,
   `currentStock=0` y `costPerUnit = precioKgTalCual`. Los campos que escribe son los que ya escribe
   `guardarEnInventario` (`FormuladorRacionClient.tsx:372-400`), no una regla nueva. Las líneas sin `clase`
   (producto propio declarado a mano) **requieren** `feed_inventory_id` explícito o se rechazan con 400 que
   nombra la fila: sin saco no hay programa.
4. `insert feed_diets` con `revision = max(revision)+1` de `(farm_id, stage_key)` e `estado='activa'`, más
   sus `feed_diet_items`.
5. `update feed_diets set estado='reemplazada', updated_at=now() where farm_id=… and stage_catalogo_id=…
   and estado='activa' and id <> nuevo` — dentro de la misma transacción, para que el índice único parcial
   sea el backstop y no el mecanismo.
6. Reemplazo del programa: **reutilizar la lógica de la ruta existente**, no copiarla. Se extrae
   `aplicarProgramaEtapa(tx, stageCatalogoId, entries)` a `src/lib/feeding/program-apply.ts` y la consumen
   tanto `produccion/etapas/[id]/programa` como esta ruta. Las entradas son
   `{ feedId: sacoResuelto, dailyAmountPerHen: gramosPorAnimal }` en gramos —`normalizeProgramEntries`
   (`src/lib/feeding/program-validation.ts:22-37`) exige `0 < gramos ≤ 9999.99` y **rechaza repetir un
   `feedId`**— así que antes de aplicar hay que: (a) tirar las líneas con `gramosPorAnimal = 0`, que son
   instantánea del plato pero no van al comedero (si todas son 0, 400), y (b) **sumar** las líneas que
   resuelven al mismo saco, que es lo que pasa cuando un producto propio y su clase caen en la misma ficha.
   El porcentaje lo deriva `withDerivedPercentages` y la suma da 100,00 con el residuo en el mayor componente.
   Los ítems se guardan los dos, sin fundir: lo que se pesó es historia; lo que se fusiona es la dosis.
7. `markFeedingProgramsReviewed(farmId)` al cerrar la transacción (fuera de `tx`, como hace hoy la ruta).

Respuesta 201: la dieta con sus ítems, el programa aplicado y `{"descontaraDesde": "2026-12-31"}` leído del
checkpoint efectivo, para que el diálogo de confirmación pueda decir desde cuándo cobra.

Errores: 400 (filas inválidas, línea sin saco), 404 (lote inexistente), 409 (etapa no resuelta o concurrente
que violó la unicidad), 429 si el rol no puede escribir.

### 4.2 `GET /api/formulador/dietas`

Permiso `inventory:read` (cubierto por la línea existente `api-rbac.ts:155`). Query: `etapa=<stageKey>` y/o
`lote=<id>`; sin filtros devuelve las activas y las 20 más recientes. Proyecta el DTO con los nombres que
`FINANCE_ONLY_FIELDS` ya redacta (`costoKgTalCual`, `precioKgTalCual`) más `costoAnimalDia`, que hay que
añadir a ese `Set` (una línea, con prueba que lo fije). Nunca devuelve `insumos` crudo en la lista: es un
blob grande y lo que se lee en una lista es el plato, no la receta.

### 4.3 `POST /api/formulador/dietas/[id]/activar`

`production:write`. Vuelve a aplicar una dieta vieja: misma transacción y mismo orden de §4.1 pasos 3-7, con
la diferencia de que los ítems ya tienen `feed_inventory_id` y solo hay que revalidar que el saco exista, no
crearlo. Si un saco fue borrado, se reintenta la resolución por `ig`; si tampoco hay clase, **409** nombrando
la fila: «Maíz amarillo ya no tiene ficha en tu inventario». No se activa un programa con huecos.

### 4.4 `DELETE /api/formulador/dietas/[id]`

`production:write`. **409 si `estado='activa'`** con el mensaje «desactiva o activa otra mezcla primero»:
borrar la activa dejaría `feed_programs` apuntando a un plato que nadie registró. Una `guardada` o
`reemplazada` se borra con `cascade` a sus ítems. No toca `feed_movements`: lo consumido ya es historia.

### 4.5 `POST /api/public/racion/guardar`

Sin sesión, fuera de `withApiHandler` igual que `api/public/racion/route.ts`, con `rateLimitResponse` en el
namespace **`public-racion-draft`**, ventana 1 h, **5 por IP**. Reutiliza `leerConsultaRacion` con
`precioObligatorio: true` e `idsDelMaestro`, recalcula con `calcularRacionPublica` (el servidor no confía en
el `resultado` que envía el cliente: se guarda lo que él calcula, y si el cliente mandó un `resultado`
distinto se ignora en silencio), inserta el borrador y devuelve `{ token, enlace, expiraEn }`.

El cuerpo no acepta `farm_id`, `email` ni ningún identificador: no hay nada que validar todavía.

### 4.6 `GET /api/public/racion/guardar/[token]`

Mismo namespace y límite. Busca por `hashExportToken(token)` —reutilizar la función, no escribir un sha256
paralelo—, devuelve 410 si `expires_at` pasó, 404 si no existe (mismo cuerpo y mismo tiempo de respuesta para
no regalar un oráculo de enumeración) y 200 con `{ nombre, consulta, resultado, reclamada: bool }`.

## 5. Pantalla

Mínimo que cierra el ciclo; no hay pantallas nuevas.

- **`/formulador`**: botón **«Guardar y activar»** en la tarjeta del plato, con diálogo de confirmación que
  nombre las dos consecuencias duras (§7), y debajo del plato la lista de mezclas de esa etapa (nombre,
  revisión, estado, gramos/animal, $/animal/día) con «Activar» en las inactivas.
- **`/inventarios/alimentación`** junto a `ApplyFeedingProgram`: «viene de la mezcla *Postura económica* ·
  deshacer». «Deshacer» activa la revisión `reemplazada` anterior si existe; si no, lleva a la pantalla de
  programas para escribir a mano. No promete borrar consumos ya materializados.
- **Calculadora pública**: «Guardar mi mezcla» → muestra el enlace con el token una sola vez, con el texto de
  que caduca en 90 días. Si llega con `?borrador=`, `/registro` y `/formulador` lo leen, rellenan el
  formulario y recalculan.

## 6. Registro y guardas

1. **`drizzle/0083_dietas_guardadas.sql`** — `create table if not exists` (idempotente) más un bloque
   `do $$` al final, en el idioma de `drizzle/0078_energia_aviar_restos_alimentarios.sql:96-143`, que aborta
   si:
   - `feed_diets` no tiene las 3 columnas ancla (`insumos`, `estado`, `stage_catalogo_id`);
   - existe más de una dieta `activa` por `(farm_id, stage_catalogo_id)` (no debe poder, pero si un despliegue
     a medias lo permitió, el índice único partial lo descubre acá antes de que la app escriba);
   - algún `feed_diet_items.origen_precio` sale del vocabulario;
   - `feed_diet_items` no tiene columna `farm_id` —el invariante de §2.2, que sin él rompe el purgado de
     fincas y solo se ve cuando ya es caro de corregir—.
   El archivo, una vez aplicado, **no se toca**: `migrate-prod.ts` guarda sha256 por archivo y editarlo
   Invalida el registro. Se abre 0084 si hace falta cambiar algo.
2. **`src/db/migrate-prod.ts`** — exportar `FEED_DIETS_MIGRATION_FILE = "drizzle/0083_dietas_guardadas.sql"`
   con su comentario de una línea y añadirlo al final de `ORDERED_MIGRATION_SCRIPTS` (después de
   `FEED_MASTER_CONCENTRATE_STAGE_MIGRATION_FILE`, línea 127).
3. **`src/lib/api-rbac.ts`** — en la rama de escritura, antes del `return null` (línea 312), y **antes** de
   `if (startsWithPath(pathname, "/api/produccion")) return "production:write"` para que la regla no quede
   huérfana de su vecina de lectura:
   ```ts
   if (startsWithPath(pathname, "/api/formulador")) return "production:write";
   ```
   Verificado: hoy la rama de escritura no tiene ninguna entrada para `/api/formulador`, así que un POST a
   cualquiera de esas rutas devuelve `null` → `hasApiPermission` falso → **403 silencioso**. Sin esta línea el
   incremento no funciona y ningún test de pantalla lo detectaría hasta producción.
   La lectura ya está cubierta por `api-rbac.ts:155` (`inventory:read`).
4. **`src/proxy.ts`** — verificado el predicado: `PUBLIC_EXACT.includes(pathname)` (línea 94) es igualdad
   exacta y `PUBLIC_PREFIXES.some(p => pathname.startsWith(p))` (línea 95) es prefijo sin normalizar. Las dos
   rutas públicas actuales (`/api/public/racion`, `/api/public/alimentos`) están en `PUBLIC_EXACT`, así que
   subirse al prefijo `/api/public/racion` no sirve: hay que declarar las dos rutas nuevas, cada una con el
   alcance justo:
   ```ts
   // PUBLIC_EXACT: el POST que crea el borrador.
   "/api/public/racion/guardar",
   // PUBLIC_PREFIXES: solo el subárbol del token, no cualquier `/api/public/racion/*` futuro.
   "/api/public/racion/guardar/",
   ```
   Abrir `"/api/public/racion/"` como prefijo sería más corto y está descartado: volvería pública, en silencio,
   cualquier ruta que alguien agregue debajo en el futuro. Las rutas autenticadas de `/api/formulador/dietas`
   **no** van en ninguna de las dos listas.
5. **`src/lib/api-handler.ts`** — `"costoanimaldia"` en `FINANCE_ONLY_FIELDS`.

## 7. Riesgos que el diálogo de confirmación tiene que decir

No son notas de release; son las tres cosas que un productor descubre caro si no están escritas en la
pantalla donde hace clic:

1. **Reemplaza el programa de la etapa para todos los lotes de esa etapa.** `feed_programs` cuelga de la
   etapa, no del lote: si dos parvadas están en «Postura», ambas pasan a comer esta mezcla.
2. **Descuenta inventario a partir del último día registrado, y puede dejar el saldo en negativo.**
   `runProgram.ts:213-218` resta sin piso por diseño; lo que no alcanzó en la bodega aparece como deuda, no
   como error.
3. **Los días ya cubiertos por consumo manual no se repiten** (`runProgram.ts` los salta), así que el efecto
   puede ser menor que «todos los días desde hoy». Decirlo evita la pregunta «¿por qué no me descontó ayer?».

Y lo que el sistema **no** hace, para que nadie lo asuma: no genera órdenes de compra, no toca el inventario
de aves, no borra movimientos antiguos.

## 8. Pruebas

TDD, una prueba escrita antes de cada implementación. Suite focal, no completa.

**`tests/dietas-guardadas-migracion.test.ts`** — ida y vuelta sobre `el_gallinero_test`:
- 0083 crea las tres tablas; aplicado dos veces no cambia nada ni lanza excepción.
- El índice único parcial rechaza dos `activa` en la misma `(farm_id, stage_catalogo_id)` y permite dos
  `guardada`.
- Borrar el `catalogos` de la etapa deja la dieta con `stage_catalogo_id` nulo y `stage_key` intacto.
- Borrar un saco deja `feed_diet_items.feed_inventory_id` nulo y conserva `ig` y el `nombre`.
- `public_ration_drafts` acepta una fila sin `farm_id` (no existe la columna: aserción por catálogo de
  `information_schema.columns`, no por prueba de inserción).
- **El purgado de finas sigue funcionando con datos en las tablas nuevas**: sembrar una dieta activa con sus
  ítems y su borrador reclamado, correr `purgeTestFarm(granja)` de `tests/helpers.ts` y exigir que termine sin
  `FARM_LIFECYCLE_CROSS_TENANT_REFERENCE` y que `feed_diets`/`feed_diet_items` queden en cero. Esta es la
  prueba que habría fallado con el diseño de `feed_diet_items` sin `farm_id`, y es la que hay que correr
  primero (§2.2).

**`tests/stage-catalog-resolver.test.ts`** — la parte con criterio:
- sembrado canónico: las cuatro etapas de `gallina` resuelven a su fila, sin ambigüedad.
- «Levante 6-20» junto a «Juvenil 6-18» para `gallina_levante` → `ambigua` con las dos candidatas.
- especie sin esa etapa publicada → `sin_etapa` con la lista de lo que sí tiene.
- fila legacy sin `tipo` pero con `value` «Postura gallina» → resuelta por `getStageSpecies`, no descartada.
- **Nunca** inserta en `catalogos`: conteo idéntico antes y después del caso `sin_etapa`.

**`tests/dietas-guardadas-api.test.ts`**
- `POST /api/formulador/dietas` con la mezcla de una sola línea: 201, una `feed_diets`, sus ítems,
  `feed_programs` reemplazado (filas viejas fuera), la dieta anterior `reemplazada`, y el saco creado con
  `current_stock = 0` y `unit = 'kg'`.
- Un segundo guardado de la misma etapa no deja dos activas.
- Línea sin `clase` ni `feed_inventory_id` → 400 que nombra la fila.
- Rol `operario` (sin `production:write`) → 403 en POST; rol sin `finance:read` en GET ve `costoKgTalCual` y
  `costoAnimalDia` redactados, y el plato igual.
- `DELETE` de la activa → 409; tras activar otra → 204 y sus ítems desaparecen por cascade.
- `activar` con un saco borrado y sin clase → 409 nombrando el alimento.
- Activación y catch-up: tras guardar, `runFeedProgramCatchup` materializa `consumo_programa` con los gramos
  de la dieta (esta es la prueba que cierra «guardar = activar», y es obligatoria).

**`tests/public-racion-borrador.test.ts`**
- POST anónimo → 200 con token de 32 chars base64url; la tabla guarda sha256, nunca el token (aserción
  directa sobre `token_hash`).
- El `resultado` enviado por el cliente no se persiste: se persiste el recalculado (mandar un costo
  imposible y comprobar el guardado).
- Sexta creación desde la misma IP en la ventana → 429.
- GET con token caducado → 410; token inexistente → 404 con el mismo cuerpo que caducado.
- `expires_at` ≈ now + 90 días.

**Pins de UI** (en `tests/lo-que-tengo-ui.test.ts`, que ya es el archivo de esta pantalla):
- `FormuladorRacionClient.tsx` contiene «Guardar y activar» y el texto del riesgo 1 y del riesgo 2.
- `PanelResultado.tsx` (pública) **no** contiene «Guardar y activar»: sin cuenta no hay programa que
  activar, y un botón que no puede cumplir es un botón mentiroso.
- Ninguna de las dos pantallas nombra una segunda calculadora: el pin de «una sola calculadora» sigue verde.

## 9. Criterio de aceptación

1. En `/formulador`, guardar una mezcla de la etapa Postura y al día siguiente ver en Inventarios →
   Alimentación los `consumo_programa` con exactamente los gramos de la mezcla, y el stock de cada saco
   reducido.
2. El mismo guardado desde un rol que no lee finanzas: la mezcla visible, los precios tachados, y el
   descuento ocurre igual (la redacción es de lectura, no de derecho a comer).
3. Calcular en `recursos/herramientas/calculadora-de-raciones` **sin cuenta**, guardar, abrir el enlace en
   incógnito y ver el mismo plato; crear cuenta con ese enlace y encontrar el formulario relleno y
   recalculado con los sacos de la finca.
4. Etapa no publicada en la finca → la app pregunta y nombra las etapas existentes; no inventa una fila de
   catálogo ni activa nada.
5. `npx tsc --noEmit -p tsconfig.json`, `-p tsconfig.cli.json`, `npx eslint` sobre las rutas tocadas y los
   cinco archivos de prueba focal, verdes. El build y el despliegue siguen la rutina de `docs/deployment.md`.

## 10. Fuera de alcance (declarado, no olvidado)

- **Un plato por lote.** `feed_diets.batch_id` guarda el lote de origen, pero `feed_programs` sigue siendo
  por etapa. Hacerlo por lote exige cambiar el motor de catch-up, no esta tabla.
- **Edición de una dieta guardada.** Se guarda una revisión nueva; no hay PATCH. Renombrar y corregir una
  fila son lo primero que pedirán y lo segundo que este plan agregará, en su propio incremento.
- **Nutrientes almacenados.** Se recalculan; si la lectura del histórico se vuelve lenta, se cachea, no se
  duplica.
- **Purga programada de borradores.** Se purgan de paso en la ruta que crea. Un cron nuevo para esto es
  deuda sin beneficio medible hoy.
- **Precios del maestro como origen de costo.** El borrador público puede seguir mostrando `referencia`; al
  activar en la finca, lo que manda es el saco (`diet-calculator.ts:509`), y este incremento no cambia esa
  regla.

## 11. Decisiones tomadas en nombre del productor (para vetar)

1. Se cayó `POST /api/formulador/dietas/desde-borrador`: importar un borrador rellena el formulario y
   recalcula; el guardado es la misma ruta autenticada (§4). Evita dos caminos de escritura.
2. `stage_catalogo_id` es `on delete set null`, no `cascade`: la dieta sobrevive a la etapa.
3. La resolución de etapa se decide por **solapamiento de semanas** y pregunta en empate, en vez de parear
   nombres (§3).
4. `costo_animal_dia` entra a `FINANCE_ONLY_FIELDS`: es dinero, y la alternativa era abrirlo por error.
5. El borrador anónimo guarda el `resultado` recalculado por el servidor, nunca el que envía el cliente.
6. El límite del borrador es 5/h por IP, más estricto que los 60/15min del cálculo (`public/racion/route.ts`),
   porque escribe.
7. Ninguna pantalla nueva: las mezclas guardadas viven debajo del plato de `/formulador`.
