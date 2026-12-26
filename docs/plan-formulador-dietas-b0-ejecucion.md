# B0 — Maestro de alimentos centralizado en la base de datos: plan de ejecución

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for
> tracking.

**Goal:** que el maestro de alimentos se cure de punta a punta desde una pantalla sobre la base de datos —
alta, edición por celda con historial, baja lógica— sin abrir un archivo de git y con aviso a las granjas
cuyos números derivados cambian.

**Architecture:** una migración (`0061`) añade ciclo de vida, tabla de historia por celda y tabla de avisos;
las rutas `src/app/api/superadmin/maestro-alimentos` escriben sobre el pool de control detrás de
`canManagePlatformTenants`; la pantalla es espejo de `configuracion/conceptos-maestros`; la propagación a
`feed_inventory` corre **fuera** de la transacción del maestro, granja por granja dentro de
`runWithFarmContext`, y solo toca una celda si sigue declarada derivada y coincide con el valor anterior.

**Tech Stack:** Next.js 16.4.6 App Router (route handlers envueltos en `withApiHandler`), Drizzle +
PostgreSQL con dos pools (`controlDb` / `db`), RLS por `app.current_farm_id`, Vitest sin jsdom.

**Spec:** `docs/plan-formulador-dietas-b0-maestro-bd.md` (commit `2a0bceb`). Este plan argumenta desde ese
spec; las tres desviaciones respecto a su texto están fijadas en «Correcciones al spec» abajo y cada una
lleva su porqué medido.

## Correcciones al spec (obligatorias, medidas en `gallinero_ci` el 2026-12-26)

| # | El spec decía | La realidad medida | Qué hace este plan |
|---|---|---|---|
| C-1 | §5.1: «leer con el pool de control qué granjas tienen bodegas ligadas» (`SELECT DISTINCT farm_id FROM feed_inventory …`) | `information_schema.role_table_grants` no tiene **ninguna** fila para `gallinero_control_role` sobre `feed_inventory`. La consulta es `permission denied` en producción y pasa verde en tests porque ahí las migraciones y `controlDb` corren como el dueño de la BD (0058 ya advierte esto). | Descubrir granjas con `SELECT id FROM farms` en `controlDb` (control **sí** tiene SELECT sobre `farms` con la política `runtime_control_access USING (true)`; 49 filas medidas) y hacer el trabajo por celda dentro de `runWithFarmContext(farmId, () => db.transaction(...))`. El costo es visitar 49 granjas por edición en vez de solo las ligadas; la alternativa era conceder lectura de plataforma sobre todo el inventario de todas las granjas, que es un peor intercambio. |
| C-2 | §4: rutas con `withApiHandler` y guard | `src/lib/api-rbac.ts` es cerrado por omisión: `hasApiPermission(role, null) → false` (líneas 300-308) y `src/lib/api-handler.ts:193/215` responde 403 antes de entrar al handler. Una ruta `/api/superadmin/**` no registrada queda inaccesible incluso para `admin`. | Registrar el prefijo en las dos ramas de `getApiPermission` (lectura ~línea 96 y escritura ~línea 202), igual que `startsWithPath(pathname, "/api/superadmin/conceptos-maestros") → "settings:manage"`. Sin ese registro la tarea de ruta no es verificable. |
| C-3 | §3: dos tablas nuevas, sin más | `tests/reference-catalog-privileges.test.ts:113-128` inventaría **toda** tabla global sin `farm_id` que el rol de granja pueda escribir y afirma `toEqual([{ relname: "farms", relrowsecurity: true }])`. | `feed_master_edits` no lleva `farm_id` y **no** recibe ningún grant hacia `gallinero_tenant_role` (el historial es interno de plataforma). `feed_master_notices` sí lleva `farm_id`, queda fuera de esa inventaría y recibe `SELECT, UPDATE` al rol de granja para el acuse. |

## Global Constraints
- **Decimales con punto.** El guard del maestro valida con `parseOptionalPercent` /
  `parseOptionalNutrientDecimal` — la misma puerta de la ruta de bodega — que acepta punto y rechaza la
  coma con 400 que nombra el campo (ruling D-1, 2026-12-26). Todos los literales de prueba de este plan usan
  punto. No se ensancha la gramática de `ration.ts` para aceptar coma: ahí ampliaría la sintaxis de los
  cálculos de ración que otras pruebas fijan, y la vía real de entrada (`<input type="number">`) ya normaliza.


- **Marco:** Next.js 16.4.6. `AGENTS.md` advierte que no es la versión entrenada; antes de tocar una API de
  framework, leer `node_modules/next/dist/docs/`. Los handlers dinámicos reciben
  `{ params }: { params: Promise<{ ig: string }> }` y hay que hacer `await params` (patrón verificado en
  `src/app/api/asistente/conversaciones/[id]/route.ts:9-13`).
- **Nunca se stagean** `AGENTS.md`, `next-env.d.ts` ni `next.config.ts`: `next dev` los ensucia solo.
  `git add` lista archivo por archivo, jamás `git add -A`. Las rutas con corchetes del App Router
  (`…/[ig]/route.ts`, `src/app/(app)/…`) se entrecomillan siempre: sin comillas el shell toma `[ig]` como
  clase de caracteres, no coincide con ningún archivo y `git add` falla (o, peor, añade otra cosa).
- **BD de pruebas:** `DATABASE_URL=postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci`
  con `DEMO_ADMIN_PASSWORD=ci_local_test_only_12345`. `vitest.config.ts` lanza si la BD es `el_gallinero`;
  ningún comando de este plan apunta a producción.
- **Correr tests:** `npx vitest run <archivos> --pool=forks --maxWorkers=3 --reporter=dot`. La config ya fija
  `fileParallelism: false` y `sequence.concurrent: false`. Verificar el flag `--reporter` soportado por la
  versión instalada antes de una corrida larga (lección del modo liviano).
- **Máximo dos corridas de suite completa** en toda la ejecución: una antes del último commit y otra sobre el
  resultado final. Durante la iteración, solo tests focales.
- **Cada commit** deja `npx tsc --noEmit` y `npx eslint <archivos tocados>` en salida 0.
- **Contador de prensa:** `src/lib/prensa.ts:185` fija `{ valor: "174", etiqueta: "archivos de prueba
  automatizada" }` y `tests/prensa-novedades.test.ts:154` lo contrasta contra `ls tests/*.test.ts`. Cada
  archivo de prueba nuevo sube el número **en el mismo commit** que lo crea. Medido hoy: 174.
- **Navegación:** una carpeta nueva bajo `src/app/(app)` sin entrada en `searchEntries` rompe
  `tests/navigation-coverage.test.ts` (mensaje literal `Páginas sin entrada de navegación ni redirect: …`).
  Registrar en `src/lib/navigation.ts` (item de grupo ~línea 179 y `ITEM_KEYWORDS[href]` ~línea 242).
- **Migraciones:** un archivo nuevo `drizzle/NNNN_*.sql` exige constante nombrada + entrada en
  `ORDERED_MIGRATION_SCRIPTS` (`src/db/migrate-prod.ts:55/57-129`), o `tests/db-bootstrap.test.ts:27`
  (`expect(scripts).toEqual([...ORDERED_MIGRATION_SCRIPTS])`) falla. Hay 66 archivos en `drizzle/`, el último
  es `0060`; la siguiente librería es **0061**.
- **Sin jsdom:** las pruebas de interfaz son de contrato de fuente (cadenas literales del `.tsx`), como el
  resto del repo.
- **Idioma y estilo:** copias de interfaz en español, comentarios en español explicando el *porqué*, sin
  emojis. Los vocabularios cerrados se validan en un solo lugar.
- **Procedencia:** prohibido inventar una celda nutricional sin fuente. Ninguna URL de fuente se aproxima ni
  se fabrica (regla A-10 del sub-proyecto A).
- **Lo que no se puede verificar y se declara:** las comprobaciones en navegador quedan bloqueadas mientras el
  arnés e2e del repo esté inoperante (`docs/CI_GITHUB_ACTIONS.md:28`) y no haya credenciales de demo en una BD
  alcanzable. No se fabrican capturas ni se afirma «probado en pantalla».

---

## Estructura de archivos

| Archivo | Responsabilidad | Tarea |
|---|---|---|
| `src/lib/feeding/feed-master-vocab.ts` *(nuevo)* | Dueño de los cuatro vocabularios cerrados del maestro (rol, fracción, estado, ciclo de vida). Ninguna otra casa. | 1 |
| `drizzle/0061_feed_master_lifecycle_and_history.sql` *(nuevo)* | CHECK de `status`, retiro de `formulation_status`, `feed_master_edits`, `feed_master_notices`, políticas y grants. | 2 |
| `src/db/schema.ts` | Tipos Drizzle de las dos tablas nuevas; sin `formulationStatus`. | 2 |
| `src/lib/feeding/feed-master-editable.ts` *(nuevo)* | Whitelist editable, mapeo columna→clave de `field_sources`, validación del envío, regla de decencia, `diffDeCeldas` puro y el guard `{ denied, user }`. Compartida por GET/POST/PATCH y tests. | 3, 4 |
| `src/lib/feeding/standard-feed-catalog.ts` | Exporta `round2` (hoy privado, línea 89) y `valorDelMaestroPara`; `RowRole` pasa a ser alias del vocabulario. | 1, 4, 7 |
| `src/app/api/superadmin/maestro-alimentos/route.ts` *(nuevo)* | `GET` (todas las filas, incluidos `retirada`) y `POST` (alta con `id` asignado por el servidor). | 3 |
| `src/app/api/superadmin/maestro-alimentos/[ig]/route.ts` *(nuevo)* | `PATCH`: diff por columna → historia → UPDATE con candado → propagación. | 4, 7 |
| `src/lib/feeding/feed-master-propagation.ts` *(nuevo)* | Traducción columna-maestro→columna-bodega, doble candado, inserción de avisos por granja. | 7 |
| `src/lib/api-rbac.ts` | Registro del prefijo `/api/superadmin/maestro-alimentos` en las ramas de lectura y escritura (C-2). | 3 |
| `src/app/(app)/configuracion/maestro-alimentos/page.tsx` + `_components/MaestroAlimentosTable.tsx` *(nuevos)* | Pantalla de curación. | 5 |
| `src/lib/navigation.ts` | Item de grupo y `ITEM_KEYWORDS` de la pantalla nueva. | 5 |
| `src/app/api/superadmin/maestro-alimentos/avisos/route.ts` *(nuevo)* | Avisos pendientes de la granja, acuse, y medición de bodegas/granjas para el diálogo de baja. | 8 |
| `src/app/(app)/inicio/page.tsx` | Bloque de aviso con «Entendido» entre las alertas ámbar y el paso 1. | 8 |
| `scripts/load-feed-master-csv.ts` | Aborta si la tabla ya tiene filas (semilla de un solo arranque). | 6 |
| `scripts/apply-feed-master-curation.ts` *(borrado)* | Su función pasa a ser la pantalla. | 6 |

---

## Oleada W1 — datos y escritura, sin pantalla

### Task 1: Módulo neutro de vocabularios

El cargador del CSV es dueño hoy de los vocabularios (`src/lib/feeding/feed-master-csv.ts:33-47`). Desde B0 los
consume también una ruta de plataforma, y una ruta no puede depender del módulo que parsea un archivo
congelado. Se mueven las listas y sus tipos; la maquinaria de parcheo del CSV (`CurationPatchRow`,
`VOCABULARIOS_DE_PATCH`, `assertPatchVocabularios`, `applyCurationPatch`) **se queda** donde está porque la
tarea 6 la borra entera.

**Files:**
- Create: `src/lib/feeding/feed-master-vocab.ts`
- Modify: `src/lib/feeding/feed-master-csv.ts:33-47` (borrar las cuatro declaraciones)
- Modify: `src/lib/feeding/standard-feed-catalog.ts:12` (`RowRole` deja de ser una copia literal)
- Modify (repuntar imports): `src/lib/feeding/feed-catalog-grouping.ts:21`,
  `scripts/load-feed-master-csv.ts:60-68`, `tests/feed-catalog-grouping.test.ts`,
  `tests/feed-composition-provenance.test.ts:20`, `tests/feed-master-csv.test.ts:6-16`
- Test: `tests/feed-master-vocab.test.ts`

**Interfaces:**
- Consumes: nada (movimiento de código existente).
- Produces: `FEED_ROW_ROLE_VALUES`, `FEED_FRACTION_VALUES`, `FEED_STATE_VALUES`, `FEED_STATUS_VALUES` y sus
  tipos `FeedRowRole`, `FeedFraction`, `FeedState`, `FeedStatus`, más `esVocabulario(valores, valor)`.

- [ ] **Step 1: Escribir la prueba que falla**

```ts
// tests/feed-master-vocab.test.ts
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  FEED_FRACTION_VALUES,
  FEED_ROW_ROLE_VALUES,
  FEED_STATE_VALUES,
  FEED_STATUS_VALUES,
  esVocabulario,
} from "@/lib/feeding/feed-master-vocab";

const leer = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), "utf-8");

describe("vocabularios cerrados del maestro de alimentos", () => {
  it("conservan exactamente el contenido que fijó el sub-proyecto A", () => {
    expect(FEED_ROW_ROLE_VALUES).toEqual(["alimento", "condicion", "referencia"]);
    expect(FEED_FRACTION_VALUES).toHaveLength(20);
    expect(FEED_FRACTION_VALUES[0]).toBe("grano");
    expect(FEED_FRACTION_VALUES[19]).toBe("parte aérea");
    expect(FEED_STATE_VALUES).toHaveLength(16);
    expect(FEED_STATE_VALUES[0]).toBe("fresco");
    expect(FEED_STATE_VALUES[15]).toBe("peletizado");
  });

  it("el ciclo de vida tiene dos valores y ningún tercero", () => {
    expect(FEED_STATUS_VALUES).toEqual(["published", "retirada"]);
  });

  it("`esVocabulario` rechaza lo desconocido y el vacío", () => {
    expect(esVocabulario(FEED_ROW_ROLE_VALUES, "alimento")).toBe(true);
    expect(esVocabulario(FEED_ROW_ROLE_VALUES, "alimento ")).toBe(false);
    expect(esVocabulario(FEED_STATE_VALUES, "")).toBe(false);
    expect(esVocabulario(FEED_FRACTION_VALUES, undefined)).toBe(false);
  });

  it("el módulo neutro es la única casa: el cargador del CSV dejó de declarar los vocabularios", () => {
    const cargador = leer("src/lib/feeding/feed-master-csv.ts");
    for (const nombre of ["FEED_ROW_ROLE_VALUES", "FEED_FRACTION_VALUES", "FEED_STATE_VALUES"]) {
      expect(cargador, `${nombre} sigue declarado en el cargador del CSV`).not.toMatch(
        new RegExp(`export const ${nombre}\\s*=`),
      );
    }
  });

  it("`RowRole` del catálogo ya no es una lista duplicada", () => {
    expect(leer("src/lib/feeding/standard-feed-catalog.ts")).not.toMatch(
      /export type RowRole = "alimento"/,
    );
  });
});
```

- [ ] **Step 2: Correr y confirmar el fallo**

Run: `npx vitest run tests/feed-master-vocab.test.ts --pool=forks --reporter=dot`
Expected: FAIL — no puede resolver `@/lib/feeding/feed-master-vocab`.

- [ ] **Step 3: Crear el módulo**

Copiar las listas **literalmente** desde `feed-master-csv.ts:33-47` (mismo orden, mismos valores, mismos
comentarios de justificación) y añadir el ciclo de vida:

```ts
// src/lib/feeding/feed-master-vocab.ts
/**
 * Vocabularios cerrados del maestro de alimentos. Viven aquí, y no dentro del cargador del CSV, porque
 * desde B0 los valida también la ruta de escritura: el instrumento de curación pasó a ser la pantalla y
 * una ruta de plataforma no puede depender de un módulo que lee un archivo congelado.
 */
export const FEED_ROW_ROLE_VALUES = ["alimento", "condicion", "referencia"] as const;
export type FeedRowRole = (typeof FEED_ROW_ROLE_VALUES)[number];

export const FEED_FRACTION_VALUES = [
  "grano", "plántula", "harina", "torta", "salvado", "semilla", "raíz", "tubérculo",
  "rizoma", "cormo", "hoja", "tallo", "larva", "prepupa", "lombriz", "pulpa", "fruto",
  "insecto", "inflorescencia", "parte aérea",
] as const;
export type FeedFraction = (typeof FEED_FRACTION_VALUES)[number];

export const FEED_STATE_VALUES = [
  "fresco", "seco", "molido", "partido", "germinado", "cocido", "crudo", "deshidratado",
  "desgrasado", "integral", "pelado", "tratado", "sin_tratar", "hidropónico", "ensilado", "peletizado",
] as const;
export type FeedState = (typeof FEED_STATE_VALUES)[number];

/**
 * Ciclo de vida de la fila. `retirada` es baja lógica: `feed_inventory.standard_catalog_id` no tiene FK
 * (diferido de A), así que borrar la fila dejaría vínculos colgando sin historia; retirar la deja
 * existiendo y visible en la pantalla de curación. Coincide con el CHECK que fija
 * `drizzle/0061_feed_master_lifecycle_and_history.sql`.
 */
export const FEED_STATUS_VALUES = ["published", "retirada"] as const;
export type FeedStatus = (typeof FEED_STATUS_VALUES)[number];

/** Un valor enviado solo es válido si es uno de la lista, sin espacios ni mayúsculas de cortesía. */
export function esVocabulario<T extends string>(valores: readonly T[], valor: unknown): valor is T {
  return typeof valor === "string" && (valores as readonly string[]).includes(valor);
}
```

- [ ] **Step 4: Mover y repuntar**

En `src/lib/feeding/feed-master-csv.ts`, borrar las seis líneas de definición (33-47) y sustituirlas por:

```ts
import {
  FEED_FRACTION_VALUES,
  FEED_ROW_ROLE_VALUES,
  FEED_STATE_VALUES,
  type FeedFraction,
  type FeedRowRole,
  type FeedState,
} from "@/lib/feeding/feed-master-vocab";
```

Mantener los nombres visibles donde ya se usaban: si el módulo re-exportaba tipos hacia consumidores, borrar
el re-export y repuntar al emisor verdadero (`feed-catalog-grouping.ts:21`,
`scripts/load-feed-master-csv.ts:60-68`, y los tres tests de la lista de Files). En
`src/lib/feeding/standard-feed-catalog.ts:12`, cambiar la unión literal por el alias, conservando el nombre
público para no mover a sus tres consumidores:

```ts
import type { FeedRowRole } from "@/lib/feeding/feed-master-vocab";

export type RowRole = FeedRowRole;
```

- [ ] **Step 5: Correr los tests tocados**

Run: `npx vitest run tests/feed-master-vocab.test.ts tests/feed-catalog-grouping.test.ts tests/feed-master-csv.test.ts tests/feed-composition-provenance.test.ts --pool=forks --maxWorkers=3 --reporter=dot`
Expected: PASS. Si `feed-composition-provenance` falla por el import de `FEED_ROW_ROLE_VALUES` (línea 20),
es que quedó un import antiguo: repuntar, no aflojar la prueba.

- [ ] **Step 6: Subir el contador de prensa**

`src/lib/prensa.ts:185` pasa de `"174"` a `"175"` (un archivo nuevo). Confirmar con
`ls tests/*.test.ts | wc -l`.

- [ ] **Step 7: Verificar y commit**

```bash
npx tsc --noEmit && npx eslint src/lib/feeding/feed-master-vocab.ts src/lib/feeding/feed-master-csv.ts src/lib/feeding/standard-feed-catalog.ts src/lib/feeding/feed-catalog-grouping.ts scripts/load-feed-master-csv.ts tests/feed-master-vocab.test.ts
git add src/lib/feeding/feed-master-vocab.ts src/lib/feeding/feed-master-csv.ts \
  src/lib/feeding/standard-feed-catalog.ts src/lib/feeding/feed-catalog-grouping.ts \
  scripts/load-feed-master-csv.ts tests/feed-master-vocab.test.ts \
  tests/feed-catalog-grouping.test.ts tests/feed-master-csv.test.ts tests/feed-composition-provenance.test.ts \
  src/lib/prensa.ts
git commit -m "refactor(maestro): vocabularios cerrados a un módulo neutro, sin el cargador del CSV"
```

---

### Task 2: Migración 0061 y retiro de `formulation_status`

El spec exige que todo el radio de impacto vaya en **esta** tarea y no repartido en tres: la columna se cae,
el dump se regenera y los cuatro tests de catálogo de referencia se actualizan en el mismo commit. Si el
`ALTER … DROP COLUMN` entra solo, `tests/reference-catalog-dumps.test.ts` revienta contra un `INSERT` del
dump que menciona una columna inexistente.

**Files:**
- Create: `drizzle/0061_feed_master_lifecycle_and_history.sql`
- Modify: `src/db/migrate-prod.ts:55` (constante) y `:57-129` (array)
- Modify: `src/db/schema.ts:2051` (fuera `formulationStatus`) y al final de `feedMasterItems` (:2062) añadir
  las dos tablas
- Modify: `src/lib/feeding/feed-master-repository.ts:81`,
  `src/lib/feeding/standard-feed-catalog.ts:43,322,459`,
  `scripts/load-feed-master-csv.ts:105,242,291,362`, `tests/feed-catalog-grouping.test.ts:44`
- Modify: `db/seed/feed-master-canonical.sql` (regenerado)
- Modify: `tests/reference-catalog-migrations.test.ts`, `tests/reference-catalog-privileges.test.ts`,
  `tests/reference-catalog-dumps.test.ts`

**Interfaces:**
- Consumes: `FEED_STATUS_VALUES` de la tarea 1 (la lista debe concordar con el CHECK).
- Produces: `feedMasterEdits` y `feedMasterNotices` como tablas Drizzle con
  `$inferSelect`; `feed_master_items.status` acotado a dos valores.

- [ ] **Step 1: Escribir la prueba de esquema (falla antes de la migración)**

En `tests/reference-catalog-migrations.test.ts`, añadir dentro del `describe` existente. Las aserciones de
privilegios van aquí y no «probando que se puede escribir», porque bajo el fixture `controlDb` conecta como
el dueño de la BD y los grants ausentes son invisibles (lección consignada en `drizzle/0058:7-11`):

```ts
  it("0061 acota el ciclo de vida, retira formulation_status y deja el historial fuera del alcance de la granja", async () => {
    const columnas = await controlDb.execute(sql.raw(
      `SELECT column_name FROM information_schema.columns WHERE table_name = 'feed_master_items'`,
    ));
    const nombres = (columnas as { rows: Array<{ column_name: string }> }).rows.map((r) => r.column_name);
    expect(nombres).not.toContain("formulation_status");

    const check = await controlDb.execute(sql.raw(
      `SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint
        WHERE conname = 'feed_master_items_status_chk'`,
    ));
    const def = String((check as { rows: Array<{ def: string }> }).rows[0]?.def ?? "");
    // Concordancia entre el CHECK de la BD y la lista de TypeScript: si una se mueve, esto se rompe.
    for (const estado of FEED_STATUS_VALUES) expect(def).toContain(`'${estado}'`);
    expect(def).not.toContain("'borrador'");

    const tablas = await controlDb.execute(sql.raw(
      `SELECT relname, relrowsecurity FROM pg_class
        WHERE relname IN ('feed_master_edits', 'feed_master_notices') ORDER BY relname`,
    ));
    expect((tablas as { rows: Array<{ relname: string }> }).rows.map((r) => r.relname))
      .toEqual(["feed_master_edits", "feed_master_notices"]);

    const privilegios = await controlDb.execute(sql.raw(
      `SELECT c.relname, r.rolname, has_table_privilege(r.rolname, c.oid, 'INSERT') AS i,
              has_table_privilege(r.rolname, c.oid, 'UPDATE') AS u,
              has_table_privilege(r.rolname, c.oid, 'SELECT') AS s
        FROM pg_class c CROSS JOIN pg_roles r
        WHERE c.relname IN ('feed_master_edits', 'feed_master_notices')
          AND r.rolname IN ('gallinero_tenant_role', 'gallinero_control_role')
        ORDER BY c.relname, r.rolname`,
    ));
    expect((privilegios as { rows: unknown[] }).rows).toEqual([
      // El historial es interno de plataforma: la granja no ve ni escribe una sola fila.
      { relname: "feed_master_edits", rolname: "gallinero_control_role", i: true, u: true, s: true },
      { relname: "feed_master_edits", rolname: "gallinero_tenant_role", i: false, u: false, s: false },
      { relname: "feed_master_notices", rolname: "gallinero_control_role", i: true, u: true, s: true },
      // El aviso sí mira a la granja: lee y acusa, nunca crea.
      { relname: "feed_master_notices", rolname: "gallinero_tenant_role", i: false, u: true, s: true },
    ]);
  });

  it("0061 fuerza RLS en los avisos con la segunda política del rol de control", async () => {
    const politicas = await controlDb.execute(sql.raw(
      `SELECT policyname, cmd, roles::text, qual FROM pg_policies
        WHERE tablename = 'feed_master_notices' ORDER BY policyname`,
    ));
    const filas = (politicas as { rows: Array<{ policyname: string; qual: string }> }).rows;
    expect(filas.map((p) => p.policyname)).toEqual(
      ["feed_master_notices_control_scope", "tenant_isolation_policy"],
    );
    expect(filas[0].qual).toBe("true"); // sin esta política, escribir el aviso desde plataforma es 0 filas
    expect(filas[1].qual).toContain("app.current_farm_id");

    const rls = await controlDb.execute(sql.raw(
      `SELECT relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname = 'feed_master_notices'`,
    ));
    expect((rls as { rows: Array<{ relrowsecurity: boolean; relforcerowsecurity: boolean }> }).rows[0])
      .toEqual({ relrowsecurity: true, relforcerowsecurity: true });
  });
```

Añadir al encabezado del archivo `import { FEED_STATUS_VALUES } from "@/lib/feeding/feed-master-vocab";`.

- [ ] **Step 2: Correr y confirmar el fallo**

Run: `npx vitest run tests/reference-catalog-migrations.test.ts --pool=forks --reporter=dot`
Expected: FAIL — `formulation_status` sigue existiendo, no hay CHECK ni tablas nuevas.

- [ ] **Step 3: Escribir la migración**

```sql
-- drizzle/0061_feed_master_lifecycle_and_history.sql
-- B0 (docs/plan-formulador-dietas-b0-maestro-bd.md §3). El maestro se cura en la base de datos, así que
-- necesita ciclo de vida propio, historia por celda y un canal de aviso a las granjas cuyos números
-- derivados cambian. `retirada` es baja lógica: feed_inventory.standard_catalog_id no tiene FK, borrar la
-- fila dejaría vínculos colgando sin historia.
-- `formulation_status` se retira: su información vive hoy en `status` + `row_role` + `field_verdict`, y
-- dejarla abierta sería un segundo vocabulario sin CHECK medido en 126/126 filas como 'published'.
-- Orden de privilegios: GRANT al rol de control antes de cualquier REVOKE al de granja (drizzle/0058:7-11).
-- Las dos tablas nuevas no estaban concedidas a nadie, así que no hay REVOKE que ordenar.

ALTER TABLE "public"."feed_master_items" DROP COLUMN "formulation_status";
--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'feed_master_items_status_chk') THEN
    ALTER TABLE "public"."feed_master_items"
      ADD CONSTRAINT "feed_master_items_status_chk" CHECK ("status" IN ('published', 'retirada'));
  END IF;
END $$;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "public"."feed_master_edits" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "master_id" varchar(20) NOT NULL,
  "column_name" varchar(60) NOT NULL,
  "value_before" text,
  "value_after" text,
  "edited_by" uuid REFERENCES "public"."users"("id") ON DELETE SET NULL,
  "source_cited" text,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "feed_master_edits_master_idx"
  ON "public"."feed_master_edits" ("master_id", "created_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "public"."feed_master_notices" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "farm_id" uuid NOT NULL,
  "master_id" varchar(20) NOT NULL,
  "column_name" varchar(60) NOT NULL,
  "value_before" text,
  "value_after" text,
  "bodegas_afectadas" integer NOT NULL DEFAULT 0,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "ack_at" timestamptz
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "feed_master_notices_farm_idx"
  ON "public"."feed_master_notices" ("farm_id", "ack_at");
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "public"."feed_master_edits" TO "gallinero_control_role";
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "public"."feed_master_notices" TO "gallinero_control_role";
--> statement-breakpoint
GRANT SELECT, UPDATE ON "public"."feed_master_notices" TO "gallinero_tenant_role";
--> statement-breakpoint
ALTER TABLE "public"."feed_master_notices" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "public"."feed_master_notices" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "tenant_isolation_policy" ON "public"."feed_master_notices";
--> statement-breakpoint
CREATE POLICY "tenant_isolation_policy" ON "public"."feed_master_notices"
  FOR ALL TO "gallinero_tenant_role"
  USING (farm_id = COALESCE(NULLIF(current_setting('app.current_farm_id', true), '')::uuid, '00000000-0000-0000-0000-000000000001'::uuid))
  WITH CHECK (farm_id = COALESCE(NULLIF(current_setting('app.current_farm_id', true), '')::uuid, '00000000-0000-0000-0000-000000000001'::uuid));
--> statement-breakpoint
DROP POLICY IF EXISTS "feed_master_notices_control_scope" ON "public"."feed_master_notices";
--> statement-breakpoint
CREATE POLICY "feed_master_notices_control_scope" ON "public"."feed_master_notices"
  FOR ALL TO "gallinero_control_role" USING (true) WITH CHECK (true);
```

Sin FK desde `master_id` hacia `feed_master_items.id`, deliberado y consignado en el spec §3: el historial y
el aviso tienen que sobrevivir a la fila que describen. `edited_by` sí lleva FK a `users(id)` porque
`gallinero_control_role` tiene SELECT sobre `users` y la política `runtime_control_access USING (true)`
(medido en `gallinero_ci`), así que la comprobación de la FK ve la fila del usuario que edita.

- [ ] **Step 4: Registrar la migración**

En `src/db/migrate-prod.ts`, tras la constante de la línea 55:

```ts
export const FEED_MASTER_LIFECYCLE_HISTORY_MIGRATION_FILE =
  "drizzle/0061_feed_master_lifecycle_and_history.sql";
```

y como último elemento de `ORDERED_MIGRATION_SCRIPTS` (antes del `] as const;` de la línea 129), añadir
`FEED_MASTER_LIFECYCLE_HISTORY_MIGRATION_FILE,`.

- [ ] **Step 5: Esquema Drizzle**

Fuera `formulationStatus` de `feedMasterItems` (`src/db/schema.ts:2051`). Después del cierre de la tabla
(:2062):

```ts
// ─── Historia del maestro de alimentos (global, pool de control) ───
// Sin FK hacia feed_master_items a propósito (spec B0 §3): el registro tiene que sobrevivir a la fila que
// describe. Una FK convertiría ese deseo en borrado en cascada o en bloqueo de la baja lógica.
export const feedMasterEdits = pgTable("feed_master_edits", {
  id: uuid("id").defaultRandom().primaryKey(),
  masterId: varchar("master_id", { length: 20 }).notNull(),
  columnName: varchar("column_name", { length: 60 }).notNull(),
  valueBefore: text("value_before"),
  valueAfter: text("value_after"),
  editedBy: uuid("edited_by").references(() => users.id, { onDelete: "set null" }),
  sourceCited: text("source_cited"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [index("feed_master_edits_master_idx").on(table.masterId, table.createdAt)]);

// ─── Avisos de cambio del maestro a la granja (por granja, RLS forzado) ───
export const feedMasterNotices = pgTable("feed_master_notices", {
  id: uuid("id").defaultRandom().primaryKey(),
  farmId: farmIdCol(),
  masterId: varchar("master_id", { length: 20 }).notNull(),
  columnName: varchar("column_name", { length: 60 }).notNull(),
  valueBefore: text("value_before"),
  valueAfter: text("value_after"),
  bodegasAfectadas: integer("bodegas_afectadas").default(0).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  ackAt: timestamp("ack_at", { withTimezone: true }),
}, (table) => [index("feed_master_notices_farm_idx").on(table.farmId, table.ackAt)]);
```

`farmIdCol()` (`src/db/schema.ts:114`) es el idiom del repo para `farm_id` y **no** declara FK, igual que las
otras tables de granja; el purgador de granjas trabaja por valor de `farm_id`.

- [ ] **Step 6: Retirar a los consumidores**

Borrar `formulationStatus` de: `feed-master-repository.ts:81`; `standard-feed-catalog.ts:43` (interfaz
`StandardFeedItem`), `:322` (`RawStandardFeedEntry`-like) y `:459` (proyección);
`scripts/load-feed-master-csv.ts:105` (índice de columnas), `:242` (`index("Estado para formulación")`),
`:291` y `:362` (mapeo e inserción); `tests/feed-catalog-grouping.test.ts:44` (el fixture ya no lo declara).
Comprobar que no queda ni una referencia:

Run: `grep -rn "formulation_status\|formulationStatus" src scripts tests db/seed | grep -v '^docs/'`
Expected: salida vacía.

- [ ] **Step 7: Regenerar el dump desde la BD curada**

M-1 de A no era un defecto del generador sino `gallinero_ci` vacío de los otros tres catálogos, y el
generador aborta si lo están (`scripts/generate-reference-catalog-dumps.ts:13-16`). Se rellena la BD de CI
desde los dumps commiteados y se regenera en el sentido inverso: la BD curada es la fuente.

```bash
export DATABASE_URL="postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci"
npm run db:seed-reference-catalogs
npx tsx scripts/generate-reference-catalog-dumps.ts
psql "$DATABASE_URL" -Atc "select count(*), count(*) filter (where status='published') from feed_master_items"
grep -c "formulation_status" db/seed/feed-master-canonical.sql || echo "0 referencias"
```

Expected: `126|126`, `0 referencias`, y `git diff --stat db/seed/feed-master-canonical.sql` acotado a la
columna retirada (si el diff mueve filas de más, la BD de CI no estaba en el estado curado del repo: parar y
revisar antes de commitear).

- [ ] **Step 8: Actualizar el resto de los tests de referencia**

`tests/reference-catalog-dumps.test.ts`: dentro del round-trip, el dump de `feedMaster` ya se carga pero su
conteo no se afirma. Añadir la aserción que faltaba (es lo que hubiera detectado M-1):

```ts
    expect(counts["feed_master_items"], "el dump del maestro carga las 126 filas curadas").toBe(126);
```

`tests/reference-catalog-privileges.test.ts`: **no** añadir las tablas nuevas a `REFERENCIA_GLOBAL`. Ese
arreglo alimenta un `it.each` que escribe con el rol de granja y espera `permission denied`, y los avisos son
escribibles por diseño (acuse); y el bloque 113-128 seguiría dando exactamente
`[{ relname: "farms", relrowsecurity: true }]` porque `feed_master_edits` no tiene grants de escritura y
`feed_master_notices` tiene `farm_id`. Verificarlo:

Run: `npx vitest run tests/reference-catalog-privileges.test.ts tests/db-bootstrap.test.ts --pool=forks --reporter=dot`
Expected: PASS. Si 113-128 falla, el paso 3 concedió de más: quitar el grant, no aflojar la aserción.

- [ ] **Step 9: Suite de impacto y commit**

Run: `npx vitest run tests/reference-catalog-migrations.test.ts tests/reference-catalog-privileges.test.ts tests/reference-catalog-seed.test.ts tests/reference-catalog-dumps.test.ts tests/db-bootstrap.test.ts tests/feed-catalog-grouping.test.ts tests/feed-master-csv.test.ts tests/standard-feed-catalog-validation.test.ts --pool=forks --maxWorkers=3 --reporter=dot`
Expected: PASS. Los conteos de `reference-catalog-seed` (17/6/12/95 y 46/289/242) no tocan el maestro: si
cambian, se tocó algo que no había que tocar.

```bash
npx tsc --noEmit && npx eslint <archivos tocados>
git add drizzle/0061_feed_master_lifecycle_and_history.sql src/db/migrate-prod.ts src/db/schema.ts \
  src/lib/feeding/feed-master-repository.ts src/lib/feeding/standard-feed-catalog.ts \
  scripts/load-feed-master-csv.ts db/seed/feed-master-canonical.sql \
  tests/reference-catalog-migrations.test.ts tests/reference-catalog-privileges.test.ts \
  tests/reference-catalog-dumps.test.ts tests/feed-catalog-grouping.test.ts
git commit -m "feat(maestro): 0061 ciclo de vida, historia por celda y avisos; fuera formulation_status"
```

---

### Task 3: Ruta de plataforma — `GET` y alta

La pantalla necesita ver las filas `retirada` y el catálogo de granja no las muestra:
`getFeedMasterSnapshot` filtra `WHERE status = 'published'` (`src/lib/feeding/feed-master-repository.ts:122`).
De ahí el `GET` propio de plataforma, que lee la tabla directamente y mapea con
`dbRowToStandardFeedItem` (:106). La validación vive en un módulo y no dentro del handler para que PATCH
(tarea 4) y los tests la compartan sin construir `NextRequest`.

**Files:**
- Create: `src/lib/feeding/feed-master-editable.ts` (whitelist, validación, `guardarMaestro`, diff puro)
- Create: `src/app/api/superadmin/maestro-alimentos/route.ts`
- Modify: `src/lib/api-rbac.ts` (dos ramas, ver C-2)
- Test: `tests/feed-master-write-route.test.ts`

**Interfaces:**
- Consumes: `feedMasterItems`, `feedMasterEdits`, `dbRowToStandardFeedItem`, `invalidateFeedMasterCache`,
  `canManagePlatformTenants`, `withApiHandler`, `safeParseJson`, `ApiHttpError`, `parseOptionalPercent`,
  `parseOptionalNutrientDecimal` (`src/lib/feeding/ration.ts:137,151`), los vocabularios de la tarea 1.
- Produces: `CAMPOS_EDITABLES: readonly string[]`, `CLAVE_DE_FUENTE: Record<string, string>`,
  `CELDA_NUTRICIONAL: readonly string[]`, `validarEnvioMaestro(body, filaActual): { patch, errores }`,
  `siguienteIdMaestro(ejecutor?): Promise<string>`, `guardarMaestro(): Promise<GuardMaestro>`. Rutas
  `GET|POST /api/superadmin/maestro-alimentos`.

- [ ] **Step 1: Escribir las pruebas (fallan)**

```ts
// tests/feed-master-write-route.test.ts
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { controlDb } from "@/db/control";
import { runPendingMigrations } from "@/db/migrate-prod";
import { pool } from "@/db";
import { invalidateFeedMasterCache } from "@/lib/feeding/feed-master-repository";
import { GET as maestroGet, POST as maestroPost } from "@/app/api/superadmin/maestro-alimentos/route";

const IG_TEST = "IG-950";
const igNumeros = async () =>
  (await controlDb.execute(sql.raw(
    `SELECT max(substr(id, 4)::int) AS n FROM feed_master_items WHERE id ~ '^IG-[0-9]{3}$'`,
  ))) as unknown as { rows: Array<{ n: number }> };

async function post(body: unknown) {
  const res = await maestroPost(new NextRequest("http://localhost:3000/api/superadmin/maestro-alimentos", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }));
  return { status: res.status, json: await res.json() };
}

beforeAll(async () => {
  await runPendingMigrations(pool);
  await controlDb.execute(sql.raw(`DELETE FROM feed_master_edits WHERE master_id = '${IG_TEST}'`));
  await controlDb.execute(sql.raw(`DELETE FROM feed_master_items WHERE id = '${IG_TEST}'`));
  invalidateFeedMasterCache();
});

afterAll(async () => {
  await controlDb.execute(sql.raw(`DELETE FROM feed_master_edits WHERE master_id = '${IG_TEST}'`));
  await controlDb.execute(sql.raw(`DELETE FROM feed_master_items WHERE id = '${IG_TEST}'`));
  invalidateFeedMasterCache();
});

describe("alta del maestro desde la ruta de plataforma", () => {
  it("el GET devuelve también las filas retiradas, que el catálogo de granja no ve", async () => {
    const res = await maestroGet(new NextRequest("http://localhost:3000/api/superadmin/maestro-alimentos"));
    const { items } = await res.json();
    expect(res.status).toBe(200);
    expect(Array.isArray(items)).toBe(true);
    expect(items.every((i: { status: string }) => ["published", "retirada"].includes(i.status))).toBe(true);
  });

  it("rechaza el `id` enviado por el cliente: la numeración la asigna el servidor", async () => {
    const { status, json } = await post({ id: IG_TEST, name: "Ingrediente de prueba" });
    expect(status).toBe(400);
    expect(json.error).toContain("id");
  });

  it("asigna el siguiente IG-### y nace publicada y como alimento", async () => {
    const antes = (await igNumeros()).rows[0].n;
    const { status, json } = await post({ name: "Ingrediente de prueba", group: "Pruebas" });
    expect(status).toBe(201);
    expect(json.item.id).toBe(`IG-${String(antes + 1).padStart(3, "0")}`);
    expect(json.item.status).toBe("published");
    expect(json.item.rowRole).toBe("alimento");
  });

  it("un vocabulario desconocido es 400 que lista los permitidos", async () => {
    const { status, json } = await post({ name: "Prueba", fraction: "mineral" });
    expect(status).toBe(400);
    expect(json.errores.fraction).toContain("grano");
  });
```

El caso de regla de fuente se escribe en el step 3 del PATCH (necesita la fila ya creada).

- [ ] **Step 2: Correr y confirmar el fallo**

Run: `npx vitest run tests/feed-master-write-route.test.ts --pool=forks --reporter=dot`
Expected: FAIL — no existe el módulo de la ruta.

- [ ] **Step 3: Módulo de whitelist y validación**

```ts
// src/lib/feeding/feed-master-editable.ts
import { sql } from "drizzle-orm";
import { controlDb } from "@/db/control";
import { parseOptionalNutrientDecimal, parseOptionalPercent } from "@/lib/feeding/ration";
import {
  FEED_FRACTION_VALUES, FEED_ROW_ROLE_VALUES, FEED_STATE_VALUES, FEED_STATUS_VALUES, esVocabulario,
} from "@/lib/feeding/feed-master-vocab";
import type { feedMasterItems } from "@/db/schema";

type FilaMaestro = typeof feedMasterItems.$inferSelect;

/** Clave de `field_sources` que documenta cada columna nutricional del maestro. */
export const CELDA_NUTRICIONAL = [
  "dryMatterPct", "crudeProteinDmPct", "energyKcalKgDm", "calciumDmPct", "availablePhosphorusDmPct",
  "totalPhosphorusDmPct", "lysineDigDmPct", "metCysDigDmPct", "fatDmPct", "crudeFiberDmPct",
] as const;

/**
 * Mapeo columna → clave de `field_sources`. Las diez claves son las medidas en las 48 filas del maestro que
 * tienen fuente por campo (`psql`: jsonb_object_keys → crude_protein 48, calcium 47, dry_matter 47, …); hasta
 * ahora eran costumbre del curador, no un contrato, y la regla de fuente las necesita nombrables.
 */
export const CLAVE_DE_FUENTE: Record<(typeof CELDA_NUTRICIONAL)[number], string> = {
  dryMatterPct: "dry_matter",
  crudeProteinDmPct: "crude_protein",
  energyKcalKgDm: "energy",
  calciumDmPct: "calcium",
  availablePhosphorusDmPct: "available_phosphorus",
  totalPhosphorusDmPct: "total_phosphorus",
  lysineDigDmPct: "lysine",
  metCysDigDmPct: "met_cys",
  fatDmPct: "fat",
  crudeFiberDmPct: "crude_fiber",
};

/**
 * Whitelist de la tarea 2 del spec §4, en los nombres camelCase que ya usan `StandardFeedItem` y la
 * pantalla: una sola puerta de nombres entre lo que se envía, lo que se valida y lo que se pinta.
 * `presentation` y `priority` quedan fuera a propósito; no las consume ningún cálculo y abrirlas sería
 * ampliar el alcance del spec sin pedirlo.
 */
export const CAMPOS_EDITABLES = [
  ...CELDA_NUTRICIONAL,
  "publishedRange", "fieldVerdict", "fieldSources", "compositionReviewedAt", "evidenceQuality",
  "sourceUrl", "compositionNotes", "preparation", "risks", "stateNote", "sanitaryStatus",
  "defaultCategory", "defaultFeedType", "targetSpeciesJson", "regionalNamesJson", "description",
  "imageUrl", "baseLabel", "fraction", "state", "rowRole", "group", "name", "botanicalName", "origin",
  "status",
] as const;

export type CampoEditable = (typeof CAMPOS_EDITABLES)[number];

const NUMERICOS_PERCENT = new Set<string>([
  "dryMatterPct", "crudeProteinDmPct", "calciumDmPct", "availablePhosphorusDmPct", "totalPhosphorusDmPct",
  "lysineDigDmPct", "metCysDigDmPct", "fatDmPct", "crudeFiberDmPct",
]);
const VOCABULARIOS: Partial<Record<CampoEditable, readonly string[]>> = {
  fraction: FEED_FRACTION_VALUES,
  state: FEED_STATE_VALUES,
  rowRole: FEED_ROW_ROLE_VALUES,
  status: FEED_STATUS_VALUES,
};
const TEXTILES = new Set<string>(CAMPOS_EDITABLES.filter((c) => !NUMERICOS_PERCENT.has(c) && !VOCABULARIOS[c]
  && !["energyKcalKgDm", "fieldSources", "targetSpeciesJson", "regionalNamesJson",
      "compositionReviewedAt"].includes(c)));

/** Lo que el maestro no puede rechazar: una celda que una bodega aceptaría. */
function validarCelda(campo: string, valor: unknown): { value: unknown } | { error: string } {
  if (NUMERICOS_PERCENT.has(campo)) {
    const etiqueta = `${campo} (%)`;
    return campo === "dryMatterPct"
      ? parseOptionalPercent(valor, etiqueta, { positive: true })
      : parseOptionalPercent(valor, etiqueta);
  }
  if (campo === "energyKcalKgDm") {
    // Mismo helper y mismo tope que la ruta de bodegas (api/produccion/alimentacion/route.ts:42-60).
    return parseOptionalNutrientDecimal(valor, "Energía metabolizable (kcal/kg MS)", { max: 9000 });
  }
  const vocabulario = VOCABULARIOS[campo as CampoEditable];
  if (vocabulario) {
    const texto = typeof valor === "string" ? valor.trim() : "";
    if (texto === "" && (campo === "fraction" || campo === "state")) return { value: null };
    if (esVocabulario(vocabulario, texto)) return { value: texto };
    return { error: `Valor desconocido "${texto}". Permitidos: ${vocabulario.join(", ")}.` };
  }
  if (campo === "compositionReviewedAt") {
    const texto = typeof valor === "string" ? valor.trim() : "";
    if (texto === "") return { value: null };
    // Sin «hoy» implícito: quien cura declara la fecha en que consultó.
    return /^\d{4}-\d{2}-\d{2}$/.test(texto)
      ? { value: texto }
      : { error: "La fecha de consulta debe ser AAAA-MM-DD." };
  }
  if (campo === "fieldSources" || campo === "targetSpeciesJson" || campo === "regionalNamesJson") {
    return { value: valor };
  }
  if (TEXTILES.has(campo)) {
    if (valor === undefined || valor === null || valor === "") return { value: null };
    if (typeof valor !== "string") return { error: "Debe ser texto." };
    return { value: valor.trim() };
  }
  return { value: valor };
}

function rebanadaJson(valor: unknown): unknown {
  if (valor === undefined || valor === null) return null;
  if (typeof valor === "string") return valor.trim() ? valor : null;
  return valor;
}

/**
 * Regla de decencia, no de bondad: una fila puede existir sin fuente; una celda curada no. Se cumple solo
 * si las tres piezas están y nombran **esa** columna: `field_sources[clave]`, `source_url` y
 * `composition_reviewed_at`. No basta con que la fila tenga fuente genérica, porque entonces una cita de
 * proteína taparía un fósforo inventado.
 */
function fuenteCubre(campo: string, fusion: Record<string, unknown>): boolean {
  const clave = CLAVE_DE_FUENTE[campo as (typeof CELDA_NUTRICIONAL)[number]];
  const fuentes = fusion.fieldSources;
  const porCampo = fuentes && typeof fuentes === "object"
    ? String((fuentes as Record<string, unknown>)[clave] ?? "").trim()
    : "";
  return Boolean(porCampo)
    && Boolean(String(fusion.sourceUrl ?? "").trim())
    && Boolean(fusion.compositionReviewedAt);
}

export interface ResultadoValidacion {
  patch: Record<string, unknown>;
  errores: Record<string, string>;
}

/**
 * Filtra a la whitelist, valida y contrasta la fuente. Las columnas fuera de la lista se **ignoran** (el
 * formulario no manda todo), no se rechazan. `filaActual` es `null` en el alta.
 */
export function validarEnvioMaestro(
  body: Record<string, unknown>,
  filaActual: FilaMaestro | null,
): ResultadoValidacion {
  const errores: Record<string, string> = {};
  const patch: Record<string, unknown> = {};
  const permitidos = new Set<string>(CAMPOS_EDITABLES);

  for (const campo of permitidos) {
    if (!(campo in body)) continue;
    const resultado = validarCelda(campo, body[campo]);
    if ("error" in resultado) {
      errores[campo] = resultado.error;
      continue;
    }
    patch[campo] = resultado.value;
  }

  // JSON de texto a valor almacenable en jsonb.
  if ("fieldSources" in patch) patch.fieldSources = rebanadaJson(patch.fieldSources) ?? {};
  for (const campo of ["targetSpeciesJson", "regionalNamesJson"] as const) {
    if (!(campo in patch)) continue;
    // La columna es jsonb con default `[]`: borrar la marca no deja la celda en NULL, la deja vacía.
    const valor = rebanadaJson(patch[campo]);
    patch[campo] = valor === null ? [] : valor;
  }

  if (Object.keys(errores).length > 0) return { patch: {}, errores };

  for (const campo of CELDA_NUTRICIONAL) {
    if (!(campo in patch)) continue;
    const nuevo = patch[campo];
    if (nuevo === null || nuevo === undefined) continue; // vaciar siempre es legítimo
    const previo = filaActual ? (filaActual as unknown as Record<string, string | null>)[campo] : null;
    if (previo !== null && previo !== undefined && String(previo).trim() !== "") continue; // no nació acá
    const fusion: Record<string, unknown> = {
      ...(filaActual ? (filaActual as unknown as Record<string, unknown>) : {}),
      ...patch,
    };
    if (!fuenteCubre(campo, fusion)) {
      errores[campo] = `Sin fuente para ${CLAVE_DE_FUENTE[campo]}: completa «Fuente por campo» con la cita `
        + `de esta columna, más la URL de la fuente y la fecha de consulta.`;
    }
  }

  return Object.keys(errores).length > 0 ? { patch: {}, errores } : { patch, errores: {} };
}

/**
 * `IG-` + (máximo numérico + 1) con tres dígitos. Recibe el ejecutor de la transacción: calcularlo con
 * `controlDb` por fuera dejaría el alta expuesta a dos lecturas simultáneas del mismo máximo.
 */
export async function siguienteIdMaestro(
  ejecutor: Pick<typeof controlDb, "execute"> = controlDb,
): Promise<string> {
  const res = await ejecutor.execute(sql.raw(
    `SELECT max(substr(id, 4)::int) AS n FROM feed_master_items WHERE id ~ '^IG-[0-9]{3}$'`,
  ));
  const max = Number((res as { rows: Array<{ n: number | string }> }).rows[0]?.n ?? 0) || 0;
  return `IG-${String(max + 1).padStart(3, "0")}`;
}
```

`validarEnvioMaestro` recibe `filaActual = null` en el alta y la fila leída en el PATCH: la regla de fuente
solo aplica cuando la celda estaba vacía, y sin fila actual toda celda con valor cuenta como recién nacida.

- [ ] **Step 4: Handler**

El guard vive en el módulo de la tarea 3, no dentro de `route.ts`, y lo consumen las tres rutas de escritura
(`GET`, `POST`, `PATCH`). Dos razones, ambas verificables: `getSessionUser()` consulta la BD en cada llamada
(`src/lib/auth.ts:116-130`, sin memoizar) y el `PATCH` necesita el `user.id` para firmar la historia; y
`requirePlatformCurator` (`src/lib/rbac-server.ts:28`) devuelve solo la respuesta de rechazo, así que reusarlo
obligaría a leer la sesión dos veces. El predicado es el mismo (`canManagePlatformTenants`), no se inventa un
estándar de autorización paralelo:

```ts
// src/lib/feeding/feed-master-editable.ts (añadido al módulo de la tarea 3)
type Sesión = Awaited<ReturnType<typeof getSessionUser>>;
export type GuardMaestro = { denied: NextResponse; user: null } | { denied: null; user: Sesión };

/** 401/403 de plataforma, con la sesión a mano para quien tiene que firmar el historial. */
export async function guardarMaestro(): Promise<GuardMaestro> {
  const user = await getSessionUser();
  if (!user) {
    return { denied: NextResponse.json({ error: "No autenticado" }, { status: 401 }), user: null };
  }
  if (!canManagePlatformTenants(user)) {
    return {
      denied: NextResponse.json(
        { error: "Lo cura la plataforma: el maestro de alimentos es compartido." },
        { status: 403 },
      ),
      user: null,
    };
  }
  return { denied: null, user };
}
```

```ts
// src/app/api/superadmin/maestro-alimentos/route.ts
export const dynamic = "force-dynamic";

export const GET = withApiHandler(async () => {
  const { denied } = await guardarMaestro();
  if (denied) return denied;
  // Lee la tabla directa, no el snapshot: el snapshot filtra status='published' y la pantalla de
  // curación tiene que poder re-activar una fila retirada.
  const rows = await controlDb.select().from(feedMasterItems).orderBy(asc(feedMasterItems.id));
  return NextResponse.json({
    items: rows.map((row) => ({
      ...dbRowToStandardFeedItem(row),
      // El token del candado optimista. `StandardFeedItem` NO tiene `updatedAt` (es el contrato de granja,
      // 126 filas consumidas por catálogo y validaciones) y no se le añade: la ruta de plataforma, que es la
      // única que edita, es la que lo expone. Sin este campo la pantalla no tiene qué devolver en
      // `expectedUpdatedAt` y el candado de la tarea 4 queda decorativo.
      updatedAt: row.updatedAt.toISOString(),
    })),
  });
});

export const POST = withApiHandler(async (req: NextRequest) => {
  const { denied } = await guardarMaestro();
  if (denied) return denied;
  const body = await safeParseJson(req);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Solicitud inválida" }, { status: 400 });
  }
  if (body.id !== undefined) {
    return NextResponse.json(
      { error: "El identificador IG lo asigna el servidor; no se envía en el alta." },
      { status: 400 },
    );
  }
  const { patch, errores } = validarEnvioMaestro(body as Record<string, unknown>, null);
  if (Object.keys(errores).length > 0) {
    return NextResponse.json({ error: "Revisa los campos marcados.", errores }, { status: 400 });
  }
  const nombre = String(patch.name ?? "").trim();
  const grupo = String(patch.group ?? "").trim();
  if (!nombre) return NextResponse.json({ errores: { name: "El nombre es obligatorio." } }, { status: 400 });
  if (!grupo) return NextResponse.json({ errores: { group: "El grupo es obligatorio." } }, { status: 400 });

  // El siguiente IG se calcula DENTRO de la transacción y bajo LOCK: dos altas concurrentes que leyeran el
  // máximo por fuera elegirían el mismo id y la segunda reventaría contra la PRIMARY KEY.
  const fila = await controlDb.transaction(async (tx) => {
    await tx.execute(sql.raw("LOCK TABLE feed_master_items IN EXCLUSIVE MODE"));
    const nuevo = await siguienteIdMaestro(tx);
    const [insertada] = await tx.insert(feedMasterItems).values({
      ...patch,
      id: nuevo,
      status: "published",
      rowRole: "alimento",
      updatedAt: new Date(),
    }).returning();
    return insertada;
  });
  if (!fila) return NextResponse.json({ error: "No se pudo crear la fila." }, { status: 500 });

  invalidateFeedMasterCache();
  return NextResponse.json({ ok: true, id: fila.id, item: dbRowToStandardFeedItem(fila) }, { status: 201 });
});
```

`LOCK TABLE` exige algún privilegio sobre la tabla: el rol de control lo tiene (los grants de la tarea 2), y en
`gallinero_ci` las migraciones corren como dueño. Es el mismo instrumento que ya usa la numeración de
conceptos financieros; si el ejecutor encuentra uno mejor en el repo, lo reemplaza y lo anota, no quita el
candado.

**Corrección medida durante la ejecución (2026-12-26):** el nivel es `EXCLUSIVE`, no `SHARE`. Dos sesiones
concurrentes con `IN SHARE MODE` toman el candado a la vez (SHARE es compatible con SHARE) y luego cada INSERT
pide ROW EXCLUSIVE, que choca con el SHARE de la otra → `deadlock detected` (40P01) con una de las dos altas
rebotada; reproducido en `gallinero_ci` con `LOCK TABLE feed_master_items IN SHARE MODE` + `pg_sleep` y dos
INSERT. Con `IN EXCLUSIVE MODE` la segunda sesión espera en el LOCK: cuatro altas concurrentes repartieron
IG-127, 128, 129 y 130 sin errores. Es además el nivel que ya usan las ~10 rutas del repo que numeran o
reservan identificador (`src/app/api/ubicaciones/route.ts:93`, `produccion/adquisiciones/route.ts:244`, …). La
tarea 7 toma de aquí el mismo criterio: candado de escritura sobre la tabla que se numera, no SHARE. Sin `!` en ningún punto: la fila sale del `.returning()` de la propia transacción.

El alta **no** escribe `feed_master_edits`: no hay valor anterior que registrar. El historial nace en la
primera edición (tarea 4). Ruling consignado aquí porque el spec §9 dice «cada cambio de celda deja
historial» y un alta no es cambio de celda.

- [ ] **Step 5: Registrar la ruta en RBAC (corrección C-2)**

En `src/lib/api-rbac.ts`, junto a la línea 96:

```ts
    if (startsWithPath(pathname, "/api/superadmin/maestro-alimentos")) return "settings:manage";
```

y en la rama de escritura, junto a la línea 202:

```ts
  if (startsWithPath(pathname, "/api/superadmin/maestro-alimentos")) {
    return "settings:manage";
  }
```

Sin esto el handler no se ejecuta nunca: `getApiPermission` devuelve `null`,
`hasApiPermission(role, null)` es `false` y `withApiHandler` responde 403.

- [ ] **Step 6: Prueba del guard de RBAC**

Añadir al archivo de test (es la ancla que impide que alguien borre el registro «para que pase»):

```ts
  it("la ruta está registrada en RBAC, sin lo cual el guard la apaga con 403", async () => {
    const src = fs.readFileSync(path.join(process.cwd(), "src/lib/api-rbac.ts"), "utf-8");
    const lecturas = src.match(/startsWithPath\(pathname, "\/api\/superadmin\/maestro-alimentos"\)/g) ?? [];
    expect(lecturas.length, "falta la rama de lectura o la de escritura").toBeGreaterThanOrEqual(2);
    expect(getApiPermission("/api/superadmin/maestro-alimentos", "POST")).toBe("settings:manage");
    expect(getApiPermission("/api/superadmin/maestro-alimentos", "GET")).toBe("settings:manage");
    expect(hasApiPermission("admin", getApiPermission("/api/superadmin/maestro-alimentos", "POST"))).toBe(true);
    expect(hasApiPermission("granjero", getApiPermission("/api/superadmin/maestro-alimentos", "POST"))).toBe(false);
  });
```

- [ ] **Step 7: Correr, contador, commit**

Run: `npx vitest run tests/feed-master-write-route.test.ts tests/reference-catalog-privileges.test.ts --pool=forks --maxWorkers=3 --reporter=dot`
Expected: PASS. (`src/lib/prensa.ts:185` → `"176"`; `tests/feed-master-write-route.test.ts` es el archivo 176.)

```bash
git add src/lib/feeding/feed-master-editable.ts src/app/api/superadmin/maestro-alimentos/route.ts \
  src/lib/api-rbac.ts tests/feed-master-write-route.test.ts src/lib/prensa.ts
git commit -m "feat(maestro): alta y lectura de plataforma con validación de vocabulario y fuente"
```

---

### Task 4: `PATCH` con diff por columna, historia y candado de concurrencia

**Files:**
- Create: `src/app/api/superadmin/maestro-alimentos/[ig]/route.ts`
- Modify: `src/lib/feeding/feed-master-editable.ts` (recibe `CAMPOS_NUMERICOS`, `valorComparable` y
  `diffDeCeldas`: el diff es lógica pura y se prueba importándolo, sin construir `NextRequest`)
- Modify: `src/lib/feeding/standard-feed-catalog.ts:89` (exportar `round2`, hoy `const` privado)
- Test: `tests/feed-master-write-route.test.ts` (añade bloques)

**Interfaces:**
- Consumes: `validarEnvioMaestro`, `CAMPOS_EDITABLES`, `feedMasterEdits`, `dbRowToStandardFeedItem`,
  `ApiHttpError`.
- Produces: `PATCH /api/superadmin/maestro-alimentos/[ig]` con cuerpo
  `{ patch: Record<string, unknown>, expectedUpdatedAt?: string }` y respuesta
  `{ ok: true, item, cambiadas: string[], historial: number }`. La función `diffDeCeldas(filaActual, patch)`
  es lo que consume la tarea 7 para saber qué columnas propagar.

- [ ] **Step 1: Pruebas**

```ts
  describe("edición con historia y candado", () => {
    it("deja una fila de historial por celda cambiada, con antes y después", async () => {
      const fila = await leer(IG_TEST);
      const res = await parchar(IG_TEST, { patch: { dryMatterPct: "88.5" } , expectedUpdatedAt: fila.updatedAt });
      expect(res.status).toBe(200);
      const hist = await controlDb.execute(sql.raw(
        `SELECT column_name, value_before, value_after FROM feed_master_edits
          WHERE master_id = '${IG_TEST}' ORDER BY created_at DESC LIMIT 1`,
      ));
      const [ultimo] = (hist as { rows: Array<Record<string, string>> }).rows;
      expect(ultimo.column_name).toBe("dryMatterPct");
      expect(Number(ultimo.value_after)).toBeCloseTo(88.5, 2);
    });

    it("`expectedUpdatedAt` viejo es 409 y devuelve el valor actual", async () => {
      const fila = await leer(IG_TEST);
      await parchar(IG_TEST, { patch: { dryMatterPct: "89.0" } }); // mueve updatedAt
      const res = await parchar(IG_TEST, {
        patch: { crudeProteinDmPct: "12.0" },
        expectedUpdatedAt: fila.updatedAt, // el que se leyó antes del cambio ajeno
      });
      expect(res.status).toBe(409);
      expect(res.json.actualizadoEn).toBeDefined();
    });

    it("una celda que pasa de vacía a valor sin fuente es 400 con el campo marcado", async () => {
      const res = await parchar(IG_TEST, { patch: { availablePhosphorusDmPct: "0.35" } });
      expect(res.status).toBe(400);
      expect(res.json.errores.availablePhosphorusDmPct).toContain("available_phosphorus");
    });

    it("vaciar una celda no exige fuente", async () => {
      const res = await parchar(IG_TEST, { patch: { dryMatterPct: "" } });
      expect(res.status).toBe(200);
      expect(res.json.item.dryMatterPct).toBeNull();
    });

    it("`status='retirada'` saca la fila del catálogo sin borrarla", async () => {
      const res = await parchar(IG_TEST, { patch: { status: "retirada" } });
      expect(res.status).toBe(200);
      const viva = await controlDb.execute(sql.raw(`SELECT count(*)::int AS n FROM feed_master_items WHERE id = '${IG_TEST}'`));
      expect((viva as { rows: Array<{ n: number }> }).rows[0].n).toBe(1);
      const catalogo = await getFeedMasterSnapshot({ bypassCache: true });
      expect(catalogo.items.some((i) => i.id === IG_TEST)).toBe(false);
    });
  });
```

Los dos helpers nuevos del archivo, bajo los de la tarea 3 (`post`, `igNumeros`, `IG_TEST` ya existen y se
reutilizan). Además se amplía la línea de import de la ruta, que hoy trae `GET` y `POST`:

```ts
import { GET as maestroGet, POST as maestroPost, PATCH as maestroPatch }
  from "@/app/api/superadmin/maestro-alimentos/route";
import { getFeedMasterSnapshot } from "@/lib/feeding/feed-master-repository"; // assert de la fila retirada
// (ya se importa de ahí, no de standard-feed-catalog: `getFeedMasterSnapshot` vive en
//  feed-master-repository.ts:112 y acepta `{ bypassCache: true }`)
```

```ts
async function leer(ig: string) {
  // `SELECT *` entrega `updated_at` en snake_case y con microsegundos; el token del candado es el
  // `toISOString()` de tres decimales que expone el GET de plataforma, así que se formatea igual aquí.
  const res = await controlDb.execute(sql.raw(
    `SELECT id, name, row_role, sanitary_status, status, dry_matter_pct, crude_protein_dm_pct,`
    + ` to_char(updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "updatedAt"`
    + ` FROM feed_master_items WHERE id = '${ig}'`,
  ));
  return (res as { rows: Array<Record<string, string>> }).rows[0];
}

async function parchar(ig: string, body: unknown) {
  const res = await maestroPatch(
    new NextRequest(`http://localhost:3000/api/superadmin/maestro-alimentos/${ig}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ ig }) },
  );
  return { status: res.status, json: await res.json() };
}
```

- [ ] **Step 2: Correr y confirmar el fallo** — `npx vitest run tests/feed-master-write-route.test.ts …` → FAIL
  (no existe el handler).

- [ ] **Step 3: Handler**

El diff va en el módulo de la tarea 3, no en la ruta (`diffDeCeldas` y `valorComparable` son puros y se prueban
importándolos; la ruta queda solo con transacción, historia y candado):

```ts
// src/lib/feeding/feed-master-editable.ts (añadido al módulo de la tarea 3)
import { round2 } from "@/lib/feeding/standard-feed-catalog";

/** `record<string, [antes, despues]>` de lo que realmente cambia, normalizado para comparar. */
export function diffDeCeldas(
  filaActual: FilaMaestro,
  patch: Record<string, unknown>,
): Record<string, [string | null, string | null]> {
  const diff: Record<string, [string | null, string | null]> = {};
  for (const [campo, nuevo] of Object.entries(patch)) {
    const previo = (filaActual as unknown as Record<string, unknown>)[campo];
    const antes = valorComparable(campo, previo);
    const despues = valorComparable(campo, nuevo);
    if (antes === despues) continue;
    diff[campo] = [antes, despues];
  }
  return diff;
}
```

```ts
const CAMPOS_NUMERICOS = new Set<string>(CELDA_NUTRICIONAL);

/**
 * Comparación estable para el diff. La decisión numérica se toma por el NOMBRE del campo, no por el valor:
 * `numeric` llega como string de node-postgres, así que crudo a crudo «86.3» contra «86.30» diría que cambió.
 * Los jsonb no tienen orden de claves garantizado, así que se ordenan. La regla de redondeo es la misma que
 * fijó la procedencia en A, de ahí que se importe y no se redeclare.
 */
function valorComparable(campo: string, valor: unknown): string | null {
  // `fieldSources` no se compara en crudo: su forma canónica vive en `normalizarFuentesPorCampo` (módulo de
  // la tarea 3) y hay que aplicarla a los **dos** lados. Medido: 37 filas del maestro guardan `'{}'::jsonb`
  // y 38 NULL, así que sin esto cada `PATCH` sobre esas 37 contaría un diff `{} → NULL` que nadie escribió
  // — historia falsa y aviso a bodegas, el daño que la normalización entrante quería evitar, cambiado de
  // dirección. El `JSON.stringify` con claves ordenadas se conserva para las fuentes reales.
  if (campo === "fieldSources") {
    const fuentes = normalizarFuentesPorCampo(valor);
    return fuentes === null ? null : JSON.stringify(fuentes, Object.keys(fuentes).sort());
  }
  if (valor === null || valor === undefined || String(valor).trim() === "") return null;
  if (valor instanceof Date) return valor.toISOString();
  if (typeof valor === "object") return JSON.stringify(valor, Object.keys(valor as object).sort());
  if (CAMPOS_NUMERICOS.has(campo) || typeof valor === "number") {
    const n = Number(valor);
    return Number.isFinite(n) ? round2(n).toFixed(2) : null;
  }
  return String(valor).trim();
}
```

`diffDeCeldas` llama `valorComparable(campo, previo)` y `valorComparable(campo, nuevo)`; `updatedAt` no está en
la whitelist, así que la rama de `Date` solo alcanza a `compositionReviewedAt`, que viaja como texto ISO.

Antes de esto, en `src/lib/feeding/standard-feed-catalog.ts` se exporta el redondeo que hoy es `const`
privado de la línea 89 (la tarea 7 lo comparte; prohibido traer el `round2` de `src/lib/analytics/*`, hay
cinco variantes y no todas hacen lo mismo):

```ts
export const round2 = (value: number) => Math.round(value * 100) / 100;
```

Y el import en la ruta: `import { round2 } from "@/lib/feeding/standard-feed-catalog";`.

El `PATCH`:

```ts
// src/app/api/superadmin/maestro-alimentos/[ig]/route.ts
export const dynamic = "force-dynamic";

export const PATCH = withApiHandler(async (req: NextRequest, { params }: { params: Promise<{ ig: string }> }) => {
  const { denied, user } = await guardarMaestro(); // del módulo, no de route.ts
  if (denied) return denied;
  const { ig } = await params;
  const body = await safeParseJson(req);
  const enviado = (body?.patch ?? {}) as Record<string, unknown>;
  const esperado = typeof body?.expectedUpdatedAt === "string" ? body.expectedUpdatedAt : null;

  const resultado = await controlDb.transaction(async (tx) => {
    const [fila] = await tx.select().from(feedMasterItems).where(eq(feedMasterItems.id, ig)).for("update");
    if (!fila) throw new ApiHttpError(404, `No existe la fila ${ig} del maestro.`);

    const { patch, errores } = validarEnvioMaestro(enviado, fila);
    if (Object.keys(errores).length > 0) return { errores, fila };

    if (esperado && new Date(esperado).getTime() !== new Date(fila.updatedAt).getTime()) {
      return { conflicto: true, fila };
    }

    const diff = diffDeCeldas(fila, patch);
    const columnas = Object.keys(diff);
    // Orden del spec §4: leer → diff → historia → UPDATE con updatedAt en el WHERE → commit.
    if (columnas.length > 0) {
      await tx.insert(feedMasterEdits).values(columnas.map((columna) => ({
        masterId: ig,
        columnName: columna,
        valueBefore: diff[columna][0],
        valueAfter: diff[columna][1],
        editedBy: user.id,
        sourceCited: String(patch.sourceUrl ?? fila.sourceUrl ?? "").trim() || null,
      })));
    }
    const actualizados = columnas.length > 0
      ? await tx.update(feedMasterItems)
          .set({ ...patch, updatedAt: new Date() })
          .where(and(eq(feedMasterItems.id, ig), esperado
            ? sql`date_trunc('milliseconds', ${feedMasterItems.updatedAt}) = ${new Date(esperado)}`
            : undefined))
          .returning()
      : [fila];
    if (columnas.length > 0 && actualizados.length === 0) {
      // Doble candado: la comprobación de arriba y la de la base de datos. Si la BD no tocó filas, otro
      // escribió entre la lectura y el UPDATE.
      const [actual] = await tx.select().from(feedMasterItems).where(eq(feedMasterItems.id, ig));
      return { conflicto: true, fila: actual };
    }
    return { fila: actualizados[0] ?? fila, columnas, antes: fila };
  });

  if (resultado.errores) {
    return NextResponse.json({ error: "Revisa los campos marcados.", errores: resultado.errores }, { status: 400 });
  }
  if (resultado.conflicto) {
    // `withApiHandler` ya convierte este texto en 409 (api-handler.ts:339-341); se lanza explícito para no
    // depender de la heurística del mensaje.
    throw new ApiHttpError(409, "El registro cambió mientras se editaba.", {
      actualizadoEn: resultado.fila.updatedAt.toISOString(),
    });
  }

  invalidateFeedMasterCache(); // después del commit: antes devolvería la fila vieja con cara de nueva
  return NextResponse.json({
    ok: true,
    item: dbRowToStandardFeedItem(resultado.fila),
    cambiadas: resultado.columnas ?? [],
    historial: (resultado.columnas ?? []).length,
  });
});
```

**Precisión del candado (corrección medida, 2026-12-26):** la columna es `timestamp with time zone` y guarda
microsegundos; el token que expone el `GET` es `toISOString()`, que truncó a milisegundos. Un `eq` pelado contra
`new Date(esperado)` puede no casar si alguna vez se escribió la columna con `now()` del servidor (el default de
la tabla lo hace). Medido hoy en `gallinero_ci`: **cero** filas con dígitos sub-milisegundos — `now()` devolvió
`.031+00` sin tres decimales —, así que el `eq` simple funcionaría; se trunca igual porque la forma barata de
romper el candado no es un riesgo que se deja abierto. La comparación en JS de la línea de arriba (`getTime()`)
ya es inmune al problema.

Con el guard del paso 4 de la tarea 3, `editedBy: user.id` sale de la misma lectura de sesión y el narrowing
de `GuardMaestro` garantiza que si `denied` es `null`, `user` existe: sin `!` y sin segunda consulta. La
prueba de RBAC de la tarea 3 sigue cubriendo el 403.

**Restricciones medidas que llegan de la tarea 3 (van en el dispatch; el implementador no las re-inventa):**

1. **`fieldSources` vacío es NULL, no `{}`, en los dos lados.** El cierre de la tarea 3 colapsa el objeto
   vacío a NULL con `normalizarFuentesPorCampo` (exportada desde el módulo compartido), porque la columna es
   nullable y su tipo declarado es `Record<string, string> | null` (`standard-feed-catalog.ts:57`). El diff de
   esta tarea **debe usar esa misma función sobre el lado previo**, no solo sobre el entrante: medido, 37 filas
   del maestro tienen `field_sources = '{}'::jsonb` y 38 NULL — las dos representaciones conviven en el dato
   sembrado, así que comparar en crudo escribe historia `{} → NULL` en cada edición de esas 37 filas y la
   tarea 7 avisa a las bodegas por nada. La ancla está en
   `tests/feed-master-write-route.test.ts` («`{}` sembrado y NULL son el mismo estado»).
2. **`LIMITE_TEXTO` ya no declara `sanitaryStatus`** y `OBLIGATORIAS` cubre las cinco columnas `NOT NULL` sin
   vacío legal (`name`, `group`, `sanitaryStatus`, `rowRole`, `status`); `sanitaryStatus` se acota ahora por
   vocabulario (`FEED_SANITARY_VALUES`, medida: «Bueno» rebotaba contra el CHECK con 23514 → 500). La prueba de
   catálogo contra `information_schema` obliga a que toda columna editable `NOT NULL` con vocabulario esté en
   `OBLIGATORIAS`, así que si esta tarea añade una columna nueva al maestro, esa prueba la denuncia.
3. **Un cuerpo `[]` ya no es un alta.** La ruta rechaza `Array.isArray(body)` con 400 «Solicitud inválida»;
   antes el arreglo vacío pasaba el `typeof body === "object"` y caía en «El nombre es obligatorio». Si el
   `PATCH` revalida el cuerpo, usa el mismo predicado.
4. **`updated_at` conserva microsegundos y el token viaja en milisegundos** (medido: una fila sembrada con
   `now()` del servidor guardó `07:54:22.172349+00`). Por eso el `WHERE` de la última escritura trunca con
   `date_trunc('milliseconds', …)` y la comprobación en JS usa `getTime()`.
6. **`imageUrl` delega en `normalizeFeedImageUrl`, no en un regex del guard.** Medido: las 126 filas del
   maestro guardan ruta relativa (`/images/alimentos/…svg`) y el `GET` las devuelve así porque la lectura del
   catálogo ya pasa por ese helper (`standard-feed-catalog.ts:231`). Un `PATCH` que reenvíe la fila tal cual
   debe aceptar la forma sembrada; si el guard volviera a exigir `^https?://`, **el 100 % de las filas con
   ilustración quedaría ineditable por la plataforma** y la bodega conservaría una capacidad (subir foto por
   `/api/adjuntos?id=…`) que la plataforma no tiene. `sourceUrl` sí queda acotado a http(s): se pinta como
   `<a href>`.
7. **Una celda nutricional en blanco no es cero.** `Number("  ")` y `Number([])` valen 0 y los helpers de
   la casa solo consideran vacío el `""` sin recortar; el guard ya trima y rechaza tipos que no son número ni
   texto. Consecuencia para esta tarea: un `null` en el patch significa «sin dato» y debe salir del diff como
   tal, mientras que un `0.00` legítimo sí es un valor curado (`ration.ts` lee una celda presente como
   «analizado»). Confundirlos guarda una proteína de 0 % y dispara el aviso de la tarea 7.
5. **El historial se escribe con el pool de control** (`feed_master_edits` no tiene privilegio de granja) y el
   nombre del curador se resuelve con `LEFT JOIN users` más la etiqueta «usuario eliminado» cuando el join no
   casa: `edited_by` no tiene FK por la decisión D-5 del ledger (con FK, el guard de `drizzle/0036:293-317`
   habría bloqueado para siempre la baja de la granja de ese usuario).

- [ ] **Step 4: Romper cada ancla por mutación antes de commitear**

Quitar el `for ("update")` → el test de 409 debe seguir verde (por eso el candado real es el `WHERE`).
Quitar `updatedAt` del `WHERE` → el 409 debe fallar. Quitar el insert de historia → el primer test debe
fallar. Cada ancla que sigue verde con el fix revertido no prueba nada: se reescribe o se reubica.

- [ ] **Step 5: Suite focal y commit**

Run: `npx vitest run tests/feed-master-write-route.test.ts tests/feed-composition-provenance.test.ts --pool=forks --maxWorkers=3 --reporter=dot`
Expected: PASS. Sin archivos nuevos → `src/lib/prensa.ts` no se mueve.

```bash
git add "src/app/api/superadmin/maestro-alimentos/[ig]/route.ts" src/lib/feeding/feed-master-editable.ts \
  tests/feed-master-write-route.test.ts
git commit -m "feat(maestro): edición con historia por celda, regla de fuente y candado optimista"
```

---

## Oleada W2 — la pantalla reemplaza al archivo

### Task 5: Pantalla `configuracion/maestro-alimentos`

Espejo de `conceptos-maestros`: la página es un server component que solo gatea y delega
(`src/app/(app)/configuracion/conceptos-maestros/page.tsx:16-21`), y toda la lista vive en un `"use client"`
que habla con la API por `apiFetch` — el servidor no pasa datos. El repo **no tiene primitiva de toast**, así
que el error es estado de campo, como pide el spec §6. Antes de escribir JSX, leer
`src/app/(app)/configuracion/conceptos-maestros/_components/MaestrosConceptosTable.tsx` (731 líneas) y copiar
de ahí el armazón: `load()` con `cache: "no-store"`, los refs `requestSeq` para descartar respuestas viejas,
el arranque en microtarea `void Promise.resolve().then(() => cargar())` (evita `set-state-in-effect`), el
panel temprano de «Acceso Restringido» para 401/403 y los banners `role="status"` / `role="alert"`.

**Files:**
- Create: `src/app/(app)/configuracion/maestro-alimentos/page.tsx`
- Create: `src/app/(app)/configuracion/maestro-alimentos/_components/MaestroAlimentosTable.tsx`
- Modify: `src/lib/navigation.ts` (~179 item, ~242 `ITEM_KEYWORDS`)
- Test: `tests/feed-master-notices-ui.test.ts` se crea en la tarea 8 con las anclas de las dos pantallas

**Interfaces:**
- Consumes: `GET|POST /api/superadmin/maestro-alimentos`, `PATCH /api/superadmin/maestro-alimentos/[ig]`,
  `normalizeSearch` (`standard-feed-catalog.ts:268`), `CAMPOS_EDITABLES`, `CELDA_NUTRICIONAL`,
  `FEED_*_VALUES`, `HeroBanner`/`HeroActionButton`, `Badge`, `Button`, `Card`, `EmptyState`, `Input`,
  `Modal`, `Select`, `Table` (todos de `@/components/ui`).
- Produces: la ruta de aplicación `/configuracion/maestro-alimentos` con entrada de navegación, y los literales
  de interfaz que la tarea 8 ancla: `"Curaduría del maestro de alimentos"`, `"Baja lógica"`,
  `"N bodegas ligadas en M granjas"` (plantilla con los conteos interpolados), `"Entendido"` no vive acá
  (tarea 8), `"Sin fuente no se guarda"`.

- [ ] **Step 1: Página**

```tsx
// src/app/(app)/configuracion/maestro-alimentos/page.tsx
export const dynamic = "force-dynamic";

export default async function MaestroAlimentosPage() {
  const user = await getSessionUser();
  if (!user || !canManagePlatformTenants(user)) redirect("/inicio");
  return <MaestroAlimentosTable />;
}
```

- [ ] **Step 2: Componente de tabla**

Requerimientos verificables, cada uno con su literal (la tarea 8 los ancla en fuente):

- Cabecera `<h1>Curaduría del maestro de alimentos</h1>` y un `HeroBanner` con el conteo **medido** de la
  lista (`{items.length} filas · {grupos.length} grupos`), no un número escrito en el componente.
- Lista agrupada por `base_label`: `Map` sobre `normalizeSearch(item.baseLabel ?? item.name)` (la misma clave
  con la que A unificó «Batata» y «Batata / camote»). **No** se reutiliza `groupFeedsByBase` ni
  `deriveFeedGroups` aunque el spec §6 los nombre: `groupFeedsByBase` agrupa filas de **bodega** contra el
  catálogo y descarta las no seleccionables (`feed-catalog-grouping.ts:191-196`, `if (!base.selectable) continue`),
  y `deriveFeedGroups` agrupa por `group`, no por `base_label`. Una pantalla de curación tiene que mostrar las
  filas `condicion` y `referencia` para poder editarlas; filtrarlas aquí es exactamente el defecto que el
  sub-proyecto A corrigió. Cada grupo es un `<details>` abierto por defecto con sus filas hijas, y arriba:
  filtro por grupo (`Select`), por ciclo de vida (`published` / `retirada` / todas) y buscador con
  `matchesTextQuery`.
- Fila de edición en `Modal`: las diez celdas de `CELDA_NUTRICIONAL` cada una junto a su casilla de
  `field_sources[clave]`, más `sourceUrl` y `compositionReviewedAt`. El `id` se muestra como texto
  «asignado por el sistema» en el alta, **no** como `<Input>`.
- Guardar envía `{ patch, expectedUpdatedAt }` — `expectedUpdatedAt` sale del `updatedAt` que el `GET` de la
  ruta de plataforma expone (tarea 3); omitirlo desactiva el candado, así que la pantalla **siempre** lo manda;
 un 400 pinta `errores[campo]` bajo el campo y un 409 muestra
  el valor actual al lado del intentado. El botón de guardar re-carga la fila después del éxito para que la
  fila de la tabla y el modal compartan `updatedAt`.
- Baja lógica: botón `Baja lógica` (nunca «Eliminar») que **antes** de confirmar pide
  `GET /api/superadmin/maestro-alimentos/avisos?medir=IG-###` (tarea 8) y muestra
  `N bodegas ligadas en M granjas`; si la medida falla, el diálogo dice que no se pudo medir y no permite
  confirmar. Confirmar manda `PATCH { patch: { status: "retirada" } }`.
- Historial por fila: los últimos cambios de `feed_master_edits` en la ficha (`GET .../[ig]/historial`,
  tarea 8 lo expone junto con avisos), con usuario y fecha; si está vacío, «Sin cambios registrados».

**Decisiones heredadas de la ronda de arreglo de la tarea 4 (fijas para esta pantalla):**

- **Los números entran con `type="number"`** (o `inputMode="decimal"` si el primitivo del repo no lo permite). El
  guard del maestro acepta punto y rechaza la coma con 400 que nombra el campo (ruling D-1). El riesgo de un
  locale es-AR no es la coma —que un `type="number"` ya normaliza— sino el campo **inválido** con `value === ""`,
  que el guard lee como «vaciar la celda»: por eso el modal debe pintar el 400 bajo el campo y no puede
  reenviar un `""` silencioso.
- **Si se quiere tolerancia a la coma** (el CSV curado del maestro la usa, `tests/feed-master-csv.test.ts:29`),
  el único lugar legítimo es la capa de pantalla, normalizando en el `submit`. **No** en `ration.ts`, donde
  ampliaría la gramática de los cálculos de ración que otras pruebas fijan.
- **El `GET` de plataforma ya expone `targetSpeciesJson`, `regionalNamesJson`, `status` y `updatedAt`** bajo el
  mismo nombre que valida el guard (helper compartido `filaPlataforma`, ruling D-7). Un
  `pick(item, CAMPOS_EDITABLES)` es seguro: antes de ese arreglo, editar proteína mandaba esas dos claves en
  `null` y **borraba las especies objetivo con 200**. La ficha pinta las especies desde
  `item.targetSpeciesJson`, no desde el alias de granja.
- **`expectedUpdatedAt` siempre viaja**, incluido el `PATCH { patch: { status: "retirada" } }` de la baja lógica:
  una retirada sin token es last-writer-wins sobre una fila que otro curador pudo cambiar.
- **El `PATCH` manda solo las celdas que el curador tocó**, nunca un `pick` del payload entero. Después del
  arreglo de la ronda 2 el `pick` sí round-tripea sin inventar (`description`, `imageUrl`, `defaultCategory` y
  `defaultFeedType` del payload de plataforma son el valor **almacenado**, no el derivado), pero mandar todo
  sigue siendo un riesgo de contrato: cualquier clave que se sume a `CAMPOS_EDITABLES` entra sola al envío.
  Consecuencia visible y correcta: una celda sin curar se pinta **vacía** en el modal aunque la granja vea un
  valor derivado; eso es exactamente lo que la pantalla de curaduría debe decir («esto todavía no está curado,
  el catálogo lo deriva»).
- **Vaciar una celda curada exige mandar la clave con `null` explícito** (ruling D-20, medido en la ronda 4). La
  clave ausente —o `undefined`, que `JSON.stringify` descarta— **no** borra: el `PATCH` la trata como «no tocada»
  y la celda curada sobrevive (200, `cambiadas` sin el campo). Ese es el contrato correcto y ya anclado desde la
  ronda 1 («no borra lo que no mandó»), pero tiene consecuencia de UI: el botón de limpiar de cada campo tiene que
  escribir `null` en el payload, no borrar la clave del estado. Si el modal borra la clave, el curador ve un campo
  vacío que **no se vació**.
- **Un 400 se pinta bajo el campo que lo causa, no se traga** (ruling D-11, corregido por D-21 tras construir la
  pantalla). Como el `PATCH` manda **solo las celdas tocadas** y el guard valida solo las claves presentes
  (`feed-master-editable.ts:227-228`), una fila con `default_category` legacy ya **no** puede devolver 400 en un
  campo que el curador no tocó: esa clave no viaja. El caso sigue vivo para cualquier otro cliente de la ruta
  (un `_pick` del payload entero, una herramienta de carga, la propagación de la tarea 7), y por eso la pantalla
  pinta el 400 por campo en vez de un mensaje genérico. Medido sobre las 126 filas sembradas: **0** legacy —
  `default_category` solo tiene `Concentrado` (12) / `En Fresco` (68) / `Preparados` (46) y
  `default_feed_type` 15 valores, todos dentro de `FEED_CURRENT_CATEGORIES` y `FEED_CURRENT_TYPES`. La
  pantalla pinta ese 400 bajo el campo y permite corregir la clasificación en el mismo modal; un mensaje
  genérico convertiría un dato malo visible en un bug invisible. La tarea 6 añade el contraste que mantiene
  abiertos los dos riesgos restantes del guard (ancho del vocabulario contra
  `information_schema.character_maximum_length` y lista del guard contra el `CHECK` real en `pg_constraint`).
  Desde la ronda 4 de la tarea 4 hay un caso más bajo esta regla: un tipo equivocado en un campo vocabular es
  400, no el 200 que vaciaba la celda curada y firmaba historia (medido: `defaultCategory: 42` → 200, columna
  `NULL` y fila `"Concentrado" → null`); los `select` de la pantalla son la única fuente válida de esos valores.


**Ruling de orden (se consigna, no se esconde):** las rutas `avisos?medir=` e `historial` nacen en la tarea 8,
después de esta pantalla. En el commit de la tarea 5 el diálogo de baja recibe 404, toma la rama de «no se
pudo medir» y **no** permite confirmar — que es la dirección segura de fallar (negar la baja antes que
confirmarla a ciegas). El botón de guardar del PATCH sí funciona desde ya, porque su ruta existe desde la
tarea 4. Si al ejecutar se prefiere evitar ese estado intermedio, la alternativa legítima es adelantar el
paso 1 de la tarea 8 (la ruta de lectura) dentro de la tarea 5 y dejar en la 8 el bloque de `/inicio` y el
acuse; lo que no es legítimo es que la tarea 5 confirme la baja sin medición.

- [ ] **Step 3: Navegación (obligatorio, o `navigation-coverage` falla)**
En `src/lib/navigation.ts`, junto al item de `conceptos-maestros` (~línea 179):

```ts
{ href: "/configuracion/maestro-alimentos", label: "Maestro de Alimentos", icon: "folder" },
```

y en `ITEM_KEYWORDS` (~242):

```ts
  "/configuracion/maestro-alimentos": [
    "maestro de alimentos", "ingredientes", "alimentos", "curaduria", "catalogo alimentos",
    "tabla de composicion", "ig",
  ],
```

- [ ] **Step 4: Verificar**

Run: `npx vitest run tests/navigation-coverage.test.ts --pool=forks --reporter=dot`
Expected: PASS (sin el registro del step 3 falla con `Páginas sin entrada de navegación ni redirect:
/configuracion/maestro-alimentos`). Si se añade un par búsqueda→ruta al test, solo si se afirma que
funciona; no hinchar la lista.

- [ ] **Step 5: Criterio de cierre de la oleada, sin tocar el servidor del usuario (ruling D-17)**

Hay un `next dev -p 3005` del usuario levantado **desde este mismo directorio** desde hace días, con
`DATABASE_URL` apuntando a la base de producción `el_gallinero`. Dos `next dev` sobre el mismo árbol comparten
`.next/dev` (Turbopack), así que **no se arranca un segundo dev server** y **no se prueba ninguna escritura por
`:3005`**: por ahí se llegaría al maestro de producción y a sus 37 bodegas. El cierre medible es este, en orden:

1. **Ruta contra `gallinero_ci`** (el patrón que ya fija `tests/feed-master-write-route.test.ts`): crear una fila
   por `POST`, pintar su `item`, mandarle un `PATCH` con la misma forma que arma el componente y comprobar que el
   `GET /api/produccion/alimentacion/catalogo-estandar` refleja el valor nuevo tras
   `invalidateFeedMasterCache()`. Eso es lo que el plan quería decir con «se ve en el catálogo de granja en
   menos de 60 s», medido sin navegador.
2. **Ancla de contrato de fuente sobre el cliente**: leer el `.tsx` con `fs.readFileSync` y aseverar que el cuerpo
   del `PATCH` incluye `expectedUpdatedAt` siempre (también en la baja lógica) y que las claves enviadas salen de
   `CAMPOS_EDITABLES` filtradas por «tocadas», no de un `pick` del payload entero. Este ancla es la que pidió la
   re-revisión de la tarea 4 (ruling D-14): el requisito se ancla, no se afirma.
3. **No se escribe «probado en pantalla»** en el reporte ni en el mensaje del commit si no hubo navegador. Se deja
   consignado, como en A y en las tareas 1-4.

```bash
DATABASE_URL="postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci" \
  npx vitest run tests/feed-master-curation-screen.test.ts tests/feed-master-write-route.test.ts \
  tests/navigation-coverage.test.ts --pool=forks --reporter=dot
```

- [ ] **Step 6: Commit**

```bash
git add "src/app/(app)/configuracion/maestro-alimentos" src/lib/navigation.ts \
  tests/feed-master-curation-screen.test.ts src/lib/prensa.ts
git commit -m "feat(maestro): pantalla de curación del maestro de alimentos"
```

---

### Task 6: Guard antiempotrado, CSV declarado semilla y adiós al instrumento de parche

Sin este guard la centralización se revierte sola: mañana alguien vuelve a parchear el CSV. espejo de
`tests/finance-no-embedded-master.test.ts` (recorre `src` y `scripts`, exige que los archivos borrados no
estén, prohíbe literales y veda que un `"use client"` importe datos del maestro).

**Files:**
- Create: `tests/feed-master-no-embedded.test.ts`
- Delete: `scripts/apply-feed-master-curation.ts`
- Modify: `src/lib/feeding/feed-master-csv.ts` (fuera `CurationPatchRow`, `VOCABULARIOS_DE_PATCH`,
  `assertPatchVocabularios`, `applyCurationPatch`)
- Modify: `tests/feed-master-csv.test.ts` (fuera **7** `it`: cinco en 45-93, uno en 217-241 y el `describe` del CLI
  en 290-331, que arranca el script con `execFileSync` y no nombra ningún símbolo; 19 `it` → 12)
- Modify: `scripts/load-feed-master-csv.ts` (aborta sobre tabla no vacía, declarándose semilla congelada)
- Modify: `src/db/schema.ts:2031-2036` (el comentario que hoy dice «derivadas del CSV» pasa a «congelado»)
- **No** se toca `docs/Catalogos/Catalogo Alimentos.csv` (ruling D-28: banner dentro del dato rompe
  `assertCsvShape` y tres pruebas que lo leen línea por línea)
- Modify: `src/lib/prensa.ts` (contador)

**Interfaces:**
- Consumes: nada nuevo.
- Produces: `leerMaestroDesdeCsv` inaccesible desde `src/` (el único lector sigue siendo el script de una
  sola vez) y `applyCurationPatch` fuera del repo.

- [ ] **Step 1: Prueba (falla porque el script todavía existe)**

```ts
// tests/feed-master-no-embedded.test.ts
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const raiz = process.cwd();
const caminar = (dir: string, out: string[] = []): string[] => {
  for (const entrada of fs.readdirSync(path.join(raiz, dir), { withFileTypes: true })) {
    const ruta = path.join(dir, entrada.name);
    if (entrada.isDirectory()) caminar(ruta, out);
    else if (/\.(ts|tsx)$/.test(entrada.name)) out.push(ruta);
  }
  return out;
};
const codigo = [...caminar("src"), ...caminar("scripts")];

describe("el maestro de alimentos vive en la base de datos, no en el repo", () => {
  it("el instrumento de parcheo del CSV está borrado", () => {
    expect(fs.existsSync(path.join(raiz, "scripts/apply-feed-master-curation.ts"))).toBe(false);
  });

  it("ningún archivo de src abre el CSV: lo nombra en comentarios, no lo lee", () => {
    // Ruling D-29: exigir que la cadena no aparezca era falso sobre código verde (siete menciones legítimas de
    // origen en src/: feed-master-csv.ts:3, standard-feed-catalog.ts:162, catalog-alignment.ts:154,
    // agent/tools.ts:3524, schema.ts:385/386/2035). Lo que se prohíbe es abrirlo: solo el cargador resuelve la ruta.
    for (const archivo of codigo.filter((a) => a.startsWith("src/"))) {
      const texto = fs.readFileSync(path.join(raiz, archivo), "utf-8");
      if (!texto.includes("Catalogo Alimentos.csv")) continue;
      expect(texto, `${archivo} abre el CSV congelado`).not.toMatch(/readFileSync|createReadStream|fs\/promises/);
      expect(texto, `${archivo} resuelve la ruta del CSV`).not.toMatch(/path\.(resolve|join)\([^)]*Catalogo Alimentos\.csv/);
      expect(texto, `${archivo} sigue parcheando el CSV`).not.toMatch(
        /applyCurationPatch|CurationPatchRow|assertPatchVocabularios|VOCABULARIOS_DE_PATCH/,
      );
    }
    const lectores = codigo.filter((a) =>
      /path\.(resolve|join)\([^)]*Catalogo Alimentos\.csv/.test(fs.readFileSync(path.join(raiz, a), "utf-8")));
    expect(lectores).toEqual(["scripts/load-feed-master-csv.ts"]);
  });

  it("el cargador aborta si la tabla ya tiene filas", () => {
    const cargador = fs.readFileSync(path.join(raiz, "scripts/load-feed-master-csv.ts"), "utf-8");
    // Ruling D-31.1: el mensaje es plantilla (`${filas}`), así que `\d+` nunca casa con el fuente; y el script ya
    // habla drizzle, contar con `sql.raw` dejaría dos maneras de hacer lo mismo en el mismo archivo.
    expect(cargador).toMatch(/ya tiene \$\{filas\} filas/);
    expect(cargador).toMatch(/select\(\{ n: count\(\) \}\)\.from\(feedMasterItems\)/);
  });

  it("el congelamiento se declara fuera del dato, y el dato sigue sin comentarios", () => {
    // Ruling D-28: un banner `# CONGELADO` como primera línea del CSV rompe `assertCsvShape`
    // (src/lib/feeding/feed-master-csv.ts:174-186 exige `ID` en la columna 0) y las tres pruebas que leen el
    // archivo real línea por línea. La declaración vive en el schema y en el cargador; esta aserción impide que
    // mañana alguien la meta dentro del archivo de datos.
    const lineas = fs.readFileSync(path.join(raiz, "docs/Catalogos/Catalogo Alimentos.csv"), "utf-8")
      .split(/\r?\n/);
    expect(lineas[0]).toMatch(/^"ID"/);
    expect(lineas.filter((l) => l.startsWith("#")).length).toBe(0);
    expect(fs.readFileSync(path.join(raiz, "src/db/schema.ts"), "utf-8")).toMatch(/[Cc]ongelado/);
    expect(fs.readFileSync(path.join(raiz, "scripts/load-feed-master-csv.ts"), "utf-8")).toMatch(/[Cc]ongelado/);
  });

  it("el dump se genera desde la tabla, no desde el CSV", () => {
    const generador = fs.readFileSync(path.join(raiz, "scripts/generate-reference-catalog-dumps.ts"), "utf-8");
    // Medido: el generador ya solo hace `SELECT * FROM <tabla>` (línea 50) y nunca abre el CSV. Este ancla no
    // repite la del round-trip de reference-catalog-dumps: fija el SENTIDO del flujo, que es lo que el spec §7
    // cambia (hasta hoy el CSV era la fuente y el dump su copia).
    expect(generador).toMatch(/SELECT \* FROM/);
    expect(generador).not.toMatch(/Catalogo Alimentos\.csv/);
  });

  it("una pantalla no importa datos del maestro: importan la ruta de API", () => {
    for (const archivo of codigo.filter((a) => a.startsWith("src/"))) {
      const texto = fs.readFileSync(path.join(raiz, archivo), "utf-8");
      // Ruling D-30: la directiva se detecta al inicio del archivo. `src/lib/feeding/feed-master-editable.ts:16`
      // menciona `"use client"` en un comentario y no es cliente (189 archivos sí llevan la directiva en línea 1).
      if (!/^\s*['"]use client['"];?\s*$/m.test(texto)) continue;
      expect(texto, `${archivo} trae datos embebidos a un cliente`).not.toMatch(
        /import[^;]*from "@\/lib\/feeding\/feed-(master-csv|master-repository)"/,
      );
    }
  });
});
```

- [ ] **Step 2: Correr y confirmar el fallo** — FAIL en los dos primeros `it`.

- [ ] **Step 3: Borrar y retirar**

```bash
git rm scripts/apply-feed-master-curation.ts
```

Fuera de `src/lib/feeding/feed-master-csv.ts`: `CurationPatchRow` (:282), `VOCABULARIOS_DE_PATCH` (:302),
`assertPatchVocabularios` (:318) y `applyCurationPatch` (~:336). Los parsers de CSV
(`parseCsv`, `splitCsvLine`, `quoteCsvValue`, `encodeCsvText`, `decodeCsvBuffer`, `addCsvColumns`,
`assertCsvShape`) **se quedan**: el cargador de una sola vez los usa. Borrar en
`tests/feed-master-csv.test.ts` los `it` que ejercían lo eliminado (líneas ~46-90 y ~218-233) y el import de
`applyCurationPatch` / `assertPatchVocabularios`; la cobertura de vocabulario cerrado no se pierde: vive en
`tests/feed-master-vocab.test.ts` (tarea 1) y en el 400 de la ruta (tarea 3).

- [ ] **Step 4: Cargador de una sola vez**

Al principio de `main()` en `scripts/load-feed-master-csv.ts`:

```ts
  const existente = await controlDb.execute(sql.raw("SELECT count(*)::int AS n FROM feed_master_items"));
  const filas = Number((existente as { rows: Array<{ n: number }> }).rows[0]?.n ?? 0);
  if (filas > 0) {
    // Mismo concepto que src/app/api/superadmin/conceptos-maestros/seed/route.ts: el CSV es la semilla del
    // primer arranque, no el instrumento de curación. La curaduría vive en la base de datos.
    throw new Error(
      `El maestro de alimentos ya tiene ${filas} filas en la base de datos. ` +
      `El CSV es una semilla de un solo arranque; para curar, usa /configuracion/maestro-alimentos.`,
    );
  }
```

- [ ] **Step 5: Declarar congelado — fuera del CSV (ruling D-28)**

**No** se escribe un banner dentro de `docs/Catalogos/Catalogo Alimentos.csv`: medido sobre `436fee4`, el archivo
tiene 0 líneas que empiecen por `#`, `assertCsvShape` (`src/lib/feeding/feed-master-csv.ts:174-186`) exige `ID` en
la columna 0 de la línea 0, y tres pruebas lo leen línea por línea (`tests/feed-master-csv.test.ts:23`,
`tests/feed-composition-provenance.test.ts:92` y `:116`, `tests/standard-feed-catalog-validation.test.ts:61`). Un
comentario adentro rompería el cargador y esas tres suites. La declaración va en los dos lugares que se leen antes
de tocar el dato:

1. `src/db/schema.ts:2031-2036` — cambiar «derivadas del dato curado en docs/Catalogos/Catalogo Alimentos.csv» por
   «sembradas desde el CSV **congelado**; hoy se curan en la tabla».
2. `scripts/load-feed-master-csv.ts` — una línea de comentario sobre `main()` y el mensaje del `throw` del paso 4.

El CSV queda byte a byte igual. `docs/plan-formulador-dietas-b0-maestro-bd.md` §7 recibe la nota de por qué la
declaración no vive dentro del archivo de datos.

- [ ] **Step 5.5: Contrastar los vocabularios contra el catálogo real (dos huecos cerrados, no un invento nuevo)**

El bloque `los límites del guard coinciden con el catálogo de la BD` de `tests/feed-master-write-route.test.ts`
(:464-506 tras la ronda 4; **ubicar por el nombre del `describe`**, los números corren con cada ronda) lee
`information_schema` y salteó los campos vocabulares desde que la ronda 3 de la tarea 4 metió
`defaultCategory`/`defaultFeedType` en `VOCABULARIOS` (`:479-486`, el `continue`). Dos consecuencias medidas y
ninguna anclada: (a) `LIMITE_TEXTO` de esas dos claves (40) ya no se contrasta con la columna, así que un
vocabulario que creciera por encima de 40 se rechazaría con `22001` → **500** en vez de 400; (b) el M-2 diferido
de la revisión de la tarea 3: los tres vocabularios que sí tienen CHECK no se comparan con su CHECK, hoy casan
por lectura del revisor, no por prueba. Se arreglan en la misma prueba, que ya tiene el `controlDb` y el
`camel()`.

Dentro del `if (VOCABULARIOS[campo …])`, antes del `continue`:

```ts
        const lista = VOCABULARIOS[campo as keyof typeof VOCABULARIOS] ?? [];
        const masLargo = Math.max(0, ...lista.map((v) => v.length));
        // Un `varchar(N)` rebasa con 22001 y eso sale como 500, no como 400. Para las columnas sin CHECK el
        // vocabulario es la única puerta de longitud, así que su valor más ancho tiene que caber.
        expect(masLargo, `${campo}: su valor más largo mide ${masLargo} y la columna es varchar(${col.largo})`)
          .toBeLessThanOrEqual(col.largo ?? 0);
        vocabularesVistos.set(campo, lista);
```

declarando `const vocabularesVistos = new Map<string, readonly string[]>();` antes del `for`. Y un `it` nuevo en
el mismo `describe`:

```ts
  it("donde la tabla tiene un CHECK de lista, el vocabulario del guard es exactamente esa lista", async () => {
    // El CHECK es la puerta de la base: si el guard admite un valor que el CHECK rechaza, el curador recibe
    // 23514 convertido en 500. Si el guard rechaza uno que el CHECK admite, la pantalla pierde capacidad de
    // curación. Las dos direcciones se miden aquí, y se miden contra la base, no contra otra copia.
    const res = await controlDb.execute(sql`
      SELECT conrelid::regclass AS tabla, conname, pg_get_constraintdef(oid) AS def
        FROM pg_constraint
       WHERE contype = 'c' AND conrelid = 'feed_master_items'::regclass AND
             pg_get_constraintdef(oid) ~* '^\\("?[a-z_]+"? \\(IN \\('`);
    const checks = (res as unknown as { rows: Array<{ tabla: string; conname: string; def: string }> }).rows;
    expect(checks.length, "la tabla perdió sus CHECK de vocabulario").toBeGreaterThan(0);
    for (const row of checks) {
      const columna = /"?\w+"?\s*\(IN/.exec(row.def)?.[0]?.replace(/\s*\(IN/, "").replace(/"/g, "");
      const campo = camel(String(columna));
      const lista = vocabularesVistos.get(campo);
      expect(lista, `${row.conname}: la columna ${columna} tiene CHECK y el guard no la lista como vocabulario`)
        .toBeDefined();
      const permitidos = [...row.def.matchAll(/'([^']*)'/g)].map((m) => m[1]);
      expect([...(lista ?? [])].sort(), `${row.conname} ≠ VOCABULARIOS.${campo}`).toEqual(permitidos.sort());
    }
  });
```

Las dos listas de clasificación (`default_category`, `default_feed_type`) **no** tienen CHECK (medido en la
ronda 3: `pg_constraint` de la tabla devuelve cuatro CHECK, ninguno sobre esas dos), así que caen en la regla de
longitud y no en esta. Si el regex de `pg_get_constraintdef` no casa con la forma real de los cuatro CHECK de
`gallinero_ci`, **se ajusta el regex a la forma real y se pega el `def` literal en el reporte** — no se afloja la
aserción a «contiene» ni se borra el caso. Si `vocabularesVistos` queda vacío porque los únicos CHECK son de
rango (`id_check`), el `it` se queda igual: su valor es el contraste celda por celda, y el reporte dice cuántos
contrastes hizo.

- [ ] **Step 6: Suite focal, contador y commit**

Run: `DATABASE_URL="postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci" npx vitest run tests/feed-master-no-embedded.test.ts tests/feed-master-csv.test.ts tests/feed-catalog-grouping.test.ts tests/feed-master-write-route.test.ts --pool=forks --maxWorkers=3 --reporter=dot`
Expected: PASS. `src/lib/prensa.ts:185` → `"178"` (176 hoy + la pantalla nueva de la tarea 5 + el guard de la 6).

```bash
git add tests/feed-master-no-embedded.test.ts src/lib/feeding/feed-master-csv.ts tests/feed-master-csv.test.ts \
  tests/feed-master-write-route.test.ts \
  scripts/load-feed-master-csv.ts "docs/Catalogos/Catalogo Alimentos.csv" src/db/schema.ts src/lib/prensa.ts
git commit -m "refactor(maestro): CSV declarado semilla congelada, guard antiempotrado y fuera el parche"
```

---

## Oleada W3 — propagación, aviso y las tres celdas

### Task 7: Propagación con doble candado

La regla que impide que la plataforma pise un número medido por el granjero: se reemplaza **solo si** la
columna sigue listada en `nutrition_profile.derivedFromMaster` **y** el valor guardado coincide con
`valor_antes` tras `round2`. Las celdas cerradas (bodegas de días pasados) no se recalculan nunca: el
cierre diario guarda su propia instantánea en `daily_closures.summary_snapshot`.

**Files:**
- Create: `src/lib/feeding/feed-master-propagation.ts`
- Modify: `src/lib/feeding/standard-feed-catalog.ts` (exportar el accessor de valor)
- Modify: `src/app/api/superadmin/maestro-alimentos/[ig]/route.ts` (llamada después del commit)
- Test: `tests/feed-master-propagation.test.ts`

**Interfaces:**
- Consumes: `COLUMNAS_DERIVABLES_DEL_MAESTRO`, `FeedDerivedColumn`, `leerCamposDerivados`, `round2`,
  `feedInventory`, `feedMasterNotices`, `runWithFarmContext` (`src/db/tenant-context`), `db`/`controlDb`.
- Produces:
  ```ts
  export interface ResultadoPropagacion {
    propagadas: number;
    avisos: number;
    fallidas: Array<{ farmId: string; error: string }>;
  }
  export async function propagarCambioAlMaestro(args: {
    ig: string;
    columnas: string[];
    itemAntes: StandardFeedItem;
    itemDespues: StandardFeedItem;
    retirado: boolean;
    noUsar: boolean;
  }): Promise<ResultadoPropagacion>;
  ```
  y `valorDelMaestroPara(columna: FeedDerivedColumn, item: StandardFeedItem): number | null` en
  `standard-feed-catalog.ts`.

- [ ] **Step 1: Accessor del valor del maestro**

`VALOR_DEL_MAESTRO_POR_COLUMNAS` (`standard-feed-catalog.ts:356`) no está exportado y la propagación lo
necesita: el valor de la columna de bodega `crudeProteinPct` **no** es `crudeProteinDmPct` del maestro, es
`crudeProteinAsFedPct` (proteína en base fresca), y esa conversión depende de `%MS`. Si la propagación releyera
la columna cruda del maestro, escribiría el número equivocado y, peor, el candado `valor_antes` nunca casaría.

```ts
/** Valor que el maestro asigna a una columna de bodega: misma regla que en el alta (spec B0 §5). */
export function valorDelMaestroPara(columna: FeedDerivedColumn, item: StandardFeedItem): number | null {
  return VALOR_DEL_MAESTRO_POR_COLUMNAS[columna](item);
}
```

`round2` ya está exportado desde la tarea 4 (allá se necesita para el diff de historia) y la propagación
importa **ese**, no una copia local ni el `round2` de `src/lib/analytics/*`.

- [ ] **Step 2: Prueba con fixture propio (los tres casos que importan)**

`el_gallinero` real tiene 37 bodegas ligadas al maestro y **0** con `derivedFromMaster` poblado (spec §1): la
propagación, el día que se estrene, no toca ninguna fila viva. Por eso el test crea su propia bodega en
`gallinero_ci`; un test de propagación que pase contra una BD real sin fixture pasó por vacío, no por
correcto.

```ts
// tests/feed-master-propagation.test.ts
import { sql } from "drizzle-orm";
import { NextRequest } from "next/server";
import { beforeAll, describe, expect, it } from "vitest";
import { db, pool } from "@/db";
import { feedInventory } from "@/db/schema";
import { controlDb } from "@/db/control";
import { runWithFarmContext, DEFAULT_FARM_ID } from "@/db/tenant-context";
import { runPendingMigrations } from "@/db/migrate-prod";
import { invalidateFeedMasterCache } from "@/lib/feeding/feed-master-repository";
import { PATCH as maestroPatch } from "@/app/api/superadmin/maestro-alimentos/[ig]/route";

const IG = "IG-951";
const ids: string[] = [];

/** Bodega ligada al maestro con la procedencia declarada que el alta real escribiría. */
async function sembrarBodega(
  profile: Record<string, unknown>,
  dryMatterPct: string | null,
  celdas: Record<string, string | null> = {},
) {
  return runWithFarmContext(DEFAULT_FARM_ID, async () => {
    const [fila] = await db.insert(feedInventory).values({
      name: "Bodega de propagación",
      category: "CONCENTRADO",
      feedType: "CRECIMIENTO",
      unit: "kg",
      standardCatalogId: IG,
      dryMatterPct,
      nutritionProfile: profile,
      ...celdas,
    }).returning({ id: feedInventory.id });
    ids.push(fila.id);
    return fila.id;
  });
}

async function leerBodega(id: string) {
  return runWithFarmContext(DEFAULT_FARM_ID, async () =>
    (await db.select().from(feedInventory).where(eq(feedInventory.id, id)))[0]);
}

async function parchar(body: unknown) {
  const res = await maestroPatch(
    new NextRequest(`http://localhost:3000/api/superadmin/maestro-alimentos/${IG}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ ig: IG }) },
  );
  return { status: res.status, json: await res.json() };
}

beforeAll(async () => {
  await runPendingMigrations(pool);
  // Baseline cero: el IG puede quedar de una corrida anterior y el primer caso afirma «1 aviso».
  await controlDb.delete(feedMasterNotices).where(eq(feedMasterNotices.masterId, IG));
  await controlDb.delete(feedMasterEdits).where(eq(feedMasterEdits.masterId, IG));
  await runWithFarmContext(DEFAULT_FARM_ID, async () =>
    db.delete(feedInventory).where(eq(feedInventory.standardCatalogId, IG)));
  await controlDb.execute(sql.raw(`INSERT INTO feed_master_items (id, "group", name, status, dry_matter_pct,
    source_url, composition_reviewed_at, field_sources)
    VALUES ('${IG}', 'Pruebas', 'Ingrediente de propagación', 'published', 88.00, 'fao.org/x', '2026-12-01',
            '{"dry_matter": "fao.org/x: Dry matter | % as fed | 88.0"}')
    ON CONFLICT (id) DO UPDATE SET dry_matter_pct = 88.00, status = 'published'`));
  invalidateFeedMasterCache();
});
```

Los tres casos, cada uno con su bodega sembrada antes del `PATCH`:

```ts
describe("propagación con doble candado", () => {
  it("celda declarada derivada y coincidente: se actualiza y hay un aviso", async () => {
    const id = await sembrarBodega({ derivedFromMaster: ["dryMatterPct"] }, "88.00");
    const res = await parchar({ patch: { dryMatterPct: "90.5" } });
    expect(res.status).toBe(200);
    expect(res.json.propagacion.propagadas).toBe(1);
    expect(Number((await leerBodega(id)).dryMatterPct)).toBeCloseTo(90.5, 2);
    expect(await contarAvisos()).toBe(1);
  });

  it("celda declarada pero con número distinto: intacta y sin aviso", async () => {
    const antes = await contarAvisos();
    const id = await sembrarBodega({ derivedFromMaster: ["dryMatterPct"] }, "85.00"); // el granjero midió
    const res = await parchar({ patch: { dryMatterPct: "91.0" } });
    expect(res.json.propagacion.propagadas).toBe(0);
    expect(Number((await leerBodega(id)).dryMatterPct)).toBeCloseTo(85.0, 2);
    expect(await contarAvisos()).toBe(antes);
  });

  it("bodega sin `derivedFromMaster`: intacta y sin aviso", async () => {
    const antes = await contarAvisos();
    const id = await sembrarBodega({}, "88.00");
    const res = await parchar({ patch: { dryMatterPct: "92.0" } });
    expect(res.json.propagacion.propagadas).toBe(0);
    expect(Number((await leerBodega(id)).dryMatterPct)).toBeCloseTo(88.0, 2);
    expect(await contarAvisos()).toBe(antes);
  });

  it("celda vacía en la bodega y vacía en el maestro: se propaga (es el caso de las tres celdas de §1)",
    async () => {
      // IG-117 tiene P disponible vacío en el maestro; una bodega derivada lo heredó vacío. Al curarlo, la
      // bodega debe recibir el número: no hay desvío que respetar. Sin esta fila, `round2(NaN) !== round2(NaN)`
      // descartaba el caso en silencio y la tarea 9 curaba el maestro sin que llegara a ninguna granja.
      const id = await sembrarBodega({ derivedFromMaster: ["availablePhosphorusDmPct"] }, null, {
        availablePhosphorusDmPct: null,
      });
      const antes = await contarAvisos();
      const res = await parchar({ patch: { availablePhosphorusDmPct: "0.35",
        fieldSources: { available_phosphorus: "fao.org/x: disponible | g/kg | 350" },
        sourceUrl: "fao.org/x", compositionReviewedAt: "2026-12-26" } });
      expect(res.status).toBe(200);
      expect(res.json.propagacion.propagadas).toBe(1);
      expect(Number((await leerBodega(id)).availablePhosphorusDmPct)).toBeCloseTo(0.35, 2);
      expect(await contarAvisos()).toBe(antes + 1);
    });

  it("reintentar no duplica avisos ni reescribe celdas", async () => {
    const id = await sembrarBodega({ derivedFromMaster: ["dryMatterPct"] }, "92.00");
    const res = await parchar({ patch: { dryMatterPct: "92.0" } }); // mismo valor → diff vacío
    expect(res.json.cambiadas).toEqual([]);
    expect(res.json.propagacion).toBeUndefined(); // sin cambio no hay nada que propagar
    const avisos = await contarAvisos();
    await parchar({ patch: { dryMatterPct: "93.0" } });
    await parchar({ patch: { dryMatterPct: "93.0" } }); // reintento del mismo cambio
    expect(await contarAvisos()).toBe(avisos + 1);
  });
});
```

y el contador, el `eq` y el arreglo:

```ts
import { eq, inArray } from "drizzle-orm";
import { feedMasterEdits, feedMasterNotices } from "@/db/schema";

async function contarAvisos(): Promise<number> {
  const res = await controlDb.execute(sql.raw(
    `SELECT count(*)::int AS n FROM feed_master_notices WHERE master_id = '${IG}'`,
  ));
  return Number((res as { rows: Array<{ n: number }> }).rows[0]?.n ?? 0);
}

afterAll(async () => {
  await runWithFarmContext(DEFAULT_FARM_ID, async () =>
    db.delete(feedInventory).where(inArray(feedInventory.id, ids)));
  await controlDb.delete(feedMasterNotices).where(eq(feedMasterNotices.masterId, IG));
  await controlDb.delete(feedMasterEdits).where(eq(feedMasterEdits.masterId, IG));
  await controlDb.execute(sql.raw(`DELETE FROM feed_master_items WHERE id = '${IG}'`));
  invalidateFeedMasterCache();
});
```

Las cuatro aserciones de «propagadas» dependen del valor previo de los avisos, así que `contarAvisos()` se
llama **antes** de cada `parchar` en los casos que esperan cero; el primer caso es el único que fija el
baseline en 1 porque corre antes que los demás (`sequence.concurrent: false` y un solo archivo → orden
determinista dentro del `describe`).

- [ ] **Step 3: Correr y confirmar el fallo** — FAIL: no existe el módulo, y `propagacion` no está en la
  respuesta.

- [ ] **Step 4: Implementar**

```ts
// src/lib/feeding/feed-master-propagation.ts
const DERIVABLES = new Set<string>(COLUMNAS_DERIVABLES_DEL_MAESTRO);

/**
 * Columna del maestro -> columna de bodega que ese mismo número alimenta. NO es identidad:
 * `crudeProteinDmPct` (maestro, base seca) alimenta `crudeProteinPct` (bodega, tal cual) a través de
 * `crudeProteinAsFedPct`, y `COLUMNAS_DERIVABLES_DEL_MAESTRO` está escrita con los nombres de **bodega**
 * (`standard-feed-catalog.ts:342`). Filtrar el diff del maestro contra ese set sin traducir descartaría en
 * silencio la proteína y aun así daría verde, porque la celda simplemente no se propaga.
 * `totalPhosphorusDmPct` y `fatDmPct` no tienen columna de bodega derivable: se quedan sin propagar a
 * propósito, no por olvido.
 */
const MAESTRO_A_BODEGA: Record<string, FeedDerivedColumn | undefined> = {
  dryMatterPct: "dryMatterPct",
  crudeProteinDmPct: "crudeProteinPct",
  energyKcalKgDm: "energyKcalKgDm",
  calciumDmPct: "calciumDmPct",
  availablePhosphorusDmPct: "availablePhosphorusDmPct",
  lysineDigDmPct: "lysineDigDmPct",
  metCysDigDmPct: "metCysDigDmPct",
  crudeFiberDmPct: "crudeFiberDmPct",
};

/** Vacío con vacío sí casa (la bodega nunca se desvió); vacío con número no. `round2` de la BD de A. */
function coincideConElMaestro(guardado: unknown, antes: number | null): boolean {
  const vacio = (x: unknown) => x === null || x === undefined || String(x).trim() === "";
  if (vacio(guardado) || antes === null) return vacio(guardado) && antes === null;
  const g = Number(guardado);
  return Number.isFinite(g) && round2(g) === round2(antes);
}

export async function propagarCambioAlMaestro(args: {
  ig: string;
  columnas: string[];
  itemAntes: StandardFeedItem;
  itemDespues: StandardFeedItem;
  retirado: boolean;
  noUsar: boolean;
}): Promise<ResultadoPropagacion> {
  // Cada entrada es (columna del maestro, columna de bodega que alimenta).
  const pares = args.columnas
    .map((c) => [c, MAESTRO_A_BODEGA[c]] as const)
    .filter((par): par is [string, FeedDerivedColumn] => par[1] !== undefined && DERIVABLES.has(par[1]));
  const salida: ResultadoPropagacion = { propagadas: 0, avisos: 0, fallidas: [] };
  if (pares.length === 0 && !args.retirado && !args.noUsar) return salida;

  // C-1 del plan: el rol de plataforma no tiene privilegios sobre feed_inventory, así que las granjas se
  // descubren por `farms` (control sí puede) y el trabajo por celda se hace como la granja, dentro de su
  // contexto RLS. La alternativa era dar lectura de plataforma a todo el inventario de todas las granjas.
  const granjas = await controlDb.execute(sql.raw("SELECT id FROM farms ORDER BY created_at"));
  const farmIds = (granjas as { rows: Array<{ id: string }> }).rows.map((r) => r.id);

  for (const farmId of farmIds) {
    try {
      const tocadas = await runWithFarmContext(farmId, async () =>
        db.transaction(async (tx) => {
          const bodegas = await tx.select().from(feedInventory)
            .where(eq(feedInventory.standardCatalogId, args.ig));
          const porColumna: Record<string, number> = {};
          for (const bodega of bodegas) {
            const declaradas = new Set<string>(leerCamposDerivados(bodega.nutritionProfile));
            const nuevo: Record<string, unknown> = {};
            for (const [maestro, bodegaCol] of pares) {
              if (!declaradas.has(bodegaCol)) continue;             // candado 1: sigue declarada derivada
              const antes = valorDelMaestroPara(bodegaCol, args.itemAntes);
              const despues = valorDelMaestroPara(bodegaCol, args.itemDespues);
              if (despues === null) continue;                       // sin dato nuevo no se borra un número
              const guardado = (bodega as unknown as Record<string, string | null>)[bodegaCol];
              if (!coincideConElMaestro(guardado, antes)) continue;  // candado 2: el número es suyo
              nuevo[bodegaCol] = despues.toFixed(2);
              porColumna[maestro] = (porColumna[maestro] ?? 0) + 1;
            }
            if (Object.keys(nuevo).length === 0) continue;
            await tx.update(feedInventory).set(nuevo).where(eq(feedInventory.id, bodega.id));
            salida.propagadas += Object.keys(nuevo).length;
          }
          return { bodegas: bodegas.length, porColumna };
        }));

      // Un aviso por (granja, columna cambiada): `feed_master_notices.column_name` es singular y el acuse
      // tiene que poder ser parcial. `bodegas_afectadas` es el conteo real de esta granja, medido acá.
      const avisos: Array<{ columna: string; antes: string; despues: string; n: number }> = [];
      for (const [maestro, n] of Object.entries(tocadas.porColumna)) {
        const bodegaCol = MAESTRO_A_BODEGA[maestro] as FeedDerivedColumn;
        avisos.push({
          columna: maestro,
          antes: String(valorDelMaestroPara(bodegaCol, args.itemAntes) ?? ""),
          despues: String(valorDelMaestroPara(bodegaCol, args.itemDespues) ?? ""),
          n,
        });
      }
      if (args.retirado || args.noUsar) {
        avisos.push({
          columna: args.retirado ? "status" : "sanitaryStatus",
          antes: args.retirado ? "published" : "",
          despues: args.retirado ? "retirada" : "NO USAR",
          n: tocadas.bodegas,
        });
      }
      for (const aviso of avisos) {
        // El aviso lo escribe la plataforma, no la granja: por eso `feed_master_notices` lleva la segunda
        // política USING (true) a nombre de gallinero_control_role (spec §3).
        await controlDb.insert(feedMasterNotices).values({
          farmId,
          masterId: args.ig,
          columnName: aviso.columna,
          valueBefore: aviso.antes,
          valueAfter: aviso.despues,
          bodegasAfectadas: aviso.n,
        });
        salida.avisos += 1;
      }
    } catch (error) {
      // Una granja que falla no detiene a las demás y no convierte en 500 lo que ya commiteó el maestro.
      salida.fallidas.push({ farmId, error: error instanceof Error ? error.message : String(error) });
    }
  }
  return salida;
}
```

- [ ] **Step 5: Ensamblar en el `PATCH`**

Después de `invalidateFeedMasterCache()`, y solo si `columnas.length > 0`:

```ts
  const antes = resultado.antes;              // fila leída antes del UPDATE (tarea 4 ya la devuelve)
  const despues = resultado.fila;
  const propagacion = await propagarCambioAlMaestro({
    ig,
    columnas: resultado.columnas,
    itemAntes: dbRowToStandardFeedItem(antes),
    itemDespues: dbRowToStandardFeedItem(despues),
    retirado: Boolean(resultado.columnas?.includes("status")) && despues.status === "retirada",
    noUsar: Boolean(resultado.columnas?.includes("sanitaryStatus")) && despues.sanitaryStatus === "NO USAR",
  });
```

y `propagacion` se añade al cuerpo de la respuesta. El spec §5 escribía `{ ok: true, propagadas: n, fallidas:
[…] }` en la raíz; acá va anidado porque la raíz ya reporta el resultado de la edición (`item`, `cambiadas`,
`historial`) y mezclar los dos planos haría que `propagadas` se leyera como «celdas cambiadas». La pantalla
pinta los dos números separados. La tarea 4 fija que `dbRowToStandardFeedItem` es la
traducción de fila a ítem; la propagación no usa el catálogo cacheado porque
`getFeedMasterSnapshot` filtra `status='published'` y una fila recién retirada es justamente la que hay que
saber propagar.

**Cuidado con `diffDeCeldas` si esta tarea lo llama directamente** (aparcados M-4 y M-5 de la revisión de la
tarea 4): una clave **presente con valor `undefined`** cuenta como «celda vaciada», y `FilaMaestro` es `Partial`,
así que difundir un objeto con claves opcionales en `undefined` le inventa historia a la fila. El patch de esta
tarea se arma con las claves que realmente se van a escribir, no con spreads condicionales.

- [ ] **Step 6: Romper el candado por mutación**

Tres roturas, cada una contra su caso:

- Quitar el candado 1 → el **tercer** test debe fallar (se estaría pisando una bodega que no declaró la columna como derivada).
- Quitar el candado 2 → el **segundo** test debe fallar (se estaría pisando el número midió el granjero).
- Sustituir `MAESTRO_A_BODEGA` por filtrar el diff directo contra `COLUMNAS_DERIVABLES_DEL_MAESTRO`: tiene que
  aparecer una diferencia medible. Si nada falla, el mapeo no estaba haciendo nada y hay que volver a medir
  qué nombre usa cada lado — es exactamente el error que este párrafo existe para atrapar.

Un test que sigue verde con su fix revertido no distingue: se reescribe o se reubica.

- [ ] **Step 7: Suite focal, contador y commit**

Run: `npx vitest run tests/feed-master-propagation.test.ts tests/feed-master-write-route.test.ts --pool=forks --maxWorkers=3 --reporter=dot`
Expected: PASS. `src/lib/prensa.ts:185` → `"179"` (la pantalla nueva de la tarea 5 mueve toda la cadena).

```bash
git add src/lib/feeding/feed-master-propagation.ts src/lib/feeding/standard-feed-catalog.ts \
  "src/app/api/superadmin/maestro-alimentos/[ig]/route.ts" tests/feed-master-propagation.test.ts src/lib/prensa.ts
git commit -m "feat(maestro): propagación a bodegas con doble candado y aviso por granja"
```

---

### Task 8: Avisos en `/inicio` con acuse, y anclas de interfaz

`/inicio` es `"use client"` y hoy no consulta la base de datos: todo le llega por `apiFetch`
(`src/app/(app)/inicio/page.tsx:218` contra `/api/dashboard`). El bloque nuevo sigue ese mismo régimen — no
se le añade acceso a BD a la página.

**Files:**
- Create: `src/app/api/superadmin/maestro-alimentos/avisos/route.ts` (lectura de avisos + acuse + medición de
  bodegas para el diálogo de baja; también `GET .../[ig]/historial`)
- Modify: `src/app/(app)/inicio/page.tsx` (bloque entre la sección de avisos prioritarios, ~L845, y «Paso 1:
  Tareas de hoy», ~L847)
- Modify: `src/lib/api-rbac.ts` (el prefijo ya cubierto por `startsWithPath` de la tarea 3)
- Test: `tests/feed-master-notices-ui.test.ts`

**Interfaces:**
- Consumes: `feedMasterNotices`, `feedInventory`, `feedMasterEdits`, `runWithFarmContext`, `db`.
- Produces: `GET /api/superadmin/maestro-alimentos/avisos?medir=<IG>` →
  `{ avisos: [...], medicion: { bodegas: number, granjas: number } }`;
  `POST /api/superadmin/maestro-alimentos/avisos` con `{ id }` → `{ ok: true }` (escribe `ack_at`);
  `GET /api/superadmin/maestro-alimentos/[ig]/historial` → `{ cambios: [...] }`.

- [ ] **Step 1: Ruta de avisos**

```ts
// src/app/api/superadmin/maestro-alimentos/avisos/route.ts
export const dynamic = "force-dynamic";

export const GET = withApiHandler(async (req: NextRequest) => {
  const medir = req.nextUrl.searchParams.get("medir");
  if (medir) {
    // Medición pedida ANTES de confirmar la baja (spec §6): contar tras retirar diría 0 y mentiría.
    const granjas = await controlDb.execute(sql.raw("SELECT id FROM farms"));
    const farmIds = (granjas as { rows: Array<{ id: string }> }).rows.map((r) => r.id);
    let bodegas = 0;
    let granjasTocadas = 0;
    for (const farmId of farmIds) {
      const n = await runWithFarmContext(farmId, async () =>
        (await db.execute(sql.raw(
          `SELECT count(*)::int AS n FROM feed_inventory WHERE standard_catalog_id = '${String(medir).replace(/'/g, "''")}'`,
        ))) as unknown as { rows: Array<{ n: number }> };
      const valor = Number(n.rows[0]?.n ?? 0);
      if (valor > 0) granjasTocadas += 1;
      bodegas += valor;
    }
    return NextResponse.json({ medicion: { bodegas, granjas: granjasTocadas } });
  }
  const avisos = await db.select().from(feedMasterNotices)
    .where(and(isNull(feedMasterNotices.ackAt)))
    .orderBy(desc(feedMasterNotices.createdAt))
    .limit(20);
  return NextResponse.json({ avisos });
});

export const POST = withApiHandler(async (req: NextRequest) => {
  const body = await safeParseJson(req);
  const id = String(body?.id ?? "");
  const [fila] = await db.update(feedMasterNotices)
    .set({ ackAt: new Date() })
    .where(and(eq(feedMasterNotices.id, id), isNull(feedMasterNotices.ackAt)))
    .returning({ id: feedMasterNotices.id });
  if (!fila) return NextResponse.json({ error: "Aviso no encontrado o ya acusado" }, { status: 404 });
  return NextResponse.json({ ok: true });
});
```

El `id` del `medir` va escapado porque la consulta es `sql.raw`; la alternativa es `db.execute(sql\`...\`)` con
parámetro y se prefiere esa si el ejecutor la deja igualmente legible — lo que **no** es negociable es
concatenar sin escapar. La lectura de avisos usa el pool de **granja** (`db`), no el de control: bajo RLS el
contexto de granja filtra por sí solo, y así el acuse lo escribe quien lo ve. El contexto no hay que
pedirlo en el handler: `withApiHandler` ya envuelve el cuerpo en `runWithFarmContext(sessionFarmId, …)`
(`src/lib/api-handler.ts:390`), y por eso el test de abajo siembra el aviso con `DEFAULT_FARM_ID`, que es
la granja que `tests/setup.ts` le pone a la sesión simulada.

- [ ] **Step 2: Prueba de conducta del acuse (BD real de CI)**

```ts
// tests/feed-master-notices-ui.test.ts
import fs from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";
import { NextRequest } from "next/server";
import { afterAll, describe, expect, it } from "vitest";
import { controlDb } from "@/db/control";
import { runPendingMigrations } from "@/db/migrate-prod";
import { pool, db } from "@/db";
import { DEFAULT_FARM_ID } from "@/db/tenant-context";
import { feedMasterNotices } from "@/db/schema";
import { GET as avisosGet, POST as avisosPost } from "@/app/api/superadmin/maestro-alimentos/avisos/route";

const leerFuente = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), "utf-8");

const request = (body: unknown) =>
  new NextRequest("http://localhost:3000/api/superadmin/maestro-alimentos/avisos", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

const sembrados: string[] = [];

/** Aviso escrito por la plataforma, con la segunda política de RLS ya probada por el grant de la tarea 2. */
async function insertarAvisoDePrueba() {
  const [fila] = await controlDb.insert(feedMasterNotices).values({
    farmId: DEFAULT_FARM_ID,
    masterId: "IG-951",
    columnName: "dryMatterPct",
    valueBefore: "88.00",
    valueAfter: "90.50",
    bodegasAfectadas: 1,
  }).returning({ id: feedMasterNotices.id });
  sembrados.push(fila.id);
  return fila;
}

async function verPendiente(id: string): Promise<boolean> {
  const res = await controlDb.execute(sql.raw(
    `SELECT ack_at IS NULL AS pendiente FROM feed_master_notices WHERE id = '${id}'`,
  ));
  return Boolean((res as { rows: Array<{ pendiente: boolean }> }).rows[0]?.pendiente);
}

afterAll(async () => {
  await controlDb.execute(sql.raw(`DELETE FROM feed_master_notices WHERE master_id = 'IG-951'`));
});

describe("aviso del maestro en /inicio", () => {
  it("el bloque existe, dice qué cambió y acusa recibo", () => {
    const inicio = leerFuente("src/app/(app)/inicio/page.tsx");
    expect(inicio).toMatch("El maestro de alimentos cambió");
    expect(inicio).toMatch('"Entendido"');
    expect(inicio).toMatch("/api/superadmin/maestro-alimentos/avisos");
    expect(inicio).toMatch(/ackAt|ack_at/);
  });

  it("la pantalla de curación dice el costo real antes de confirmar la baja", () => {
    const pantalla = leerFuente(
      "src/app/(app)/configuracion/maestro-alimentos/_components/MaestroAlimentosTable.tsx");
    expect(pantalla).toMatch("Baja lógica");
    expect(pantalla).toMatch("bodegas ligadas");
    expect(pantalla).toMatch("granjas");
    expect(pantalla, "el id no puede ser un campo editable en el alta").not.toMatch(/<Input[^>]*placeholder="IG-/);
  });

  it("el error de validación es estado de campo, no un toast", () => {
    const pantalla = leerFuente(
      "src/app/(app)/configuracion/maestro-alimentos/_components/MaestroAlimentosTable.tsx");
    expect(pantalla).toMatch(/role="alert"/);
    expect(pantalla).toMatch("Sin fuente no se guarda");
    expect(pantalla, "el repo no tiene primitiva de toast").not.toMatch(/\btoast\(/);
  });

  it("acusar dos veces no borra ni reescribe el aviso", async () => {
    const fila = await insertarAvisoDePrueba();
    expect((await avisosPost(request({ id: fila.id }))).status).toBe(200);
    expect((await avisosPost(request({ id: fila.id }))).status).toBe(404);
    expect(await verPendiente(fila.id)).toBe(false); // ack_at sigue puesto, la fila sigue existiendo
  });
});
```

- [ ] **Step 3: Bloque en `/inicio`**

Dentro del grupo de `useEffect` de carga (~L182), una fetch más con `cache: "no-store"`, y el bloque entre el
cierre de la sección ámbar (~L845) y «Paso 1: Tareas de hoy» (~L847). Visible solo si `avisos.length > 0`,
con `role="status"`, una línea por aviso («Maestro de alimentos: `dryMatterPct` de IG-### pasó de X a Y ·
N bodegas») y un botón `Entendido` por fila que hace `POST` y saca el aviso de la lista local. Si la fetch
falla, el bloque no aparece: un aviso que no llega es peor que un aviso silencioso en una pantalla de
arranque, y un error de red no puede tapar el día de la granja.

- [ ] **Step 4: Verificar, contador y commit**

Run: `npx vitest run tests/feed-master-notices-ui.test.ts tests/navigation-coverage.test.ts --pool=forks --maxWorkers=3 --reporter=dot`
Expected: PASS. `src/lib/prensa.ts:185` → `"180"` — la cadena del plan es 174 → 175 (vocab, T1) → 176
(write-route, T3) → 177 (pantalla, T5) → 178 (no-embedded, T6) → 179 (propagation, T7) → 180 (notices-ui,
T8): seis archivos nuevos en total. Medir con `ls tests/*.test.ts | wc -l` y escribir el valor medido, no el
calculado.

```bash
git add src/app/api/superadmin/maestro-alimentos/avisos/route.ts "src/app/(app)/inicio/page.tsx" \
  tests/feed-master-notices-ui.test.ts src/lib/prensa.ts
git commit -m "feat(maestro): aviso de cambios del maestro en /inicio con acuse y costo medido"
```

---

### Task 9: Las tres celdas, CHANGELOG y cierre

El spec §9 pide curar **desde la propia UI** las tres celdas que sostienen el techo del sub-proyecto B: `%MS`
de IG-114, `%MS` de IG-117 y `P disponible` de IG-117. La pantalla no se puede ejercitar en navegador
(arnés e2e inoperante, sin credenciales de demo en BD alcanzable: restricción declarada en el spec §8 y en
`plan-formulador-dietas-a-rulings.md`).

**Ruling (se escribe en el reporte de cierre, no se esconde):** la curación se hace llamando al `PATCH` que
la pantalla llama, con el mismo cuerpo y las mismas validaciones, y queda consignado que **no** se probó el
camino visual. Lo que se prueba es que el dato entró por la puerta de escritura centralizada y dejó su fila
en `feed_master_edits`, que es la promesa funcional del sub-proyecto; la promesa visual sigue pendiente y se
declara como tal.

**Files:**
- Modify: `CHANGELOG.md`
- Modify: `src/lib/novedades.ts` (solo si la novedad corresponde a algo desplegado; spec §10)
- Modify: `docs/plan-formulador-dietas-b0-maestro-bd.md` (nota al §5.1, §4 y §3 apuntando a C-1/C-2/C-3)
- Test: sin archivos nuevos

- [ ] **Step 1: Medir el estado de las tres celdas antes de tocar nada**

```bash
export CI="postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci"
psql "$CI" -Atc "select id, name, dry_matter_pct, available_phosphorus_dm_pct, source_url,
  composition_reviewed_at, field_sources from feed_master_items where id in ('IG-114','IG-117')"
```

- [ ] **Step 2: Conseguir la fuente, no el número**

Abrir con `WebFetch` la ficha específica de cada ingrediente en la fuente que ya cita la fila vecina del mismo
padre. Regla heredada (A-10): si la página específica no abre o no publica ese valor, **no se afirma**; la
celda queda vacía y se consigna en el cierre. Ningún valor se approxima ni se deduce de un promedio.

- [ ] **Step 3: Curar por la ruta de escritura**

Con el servidor de desarrollo contra `gallinero_ci`, tres llamadas `PATCH` (una por celda), cada una con su
`expectedUpdatedAt` leído del `GET` de la ruta (no omitiendo el campo: la curación tiene que exercitar el
mismo camino que la pantalla) y su `patch` de tres piezas juntas — la columna nutricional, `fieldSources[clave]` con la cita textual medida y
`sourceUrl` + `compositionReviewedAt` reales. Después de cada llamada, verificar:

```bash
psql "$CI" -Atc "select column_name, value_before, value_after, source_cited from feed_master_edits
  where master_id in ('IG-114','IG-117') order by created_at"
psql "$CI" -Atc "select id, dry_matter_pct, available_phosphorus_dm_pct from feed_master_items
  where id in ('IG-114','IG-117')"
```

Expected: tres filas de historia con `source_cited` no vacío y las tres celdas con valor. Si el `PATCH`
responde 400 por fuente, la regla funcionó: se completa la cita, no se retira la regla.

- [ ] **Step 4: Documentar**

`CHANGELOG.md`: entrada con fecha, qué se centralizó, qué es `retirada`, que la propagación estrena sin filas
vivas que tocar —medido el 2026-12-26 en solo-lectura sobre `el_gallinero`: 37 bodegas ligadas al maestro
(`standard_catalog_id` puesto) y 0 con la marca `nutrition_profile ? 'derivedFromMaster'`; no «37 bodegas sin
procedencia»— y que las bodegas creadas antes de la marca no se reatribuyen.
`src/lib/novedades.ts`: solo lo efectivamente desplegado. El spec §10 pide que el redado del aviso llegue a
prensa/novedades; si B0 no está desplegado, no se publica como novedad.

- [ ] **Step 5: Actualizar el spec con las tres correcciones**

En `docs/plan-formulador-dietas-b0-maestro-bd.md`: §5.1 lleva la nota de C-1 (el pool de control no puede leer
`feed_inventory`, se descubre por `farms`), §4 la de C-2 (registro obligatorio en `api-rbac.ts`), §3 la de C-3
(ningún grant de escritura del tenant sobre `feed_master_edits`, por el pin de
`reference-catalog-privileges:113-128`). Un spec que miente es peor que un spec incompleto.

- [ ] **Step 6: Suite completa (primera de las dos permitidas)**

```bash
DATABASE_URL="postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci" \
  DEMO_ADMIN_PASSWORD=ci_local_test_only_12345 \
  npx vitest run --pool=forks --reporter=dot
```

Expected: 0 fallos. Reportar conteos reales de archivos y tests, y distinguir implementado / parcial /
diferido. Lo diferido queda escrito, no callado: `h2 → h4` del schema, el prefijo `useId()`, la FK sobre
`feed_inventory.standard_catalog_id`, el `collation` de `el_gallinero`, y la verificación en navegador.

- [ ] **Step 7: Commit de cierre**

```bash
git add CHANGELOG.md docs/plan-formulador-dietas-b0-maestro-bd.md db/seed/feed-master-canonical.sql
git commit -m "docs(maestro): B0 cerrado, curación de las tres celdas y spec corregido con las tres notas"
```

---

## Criterios de cierre de B0

1. El maestro se cura de punta a punta sin abrir un archivo de git: alta, edición por celda, baja lógica.
2. Cada cambio de celda deja una fila en `feed_master_edits` con antes, después, quién y con qué cita.
3. La propagación está probada con fixture propio y su doble candado roto por mutación; está consignado que
   sobre la granja real hoy no tocaría ninguna fila.
4. El CSV es semilla congelada, el cargador aborta sobre tabla llena, `apply-feed-master-curation.ts` no
   existe y el guard `feed-master-no-embedded` está verde.
5. `npx tsc --noEmit` y `npx eslint` en 0; suite completa verde; contador de prensa igual al recuento en
   disco; `navigation-coverage` verde con la ruta nueva registrada.
6. Las tres celdas de §1 tienen valor, fuente y fila de historia — o el cierre dice por qué no.
7. Declarado, no afirmado: qué se vio en navegador y qué no.

## Riesgos que este plan no elimina

- Una escritura de plataforma modifica datos de granja desde ahora. Los dos candados son el límite; aflojarlos
  es un daño de confianza, no un bug.
- La propagación estrena sin datos vivos: camino probado, no ejercitado.
- Las 12 filas de concentrado comercial son ahora editables por pantalla, con la regla de fuente como freno y
  ese freno accesible desde la misma pantalla.
- `feed_inventory.standard_catalog_id` sigue sin FK: una fila retirada deja vínculos vivos a propósito.
- Los 400 de la regla de fuente dependen del mapeo `CLAVE_DE_FUENTE`; si mañana alguien cura con otra clave en
  `field_sources`, la regla no la ve y la celda queda sin documento. El guard vive en ese mapeo, no en la BD.
