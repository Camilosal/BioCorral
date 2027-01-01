# Dietas guardadas — plan de ejecución

> **For agentic workers:** REQUIRED SUB-SKILL: use superpowers:subagent-driven-development (recommended) o
> superpowers:executing-plans para implementar este plan task por task. Los pasos usan checkboxes (`- [ ]`).

**Goal:** que la mezcla que la calculadora elige se guarde en la base de datos y, al guardarla, reemplace el
programa de alimentación de la etapa para que el catch-up la sirva y descuente inventario.

**Architecture:** tres tablas nuevas (`feed_diets`, `feed_diet_items`, `public_ration_drafts`), un resolver que
une la etapa canónica (`stageKey`) con la etapa publicada de la finca (`catalogos.id`), y una sola vía de
escritura: `POST /api/formulador/dietas`. La activación **reutiliza** la lógica de `produccion/etapas/[id]/programa`
extraída a `program-apply.ts`; el borrador anónimo vive sin `farm_id` y solo devuelve parámetros, nunca un
segundo camino de guardado.

**Tech Stack:** Next.js (fork del repo) App Router, Drizzle + PostgreSQL, vitest sobre `el_gallinero_test`,
React 19.

**Spec:** `docs/plan-dietas-guardadas.md` — este plan argumenta desde ella; leer ambas antes de tocar código.

## Global Constraints (rigen a todos los tasks)

- Antes de escribir cualquier `route.ts` o página, leer la guía relevante en
  `node_modules/next/dist/docs/` (AGENTS.md: este Next **no** es el de la memoria del modelo).
- Convención de ruta verificada en `src/app/api/produccion/etapas/[id]/programa/route.ts`: handler envuelto en
  `withApiHandler`, `params: Promise<{ id: string }>` con `await params`, `export const dynamic = "force-dynamic"`.
- El alcance por finca **nunca** viene del cuerpo: lo pone `runWithFarmContext` (`src/lib/api-handler.ts:395`)
  vía el GUC `app.current_farm_id` y el default de `farmIdCol()` (`src/db/schema.ts:114-119`).
- Un archivo `drizzle/*.sql` ya aplicado **no se edita** (`src/db/migrate-prod.ts` guarda sha256 por archivo).
  Si algo de 0083 queda mal, se abre 0084.
- No se borran tablas, columnas ni filas. El SQL de este plan es aditivo (`create table if not exists`).
- React 19: `react-hooks/set-state-in-effect` es **error**. Ningún `setState` dentro de `useEffect` sin
  disparador de evento; las lecturas se hacen en el mismo `useEffect` con `useState` inicial o en callbacks.
- Copy en español, con el vocabulario de la pantalla (`Tu mezcla para`, `Guardar y activar`). Ninguna promesa
  falsa: si algo no se hizo, el texto no dice que se hizo.
- Pruebas: suite **focal**, nunca completa, hasta el cierre de rama. Comando canónico:
  `cd /home/ubuntu/negocio/data/app_gallinero && NODE_ENV=test DATABASE_URL=$(grep '^DATABASE_URL=' .env.local | cut -d= -f2- | sed 's|/el_gallinero$|/el_gallinero_test|') npx vitest run <archivos>`
  (máximo 2 corridas completas en toda la ejecución, al final).
- Por task: `npx tsc --noEmit -p tsconfig.json`, `npx tsc --noEmit -p tsconfig.cli.json` y
  `npx eslint <rutas tocadas>` en verde antes del commit.
- Un commit por task, mensaje conventional en español con scope `dietas` (estilo de `git log`: `feat(dietas): …`).
- No se hace push ni deploy desde este plan: el cierre queda en `docs/deployment.md` y la decisión de
  desplegar es del productor (instrucción explícita antes de tocar producción).

## Clasificación (modo liviano, de `~/.qoder/rules/Sdd-lightweight-mode.md`)

| Task | Tipo | Reviewer por task |
|---|---|---|
| 1 — migración 0083 + schema + registro | mecánico (DDL ya escrito en la spec) | no; entra a la revisión final |
| 2 — resolver de etapa | **juicio** (decide y puede inventar datos) | sí |
| 3 — extraer `program-apply.ts` | **juicio** (toca ruta existente y sus consumidores) | sí |
| 4 — `POST /api/formulador/dietas` + RBAC + redacción | **juicio** (contrato nuevo compartido) | sí |
| 5 — `GET /api/formulador/dietas` | mecánico | no |
| 6 — activar y borrar | **juicio** (concurrencia y 409) | sí |
| 7 — borrador público + `src/proxy.ts` | **juicio** (cambia la frontera de autenticación) | sí |
| 8 — UI `/formulador` (guardar, confirmar, lista) | **juicio** | sí |
| 9 — UI pública (guardar enlace, importar `?borrador=`) | mecánico con riesgo bajo | no |
| 10 — trazabilidad en Inventarios + docs | mecánico | no |

La revisión final de rama completa es obligatoria e intacta: es el control que compensa los cuatro tasks sin
reviewer individual.

## Mapa de archivos

Crear:

- `drizzle/0083_dietas_guardadas.sql` — las tres tablas, sus índices y la guarda `do $$`.
- `src/lib/feeding/stage-catalog-resolver.ts` — `(especie, stageKey) → catalogos.id`, con 409 honesto.
- `src/lib/feeding/program-apply.ts` — `aplicarProgramaEtapa(tx, stageCatalogoId, entradas)`.
- `src/lib/feeding/saved-diets.ts` — `guardarYActivar`, `listarDietas`, `activarDieta`, `borrarDieta`.
- `src/lib/feeding/ration-drafts.ts` — crear y leer el borrador anónimo (token, hash, expiración).
- `src/app/api/formulador/dietas/route.ts` — POST guardar, GET listar.
- `src/app/api/formulador/dietas/[id]/route.ts` — DELETE.
- `src/app/api/formulador/dietas/[id]/activar/route.ts` — POST re-activar.
- `src/app/api/public/racion/guardar/route.ts` — POST anónimo.
- `src/app/api/public/racion/guardar/[token]/route.ts` — GET anónimo.
- `src/app/(app)/formulador/_components/DietasGuardadas.tsx` — lista de mezclas de la etapa.
- `src/app/(app)/formulador/_components/ConfirmarGuardado.tsx` — `<dialog>` con los tres riesgos.
- `src/app/recursos/herramientas/calculadora-de-raciones/GuardarBorrador.tsx` — el botón anónimo y su enlace.
- `tests/dietas-guardadas-migracion.test.ts`, `tests/stage-catalog-resolver.test.ts`,
  `tests/dietas-guardadas-api.test.ts`, `tests/public-racion-borrador.test.ts`.

Modificar:

- `src/db/schema.ts` (después de `feedPrograms`, ~línea 975), `src/db/migrate-prod.ts:127`,
  `src/lib/api-rbac.ts:311`, `src/lib/api-handler.ts:55-60`, `src/proxy.ts:47-49 y 12-24`,
  `src/lib/feeding/runProgram.ts` (helper `proximoDiaDeConsumo`),
  `src/app/api/produccion/etapas/[id]/programa/route.ts:52-88`,
  `src/app/(app)/formulador/_components/FormuladorRacionClient.tsx`,
  `src/app/(app)/formulador/page.tsx` (recibir `?borrador=`),
  `src/app/recursos/herramientas/calculadora-de-raciones/RacionCalculator.tsx` (montar `GuardarBorrador` junto a
  `<PanelResultado/>`, que se deja intacto),
  `src/app/(app)/inventarios/alimentacion/_components/ApplyFeedingProgram.tsx`,
  `tests/lo-que-tengo-ui.test.ts`, `docs/deployment.md`.

---

### Task 1: Migración 0083 — las tres tablas

**Files:**
- Create: `drizzle/0083_dietas_guardadas.sql`
- Create: `tests/dietas-guardadas-migracion.test.ts`
- Modify: `src/db/schema.ts` (insertar después del bloque `feedPrograms`, que termina en la línea 975)
- Modify: `src/db/migrate-prod.ts:125-127` (export) y el final de `ORDERED_MIGRATION_SCRIPTS`

**Interfaces:**
- Consumes: nada (primera pieza).
- Produces: `feedDiets`, `feedDietItems`, `publicRationDrafts` exportados desde `@/db/schema`, con los nombres
  de columna camelCase que usan los tasks 2-7:
  `feedDiets.{id,farmId,nombre,especie,stageKey,stageCatalogoId,batchId,gramosPorAnimal,animales,costoKgTalCual,costoAnimalDia,insumos,revision,estado,origenBorradorHash,createdBy,createdAt,updatedAt,activatedAt}`,
  `feedDietItems.{id,farmId,dietId,ordinal,ig,feedInventoryId,nombre,gramosPorAnimal,participacionTalCualPct,precioKgTalCual,deLaFinca,origenPrecio,camposEstimados}`,
  `publicRationDrafts.{id,tokenHash,tokenPrefix,consulta,resultado,nombre,ipHash,expiresAt,claimedFarmId,claimedDietId,createdAt}`.

- [x] **Step 1: Escribir la prueba que falla**

Crear `tests/dietas-guardadas-migracion.test.ts`. El esqueleto de sesión y migración es el de
`tests/formulador-dieta.test.ts:11,60-61` y `tests/feed-master-write-route.test.ts`:

```ts
// tests/dietas-guardadas-migracion.test.ts
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "node:crypto";
import { eq, inArray, sql } from "drizzle-orm";
import { db, pool } from "@/db";
import { catalogos, feedDiets, feedDietItems, farms, publicRationDrafts } from "@/db/schema";
import { runPendingMigrations } from "@/db/migrate-prod";
import { purgeTestFarm } from "./helpers";

// `randomUUID` y no una constante: si el proceso muere antes del `afterAll` la finca queda sembrada, y un
// `farms_pkey` duplicado en el `beforeAll` silenciaría los seis casos.
const GRANJA = crypto.randomUUID();
const Borradores: string[] = [];

/** Drizzle envuelve el error de Postgres en `Failed query: …` y el nombre de la restricción queda en `cause`
 *  (`node_modules/src/pg-core/session.ts:73`), así que mirar solo `error.message` no prueba nada. */
function textoDelError(e: unknown): string {
  const partes: string[] = [];
  let actual: unknown = e;
  for (let i = 0; i < 5 && actual; i++) {
    partes.push(actual instanceof Error ? actual.message : String(actual));
    actual = (actual as { cause?: unknown }).cause;
  }
  return partes.join(" ");
}

async function chocaCon(p: Promise<unknown>, constraint: string): Promise<void> {
  const error = await p.then(() => null, (e: unknown) => e);
  expect(error, `se esperaba un rechazo por ${constraint}`).toBeTruthy();
  expect(textoDelError(error)).toContain(constraint);
}

async function columnas(tabla: string): Promise<Set<string>> {
  const res = await db.execute(sql`
    SELECT column_name FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = ${tabla}`);
  return new Set((res as unknown as { rows: Array<{ column_name: string }> }).rows.map((r) => r.column_name));
}

// Granja propia, sembrada y purgada igual que `tests/formulador-dieta.test.ts:60-69`: `purgeTestFarm` exige
// que la fila de `farms` exista, y el `beforeAll` lleva el timeout largo porque 0083 puede ser la primera
// migración pendiente de la BD de prueba.
beforeAll(async () => {
  await runPendingMigrations(pool);
  await db.insert(farms).values({ id: GRANJA, slug: `dietas-${GRANJA.slice(0, 8)}`, name: "Granja Dietas Test" });
}, 180_000);

afterAll(async () => {
  // El borrador no tiene `farm_id`, así que `purgeTestFarm` no lo toca: se borra a mano o la prueba choca
  // contra su propio índice único en la corrida siguiente.
  await db.delete(publicRationDrafts).where(inArray(publicRationDrafts.id, Borradores)).catch(() => undefined);
  await purgeTestFarm(GRANJA).catch(() => undefined);
});
```

Los dos helpers del archivo, escritos sobre drizzle para que los tipos acompañen:

```ts
async function sembrarEtapa(value: string, min: number | null, max: number | null): Promise<string> {
  const [fila] = await db.insert(catalogos).values({
    farmId: GRANJA, category: "etapa_crecimiento", value, tipo: "gallina",
    minWeeks: min, maxWeeks: max, isActive: true,
  }).returning({ id: catalogos.id });
  return fila.id;
}

async function insertarDieta(
  stageCatalogoId: string, estado: "guardada" | "activa", revision: number,
  stageKey = "gallina_postura",
) {
  const [fila] = await db.insert(feedDiets).values({
    farmId: GRANJA, nombre: `Dieta ${revision}`, especie: "gallina", stageKey,
    stageCatalogoId, gramosPorAnimal: "118.00", animales: 120,
    costoKgTalCual: "2035.4000", costoAnimalDia: "240.2000",
    insumos: { consulta: true }, revision, estado,
  }).returning({ id: feedDiets.id });
  return fila.id;
}
```

Y los casos:

```ts
describe("0083 — dieta guardada", () => {
  it("crea las tres tablas con sus columnas ancla", async () => {
    expect([...await columnas("feed_diets")].filter((c) => ["insumos", "estado", "stage_catalogo_id"].includes(c)))
      .toHaveLength(3);
    expect([...await columnas("feed_diet_items")].filter((c) => ["diet_id", "ig", "farm_id"].includes(c)))
      .toHaveLength(3);
    expect(await columnas("public_ration_drafts")).toContain("token_hash");
  });

  it("no deja dos dietas activas en la misma etapa, pero sí dos guardadas", async () => {
    const etapa = await sembrarEtapa("Postura", 20, null);
    await insertarDieta(etapa, "activa", 1);
    await insertarDieta(etapa, "guardada", 2);
    await chocaCon(insertarDieta(etapa, "activa", 3), "feed_diets_unica_activa_idx");
  });

  it("dos etapas distintas de la misma finca sí conviven activas", async () => {
    const postura = await sembrarEtapa("Postura alterna", 20, null);
    const levante = await sembrarEtapa("Levante alterno", 6, 18);
    await expect(insertarDieta(postura, "activa", 1)).resolves.toBeTruthy();
    await expect(insertarDieta(levante, "activa", 1, "gallina_levante")).resolves.toBeTruthy();
  });

  it("borrar la etapa deja la dieta viva y huérfana de etapa", async () => {
    const etapa = await sembrarEtapa("Levante", 6, 18);
    const dieta = await insertarDieta(etapa, "activa", 1, "gallina_levante");
    await db.delete(catalogos).where(eq(catalogos.id, etapa));
    const [viva] = await db.select().from(feedDiets).where(eq(feedDiets.id, dieta));
    expect(viva).toBeTruthy();
    expect(viva.stageCatalogoId).toBeNull();
    expect(viva.stageKey).toBe("gallina_levante");
  });

  it("el renglón guarda la instantánea y el ordinal no se repite en el mismo plato", async () => {
    const etapa = await sembrarEtapa("Producción", 25, null);
    const dieta = await insertarDieta(etapa, "guardada", 1);
    await db.insert(feedDietItems).values([
      { farmId: GRANJA, dietId: dieta, ordinal: 0, ig: "00000000-0000-0000-0000-0000000000d1",
        nombre: "Maíz amarillo molido", gramosPorAnimal: "96.50", participacionTalCualPct: "81.80",
        precioKgTalCual: "1200.0000", deLaFinca: false, origenPrecio: "bodega" },
      // Fila del maestro sin ficha de bodega: `ig` es el código `IG-###`, no un uuid, y el plato puede llegar
      // a 40 ingredientes, así que el ancho tiene que dar para la cadena larga.
      { farmId: GRANJA, dietId: dieta, ordinal: 1, ig: `IG-9001-${"l".repeat(30)}`,
        nombre: "Núcleo vitaminado largo para probar el ancho de la clave", gramosPorAnimal: "21.50",
        participacionTalCualPct: "18.20", origenPrecio: "declarado" },
    ]);
    const items = await db.select().from(feedDietItems).where(eq(feedDietItems.dietId, dieta));
    expect(items).toHaveLength(2);
    expect(items[1].feedInventoryId).toBeNull();
    expect(items[1].precioKgTalCual).toBeNull();
    expect(items[0].camposEstimados).toEqual([]);
    await chocaCon(db.insert(feedDietItems).values({
      farmId: GRANJA, dietId: dieta, ordinal: 0, ig: "IG-0002", nombre: "Repetido",
      gramosPorAnimal: "1.00", participacionTalCualPct: "1.00", origenPrecio: "referencia",
    }), "feed_diet_items_ordinal_unique");
  });

  it("el borrador anónimo no tiene columna farm_id", async () => {
    expect(await columnas("public_ration_drafts")).not.toContain("farm_id");
    // Token aleatorio y borrado explícito en el `afterAll`: al no tener `farm_id`, `purgeTestFarm` no lo toca.
    // Lo único que limpia estos renglones en producción es el barrido por `expires_at` del propio POST.
    const hash = crypto.createHash("sha256").update(crypto.randomUUID()).digest("hex");
    const [fila] = await db.insert(publicRationDrafts).values({
      tokenHash: hash, tokenPrefix: hash.slice(0, 12), consulta: "especie=gallina&etapa=gallina_postura",
      resultado: { plato: true }, ipHash: hash, expiresAt: new Date(Date.now() + 86_400_000),
    }).returning({ id: publicRationDrafts.id });
    expect(fila.id).toBeTruthy();
    Borradores.push(fila.id);
    await chocaCon(db.insert(publicRationDrafts).values({
      tokenHash: hash, tokenPrefix: hash.slice(0, 12), consulta: "x", resultado: {}, ipHash: hash,
      expiresAt: new Date(),
    }), "public_ration_drafts_token_hash_key");
  });
});
```

Nada de `set_config` manual: `farmId` se pasa en cada `values`, que es lo que `farmIdCol()` habría puesto por
el GUC dentro de la app.

- [x] **Step 2: Correr y confirmar el rojo**

Run: `NODE_ENV=test DATABASE_URL=$(grep '^DATABASE_URL=' .env.local | cut -d= -f2- | sed 's|/el_gallinero$|/el_gallinero_test|') npx vitest run tests/dietas-guardadas-migracion.test.ts`
Expected: FAIL — `feed_diets` no existe / los exports de `@/db/schema` son `undefined`.

- [x] **Step 3: Escribir la migración**

`drizzle/0083_dietas_guardadas.sql` — DDL exactamente como §2 de la spec, más los comentarios del porqué y la
guarda. El cuerpo:

```sql
-- drizzle/0083_dietas_guardadas.sql
-- Dietas guardadas: el plato que la calculadora eligió deja de ser efímero (docs/plan-dietas-guardadas.md).
-- `feed_diets` guarda la intención con su consulta (`insumos`), `feed_diet_items` la instantánea renglón por
-- renglón y `public_ration_drafts` el plato de quien todavía no tiene cuenta.
--
-- Por qué `feed_diet_items` lleva `farm_id` aunque cuelgue de `feed_diets`, y por qué `public_ration_drafts`
-- no declara ninguna FK a tabla con `farm_id`. Medido sobre `el_gallinero`: de las 107 FKs que apuntan a una
-- tabla con `farm_id`, cero salen de una tabla que no lo tenga. `prepare_farm_lifecycle_purge`
-- (drizzle/0036_farm_lifecycle.sql:292-319) aborta con FARM_LIFECYCLE_CROSS_TENANT_REFERENCE cuando el hijo no
-- puede declarar su inquilino, así que una hija sin `farm_id` habría dejado de poder borrar cualquier finca
-- con mezclas guardadas. El borrador anónimo se salva porque no referencia a ninguna tabla particionada.
--
-- `stage_catalogo_id` es `on delete set null` y no `cascade`: borrar la etapa del catálogo no borra la memoria
-- de lo que se dio de comer. La dieta conserva su `stage_key`, que es lo que la pantalla necesita para volver
-- a ofrecerla.

--> statement-breakpoint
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
  origen_borrador_hash varchar(64),
  created_by uuid references public.users(id) on delete set null,
  created_at timestamp not null default now(),
  updated_at timestamp not null default now(),
  activated_at timestamp,
  constraint feed_diets_estado_check check (estado in ('guardada', 'activa', 'reemplazada')),
  constraint feed_diets_gramos_check check (gramos_por_animal > 0 and gramos_por_animal <= 9999.99),
  constraint feed_diets_animales_check check (animales > 0)
);

--> statement-breakpoint
create index if not exists feed_diets_stage_idx on public.feed_diets (farm_id, stage_key, revision desc);

--> statement-breakpoint
create index if not exists feed_diets_batch_idx on public.feed_diets (batch_id) where batch_id is not null;

--> statement-breakpoint
-- Una sola dieta activa por etapa y finca. Parcial: las `guardada` y las `reemplazada` se acumulan sin tope
-- porque son el historial que la pantalla lista.
create unique index if not exists feed_diets_unica_activa_idx
  on public.feed_diets (farm_id, stage_catalogo_id) where estado = 'activa';

--> statement-breakpoint
create table if not exists public.feed_diet_items (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null default coalesce(nullif(current_setting('app.current_farm_id', true), '')::uuid,
                                          '00000000-0000-0000-0000-000000000001'::uuid),
  diet_id uuid not null references public.feed_diets(id) on delete cascade,
  ordinal smallint not null,
  -- `varchar(40)` y no 12: la clave de renglón es el uuid del saco de la finca (36) para lo comprado y el
  -- código `IG-###` para lo que solo existe en el maestro. Un ancho de catálogo cortaría los uuid.
  ig varchar(40) not null,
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
  constraint feed_diet_items_origen_check check (origen_precio in ('bodega', 'declarado', 'referencia'))
);

--> statement-breakpoint
create index if not exists feed_diet_items_ig_idx on public.feed_diet_items (ig);

--> statement-breakpoint
create index if not exists feed_diet_items_saco_idx on public.feed_diet_items (feed_inventory_id)
  where feed_inventory_id is not null;

--> statement-breakpoint
create table if not exists public.public_ration_drafts (
  id uuid primary key default gen_random_uuid(),
  token_hash varchar(64) not null unique,
  token_prefix varchar(12) not null,
  -- Cadena canónica tal cual la arma `aQuery`, no un objeto: `ConsultaRacion.precios` es un `ReadonlyMap` y
  -- serializado daría `{}`, con lo que el precio que el visitante editó se perdería al guardar.
  consulta text not null,
  resultado jsonb not null,
  nombre varchar(120),
  ip_hash varchar(64) not null,
  expires_at timestamptz not null,
  claimed_farm_id uuid,
  claimed_diet_id uuid,
  created_at timestamptz not null default now(),
  constraint public_ration_drafts_nombre_check check (nombre is null or char_length(nombre) <= 120)
);

--> statement-breakpoint
create index if not exists public_ration_drafts_expires_idx on public.public_ration_drafts (expires_at);

--> statement-breakpoint
create index if not exists public_ration_drafts_ip_idx on public.public_ration_drafts (ip_hash, created_at desc);

--> statement-breakpoint
-- Guarda (idioma de drizzle/0078_energia_aviar_restos_alimentarios.sql:96): la migración no solo crea,
-- comprueba. Si algo de lo que los tasks 2-7 asumen no se cumplió, el despliegue se detiene acá.
do $$
declare
  n integer;
begin
  if (select count(*) from information_schema.columns
       where table_schema = 'public' and table_name = 'feed_diets'
         and column_name in ('insumos', 'estado', 'stage_catalogo_id')) <> 3 then
    raise exception '0083: feed_diets quedó sin sus columnas ancla';
  end if;

  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'feed_diet_items' and column_name = 'farm_id') then
    raise exception '0083: feed_diet_items sin farm_id — rompería el purgado de fincas (drizzle/0036)';
  end if;

  select count(*) into n from (
    select farm_id, stage_catalogo_id from public.feed_diets
     where estado = 'activa' and stage_catalogo_id is not null
     group by 1, 2 having count(*) > 1
  ) d;
  if n <> 0 then
    raise exception '0083: % etapas con más de una dieta activa a la vez', n;
  end if;

  if exists (select 1 from public.feed_diet_items where origen_precio not in ('bodega', 'declarado', 'referencia')) then
    raise exception '0083: origen_precio fuera del vocabulario';
  end if;
end $$;
```

- [x] **Step 4: Declarar el esquema Drizzle**

En `src/db/schema.ts`, tras el bloque de `feedPrograms`. `smallint` y `numeric` ya están disponibles:
`numeric` sí está importado (línea 11); `smallint` **no** está en la lista de imports (verificar con
`sed -n 1,25p src/db/schema.ts`): si falta, declararlo como `integer("ordinal")` en vez de ampliar el import —
la columna sigue siendo `smallint` en la BD y Drizzle la lee igual.

```ts
// ─── Dietas guardadas (docs/plan-dietas-guardadas.md) ───
export const feedDiets = pgTable("feed_diets", {
  farmId: farmIdCol(),
  id: uuid("id").defaultRandom().primaryKey(),
  nombre: varchar("nombre", { length: 120 }).notNull(),
  especie: varchar("especie", { length: 20 }).notNull(),
  stageKey: varchar("stage_key", { length: 40 }).notNull(),
  // `set null`, no `cascade`: borrar la etapa no borra el registro de lo que se dio de comer (§2.1).
  stageCatalogoId: uuid("stage_catalogo_id").references(() => catalogos.id, { onDelete: "set null" }),
  batchId: uuid("batch_id").references(() => broilerBatches.id, { onDelete: "set null" }),
  gramosPorAnimal: numeric("gramos_por_animal", { precision: 6, scale: 2 }).notNull(),
  animales: integer("animales").notNull(),
  costoKgTalCual: numeric("costo_kg_tal_cual", { precision: 12, scale: 4 }).notNull(),
  costoAnimalDia: numeric("costo_animal_dia", { precision: 12, scale: 4 }).notNull(),
  // La consulta que produjo el plato (`ConsultaRacion` + resultado), para poder recomputarlo igual.
  insumos: jsonb("insumos").notNull(),
  revision: integer("revision").default(1).notNull(),
  estado: varchar("estado", { length: 12 }).default("guardada").notNull(),
  origenBorradorHash: varchar("origen_borrador_hash", { length: 64 }),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  activatedAt: timestamp("activated_at"),
}, (t) => [
  index("feed_diets_stage_idx").on(t.farmId, t.stageKey, t.revision),
  index("feed_diets_batch_idx").on(t.batchId),
  // El idioma partial ya está en el archivo (línea 1028): `.where(sql…)` sobre un índice único.
  uniqueIndex("feed_diets_unica_activa_idx").on(t.farmId, t.stageCatalogoId)
    .where(sql`${t.estado} = 'activa'`),
  check("feed_diets_estado_check", sql`${t.estado} in ('guardada', 'activa', 'reemplazada')`),
  check("feed_diets_animales_check", sql`${t.animales} > 0`),
]);

export const feedDietItems = pgTable("feed_diet_items", {
  farmId: farmIdCol(),
  id: uuid("id").defaultRandom().primaryKey(),
  dietId: uuid("diet_id").references(() => feedDiets.id, { onDelete: "cascade" }).notNull(),
  // `integer` sobre una columna `smallint`: `smallint` no está en los imports y el ancho lo fija la BD.
  ordinal: integer("ordinal").notNull(),
  ig: varchar("ig", { length: 40 }).notNull(),
  feedInventoryId: uuid("feed_inventory_id").references(() => feedInventory.id, { onDelete: "set null" }),
  nombre: varchar("nombre", { length: 200 }).notNull(),
  gramosPorAnimal: numeric("gramos_por_animal", { precision: 6, scale: 2 }).notNull(),
  participacionTalCualPct: numeric("participacion_tal_cual_pct", { precision: 5, scale: 2 }).notNull(),
  precioKgTalCual: numeric("precio_kg_tal_cual", { precision: 12, scale: 4 }),
  deLaFinca: boolean("de_la_finca").default(false).notNull(),
  origenPrecio: varchar("origen_precio", { length: 12 }).notNull(),
  camposEstimados: jsonb("campos_estimados").default(sql`'[]'::jsonb`).notNull(),
}, (t) => [
  uniqueIndex("feed_diet_items_ordinal_unique").on(t.dietId, t.ordinal),
  index("feed_diet_items_ig_idx").on(t.ig),
  index("feed_diet_items_saco_idx").on(t.feedInventoryId),
  check("feed_diet_items_origen_check", sql`${t.origenPrecio} in ('bodega', 'declarado', 'referencia')`),
]);

// Sin `farmId`: no hay finca todavía (§2.3). Por eso mismo no declara FK a ninguna tabla que sí la tenga.
export const publicRationDrafts = pgTable("public_ration_drafts", {
  id: uuid("id").defaultRandom().primaryKey(),
  tokenHash: varchar("token_hash", { length: 64 }).notNull(),
  tokenPrefix: varchar("token_prefix", { length: 12 }).notNull(),
  // Cadena canónica tal cual la arma `aQuery`: sin conversión y sin el `Map`→`{}` (§2.1).
  consulta: text("consulta").notNull(),
  resultado: jsonb("resultado").notNull(),
  nombre: varchar("nombre", { length: 120 }),
  ipHash: varchar("ip_hash", { length: 64 }).notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  claimedFarmId: uuid("claimed_farm_id"),
  claimedDietId: uuid("claimed_diet_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  uniqueIndex("public_ration_drafts_token_hash_key").on(t.tokenHash),
  index("public_ration_drafts_expires_idx").on(t.expiresAt),
  index("public_ration_drafts_ip_idx").on(t.ipHash, t.createdAt),
]);
```

Nota: el índice único parcial de Drizzle declarado así **no** genera el `create unique index … where` en un
`drizzle-kit push`, pero el repo aplica migraciones a mano desde `drizzle/`, así que la fuente de verdad es el
SQL del Step 3; la declaración existe para que las consultas y las pruebas de comportamiento se escriban con
tipos.

- [x] **Step 5: Registrar la migración**

En `src/db/migrate-prod.ts`, después de `FEED_MASTER_CONCENTRATE_STAGE_MIGRATION_FILE` (línea 127) y al final
de `ORDERED_MIGRATION_SCRIPTS`:

```ts
/** Dietas guardadas: `feed_diets`, `feed_diet_items` y el borrador anónimo sin cuenta. */
export const FEED_DIETS_MIGRATION_FILE = "drizzle/0083_dietas_guardadas.sql";
```

- [x] **Step 6: Correr la prueba focal**

Run: el comando canónico con `tests/dietas-guardadas-migracion.test.ts`. Expected: PASS (6 casos).

- [x] **Step 7: Validar y commitear**

```bash
npx tsc --noEmit -p tsconfig.json && npx tsc --noEmit -p tsconfig.cli.json
npx eslint src/db/schema.ts src/db/migrate-prod.ts tests/dietas-guardadas-migracion.test.ts
git add drizzle/0083_dietas_guardadas.sql src/db/schema.ts src/db/migrate-prod.ts tests/dietas-guardadas-migracion.test.ts
git commit -m "feat(dietas): 0083 crea las tablas de mezclas guardadas y su borrador anónimo"
```

---

### Task 2: Resolver `(especie, stageKey) → catalogos.id`

**Files:**
- Create: `src/lib/feeding/stage-catalog-resolver.ts`
- Create: `tests/stage-catalog-resolver.test.ts`

**Interfaces:**
- Consumes: `catalogos` y `NUTRITION_STAGES`; `getStageSpecies` (`src/lib/feeding/stage-species.ts:19`).
- Produces:
  ```ts
  export interface EtapaDeFinca { id: string; value: string; minWeeks: number | null; maxWeeks: number | null }
  export type ResolucionEtapa =
    | { ok: true; stageCatalogoId: string; etapa: { id: string; value: string } }
    | { ok: false; motivo: "sin_etapa" | "ambigua"; etapas: EtapaDeFinca[] };
  export async function resolverEtapaDeStageKey(
    farmId: string, especie: FeedingSpecies, stageKey: string, client: DbLike = db,
  ): Promise<ResolucionEtapa>;
  ```

- [x] **Step 1: Prueba que falla** — `tests/stage-catalog-resolver.test.ts`

```ts
const sembrar = (value: string, tipo: string | null, min: number | null, max: number | null) =>
  db.insert(catalogos).values({ farmId: GRANJA, category: "etapa_crecimiento", value, tipo,
    minWeeks: min, maxWeeks: max, isActive: true }).returning({ id: catalogos.id });

it("resuelve las cuatro etapas sembradas de gallina sin ambigüedad", async () => {
  // SIEMBRA: exactamente las filas de STARTER_STAGE_PROGRAMS para gallina
  // (Pollito 0-6, Juvenil 6-18, Pre-postura 18-20, Postura 20-null).
  await expect(resolverEtapaDeStageKey(GRANJA, "gallina", "gallina_postura")).resolves.toMatchObject({
    ok: true,
  });
});

it("pregunta cuando dos etapas empatan, en vez de adivinar", async () => {
  await sembrar("Levante", "gallina", 6, 20);   // empata con "Juvenil" en gallina_levante
  const r = await resolverEtapaDeStageKey(GRANJA, "gallina", "gallina_levante");
  expect(r.ok).toBe(false);
  expect(r.motivo).toBe("ambigua");
  expect(r.etapas.map((e) => e.value).sort()).toEqual(["Juvenil", "Levante"]);
});

it("no inventa una etapa que la finca no publicó, y nombra las que sí tiene", async () => {
  const antes = await conteoEtapas();
  const r = await resolverEtapaDeStageKey(GRANJA, "cuy", "cuy_cria");
  expect(r).toMatchObject({ ok: false, motivo: "sin_etapa" });
  expect(r.etapas).toEqual([]);              // cuy no tiene nada publicado en esta finca
  expect(await conteoEtapas()).toBe(antes);  // y sobre todo: no creó fila
});

it("resuelve la especie de una fila legacy sin `tipo`", async () => {
  await sembrar("Postura gallina", null, 20, null);
  await expect(resolverEtapaDeStageKey(GRANJA, "gallina", "gallina_postura"))
    .resolves.toMatchObject({ ok: true });
});
```

- [x] **Step 2: Correr y ver el rojo** (`Cannot find module '@/lib/feeding/stage-catalog-resolver'`).

- [x] **Step 3: Implementar** — `src/lib/feeding/stage-catalog-resolver.ts`

```ts
/**
 * Une el vocabulario canónico de etapas con las etapas que la finca publicó.
 *
 * La calculadora entera trabaja con `stageKey` (`gallina_postura`), y `feed_programs` cuelga de
 * `catalogos.id`. Nadie unía los dos mundos: sin este resolver, guardar una mezcla sería imposible.
 *
 * Decide por solapamiento de semanas, no por pareo de texto, y **pregunta en el empate**. El sembrado
 * canónico (`STARTER_STAGE_PROGRAMS`) coincide al día con `stage-nutrition-references.json`, así que el
 * pareo por nombre funcionaba hasta que alguien publicara «Levante 6-20», que cabría en dos etapas a la vez.
 * Adivinar ahí escribiría un programa de alimentación sobre una etapa que el productor no eligió; preguntar
 * cuesta un clic.
 *
 * Lo que NO hace: no crea la fila de `catalogos`. La app no inventa etapas del productor.
 */
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { catalogos } from "@/db/schema";
import { NUTRITION_STAGES } from "@/lib/configuration/nutrition-master";
import { getStageSpecies } from "@/lib/feeding/stage-species";
import type { FeedingSpecies } from "@/lib/species";

const SIN_FIN = Number.POSITIVE_INFINITY;

export interface EtapaDeFinca {
  id: string;
  value: string;
  minWeeks: number | null;
  maxWeeks: number | null;
}

export type ResolucionEtapa =
  | { ok: true; stageCatalogoId: string; etapa: { id: string; value: string } }
  | { ok: false; motivo: "sin_etapa" | "ambigua"; etapas: EtapaDeFinca[] };

/** Semanas en común entre la ventana canónica y la publicada; 0 si no se tocan. */
function solapamiento(aMin: number, aMax: number, bMin: number, bMax: number): number {
  return Math.max(0, Math.min(aMax, bMax) - Math.max(aMin, bMin));
}

export async function resolverEtapaDeStageKey(
  farmId: string,
  especie: FeedingSpecies,
  stageKey: string,
  client: typeof db = db,
): Promise<ResolucionEtapa> {
  const canonica = NUTRITION_STAGES.find((s) => s.species === especie && s.stageKey === stageKey) ?? null;
  if (!canonica) return { ok: false, motivo: "sin_etapa", etapas: [] };

  const filas = await client
    .select({ id: catalogos.id, value: catalogos.value, tipo: catalogos.tipo,
              minWeeks: catalogos.minWeeks, maxWeeks: catalogos.maxWeeks })
    .from(catalogos)
    .where(and(eq(catalogos.farmId, farmId), eq(catalogos.category, "etapa_crecimiento"),
               eq(catalogos.isActive, true)));

  // `getStageSpecies` ya cubre las filas legacy sin `tipo` (stage-species.ts:19-36); no comparar `tipo` a mano.
  const deLaEspecie = filas.filter((f) => getStageSpecies(f) === especie).map(aProyeccion);
  const aMin = canonica.minWeeks ?? 0;
  const aMax = canonica.maxWeeks ?? SIN_FIN;

  const puntuadas = deLaEspecie
    .map((f) => ({ f, puntos: solapamiento(aMin, aMax, f.minWeeks ?? 0, f.maxWeeks ?? SIN_FIN) }))
    .filter((x) => x.puntos > 0);

  if (puntuadas.length === 0) return { ok: false, motivo: "sin_etapa", etapas: deLaEspecie };
  const mejor = Math.max(...puntuadas.map((x) => x.puntos));
  const empatadas = puntuadas.filter((x) => x.puntos === mejor);
  if (empatadas.length > 1) return { ok: false, motivo: "ambigua", etapas: empatadas.map((x) => x.f) };

  const ganadora = empatadas[0].f;
  return { ok: true, stageCatalogoId: ganadora.id, etapa: { id: ganadora.id, value: ganadora.value } };
}

/** Un solo proyector: la lista que se devuelve en el error es la misma forma que la que se resolvió. */
function aProyeccion(f: { id: string; value: string; minWeeks: number | null; maxWeeks: number | null }): EtapaDeFinca {
  return { id: f.id, value: f.value, minWeeks: f.minWeeks, maxWeeks: f.maxWeeks };
}
```

En el caso `sin_etapa` de una especie que no tiene ninguna etapa publicada, `etapas` queda en `[]` y la
pantalla dice «ninguna de esa especie» — el texto vive en `saved-diets.ts` (Task 4), no acá, para que el
resolver sea puro y se pueda probar sin UI.

- [x] **Step 4: Verde**, luego `npx tsc --noEmit -p tsconfig.json` y `npx eslint src/lib/feeding/stage-catalog-resolver.ts tests/stage-catalog-resolver.test.ts`.

- [x] **Step 5: Commit** — `git commit -m "feat(dietas): resuelve la etapa de finca desde la clave canónica, preguntando en el empate"`

**Diferencias contra lo escrito aquí, registradas al ejecutar:**
- El cuarto caso del borrador («resuelve la especie de una fila legacy sin `tipo`» sembrando `Postura gallina`
  20-null) era **auto-derrotado**: dejaba dos filas con la misma ventana abierta y el siguiente `it` de gallina
  empataba contra `Infinity`, así que pedía `ok: true` donde el resolver correctamente devuelve `ambigua`. La
  fila legacy se sembró en el `beforeAll` (`Postura`, `tipo: null`) y el caso comprueba las cuatro etapas juntas.
- Se cambió `r.etapas.map((e) => e.value).sort()).toEqual(["Juvenil","Levante"])` por un narrowed
  `if (!r.ok)`, porque `etapas` no existe en la rama `ok: true` y `tsc` lo rechaza.
- Caso nuevo: una etapa con `isActive = false` no se ofrece aunque encaje perfecto (§2.4 exige filtrar por
  activa; sin el caso, quitar el `eq(catalogos.isActive, true)` del resolver no rompía nada).
- El cuarto parámetro se tipó `ClienteLectura = Pick<typeof db, "select">` (el truco de
  `program-validation.ts:7`) en lugar de `DbLike`/`typeof db`; los tres argumentos del llamado no cambian.

---

### Task 3: Extraer `validarPrograma` / `reemplazarPrograma` y que la ruta existente los consuma

**Files:**
- Create: `src/lib/feeding/program-apply.ts`
- Modify: `src/app/api/produccion/etapas/[id]/programa/route.ts:51-82`
- Modify: `tests/standard-feed-catalog-validation.test.ts` (andamio, dentro del `describe` existente)
- Create: `tests/program-apply.test.ts`

**Interfaces:**
- Consumes: `normalizeProgramEntries`, `findMissingFeeds`, `findBlockedFeeds`, `NormalizedProgramEntry` de
  `program-validation.ts`.
- Produces:
  ```ts
  export type ClientePrograma = Pick<typeof db, "select" | "update" | "insert" | "delete">;
  export async function validarPrograma(raw: unknown, client: ClientePrograma): Promise<ProgramaValido>;
  export async function reemplazarPrograma(
    tx: ClientePrograma, stageCatalogoId: string, entries: NormalizedProgramEntry[],
  ): Promise<(typeof feedPrograms.$inferSelect)[]>;
  ```
  Reemplazo total (delete + insert), como hace hoy la ruta. `ClientePrograma` es el mismo truco de
  `program-validation.ts:7` (`Pick<typeof db, "select" | "update">`), ampliado a lo que este módulo usa: acepta
  `db` o una transacción sin recurrir a `any`.

- [x] **Step 1: Andamio que permite mover el código sin miedo** — dos casos nuevos en el `describe` ya existente,
  pegados al bloque de la 343, reutilizando `createdStage` y `createdMaize` del mismo ámbito. El primero fija el
  rechazo del duplicado; el segundo es la invariant real de este refactor: **un 400 no toca lo que había**.

```ts
const antesDelRechazo = await db.select({ id: feedPrograms.id }).from(feedPrograms)
  .where(eq(feedPrograms.stageCatalogoId, createdStage.id));
expect(antesDelRechazo.length).toBeGreaterThan(0);   // viene del POST legítimo de la 296

const repetidoRes = await programaPost(
  new NextRequest(`http://localhost:3000/api/produccion/etapas/${createdStage.id}/programa`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ entries: [
      { feedId: createdMaize.id, dailyAmountPerHen: "50" },
      { feedId: createdMaize.id, dailyAmountPerHen: "30" },
    ] }),
  }),
  { params: Promise.resolve({ id: createdStage.id }) },
);
expect(repetidoRes.status).toBe(400);
expect((await repetidoRes.json()).error).toContain("No repitas un alimento");

const despuesDelRechazo = await db.select({ id: feedPrograms.id }).from(feedPrograms)
  .where(eq(feedPrograms.stageCatalogoId, createdStage.id));
expect(despuesDelRechazo.map((r) => r.id).sort()).toEqual(antesDelRechazo.map((r) => r.id).sort());
```

- [x] **Step 2: Rojo** — el andamio del Step 1 pasa contra la ruta de hoy, así que no es rojo; el rojo es
  `tests/program-apply.test.ts` (nuevo) importando `@/lib/feeding/program-apply`, módulo que todavía no existe:

```ts
import { db } from "@/db";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { reemplazarPrograma, validarPrograma } from "@/lib/feeding/program-apply";

describe("program-apply", () => {
  it("rechaza una dosis de cero sin tocar la tabla", async () => {
    const res = await validarPrograma([{ feedId: "00000000-0000-0000-0000-000000000001", dailyAmountPerHen: "0" }], db);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain("dosis mayor a 0 g");
  });
});
```

- [x] **Step 3: Mover** la validación y el reemplazo de `programa/route.ts:51-82` a `program-apply.ts` como
  **dos** funciones, no una. El motivo es concreto y es la trampa de este refactor: hoy la ruta responde 400
  *sin abrir transacción*; si validación y escritura van fundidas en una sola función, la ruta se ve obligada a
  meter el 400 dentro de `db.transaction` y comunicarlo con un `throw` empaquetado — peor de lo que hay.

```ts
// src/lib/feeding/program-apply.ts
import { db } from "@/db";
import { feedPrograms } from "@/db/schema";
import { eq } from "drizzle-orm";
import {
  type NormalizedProgramEntry, findBlockedFeeds, findMissingFeeds, normalizeProgramEntries,
} from "@/lib/feeding/program-validation";

/** Acepta `db` o una transacción. El mismo truco de `program-validation.ts:7`, ampliado a lo que aquí se usa. */
export type ClientePrograma = Pick<typeof db, "select" | "update" | "insert" | "delete">;
export type ProgramaValido =
  | { ok: true; entries: NormalizedProgramEntry[] }
  | { ok: false; status: number; error: string };

/** Los tres rechazos de siempre (vacío/dosis, alimento inexistente, `NO USAR`). No escribe nada. */
export async function validarPrograma(raw: unknown, client: ClientePrograma): Promise<ProgramaValido> {
  const normalized = normalizeProgramEntries(raw);
  if ("error" in normalized) return { ok: false, status: 400, error: normalized.error };
  const entries = normalized.entries;
  const ids = entries.map((e) => e.feedId);

  if ((await findMissingFeeds(client, ids)).length > 0) {
    return { ok: false, status: 400, error: "Alguno de los alimentos del programa no existe" };
  }
  const blocked = await findBlockedFeeds(client, ids);
  if (blocked.length > 0) {
    return {
      ok: false, status: 400,
      error: `No se puede formular con ingrediente bloqueado (NO USAR): ${blocked.map((b) => b.name).join(", ")}`,
    };
  }
  return { ok: true, entries };
}

/** Reemplazo total. Llamarlo dentro de una transacción: su atomicidad es lo que evita quedarse sin programa. */
export async function reemplazarPrograma(
  tx: ClientePrograma,
  stageCatalogoId: string,
  entries: NormalizedProgramEntry[],
): Promise<(typeof feedPrograms.$inferSelect)[]> {
  await tx.delete(feedPrograms).where(eq(feedPrograms.stageCatalogoId, stageCatalogoId));
  return tx
    .insert(feedPrograms)
    .values(entries.map((e) => ({
      stageCatalogoId,
      feedId: e.feedId,
      percentage: e.percentage,
      dailyAmountPerHen: e.dailyAmountPerHen,
      updatedAt: new Date(),
    })))
    .returning();
}
```

```ts
// src/app/api/produccion/etapas/[id]/programa/route.ts — el POST queda así. El 404 de etapa y el
// `markFeedingProgramsReviewed()` siguen siendo de la ruta; los mensajes de error son idénticos a los de hoy.
const valido = await validarPrograma(body.entries, db);
if (!valido.ok) return NextResponse.json({ error: valido.error }, { status: valido.status });
const inserted = await db.transaction((tx) => reemplazarPrograma(tx, stageCatalogoId, valido.entries));
await markFeedingProgramsReviewed();
return NextResponse.json(inserted, { status: 201 });
```

Task 4 llama estas dos funciones con el mismo `tx` de su transacción, que es el caso por el que existen
separadas: validar dentro de la llave adaptativa y reemplazar sin salir de ella.

- [x] **Step 4: Verde** en los tres bloques — el andamio del Step 1, `tests/program-apply.test.ts` y el
  `describe` completo de `standard-feed-catalog-validation.test.ts` — sin tocar ninguna aserción existente.

- [x] **Step 5: Commit** — `git commit -m "refactor(dietas): el reemplazo del programa de etapa vive en program-apply"`


> **Diferencias contra lo escrito aquí, registradas al ejecutar:**
> - El andamio del Step 1 quedó **dentro** del `it` de la 180 (justo antes de su cierre), no como un `it` nuevo:
>   `createdStage` y `createdMaize` son locales de ese bloque y en un `describe` hermano no existirían. El texto
>   de las aserciones es el del plan.
> - `tests/program-apply.test.ts` no se quedó en el caso único del boceto: son 7 (4 de `validarPrograma` —
>   dosis de cero, alimento inexistente, bloqueado `NO USAR` nombrado en el mensaje, porcentajes derivados de
>   los gramos — y 3 de `reemplazarPrograma` — reemplazo total, **transacción revertida deja el programa
>   anterior intacto**, y aislamiento entre etapas). El segundo es la propiedad que Task 4 va a usar literalmente.
> - Llamado con `db` directa en los tests, además de con `tx`, para que `ClientePrograma` demuestre aceptar las
>   dos formas sin `any`.
> - La ruta quedó `db.transaction((tx) => reemplazarPrograma(...))` sin `async` en el callback, y perdió los
>   imports de `program-validation` que ya no usa.

### Task 4: `POST /api/formulador/dietas` — guardar y activar

**Files:**
- Create: `src/lib/feeding/saved-diets.ts`
- Create: `src/app/api/formulador/dietas/route.ts`
- Create: `tests/dietas-guardadas-api.test.ts`
- Modify: `src/lib/feeding/diet-query.ts` (añadir `BaseRacion` + `baseDesdeConsulta` al final del archivo)
- Modify: `src/app/api/formulador/dieta/route.ts:36-63` (usar `baseDesdeConsulta` en vez del objeto inline)
- Modify: `src/lib/feeding/runProgram.ts:100-122` (extraer `proximoDiaDeConsumo`)
- Modify: `src/lib/api-rbac.ts` (rama de escritura), `src/lib/api-handler.ts:55-60` (`costoanimaldia`)

**Interfaces:**
- Consumes: `leerConsultaRacion`, `ConsultaRacion` (`diet-query.ts:67,125`), `calcularRacion`
  (`diet-calculator.ts:813`), `idsDelMaestro` (`feed-master-repository.ts`), `costoAnimalDia`
  (`racion-rebano.ts:16`), `resolverEtapaDeStageKey` y `EtapaDeFinca` (T2), `validarPrograma`,
  `reemplazarPrograma`, `ClientePrograma` (T3), `markFeedingProgramsReviewed(farmId?)` (`review.ts:6`),
  `hashExportToken` (`src/lib/export/auth.ts:119`), `feedDiets`/`feedDietItems`/`feedInventory` (T1).
- Produces (los nombres que T5, T6, T8 y T9 escriben literalmente):

```ts
// src/lib/feeding/saved-diets.ts
export type { ConsultaRacion } from "@/lib/feeding/diet-query";   // reexporte, no una copia de la forma

export type OrigenPrecio = "bodega" | "declarado" | "referencia";

/** Fila ya reducida a lo que se persiste en `feed_diet_items`. */
export type LineaGuardada = {
  /** La clave de fila que usó el LP: `feed_inventory.id` si vino de la despensa, `IG-###` si vino del maestro. */
  ig: string;
  nombre: string;
  gramosPorAnimal: number;
  participacionTalCualPct: number;
  precioKgTalCual: number;
  deLaFinca: boolean;
  origenPrecio: OrigenPrecio;
  camposEstimados: string[];
  feedInventoryId: string | null;
};

export type DietaConLineas = (typeof feedDiets.$inferSelect) & { lineas: LineaGuardada[] };

export type GuardarDietaInput = {
  nombre: string;
  /** La cadena de consulta, tal cual la arma `aQuery`. No un objeto: ver §2.1 de la spec. */
  consulta: string;
  loteId: string | null;
  animales: number;
  origenBorradorToken: string | null;
};

export type ResultadoGuardado =
  | { ok: true; dieta: DietaConLineas; descontaraDesde: string }
  | { ok: false; status: 400 | 404; error: string }
  | { ok: false; status: 409; error: string; motivo: "sin_etapa" | "ambigua" | "conflicto"; etapas: EtapaDeFinca[] };

export function parsearPlato(body: unknown): { ok: true; input: GuardarDietaInput } | { ok: false; error: string };
export async function guardarYActivar(input: GuardarDietaInput): Promise<ResultadoGuardado>;
export async function proximoDiaDeConsumo(client: Pick<typeof db, "select">): Promise<string>;  // en runProgram.ts
```

- [x] **Step 1: Extraer `baseDesdeConsulta`** — el mapeo `consulta` → args del motor vive hoy solo en
  `api/formulador/dieta/route.ts:36-63`. Copiarlo a `saved-diets.ts` garantizaría que la calculadora y el
  guardado discrepen en cuanto alguien agregue un parámetro, así que se mueve, no se duplica. Al final de
  `src/lib/feeding/diet-query.ts`:

```ts
/**
 * Lo que `calcularRacion` recibe, derivado de la consulta ya validada. Vive junto al parseador —no junto a la
 * ruta— porque dos caminos (el GET de `/api/formulador/dieta` y el guardado de la mezcla) tienen que armar
 * exactamente el mismo plato a partir de la misma cadena.
 */
export interface BaseRacion {
  especie: FeedingSpecies;
  stageKey?: string;
  consumoDiarioGTalCual?: number;
  frescoMaxPct?: number;
  fincaMaxPct?: number;
  producidos?: string[];
  comprados?: string[];
  precioReferenciaKg?: number;
  precioFincaKg?: number;
  precioKgPorId?: ReadonlyMap<string, number>;
  fecha?: string;
  sinReferencia: boolean;
  disponibles?: string[];
  estacionales?: string[];
  excluidos?: string[];
}

export function baseDesdeConsulta(c: ConsultaRacion): BaseRacion {
  return {
    especie: c.especie,
    stageKey: c.stageKey,
    // El LP trabaja con fracciones; los gramos solo pesan en el control de ingesta y en la dosis servida.
    consumoDiarioGTalCual: c.gramos,
    frescoMaxPct: c.fresco,
    fincaMaxPct: c.tope,
    producidos: c.producidos,
    comprados: c.comprados,
    precioReferenciaKg: c.precio,
    precioFincaKg: c.finca,
    // Precio fila por fila («Mis alimentos»): entra al objetivo del LP, no solo a la etiqueta.
    precioKgPorId: c.precios,
    fecha: c.fecha,
    sinReferencia: c.sinReferencia,
    disponibles: c.disponibles,
    estacionales: c.estacionales,
    excluidos: c.excluidos,
  };
}
```

Y la ruta queda `const base = baseDesdeConsulta(consulta);` en lugar del objeto literal (las líneas 36-63 se
eliminan; el `explorarOpciones` de la 66-71 sigue recibiendo el mismo `base`). `tests/formulador-dieta.test.ts`
es la red de este refactor: no se le toca una aserción, se corre y tiene que seguir verde.

- [x] **Step 2: Extraer `proximoDiaDeConsumo` de `runFeedProgramCatchup`** — el día desde el que cobra el
  catch-up se necesita **antes** del clic (§4.2) y no puede escribirse dos veces. En
  `src/lib/feeding/runProgram.ts`, poner las líneas 110-121 dentro de una exportada y llamarla desde adentro:

```ts
/**
 * Desde qué día cobraría el catch-up si se activara ahora. Mismo origen que `runFeedProgramCatchup`: la
 * pantalla promete un día, así que tiene que salir del mismo cálculo que lo cumple.
 */
export async function proximoDiaDeConsumo(
  client: Pick<typeof db, "select"> = db,
  asOfStr: string = todayColombiaIso(),
): Promise<string> {
  const [checkpointRow] = await client.select({ value: appSettings.value }).from(appSettings)
    .where(eq(appSettings.key, FEED_PROGRAM_CHECKPOINT_KEY));
  const [lastRow] = await client
    .select({ lastDate: sql<string>`MAX(${feedMovements.date})` })
    .from(feedMovements)
    .where(and(eq(feedMovements.isEntry, false), eq(feedMovements.autoGenerated, true)));
  const candidatos = [checkpointRow?.value, lastRow?.lastDate]
    .filter((value): value is string => isDateOnly(value));
  return nextCatchupStart(candidatos.sort().at(-1) ?? null, asOfStr);
}
```

Dentro de `runFeedProgramCatchup`, el bloque de `checkpointRow`/`lastRow`/`startStr` se reemplaza por
`const startStr = await proximoDiaDeConsumo(tx, asOfStr);` — la transacción sigue siendo la llamadora, así que
lee su propio snapshot. `tests/formulador-dieta.test.ts` y cualquier prueba de `runProgram` se corren acá: si
alguna falló, la extracción cambió de comportamiento y no es un refactor.

- [x] **Step 3: Pruebas que fallan** — `tests/dietas-guardadas-api.test.ts`. Sesión y finca aisladas con el
  patrón de `tests/formulador-dieta.test.ts:26-47` (`vi.mock("@/lib/auth")`, `granja = crypto.randomUUID()`,
  alta en `farms`), purga en `afterAll`.

```ts
// tests/dietas-guardadas-api.test.ts
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { db } from "@/db";
import { catalogos, feedDiets, feedDietItems, feedInventory, feedMovements, feedPrograms, farms } from "@/db/schema";
import { getApiPermission, hasApiPermission } from "@/lib/api-rbac";
import { runFeedProgramCatchup } from "@/lib/feeding/runProgram";
import { purgeTestFarm } from "./helpers";
import { POST } from "@/app/api/formulador/dietas/route";

vi.mock("@/lib/auth", () => ({ getSessionUser: vi.fn() }));
const { getSessionUser } = await import("@/lib/auth");

const GRANJA = "00000000-0000-0000-0000-0000000000b2";
let rol = "admin";

const sesion = (r: string) => vi.mocked(getSessionUser).mockResolvedValue({
  id: "test-user", email: "t@t.co", name: "T", role: r, farmId: GRANJA,
} as never);

async function sembrarEtapa(value: string, tipo: string | null, min: number | null, max: number | null) {
  const [fila] = await db.insert(catalogos).values({
    farmId: GRANJA, category: "etapa_crecimiento", value, tipo, minWeeks: min, maxWeeks: max, isActive: true,
  }).returning({ id: catalogos.id });
  return fila.id;
}

async function sembrarSaco(standardCatalogId: string | null, nombre: string, precio: string) {
  const [fila] = await db.insert(feedInventory).values({
    farmId: GRANJA, name: nombre, unit: "kg", currentStock: "40", costPerUnit: precio, standardCatalogId,
  }).returning({ id: feedInventory.id });
  return fila.id;
}

let etapa = "";
beforeAll(async () => {
  await db.insert(farms).values({ id: GRANJA, slug: `dietas-${GRANJA.slice(0, 8)}`, name: "Granja Dietas API" });
  // La etapa se siembra acá y no en el cuerpo del `describe`: `catalogos.farm_id` es FK y la finca tiene que
  // existir cuando se inserta.
  etapa = await sembrarEtapa("Postura", "gallina", 20, null);
}, 180_000);

afterAll(async () => { await purgeTestFarm(GRANJA).catch(() => undefined); });

/** Consulta mínima: especie + etapa + gramos + el precio declarado del único candidato. */
const consultaDe = (ig: string, precio: number) =>
  `especie=gallina&etapa=gallina_postura&gramos=118&disponibles=${ig}&precios=${ig}%3A${precio}`;

async function post(body: unknown) {
  sesion(rol);
  const res = await POST(new NextRequest("http://localhost/api/formulador/dietas", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  }));
  return { status: res.status, json: await res.json().catch(() => null) };
}
```

```ts
describe("POST /api/formulador/dietas", () => {
  it("guarda el plato, reemplaza el programa y deja UNA sola activa", async () => {
    const saco = await sembrarSaco("IG-012", "Maíz amarillo molido", "1200");
    const viejas = await db.select().from(feedPrograms).where(eq(feedPrograms.stageCatalogoId, etapa));
    const { status, json } = await post({ nombre: "Postura económica", consulta: consultaDe("IG-012", 1200), animales: 120 });
    expect(status, JSON.stringify(json)).toBe(201);

    expect(json.dieta.gramosPorAnimal).toBeTruthy();
    expect(json.dieta.costoAnimalDia).not.toBe("0.0000");
    expect(json.descontaraDesde).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    const items = await db.select().from(feedDietItems).where(eq(feedDietItems.dietId, json.dieta.id));
    expect(items.length).toBeGreaterThan(0);
    expect(items.reduce((a, i) => a + Number(i.gramosPorAnimal), 0)).toBeCloseTo(118, 1);  // el plato cierra

    const despues = await db.select().from(feedPrograms).where(eq(feedPrograms.stageCatalogoId, etapa));
    expect(despues.length).toBe(items.filter((i) => Number(i.gramosPorAnimal) > 0).length);
    expect(viejas.every((v) => !despues.some((d) => d.id === v.id))).toBe(true);   // reemplazo total

    const activas = await db.select().from(feedDiets)
      .where(and(eq(feedDiets.farmId, GRANJA), eq(feedDiets.estado, "activa")));
    expect(activas).toHaveLength(1);
    expect(saco).toBeTruthy();
  });

  it("el servidor recalcula: las filas que el cliente inventa no se persisten", async () => {
    await sembrarSaco("IG-012", "Maíz amarillo molido", "1200");
    const { status, json } = await post({
      nombre: "Con filas inventadas", consulta: consultaDe("IG-012", 1200), animales: 120,
      lineas: [{ ig: "IG-099", nombre: "Harina de solombriz", gramosPorAnimal: 900, participacionTalCualPct: 80 }],
      costoKgTalCual: 0,
    });
    expect(status).toBe(201);
    const items = await db.select().from(feedDietItems).where(eq(feedDietItems.dietId, json.dieta.id));
    expect(items.some((i) => i.ig === "IG-099")).toBe(false);
    const [dieta] = await db.select().from(feedDiets).where(eq(feedDiets.id, json.dieta.id));
    expect(Number(dieta.costoKgTalCual)).toBeGreaterThan(0);   // el 0 del cuerpo no llegó a la tabla
  });

  it("un segundo guardado degrada el anterior a reemplazada, no lo borra", async () => {
    const primera = await post({ nombre: "Primera", consulta: consultaDe("IG-012", 1200), animales: 120 });
    const segunda = await post({ nombre: "Segunda", consulta: consultaDe("IG-012", 1400), animales: 120 });
    expect(segunda.json.dieta.revision).toBe(primera.json.dieta.revision + 1);
    const [vieja] = await db.select().from(feedDiets).where(eq(feedDiets.id, primera.json.dieta.id));
    expect(vieja.estado).toBe("reemplazada");
  });

  it("etapa no publicada: 409 que nombra las etapas de esa especie y no escribe nada", async () => {
    const antes = await db.select().from(feedDiets);
    const { status, json } = await post({
      nombre: "De otra especie", consulta: "especie=cuy&etapa=cuy_cria&gramos=30&precio=3000", animales: 40,
    });
    expect(status).toBe(409);
    expect(json.motivo).toBe("sin_etapa");
    expect(Array.isArray(json.etapas)).toBe(true);
    expect((await db.select().from(feedDiets)).length).toBe(antes.length);
  });

  it("consulta ilegible: 400 con el mensaje del parser, etapa con mezcla imposible: 400 con el motivo", async () => {
    expect((await post({ nombre: "X", consulta: "especie=gallina&etapa=no_existe", animales: 1 })).status).toBe(400);
    // Gramos imposibles de cubrir con el único candidato permitido: la mezcla no cierra.
    const saco = await sembrarSaco("IG-007", "Núcleo de postura", "5000");
    const r = await post({ nombre: "Y", consulta: `especie=gallina&etapa=gallina_postura&gramos=5000&disponibles=${saco}`, animales: 1 });
    expect(r.status).toBe(400);
  });

  it("un producto propio sin clase no se funda como saco: se usa su saco y si no hay, 400 lo nombra", async () => {
    const { status, json } = await post({
      nombre: "Propio", consulta: "especie=gallina&etapa=gallina_postura&gramos=118&disponibles=FINCA-SUERO", animales: 10,
    });
    expect(status).toBe(400);
    expect(json.error).toMatch(/FINCA-SUERO|suero/i);
  });

  it("el rol sin producción no puede guardar; la lectura sí le pertenece", async () => {
    expect(hasApiPermission("visitor", getApiPermission("/api/formulador/dietas", "POST"))).toBe(false);
    expect(hasApiPermission("operario", getApiPermission("/api/formulador/dietas", "POST"))).toBe(true);
    expect(hasApiPermission("visitor", getApiPermission("/api/formulador/dietas", "GET"))).toBe(false);
  });

  it("lo guardado es lo que el catch-up sirve al día siguiente", async () => {
    await sembrarSaco("IG-012", "Maíz amarillo molido", "1200");
    const { json } = await post({ nombre: "Al motor", consulta: consultaDe("IG-012", 1200), animales: 120 });
    const dia = json.descontaraDesde;
    const ejec = await runFeedProgramCatchup(dia);
    expect(ejec.error).toBeUndefined();
    const consumos = await db.select().from(feedMovements)
      .where(and(eq(feedMovements.farmId, GRANJA), eq(feedMovements.movementType, "consumo_programa"),
                 eq(feedMovements.date, dia)));
    expect(consumos.length).toBeGreaterThan(0);
    expect(Number(consumos[0].quantity)).toBeGreaterThan(0);
  });
});
```

- [x] **Step 4: Correr y confirmar el rojo** — `npx vitest run tests/dietas-guardadas-api.test.ts`. Esperado: el
  primer `import` de `@/app/api/formulador/dietas/route` falla; cuando exista, el 403 por RBAC es el defecto de
  §6.3 de la spec y debe verse antes de agregar la línea de permiso.

- [x] **Step 5: Permisos y redacción de costos**

`src/lib/api-rbac.ts`, en la rama de escritura **antes** de
`if (startsWithPath(pathname, "/api/produccion")) return "production:write";` (línea 311), para que quede junto
a su gemela de lectura de la 155:

```ts
// Guardar una mezcla escribe el programa de la etapa: `production:write`, el mismo predicado que la ruta de
// programas. Mirar un plato no es gestionar producción, por eso la lectura quedó en `inventory:read`.
if (startsWithPath(pathname, "/api/formulador")) return "production:write";
```

`src/lib/api-handler.ts`, en el `Set` de `FINANCE_ONLY_FIELDS` junto a los nombres del formulador:

```ts
  // Dinero por animal y día: es un costo, no una métrica de mezcla. Sin esto, un operario lo vería.
  "costoanimaldia",
```

- [x] **Step 6: `saved-diets.ts`** — el guardado vive en un módulo para poder probarlo sin HTTP y para que la
  ruta tenga tres líneas.

```ts
// src/lib/feeding/saved-diets.ts
import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { feedDiets, feedDietItems, feedInventory } from "@/db/schema";
import { getCurrentFarmId } from "@/db/tenant-context";
import { calcularRacion } from "@/lib/feeding/diet-calculator";
import { baseDesdeConsulta, leerConsultaRacion, type ConsultaRacion } from "@/lib/feeding/diet-query";
import { idsDelMaestro } from "@/lib/feeding/feed-master-repository";
import { costoAnimalDia } from "@/lib/feeding/racion-rebano";
import { resolverEtapaDeStageKey, type EtapaDeFinca } from "@/lib/feeding/stage-catalog-resolver";
import { type ClientePrograma, reemplazarPrograma, validarPrograma } from "@/lib/feeding/program-apply";
import { markFeedingProgramsReviewed } from "@/lib/feeding/review";
import { proximoDiaDeConsumo } from "@/lib/feeding/runProgram";
import { hashExportToken } from "@/lib/export/auth";
import type { NormalizedProgramEntry } from "@/lib/feeding/program-validation";

export type { ConsultaRacion };
export type OrigenPrecio = "bodega" | "declarado" | "referencia";

const PATRON_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PATRON_TOKEN = /^[A-Za-z0-9_-]{32}$/;

/** `precios` es `ReadonlyMap`; JSON lo convierte en `{}`. Se aplan acá y solo acá. */
function insumosDe(c: ConsultaRacion): Record<string, unknown> {
  return { ...c, precios: c.precios === undefined ? null : Object.fromEntries(c.precios) };
}

export function parsearPlato(body: unknown): { ok: true; input: GuardarDietaInput } | { ok: false; error: string } {
  if (typeof body !== "object" || body === null) return { ok: false, error: "El cuerpo debe ser un objeto JSON." };
  const b = body as Record<string, unknown>;
  const nombre = typeof b.nombre === "string" ? b.nombre.trim() : "";
  if (nombre.length === 0 || nombre.length > 120) return { ok: false, error: "Ponle un nombre a la mezcla (1 a 120 caracteres)." };
  const consulta = typeof b.consulta === "string" ? b.consulta.trim() : "";
  if (consulta.length === 0 || consulta.length > 4000) {
    return { ok: false, error: "Falta `consulta`: sin la cadena de la calculadora no hay mezcla que recalcular." };
  }
  const animales = Number(b.animales);
  if (!Number.isInteger(animales) || animales <= 0 || animales > 1_000_000) {
    return { ok: false, error: "`animales` debe ser un entero mayor que 0." };
  }
  return {
    ok: true,
    input: {
      nombre, consulta, animales,
      loteId: typeof b.lote === "string" && PATRON_UUID.test(b.lote) ? b.lote : null,
      origenBorradorToken: typeof b.origenBorradorToken === "string" && PATRON_TOKEN.test(b.origenBorradorToken)
        ? b.origenBorradorToken : null,
    },
  };
}

/**
 * Saco de cada fila. `linea.ig` es la clave que usó el LP: uuid ⇒ es `feed_inventory.id` (la fila es un saco de
 * la finca); `IG-###` ⇒ puede que la finca ya tenga un saco de esa clase, y si no, se funda uno con los cinco
 * campos que manda `guardarEnInventario` (`FormuladorRacionClient.tsx:386-395`).
 */
async function resolverSacos(
  tx: ClientePrograma, farmId: string, lineas: LineaGuardada[],
): Promise<{ ok: true } | { ok: false; error: string }> {
  const ids = lineas.map((l) => l.ig).filter((ig) => PATRON_UUID.test(ig));
  const deLaFinca = ids.length === 0 ? [] : await tx.select({ id: feedInventory.id }).from(feedInventory)
    .where(and(eq(feedInventory.farmId, farmId), inArray(feedInventory.id, ids)));
  const validos = new Set(deLaFinca.map((f) => f.id));
  const ajeno = lineas.find((l) => PATRON_UUID.test(l.ig) && !validos.has(l.ig));
  if (ajeno) return { ok: false, error: `«${ajeno.nombre}» no es un alimento de tu inventario.` };

  const clases = [...new Set(lineas.map((l) => l.ig).filter((ig) => !PATRON_UUID.test(ig)))];
  const existentes = clases.length === 0 ? [] : await tx.select({
    id: feedInventory.id, standardCatalogId: feedInventory.standardCatalogId,
  }).from(feedInventory)
    .where(and(eq(feedInventory.farmId, farmId), inArray(feedInventory.standardCatalogId, clases)));
  const porClase = new Map(existentes.map((f) => [f.standardCatalogId as string, f.id]));

  for (const linea of lineas) {
    if (PATRON_UUID.test(linea.ig)) { linea.feedInventoryId = linea.ig; continue; }
    const conocido = porClase.get(linea.ig);
    if (conocido) { linea.feedInventoryId = conocido; continue; }
    if (linea.precioKgTalCual <= 0) {
      return { ok: false, error: `«${linea.nombre}» no tiene saco en tu inventario y no hay precio con el que fundarlo.` };
    }
    const [creado] = await tx.insert(feedInventory).values({
      farmId, standardCatalogId: linea.ig, name: linea.nombre, unit: "kg",
      costPerUnit: linea.precioKgTalCual.toFixed(4), currentStock: "0",
    }).returning({ id: feedInventory.id });
    porClase.set(linea.ig, creado.id);
    linea.feedInventoryId = creado.id;
  }
  return { ok: true };
}

/** Dos filas pueden caer en el mismo saco; `normalizeProgramEntries` rechaza repetir `feedId`. */
function fusionarPorSaco(lineas: LineaGuardada[]): NormalizedProgramEntry[] {
  const sumas = new Map<string, number>();
  for (const l of lineas) {
    if (l.feedInventoryId === null || l.gramosPorAnimal <= 0) continue;
    sumas.set(l.feedInventoryId, (sumas.get(l.feedInventoryId) ?? 0) + l.gramosPorAnimal);
  }
  return [...sumas].map(([feedId, gramos]) => ({
    feedId, percentage: 0, dailyAmountPerHen: Number(gramos.toFixed(2)),
  }));
}

export async function guardarYActivar(input: GuardarDietaInput): Promise<ResultadoGuardado> {
  const farmId = getCurrentFarmId();

  const leida = leerConsultaRacion(new URLSearchParams(input.consulta), {
    precioObligatorio: false, idsDelMaestro: await idsDelMaestro(),
  });
  if (!leida.ok) return { ok: false, status: 400, error: leida.mensaje };
  const consulta = leida.consulta;
  if (!consulta.stageKey) return { ok: false, status: 400, error: "Di la etapa antes de guardar la mezcla." };

  const resolucion = await resolverEtapaDeStageKey(farmId, consulta.especie, consulta.stageKey);
  if (!resolucion.ok) {
    const lista = resolucion.etapas.map((e) => e.value).join(", ");
    return {
      ok: false, status: 409, motivo: resolucion.motivo, etapas: resolucion.etapas,
      error: resolucion.motivo === "ambigua"
        ? `«${consulta.stageKey}» le cabe a más de una etapa tuya. Elige cuál: ${lista}.`
        : `No tienes publicada la etapa «${consulta.stageKey}». Tus etapas de ${consulta.especie}: ${lista || "ninguna"}.`,
    };
  }

  // Recálculo servidor: `insumos`, `feed_diet_items` y `feed_programs` salen del mismo número, no de tres
  // declaraciones que puedan discrepar.
  const racion = await calcularRacion(baseDesdeConsulta(consulta));
  const perfil = racion.formulacion.perfil;
  if (racion.formulacion.estado !== "optimada") {
    return { ok: false, status: 400, error: racion.formulacion.motivo ?? "La mezcla no cerró con esos alimentos y precios." };
  }
  if (perfil === null) return { ok: false, status: 400, error: "La mezcla no tiene perfil: no hay costo que registrar." };

  const gramos = racion.consumoDiarioGTalCual;
  const linea = racion.formulacion.lineas.map((l): LineaGuardada => {
    const origen = racion.origenes.porIngrediente[l.ig];
    const declarado = consulta.precios?.get(l.clase ?? l.ig) ?? consulta.precios?.get(l.ig);
    return {
      ig: l.ig, nombre: l.nombre,
      gramosPorAnimal: (l.participacionTalCualPct / 100) * gramos,
      participacionTalCualPct: l.participacionTalCualPct,
      precioKgTalCual: l.precioKgTalCual, deLaFinca: l.deLaFinca,
      origenPrecio: origen?.precioDeBodega ? "bodega" : declarado !== undefined ? "declarado" : "referencia",
      camposEstimados: origen?.deFicha ?? [],
      feedInventoryId: null,
    };
  });

  const sacos = await db.transaction(async (tx) => {
    // La misma llave del catch-up (`runProgram.ts:106`): activar mientras se materializa el día deja un
    // programa a medias.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${"feed-program:" + farmId}, 0))`);
    const resuelto = await resolverSacos(tx, farmId, linea);
    if (!resuelto.ok) throw new Error(resuelto.error);

    const [rev] = await tx.select({ n: sql<number>`coalesce(max(${feedDiets.revision}), 0)::int` }).from(feedDiets)
      .where(and(eq(feedDiets.farmId, farmId), eq(feedDiets.stageKey, consulta.stageKey!)));
    const [dieta] = await tx.insert(feedDiets).values({
      farmId, nombre: input.nombre, especie: consulta.especie, stageKey: consulta.stageKey!,
      stageCatalogoId: resolucion.stageCatalogoId, batchId: input.loteId,
      gramosPorAnimal: gramos.toFixed(2), animales: input.animales,
      costoKgTalCual: perfil.costoKgTalCual.toFixed(4),
      costoAnimalDia: costoAnimalDia(perfil.costoKgTalCual, gramos).toFixed(4),
      insumos: insumosDe(consulta), revision: rev.n + 1, estado: "activa",
      origenBorradorHash: input.origenBorradorToken ? hashExportToken(input.origenBorradorToken) : null,
      activatedAt: new Date(),
    }).returning();

    await tx.insert(feedDietItems).values(linea.map((l, i) => ({
      farmId, dietId: dieta.id, ordinal: i, ig: l.ig, feedInventoryId: l.feedInventoryId, nombre: l.nombre,
      gramosPorAnimal: l.gramosPorAnimal.toFixed(2), participacionTalCualPct: l.participacionTalCualPct.toFixed(2),
      precioKgTalCual: l.precioKgTalCual.toFixed(4), deLaFinca: l.deLaFinca,
      origenPrecio: l.origenPrecio, camposEstimados: l.camposEstimados,
    })));

    await tx.update(feedDiets).set({ estado: "reemplazada", updatedAt: new Date() })
      .where(and(eq(feedDiets.farmId, farmId), eq(feedDiets.stageCatalogoId, resolucion.stageCatalogoId),
                 eq(feedDiets.estado, "activa"), ne(feedDiets.id, dieta.id)));

    const entradas = fusionarPorSaco(linea);
    if (entradas.length === 0) throw new Error("El plato no tiene ninguna fila con gramos que servir.");
    const valido = await validarPrograma({ entries: entradas }, tx);
    if (!valido.ok) throw new Error(valido.error);
    await reemplazarPrograma(tx, resolucion.stageCatalogoId, valido.entries);
    return { dieta, linea };
  }).catch((e: unknown): { error: string; conflicto: boolean } => {
    const msg = e instanceof Error ? e.message : String(e);
    // El índice único parcial es el backstop de dos guardados concurrentes, no el mecanismo.
    if (/feed_diets_unica_activa_idx/.test(msg)) {
      return { conflicto: true, error: "Otra mezcla se activó al mismo tiempo en esta etapa. Vuelve a intentar." };
    }
    return { conflicto: false, error: msg };
  });

  if ("error" in sacos) {
    return sacos.conflicto
      ? { ok: false, status: 409, error: sacos.error, motivo: "conflicto", etapas: [] }
      : { ok: false, status: 400, error: sacos.error };
  }

  await markFeedingProgramsReviewed(farmId);   // fuera de la transacción, como hace la ruta de programas hoy
  return {
    ok: true,
    dieta: { ...sacos.dieta, lineas: sacos.linea },
    descontaraDesde: await proximoDiaDeConsumo(),
  };
}
```

`markFeedingProgramsReviewed` y `ClientePrograma` entran por el mismo import de `program-apply.ts`/`review.ts`
que T3 dejó exportado; `LineaGuardada` es mutable en `feedInventoryId` a propósito (lo escribe
`resolverSacos` una vez que conoce el saco), y `NormalizedProgramEntry` exige `percentage`, que
`withDerivedPercentages` recalcula — poner 0 no es un dato falso: es «derívame el porcentaje».

- [x] **Step 7: La ruta** — `src/app/api/formulador/dietas/route.ts`

```ts
/**
 * POST /api/formulador/dietas — guardar la mezcla elegida y activarla como programa de su etapa.
 * El cuerpo trae la consulta, no las filas: `guardarYActivar` recalcula y por eso el plato guardado es el que
 * el motor puede servir, no el que el navegador dice que vio (docs/plan-dietas-guardadas.md §4.1).
 */
import { NextRequest, NextResponse } from "next/server";
import { safeParseJson, withApiHandler } from "@/lib/api-handler";
import { getSessionUser } from "@/lib/auth";
import { guardarYActivar, parsearPlato } from "@/lib/feeding/saved-diets";

export const dynamic = "force-dynamic";

export const POST = withApiHandler(async (req: NextRequest) => {
  const user = await getSessionUser();
  const plato = parsearPlato(await safeParseJson(req));
  if (!plato.ok) return NextResponse.json({ error: plato.error }, { status: 400 });

  const resultado = await guardarYActivar(plato.input);
  if (!resultado.ok) return NextResponse.json(resultado, { status: resultado.status });
  return NextResponse.json(resultado, { status: 201 });
}, { permission: "production:write", audit: false });
```

`user` no se usa todavía en el cuerpo de la dieta (`created_by` queda nulo) y eso es correcto: `created_by` es
un `uuid` de `users` y el `id` de sesión no está garantizado que lo sea; rellenarlo es un cambio aparte, no una
suposición. Si `withApiHandler` no expone `safeParseJson`, usar el parseo con `try/catch` que ya usan las rutas
hermanas (`sed -n '1,40p' src/app/api/produccion/alimentacion/route.ts`) — **verificar antes de escribir**, no
asumir el nombre.

- [x] **Step 8: Verde** — `npx vitest run tests/dietas-guardadas-api.test.ts tests/formulador-dieta.test.ts`,
  luego `npx tsc --noEmit -p tsconfig.json && npx tsc --noEmit -p tsconfig.cli.json` y
  `npx eslint src/lib/feeding/saved-diets.ts src/lib/feeding/diet-query.ts src/lib/feeding/runProgram.ts src/app/api/formulador/dieta/route.ts src/app/api/formulador/dietas/route.ts src/lib/api-rbac.ts src/lib/api-handler.ts tests/dietas-guardadas-api.test.ts`.

- [x] **Step 9: Commit**

```bash
git add src/lib/feeding/saved-diets.ts src/app/api/formulador/dietas/route.ts tests/dietas-guardadas-api.test.ts \
        src/lib/feeding/diet-query.ts src/app/api/formulador/dieta/route.ts src/lib/feeding/runProgram.ts \
        src/lib/api-rbac.ts src/lib/api-handler.ts
git commit -m "feat(dietas): guardar la mezcla recalcula y reemplaza el programa de la etapa"
```

> **Diferencias registradas al ejecutar Task 4.** Ninguna cambia el diseño; todas son del boceto contra el código real.
>
> 1. **`withApiHandler` no toma opciones.** La firma es `withApiHandler(handler)` —un argumento—. El Step 7
>    escribía `{ permission: "production:write", audit: false }` y eso no compila. El permiso lo resuelve el
>    envoltorio llamando `getApiPermission(pathname, method, body)`, así que la regla nueva vive en
>    `src/lib/api-rbac.ts:310` (`/api/formulador` → `production:write` en el ramo de escritura; la lectura ya
>    caía en `inventory:read` en la línea 155). `safeParseJson` sí existe y su `SyntaxError` lo traduce el
>    propio envoltorio a 400, así que la ruta no necesita `try/catch`.
> 2. **Degradar antes de insertar.** El índice único parcial `feed_diets_unica_activa_idx`
>    `(farm_id, stage_catalogo_id) WHERE estado='activa'` no es diferido: el orden del boceto (insertar la
>    activa y luego degradar la anterior) chocaba contra sí mismo en el segundo guardado. Se invirtió y se
>    quitó el `ne(feedDiets.id, …)` que ya no hace falta.
> 3. **`validarPrograma` recibe el arreglo**, no `{ entries }`. `normalizeProgramEntries` exige
>    `Array.isArray(raw)`; pasarle el objeto devolvía «Agrega al menos un alimento al programa» —un 400 falso
>    sobre un plato que sí cerró.
> 4. **La mezcla del fixture no era la del boceto.** Con IG-012 (lombriz fresca) e IG-007 (larvas BSF) la
>    postura no cierra. El maestro tiene **una sola** fila con fósforo disponible alto (IG-117, 13.7 % MS) y
>    sin ella el LP rebota contra el piso de 0.4 % de la etapa; con maíz (IG-015) como grano energético sí
>    cierra, en seis filas. La finca del test usa `crypto.randomUUID()` en lugar de la id fija `…00b2`, que ya
>    había chocado contra `farms_pkey` en Task 1.
> 5. **`disponibles` no encierra el pool: lo abre con piso.** `diet-calculator.ts:908-916` lo convierte en
>    `forzados` («todos entran») y el catálogo completo termina la mezcla al mínimo costo. Consecuencias
>    directas sobre las pruebas del Step 3:
>    - `disponibles=IG-015` **no** es un plato imposible: cierra, y le agrega trigo, soya, carbonato y fosfato
>      desde el maestro. El caso «mezcla que no cierra» se reescribió con `excluidos` de las filas proteicas
>      (`SIN_PROTEINA`), donde el motor sí devuelve un 400 que nombra el cuello de botella («proteína: la fila
>      que más aporta llega a 12.6 % MS (IG-019) y la etapa exige 17.5»).
>    - El saco que era el programa viejo puede **volver** al programa nuevo (es parte del plato). Lo que se
>      afirma entonces no es «el trigo desapareció» sino que la fila `100 %` anterior se fue y que las filas
>      de `feed_programs` son exactamente los sacos de `feed_diet_items`, sumando 100 %.
> 6. **RBAC: los negativos se piden con roles reales.** `normalizeRole` (`rbac.ts:152-158`) manda cualquier
>    rol desconocido a `operario`, que **sí** tiene `production:write`; la aserción con `"visitor"` daba
>    `true` y no era un bug. Ahora se itera sobre veterinario/comercial/financiero/directivo, y la anonimía se
>    prueba por la ruta (401 y cero filas escritas), que es la frontera que le importa al productor. Se agregó
>    además `costoanimaldia` a `FINANCE_ONLY_FIELDS` (`api-handler.ts`): es dinero por animal y día, no una
>    métrica de mezcla.
>
> Evidencia: `tests/dietas-guardadas-api.test.ts` 8/8; `formulador-dieta` 21, `diet-query` 23,
> `feed-program-catchup` 5, `feed-program-cron` 3, `racion-rebano` 8 —60 verdes— como red de las dos
> extracciones (`baseDesdeConsulta`, `proximoDiaDeConsumo`).

---

### Task 5: `GET /api/formulador/dietas` — la lista de la etapa y el día de descuento

**Files:**
- Modify: `src/app/api/formulador/dietas/route.ts` (añadir `GET`)
- Modify: `src/lib/feeding/saved-diets.ts` (`proyectarLinea`, `listarDietas`)
- Test: `tests/dietas-guardadas-api.test.ts` (nuevo `describe`)

**Interfaces:**
- Consumes: `feedDiets`, `feedDietItems` (T1), `proximoDiaDeConsumo` (T4), `DietaConLineas`/`LineaGuardada` (T4).
- Produces:

```ts
/** Lo que la pantalla pinta. Los campos de dinero van en camelCase exacto: `FINANCE_ONLY_FIELDS` compara en
 *  minúsculas sobre las claves de la respuesta (`api-handler.ts:43-60`). */
export type DietaResumen = {
  id: string; nombre: string; especie: string; stageKey: string; revision: number; estado: string;
  gramosPorAnimal: string; animales: number; costoKgTalCual: string; costoAnimalDia: string;
  createdAt: string; activatedAt: string | null; lineas: LineaGuardada[];
};

export async function listarDietas(
  filtro: { stageKey?: string; loteId?: string }, limite?: number,
): Promise<{ dietas: DietaResumen[]; descontaraDesde: string }>;
```

- [x] **Step 1: Pruebas** — pegadas al archivo existente, reutilizando `post` y `GRANJA`.

```ts
describe("GET /api/formulador/dietas", () => {
  const get = async (q = "") => {
    sesion(rol);
    const res = await GET(new NextRequest(`http://localhost/api/formulador/dietas${q}`));
    return { status: res.status, json: await res.json() };
  };

  it("lista la etapa con sus renglones y el día desde el que cobra", async () => {
    await sembrarSaco("IG-012", "Maíz amarillo molido", "1200");
    const { json } = await post({ nombre: "Lista", consulta: consultaDe("IG-012", 1200), animales: 120 });
    const r = await get(`?etapa=gallina_postura`);
    expect(r.status).toBe(200);
    expect(r.json.descontaraDesde).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const encontrada = r.json.dietas.find((d: { id: string }) => d.id === json.dieta.id);
    expect(encontrada.lineas.length).toBeGreaterThan(0);
    expect(encontrada.activatedAt).toBeTruthy();
    expect(encontrada.insumos).toBeUndefined();     // la consulta cruda no viaja en la lista
  });

  it("sin filtro devuelve la activa y hasta 20 recientes", async () => {
    const r = await get();
    expect(r.json.dietas.filter((d: { estado: string }) => d.estado === "activa").length).toBeLessThanOrEqual(1);
    expect(r.json.dietas.length).toBeLessThanOrEqual(20);
  });

  it("el rol sin finanzas ve el plato sin dinero", async () => {
    rol = "operario";
    const r = await get("?etapa=gallina_postura");
    expect(r.status).toBe(200);
    for (const d of r.json.dietas) {
      expect(d.costoKgTalCual).toBeUndefined();
      expect(d.costoAnimalDia).toBeUndefined();
      expect(d.lineas.length).toBeGreaterThan(0);   // la mezcla sí se ve: redactar no es negar el plato
    }
    rol = "admin";
  });

  it("una sola consulta para dieta y renglones", async () => {
    const spy = vi.spyOn(db, "select");
    await get();
    expect(spy).toHaveBeenCalledTimes(2);   // una de dietas+ítems (join) y una del checkpoint
    spy.mockRestore();
  });
});
```

- [x] **Step 2: Rojo** — `GET` no exportado.

- [x] **Step 3: Implementar** — un `leftJoin` + agrupación en memoria; el `select` de `feed_diet_items` por
  dieta sería N+1 sobre una pantalla que se abre en el galpón con señal mala.

```ts
// src/lib/feeding/saved-diets.ts
/** Proyecta la fila de `feed_diet_items` al renglón que pinta la pantalla. Vive en un solo sitio porque
 *  `activarDieta` (T6) necesita exactamente la misma forma: si la lista y la reactivación proyectan distinto,
 *  el productor reactiva algo que no es lo que vio. */
function proyectarLinea(item: typeof feedDietItems.$inferSelect): LineaGuardada {
  return {
    ig: item.ig, nombre: item.nombre, gramosPorAnimal: Number(item.gramosPorAnimal),
    participacionTalCualPct: Number(item.participacionTalCualPct),
    precioKgTalCual: item.precioKgTalCual === null ? 0 : Number(item.precioKgTalCual),
    deLaFinca: item.deLaFinca, origenPrecio: item.origenPrecio as OrigenPrecio,
    camposEstimados: (item.camposEstimados as string[]) ?? [], feedInventoryId: item.feedInventoryId,
  };
}

export async function listarDietas(
  filtro: { stageKey?: string; loteId?: string }, limite = 20,
): Promise<{ dietas: DietaResumen[]; descontaraDesde: string }> {
  const farmId = getCurrentFarmId();
  const condiciones = [eq(feedDiets.farmId, farmId)];
  if (filtro.stageKey) condiciones.push(eq(feedDiets.stageKey, filtro.stageKey));
  if (filtro.loteId) condiciones.push(eq(feedDiets.batchId, filtro.loteId));

  const filas = await db.select({
    dieta: feedDiets,
    item: feedDietItems,
  }).from(feedDiets)
    .leftJoin(feedDietItems, and(eq(feedDietItems.dietId, feedDiets.id), eq(feedDietItems.farmId, farmId)))
    .where(and(...condiciones))
    .orderBy(sql`${feedDiets.revision} desc`)
    .limit(limite * 40);   // 40 renglones por plato es el tope real; la agrupación en memoria recorta a `limite`

  const porDieta = new Map<string, DietaConLineas>();
  for (const f of filas) {
    if (!f.dieta) continue;
    const existente = porDieta.get(f.dieta.id) ?? { ...f.dieta, lineas: [] as LineaGuardada[] };
    if (f.item) existente.lineas.push(proyectarLinea(f.item));
    porDieta.set(f.dieta.id, existente);
  }

  const dietas = [...porDieta.values()].sort((a, b) => b.revision - a.revision).slice(0, limite)
    .map((d) => ({
      id: d.id, nombre: d.nombre, especie: d.especie, stageKey: d.stageKey, revision: d.revision,
      estado: d.estado, gramosPorAnimal: d.gramosPorAnimal, animales: d.animales,
      costoKgTalCual: d.costoKgTalCual, costoAnimalDia: d.costoAnimalDia,
      createdAt: d.createdAt.toISOString(), activatedAt: d.activatedAt?.toISOString() ?? null,
      lineas: d.lineas,
    }));
  return { dietas, descontaraDesde: await proximoDiaDeConsumo() };
}
```

```ts
// src/app/api/formulador/dietas/route.ts — añadir al archivo del POST
export const GET = withApiHandler(async (req: NextRequest) => {
  const p = new URL(req.url).searchParams;
  const etapa = p.get("etapa");
  const lote = p.get("lote");
  if (lote !== null && !/^[0-9a-f-]{36}$/i.test(lote)) {
    return NextResponse.json({ error: "`lote` debe ser un identificador válido." }, { status: 400 });
  }
  return NextResponse.json(await listarDietas({ stageKey: etapa ?? undefined, loteId: lote ?? undefined }),
    { headers: { "Cache-Control": "no-store" } });
}, { permission: "inventory:read", audit: false });
```

- [x] **Step 4: Verde**, tsc ×2, eslint, commit

```bash
git add src/lib/feeding/saved-diets.ts src/app/api/formulador/dietas/route.ts tests/dietas-guardadas-api.test.ts
git commit -m "feat(dietas): la lista de mezclas de la etapa dice desde cuándo cobra"
```

> **Diferencias registradas al ejecutar Task 5.**
>
> 1. **El `GET` no recibe opciones del envoltorio.** Mismo hallazgo que en Task 4: la firma es
>    `withApiHandler(handler)`. Y no había que declarar `inventory:read` —`api-rbac.ts:155` ya lo aplica por
>    prefijo a todo `/api/formulador`—, así que el único cambio de permisos del task es el que hizo Task 4 en el
>    ramo de escritura.
> 2. **Orden por `createdAt`, no por `revision`.** `revision` numera una etapa: ordenar por ella cruzaba etapas y
>    el recorte del `limit` se llevaba los platos viejos de una etapa antes que los recientes de otra. La
>    agrupación en memoria conserva el orden de la consulta y recorta a `limite` sin re-ordenar.
> 3. **El anti-N+1 se afirma distinto.** El boceto pedía `toHaveBeenCalledTimes(2)`, pero el día de descuento
>    cuesta dos lecturas más (`appSettings` y `MAX(date)` dentro de `proximoDiaDeConsumo`). Lo que importa no es
>    el número sino que no crezca: la prueba guarda una mezcla, cuenta las consultas, guarda otra y exige el
>    mismo número con más dietas en la tabla.
> 4. **`ES_UUID` sale de `saved-diets.ts`** y lo reusa la ruta. El boceto escribía una segunda copia de la
>    expresión regular en el handler; dos patrones de uuid pueden discrepar, y Task 6 necesita el mismo.
> 5. **Los helpers del boceto no existían** (`sembrarSaco`, `consultaDe`, `rol` mutable). El `describe` nuevo usa
>    los del archivo —`plato`, `sesion`, un `get(q, role)`— y la misma `MEZCLA` que ya cierra.
>
> Evidencia: `tests/dietas-guardadas-api.test.ts` 13/13 (8 del POST + 5 del GET).

---

### Task 6: `POST /api/formulador/dietas/[id]/activar` y `DELETE /api/formulador/dietas/[id]`

**Files:**
- Create: `src/app/api/formulador/dietas/[id]/route.ts`, `src/app/api/formulador/dietas/[id]/activar/route.ts`
- Modify: `src/lib/feeding/saved-diets.ts` (`conLockDePrograma`, `activarDieta`, `borrarDieta`)
- Test: `tests/dietas-guardadas-api.test.ts`

**Interfaces:**
- Consumes: `reemplazarPrograma`, `validarPrograma` (T3), `fusionarPorSaco` (T4), los ítems de T1.
- Produces:

```ts
/** Ejecuta `fn` con la llave adaptativa del catch-up: un solo sitio escribe el `pg_advisory_xact_lock`. */
export async function conLockDePrograma<T>(farmId: string, fn: (tx: ClientePrograma) => Promise<T>): Promise<T>;
export async function activarDieta(id: string): Promise<ResultadoGuardado>;
export async function borrarDieta(id: string): Promise<{ ok: true } | { ok: false; status: 404 | 409; error: string }>;
```

- [x] **Step 1: Pruebas**

```ts
describe("reactivar y retirar", () => {
  it("reactivar una reemplazada degrada la actual y reaplica sus gramos", async () => {
    await sembrarSaco("IG-012", "Maíz amarillo molido", "1200");
    const a = await post({ nombre: "A", consulta: consultaDe("IG-012", 1200), animales: 120 });
    const b = await post({ nombre: "B", consulta: consultaDe("IG-012", 900), animales: 120 });
    const res = await activar(a.json.dieta.id);
    expect(res.status, JSON.stringify(await res.json())).toBe(200);
    const [vieja] = await db.select().from(feedDiets).where(eq(feedDiets.id, a.json.dieta.id));
    const [nueva] = await db.select().from(feedDiets).where(eq(feedDiets.id, b.json.dieta.id));
    expect(vieja.estado).toBe("activa");
    expect(nueva.estado).toBe("reemplazada");
  });

  it("si el saco ya no existe y la clase no está en el maestro: 409 que nombra el alimento", async () => {
    const { json } = await post({ nombre: "C", consulta: consultaDe("IG-012", 1200), animales: 120 });
    await db.delete(feedInventory).where(eq(feedInventory.farmId, GRANJA));
    const res = await activar(json.dieta.id);
    expect(res.status).toBe(409);
    expect((await res.json()).error).toContain("Maíz amarillo molido");
  });

  it("no se borra la dieta que está alimentando hoy", async () => {
    const { json } = await post({ nombre: "D", consulta: consultaDe("IG-012", 1200), animales: 120 });
    expect((await borrar(json.dieta.id)).status).toBe(409);
  });

  it("borrar una inactiva lleva sus renglones por cascade", async () => {
    const a = await post({ nombre: "E", consulta: consultaDe("IG-012", 1200), animales: 120 });
    const b = await post({ nombre: "F", consulta: consultaDe("IG-012", 900), animales: 120 });
    expect((await borrar(a.json.dieta.id)).status).toBe(204);
    expect(await db.select().from(feedDietItems).where(eq(feedDietItems.dietId, a.json.dieta.id))).toHaveLength(0);
    expect((await borrar("00000000-0000-0000-0000-0000000000ff")).status).toBe(404);
    expect((await borrar(b.json.dieta.id)).status).toBe(204);
  });

  it("una dieta de otra finca no existe para esta: 404, no 403", async () => {
    expect((await borrar("00000000-0000-0000-0000-0000000000fe")).status).toBe(404);
  });
});
```

con los dos helpers locales del `describe`:

```ts
const activar = (id: string) => {
  sesion(rol);
  return ACTIVAR_POST(new NextRequest(`http://localhost/api/formulador/dietas/${id}/activar`, { method: "POST" }),
    { params: Promise.resolve({ id }) });
};
const borrar = async (id: string) => {
  sesion(rol);
  const res = await BORRAR(new NextRequest(`http://localhost/api/formulador/dietas/${id}`, { method: "DELETE" }),
    { params: Promise.resolve({ id }) });
  return { status: res.status };
};
```

- [x] **Step 2: Rojo.**

- [x] **Step 3: Implementar.** `activarDieta` **no** recalcula: re-aplica la instantánea que se guardó, que es
  lo que el productor vio cuando eligió. Y `conLockDePrograma` reemplaza el `tx.execute` suelto de T4 para que
  la llave esté escrita una vez.

```ts
// src/lib/feeding/saved-diets.ts
export async function conLockDePrograma<T>(farmId: string, fn: (tx: ClientePrograma) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${"feed-program:" + farmId}, 0))`);
    return fn(tx);
  });
}

export async function activarDieta(id: string): Promise<ResultadoGuardado> {
  const farmId = getCurrentFarmId();
  const [dieta] = await db.select().from(feedDiets).where(and(eq(feedDiets.farmId, farmId), eq(feedDiets.id, id)));
  if (!dieta) return { ok: false, status: 404, error: "Esa mezcla no existe en tu finca." };
  if (!dieta.stageCatalogoId) {
    return { ok: false, status: 409, error: `La mezcla «${dieta.nombre}» perdió su etapa; vuelve a calcularla.`,
            motivo: "sin_etapa", etapas: [] };
  }
  const items = await db.select().from(feedDietItems).where(eq(feedDietItems.dietId, id));
  const lineas = items.map(proyectarLinea);

  return conLockDePrograma(farmId, async (tx) => {
    const sinSaco = lineas.filter((l) => l.feedInventoryId !== null && l.gramosPorAnimal > 0);
    const vivos = await tx.select({ id: feedInventory.id }).from(feedInventory)
      .where(and(eq(feedInventory.farmId, farmId), inArray(feedInventory.id, sinSaco.map((l) => l.feedInventoryId!))));
    const vivosIds = new Set(vivos.map((v) => v.id));
    const hueso = sinSaco.find((l) => !vivosIds.has(l.feedInventoryId!));
    if (hueso) {
      throw new Error(`${hueso.nombre} ya no tiene ficha en tu inventario: reactívalo o calcula una mezcla nueva.`);
    }
    const entradas = fusionarPorSaco(lineas);
    if (entradas.length === 0) throw new Error("Esta mezcla no tiene ninguna fila con gramos que servir.");
    const valido = await validarPrograma({ entries: entradas }, tx);
    if (!valido.ok) throw new Error(valido.error);

    await tx.update(feedDiets).set({ estado: "reemplazada", updatedAt: new Date() })
      .where(and(eq(feedDiets.farmId, farmId), eq(feedDiets.stageCatalogoId, dieta.stageCatalogoId!),
                 eq(feedDiets.estado, "activa"), ne(feedDiets.id, id)));
    const [activa] = await tx.update(feedDiets)
      .set({ estado: "activa", activatedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(feedDiets.farmId, farmId), eq(feedDiets.id, id))).returning();
    await reemplazarPrograma(tx, dieta.stageCatalogoId, valido.entries);
    return { dieta: { ...activa, lineas }, descontaraDesde: await proximoDiaDeConsumo(tx) };
  }).then(async (r) => { await markFeedingProgramsReviewed(farmId); return r; })
    // Todo lo que lanza el `tx` es estado que cambió desde que se guardó (saco borrado, plato vacío, catálogo
    // inválizable hoy): 409 con `conflicto`, no 400 — el productor no escribió nada malo en esta petición.
    .catch((e: unknown) => ({ ok: false as const, status: 409 as const, error: e instanceof Error ? e.message : String(e),
                             motivo: "conflicto" as const, etapas: [] as EtapaDeFinca[] }));
}

export async function borrarDieta(id: string) {
  const farmId = getCurrentFarmId();
  const [dieta] = await db.select({ id: feedDiets.id, estado: feedDiets.estado }).from(feedDiets)
    .where(and(eq(feedDiets.farmId, farmId), eq(feedDiets.id, id)));
  if (!dieta) return { ok: false as const, status: 404 as const, error: "Esa mezcla no existe en tu finca." };
  if (dieta.estado === "activa") {
    return { ok: false as const, status: 409 as const,
             error: "Está alimentando ahora mismo: activa otra mezcla o ve a Inventarios → Alimentación para escribir el programa a mano." };
  }
  await db.delete(feedDiets).where(eq(feedDiets.id, id));   // los ítems caen por cascade; `farm_id` ya filtró el inquilino
  return { ok: true as const };
}
```

Las rutas son delgadas y con el mismo contrato de códigos que §4.3/§4.4. El filtro de forma antes de tocar la BD
no es decorado: `feed_diets.id` es `uuid`, así que un id malformado haría que Postgres devolviera
`invalid input syntax for type uuid` y `withApiHandler` lo convertiría en 500 con el mensaje crudo. Para el
productor un id imposible y un id que no es suyo son la misma noticia:

```ts
const ES_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NO_EXISTE = { error: "Esa mezcla no existe en tu finca." };
```

```ts
// src/app/api/formulador/dietas/[id]/activar/route.ts
export const POST = withApiHandler(async (_req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  if (!ES_UUID.test(id)) return NextResponse.json(NO_EXISTE, { status: 404 });
  const r = await activarDieta(id);
  if (!r.ok) return NextResponse.json(r, { status: r.status });
  return NextResponse.json(r);
}, { permission: "production:write", audit: false });
```

```ts
// src/app/api/formulador/dietas/[id]/route.ts
export const DELETE = withApiHandler(async (_req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  if (!ES_UUID.test(id)) return NextResponse.json(NO_EXISTE, { status: 404 });
  const r = await borrarDieta(id);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
  return new NextResponse(null, { status: 204 });
}, { permission: "production:write", audit: false });
```

Si `withApiHandler` no pasa el segundo argumento con `{ params }` a este tipo de handler, seguir la firma exacta
de `src/app/api/produccion/etapas/[id]/programa/route.ts` (que ya es una ruta con parámetro y ya funciona).

- [x] **Step 4: Verde**, tsc ×2, eslint, commit
  `git commit -m "feat(dietas): reactivar reaplica la instantánea y retirar protege la activa"`

**Diferencias registradas al ejecutar Task 6**

1. **El chequeo del saco colgante del sketch era inalcanzable.** `feed_diet_items.feed_inventory_id` es
   `on delete set null` (0083), así que la consulta «¿estos ids siguen vivos?» nunca devuelve un faltante: la fila
   queda con `null`. Se reemplazó por el invariante real —renglón con gramos y `feedInventoryId === null`⇒ el plato
   cambió desde que se guardó— y el 409 nombra el alimento. Cuesta cero lecturas en vez de una sobre el pool.
2. **La prueba simula el retiro del saco, no lo borra.** `update feed_diet_items set feed_inventory_id = null`
   reproduce exactamente lo que Postgres hace solo; borrar los sacos chocaría contra las FK de `feed_programs` y
   `feed_movements` que sembraron los casos anteriores del mismo archivo.
3. **`withApiHandler` no recibe opciones.** El sketch pasaba `{ permission: "production:write", audit: false }`;
   la firma es de un argumento y el permiso lo resuelve `getApiPermission` por prefijo (`api-rbac.ts:310`).
4. **`validarPrograma` recibe el array**, no `{ entries }` — el mismo defecto que en Task 4, repetido en el
   sketch de Task 6. Acá se corrigió antes de escribir la prueba.
5. **`ES_UUID` y `NO_EXISTE` se exportan desde `saved-diets.ts`** en lugar de re-declararse en cada ruta, por la
   misma razón que `validarPrograma` en Task 4: dos regex o dos textos del 404 se desincronizan y la pantalla
   muestra dos mensajes para el mismo hecho. La prueba exige que inexistente, malformado y de otra finca den
   literalmente el mismo mensaje.
6. **El `select` de renglones filtra por finca además del RLS** (`farmId` + `dietId`), y `proyectarLinea` se
   reutiliza sin copia local.
7. **`guardarYActivar` pasó a tomar la transacción con `conLockDePrograma`**: la llave adaptativa queda escrita
   en un solo sitio. Un test de red (reactivar y luego guardar) fue el que forzó este punto, ver 8.
8. **Se añadió una prueba que el plan no tenía**: «guardar sigue siendo activar». `ne(id)` en la degradación es lo
   que impide que dos activas choquen contra `feed_diets_unica_activa_idx` cuando un `POST` guarda sobre una
   mezcla reactivada; sin él, `rev` ya es activa y el `INSERT` con la nueva activa choca. Ninguna prueba del repo
   cubría ese interlock: `formulador-dieta.test.ts` solo importa el `GET` de `/api/formulador/dieta`, así que el
   `POST` de mezclas solo corría bajo su propio archivo.
9. **Rojo del Paso 2 confirmado como `Cannot find package`** de las dos rutas nuevas: ningún otro archivo del
   repo ejercitaba el contrato, así que no había forma de que pasara en verde.
10. **Queda sin prueba, a propósito:** el guard `if (!promovida)` (la mezcla se retiró entre la lectura y el
    `UPDATE`) necesita concurrencia real; su mensaje no es parte del contrato estable y el 409 lo cubre igual.
11. **`tsc` atrapó lo que las pruebas no podían:** el narrowing de `dieta.stageCatalogoId` no sobrevive al
    closure de la transacción (TS pierde el narrowing de propiedades a través de funciones), así que el
    `stageId` local es obligatorio antes de `and()`/`reemplazarPrograma`. El sketch del plan lo resolvía con
    `!`; se prefirió la constante para que el null siga siendo imposible por tipos y no por promesa.

---

### Task 7: Borrador público (POST + GET) y el alta en `src/proxy.ts`

**Files:**
- Create: `src/lib/feeding/ration-drafts.ts`
- Create: `src/app/api/public/racion/guardar/route.ts`, `src/app/api/public/racion/guardar/[token]/route.ts`
- Modify: `src/proxy.ts` (`PUBLIC_EXACT`, `PUBLIC_PREFIXES`)
- Test: `tests/public-racion-borrador.test.ts`

**Interfaces:**
- Consumes: `leerConsultaRacion`, `baseDesdeConsulta` (T4), `calcularRacionPublica`
  (`src/lib/feeding/public-ration.ts:223`), `idsDelMaestro`, `hashExportToken`,
  `rateLimitResponse`/`getClientIp`/`buildRateLimitKey`/`resetRateLimits` (`src/lib/rate-limit.ts:6,58,81,202,219`),
  `publicRationDrafts` (T1).
- Produces:

```ts
export const VIGENCIA_DIAS = 90;
export async function crearBorrador(a: { consulta: string; nombre: string | null; ip: string }):
  Promise<{ ok: true; token: string; enlace: string; expiraEn: string } | { ok: false; error: string }>;
export async function leerBorrador(token: string):
  Promise<{ ok: true; borrador: { nombre: string | null; consulta: string; resultado: unknown; reclamada: boolean } }
    | { ok: false; status: 404 | 410 }>;
```

- [x] **Step 1: Pruebas** — sin sesión (no hay `vi.mock` de auth: la ruta no la consulta).

```ts
// tests/public-racion-borrador.test.ts
import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { db } from "@/db";
import { publicRationDrafts } from "@/db/schema";
import { resetRateLimits } from "@/lib/rate-limit";
import POST_RUTA from "@/app/api/public/racion/guardar/route";
import GET_TOKEN from "@/app/api/public/racion/guardar/[token]/route";

const CONSULTA = "especie=gallina&etapa=gallina_postura&gramos=118&precio=2500&precios=IG-012%3A2100";

async function crear(ip = "1.2.3.4") {
  const res = await POST_RUTA(new NextRequest("http://localhost/api/public/racion/guardar", {
    method: "POST", headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify({ consulta: CONSULTA, nombre: "Mi mezcla" }),
  }));
  return { status: res.status, json: await res.json().catch(() => null) };
}

beforeEach(() => resetRateLimits("public-racion-draft"));
```

```ts
describe("borrador anónimo", () => {
  it("crea un enlace con token de 32 chars y guarda solo su hash", async () => {
    const { status, json } = await crear();
    expect(status, JSON.stringify(json)).toBe(200);
    expect(json.token).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(json.enlace).toContain(`/formulador?borrador=${json.token}`);

    const [fila] = await db.select().from(publicRationDrafts).where(eq(publicRationDrafts.tokenPrefix, json.token.slice(0, 12)));
    expect(fila.tokenHash).toHaveLength(64);
    expect(fila.tokenHash).not.toBe(json.token);
    expect(fila.consulta).toBe(CONSULTA);                     // la cadena, no un objeto aplanado
    expect(fila.expiresAt.getTime()).toBeGreaterThan(Date.now() + 89 * 86_400_000);
  });

  it("ignora el resultado que manda el cliente y persiste el suyo", async () => {
    const res = await POST_RUTA(new NextRequest("http://localhost/api/public/racion/guardar", {
      method: "POST", headers: { "Content-Type": "application/json", "x-forwarded-for": "1.2.3.5" },
      body: JSON.stringify({ consulta: CONSULTA, nombre: null, resultado: { costoKgTalCual: 1e9 } }),
    }));
    const json = await res.json();
    const [fila] = await db.select().from(publicRationDrafts).where(eq(publicRationDrafts.tokenPrefix, json.token.slice(0, 12)));
    expect(JSON.stringify(fila.resultado)).not.toContain("1000000000");
  });

  it("el GET devuelve la misma cadena y `precios` reconstruye un Map", async () => {
    const { json } = await crear("1.2.3.6");
    const leido = await GET_TOKEN(new NextRequest(`http://localhost/api/public/racion/guardar/${json.token}`),
      { params: Promise.resolve({ token: json.token }) });
    expect(leido.status).toBe(200);
    const cuerpo = await leido.json();
    const releida = new URLSearchParams(cuerpo.consulta);
    expect(releida.get("precios")).toBe("IG-012:2100");
  });

  it("quinta creación por IP pasa, sexta no", async () => {
    for (let i = 0; i < 5; i++) expect((await crear("9.9.9.9")).status).toBe(200);
    expect((await crear("9.9.9.9")).status).toBe(429);
    expect((await crear("9.9.9.8")).status).toBe(200);   // el límite es por IP, no global
  });

  it("token caducado: 410; inexistente: 404 con el mismo cuerpo", async () => {
    const { json } = await crear("1.2.3.7");
    await db.update(publicRationDrafts).set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(publicRationDrafts.tokenPrefix, json.token.slice(0, 12)));
    const viejo = await GET_TOKEN(new NextRequest(`http://localhost/api/public/racion/guardar/${json.token}`),
      { params: Promise.resolve({ token: json.token }) });
    const fantasma = await GET_TOKEN(new NextRequest("http://localhost/api/public/racion/guardar/noexiste"),
      { params: Promise.resolve({ token: "noexiste" }) });
    expect(viejo.status).toBe(410);
    expect(fantasma.status).toBe(404);
    expect(await fantasma.json()).toEqual(await viejo.json());
  });
});
```

- [x] **Step 2: Rojo** y anotar el motivo exacto: si la prueba llegara a la ruta pero el proxy la cortara, el
  rojo diría 307/401 — eso es lo que prueba que el alta del Step 3 no es decorativa.

- [x] **Step 3: Alta en el proxy** (verificado en §6.4 de la spec: `PUBLIC_EXACT` es igualdad, `PUBLIC_PREFIXES`
  es `startsWith` sin normalizar):

```ts
// PUBLIC_EXACT, junto a "/api/public/racion": el POST que crea el borrador.
"/api/public/racion/guardar",
// PUBLIC_PREFIXES: solo el subárbol del token. No abrir "/api/public/racion/": volvería pública, en
// silencio, cualquier ruta futura debajo de ese prefijo.
"/api/public/racion/guardar/",
```

- [x] **Step 4: `ration-drafts.ts`**

```ts
// src/lib/feeding/ration-drafts.ts
import { eq, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { publicRationDrafts } from "@/db/schema";
import { calcularRacionPublica } from "@/lib/feeding/public-ration";
import { baseDesdeConsulta, leerConsultaRacion } from "@/lib/feeding/diet-query";
import { idsDelMaestro } from "@/lib/feeding/feed-master-repository";
import { hashExportToken } from "@/lib/export/auth";
import { buildRateLimitKey, getClientIp } from "@/lib/rate-limit";

export const VIGENCIA_DIAS = 90;
const PATRON_TOKEN = /^[A-Za-z0-9_-]{32}$/;

/** `publicRationDrafts` no tiene `farm_id` (§2.3), así que ninguna de estas funciones abre contexto de finca. */
export async function crearBorrador(a: { consulta: string; nombre: string | null; ip: string }):
  Promise<{ ok: true; token: string; enlace: string; expiraEn: string } | { ok: false; error: string }> {
  // Fuera de la app no hay bodega: sin precio declarado no hay costo posible, y por eso acá sí es obligatorio.
  const leida = leerConsultaRacion(new URLSearchParams(a.consulta), {
    precioObligatorio: true, idsDelMaestro: await idsDelMaestro(),
  });
  if (!leida.ok) return { ok: false, error: leida.mensaje };

  // El servidor recalcula: el enlace no puede mostrar una mezcla con números que alguien escribió a mano.
  const resultado = await calcularRacionPublica(baseDesdeConsulta(leida.consulta));

  const token = crypto.randomBytes(24).toString("base64url");
  const expiraEn = new Date(Date.now() + VIGENCIA_DIAS * 86_400_000);
  await db.insert(publicRationDrafts).values({
    tokenHash: hashExportToken(token), tokenPrefix: token.slice(0, 12),
    consulta: a.consulta, resultado, nombre: a.nombre, ipHash: buildRateLimitKey("public-racion-draft-ip", a.ip),
    expiresAt: expiraEn,
  });
  // Purga de paso, sin cron: la tabla es pública y sin esto crece para siempre.
  await db.delete(publicRationDrafts).where(lt(publicRationDrafts.expiresAt, sql`now()`));

  return { ok: true, token, enlace: `/formulador?borrador=${token}`, expiraEn: expiraEn.toISOString() };
}

export async function leerBorrador(token: string) {
  if (!PATRON_TOKEN.test(token)) return { ok: false as const, status: 404 as const };
  const [fila] = await db.select().from(publicRationDrafts)
    .where(eq(publicRationDrafts.tokenHash, hashExportToken(token)));
  if (!fila) return { ok: false as const, status: 404 as const };
  if (fila.expiresAt.getTime() < Date.now()) return { ok: false as const, status: 410 as const };
  return {
    ok: true as const,
    borrador: {
      nombre: fila.nombre, consulta: fila.consulta, resultado: fila.resultado,
      reclamada: fila.claimedFarmId !== null,
    },
  };
}
```

- [x] **Step 5: Las dos rutas** — sin `withApiHandler` (no hay sesión que consultar), con `rateLimitResponse`
  en el namespace `public-racion-draft`, ventana 1 h, 5 por IP, igual que `api/public/racion/route.ts:15-35`:

```ts
// src/app/api/public/racion/guardar/route.ts
export const dynamic = "force-dynamic";

export default async function POST(req: NextRequest) {
  const limitado = await rateLimitResponse(req, {
    namespace: "public-racion-draft", windowMs: 60 * 60 * 1000, maxAttempts: 5,
    message: "Guardaste muchas mezclas seguidas. Espera una hora.",
  });
  if (limitado) return limitado;

  const body = await req.json().catch(() => null) as { consulta?: unknown; nombre?: unknown } | null;
  const consulta = typeof body?.consulta === "string" ? body.consulta : "";
  const nombre = typeof body?.nombre === "string" ? body.nombre.trim().slice(0, 120) : null;
  if (consulta.length === 0 || consulta.length > 4000) {
    return NextResponse.json({ error: "Falta la consulta de la calculadora." }, { status: 400 });
  }
  const r = await crearBorrador({ consulta, nombre, ip: getClientIp(req) });
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
  return NextResponse.json(r, { headers: { "Cache-Control": "no-store" } });
}
```

```ts
// src/app/api/public/racion/guardar/[token]/route.ts
export default async function GET(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const limitado = await rateLimitResponse(req, { namespace: "public-racion-draft", windowMs: 60 * 60 * 1000, maxAttempts: 30 });
  if (limitado) return limitado;
  const { token } = await params;
  const r = await leerBorrador(token);
  if (!r.ok) {
    // 404 y 410 con el mismo cuerpo: un cuerpo distinto por estado sería un oráculo de enumeración.
    return NextResponse.json({ error: "Ese enlace de mezcla no está disponible." }, { status: r.status });
  }
  return NextResponse.json(r.borrador, { headers: { "Cache-Control": "no-store" } });
}
```

- [x] **Step 6: Verde**, tsc ×2, eslint de los cuatro archivos, commit
  `git commit -m "feat(dietas): el visitante sin cuenta guarda su mezcla con enlace"`

**Diferencias registradas al ejecutar Task 7**

1. **`calcularRacionPublica` no acepta lo que devuelve `baseDesdeConsulta`.** El sketch llamaba
   `calcularRacionPublica(baseDesdeConsulta(c))` y no compila: el calculador público pide su propio objeto campo
   por campo (`precioReferenciaKg` obligatorio, `opciones`, sin `fecha` ni `sinReferencia`). Se extrajo
   `argsPublicosDesde(c)` a `public-ration.ts` y la ruta pública existente pasó a usarlo — una sola copia del
   mapeo, que es justo lo que §2.1 exige: el enlace y la calculadora no pueden discrepar.
2. **`buildRateLimitKey` no sirve para `ip_hash`.** Lanza `RateLimitStoreUnavailable` si
   `RATE_LIMIT_HMAC_SECRET` no tiene ≥32 bytes, su default es `""`, ningún env de esta máquina lo fija, y sería
   el primer uso fuera de `rate-limit.ts`: el POST habría caído a 503 en cada intento. Se guarda
   `hashExportToken(ip)`, el digest del repo. Consecuencia dicha en el código: el hash de un IPv4 es enumerable,
   así que la columna «no guarda la IP cruda», no «anonimiza al visitante».
3. **El límite de tasa necesita `x-enforce-rate-limit: 1` en test.** `checkRequestRateLimit` devuelve
   `limited: false` con `NODE_ENV=test` salvo opt-in (`rate-limit.ts:189`); sin la cabecera, el caso «quinta pasa
   y sexta no» habría salido verde sin límite alguno.
4. **La IP de prueba entra por `x-test-client-ip`, no por `x-forwarded-for`.** En test `getClientIp` solo lee esa
   cabecera; con `x-forwarded-for` las cuatro IPs del sketch colapsan en `127.0.0.1` y el límite deja de ser por
   IP. Lo mismo vale para el `ipHash` persistido.
5. **Rutas con exportaciones nombradas** (`export async function POST/GET`), como `api/public/racion/route.ts` y
   `api/formulador/dietas/route.ts`; el `export default` del sketch contradice la convención del repo y el
   `import { GET }` de las pruebas hermanas.
6. **`nombre` se recorta a 120, no se rechaza**: la tabla tiene `varchar(120)` + `check`, así que un nombre largo
   tronaría en 500. Se afirma el recorte en la prueba.
7. **El alta del proxy se prueba llamando a `proxy()`** (patrón de `public-racion-tool.test.ts:533`), no leyendo
   el archivo: el contrato llama a los handlers a mano y jamás ve el 401, así que sin esa prueba el Step 3 podía
   estar mal y quedar verde. Se afirma además que `/api/formulador/dietas` sigue en 401, para documentar que no
   se abrió de más.
8. **`maxAttempts` corta en `count > maxAttempts`** (`rate-limit.ts:153`), o sea cinco creaciones permitidas y la
   sexta en 429 — el número del sketch era correcto por casualidad, queda dicho para el que ajuste la ventana.

---

### Task 8: `/formulador` — «Guardar y activar», el diálogo y la lista de la etapa

**Files:**
- Create: `src/app/(app)/formulador/_components/ConfirmarGuardado.tsx`, `.../DietasGuardadas.tsx`
- Modify: `src/app/(app)/formulador/_components/FormuladorRacionClient.tsx`
- Test: `tests/lo-que-tengo-ui.test.ts`

**Interfaces:**
- Consumes: `POST /api/formulador/dietas` (T4), `GET /api/formulador/dietas` (T5), `POST .../[id]/activar` (T6),
  `apiFetch` (línea 24), `role` + `canPerformAction` (25-26), estado `consulta` y `form` del cliente,
  `Button`/`Card`/`Badge` de `@/components/ui`, el patrón `<dialog>` de `src/components/racion/OpcionesModal.tsx:8,53-58`.
- **No** consume `puedeRegistrar` (línea 175): esa variable mezcla `finance:read` con `production:write`, y un
  rol que ve finanzas pero no escribe producción vería un botón que le devuelve 403.

- [x] **Step 1: Pins de fuente** en `tests/lo-que-tengo-ui.test.ts`, con los mismos helpers de lectura de
  archivo que ya usa la tanda anterior:

```ts
const cliente = leer("src/app/(app)/formulador/_components/FormuladorRacionClient.tsx");
const confirmar = leer("src/app/(app)/formulador/_components/ConfirmarGuardado.tsx");
const publica = leer("src/app/recursos/herramientas/calculadora-de-raciones/RacionCalculator.tsx");

expect(confirmar).toContain("Guardar y activar");
expect(confirmar).toContain("todos los lotes de esa etapa");   // riesgo 1 (§7)
expect(confirmar).toContain("puede quedar en negativo");       // riesgo 2
expect(confirmar).toContain("consumo manual");                 // riesgo 3
expect(cliente).toContain("canPerformAction(role, \"production:write\")");
expect(cliente).not.toContain("puedeRegistrar && <ConfirmarGuardado");   // el botón no se abre con el permiso equivocado
expect(cliente).toContain("<DietasGuardadas");
expect(publica).not.toContain("Guardar y activar");            // sin cuenta no hay programa que activar
```

- [x] **Step 2: Rojo.**

- [x] **Step 3: `ConfirmarGuardado.tsx`** — `<dialog>` nativo (foco, Esc y `showModal()` gratis), nombra los
  tres riesgos y el día que devolvió el `GET`, y el botón destrabado solo después de escribir el nombre:

```tsx
"use client";

export default function ConfirmarGuardado({
  abierto, nombre, descuento, cargando, onNombre, onCerrar, onConfirmar,
}: {
  abierto: boolean; nombre: string; descuento: string | null; cargando: boolean;
  onNombre: (v: string) => void; onCerrar: () => void; onConfirmar: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {                       // mostrar/ocultar un `<dialog>` es imperativo, no estado de render
    const d = ref.current;
    if (!d) return;
    if (abierto && !d.open) d.showModal();
    if (!abierto && d.open) d.close();
  }, [abierto]);

  return (
    <dialog ref={ref} onClose={onCerrar} className="rounded-2xl border border-stone-300 p-5">
      <h2 className="text-lg font-semibold">Guardar y activar «{nombre || "esta mezcla"}»</h2>
      <ul className="my-3 list-disc space-y-1 pl-5 text-sm">
        <li>Reemplaza el programa de la etapa: comen esta mezcla <b>todos los lotes de esa etapa</b>.</li>
        <li>
          Descuenta inventario desde {descuento ?? "el último día registrado"} y, si no alcanza en la bodega,
          el saldo <b>puede quedar en negativo</b>: aparece como deuda, no como error.
        </li>
        <li>Los días que ya tienen <b>consumo manual</b> registrado no se repiten.</li>
      </ul>
      <label className="block text-sm">
        Nombre de la mezcla
        <input value={nombre} onChange={(e) => onNombre(e.target.value)} maxLength={120}
          className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2" />
      </label>
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="ghost" onClick={onCerrar}>Cancelar</Button>
        <Button onClick={onConfirmar} disabled={cargando || nombre.trim().length === 0}>
          {cargando ? "Guardando…" : "Guardar y activar"}
        </Button>
      </div>
    </dialog>
  );
}
```

- [x] **Step 4: `DietasGuardadas.tsx`** — una fila por mezcla, con «Activar» en las inactivas. La carga va en
  un `useEffect` con `useState` de estado (el patrón de `useCatalogoAlimentos`), **nunca** `setState` durante el
  render: `react-hooks/set-state-in-effect` es error en este repo.

```tsx
"use client";
export function DietasGuardadas({ etapa, onCambiar }: { etapa: string; onCambiar?: () => void }) {
  const [estado, setEstado] = useState<{ cargando: boolean; error: string | null; descontaraDesde: string | null; dietas: DietaResumen[] }>(
    { cargando: true, error: null, descontaraDesde: null, dietas: [] });

  useEffect(() => {
    let vivo = true;
    apiFetch(`/api/formulador/dietas?etapa=${encodeURIComponent(etapa)}`)
      .then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j?.error ?? `HTTP ${r.status}`); return j; })
      .then((j) => vivo && setEstado({ cargando: false, error: null, descontaraDesde: j.descontaraDesde, dietas: j.dietas }))
      .catch((e: Error) => vivo && setEstado({ cargando: false, error: e.message, descontaraDesde: null, dietas: [] }));
    return () => { vivo = false; };
  }, [etapa]);
  // …render: nombre · rev · estado · g/ave · $/ave/día · botón «Activar» con `confirm()` corto.
}
```

`DietaResumen` se importa como tipo desde `@/lib/feeding/saved-diets` — la pantalla no reinventa la forma que
devuelve el `GET`.

- [x] **Step 5: Cablear en `FormuladorRacionClient.tsx`** — en la tarjeta del plato (el bloque `Tu mezcla
  para:` de la 994, después de `ListaIngredientes` de la 1040), sin tocar el `grid lg:grid-cols-2` de la 811:

```tsx
const puedeGuardar = canPerformAction(role, "production:write");
const [dialogo, setDialogo] = useState(false);
const [nombreMezcla, setNombreMezcla] = useState("");
const [guardando, setGuardando] = useState(false);
const [aviso, setAviso] = useState<{ texto: string; malo: boolean } | null>(null);
const [listaKey, setListaKey] = useState(0);          // fuerza la recarga de la lista tras guardar
const descuento = useDescontaraDesde(form.especie);   // GET una vez, para poder nombrar el día ANTES del clic

async function confirmarGuardado() {
  if (!consulta) return;
  setGuardando(true);
  try {
    const res = await apiFetch("/api/formulador/dietas", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nombre: nombreMezcla.trim(), consulta, lote: form.lote, animales: form.animales }),
    });
    const cuerpo = await res.json().catch(() => null);
    if (!res.ok) throw new Error(cuerpo?.error ?? `No se pudo guardar (HTTP ${res.status}).`);
    setDialogo(false);
    setAviso({ texto: `Guardada. Descuenta desde ${cuerpo.descontaraDesde}.`, malo: false });
    setListaKey((k) => k + 1);
    router.refresh();
  } catch (e) {
    setAviso({ texto: e instanceof Error ? e.message : "No se pudo guardar.", malo: true });
  } finally {
    setGuardando(false);
  }
}
```

El botón vive dentro del `if (puedeGuardar)` y abre `setDialogo(true)`; `<DietasGuardadas key={listaKey} …/>`
debajo del plato. `useDescontaraDesde` es un `useEffect` + `apiFetch` de 12 líneas en el mismo archivo, no un
hook nuevo en `src/lib`: solo lo consume esta pantalla.

- [x] **Step 6: Verde**, tsc ×2, eslint de los tres archivos de pantalla y del test, commit
  `git commit -m "feat(dietas): la calculadora de la app guarda y activa la mezcla elegida"`

**Diferencias registradas al ejecutar Task 8**

1. **`useDescontaraDesde` y `diaLegible` viven en `DietasGuardadas.tsx`, no en `FormuladorRacionClient.tsx`.** El
   plan pedía el hook en el cliente para que la confirmación nombrara el día; ponerlo ahí duplicaba el formateo,
   porque la lista también pinta ese día. Un solo dueño del `YYYY-MM-DD` → «5 de feb»: la lista exporta
   `diaLegible`, el hook lee la misma ruta y el cliente solo lo llama.
2. **El anclaje al mediodía no es decorado.** `new Date("2027-01-05")` se interpreta en UTC y Colombia es UTC−5,
   así que la ventana habría prometido el día anterior al que el catch-up descuenta. Se parsea
   `${fecha}T12:00:00` (el arreglo que ya usan `KpiWidgetCard.tsx:550` y `finanzas/personal/page.tsx:800`) y un
   sello que sí trae hora (`activatedAt`) se deja tal cual: ese ya viene con su zona.
3. **`guardando` ya existía en el cliente** (línea 217, registrar un saco en inventario): el nombre del boceto
   choca y no compila. El estado nuevo es `guardandoDieta`.
4. **`cargando` se deriva, no se escribe en el efecto.** La lista se recoloca tras activar, y llamar a `setEstado`
   en el cuerpo del efecto cae en `react-hooks/set-state-in-effect` (error en este repo). Comparar la tanda leída
   contra la pedida da el mismo indicador sin escribir estado de forma sincrónica.
5. **La fila puede no traer costo.** El `GET` retira `costoAnimalDia` para quien no lee finanzas —la clave
   desaparece aunque el tipo la declare obligatoria—; el boceto pintaba `moneda(d.costoAnimalDia)` y con
   `undefined` sale `$0`, un precio falso. Ahora dice «sin costo a la vista».
6. **La unidad sale de la especie de cada fila.** «g/ave/día» sobre una mezcla de conejos es un dato falso, y la
   lista puede traer varias especies porque el filtro `etapa` es opcional. Se usa `SPECIES_LABELS[…].singular`
   después de `isFeedingSpecies`.
7. **El botón se apaga sin número de animales.** `form.animales` llega `null` cuando la etapa se escribió a mano y
   la ruta responde «`animales` debe ser un entero mayor que 0»: un mensaje de contrato, no de pantalla. Se corta
   antes del clic y se dice qué falta.
8. **`onActivada` llama `refrescar()` además de `router.refresh()`.** Reactivar desde la lista cambia el programa
   de la etapa; si el plato en pantalla no se vuelve a pedir, la pantalla seguiría mostrando la mezcla vieja como
   si fuera la que se está dando.
9. **Un pin del plan estaba verde antes de que existiera la función.** `expect(cliente).toContain('canPerformAction(role,
   "production:write")')` ya lo cumplía la línea 177 dentro de `puedeRegistrar`, así que no probaba nada. Se apretó
   a `const puedeGuardar = …` y `{puedeGuardar && (}`, que sí son rojos sin el cambio.
10. **El campo usa `Input` de `@/components/ui`**, no un `<input>` con `stone-300` como el boceto: la identidad de
    este repo es de tokens (`--iw-semantic-*`) y `Input` ya trae etiqueta, ayuda, `aria-invalid` y anillo de foco.
    Enter confirma, para no obligar a devolver la mano al ratón.

---

### Task 9: Calculadora pública — «Guardar mi mezcla» y traer el borrador a la app

**Files:**
- Create: `src/app/recursos/herramientas/calculadora-de-raciones/GuardarBorrador.tsx`
- Modify: `src/app/recursos/herramientas/calculadora-de-raciones/RacionCalculator.tsx` (montar el botón junto a
  `PanelResultado`, líneas 579-597), `src/app/(app)/formulador/page.tsx` (recibir `?borrador=`),
  `src/app/(app)/formulador/_components/FormuladorRacionClient.tsx` (leer el token), `src/proxy.ts` (llevar
  `next` con el borrador al login)
- Test: `tests/lo-que-tengo-ui.test.ts` + un caso en `tests/public-racion-borrador.test.ts`

**Interfaces:**
- Consumes: `POST /api/public/racion/guardar` (T7), `GET /api/public/racion/guardar/[token]` (T7), `consulta`
  ya memoizada en `RacionCalculator.tsx:163-167`.
- Produce: `<GuardarBorrador consulta={string | null} />` y el banner de importación en `/formulador`.

- [x] **Step 1: Pins**

```ts
const guardar = leer("src/app/recursos/herramientas/calculadora-de-raciones/GuardarBorrador.tsx");
const cliente = leer("src/app/(app)/formulador/_components/FormuladorRacionClient.tsx");
const proxy = leer("src/proxy.ts");
expect(guardar).toContain("Guardar mi mezcla");
expect(guardar).toContain("90 días");
expect(guardar).not.toContain("Guardar y activar");            // pública: no hay programa que activar
expect(cliente).toContain("borrador");
expect(cliente).toContain("trajo la mezcla");
expect(proxy).toMatch(/next=.*formulador/);                     // el enlace sobrevive al login
```

- [x] **Step 2: Rojo.**

- [x] **Step 3: `GuardarBorrador.tsx`** — el token se muestra **una sola vez** (el servidor nunca lo repite), en
  un `readonly` seleccionable con botón de copiar y el texto de caducidad:

```tsx
"use client";
export function GuardarBorrador({ consulta }: { consulta: string | null }) {
  const [enlace, setEnlace] = useState<string | null>(null);
  const [nota, setNota] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  async function guardar() {
    if (!consulta) return;
    setGuardando(true);
    try {
      const res = await fetch("/api/public/racion/guardar", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ consulta, nombre: null }),
      });
      const j = await res.json().catch(() => null);
      if (!res.ok) throw new Error(j?.error ?? `No se pudo guardar (HTTP ${res.status}).`);
      setEnlace(`${window.location.origin}${j.enlace}`);
    } catch (e) {
      setNota(e instanceof Error ? e.message : "No se pudo guardar.");
    } finally {
      setGuardando(false);
    }
  }

  if (enlace === null) {
    return (
      <div className="mt-3">
        <Button onClick={guardar} disabled={!consulta || guardando}>{guardando ? "Guardando…" : "Guardar mi mezcla"}</Button>
        <p className="mt-1 text-xs">El enlace dura 90 días y muestra esta mezcla sin cuenta. Guárdalo: aparece una sola vez.</p>
        {nota ? <p className="mt-1 text-xs text-red-700">{nota}</p> : null}
      </div>
    );
  }
  return (
    <div className="mt-3">
      <label className="text-xs">Tu enlace (ya no se vuelve a mostrar)</label>
      <input readOnly value={enlace} onFocus={(e) => e.currentTarget.select()} className="mt-1 w-full rounded-lg border px-2 py-1 text-xs" />
    </div>
  );
}
```

Se monta debajo de `<PanelResultado …/>` (`RacionCalculator.tsx:579-597`) con `consulta={consulta}`.

- [x] **Step 4: Importar en `/formulador`** — en `FormuladorRacionClient.tsx`, sobre el `searchParams` que ya
  usa la pantalla:

```tsx
const tokenBorrador = searchParams.get("borrador");
const [avisoBorrador, setAvisoBorrador] = useState<string | null>(null);

useEffect(() => {
  if (!tokenBorrador) return;
  let vivo = true;
  fetch(`/api/public/racion/guardar/${encodeURIComponent(tokenBorrador)}`)
    .then(async (r) => (r.ok ? r.json() : Promise.reject(new Error("no_enlace"))))
    .then((b) => {
      if (!vivo) return;
      lanzarCon(new URLSearchParams(b.consulta));      // rellena el formulario con la cadena guardada
      setAvisoBorrador("Trajimos la mezcla que calculaste sin cuenta. Está recalculada con tus fichas y tus precios.");
    })
    .catch(() => vivo && setAvisoBorrador("Ese enlace ya no está disponible; puedes calcular la mezcla de nuevo."));
  return () => { vivo = false; };
}, [tokenBorrador]);
```

**No se autoguarda.** El borrador entra al formulario y el motor lo recalcula contra la bodega de la finca;
guardar sigue siendo un clic del productor con el diálogo de §7 delante. Y si el borrador trae precios que la
finca no tiene, lo que manda es el saco (`diet-calculator.ts:509`), no el precio del visitante — eso es lo que
dice el banner.

- [x] **Step 5: El `next` en `src/proxy.ts`**, igual que `/escanear` (`proxy.ts:120-122`), para que crear
  cuenta desde el enlace no caiga en `/inicio`:

```ts
// `/formulador?borrador=…` necesita llegar al login con el destino: `/login` solo respeta `?next=`
// (`src/app/login/page.tsx:145-149`) y lo sanea a mismo origen.
if (pathname === "/formulador" && searchParams.has("borrador")) {
  const next = `/${pathname}?${searchParams.toString()}`;
  return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(next)}`, req.url));
}
```

Colocarlo junto al bloque de `/escanear`, **después** de la comprobación de sesión, y verificar con
`sed -n '110,135p' src/proxy.ts` que la variable del query string se llama `searchParams` en ese ámbito; si el
archivo ya tiene un helper para armar `next`, usarlo en vez de reescribir el `URL`.

- [x] **Step 6: Prueba del enlace roto** — en `tests/public-racion-borrador.test.ts`, un `it` que pide un token
  de 32 chars válido pero inexistente y exige 404 (el caso que el banner de la pantalla tiene que cubrir).

- [x] **Step 7: Verde**, tsc ×2, eslint, commit
  `git commit -m "feat(dietas): la mezcla pública se enlaza y llega rellena a la app"`

**Diferencias registradas al ejecutar Task 9**

1. **Step 5 no era en `src/proxy.ts`.** `/formulador` no está en `APP_ROUTE_PREFIXES`
   (`src/lib/app-routes.ts:6-25`), así que `isProtectedRoute` responde falso y el proxy deja la ruta pasar sin
   mirar la cookie: el bloque pedido habría sido código muerto. El portero real es
   `src/app/(app)/formulador/page.tsx`, que hacía `if (!user) redirect("/login")` y ahí moría el token. Se
   cambió la página (firma `searchParams: Promise<{ borrador?: string }>`, convención de
   `/configuracion/maestro-alimentos`) y el pin apunta a ese archivo, no al proxy.
2. **`lanzarCon(new URLSearchParams(b.consulta))` no compila.** La firma local es
   `lanzarCon(changes: Partial<Formulario>)`. El camino real es el que ya usa la pantalla al arrancar:
   `desdeUrl(new URLSearchParams(b.consulta))` → `setForm(nuevo)` → `lanzar(aQuery(nuevo, verOpciones))`, que
   además limpia `?borrador=` de la URL de paso.
3. **El efecto no puede depender solo de `[tokenBorrador]`.** Adentro usa `lanzar` (identidad nueva en cada
   consulta) y `verOpciones`; los deps quedaron `[tokenBorrador, lanzar, verOpciones]` y se agregó
   `borradorTraido = useRef(false)` como candado: sin él, cada re-identidad de `lanzar` releía el enlace antes
   de que la navegación quitara el parámetro.
4. **`fetch` → `apiFetch`.** Toda la pantalla habla con la API por `apiFetch` (cabeceras de sesión y granja);
   dejar un `fetch` suelto sería un segundo camino de autenticación en el mismo archivo.
5. **`avisoBorrador` es `{ texto, malo }`, no `string`.** Con una sola cadena el banderín pintaría de verde el
   «ese enlace ya no está disponible». Es el mismo tipo que `avisoDieta` de Task 8.
6. **La copia del enlace absoluto la arma el navegador.** El servidor devuelve `enlace` relativo
   (`/formulador?borrador=<token>`) porque no conoce el origen con el que el visitante entró; el componente
  lo prefixa con `window.location.origin`. No se pinta `expiraEn`: la promesa útil es «90 días», y una fecha de
   vencimiento invitaría a esperar al día 91.
7. **`GuardarBorrador` no importa `@/components/ui`.** Las pantallas públicas (`PanelResultado`,
   `AlimentosModal`) se componen con tokens y clases directas; traer el `Button` de la app metería el sistema
   de la app en el bundle de la landing. Se reusó el idiom canónico del botón primario de la propia pantalla
   (`RacionCalculator.tsx:666`) y `ENFOQUE` de `@/components/racion/Campo`.
8. **Portapapeles con red de seguridad.** `navigator.clipboard` falla sin https o con permiso denegado: el
   botón no finge haber copiado, avisa y deja el campo `readOnly` seleccionable de un toque (`onFocus` →
   `select()`).
9. **El pin del efecto había que anclarlo.** La regex del plan (`useEffect\(\(\) => \{[\s\S]*?\}, \[tokenBorrador…`)
   empezaba en el *primer* `useEffect` del archivo, así que asertaba sobre un trozo que no era el efecto. Se
   ancló a la guarda: `useEffect\(\(\) => \{\s*if \(!tokenBorrador…`.
10. **Step 6, matiz de la prueba.** El caso que ya existía usaba `"noexiste"` (8 chars), que se cae en el
    filtro de formato antes de tocar la tabla. El nuevo pide un token de 32 chars bien formado e inexistente —
    la vía que sí consulta `token_hash` — y exige el mismo cuerpo, que es lo que impide enumerar enlaces.
11. **`crypto` en la prueba.** El global de Node 22 es WebCrypto y no tiene `randomBytes`; `ration-drafts.ts:16`
    importa `node:crypto` explícito y la prueba ahora también.

---

### Task 10: Trazabilidad en Inventarios y cierre de documentación

**Files:**
- Modify: `src/app/(app)/inventarios/alimentacion/_components/ApplyFeedingProgram.tsx:8-41`
- Modify: `docs/plan-dietas-guardadas.md` (§11 con lo realmente decidido), `docs/plan-calculadora-lo-que-tengo.md`
  (§9.1), `docs/deployment.md`
- Test: pins en `tests/lo-que-tengo-ui.test.ts`

- [x] **Step 1: Pins** — la nota nombra la mezcla de origen y «Deshacer» declara lo que puede hacer:

```ts
const apply = leer("src/app/(app)/inventarios/alimentacion/_components/ApplyFeedingProgram.tsx");
expect(apply).toContain("viene de la mezcla");
expect(apply).toContain("Deshacer");
expect(apply).toContain("no borra los consumos ya registrados");   // no promete borrar el pasado
```

- [x] **Step 2: Rojo.**

- [x] **Step 3: Implementar** — leer `GET /api/formulador/dietas` (sin filtro: ya trae la activa) y mostrar
  `viene de la mezcla «{nombre}» · rev {revision}` junto al programa servido. «Deshacer» reactiva la
  `reemplazada` de mayor `revision` de esa etapa vía `POST .../[id]/activar`; si no hay anterior, el botón se
  vuelve un enlace a la pantalla de programas para escribir a mano. Nunca promete borrar consumos materializados.

- [x] **Step 4: Verde** (focal: `tests/dietas-guardadas-api.test.ts`,
  `tests/public-racion-borrador.test.ts`, `tests/lo-que-tengo-ui.test.ts`, `tests/formulador-dieta.test.ts`),
  tsc ×2, eslint.

- [x] **Step 5: Documentar con la verdad de la corrida** — en `docs/deployment.md`, el registro de este
  incremento: qué quedó implementado, qué parcial, qué diferido (las cuatro cosas de §10 de la spec), y las
  salidas reales de los comandos de verificación de este plan (tests focal, tsc, eslint), no las pretendidas.
  En `docs/plan-calculadora-lo-que-tengo.md` §9.1, cerrar el hueco con la ruta que lo cubre.

- [x] **Step 6: Commit**

```bash
git add "src/app/(app)/inventarios/alimentacion/_components/ApplyFeedingProgram.tsx" \
        docs/plan-dietas-guardadas.md docs/plan-calculadora-lo-que-tengo.md docs/deployment.md \
        tests/lo-que-tengo-ui.test.ts
git commit -m "feat(dietas): el inventario dice de qué mezcla viene el programa servido"
```

**Diferencias registradas al ejecutar Task 10**

1. **El pin del estado vacío había que re-escribirlo.** El plan pedía `expect(apply).toMatch(/activa\s*&&/)`,
   que nunca casa: en la pantalla la condición se lee `dietas !== null && activas.length === 0`. El pin quedó
   sobre esa forma, y el del botón sobre `/estado === "activa"/`, que sí existe. Un pin inventado sobre sintaxis
   supuesta es roja por la razón equivocada y no enseña nada.
2. **`etapaLegible` no estaba en el plan.** `stageKey` es `gallina_postura`: en pantalla la etapa se dice con su
   etiqueta maestra (`NUTRITION_STAGES`), y si la lista no la conoce se muestra la llave antes que inventarse un
   nombre. Se importó `@/lib/configuration/nutrition-master`, no una copia local de las etiquetas.
3. **La recarga de la lista es un contador (`recarga`), no dependencias de `message`/`working`.** Atar el efecto
   a `message` relucía la lista en cada tecleo del flujo; el contador sube solo después de aplicar y de deshacer,
   que es cuando el origen cambió de verdad.
4. **No se reutilizó `diaLegible` de `DietasGuardadas`.** Importar desde `_components` del formulador al de
   inventarios acopla dos pantallas por una utilidad de tres líneas; la nota del inventario no muestra fechas,
   así que el import simplemente no hace falta.
5. **§10 de la spec tiene cinco puntos diferidos, no cuatro** como decía este paso. La bitácora los lista los
   cinco; el desajuste es del plan, no de la spec.
6. **El `git add` del Step 6 no incluía este archivo de ejecución.** Se añade junto con el commit, como en los
   nueve tasks anteriores, para que los ticks y las diferencias no queden colgando en el árbol.
7. **La falla roja que quedó en la corrida focal es ajena y se reportó sin tocarla** (materia seca
   `0.9698125262326247` contra `> 0.98`, `tests/formulador-dieta.test.ts:107`), causada por las migraciones
   `maestro_*` que otra sesión aplicó a `el_gallinero_test` y que no están en git. Aflojar la aserción habría
   sido esconder un dato bajo un test.
8. **No hay BD de desarrollo: `127.0.0.1:5432` es el contenedor de producción.** El plan asumía dos servidores
   (`el_gallinero` local y `sostenibilidad_db/el_gallinero` remoto); `docker port sostenibilidad_db` muestra
   `5432/tcp -> 127.0.0.1:5432` y ambos caminos devuelven el mismo `current_database` con las mismas 95 tablas
   del esquema público, así que `DATABASE_URL` del `.env.local` **apunta a producción**. Consecuencia operativa:
   la 0083 no se puede aplicar «primero en local» y 0083 entra solo con el despliegue, con su `pg_dump` previo.
   Se corrigió el párrafo de esquema en `docs/deployment.md` al advertirlo.

---

## Cierre de rama (obligatorio, no negociable)

1. `npx vitest run` **completa** sobre el resultado (primera de las dos corridas permitidas por el modo
   liviano) y `npx tsc --noEmit -p tsconfig.json && npx tsc --noEmit -p tsconfig.cli.json`.
2. Revisión final de rama con el agente más capaz disponible: `git diff` contra la spec, sección por sección;
   los hallazgos Critical/Important generan **una sola ola** de fixes.
3. Verificar que 0083 corre limpia sobre una copia de la BD de producción (`pg_dump` previo obligatorio) antes
   de autorizar el despliegue. El despliegue no está en este plan.
4. Minors diferidos: anotarlos en §11 de la spec, no dejarlos solo en el reporte del task.

---

## Respuesta al cierre de rama: la corrida completa encontró dos defectos del incremento

`npx vitest run` completo sobre los diez commits (`VITEST=1`): **24 archivos fallidos | 178 pasados | 4
omitidos**, **53 casos fallidos | 1 731 pasados**, 1 552 s. El desglose separa lo que es de este plan de lo que no,
porque de los 53 solo cuatro troncos son míos:

| Tronco | Casos | Veredicto |
|---|---|---|
| `permission denied for table feed_diet_items` desde `prepare_farm_lifecycle_purge`, vía `purgeTestFarm` (`tests/helpers.ts:32`) | 15 en 13 archivos | **Defecto de este incremento.** 0083 creó tablas con `farm_id` sin el vestido de `drizzle/0036_farm_lifecycle.sql:163-183`: el purgador (`gallinero_farm_purger`, no superusuario) no tenía grant ni policy. |
| `feed_diets` / `feed_diet_items` con `relrowsecurity = f` | latente, 0 casos rojos | **Defecto de seguridad del mismo origen.** `feed_inventory` y `feed_programs` son `t|t`; dejar las mezclas sin policy dejaba la aislación en la memoria de quien escribe el SELECT. No lo vio ninguna suite focal porque `admin` es superusuario con `BYPASSRLS`. |
| `/api/public/racion/guardar` escribiendo el borrador por `@/db` | roto solo en producción | **Defecto de este incremento.** El pool de negocio exige `runWithFarmContext` y el camino público no lo tiene: el enlace anónimo habría caído con 500 apenas se desplegara. Nadie lo vio porque las pruebas tocan `publicRationDrafts` como `admin`. |
| `tests/program-apply.test.ts > reemplaza por completo` | 1 | **Defecto propio, latente.** `filasDeEtapa()` ordenaba por `feedId`, que lo genera Postgres con `gen_random_uuid()`: la aserción `[40, 60]` era un lanzamiento de moneda. Se ordena por gramos. |
| `db-bootstrap` / `db-migrations-runner` (91 contra 89) | 2 | Ajenos: `drizzle/0083_maestro_completo_llenado.sql` y `0084_maestro_escala_acceso.sql` están en disco y fuera de git, y `getOrderedMigrationScripts` los descubre. Verificado por script: `ORDERED_MIGRATION_SCRIPTS` (90) es exactamente el inventario rastreado (89) más `0085`. |
| Bandas de datos del maestro (`concentrado-por-etapa`, `reference-catalog-dumps`, `prensa-novedades`, `diet-calculator`, `formulador-dieta`) | ~20 | Ajenas: son los conteos que mueve la curación de la otra sesión sobre `el_gallinero_test`. |
| `superadmin-tenants` 500 y `diet-options` timeouts | 10 | Ambiental el primero (`cause: timeout exceeded when trying to connect`, carga 8.9 por la suite ajena; re corrido solo: 3/3). El segundo es lentitud real: verificado 7/7 pasando con `--testTimeout=180000`, casos de 86 a 111 s contra el techo de 30 s de `vitest.config.ts:26`. |

**El arreglo es `drizzle/0085_dietas_rls_y_purgador.sql`**, registrado en `src/db/migrate-prod.ts` como
`FEED_DIETS_RLS_PURGER_MIGRATION_FILE`: RLS habilitado y FORZADO en las dos tablas, `tenant_isolation_policy` con
la forma viva de hoy (sin el `COALESCE` a la granja semilla que usó 0013), `lifecycle_purger_scope` y los grants
`SELECT, UPDATE, DELETE` al purgador, el trigger `farm_lifecycle_write_guard` en ambas, `REVOKE ALL` del rol tenant
y `GRANT` al de control sobre `public_ration_drafts`, y un `do $$ … $$` final que aborta el despliegue si alguna de
las ocho condiciones no quedó puesta. `src/lib/feeding/ration-drafts.ts` pasa de `db` a `controlDb`, que es lo que
ya hacen el maestro y las suscripciones.

**Evidencia de la corrección.**
- Prueba negativa para que el verde valga: `begin; revoke all on public.feed_diet_items from
  gallinero_farm_purger; set local role gallinero_farm_purger; select count(*) from public.feed_diet_items;
  rollback;` → `ERROR: permission denied for table feed_diet_items`, y tras el rollback
  `has_table_privilege(…) = true`. La sonda del nuevo describe fallaría exactamente como falló la corrida completa.
- Focal tras el fix: `dietas-guardadas-migracion` (10, cuatro nuevos de 0085) + `public-racion-borrador` (9) +
  `reference-catalog-privileges` (6) = **25/25** en 82 s. `program-apply` (7) + `superadmin-tenants` (3) = **10/10**.
  El REVOKE del rol tenant es lo que devolvió verde la invariante de las tablas globales.
- Tipos y linter sobre el árbol congelado: `npx tsc --noEmit -p tsconfig.json` y `-p tsconfig.cli.json`, **exit 0**
  los dos; `npx eslint` sobre los cuatro archivos tocados, **exit 0**.
- Copia de producción (el punto 3 del cierre): el dump `backups/db/pre-0083_dietas_guardadas-2027-01-01.dump`
  (3,4 MB, 01:17) restaurado en `el_gallinero_copia0085` dentro del contenedor, `RESTORE=0`.
  `DATABASE_URL=…/el_gallinero_copia0085 npx tsx src/db/migrate-prod.ts` → **exit 0**, `Aplicadas: 3, Omitidas: 89`
  (`0083_dietas_guardadas`, `0084_maestro_escala_acceso` del otro trabajo, `0085_dietas_rls_y_purgador`). Segunda
  corrida: `Aplicadas: 0, Omitidas: 92`. En la copia: `feed_diets` y `feed_diet_items` `rls=true/forzado=true`,
  `public_ration_drafts` `false/false`, 3 tablas y 13 restricciones. La copia se borró y `el_gallinero` sigue con
  **0 tablas nuevas**.
- **No se volvió a correr la suite completa**: es la segunda de las dos permitidas y se guarda para el resultado
  ya commiteado, antes del push.

