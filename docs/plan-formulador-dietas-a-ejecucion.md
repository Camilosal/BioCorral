# Enriquecimiento y agrupación del catálogo de alimentos (sub-proyecto A) — plan de ejecución

> **Para los trabajadores del agente:** REQUIRED SUB-SKILL: use `superpowers:subagent-driven-development`
> (recomendado) o `superpowers:executing-plans` para implementar este plan tarea por tarea. Los pasos
> usan sintaxis de checkbox (`- [ ]`) para seguimiento.

**Estado: ejecutado y cerrado** (31 commits, `0b5dd99` a `9e2148a`). Los checkboxes de este archivo no se
fueron marcando: el seguimiento por task y tanda de revisión vive en el ledger local
`.superpowers/sdd/plan-formulador-dietas-a-ejecucion/progress.md`, y las decisiones que este plan no tomaba,
junto con lo que quedó sin verificar, están en [`plan-formulador-dietas-a-rulings.md`](plan-formulador-dietas-a-rulings.md).

**Meta:** convertir las 126 filas del maestro de alimentos en un catálogo agrupado por alimento y estado,
con composición nutricional respaldada por fuente consultada y veredicto por campo, para que el formulador
de dietas (sub-proyecto B) tenga sobre qué afirmar.

**Arquitectura:** una migración (`drizzle/0060`) añade nueve columnas a `public.feed_master_items` — cinco
de agrupación (`base_label`, `fraction`, `state`, `row_role`, `state_note`) y cuatro de procedencia
(`composition_reviewed_at`, `published_range`, `field_verdict`, `field_sources`). La curación vive en
`docs/Catalogos/Catalogo Alimentos.csv`, se carga a una BD de trabajo con `scripts/load-feed-master-csv.ts`,
y el dump canónico `db/seed/feed-master-canonical.sql` se regenera con
`scripts/generate-reference-catalog-dumps.ts`. Un instrumento nuevo (`scripts/apply-feed-master-curation.ts`)
escribe las celdas curadas en el CSV sin romper su codificación latin-1/cp1252. **[Retirado el 2026-12-26 por
B0: la curación vive en la base de datos y se edita en `/configuracion/maestro-alimentos`; ver
`docs/plan-formulador-dietas-b0-maestro-bd.md` §7.]** La interfaz agrupa por
alimento padre y estado usando un módulo puro nuevo (`src/lib/feeding/feed-catalog-grouping.ts`).

**Stack:** PostgreSQL + drizzle (migraciones numeradas en `drizzle/`), TypeScript, `tsx` para scripts,
Vitest para contratos, Playwright (skill local) para la verificación de interfaz. Sin dependencias nuevas.

**Spec:** `docs/plan-formulador-dietas-a-catalogo.md` — el plan argumenta desde el spec; quien ejecuta lee
los dos.

## Global Constraints

Valores literales del spec. Todas las tareas los incluyen implícitamente.

- Los 126 ids `IG-###` no cambian. Ninguna fila se borra ni se fusiona: `feed_inventory.standard_catalog_id`
  los referencia y borrar una fila rompe referencias y borra historial.
- El CSV sigue en **latin-1 con bytes cp1252 en el rango C1** y sigue teniendo **1 header + 126 filas**.
- Todos los valores nutricionales en **base materia seca**, como hoy.
- Conversión explícita cuando la fuente da MJ: **`kcal = MJ × 238.846`**, y la nota registra el factor.
- **Cero valores de memoria:** ningún número entra sin haberlo leído de la fuente en la misma sesión de
  trabajo. Este plan no contiene valores nutricionales nuevos; los que aparecen son los que ya están
  publicados en el repo y sirven de ejemplo de formato.
- **Prohibido interpolar:** no se completa un hueco con el valor de un alimento parecido (maíz amarillo vs
  blanco, BSF integral vs desgrasada).
- Vocabularios cerrados:
  - `fraction` ∈ {grano, plántula, harina, torta, salvado, semilla, raíz, tubérculo, rizoma, cormo, hoja,
    tallo, larva, prepupa, lombriz, pulpa, fruto} (o vacío si la fila no tiene fracción).
  - `state` ∈ {fresco, seco, molido, partido, germinado, cocido, crudo, deshidratado, desgrasado, integral,
    pelado, tratado, sin_tratar, hidropónico, ensilado, peletizado} (o vacío).
  - `row_role` ∈ {alimento, condicion, referencia}. `NOT NULL DEFAULT 'alimento'`.
- Los **12 concentrados comerciales** (IG-001 a IG-005, IG-120 a IG-126) cierran con veredicto
  `no_generalizable` y su razón escrita. Su `base_label` es el propio producto (*Concentrado ponedoras*),
  no «Balanceado».
- BD de trabajo: **`el_gallinero_test`**, nunca `el_gallinero`. El loader ya aborta si `DATABASE_URL`
  termina en `/el_gallinero`; no relajar esa guarda.
- `npx tsc --noEmit` en cero al cerrar cada tarea.
- Suite completa: **máximo dos corridas por ejecución** (`npx vitest run --pool=forks --maxWorkers=2`,
  ~14 min). Un rojo conocido por contienda (deadlock 40P01, `Hook timed out` en `afterAll`) se re-corre
  aislado con `--maxWorkers=1` antes de clasificarlo.
- Stage solo por rutas explícitas. **Nunca `git add -A`.** No stagear `AGENTS.md` ni `next-env.d.ts` (los
  ensucia `next dev`), ni `backups/`.
- El plan termina en **commits locales**: sin push, sin PR, sin merge remoto, sin deploy.

### Comando de test focal (todas las tareas)

```bash
DATABASE_URL=postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci \
DEMO_ADMIN_PASSWORD=ci_local_test_only_12345 \
npx vitest run tests/<archivo>.test.ts --reporter=dot
```

### Comando de carga y regeneración del dump (tareas de curaduría)

```bash
export DATABASE_URL=$(grep '^DATABASE_URL=' .env.local | cut -d= -f2- | sed 's|/el_gallinero$|/el_gallinero_test|')
NODE_ENV=test npx tsx src/db/migrate-prod.ts          # prerequisito: 0060 aplicada en la BD de trabajo
NODE_ENV=test npx tsx scripts/seed-reference-catalogs.ts  # solo si la tabla está vacía (hace early-return si tiene filas)
NODE_ENV=test npx tsx scripts/load-feed-master-csv.ts
DATABASE_URL="$DATABASE_URL" npx tsx scripts/generate-reference-catalog-dumps.ts
```

Los dos primeros comandos son **prerrequisitos que las Tareas 1 y 3 no dejaban escritos**: sin 0060 aplicada
en `el_gallinero_test` el cargador falla al insertar columnas que no existen. Ninguno de los dos lleva candado
de producción propio —el loader sí lo tiene—, así que la `DATABASE_URL` exportada es la única defensa:
verificar que termina en `el_gallinero_test` antes de correrlos.

**Orden obligatorio en las oleadas (9, 10, 11):** `TRUNCATE` → `load-feed-master-csv` → generador de dumps.
El semillero **nunca** va después de un `TRUNCATE`: inserta las 126 filas del dump canónico, que es el estado
del commit anterior, y como el cargador es `ON CONFLICT (id) DO NOTHING` insertaría **cero** filas. El
resultado sería un dump regenerado desde datos viejos, es decir, la curación de la oleada perdida sin ruido.

El loader es `ON CONFLICT (id) DO NOTHING`: **no actualiza filas existentes**. Antes de recargar un CSV ya
curado hay que vaciar la tabla en la BD de trabajo, con copia de seguridad previa (ver Task 9, Step 2).

## Estructura de archivos

| Archivo | Responsabilidad | Tarea |
|---|---|---|
| `drizzle/0060_feed_master_grouping_and_provenance.sql` | Las nueve columnas, el CHECK de `row_role`, el índice por `base_label` | 1 |
| `src/db/schema.ts` (`feedMasterItems`, :2012-2046) | Definición drizzle de la tabla | 1 |
| `src/db/migrate-prod.ts` (:54 constante, :126 lista) | Registro de la migración en `ORDERED_MIGRATION_SCRIPTS` | 1 |
| `tests/feed-composition-provenance.test.ts` | Contrato de honestidad: columnas y CHECK, procedencia por campo, roles no seleccionables, pin de los 12 balanceados, catálogo completo, piso de cobertura | 1, 9, 10, 11, 12 |
| `src/lib/feeding/feed-master-csv.ts` | Módulo puro del CSV: cp1252, parseo, cirugía por campo, adición de columnas | 2 |
| `scripts/apply-feed-master-curation.ts` | CLI de curación: `--add-columns` y `--patch <json>` | 2 |
| `tests/feed-master-csv.test.ts` | El módulo puro: round-trip de codificación, parcheo que no toca celdas ajenas, forma del CSV real | 2 |
| `scripts/load-feed-master-csv.ts` | Mapeo CSV → `feed_master_items`; importa el módulo puro y valida los vocabularios cerrados | 2, 3 |
| `docs/Catalogos/Catalogo Alimentos.csv` | Superficie de curación: 41 columnas, 126 filas | 3, 9, 10, 11 |
| `src/lib/feeding/standard-feed-catalog.ts` (`RawStandardFeedEntry`, :17-55) | Los campos nuevos en el tipo del dominio | 4 |
| `src/lib/feeding/feed-master-repository.ts` (`dbRowToRawEntry`, :54-91) | Fila DB → entrada del dominio | 4 |
| `src/lib/feeding/feed-catalog-grouping.ts` | Módulo puro: agrupar por base y estado, decidir si una fila es seleccionable, describir la procedencia de un valor | 5 |
| `tests/feed-catalog-grouping.test.ts` | Los contratos del módulo puro | 5 |
| `src/components/feeding/FeedSearchPicker.tsx` (:127 `results`, :189 `<select>`, :297 lista del modal) | Agrupa por alimento y estado, no ofrece `condicion`/`referencia` | 6 |
| `src/components/feeding/FeedFichaModal.tsx` (:130 `std`, :332-359 métricas) | Bloque *Alimento y estado* y bloque *De dónde sale cada valor* | 7 |
| `tests/feed-catalog-agrupacion-ui.test.ts` | Contrato de fuente de las tres pantallas (convención del repo: sin jsdom) | 6, 7, 8 |
| `src/app/(app)/produccion/_components/AlimentacionTab.tsx` (:582-590, :2188-2350) | La única pantalla que lista el maestro: grid agrupado y cabecera que cuenta alimentos | 8 |
| `CHANGELOG.md`, `docs/plan-contenido-biocorral.md` | Propagación a granjas consignada; cobertura por campo antes/después | 12 |

`src/components/QuickCaptureModal.tsx` (:1984, :2881), `AlimentacionInventoryClient.tsx` (:82) y `almacen/page.tsx` (:122) **no se modifican**: los dos primeros montan el picker y la ficha, así que heredan las Tareas 6 y 7, y los otros dos solo consultan el maestro por la miniatura. La medición está en la Tarea 8.

---

### Task 1: Migración 0060, columnas en el schema y registro

**Files:**
- Create: `drizzle/0060_feed_master_grouping_and_provenance.sql`
- Modify: `src/db/schema.ts:2012-2046` (tabla `feedMasterItems`)
- Modify: `src/db/migrate-prod.ts:54` (constante) y `:126` (lista `ORDERED_MIGRATION_SCRIPTS`)
- Test: `tests/feed-composition-provenance.test.ts` (nuevo)

**Interfaces:**
- Consume: nada (primera tarea).
- Produce: en `public.feed_master_items` las columnas `base_label varchar(120)`, `fraction varchar(60)`,
  `state varchar(60)`, `row_role varchar(24) NOT NULL DEFAULT 'alimento'`, `state_note text`,
  `composition_reviewed_at date`, `published_range text`, `field_verdict text`, `field_sources jsonb`;
  la restricción `feed_master_items_row_role_chk`; el índice `feed_master_items_base_label_idx`. En drizzle,
  los campos `baseLabel`, `fraction`, `state`, `rowRole`, `stateNote`, `compositionReviewedAt`,
  `publishedRange`, `fieldVerdict`, `fieldSources`.

- [ ] **Step 1: Escribir el test que falla**

Crear `tests/feed-composition-provenance.test.ts`:

```ts
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { pool } from "@/db";
import { controlDb } from "@/db/control";
import { runPendingMigrations } from "@/db/migrate-prod";
import { feedMasterItems } from "@/db/schema";

describe("Procedencia y agrupación del maestro de alimentos", () => {
  beforeAll(async () => {
    await runPendingMigrations(pool);
  });

  afterAll(async () => {
    // Convención de reference-catalog-migrations.test.ts: la limpieza de fixtures
    // va en afterAll, no inline, para que un fallo a mitad de aserciones no deje residuos.
    await controlDb.execute(sql.raw(`DELETE FROM feed_master_items WHERE id = 'IG-901'`));
  });

  it("expone las columnas de agrupación y procedencia con sus valores por defecto", async () => {
    await controlDb.execute(
      sql.raw(
        `INSERT INTO feed_master_items (id, "group", name, sanitary_status, target_species_json, regional_names_json, status)
         VALUES ('IG-901', 'Balanceados', 'Fixture de columnas nuevas', 'CONDICIONAL', '[]'::jsonb, '[]'::jsonb, 'published')
         ON CONFLICT (id) DO NOTHING`,
      ),
    );
    const rows = await controlDb
      .select()
      .from(feedMasterItems)
      .where(eq(feedMasterItems.id, "IG-901"));
    expect(rows).toHaveLength(1);
    expect(rows[0].rowRole).toBe("alimento");
    expect(rows[0].baseLabel).toBeNull();
    expect(rows[0].fraction).toBeNull();
    expect(rows[0].state).toBeNull();
    expect(rows[0].stateNote).toBeNull();
    expect(rows[0].compositionReviewedAt).toBeNull();
    expect(rows[0].publishedRange).toBeNull();
    expect(rows[0].fieldVerdict).toBeNull();
    expect(rows[0].fieldSources).toBeNull();
  });

  it("rechaza un rol de fila fuera del vocabulario cerrado", async () => {
    await expect(
      controlDb.execute(
        sql.raw(
          `INSERT INTO feed_master_items (id, "group", name, row_role, target_species_json, regional_names_json, status)
           VALUES ('IG-901', 'Balanceados', 'Rol inválido', 'ingrediente', '[]'::jsonb, '[]'::jsonb, 'published')`,
        ),
      ),
    ).rejects.toThrow(/feed_master_items_row_role_chk/);
  });

  it("indexa base_label para la agrupación del selector", async () => {
    const indexes = await controlDb.execute(
      sql.raw(
        `SELECT indexname FROM pg_indexes WHERE tablename = 'feed_master_items' AND indexname = 'feed_master_items_base_label_idx'`,
      ),
    );
    expect(indexes.rows).toHaveLength(1);
  });
});
```

- [ ] **Step 2: Correr el test y verificar que falla**

Run:

```bash
DATABASE_URL=postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci \
DEMO_ADMIN_PASSWORD=ci_local_test_only_12345 \
npx vitest run tests/feed-composition-provenance.test.ts --reporter=dot
```

Expected: FAIL. El primer test falla en compilación/ejecución porque `rowRole` no existe en el tipo
(`Property 'rowRole' does not exist on type ...`). Si TypeScript no llega a fallar, la inserción del
fixture falla con `column "row_role" does not exist`.

- [ ] **Step 3: Escribir la migración**

Crear `drizzle/0060_feed_master_grouping_and_provenance.sql`:

```sql
-- drizzle/0060_feed_master_grouping_and_provenance.sql
-- Agrupación y procedencia del maestro de alimentos (sub-proyecto A de
-- docs/plan-formulador-dietas-a-catalogo.md). Las 126 filas son 85 bases distintas:
-- el alimento padre, la fracción y el estado pasan a columnas de la misma tabla
-- porque feed_inventory.standard_catalog_id ya referencia los IG-### y una tabla
-- padre con FK exigiría relleno retrospectivo, cambios en builders, ficha, API y
-- tests antes de aportar un solo dato nutricional.
-- Ningún id cambia y ninguna fila se borra: lo que hoy es una advertencia pegada a
-- un estado deja de ofrecerse como alimento con row_role = 'condicion', pero sigue
-- existiendo como fila y como nota del padre.
-- Sin cambio de privilegios: el candado de 0057 es a nivel de tabla, no de columna,
-- así que no aplica el orden GRANT-antes-del-REVOKE de 0058.
--> statement-breakpoint
ALTER TABLE public.feed_master_items
  ADD COLUMN IF NOT EXISTS base_label varchar(120),
  ADD COLUMN IF NOT EXISTS fraction varchar(60),
  ADD COLUMN IF NOT EXISTS state varchar(60),
  ADD COLUMN IF NOT EXISTS row_role varchar(24) NOT NULL DEFAULT 'alimento',
  ADD COLUMN IF NOT EXISTS state_note text,
  ADD COLUMN IF NOT EXISTS composition_reviewed_at date,
  ADD COLUMN IF NOT EXISTS published_range text,
  ADD COLUMN IF NOT EXISTS field_verdict text,
  ADD COLUMN IF NOT EXISTS field_sources jsonb;
--> statement-breakpoint
-- ADD CONSTRAINT no admite IF NOT EXISTS: el bloque DO hace la migración
-- re-ejecutable, que es la convención de los archivos 0001, 0014 y 0019.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'feed_master_items_row_role_chk'
  ) THEN
    ALTER TABLE public.feed_master_items
      ADD CONSTRAINT feed_master_items_row_role_chk
      CHECK (row_role IN ('alimento', 'condicion', 'referencia'));
  END IF;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS feed_master_items_base_label_idx
  ON public.feed_master_items (base_label);
```

- [ ] **Step 4: Añadir las columnas al schema drizzle**

En `src/db/schema.ts`, dentro de `export const feedMasterItems = pgTable("feed_master_items", { ... })`,
inmediatamente después de la línea `crudeFiberDmPct: numeric("crude_fiber_dm_pct"),`:

```ts
  // Agrupación (sub-proyecto A): las 126 filas son 85 bases distintas. Estas
  // columnas son derivadas del dato curado en docs/Catalogos/Catalogo Alimentos.csv,
  // no una normalización: feed_inventory.standard_catalog_id referencia los IG-###.
  baseLabel: varchar("base_label", { length: 120 }),
  fraction: varchar("fraction", { length: 60 }),
  state: varchar("state", { length: 60 }),
  rowRole: varchar("row_role", { length: 24 }).notNull().default("alimento"),
  stateNote: text("state_note"),
  // Procedencia por campo: qué se consultó, cuándo, y con qué veredicto.
  compositionReviewedAt: date("composition_reviewed_at"),
  publishedRange: text("published_range"),
  fieldVerdict: text("field_verdict"),
  fieldSources: jsonb("field_sources").$type<Record<string, string>>(),
```

`date`, `varchar`, `text` y `jsonb` ya están importados en `src/db/schema.ts:1-21`; no añadir imports.

- [ ] **Step 5: Registrar la migración**

En `src/db/migrate-prod.ts`, después de la línea 54
(`export const FINANCE_QUICK_CAPTURE_FAMILY_MIGRATION_FILE = "drizzle/0059_finance_quick_capture_family.sql";`):

```ts
export const FEED_MASTER_GROUPING_PROVENANCE_MIGRATION_FILE = "drizzle/0060_feed_master_grouping_and_provenance.sql";
```

Y en el array `ORDERED_MIGRATION_SCRIPTS`, después de la entrada
`FINANCE_QUICK_CAPTURE_FAMILY_MIGRATION_FILE,` (línea 126):

```ts
  FEED_MASTER_GROUPING_PROVENANCE_MIGRATION_FILE,
```

- [ ] **Step 6: Correr el test y verificar que pasa**

Run: el mismo comando del Step 2.
Expected: PASS, 3 pruebas verdes.

- [ ] **Step 7: Verificar que las migraciones y los privilegios siguen verdes**

Run:

```bash
DATABASE_URL=postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci \
DEMO_ADMIN_PASSWORD=ci_local_test_only_12345 \
npx vitest run tests/reference-catalog-migrations.test.ts tests/reference-catalog-privileges.test.ts --reporter=dot
```

Expected: PASS. El round-trip de `feed_master_items` con el fixture `IG-900`
(`tests/reference-catalog-migrations.test.ts:165`) no lista las columnas nuevas, así que sigue insertando
sin ellas y `row_role` toma su default.

- [ ] **Step 8: `tsc` en cero**

Run: `npx tsc --noEmit`
Expected: sin salida.

- [ ] **Step 9: Commit**

```bash
git add drizzle/0060_feed_master_grouping_and_provenance.sql src/db/schema.ts src/db/migrate-prod.ts tests/feed-composition-provenance.test.ts
git commit -m "$(cat <<'EOF'
feat(nutricion): columnas de agrupación y procedencia en el maestro de alimentos

Las 126 filas del maestro son 85 bases distintas desdobladas por fracción y
estado, y ninguna composición dice de dónde salió ni cuándo se consultó. La
migración 0060 añade las cinco columnas de agrupación y las cuatro de
procedencia sobre la misma tabla: feed_inventory.standard_catalog_id ya
referencia los IG-###, así que una tabla padre con FK exigiría relleno
retrospectivo antes de aportar un solo dato nutricional.

Ningún id cambia y ninguna fila se borra. Las advertencias pegadas a un estado
(papa verde, yuca sin tratar, soya cruda) pasan a row_role = 'condicion' y dejan
de ofrecerse como alimento sin perder su fila ni su historial.
EOF
)"
```

### Task 2: Instrumento de curación del CSV (módulo puro + CLI)

Las tres oleadas de curaduría escriben cientos de celdas en un CSV latin-1 con terminadores CRLF y
comillado mixto (medido: 127 líneas, 32 campos por línea, 2 108 campos comillados y 1 956 desnudos).
Reescribir el archivo completo con un serializador propio cambiaría el estilo de cada celda ajena y
haría el diff ilegible. El instrumento hace **cirugía por campo**: conserva el texto crudo de todo campo
que no se parcha y solo reescribe los que el parche nombra.

**Files:**
- Create: `src/lib/feeding/feed-master-csv.ts`
- Create: `scripts/apply-feed-master-curation.ts`
- Modify: `scripts/load-feed-master-csv.ts` (borra sus copias locales de `CP1252_C1`, `decodeCsvBuffer` y
  `parseCsv` —líneas 92 a 149— y las importa del módulo nuevo)
- Test: `tests/feed-master-csv.test.ts` (nuevo)

**Interfaces:**
- Consume: nada del Task 1 (opera sobre el CSV, no sobre la BD).
- Produce (todo exportado desde `src/lib/feeding/feed-master-csv.ts`):
  - `decodeCsvBuffer(buffer: Buffer): string`
  - `encodeCsvText(text: string): Buffer`
  - `parseCsv(text: string): string[][]`
  - `interface CsvField { raw: string; value: string }`
  - `splitCsvLine(line: string): CsvField[]`
  - `quoteCsvValue(value: string): string`
  - `interface CsvColumnSpec { label: string; defaultValue: string | null; quoted: boolean }`
  - `addCsvColumns(text: string, specs: readonly CsvColumnSpec[]): string`
  - `interface CurationPatchRow { id: string; set: Record<string, string> }`
  - `applyCurationPatch(text: string, patch: readonly CurationPatchRow[]): string`
  - `assertCsvShape(text: string, expectedRowCount: number): string[]` (devuelve los 126 ids en orden)
- Produce (CLI): `npx tsx scripts/apply-feed-master-curation.ts --add-columns | --patch <archivo.json>`.

- [ ] **Step 1: Escribir el test que falla**

Crear `tests/feed-master-csv.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  addCsvColumns,
  applyCurationPatch,
  assertCsvShape,
  decodeCsvBuffer,
  encodeCsvText,
  parseCsv,
  quoteCsvValue,
  splitCsvLine,
} from "@/lib/feeding/feed-master-csv";

const CSV_REAL = path.join(process.cwd(), "docs/Catalogos/Catalogo Alimentos.csv");

/** Fixture con la forma real del archivo: CRLF, comillado mixto, coma decimal. */
const FIXTURE = [
  '"ID","Grupo","MS %","Fecha revisión"',
  '"IG-015","Cereales y semillas","86,30",2026-11-22',
  '"IG-027","Cereales y semillas","",2026-11-22',
].join("\r\n") + "\r\n";

describe("Instrumento de curación del CSV del maestro de alimentos", () => {
  it("divide una línea conservando el texto crudo de cada campo", () => {
    const fields = splitCsvLine('"IG-015","Cereales y semillas","86,30",2026-11-22');
    expect(fields.map((f) => f.value)).toEqual(["IG-015", "Cereales y semillas", "86,30", "2026-11-22"]);
    expect(fields.map((f) => f.raw)).toEqual([
      '"IG-015"',
      '"Cereales y semillas"',
      '"86,30"',
      "2026-11-22",
    ]);
  });

  it("el parcheo reescribe solo las celdas nombradas y deja el resto byte a byte", () => {
    const parcheado = applyCurationPatch(FIXTURE, [
      { id: "IG-015", set: { "MS %": "86.3", "Grupo": "Cereales y semillas" } },
    ]);
    const lineas = parcheado.split("\r\n");
    expect(lineas[0]).toBe('"ID","Grupo","MS %","Fecha revisión"');
    expect(lineas[1]).toBe('"IG-015","Cereales y semillas","86.3",2026-11-22');
    // La fila no parchada queda intacta, incluidos su campo vacío y su fecha desnuda.
    expect(lineas[2]).toBe('"IG-027","Cereales y semillas","",2026-11-22');
  });

  it("rechaza un id desconocido y una columna inexistente en vez de escribir de más", () => {
    expect(() => applyCurationPatch(FIXTURE, [{ id: "IG-999", set: { "MS %": "1" } }])).toThrow(/IG-999/);
    expect(() => applyCurationPatch(FIXTURE, [{ id: "IG-015", set: { "MS": "1" } }])).toThrow(/MS/);
  });

  it("añade columnas al final con su estilo y su valor por defecto", () => {
    const conColumnas = addCsvColumns(FIXTURE, [
      { label: "Rol", defaultValue: "alimento", quoted: false },
      { label: "Base", defaultValue: null, quoted: true },
    ]);
    const lineas = conColumnas.split("\r\n");
    expect(lineas[0]).toBe('"ID","Grupo","MS %","Fecha revisión","Rol","Base"');
    expect(lineas[1]).toBe('"IG-015","Cereales y semillas","86,30",2026-11-22,alimento,""');
    expect(lineas[2]).toBe('"IG-027","Cereales y semillas","",2026-11-22,alimento,""');
  });

  it("un valor nuevo sale siempre comillado y parsea al mismo valor", () => {
    expect(quoteCsvValue('con "comillas" y, coma')).toBe('"con ""comillas"" y, coma"');
    expect(splitCsvLine(quoteCsvValue('con "comillas" y, coma'))[0].value).toBe('con "comillas" y, coma');
  });

  it("codificación: el texto sobrevive al viaje Buffer → texto → Buffer", () => {
    const original = fs.readFileSync(CSV_REAL);
    expect(encodeCsvText(decodeCsvBuffer(original)).equals(original)).toBe(true);
  });

  it("el CSV real sigue teniendo 126 filas, 32 columnas y sus ids en orden", () => {
    const texto = decodeCsvBuffer(fs.readFileSync(CSV_REAL));
    const ids = assertCsvShape(texto, 126);
    expect(ids).toHaveLength(126);
    expect(ids[0]).toBe("IG-001");
    expect(ids[125]).toBe("IG-126");
    expect(parseCsv(texto)[0]).toHaveLength(32);
  });
});
```

- [ ] **Step 2: Correr el test y verificar que falla**

Run:

```bash
DATABASE_URL=postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci \
DEMO_ADMIN_PASSWORD=ci_local_test_only_12345 \
npx vitest run tests/feed-master-csv.test.ts --reporter=dot
```

Expected: FAIL — no puede resolver `@/lib/feeding/feed-master-csv`.

- [ ] **Step 3: Crear el módulo puro**

Crear `src/lib/feeding/feed-master-csv.ts`. El mapa cp1252 y `parseCsv` se **mueven** desde
`scripts/load-feed-master-csv.ts:92-149` (mismo código, no una segunda copia):

```ts
/**
 * Lectura y escritura del CSV de curación del maestro de alimentos
 * (docs/Catalogos/Catalogo Alimentos.csv). El archivo viene de Excel: latin-1 con
 * bytes cp1252 en el rango C1, terminadores CRLF y comillado mixto (el texto va
 * comillado; los enums y las fechas, desnudos; los números usan coma decimal y por
 * eso van comillados).
 *
 * La escritura es por campo, no por reescritura del archivo: conservar el texto
 * crudo de las celdas ajenas al parche es lo que hace revisable el diff de
 * curaduría. Un valor nuevo sale siempre comillado, que parsea al mismo valor.
 */

// El CSV proviene de Excel (cp1252): los bytes 0x80-0x9F son imprimibles
// (p. ej. 0x96 = "–" en "salvado con 5–11 % fibra cruda") y la decodificación
// latin1 los deja como controles C1 invisibles. Se remapean a sus equivalentes
// cp1252 para reproducir exactamente los valores del catálogo.
export const CP1252_C1: Record<number, string> = {
  0x80: "\u20AC", 0x82: "\u201A", 0x83: "\u0192", 0x84: "\u201E", 0x85: "\u2026",
  0x86: "\u2020", 0x87: "\u2021", 0x88: "\u02C6", 0x89: "\u2030", 0x8a: "\u0160",
  0x8b: "\u2039", 0x8c: "\u0152", 0x8e: "\u017D", 0x91: "\u2018", 0x92: "\u2019",
  0x93: "\u201C", 0x94: "\u201D", 0x95: "\u2022", 0x96: "\u2013", 0x97: "\u2014",
  0x98: "\u02DC", 0x99: "\u2122", 0x9a: "\u0161", 0x9b: "\u203A", 0x9c: "\u0153",
  0x9e: "\u017E", 0x9f: "\u0178",
};

const CP1252_C1_INVERSO: Record<string, number> = Object.fromEntries(
  Object.entries(CP1252_C1).map(([byte, caracter]) => [caracter, Number(byte)]),
);

export function decodeCsvBuffer(buffer: Buffer): string {
  return buffer
    .toString("latin1")
    .replace(/[\u0080-\u009F]/g, (ch) => CP1252_C1[ch.charCodeAt(0)] ?? ch);
}

/** Inverso exacto de decodeCsvBuffer: un carácter no representable lanza. */
export function encodeCsvText(text: string): Buffer {
  const bytes = Buffer.alloc(text.length);
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code <= 0xff) {
      bytes[i] = code;
      continue;
    }
    const cp1252 = CP1252_C1_INVERSO[text[i]];
    if (cp1252 === undefined) {
      throw new Error(
        `Carácter no representable en cp1252 (posición ${i}): U+${code.toString(16).toUpperCase()}. ` +
          "El CSV de curación es latin-1; revisar el valor antes de escribirlo.",
      );
    }
    bytes[i] = cp1252;
  }
  return bytes;
}

/** Parser CSV (RFC-4180): campos entrecomillados, comillas escapadas, CRLF/LF. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else {
      field += c;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

export interface CsvField {
  /** Texto crudo tal cual está en el archivo, comillas incluidas. */
  raw: string;
  /** Valor ya descomillado y con las comillas escapadas resueltas. */
  value: string;
}

/** Divide una línea física en campos conservando el texto crudo de cada uno. */
export function splitCsvLine(line: string): CsvField[] {
  const fields: CsvField[] = [];
  let i = 0;
  while (true) {
    if (line[i] === '"') {
      let j = i + 1;
      let value = "";
      while (j < line.length) {
        if (line[j] === '"') {
          if (line[j + 1] === '"') {
            value += '"';
            j += 2;
          } else {
            j++;
            break;
          }
        } else {
          value += line[j];
          j++;
        }
      }
      fields.push({ raw: line.slice(i, j), value });
      i = j;
    } else {
      let j = i;
      while (j < line.length && line[j] !== ",") j++;
      fields.push({ raw: line.slice(i, j), value: line.slice(i, j) });
      i = j;
    }
    if (line[i] === ",") {
      i++;
      continue;
    }
    return fields;
  }
}

export function quoteCsvValue(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

function splitLines(text: string): string[] {
  const lines = text.split("\r\n");
  return lines[lines.length - 1] === "" ? lines.slice(0, -1) : lines;
}

/**
 * Verifica la forma del archivo y devuelve los ids de las filas de datos en orden.
 * El instrumento opera línea a línea, así que exige un registro por línea física:
 * si parseCsv cuenta más registros que líneas, hay un campo con newline embebido y
 * escribir por línea partiría un registro.
 */
export function assertCsvShape(text: string, expectedRowCount: number): string[] {
  const lines = splitLines(text);
  const registros = parseCsv(text);
  if (registros.length !== lines.length) {
    throw new Error(
      `El CSV tiene ${registros.length} registros en ${lines.length} líneas físicas: hay un campo con ` +
        "newline embebido. Este instrumento escribe línea a línea y no puede aplicarse así.",
    );
  }
  const columnas = splitCsvLine(lines[0]).length;
  for (const [indice, linea] of lines.entries()) {
    const campos = splitCsvLine(linea).length;
    if (campos !== columnas) {
      throw new Error(
        `La línea ${indice + 1} tiene ${campos} campos y el header ${columnas}: el CSV está mal formado.`,
      );
    }
  }
  const ids = lines.slice(1).map((linea) => splitCsvLine(linea)[0].value);
  if (ids.length !== expectedRowCount) {
    throw new Error(
      `El CSV debe tener ${expectedRowCount} filas de datos; se leyeron ${ids.length}.`,
    );
  }
  return ids;
}

export interface CsvColumnSpec {
  label: string;
  /** Valor con el que se rellenan las 126 filas; null las deja vacías. */
  defaultValue: string | null;
  /** false emite el header y el default desnudos, como "Fecha revisión" y "Prioridad". */
  quoted: boolean;
}

/** Añade columnas al final del CSV sin tocar ninguna celda existente. */
export function addCsvColumns(text: string, specs: readonly CsvColumnSpec[]): string {
  const rowCount = assertCsvShape(text, 126).length;
  const lines = splitLines(text);
  const existentes = splitCsvLine(lines[0]).map((campo) => campo.value);
  for (const spec of specs) {
    if (existentes.includes(spec.label)) {
      throw new Error(`La columna "${spec.label}" ya existe en el CSV.`);
    }
  }
  const añadidas = lines.map((linea, indice) => {
    const trozos = specs.map((spec) => {
      if (indice === 0) return quoteCsvValue(spec.label); // el header del CSV real va 100 % comillado
      const valor = spec.defaultValue ?? "";
      if (valor === "") return spec.quoted ? '""' : "";
      return spec.quoted ? quoteCsvValue(valor) : valor;
    });
    return `${linea},${trozos.join(",")}`;
  });
  if (añadidas.length !== rowCount + 1) {
    throw new Error("La adición de columnas cambió el número de líneas del CSV.");
  }
  return añadidas.join("\r\n") + "\r\n";
}

export interface CurationPatchRow {
  id: string;
  /** Etiqueta de columna del CSV → valor nuevo. */
  set: Record<string, string>;
}

/** Parcha celdas concretas conservando byte a byte todo lo que no se nombra. */
export function applyCurationPatch(text: string, patch: readonly CurationPatchRow[]): string {
  assertCsvShape(text, 126);
  const lines = splitLines(text);
  const header = splitCsvLine(lines[0]);
  const indiceDe = (label: string): number => {
    const indice = header.findIndex((campo) => campo.value === label);
    if (indice < 0) throw new Error(`Columna ausente en el header del CSV: "${label}"`);
    return indice;
  };
  const filaDe = (id: string): number => {
    const indice = lines.findIndex(
      (linea, i) => i > 0 && splitCsvLine(linea)[0].value === id,
    );
    if (indice < 0) throw new Error(`El CSV no tiene ninguna fila con id "${id}".`);
    return indice;
  };
  const salida = [...lines];
  for (const cambio of patch) {
    const fila = filaDe(cambio.id);
    const campos = splitCsvLine(salida[fila]);
    for (const [label, valor] of Object.entries(cambio.set)) {
      campos[indiceDe(label)] = { raw: quoteCsvValue(valor), value: valor };
    }
    salida[fila] = campos.map((campo) => campo.raw).join(",");
  }
  return salida.join("\r\n") + "\r\n";
}
```

- [ ] **Step 4: Correr el test y verificar que pasa**

Run: el comando del Step 2.
Expected: PASS, 7 pruebas verdes.

- [ ] **Step 5: Crear el CLI**

Crear `scripts/apply-feed-master-curation.ts`:

```ts
/**
 * Escribe curaduría en docs/Catalogos/Catalogo Alimentos.csv sin romper su
 * codificación ni reescribir las celdas ajenas al parche. Toda la lógica vive en
 * src/lib/feeding/feed-master-csv.ts (probada en tests/feed-master-csv.test.ts);
 * este archivo es el borde: argumentos, disco y verificación posterior.
 *
 * Uso:
 *   npx tsx scripts/apply-feed-master-curation.ts --add-columns
 *   npx tsx scripts/apply-feed-master-curation.ts --patch /tmp/curacion.json
 *
 * --patch recibe un JSON con la forma [{ "id": "IG-015", "set": { "Base": "Maíz" } }].
 * El parche es entrada transitoria: la curación queda en el CSV, que es lo que se
 * commitea.
 */
import fs from "node:fs";
import path from "node:path";
import {
  addCsvColumns,
  applyCurationPatch,
  assertCsvShape,
  decodeCsvBuffer,
  encodeCsvText,
  type CurationPatchRow,
} from "@/lib/feeding/feed-master-csv";

const CSV_PATH = path.resolve(process.cwd(), "docs/Catalogos/Catalogo Alimentos.csv");

/** Las nueve columnas del sub-proyecto A, en el orden del spec §5. */
const COLUMNAS_NUEVAS = [
  { label: "Base", defaultValue: null, quoted: true },
  { label: "Fracción", defaultValue: null, quoted: true },
  { label: "Estado", defaultValue: null, quoted: true },
  { label: "Rol", defaultValue: "alimento", quoted: false },
  { label: "Nota de estado", defaultValue: null, quoted: true },
  { label: "Fecha consulta", defaultValue: null, quoted: false },
  { label: "Rango publicado", defaultValue: null, quoted: true },
  { label: "Veredicto por campo", defaultValue: null, quoted: true },
  { label: "Fuente por campo", defaultValue: null, quoted: true },
] as const;

function main(): void {
  const modo = process.argv[2];
  const original = fs.readFileSync(CSV_PATH);
  const texto = decodeCsvBuffer(original);

  let salida: string;
  if (modo === "--add-columns") {
    salida = addCsvColumns(texto, COLUMNAS_NUEVAS);
  } else if (modo === "--patch") {
    const archivo = process.argv[3];
    if (!archivo) throw new Error("--patch requiere la ruta del JSON de curaduría.");
    const parche = JSON.parse(fs.readFileSync(archivo, "utf8")) as CurationPatchRow[];
    if (!Array.isArray(parche)) throw new Error("El JSON de curaduría debe ser un arreglo de filas.");
    salida = applyCurationPatch(texto, parche);
  } else {
    throw new Error("Modo desconocido. Uso: --add-columns | --patch <archivo.json>");
  }

  // El archivo se escribe solo si la forma verificada aguanta: mismas 126 filas,
  // mismos ids en el mismo orden.
  const idsAntes = assertCsvShape(texto, 126);
  const idsDespues = assertCsvShape(salida, 126);
  if (idsAntes.join(",") !== idsDespues.join(",")) {
    throw new Error("La escritura cambió los ids o su orden. No se escribe el archivo.");
  }

  const bytes = encodeCsvText(salida);
  fs.writeFileSync(CSV_PATH, bytes);
  console.log(
    JSON.stringify({
      modo,
      filas: idsDespues.length,
      columnas: salida.split("\r\n")[0].split(",").length,
      bytes: bytes.length,
    }),
  );
}

try {
  main();
} catch (err) {
  console.error("[apply-feed-master-curation] Fallo:", err instanceof Error ? err.message : err);
  process.exit(1);
}
```

- [ ] **Step 6: Desduplicar el cargador**

En `scripts/load-feed-master-csv.ts`:

1. Borrar el bloque local `const CP1252_C1: Record<number, string> = { ... };`, la función
   `decodeCsvBuffer` y la función `parseCsv` (líneas 92 a 149 del archivo actual, incluidos los dos
   comentarios que las preceden: ahora viven en el módulo).
2. Añadir al bloque de imports, junto a los de `@/lib/feeding/standard-feed-catalog`:

```ts
import { decodeCsvBuffer, parseCsv } from "@/lib/feeding/feed-master-csv";
```

3. En el docstring, sustituir la frase `latin-1 con bytes cp1252 en el rango C1 — ver decodeCsvBuffer;`
   por `latin-1 con bytes cp1252 en el rango C1 — ver src/lib/feeding/feed-master-csv.ts;`.

- [ ] **Step 7: Verificar que el cargador sigue funcionando igual**

Run:

```bash
npx tsc --noEmit
DATABASE_URL=postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci \
DEMO_ADMIN_PASSWORD=ci_local_test_only_12345 \
npx vitest run tests/feed-master-csv.test.ts tests/standard-feed-catalog-validation.test.ts --reporter=dot
```

Expected: `tsc` sin salida; las dos suites verdes. `standard-feed-catalog-validation.test.ts` es la red
que prueba que el CSV real sigue parseando a 126 filas con los valores clavados de IG-015
(`dryMatterPct: 86.3`, `crudeProteinDmPct: 8.8`, `energyKcalKgDm: 3660`, `calciumDmPct: 0.05`,
`availablePhosphorusDmPct: 0.07`, `crudeFiberDmPct: 2.6`).

- [ ] **Step 8: Commit**

```bash
git add src/lib/feeding/feed-master-csv.ts scripts/apply-feed-master-curation.ts scripts/load-feed-master-csv.ts tests/feed-master-csv.test.ts
git commit -m "$(cat <<'EOF'
feat(nutricion): instrumento de curación por campo para el CSV del maestro

Curar 126 filas × 41 columnas a mano sobre un latin-1 con CRLF y comillado mixto
rompe la codificación o reescribe cada celda ajena al cambio. El módulo puro
conserva el texto crudo de los campos que no se parchan, codifica de vuelta a
cp1252 lanzando si un carácter no es representable, y exige un registro por línea
antes de escribir. El cargador deja de tener su propia copia del decodificador.
EOF
)"
```

---

### Task 3: Las nueve columnas en el CSV, los siete roles y el mapeo del cargador

**Files:**
- Modify: `docs/Catalogos/Catalogo Alimentos.csv` (32 → 41 columnas)
- Modify: `scripts/load-feed-master-csv.ts` (`CsvFeedEntry`, `buildEntries`, filas del insert, docstring)
- Modify: `db/seed/feed-master-canonical.sql` (regenerado)
- Test: `tests/feed-composition-provenance.test.ts` (se amplía)

**Interfaces:**
- Consume: `addCsvColumns`/`applyCurationPatch` del Task 2; las columnas del Task 1.
- Produce: CSV con las columnas `Base`, `Fracción`, `Estado`, `Rol`, `Nota de estado`, `Fecha consulta`,
  `Rango publicado`, `Veredicto por campo`, `Fuente por campo`; `row_role` persistido en la BD y presente
  en el dump.

**Clasificación de roles (decidida aquí, no en ejecución).** Regla: `condicion` solo cuando la fila es la
advertencia pegada a un estado o fracción de **otro alimento que sí existe en el catálogo**; `referencia`
cuando la fila documenta un valor sin habilitar su uso; el resto `alimento`, incluido el alimento tóxico
que no tiene padre usable (ese ya está bloqueado por `sanitary_status = 'NO USAR'`).

| id | fila | rol | padre en el catálogo |
|---|---|---|---|
| IG-027 | Soya cruda sin tratamiento | `condicion` | IG-026 Soya entera tostada |
| IG-036 | Yuca raíz fresca sin tratar | `condicion` | IG-035 Yuca raíz fresca pelada TRATADA |
| IG-037 | Yuca tubérculo fresco - referencia SIN habilitar | `referencia` | — |
| IG-046 | Papa cruda verde o brotada | `condicion` | IG-045 Papa cocida sin brotes ni verde |
| IG-059 | Follaje de yuca fresco SIN tratar | `condicion` | IG-060 Follaje de yuca tratado |
| IG-087 | Tomate verde / tallos y hojas | `condicion` | IG-086 Tomate rojo maduro |
| IG-109 | Restos de cocina salados/condimentados | `condicion` | IG-108 Restos alimentarios aptos sin sal |

Las otras tres filas `NO USAR` (IG-106 Aguacate cáscara, pepa y hojas; IG-110 Alimento con moho o en
fermentación no controlada; IG-113 Fruto de cacao/chocolate/café) **no tienen padre en el catálogo** y
quedan en `alimento`: siguen bloqueadas por su estado sanitario, que es el mecanismo que ya existe y que
`tests/standard-feed-catalog-validation.test.ts:88-90` clava para IG-106.

- [ ] **Step 1: Escribir el test que falla**

Añadir a `tests/feed-composition-provenance.test.ts` (dentro del mismo `describe`, y añadir
`import fs from "node:fs"; import path from "node:path";` y
`import { assertCsvShape, decodeCsvBuffer, parseCsv } from "@/lib/feeding/feed-master-csv";` y
`import { seedFeedMasterIfEmpty, invalidateFeedMasterCache } from "@/lib/feeding/feed-master-repository";`
al tope; el `beforeAll` queda `await runPendingMigrations(pool); await seedFeedMasterIfEmpty(); invalidateFeedMasterCache();`):

```ts
  it("el CSV trae las nueve columnas del sub-proyecto A y ningún id cambió", () => {
    const texto = decodeCsvBuffer(
      fs.readFileSync(path.join(process.cwd(), "docs/Catalogos/Catalogo Alimentos.csv")),
    );
    const ids = assertCsvShape(texto, 126);
    expect(ids[0]).toBe("IG-001");
    expect(ids[125]).toBe("IG-126");
    const header = parseCsv(texto)[0];
    expect(header).toHaveLength(41);
    for (const columna of [
      "Base",
      "Fracción",
      "Estado",
      "Rol",
      "Nota de estado",
      "Fecha consulta",
      "Rango publicado",
      "Veredicto por campo",
      "Fuente por campo",
    ]) {
      expect(header).toContain(columna);
    }
  });

  it("toda fila del CSV trae un rol del vocabulario cerrado y los siete casos conocidos están clasificados", () => {
    const filas = parseCsv(
      decodeCsvBuffer(fs.readFileSync(path.join(process.cwd(), "docs/Catalogos/Catalogo Alimentos.csv"))),
    );
    const header = filas[0];
    const rol = header.indexOf("Rol");
    const id = header.indexOf("ID");
    const esperados: Record<string, string> = {
      "IG-027": "condicion",
      "IG-036": "condicion",
      "IG-037": "referencia",
      "IG-046": "condicion",
      "IG-059": "condicion",
      "IG-087": "condicion",
      "IG-109": "condicion",
    };
    for (const fila of filas.slice(1)) {
      const valor = fila[rol].trim();
      expect(["alimento", "condicion", "referencia"]).toContain(valor);
      expect(valor).toBe(esperados[fila[id]] ?? "alimento");
    }
  });

  it("los roles llegan a la BD por el dump canónico", async () => {
    const filas = await controlDb
      .select({ id: feedMasterItems.id, rowRole: feedMasterItems.rowRole })
      .from(feedMasterItems);
    const porId = new Map(filas.map((f) => [f.id, f.rowRole]));
    expect(porId.get("IG-037")).toBe("referencia");
    expect(porId.get("IG-046")).toBe("condicion");
    expect(porId.get("IG-015")).toBe("alimento");
    const conteo = filas.reduce<Record<string, number>>((acc, f) => {
      acc[f.rowRole] = (acc[f.rowRole] ?? 0) + 1;
      return acc;
    }, {});
    expect(conteo).toEqual({ alimento: 119, condicion: 6, referencia: 1 });
  });
```

- [ ] **Step 2: Correr el test y verificar que falla**

Run:

```bash
DATABASE_URL=postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci \
DEMO_ADMIN_PASSWORD=ci_local_test_only_12345 \
npx vitest run tests/feed-composition-provenance.test.ts --reporter=dot
```

Expected: FAIL — `expect(header).toHaveLength(41)` recibe 32.

- [ ] **Step 3: Añadir las nueve columnas al CSV**

Run:

```bash
npx tsx scripts/apply-feed-master-curation.ts --add-columns
```

Expected: `{"modo":"--add-columns","filas":126,"columnas":41,...}`. Verificar que el diff no tocó ninguna
celda existente:

```bash
git diff --numstat "docs/Catalogos/Catalogo Alimentos.csv"
git diff "docs/Catalogos/Catalogo Alimentos.csv" | grep -c "^-" 
```

Expected: 127 líneas añadidas y 127 borradas (una por línea física, porque cada línea gana columnas al
final), y en las líneas borradas no aparece ningún cambio de contenido — solo el final de línea anterior.
Si el diff muestra `\ No newline at end of file`, el archivo original no terminaba en CRLF: corregir antes
de seguir.

- [ ] **Step 4: Escribir los siete roles**

Crear `/tmp/curacion-roles.json` (transitorio, no se commitea):

```json
[
  { "id": "IG-027", "set": { "Rol": "condicion" } },
  { "id": "IG-036", "set": { "Rol": "condicion" } },
  { "id": "IG-037", "set": { "Rol": "referencia" } },
  { "id": "IG-046", "set": { "Rol": "condicion" } },
  { "id": "IG-059", "set": { "Rol": "condicion" } },
  { "id": "IG-087", "set": { "Rol": "condicion" } },
  { "id": "IG-109", "set": { "Rol": "condicion" } }
]
```

Run:

```bash
npx tsx scripts/apply-feed-master-curation.ts --patch /tmp/curacion-roles.json
git diff --numstat "docs/Catalogos/Catalogo Alimentos.csv"
```

Expected: exactamente 7 líneas modificadas más allá del Step 3 (el diff acumulado sigue siendo de 127/127
porque cada línea ya cambió al ganar columnas; verificar con
`git diff "docs/Catalogos/Catalogo Alimentos.csv" | grep -c "condicion\|referencia"` → 7 apariciones en
líneas `+`).

- [ ] **Step 5: Ampliar el mapeo del cargador**

En `scripts/load-feed-master-csv.ts`:

1. Junto a `SANITARY_VALUES`, añadir:

```ts
type RowRoleValue = "alimento" | "condicion" | "referencia";
const ROW_ROLE_VALUES: readonly RowRoleValue[] = ["alimento", "condicion", "referencia"];
const FRACTION_VALUES: readonly string[] = [
  "grano", "plántula", "harina", "torta", "salvado", "semilla", "raíz", "tubérculo",
  "rizoma", "cormo", "hoja", "tallo", "larva", "prepupa", "lombriz", "pulpa", "fruto",
];
const STATE_VALUES: readonly string[] = [
  "fresco", "seco", "molido", "partido", "germinado", "cocido", "crudo", "deshidratado",
  "desgrasado", "integral", "pelado", "tratado", "sin_tratar", "hidropónico", "ensilado", "peletizado",
];
```

2. En `interface CsvFeedEntry`, después de `priority: string | null;`:

```ts
  baseLabel: string | null;
  fraction: string | null;
  state: string | null;
  rowRole: RowRoleValue;
  stateNote: string | null;
  compositionReviewedAt: string | null;
  publishedRange: string | null;
  fieldVerdict: string | null;
  fieldSources: Record<string, string> | null;
```

3. En `buildEntries()`, dentro del objeto `col`, después de `priority: index("Prioridad"),`:

```ts
    baseLabel: index("Base"),
    fraction: index("Fracción"),
    state: index("Estado"),
    rowRole: index("Rol"),
    stateNote: index("Nota de estado"),
    compositionReviewedAt: index("Fecha consulta"),
    publishedRange: index("Rango publicado"),
    fieldVerdict: index("Veredicto por campo"),
    fieldSources: index("Fuente por campo"),
```

4. Junto a `numberOrNull`, añadir los dos validadores que faltan:

```ts
/** Fecha de consulta en ISO (YYYY-MM-DD): vacío → null. La BD la guarda como date. */
function dateOrNull(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    throw new Error(`Fecha de consulta fuera de formato ISO en el CSV: "${value}"`);
  }
  return trimmed;
}

/** {"energy": "feedtables.com/content/maize (INRAE/CIRAD-AFZ)"} → objeto; vacío → null. */
function fieldSourcesOrNull(value: string): Record<string, string> | null {
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error(`"Fuente por campo" no es JSON válido en el CSV: "${value}"`);
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error(`"Fuente por campo" debe ser un objeto JSON de campo → fuente: "${value}"`);
  }
  for (const [campo, fuente] of Object.entries(parsed as Record<string, unknown>)) {
    if (typeof fuente !== "string" || fuente.trim().length === 0) {
      throw new Error(`La fuente del campo "${campo}" debe ser texto no vacío: "${value}"`);
    }
  }
  return parsed as Record<string, string>;
}
```

5. En el `return` del `.map()` de `buildEntries()`, después de `priority: textOrNull(row[col.priority]),`:

```ts
      baseLabel: textOrNull(row[col.baseLabel]),
      fraction: textOrNull(row[col.fraction]),
      state: textOrNull(row[col.state]),
      rowRole: rowRole,
      stateNote: textOrNull(row[col.stateNote]),
      compositionReviewedAt: dateOrNull(row[col.compositionReviewedAt]),
      publishedRange: textOrNull(row[col.publishedRange]),
      fieldVerdict: textOrNull(row[col.fieldVerdict]),
      fieldSources: fieldSourcesOrNull(row[col.fieldSources]),
```

6. Dentro del mismo `.map()`, **antes** del `return`, junto a la validación de `sanitaryStatus`:

```ts
    const rowRole = row[col.rowRole]?.trim();
    if (!ROW_ROLE_VALUES.includes(rowRole as RowRoleValue)) {
      throw new Error(`Rol de fila inválido en fila ${rowNumber + 2}: "${rowRole}"`);
    }
    const fraction = textOrNull(row[col.fraction]);
    if (fraction !== null && !FRACTION_VALUES.includes(fraction)) {
      throw new Error(
        `Fracción fuera del vocabulario cerrado en fila ${rowNumber + 2}: "${fraction}"`,
      );
    }
    const state = textOrNull(row[col.state]);
    if (state !== null && !STATE_VALUES.includes(state)) {
      throw new Error(`Estado fuera del vocabulario cerrado en fila ${rowNumber + 2}: "${state}"`);
    }
```

7. En el `rows` de `main()`, después de `priority: entry.priority,`:

```ts
      baseLabel: entry.baseLabel,
      fraction: entry.fraction,
      state: entry.state,
      rowRole: entry.rowRole,
      stateNote: entry.stateNote,
      compositionReviewedAt: entry.compositionReviewedAt,
      publishedRange: entry.publishedRange,
      fieldVerdict: entry.fieldVerdict,
      fieldSources: entry.fieldSources,
```

8. En el docstring: la línea `1 header + 126 filas, 32 columnas)` pasa a `1 header + 126 filas, 41 columnas)`;
9. Actualizar `tests/feed-master-csv.test.ts`: el `it` «el CSV real sigue teniendo 126 filas, 32 columnas y sus ids en orden» pasa a decir 41 columnas, y la aserción `expect(parseCsv(texto)[0]).toHaveLength(32)` a `toHaveLength(41)`. Sin este paso, la Tarea 2 se rompe en cuanto el CSV gana las columnas.
   en la lista de mapeo, después de `Prioridad→priority.` añadir
   `Base→baseLabel, Fracción→fraction, Estado→state, Rol→rowRole, Nota de estado→stateNote,
   Fecha consulta→compositionReviewedAt, Rango publicado→publishedRange,
   Veredicto por campo→fieldVerdict, Fuente por campo→fieldSources.`; y en el párrafo de anchos varchar
   añadir `rol 10, fracción 9, estado 12, base se mide en la oleada D1 antes de fijar 120`.

- [ ] **Step 6: Recargar la BD de trabajo y regenerar el dump**

```bash
export DATABASE_URL=$(grep '^DATABASE_URL=' .env.local | cut -d= -f2- | sed 's|/el_gallinero$|/el_gallinero_test|')
psql "$DATABASE_URL" -c "\copy (SELECT * FROM public.feed_master_items ORDER BY id) TO '/tmp/feed-master-antes-de-recargar.csv' CSV HEADER"
psql "$DATABASE_URL" -c "TRUNCATE public.feed_master_items;"
NODE_ENV=test npx tsx scripts/load-feed-master-csv.ts
psql "$DATABASE_URL" -c "SELECT row_role, count(*) FROM public.feed_master_items GROUP BY row_role ORDER BY row_role;"
```

Expected: el loader imprime `{"inserted":126,"skipped":0}`; el conteo da `alimento 119`, `condicion 6`,
`referencia 1`. La copia en `/tmp/feed-master-antes-de-recargar.csv` es el respaldo: `TRUNCATE` es seguro
aquí porque `feed_inventory.standard_catalog_id` **no** es una FK (`drizzle/0016_feed_standard_catalog.sql:3`
la añade como varchar suelto con un CHECK de formato), así que vaciar el maestro no rompe el inventario de
la BD de trabajo.

```bash
DATABASE_URL="$DATABASE_URL" npx tsx scripts/generate-reference-catalog-dumps.ts
grep -c "row_role" db/seed/feed-master-canonical.sql
```

Expected: el generador imprime `{"feed_master_items":126,...}` y `grep -c` da 1 (la lista de columnas del
INSERT incluye `"row_role"`).

- [ ] **Step 7: Correr el test y verificar que pasa**

La BD de CI tiene las 126 filas viejas y `seedFeedMasterIfEmpty` no las pisa, así que el test de roles
contra la BD necesita el ciclo vacío → reseed que ya ejercita `tests/feed-master-repository.test.ts:184`:

```bash
psql postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci -c "TRUNCATE public.feed_master_items;"
DATABASE_URL=postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci \
DEMO_ADMIN_PASSWORD=ci_local_test_only_12345 \
npx vitest run tests/feed-composition-provenance.test.ts tests/feed-master-repository.test.ts tests/standard-feed-catalog-validation.test.ts --reporter=dot
```

Expected: PASS en los tres archivos.

- [ ] **Step 8: `tsc` en cero y commit**

Run: `npx tsc --noEmit` → sin salida.

```bash
git add "docs/Catalogos/Catalogo Alimentos.csv" scripts/load-feed-master-csv.ts db/seed/feed-master-canonical.sql tests/feed-composition-provenance.test.ts
git commit -m "$(cat <<'EOF'
feat(nutricion): nueve columnas de agrupación y procedencia en el CSV del maestro

El CSV pasa de 32 a 41 columnas y el cargador las mapea con sus vocabularios
cerrados validados. Siete filas dejan de ser alimento seleccionable: seis son la
advertencia pegada a un estado de un alimento que sí existe (soya cruda, yuca sin
tratar, papa verde, follaje de yuca sin tratar, tomate verde, restos salados) y
una documenta composición sin habilitar uso. Las otras tres filas NO USAR no
tienen padre en el catálogo y siguen bloqueadas por su estado sanitario.

Ninguna fila se borra y ningún id cambia: el inventario de cada granja referencia
los IG-###.
EOF
)"
```

### Task 4: Los campos nuevos en el tipo del dominio y en el mapeo de la BD

**Files:**
- Modify: `src/lib/feeding/standard-feed-catalog.ts:17-55` (`RawStandardFeedEntry`)
- Modify: `src/lib/feeding/feed-master-repository.ts:54-91` (`dbRowToRawEntry`)
- Test: `tests/feed-composition-provenance.test.ts` (se amplía)

**Interfaces:**
- Consume: los campos drizzle del Task 1.
- Produce: `export type RowRole = "alimento" | "condicion" | "referencia";` en
  `src/lib/feeding/standard-feed-catalog.ts`, y en `RawStandardFeedEntry` los campos **requeridos**
  `baseLabel: string | null`, `fraction: string | null`, `state: string | null`, `rowRole: RowRole`,
  `stateNote: string | null`, `compositionReviewedAt: string | null`, `publishedRange: string | null`,
  `fieldVerdict: string | null`, `fieldSources: Record<string, string> | null`. Como
  `StandardFeedItem extends RawStandardFeedEntry` y `buildStandardFeedItem` hace `...row`, los nueve
  campos llegan al JSON del endpoint sin tocar la ruta.

Solo hay un constructor de `RawStandardFeedEntry` en el repo (`dbRowToRawEntry`), verificado con
`grep -rn "RawStandardFeedEntry" src tests scripts`: hacer los campos requeridos no rompe ningún otro
literal.

- [ ] **Step 1: Escribir el test que falla**

Añadir a `tests/feed-composition-provenance.test.ts` (y `import { NextRequest } from "next/server";` y
`import { GET as stdCatalogGet } from "@/app/api/produccion/alimentacion/catalogo-estandar/route";` al tope):

```ts
  it("el endpoint del catálogo expone la agrupación y la procedencia de cada fila", async () => {
    const res = await stdCatalogGet(
      new NextRequest("http://localhost:3000/api/produccion/alimentacion/catalogo-estandar?q=yuca"),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      items: Array<Record<string, unknown> & { id: string }>;
    };
    const referencia = body.items.find((item) => item.id === "IG-037");
    expect(referencia).toBeDefined();
    expect(referencia?.rowRole).toBe("referencia");
    // Los nueve campos viajan en el JSON aunque la curación todavía no los llene.
    for (const campo of [
      "baseLabel",
      "fraction",
      "state",
      "rowRole",
      "stateNote",
      "compositionReviewedAt",
      "publishedRange",
      "fieldVerdict",
      "fieldSources",
    ]) {
      expect(Object.keys(referencia ?? {})).toContain(campo);
    }
    // El clúster `yuca` no es todo `alimento` menos IG-037: también caen IG-036 e IG-059,
    // que la Tarea 3 clasifica `condicion`. Esta aserción fija el multijuego real de roles,
    // y no se satisface con el `default('alimento')` de la columna.
    expect(body.items.map((item) => item.rowRole).sort()).toEqual(
      ["alimento", "alimento", "alimento", "condicion", "condicion", "referencia"],
    );
    expect(body.items.every((item) => ["alimento", "condicion", "referencia"].includes(String(item.rowRole)))).toBe(true);
  });
```

- [ ] **Step 2: Correr el test y verificar que falla**

Run:

```bash
DATABASE_URL=postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci \
DEMO_ADMIN_PASSWORD=ci_local_test_only_12345 \
npx vitest run tests/feed-composition-provenance.test.ts --reporter=dot
```

Expected: FAIL en `expect(referencia?.rowRole).toBe("referencia")` — recibe `undefined`.

- [ ] **Step 3: Añadir el tipo y los campos al dominio**

En `src/lib/feeding/standard-feed-catalog.ts`, junto a `export type SanitaryStatus = ...` (línea 9):

```ts
/** Rol de la fila en el catálogo: si se puede elegir como alimento o no. */
export type RowRole = "alimento" | "condicion" | "referencia";
```

En `RawStandardFeedEntry`, después de `priority: string | null;`:

```ts
  // Agrupación (sub-proyecto A): las 126 filas son 85 bases distintas desdobladas
  // por fracción y estado. row_role decide si la fila se ofrece como alimento.
  baseLabel: string | null;
  fraction: string | null;
  state: string | null;
  rowRole: RowRole;
  stateNote: string | null;
  // Procedencia: qué se consultó, cuándo, con qué veredicto y dónde.
  compositionReviewedAt: string | null;
  publishedRange: string | null;
  fieldVerdict: string | null;
  fieldSources: Record<string, string> | null;
```

- [ ] **Step 4: Mapear la fila de la BD**

En `src/lib/feeding/feed-master-repository.ts`, dentro de `dbRowToRawEntry`, después de
`priority: row.priority,`:

```ts
    baseLabel: row.baseLabel,
    fraction: row.fraction,
    state: row.state,
    rowRole: row.rowRole as RowRole,
    stateNote: row.stateNote,
    // date de node-postgres llega como "YYYY-MM-DD": ya es el formato del dominio.
    compositionReviewedAt: row.compositionReviewedAt,
    publishedRange: row.publishedRange,
    fieldVerdict: row.fieldVerdict,
    fieldSources: row.fieldSources,
```

Y añadir `type RowRole` al import existente de `@/lib/feeding/standard-feed-catalog` (línea 36 del
archivo, donde ya entra `type RawStandardFeedEntry`).

- [ ] **Step 5: Correr el test y verificar que pasa**

Run: el comando del Step 2, más:

```bash
DATABASE_URL=postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci \
DEMO_ADMIN_PASSWORD=ci_local_test_only_12345 \
npx vitest run tests/feed-master-repository.test.ts tests/standard-feed-catalog-validation.test.ts tests/feed-ficha-and-modal-portal.test.ts --reporter=dot
```

Expected: PASS en los cuatro archivos. Los `toMatchObject` existentes son tolerantes a campos extra, así
que los pins de IG-015 no se mueven.

- [ ] **Step 6: `tsc` en cero y commit**

Run: `npx tsc --noEmit` → sin salida.

```bash
git add src/lib/feeding/standard-feed-catalog.ts src/lib/feeding/feed-master-repository.ts tests/feed-composition-provenance.test.ts
git commit -m "$(cat <<'EOF'
feat(nutricion): la agrupación y la procedencia llegan al contrato del catálogo

RawStandardFeedEntry gana los nueve campos como requeridos y dbRowToRawEntry los
mapea. buildStandardFeedItem ya hace spread de la entrada, así que el JSON del
endpoint los expone sin tocar la ruta: la ficha del alimento podrá decir de dónde
salió cada valor en vez de mostrar un guion mudo.
EOF
)"
```

---

### Task 5: Módulo puro de agrupación y procedencia

**Files:**
- Create: `src/lib/feeding/feed-catalog-grouping.ts`
- Test: `tests/feed-catalog-grouping.test.ts` (nuevo)

**Interfaces:**
- Consume: `StandardFeedItem`, `RawStandardFeedEntry`, `RowRole`, `findByIdInCatalog` de
  `@/lib/feeding/standard-feed-catalog`.
- Produce (todo exportado):
  - `export const FEED_FRACTION_LABELS: Record<string, string>`
  - `export const FEED_STATE_LABELS: Record<string, string>`
  - `export const FEED_PROVENANCE_FIELDS: readonly FeedProvenanceField[]`
  - `export type FeedProvenanceField = "dry_matter" | "crude_protein" | "energy" | "calcium" | "available_phosphorus" | "total_phosphorus" | "lysine" | "met_cys" | "fat" | "crude_fiber"`
  - `export interface GroupableFeed { id: string; name: string; standardCatalogId?: string | null }`
  - `export interface ResolvedFeedBase { baseLabel: string; fractionLabel: string; stateLabel: string; stateNote: string | null; rowRole: RowRole; selectable: boolean }`
  - `export function resolveFeedBase(entry: GroupableFeed, catalog: readonly StandardFeedItem[]): ResolvedFeedBase`
  - `export interface FeedBaseNote { id: string; name: string; texto: string }`
  - `export interface FeedBaseBucket<T extends GroupableFeed> { baseLabel: string; opciones: Array<{ feed: T; stateLabel: string; stateNote: string | null }>; notas: FeedBaseNote[] }`
  - `export function groupFeedsByBase<T extends GroupableFeed>(feeds: readonly T[], catalog: readonly StandardFeedItem[]): Array<FeedBaseBucket<T>>`
  - `export interface FeedValueProvenance { fuente: string; url: string | null; fecha: string | null; veredicto: string | null; rango: string | null }`
  - `export function describeValueProvenance(item: StandardFeedItem, field: FeedProvenanceField): FeedValueProvenance | null`
  - `export function reasonForMissingValue(item: StandardFeedItem): string | null`

Las claves de `FEED_PROVENANCE_FIELDS` son el contrato entre la curaduría del CSV (la columna
`Fuente por campo` es un JSON cuyas claves salen de este conjunto) y la ficha: el Task 12 las verifica
contra las 126 filas.

- [ ] **Step 1: Escribir el test que falla**

Crear `tests/feed-catalog-grouping.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import {
  FEED_PROVENANCE_FIELDS,
  FEED_STATE_LABELS,
  describeValueProvenance,
  groupFeedsByBase,
  reasonForMissingValue,
  resolveFeedBase,
} from "@/lib/feeding/feed-catalog-grouping";
import {
  buildStandardFeedItem,
  type RawStandardFeedEntry,
  type StandardFeedItem,
} from "@/lib/feeding/standard-feed-catalog";

/** Los valores de IG-015 son los que ya clava tests/standard-feed-catalog-validation.test.ts. */
const entrada = (overrides: Partial<RawStandardFeedEntry> = {}): StandardFeedItem =>
  buildStandardFeedItem({
    id: "IG-015",
    group: "Cereales y semillas",
    name: "Maíz amarillo seco en grano",
    origin: "comprado",
    sanitaryStatus: "CONDICIONAL",
    botanicalName: "Zea mays",
    presentation: "grano seco",
    preparation: null,
    dryMatterPct: 86.3,
    crudeProteinDmPct: 8.8,
    energyKcalKgDm: 3660,
    calciumDmPct: 0.05,
    lysineDigDmPct: null,
    metCysDigDmPct: null,
    availablePhosphorusDmPct: 0.07,
    totalPhosphorusDmPct: null,
    fatDmPct: null,
    crudeFiberDmPct: 2.6,
    evidenceQuality: "TABLA",
    risks: null,
    sourceUrl: "https://www.feedtables.com/content/maize",
    compositionNotes: null,
    formulationStatus: "NO VALIDADA",
    priority: "Alta",
    baseLabel: "Maíz",
    fraction: "grano",
    state: "seco",
    rowRole: "alimento",
    stateNote: null,
    compositionReviewedAt: null,
    publishedRange: null,
    fieldVerdict: null,
    fieldSources: null,
    ...overrides,
  });

describe("Agrupación del catálogo por alimento y estado", () => {
  it("resuelve el alimento padre desde el catálogo y cae al nombre cuando la fila no existe", () => {
    const catalogo = [entrada()];
    expect(resolveFeedBase({ id: "inv-1", name: "Maíz de la bodega", standardCatalogId: "IG-015" }, catalogo))
      .toMatchObject({ baseLabel: "Maíz", stateLabel: "Seco", selectable: true, rowRole: "alimento" });
    expect(resolveFeedBase({ id: "inv-2", name: "Sobrante de cocina" }, catalogo))
      .toMatchObject({ baseLabel: "Sobrante de cocina", stateLabel: "", selectable: true });
  });

  it("el ítem del catálogo se resuelve por su propio id cuando no trae standardCatalogId", () => {
    const catalogo = [entrada()];
    expect(resolveFeedBase(catalogo[0], catalogo)).toMatchObject({ baseLabel: "Maíz" });
  });

  it("agrupa por alimento padre con el estado como segundo nivel", () => {
    const catalogo = [
      entrada(),
      entrada({ id: "IG-016", name: "Maíz blanco seco en grano", state: "molido", baseLabel: "Maíz" }),
      entrada({ id: "IG-017", name: "Soya entera tostada", baseLabel: "Soya", state: "tratado", fraction: "semilla" }),
    ];
    const grupos = groupFeedsByBase(catalogo, catalogo);
    expect(grupos.map((g) => g.baseLabel)).toEqual(["Maíz", "Soya"]);
    expect(grupos[0].opciones.map((o) => o.stateLabel)).toEqual(["Seco", "Molido"]);
    expect(grupos[1].opciones).toHaveLength(1);
  });

  it("una fila condicion no es seleccionable y aparece como nota del padre", () => {
    const catalogo = [
      entrada({ id: "IG-026", name: "Soya entera tostada", baseLabel: "Soya", state: "tratado" }),
      entrada({
        id: "IG-027",
        name: "Soya cruda sin tratamiento",
        baseLabel: "Soya",
        state: "crudo",
        rowRole: "condicion",
        stateNote: "Cruda trae inhibidores de tripsina; solo se ofrece tostada o en harina solvente.",
        sanitaryStatus: "NO USAR",
      }),
    ];
    const grupos = groupFeedsByBase(catalogo, catalogo);
    expect(grupos).toHaveLength(1);
    expect(grupos[0].opciones.map((o) => o.feed.id)).toEqual(["IG-026"]);
    expect(grupos[0].notas).toEqual([
      { id: "IG-027", name: "Soya cruda sin tratamiento", texto: "Cruda trae inhibidores de tripsina; solo se ofrece tostada o en harina solvente." },
    ]);
    expect(resolveFeedBase(catalogo[1], catalogo).selectable).toBe(false);
  });

  it("la nota del padre llega del catálogo aunque la granja no tenga esa fila en bodega", () => {
    const catalogo = [
      entrada({ id: "IG-026", name: "Soya entera tostada", baseLabel: "Soya" }),
      entrada({ id: "IG-027", name: "Soya cruda sin tratamiento", baseLabel: "Soya", rowRole: "condicion", risks: "Inhibidores de tripsina." }),
    ];
    const bodega = [{ id: "inv-9", name: "Soya tostada", standardCatalogId: "IG-026" }];
    const grupos = groupFeedsByBase(bodega, catalogo);
    expect(grupos[0].opciones).toHaveLength(1);
    expect(grupos[0].notas).toEqual([{ id: "IG-027", name: "Soya cruda sin tratamiento", texto: "Inhibidores de tripsina." }]);
  });

  it("etiqueta los dieciséis estados del vocabulario cerrado", () => {
    expect(Object.keys(FEED_STATE_LABELS)).toHaveLength(16);
    expect(FEED_STATE_LABELS.sin_tratar).toBe("Sin tratar");
    expect(FEED_STATE_LABELS.hidropónico).toBe("Hidropónico");
  });
});

describe("Procedencia de cada valor nutricional", () => {
  it("nombra la fuente de la fila y la fecha de consulta", () => {
    const item = entrada({
      compositionReviewedAt: "2026-12-24",
      fieldVerdict: "EM: tabla; Lis: no generalizable (forraje)",
      publishedRange: null,
    });
    expect(describeValueProvenance(item, "energy")).toEqual({
      fuente: "feedtables.com/content/maize",
      url: "https://www.feedtables.com/content/maize",
      fecha: "2026-12-24",
      veredicto: "EM: tabla; Lis: no generalizable (forraje)",
      rango: null,
    });
  });

  it("la fuente por campo manda sobre la URL de la fila", () => {
    const item = entrada({
      compositionReviewedAt: "2026-12-24",
      fieldSources: { energy: "feedtables.com/content/maize (INRAE/CIRAD-AFZ)", lysine: "FEDNA 2019, tabla de aminoácidos digestibles" },
    });
    expect(describeValueProvenance(item, "energy")?.fuente).toBe("feedtables.com/content/maize (INRAE/CIRAD-AFZ)");
    expect(describeValueProvenance(item, "lysine")?.fuente).toBe("FEDNA 2019, tabla de aminoácidos digestibles");
    expect(describeValueProvenance(item, "calcium")?.fuente).toBe("feedtables.com/content/maize");
  });

  it("sin fuente ni fecha no hay procedencia que mostrar", () => {
    expect(describeValueProvenance(entrada({ sourceUrl: null }), "energy")).toBeNull();
  });

  it("el motivo de un valor ausente sale del veredicto y cae a las notas de composición", () => {
    expect(reasonForMissingValue(entrada({ fieldVerdict: "EM: no generalizable (etiqueta del fabricante)" })))
      .toBe("EM: no generalizable (etiqueta del fabricante)");
    expect(reasonForMissingValue(entrada({ compositionNotes: "No generalizar MS, aminoácidos ni calcio; confirmar etiqueta." })))
      .toBe("No generalizar MS, aminoácidos ni calcio; confirmar etiqueta.");
    expect(reasonForMissingValue(entrada())).toBeNull();
  });

  it("los diez campos de procedencia son el conjunto cerrado que usa la curaduría", () => {
    expect(FEED_PROVENANCE_FIELDS).toEqual([
      "dry_matter", "crude_protein", "energy", "calcium", "available_phosphorus",
      "total_phosphorus", "lysine", "met_cys", "fat", "crude_fiber",
    ]);
  });
});
```

- [ ] **Step 2: Correr el test y verificar que falla**

Run:

```bash
DATABASE_URL=postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci \
DEMO_ADMIN_PASSWORD=ci_local_test_only_12345 \
npx vitest run tests/feed-catalog-grouping.test.ts --reporter=dot
```

Expected: FAIL — no puede resolver `@/lib/feeding/feed-catalog-grouping`.

- [ ] **Step 3: Escribir el módulo**

Crear `src/lib/feeding/feed-catalog-grouping.ts`:

```ts
/**
 * Agrupación del catálogo de alimentos por alimento padre y estado, y procedencia
 * de cada valor nutricional (sub-proyecto A de
 * docs/plan-formulador-dietas-a-catalogo.md).
 *
 * Las 126 filas del maestro son 85 bases distintas: quien elige un alimento piensa
 * en "Maíz" y después en si lo tiene seco, molido o germinado. Este módulo es puro
 * para que el selector, la ficha y el explorador del catálogo compartan un solo
 * criterio en vez de tres ordenamientos distintos.
 */
import { findByIdInCatalog, type RowRole, type StandardFeedItem } from "@/lib/feeding/standard-feed-catalog";

export const FEED_FRACTION_LABELS: Record<string, string> = {
  grano: "Grano",
  plántula: "Plántula",
  harina: "Harina",
  torta: "Torta",
  salvado: "Salvado",
  semilla: "Semilla",
  raíz: "Raíz",
  tubérculo: "Tubérculo",
  rizoma: "Rizoma",
  cormo: "Cormo",
  hoja: "Hoja",
  tallo: "Tallo",
  larva: "Larva",
  prepupa: "Prepupa",
  lombriz: "Lombriz",
  pulpa: "Pulpa",
  fruto: "Fruto",
};

export const FEED_STATE_LABELS: Record<string, string> = {
  fresco: "Fresco",
  seco: "Seco",
  molido: "Molido",
  partido: "Partido",
  germinado: "Germinado",
  cocido: "Cocido",
  crudo: "Crudo",
  deshidratado: "Deshidratado",
  desgrasado: "Desgrasado",
  integral: "Integral",
  pelado: "Pelado",
  tratado: "Tratado",
  sin_tratar: "Sin tratar",
  hidropónico: "Hidropónico",
  ensilado: "Ensilado",
  peletizado: "Peletizado",
};

/** Claves del JSON de la columna "Fuente por campo": conjunto cerrado. */
export type FeedProvenanceField =
  | "dry_matter"
  | "crude_protein"
  | "energy"
  | "calcium"
  | "available_phosphorus"
  | "total_phosphorus"
  | "lysine"
  | "met_cys"
  | "fat"
  | "crude_fiber";

export const FEED_PROVENANCE_FIELDS: readonly FeedProvenanceField[] = [
  "dry_matter",
  "crude_protein",
  "energy",
  "calcium",
  "available_phosphorus",
  "total_phosphorus",
  "lysine",
  "met_cys",
  "fat",
  "crude_fiber",
];

export interface GroupableFeed {
  id: string;
  name: string;
  standardCatalogId?: string | null;
}

export interface ResolvedFeedBase {
  baseLabel: string;
  fractionLabel: string;
  stateLabel: string;
  stateNote: string | null;
  rowRole: RowRole;
  selectable: boolean;
}

/**
 * Alimento padre y estado de una fila. Un alimento propio de la granja (sin IG) no
 * tiene padre curado: su base es su propio nombre y sigue siendo seleccionable,
 * porque bloquearlo dejaría a la granja sin poder registrar lo que ya compró.
 */
export function resolveFeedBase(
  entry: GroupableFeed,
  catalog: readonly StandardFeedItem[],
): ResolvedFeedBase {
  const item = findByIdInCatalog(catalog, entry.standardCatalogId ?? entry.id);
  if (!item) {
    return {
      baseLabel: entry.name,
      fractionLabel: "",
      stateLabel: "",
      stateNote: null,
      rowRole: "alimento",
      selectable: true,
    };
  }
  return {
    baseLabel: item.baseLabel?.trim() || item.name,
    fractionLabel: item.fraction ? (FEED_FRACTION_LABELS[item.fraction] ?? item.fraction) : "",
    stateLabel: item.state ? (FEED_STATE_LABELS[item.state] ?? item.state) : "",
    stateNote: item.stateNote,
    rowRole: item.rowRole,
    selectable: item.rowRole === "alimento",
  };
}

export interface FeedBaseNote {
  id: string;
  name: string;
  texto: string;
}

export interface FeedBaseBucket<T extends GroupableFeed> {
  baseLabel: string;
  opciones: Array<{ feed: T; stateLabel: string; stateNote: string | null }>;
  notas: FeedBaseNote[];
}

/**
 * Agrupa por alimento padre. Los grupos salen ordenados alfabéticamente en español;
 * las opciones dentro de un grupo conservan el orden en que llegaron, que es el
 * orden en que la pantalla ya muestra la bodega o el catálogo.
 *
 * Las filas con rol `condicion` o `referencia` no son opciones: salen como nota del
 * grupo cuyo `base_label` coinciden, vengan o no de la lista de entrada (la nota la
 * aporta el catálogo, no la bodega).
 */
export function groupFeedsByBase<T extends GroupableFeed>(
  feeds: readonly T[],
  catalog: readonly StandardFeedItem[],
): Array<FeedBaseBucket<T>> {
  const buckets = new Map<string, FeedBaseBucket<T>>();
  const bucketOf = (baseLabel: string): FeedBaseBucket<T> => {
    const existente = buckets.get(baseLabel);
    if (existente) return existente;
    const nuevo: FeedBaseBucket<T> = { baseLabel, opciones: [], notas: [] };
    buckets.set(baseLabel, nuevo);
    return nuevo;
  };

  for (const feed of feeds) {
    const base = resolveFeedBase(feed, catalog);
    if (!base.selectable) continue;
    bucketOf(base.baseLabel).opciones.push({
      feed,
      stateLabel: base.stateLabel,
      stateNote: base.stateNote,
    });
  }

  const basesPresentes = new Set(buckets.keys());
  for (const item of catalog) {
    if (item.rowRole === "alimento") continue;
    const baseLabel = item.baseLabel?.trim() || item.name;
    if (!basesPresentes.has(baseLabel)) continue;
    bucketOf(baseLabel).notas.push({
      id: item.id,
      name: item.name,
      texto: item.stateNote?.trim() || item.risks?.trim() || item.compositionNotes?.trim() || item.name,
    });
  }

  return [...buckets.values()].sort((a, b) => a.baseLabel.localeCompare(b.baseLabel, "es"));
}

export interface FeedValueProvenance {
  /** Nombre corto de la fuente, para mostrar en la ficha. */
  fuente: string;
  url: string | null;
  fecha: string | null;
  veredicto: string | null;
  rango: string | null;
}

/** De dónde sale un valor: la fuente por campo manda sobre la URL de la fila. */
export function describeValueProvenance(
  item: StandardFeedItem,
  field: FeedProvenanceField,
): FeedValueProvenance | null {
  const porCampo = item.fieldSources?.[field]?.trim();
  const url = item.sourceUrl?.trim() || null;
  if (!porCampo && !url) return null;
  return {
    fuente: porCampo ?? nombreCortoDe(url as string),
    url,
    fecha: item.compositionReviewedAt,
    veredicto: item.fieldVerdict,
    rango: item.publishedRange,
  };
}

/** "https://www.feedtables.com/content/maize" → "feedtables.com/content/maize". */
function nombreCortoDe(url: string): string {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, "");
    return `${host}${parsed.pathname.replace(/\/$/, "")}`;
  } catch {
    return url;
  }
}

/**
 * Por qué un valor está ausente. El catálogo ya lo pide en sus propias notas
 * («no generalizar MS, aminoácidos ni calcio; confirmar etiqueta»), así que la ficha
 * muestra la razón en vez de un guion mudo.
 */
export function reasonForMissingValue(item: StandardFeedItem): string | null {
  return item.fieldVerdict?.trim() || item.compositionNotes?.trim() || null;
}
```

- [ ] **Step 4: Correr el test y verificar que pasa**

Run: el comando del Step 2.
Expected: PASS, 11 pruebas verdes.

Si `resolveFeedBase(catalogo[0], catalogo)` falla en el test "el ítem del catálogo se resuelve por su
propio id", la causa es que `StandardFeedItem` no declara `standardCatalogId`: la resolución usa
`entry.standardCatalogId ?? entry.id`, y `entry.id` de un ítem del catálogo ya es su `IG-###`. No añadir
un campo `standardCatalogId` a `StandardFeedItem` para arreglarlo.

- [ ] **Step 5: `tsc` en cero y commit**

Run: `npx tsc --noEmit` → sin salida.

```bash
git add src/lib/feeding/feed-catalog-grouping.ts tests/feed-catalog-grouping.test.ts
git commit -m "$(cat <<'EOF'
feat(nutricion): agrupación por alimento padre y procedencia por campo

Un módulo puro con el criterio que el selector, la ficha y el explorador del
catálogo van a compartir: alimento primero, estado después, y las advertencias
pegadas a un estado como nota del padre en vez de opción elegible. Las claves de
la fuente por campo quedan fijadas como conjunto cerrado para que la curaduría del
CSV y la ficha hablen de los mismos diez campos.
EOF
)"
```

**Correcciones dictadas tras la revisión de esta tarea (mandan sobre los bloques de código de arriba).**

1. `resolveFeedBase(entry, catalog)`: si `entry.standardCatalogId` viene poblado y **no** resuelve en
   `catalog`, la fila queda `selectable: false` con `rowRole: null`; solo un alimento propio de la granja
   (sin IG) conserva `selectable: true` con `rowRole: "alimento"`. Razón: el spec §6 no permite ofrecer un
   alimento cuyo rol se desconoce, y `/api/produccion/alimentacion/catalogo-estandar` sirve el maestro
   filtrado por `includeBlocked`. Consecuencia para las Tareas 6-8: **el consumidor pasa el maestro
   completo**, nunca la lista filtrada.
2. `describeValueProvenance` lee el valor del campo a través de una tabla `PROPIEDAD_DEL_CAMPO`
   (`as const satisfies Record<FeedProvenanceField, keyof StandardFeedItem>`) y devuelve `null` cuando el
   valor es NULL: sin valor no hay cita. La tabla es además el vínculo verificado entre las diez claves de
   campo y las diez columnas.
3. `FeedValueProvenance` gana `origen: "campo" | "fila"`; `url` solo viaja cuando la fuente por campo es ella
   misma una URL, y `fecha`/`veredicto`/`rango` quedan documentados como atributos de **fila**.
4. La clave de agrupación de `groupFeedsByBase` es `normalizeSearch(baseLabel)` (exportado desde
   `standard-feed-catalog.ts`: trim + NFD + sin marcas diacríticas + minúsculas es), de modo que «Maíz» y
   «maiz » son el mismo grupo; el `baseLabel` visible sigue siendo la forma curada. Una nota cuyo grupo no
   existe se descarta, y `FeedBaseNote.texto` es `string | null` (ya no repite el nombre como relleno).
5. `ResolvedFeedBase.rowRole` pasa a `RowRole | null`. Pruebas nuevas obligatorias: orden alfabético de los
   cubos (que falle si se cae el `.sort()`), vocabulario de `state`/`fraction` fuera de lista, rol
   `referencia`, clave normalizada cruzando acentos, IG no resoluble, cita nula sobre valor nulo y
   degradación con `base_label` todo NULL.
6. **Diferido a la Tarea 12:** el vocabulario de `row_role` no se valida en `src` (la columna es
   `varchar(24)` con cast ciego en `feed-master-repository.ts:86`); la tarea de cierre aserta el vocabulario
   de roles junto con las diez claves de campo.

### Task 6: `FeedSearchPicker` agrupado por alimento y estado

**Files:**
- Modify: `src/components/feeding/FeedSearchPicker.tsx:4` (import de lucide), `:114-145` (memos), `:188-201` (`<select>`), `:291-377` (lista del modal)
- Test: `tests/feed-catalog-agrupacion-ui.test.ts` (nuevo)

**Interfaces:**
- Consume de la Tarea 5: `groupFeedsByBase<T extends GroupableFeed>(feeds: readonly T[], catalog: readonly StandardFeedItem[]): Array<FeedBaseBucket<T>>`, con `FeedBaseBucket<T> = { baseLabel: string; opciones: Array<{ feed: T; stateLabel: string; stateNote: string | null }>; notas: Array<{ id: string; name: string; texto: string }> }`.
- Produce: nada nuevo. `SelectableFeedItem` ya satisface `GroupableFeed` por estructura (`id: string`, `name: string`, `standardCatalogId?: string | null`), así que no hay que tocar el tipo.

**Convención de tests de UI en este repo:** no hay jsdom ni `@testing-library`. Las pantallas se verifican con *tests de contrato de fuente* (`readFileSync` + `toContain` + orden de índices), como hace `tests/ux-breadcrumbs-nudge-tooltips.test.ts:13-38`. Este plan sigue esa convención: la lógica de agrupación ya está probada de verdad en `tests/feed-catalog-grouping.test.ts` (Tarea 5); aquí se prueba que la pantalla la cablea. No se añade infraestructura de renderizado, que está fuera del alcance de A.

- [ ] **Paso 1: Escribir el test que falla**

Crear `tests/feed-catalog-agrupacion-ui.test.ts`:

```ts
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/** Convención del repo para UI: contrato de fuente, no renderizado (ver `tests/ux-breadcrumbs-nudge-tooltips.test.ts`). */
function readSource(relPath: string): string {
  return readFileSync(path.join(process.cwd(), relPath), "utf8");
}

describe("El picker de alimentos agrupa por alimento padre y estado", () => {
  const picker = readSource("src/components/feeding/FeedSearchPicker.tsx");

  it("usa el módulo puro de agrupación", () => {
    expect(picker).toContain('from "@/lib/feeding/feed-catalog-grouping"');
    expect(picker).toContain("groupFeedsByBase");
  });

  it("el desplegable nativo agrupa con optgroup por alimento padre", () => {
    const memoIdx = picker.indexOf("selectGroups");
    expect(memoIdx).toBeGreaterThan(-1);
    expect(picker.indexOf("<optgroup")).toBeGreaterThan(memoIdx);
    expect(picker).not.toContain("{feeds.map((f) => {");
  });

  it("la lista del modal recorre los grupos, no la lista plana de resultados", () => {
    expect(picker).toContain("resultGroups.map");
    expect(picker).not.toContain("results.map((feed) => {");
    expect(picker).toContain("grupo.baseLabel");
  });

  it("muestra el estado como segundo nivel y su nota en tooltip", () => {
    expect(picker).toContain("{stateLabel && (");
    expect(picker).toContain("{stateNote && <Tooltip text={stateNote} />}");
  });

  it("las filas de condición y referencia salen como nota del padre y no se pueden elegir", () => {
    expect(picker).toContain("grupo.notas.map");
    expect(picker).not.toContain("onChange(nota.id)");
    expect(picker).not.toContain("onInspectFeed(nota)");
  });
});
```

- [ ] **Paso 2: Correrlo y ver que falla**

Run: `DATABASE_URL=postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci DEMO_ADMIN_PASSWORD=ci_local_test_only_12345 npx vitest run tests/feed-catalog-agrupacion-ui.test.ts --reporter=dot`
Expected: FAIL — este test no toca la BD, así que falla solo por las aserciones (`selectGroups` ausente, `results.map((feed) => {` presente).

- [ ] **Paso 3: Cablear la agrupación**

En `src/components/feeding/FeedSearchPicker.tsx`:

3a. Import de lucide (línea 4) — añadir `AlertTriangle`:

```tsx
import { AlertTriangle, BookOpen, Search, X } from "lucide-react";
```

3b. Import del módulo puro, junto a los demás imports de `@/lib/feeding/...`:

```tsx
import { groupFeedsByBase } from "@/lib/feeding/feed-catalog-grouping";
```

3c. Dos memos nuevos inmediatamente después del memo `results` (que hoy cierra en la línea 145). `results` no cambia: sigue siendo el filtro por especie y texto.

```tsx
  /** Alimento primero, estado después: el desplegable y la lista del modal leen de aquí. */
  const selectGroups = useMemo(() => groupFeedsByBase(feeds, feedCatalog), [feeds, feedCatalog]);
  const resultGroups = useMemo(() => groupFeedsByBase(results, feedCatalog), [results, feedCatalog]);
```

3d. Reemplazar el bloque `{feeds.map((f) => { ... })}` del `<select>` (líneas 189-200) por grupos. La línea 188 (`{allowEmpty && <option value="">{emptyLabel}</option>}`) se queda como está, encima:

```tsx
          {selectGroups.map((grupo) => (
            <optgroup key={grupo.baseLabel} label={grupo.baseLabel}>
              {grupo.opciones.map(({ feed, stateLabel }) => {
                const stockTxt =
                  feed.currentStock !== undefined && feed.currentStock !== null
                    ? ` (${formatFeedQuantity(feed.currentStock)} ${feed.unit} disp.)`
                    : "";
                return (
                  <option key={feed.id} value={feed.id}>
                    {stateLabel ? `${feed.name} · ${stateLabel}` : feed.name}
                    {stockTxt}
                  </option>
                );
              })}
            </optgroup>
          ))}
```

3e. Reemplazar el `results.map((feed) => { ... })` de la lista del modal (líneas 297-375) por el recorrido de grupos. **El markup de la fila (líneas 311-373) se mueve tal cual**, con dos cambios nombrados abajo; el envoltorio es nuevo:

```tsx
              <div className="space-y-5">
                {resultGroups.map((grupo) => (
                  <div key={grupo.baseLabel} className="space-y-2">
                    <p className="flex flex-wrap items-baseline gap-x-2 font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--iw-semantic-action-primary)]">
                      {grupo.baseLabel}
                      <span className="font-sans text-[10px] font-semibold normal-case tracking-normal text-[var(--iw-semantic-text-secondary)]">
                        {grupo.opciones.length} {grupo.opciones.length === 1 ? "presentación" : "presentaciones"}
                      </span>
                    </p>

                    {grupo.opciones.map(({ feed, stateLabel, stateNote }) => {
                      const thumb = resolveEffectiveFeedProfile(
                        {
                          name: feed.name,
                          feedType: feed.feedType,
                          catalogGroup: feed.catalogGroup,
                          standardCatalogId: feed.standardCatalogId,
                          imageUrl: feed.imageUrl,
                        },
                        feedCatalog,
                      ).imageUrl;
                      const regional = normalizeRegionalNamesList(feed.regionalNames);
                      const isSelected = feed.id === value;
                      return (
                        /* COPIAR LITERALMENTE DEL ARCHIVO el <div key={feed.id} ...> completo que hoy
                           ocupan las líneas 311-373 (`git show HEAD:src/components/feeding/FeedSearchPicker.tsx`
                           si ya se empezó a editar). No reescribirlo ni reordenar sus clases: se mueve tal
                           cual, y lo único nuevo dentro de él es el chip de estado y su tooltip de 3e. */
                      );
                    })}

                    {grupo.notas.length > 0 && (
                      <ul className="space-y-1.5">
                        {grupo.notas.map((nota) => (
                          <li
                            key={nota.id}
                            className="flex items-start gap-2 rounded-lg border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-subtle)] px-3 py-2 text-[11px] leading-relaxed text-[var(--iw-semantic-text-secondary)]"
                          >
                            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>
                              <strong className="font-semibold text-[var(--iw-semantic-text-primary)]">{nota.name}.</strong>{" "}
                              {nota.texto}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
```

Los dos únicos cambios dentro del markup movido, ambos en el `<div className="flex flex-wrap items-center gap-1.5">` que hoy contiene el nombre y el código IG (líneas 327-336). Se insertan **después** del bloque `{feed.standardCatalogId && (...)}`:

```tsx
                          {stateLabel && (
                            <span className="rounded-full border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-page)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--iw-semantic-text-secondary)]">
                              {stateLabel}
                            </span>
                          )}
                          {stateNote && <Tooltip text={stateNote} />}
```

3f. El estado vacío (líneas 292-296) no cambia: sigue condicionado a `results.length === 0`, que es la lista filtrada antes de agrupar. La rama `else` es ahora el `<div className="space-y-5">` de 3e.

**Tono:** la nota del padre usa superficie neutra (`bg-subtle`, texto secundario) y el icono es un triángulo, no un cartel rojo. Es una advertencia sanitaria real (solanina, HCN, inhibidores de tripsina), no una duda sobre un número: el rojo se reserva para errores, y la decisión de producto del spec §2 es no subir la incertidumbre percibida.

- [ ] **Paso 4: Correr el test y los tipos**

Run: `DATABASE_URL=postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci DEMO_ADMIN_PASSWORD=ci_local_test_only_12345 npx vitest run tests/feed-catalog-agrupacion-ui.test.ts tests/feed-catalog-grouping.test.ts --reporter=dot`
Expected: PASS (6 + 11 tests).

Run: `npx tsc --noEmit`
Expected: cero errores. Si `optgroup`/`option` dan error de anidamiento, el problema es que quedó un `<option>` fuera del `<optgroup>`: revisar 3d.

- [ ] **Paso 5: Verificar que el diff no reescribió la fila**

Run: `git diff --stat src/components/feeding/FeedSearchPicker.tsx && git diff -U0 src/components/feeding/FeedSearchPicker.tsx | grep -c "^-"`
Expected: el bloque movido aparece como eliminación + adición idénticas; comprobar a ojo en el diff que las líneas 311-373 originales no cambiaron más que por el chip de estado y el tooltip. Si el diff muestra cambios de estilo o de clases en la fila, revertirlos.

- [ ] **Paso 6: Commit**

```bash
git add src/components/feeding/FeedSearchPicker.tsx tests/feed-catalog-agrupacion-ui.test.ts
git commit -m "$(cat <<'EOF'
feat(alimentacion): agrupar el picker de alimentos por alimento padre y estado

Las 126 filas del maestro son 85 alimentos: el desplegable y el buscador pasan
a mostrar el alimento primero y la presentación después, con la nota del estado
en tooltip. Las filas con rol condicion o referencia dejan de ser elegibles y
aparecen como nota del padre.
EOF
)"
```

### Task 7: `FeedFichaModal` con *Alimento y estado* y *De dónde sale cada valor*

**Files:**
- Modify: `src/components/feeding/FeedFichaModal.tsx:127-190` (bloque de resolución, donde ya vive `const std = findByIdInCatalog(feedCatalog, feed.standardCatalogId);`), `:332-359` (perfil nutricional)
- Test: `tests/feed-catalog-agrupacion-ui.test.ts` (se amplía)

**Interfaces:**
- Consume de la Tarea 5: `resolveFeedBase(entry: GroupableFeed, catalog: readonly StandardFeedItem[]): ResolvedFeedBase` con `{ baseLabel, fractionLabel, stateLabel, stateNote, rowRole, selectable }`; `describeValueProvenance(item: StandardFeedItem, field: FeedProvenanceField): FeedValueProvenance | null` con `{ fuente, url, fecha, veredicto, rango }`; `reasonForMissingValue(item: StandardFeedItem): string | null`; el tipo `FeedProvenanceField`.
- Produce: nada nuevo.

- [ ] **Paso 1: Añadir las aserciones que fallan**

Añadir al final de `tests/feed-catalog-agrupacion-ui.test.ts`, dentro del archivo pero como un `describe` nuevo:

```ts
describe("La ficha del alimento dice de dónde sale cada valor", () => {
  const ficha = readSource("src/components/feeding/FeedFichaModal.tsx");

  it("muestra el bloque Alimento y estado con la nota del estado", () => {
    expect(ficha).toContain('from "@/lib/feeding/feed-catalog-grouping"');
    expect(ficha).toContain("resolveFeedBase(std, feedCatalog)");
    expect(ficha).toContain("Alimento y estado");
    expect(ficha).toContain("base.stateNote");
  });

  it("muestra el bloque De dónde sale cada valor con fuente y fecha de consulta", () => {
    expect(ficha).toContain("De dónde sale cada valor");
    expect(ficha).toContain("describeValueProvenance");
    expect(ficha).toContain("consultada el");
  });

  it("un valor ausente muestra el motivo del veredicto en vez de un guion mudo", () => {
    expect(ficha).toContain("reasonForMissingValue(std)");
    expect(ficha).toContain("esMotivo");
    expect(ficha).not.toContain('value: dmPct !== null ? `${dmPct}%` : "—"');
  });
});
```

- [ ] **Paso 2: Correrlo y ver que falla**

Run: `DATABASE_URL=postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci DEMO_ADMIN_PASSWORD=ci_local_test_only_12345 npx vitest run tests/feed-catalog-agrupacion-ui.test.ts --reporter=dot`
Expected: FAIL en las tres aserciones nuevas; las seis de la Tarea 6 siguen en PASS.

- [ ] **Paso 3: Importar el módulo y derivar los datos**

3a. Import, junto a los demás de `@/lib/feeding/...`:

```tsx
import {
  describeValueProvenance,
  reasonForMissingValue,
  resolveFeedBase,
  type FeedProvenanceField,
} from "@/lib/feeding/feed-catalog-grouping";
```

3b. Después de la línea `const std = findByIdInCatalog(feedCatalog, feed.standardCatalogId);` (hoy la 130), añadir **solo** estas dos líneas:

```tsx
  const base = std ? resolveFeedBase(std, feedCatalog) : null;
  const motivoAusencia = std ? reasonForMissingValue(std) : null;
```

3c. **Después** de las declaraciones de `dmPct`, `pbAsFed`, `pbDm`, `energy`, `ca`, `phos` y `fiber` (hoy 168-185) y antes del `return`, añadir el array y su derivación:

```tsx
  /** Solo los seis valores que la ficha ya muestra: los otros cuatro campos curados no tienen métrica aquí. */
  const VALORES_CON_CAMPO: Array<{ label: string; field: FeedProvenanceField; valor: string | null }> = [
    { label: "Materia Seca", field: "dry_matter", valor: dmPct !== null ? `${dmPct}%` : null },
    {
      label: "Proteína (MS)",
      field: "crude_protein",
      valor: pbDm !== null ? `${pbDm}%` : pbAsFed !== null ? `${pbAsFed}% tal cual` : null,
    },
    { label: "Energía EM", field: "energy", valor: energy !== null ? `${energy} kcal` : null },
    { label: "Calcio", field: "calcium", valor: ca !== null ? `${ca}%` : null },
    { label: "Fósforo disp.", field: "available_phosphorus", valor: phos !== null ? `${phos}%` : null },
    { label: "Fibra bruta", field: "crude_fiber", valor: fiber !== null ? `${fiber}%` : null },
  ];
  const procedencia = std
    ? VALORES_CON_CAMPO.flatMap((metrica) => {
        if (metrica.valor === null) return [];
        const dato = describeValueProvenance(std, metrica.field);
        return dato ? [{ label: metrica.label, valor: metrica.valor, dato }] : [];
      })
    : [];
```

Poner 3c junto a `std` falla `tsc` por uso antes de declaración.

- [ ] **Paso 4: Los dos bloques nuevos y el motivo en el perfil nutricional**

4a. Reemplazar el bloque `{/* Perfil nutricional */}` completo (líneas 332-359) por los tres bloques siguientes, en este orden: *Alimento y estado*, *Aporte nutricional*, *De dónde sale cada valor*.

```tsx
        {/* Alimento y estado */}
        {base && (
          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--iw-semantic-text-secondary)]">
              Alimento y estado
            </h3>
            <div className="rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-3">
              <p className="text-sm font-bold text-[var(--iw-semantic-text-primary)]">{base.baseLabel}</p>
              {(base.fractionLabel || base.stateLabel) && (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {base.fractionLabel && (
                    <span className="rounded-full border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-page)] px-2.5 py-1 text-[11px] font-semibold text-[var(--iw-semantic-text-secondary)]">
                      {base.fractionLabel}
                    </span>
                  )}
                  {base.stateLabel && (
                    <span className="rounded-full border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-page)] px-2.5 py-1 text-[11px] font-semibold text-[var(--iw-semantic-text-secondary)]">
                      {base.stateLabel}
                    </span>
                  )}
                </div>
              )}
              {base.stateNote && (
                <p className="mt-2 text-xs leading-relaxed text-[var(--iw-semantic-text-secondary)]">{base.stateNote}</p>
              )}
            </div>
          </div>
        )}

        {/* Perfil nutricional */}
        <div>
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--iw-semantic-text-secondary)]">
            Aporte nutricional (base seca % MS)
          </h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {VALORES_CON_CAMPO.map((metric) => {
              const esMotivo = metric.valor === null && motivoAusencia !== null;
              return (
                <div
                  key={metric.label}
                  className="rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-2.5 text-center"
                >
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--iw-semantic-text-secondary)]">
                    {metric.label}
                  </p>
                  <p
                    className={
                      esMotivo
                        ? "mt-1 text-[11px] font-medium leading-snug text-[var(--iw-semantic-text-secondary)]"
                        : "mt-1 text-sm font-bold text-[var(--iw-semantic-text-primary)] tabular-nums"
                    }
                  >
                    {metric.valor ?? motivoAusencia ?? "—"}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* De dónde sale cada valor */}
        {procedencia.length > 0 && (
          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--iw-semantic-text-secondary)]">
              De dónde sale cada valor
            </h3>
            <ul className="space-y-1.5">
              {procedencia.map((fila) => (
                <li
                  key={fila.label}
                  className="flex flex-wrap items-baseline gap-x-2 rounded-lg border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] px-3 py-2 text-xs text-[var(--iw-semantic-text-secondary)]"
                >
                  <span className="font-semibold text-[var(--iw-semantic-text-primary)]">{fila.label}</span>
                  <span className="font-bold tabular-nums text-[var(--iw-semantic-text-primary)]">{fila.valor}</span>
                  <span>· {fila.dato.fuente}</span>
                  {fila.dato.fecha && <span>· consultada el {fila.dato.fecha}</span>}
                  {fila.dato.rango && <span>· rango publicado: {fila.dato.rango}</span>}
                </li>
              ))}
            </ul>
            {std?.fieldVerdict && (
              <p className="mt-2 text-[11px] leading-relaxed text-[var(--iw-semantic-text-secondary)]">{std.fieldVerdict}</p>
            )}
          </div>
        )}
```

4b. El enlace *Fuente técnica de referencia* del bloque de acciones (líneas 364-374) se queda como está: apunta a `sourceUrl`, que sigue siendo la URL de la fila.

**Tono:** se nombra la fuente y la fecha en positivo («tabla INRAE/CIRAD-AFZ · consultada el 2026-12-24»). Ningún semáforo, ningún color de alerta, ninguna etiqueta de duda sobre el número. Lo que no se afirma es la verificación: `formulation_status` sigue mostrando su valor real donde ya se muestra.

4c. **Gate del botón *Añadir a bodega*, dictado tras la revisión de la Tarea 6.** La línea 740 hoy es
`{onAddStandardFeed && !item.isBlocked && (`: explora el maestro y ofrece añadir cualquier fila no bloqueada,
incluidas las 6 `condicion` y la `referencia`. El spec §6 prohíbe que esas filas se ofrezcan como alimento, y
el explorador de fichas es una de las dos puertas de entrada (la otra es el picker). Cambiar a

```tsx
                    {onAddStandardFeed && !item.isBlocked && item.rowRole === "alimento" && (
```

y añadir al test de contrato de fuente de esta tarea la aserción
`expect(ficha).toContain('!item.isBlocked && item.rowRole === "alimento"')`. No se toca la otra puerta
(`route.ts`): la validación del servidor se fijará en el cierre (Tarea 12), para no cambiar un contrato de API
a mitad de rama.

4d. **Cabecera del explorador: dejar de afirmar que son 126 alimentos.** Medido sobre `cead915`: el
`FeedCatalogExplorerModal` del mismo archivo (comienza en la línea 417) **sí** lista el maestro —`filteredStandard`
en `:466-474` con `includeBlocked: true`, grid en `:666`— y su botón de pestaña dice
`Catálogo estándar de referencia ({feedCatalog.length})` en `:507`, o sea «126» leídos. La tabla de alcance de la
Tarea 8 afirmaba lo contrario; queda corregida abajo. Cambio mínimo y suficiente en `:507`:

```tsx
            Catálogo estándar ({basesDelMaestro} alimentos · {feedCatalog.length} filas)
```

con el memo junto a los otros del componente (línea 438 en adelante):

```tsx
  const basesDelMaestro = useMemo(() => groupFeedsByBase(feedCatalog, feedCatalog).length, [feedCatalog]);
```

Hoy eso da «119 alimentos · 126 filas» (las 7 de rol no crean cubo) y tras las oleadas converge al número real
de bases. El test de contrato de fuente de esta tarea añade `expect(ficha).toContain("basesDelMaestro")` y
`expect(ficha).toContain('!item.isBlocked && item.rowRole === "alimento"')`. **El grid de tarjetas del
explorador no se regroupa en A** — es superficie de búsqueda con filtros, y
lo que exigía el spec §6 ahí es el recuento honesto, la ficha agrupada y que no se pueda añadir una fila de
condición; dictado y coste en el ledger.

- [ ] **Paso 5: Correr tests y tipos**

Run: `DATABASE_URL=postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci DEMO_ADMIN_PASSWORD=ci_local_test_only_12345 npx vitest run tests/feed-catalog-agrupacion-ui.test.ts tests/feed-catalog-grouping.test.ts --reporter=dot`
Expected: PASS (9 + 21). Los conteos del brief original (9 + 11) quedaron viejos: la ronda 1 de la Tarea 5 dejó
`feed-catalog-grouping.test.ts` en 21 `it`, y la de la Tarea 6 sube `feed-catalog-agrupacion-ui.test.ts` de 5 a
7. Verificar con `grep -cE "^\s*it\(" <archivo>` en vez de confiar en el número.

Run: `npx tsc --noEmit`
Expected: cero errores.

- [ ] **Paso 6: Commit**

```bash
git add src/components/feeding/FeedFichaModal.tsx tests/feed-catalog-agrupacion-ui.test.ts
git commit -m "$(cat <<'EOF'
feat(alimentacion): la ficha del alimento dice de dónde sale cada valor

Bloque Alimento y estado (padre, fracción, estado y su nota) y bloque De dónde
sale cada valor (fuente, fecha de consulta y rango publicado). Un valor ausente
muestra el motivo del veredicto en vez de un guion mudo.
EOF
)"
```

### Task 8: Mismo criterio donde se consulta el maestro, y verificación visual

**Files:**
- Modify: `src/app/(app)/produccion/_components/AlimentacionTab.tsx:328` (import del hook), `:582-590` (`filteredStandardCatalog`), `:2188-2350` (grid del catálogo) y el texto de la cabecera de ese grid
- Test: `tests/feed-catalog-agrupacion-ui.test.ts` (se amplía)

**Interfaces:**
- Consume de la Tarea 5: `groupFeedsByBase`. De la Tarea 4: `StandardFeedItem.rowRole`, `.baseLabel`, `.stateLabel` no existe —el estado resuelto sale de `resolveFeedBase`, que `groupFeedsByBase` ya aplica por dentro.
- Produce: nada nuevo.

**Qué se midió antes de decidir el alcance.** El spec §6 nombra tres pantallas. El recorrido real del maestro es:

| Pantalla | Uso del maestro | Qué exige la agrupación |
|---|---|---|
| `AlimentacionTab.tsx:328` | Lista el catálogo completo en un grid (`filteredStandardCatalog`, `:582-590`) y aplica una fila al registro (`applyStandardFeed`, `:592-614`) | Sí: agrupar el grid y corregir el texto «{feedCatalog.length} ingredientes · IG-001 a IG-126» |
| `QuickCaptureModal.tsx:1984` y `:2881` | Monta `FeedSearchPicker` y `FeedFichaModal` | No hace falta tocarlo: hereda las Tareas 6 y 7 |
| `AlimentacionInventoryClient.tsx:82` y `almacen/page.tsx:122` | Solo `resolveEffectiveFeedProfile(...).imageUrl` para la miniatura, y montan `FeedFichaModal` (`:324` y `:548`) | No hace falta tocarlos: no listan el maestro, listan la bodega de la granja; la ficha agrupada les llega de la Tarea 7 |

Esta tabla corregía al spec §6, que suponía que las tres pantallas consultan el maestro para listar. **Se
corrige a su vez esta corrección, medida sobre `cead915`:** hay una cuarta superficie que lista el maestro —el
`FeedCatalogExplorerModal` de `src/components/feeding/FeedFichaModal.tsx:417-761` (`filteredStandard` en
`:466-474`, grid en `:666`, botón con `{feedCatalog.length}` en `:507`)— y su recuento honesto, su gate de
añadido y su memo `basesDelMaestro` entran en la **Tarea 7** (pasos 4c y 4d), no aquí, porque esa tarea ya abre
el archivo. `AlimentacionTab` sigue siendo la única *página* que lista el maestro sin modal de por medio.

- [ ] **Paso 1: Añadir las aserciones que fallan**

Añadir a `tests/feed-catalog-agrupacion-ui.test.ts`:

```ts
describe("La pantalla de alimentación agrupa el catálogo y no lo cuenta como si fueran alimentos distintos", () => {
  const tab = readSource("src/app/(app)/produccion/_components/AlimentacionTab.tsx");

  it("agrupa el grid del catálogo por alimento padre", () => {
    expect(tab).toContain('from "@/lib/feeding/feed-catalog-grouping"');
    expect(tab).toContain("groupFeedsByBase(filteredStandardCatalog, feedCatalog)");
    expect(tab).toContain("catalogGroups.map");
  });

  it("no ofrece como elegibles las filas de condición ni de referencia", () => {
    expect(tab).toContain("grupo.notas.map");
    expect(tab).not.toContain("applyStandardFeed(nota.id)");
  });

  it("la cabecera distingue alimentos de presentaciones", () => {
    expect(tab).toContain("alimentos ·");
    expect(tab).not.toContain("ingredientes · IG-001 a IG-126");
  });
});
```

- [ ] **Paso 2: Correrlo y ver que falla**

Run: `DATABASE_URL=postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci DEMO_ADMIN_PASSWORD=ci_local_test_only_12345 npx vitest run tests/feed-catalog-agrupacion-ui.test.ts --reporter=dot`
Expected: FAIL en las tres nuevas; las nueve anteriores en PASS.

- [ ] **Paso 3: Agrupar el grid**

3a. Import en `AlimentacionTab.tsx`, junto al de `useStandardFeedCatalog`:

```tsx
import { groupFeedsByBase } from "@/lib/feeding/feed-catalog-grouping";
```

3b. Memo nuevo inmediatamente después de `filteredStandardCatalog` (que hoy cierra en la línea 590). `filteredStandardCatalog` no cambia: sigue filtrando por `catalogSearch`, `catalogGroup` y `catalogSpecies`.

```tsx
  /** Alimento primero, presentación después: el grid del catálogo lee de aquí. */
  const catalogGroups = useMemo(
    () => groupFeedsByBase(filteredStandardCatalog, feedCatalog),
    [filteredStandardCatalog, feedCatalog],
  );
```

3c. En el grid (líneas 2188-2350): el mapa plano de filas se convierte en un mapa de grupos. **La tarjeta de cada alimento se mueve tal cual** —incluidos su botón de aplicar (`applyStandardFeed(item.id)`) y su miniatura— dentro de `grupo.opciones.map(({ feed }) => ...)`, renombrando la variable local del mapa a `feed` o adaptando las referencias al nombre que ya usa la tarjeta. El envoltorio nuevo es:

```tsx
              <div className="space-y-6">
                {catalogGroups.map((grupo) => (
                  <section key={grupo.baseLabel} aria-labelledby={`base-${grupo.baseLabel}`} className="space-y-2">
                    <h4
                      id={`base-${grupo.baseLabel}`}
                      className="flex flex-wrap items-baseline gap-x-2 font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--iw-semantic-action-primary)]"
                    >
                      {grupo.baseLabel}
                      <span className="font-sans text-[10px] font-semibold normal-case tracking-normal text-[var(--iw-semantic-text-secondary)]">
                        {grupo.opciones.length} {grupo.opciones.length === 1 ? "presentación" : "presentaciones"}
                      </span>
                    </h4>

                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {grupo.opciones.map(({ feed, stateLabel, stateNote }) => (
                        /* COPIAR LITERALMENTE DEL ARCHIVO la tarjeta de alimento existente (el elemento que
                           hoy mapea `filteredStandardCatalog` dentro del grid, con su botón
                           `applyStandardFeed(item.id)` y su miniatura). No reescribirla: se mueve tal cual y
                           se adapta el nombre de la variable local del mapa (`feed`), más el chip de estado y
                           su tooltip junto al nombre, igual que en el picker (Tarea 6, paso 3e). */
                      ))}
                    </div>

                    {grupo.notas.length > 0 && (
                      <ul className="space-y-1.5">
                        {grupo.notas.map((nota) => (
                          <li
                            key={nota.id}
                            className="flex items-start gap-2 rounded-lg border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-subtle)] px-3 py-2 text-[11px] leading-relaxed text-[var(--iw-semantic-text-secondary)]"
                          >
                            <span>
                              <strong className="font-semibold text-[var(--iw-semantic-text-primary)]">{nota.name}.</strong>{" "}
                              {nota.texto}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                ))}
              </div>
```

Las columnas del grid (`sm:grid-cols-2 lg:grid-cols-3`) se toman de la clase que ya tenga el grid existente: si hoy es otra cosa, se conserva la existente y solo se añade el envoltorio por grupo.

3d. La cabecera del grid cambia de contar filas a contar alimentos. Buscar el texto literal `Base estandarizada de alimentos` y dejarlo así, con `bases` derivado de los grupos del catálogo completo, no de los filtrados:

```tsx
  const basesDelCatalogo = useMemo(() => groupFeedsByBase(feedCatalog, feedCatalog).length, [feedCatalog]);
```

```tsx
Base estandarizada de alimentos ({basesDelCatalogo} alimentos · {feedCatalog.length} presentaciones)
```

- [ ] **Paso 4: Correr tests y tipos**

Run: `DATABASE_URL=postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci DEMO_ADMIN_PASSWORD=ci_local_test_only_12345 npx vitest run tests/feed-catalog-agrupacion-ui.test.ts tests/standard-feed-catalog-validation.test.ts tests/feed-master-repository.test.ts --reporter=dot`
Expected: PASS. Los dos últimos no deben moverse: el catálogo sigue teniendo 126 filas y los pins de IG-015 siguen intactos.

Run: `npx tsc --noEmit`
Expected: cero errores.

- [ ] **Paso 5: Verificación visual en el navegador**

Levantar el dev server en el puerto 3005 si no está corriendo y comprobar con la skill `playwright-skill` (`cd .agents/skills/playwright-skill && node run.js /tmp/playwright-test-agrupacion.js`, script con `headless: false` y `TARGET_URL = 'http://127.0.0.1:3005'`), con la sesión demo autenticada:

1. `/produccion` → pestaña Alimentación → el grid del catálogo muestra encabezados de alimento con sus presentaciones debajo, y la cabecera dice «N alimentos · 126 presentaciones».
2. Abrir el picker («Buscar alimento») → el desplegable nativo tiene `optgroup`, la lista del modal está agrupada, y al escribir «yuca» aparece *Yuca* con sus estados y la nota de *Yuca sin tratar* al pie del grupo, sin botón «Elegir».
3. «Ver ficha» de *Maíz amarillo* → bloque *Alimento y estado* con «Maíz / Grano / Seco» y bloque *De dónde sale cada valor* con fuente y fecha.
4. «Ver ficha» de un concentrado comercial → los valores ausentes muestran el motivo, no un guion.

Capturas en `/tmp/` a 1200×750. **Si la sesión autenticada no se puede establecer**, no se fabrica la verificación: se registra en el mensaje del commit que la comprobación visual quedó pendiente y por qué, y se cierra la tarea con las pruebas de contrato de fuente y `tsc` como evidencia.

- [ ] **Paso 6: Commit**

```bash
git add "src/app/(app)/produccion/_components/AlimentacionTab.tsx" tests/feed-catalog-agrupacion-ui.test.ts
git commit -m "$(cat <<'EOF'
feat(alimentacion): el grid del catálogo agrupa por alimento y cuenta alimentos, no filas

La única pantalla que lista el maestro pasa al mismo criterio del picker: alimento
primero, presentación después, notas del padre al pie. La cabecera deja de llamar
«126 ingredientes» a lo que son 85 alimentos en 126 presentaciones.

QuickCaptureModal hereda el picker y la ficha; el inventario de alimentación y el
almacén solo consultan el maestro por la miniatura, así que no tienen nada que agrupar.
EOF
)"
```

### Task 9: Oleada D1 — los 42 alimentos que sostienen una ración

**Files:**
- Modify: `docs/Catalogos/Catalogo Alimentos.csv` (42 filas), `db/seed/feed-master-canonical.sql` (regenerado)
- Test: `tests/feed-composition-provenance.test.ts` (se amplía)

**Interfaces:**
- Consume de la Tarea 2: `npx tsx scripts/apply-feed-master-curation.ts --patch <archivo.json>`, donde el JSON es `Array<{ id: string; set: Record<string, string> }>` y las claves de `set` son **etiquetas de columna del CSV** (`"MS %"`, `"EM kcal/kg MS"`, `"Fecha consulta"`, …). Todo valor escrito por el parche sale comillado, así que la coma decimal (`"86,30"`) no rompe el formato.
- Consume de la Tarea 3: las nueve columnas nuevas ya existen en el CSV y el cargador las mapea.
- Produce: la BD de trabajo y el dump con la composición de D1 curada.

**Alcance de la oleada (42 filas, ids contiguos):**

| Grupo | Ids | Filas |
|---|---|---|
| Cereales y semillas | IG-015 … IG-034 | 20 |
| Minerales y aditivos | IG-114 … IG-119 | 6 |
| Recuperados y subproductos | IG-107 … IG-113 | 7 |
| Insectos y anélidos | IG-006 … IG-014 | 9 |

**Reglas de investigación (spec §4, sin excepciones).** Ningún número entra sin haberlo leído de la fuente en la misma sesión de trabajo:

1. Se abre la `URL fuente` de la fila y se copia de la página. Se anota `Fecha consulta` con la fecha real del día de trabajo.
2. Veredicto por campo: `tabla` (la fuente publica el valor para ese alimento y esa especie → valor exacto), `rango` (publica un intervalo → punto medio en la celda e intervalo literal en `Rango publicado`, y `Calidad de evidencia` pasa a `PROXY` o `TABLA PARCIAL`), o `no_generalizable` (depende del lote, del fabricante o del proceso → celda vacía con la razón escrita en `Notas de composición`).
3. Si la fuente da MJ: `kcal = MJ × 238.846`, y `Notas de composición` registra el factor y el valor original en MJ.
4. Si dos fuentes discrepan: se conserva la más conservadora para uso aviar y se anotan las dos en `Notas de composición`.
5. Los valores existentes de `MS %` y `PB % MS` se contrastan contra su fuente citada; solo se cambian si la fuente dice otra cosa, y cada cambio queda dicho en `Notas de composición`.
6. Prohibido interpolar: no se llena un hueco con el valor de un alimento parecido (maíz amarillo ≠ maíz blanco; BSF integral ≠ BSF desgrasada).
7. `Veredicto por campo` es un literal compacto por campo, p. ej. `EM: tabla (INRAE/CIRAD-AFZ, aves); Lis: tabla; Ca: rango 5-8% MS`.
8. `Fuente por campo` es un objeto JSON con **las diez claves cerradas** (`dry_matter`, `crude_protein`, `energy`, `calcium`, `available_phosphorus`, `total_phosphorus`, `lysine`, `met_cys`, `fat`, `crude_fiber`) y solo las que difieren de la `URL fuente` de la fila. En el JSON del parche va como cadena escapada: `"{\"energy\":\"feedtables.com/content/maize (INRAE/CIRAD-AFZ)\"}"`.

**Qué publica cada fuente (medido en la sesión de diseño).** `feedtables.com` (INRAE/CIRAD-AFZ) publica tablas con energía por especie y aminoácidos digestibles: de ahí salen los valores `tabla` de la avicultura convencional. Feedipedia, para un alimento no convencional (larva BSF, lombriz, subproductos locales), publica rangos en prosa y casi nunca aminoácidos digestibles: ahí el veredicto correcto es `rango`, y para lisina suele ser `no_generalizable`. Las 9 filas con fuente Hy-Line son curvas y referencias de ponedora, no composición de ingrediente: no se les inventa perfil.

**Si una página no se deja extraer** (p. ej. `feedtables.com/content/maize` devuelve 250 000 caracteres y la extracción sale truncada): `WebFetch` guarda el contenido completo en un archivo local y lo dice en su salida; leer ese archivo con `Read`/`Grep` buscando la especie (`poultry`, `broiler`) y el nutriente, en vez de volver a pedir la página.

- [ ] **Paso 1: Medir la cobertura de partida**

```bash
export DATABASE_URL=$(grep '^DATABASE_URL=' .env.local | cut -d= -f2- | sed 's|/el_gallinero$|/el_gallinero_test|')
psql "$DATABASE_URL" -c "SELECT count(*) FILTER (WHERE dry_matter_pct IS NOT NULL) AS ms, count(*) FILTER (WHERE crude_protein_dm_pct IS NOT NULL) AS pb, count(*) FILTER (WHERE energy_kcal_kg_dm IS NOT NULL) AS em, count(*) FILTER (WHERE calcium_dm_pct IS NOT NULL) AS ca, count(*) FILTER (WHERE available_phosphorus_dm_pct IS NOT NULL) AS p_disp, count(*) FILTER (WHERE total_phosphorus_dm_pct IS NOT NULL) AS p_total, count(*) FILTER (WHERE lysine_dig_dm_pct IS NOT NULL) AS lis, count(*) FILTER (WHERE met_cys_dig_dm_pct IS NOT NULL) AS met_cys, count(*) FILTER (WHERE fat_dm_pct IS NOT NULL) AS grasa, count(*) FILTER (WHERE crude_fiber_dm_pct IS NOT NULL) AS fibra FROM public.feed_master_items;"
```

Expected: la base del spec §1 — `ms 44, pb 44, em 7, ca 17, lis 5, met_cys 5, p_disp 4, fibra 6`. Anotar la salida: es el «antes» de la tabla de cobertura que se publica en la Tarea 12.

- [ ] **Paso 2: Añadir la aserción global de procedencia (falla hasta que la oleada esté curada)**

Añadir a `tests/feed-composition-provenance.test.ts`:

```ts
const CAMPOS_NUTRICIONALES = [
  "dry_matter_pct",
  "crude_protein_dm_pct",
  "energy_kcal_kg_dm",
  "calcium_dm_pct",
  "available_phosphorus_dm_pct",
  "total_phosphorus_dm_pct",
  "lysine_dig_dm_pct",
  "met_cys_dig_dm_pct",
  "fat_dm_pct",
  "crude_fiber_dm_pct",
] as const;

describe("Contrato de procedencia (spec §4 y §7.1)", () => {
  it("todo valor nutricional no nulo tiene fecha de consulta, fuente y veredicto en su fila", async () => {
    const condicion = CAMPOS_NUTRICIONALES.map(
      (campo) => `(${campo} IS NOT NULL AND (composition_reviewed_at IS NULL OR source_url IS NULL OR field_verdict IS NULL))`,
    ).join(" OR ");
    const { rows } = await pool.query(`SELECT id FROM public.feed_master_items WHERE ${condicion} ORDER BY id`);
    expect(rows.map((fila) => fila.id)).toEqual([]);
  });

  it("field_sources solo usa las diez claves cerradas", async () => {
    const { rows } = await pool.query(
      "SELECT id, field_sources FROM public.feed_master_items WHERE field_sources IS NOT NULL ORDER BY id",
    );
    const permitidas = new Set<string>([
      "dry_matter",
      "crude_protein",
      "energy",
      "calcium",
      "available_phosphorus",
      "total_phosphorus",
      "lysine",
      "met_cys",
      "fat",
      "crude_fiber",
    ]);
    for (const fila of rows) {
      for (const clave of Object.keys(fila.field_sources as Record<string, string>)) {
        expect(permitidas.has(clave), `${fila.id} usa la clave fuera de vocabulario "${clave}"`).toBe(true);
      }
    }
  });
});
```

- [ ] **Paso 3: Correrlo y ver que falla**

Run: `DATABASE_URL=postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci DEMO_ADMIN_PASSWORD=ci_local_test_only_12345 npx vitest run tests/feed-composition-provenance.test.ts --reporter=dot`
Expected: FAIL en la primera aserción (hay 44 filas con `MS %` y sin `composition_reviewed_at`). La segunda pasa si todavía no hay `field_sources`.

- [ ] **Paso 4: Investigar y escribir el parche de la oleada**

Una fila del JSON de parche por cada uno de los 42 ids, con la forma real (IG-015, maíz amarillo, es el caso `tabla` completo; el resto se investiga igual):

`/tmp/curacion-d1.json` (transitorio, no se commitea):

```json
[
  {
    "id": "IG-015",
    "set": {
      "MS %": "86,30",
      "PB % MS": "8,80",
      "EM kcal/kg MS": "3660",
      "Ca % MS": "0,05",
      "P disp % MS": "0,07",
      "Lis dig % MS": "0,26",
      "Met+Cys dig % MS": "0,33",
      "Grasa % MS": "3,80",
      "Fibra bruta % MS": "2,00",
      "Calidad de evidencia": "TABLA PARCIAL",
      "Fecha consulta": "2026-12-24",
      "Rango publicado": "",
      "Veredicto por campo": "MS: tabla; PB: tabla; EM: tabla (AMEn aves); Ca: tabla; P disp: tabla; Lis: tabla dig; Met+Cys: tabla dig",
      "Fuente por campo": "{\"energy\":\"feedtables.com/content/maize (INRAE/CIRAD-AFZ)\",\"lysine\":\"feedtables.com/content/maize (INRAE/CIRAD-AFZ)\"}",
      "Notas de composición": "Valores de tabla INRAE/CIRAD-AFZ para aves. Los cuatro decimales y la coma son los del CSV."
    }
  }
]
```

**Los números de este ejemplo son los que ya están en el CSV para IG-015 y están fijados por `tests/standard-feed-catalog-validation.test.ts:74-86` y `tests/feed-master-repository.test.ts:152-163`.** No se copian a otra fila: cada valor de la oleada sale de abrir la fuente de esa fila. Si la fuente contradice un pin, se cambia el valor **a sabiendas**, se actualiza el pin y la razón va en el mensaje del commit (spec §7).

Run:

```bash
npx tsx scripts/apply-feed-master-curation.ts --patch /tmp/curacion-d1.json
git diff --numstat "docs/Catalogos/Catalogo Alimentos.csv"
```

Expected: 42 líneas modificadas (más las 127 del acumulado de la Tarea 3, que ya cambiaron todas al ganar columnas). Si el número de líneas del archivo cambia, el parche está mal: `assertCsvShape` debe haber lanzado antes.

- [ ] **Paso 5: Recargar la BD de trabajo y regenerar el dump**

```bash
export DATABASE_URL=$(grep '^DATABASE_URL=' .env.local | cut -d= -f2- | sed 's|/el_gallinero$|/el_gallinero_test|')
psql "$DATABASE_URL" -c "\copy (SELECT * FROM public.feed_master_items ORDER BY id) TO '/tmp/feed-master-antes-de-d1.csv' CSV HEADER"
psql "$DATABASE_URL" -c "TRUNCATE public.feed_master_items;"
NODE_ENV=test npx tsx scripts/load-feed-master-csv.ts
psql "$DATABASE_URL" -c "SELECT count(*) FILTER (WHERE energy_kcal_kg_dm IS NOT NULL) AS em, count(*) FILTER (WHERE lysine_dig_dm_pct IS NOT NULL) AS lis, count(*) FILTER (WHERE calcium_dm_pct IS NOT NULL) AS ca FROM public.feed_master_items;"
DATABASE_URL="$DATABASE_URL" npx tsx scripts/generate-reference-catalog-dumps.ts
```

Expected: `{"inserted":126,"skipped":0}`; los conteos de `em`, `lis` y `ca` crecen respecto del Paso 1; el generador imprime `{"feed_master_items":126,...}`.

- [ ] **Paso 6: Re-sembrar la BD de CI y correr los tests**

```bash
psql postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci -c "TRUNCATE public.feed_master_items;"
DATABASE_URL=postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci DEMO_ADMIN_PASSWORD=ci_local_test_only_12345 npx vitest run tests/feed-composition-provenance.test.ts tests/feed-master-repository.test.ts tests/standard-feed-catalog-validation.test.ts tests/reference-catalog-migrations.test.ts tests/reference-catalog-privileges.test.ts tests/feed-master-csv.test.ts tests/feed-catalog-grouping.test.ts tests/feed-catalog-agrupacion-ui.test.ts --reporter=dot
```

Expected: PASS. `seedFeedMasterIfEmpty` vuelve a sembrar las 126 filas desde el dump recién regenerado, así que el test de paridad del dump (`feed-master-repository.test.ts:381-430`) compara el dump nuevo contra la BD nueva.

Run: `npx tsc --noEmit`
Expected: cero errores.

- [ ] **Paso 7: Commit**

```bash
git add "docs/Catalogos/Catalogo Alimentos.csv" db/seed/feed-master-canonical.sql tests/feed-composition-provenance.test.ts
git commit -m "$(cat <<'EOF'
feat(catalogo): composición con procedencia en los 42 alimentos que sostienen una ración

Oleada D1: cereales y semillas (20), minerales y aditivos (6), recuperados y
subproductos (7), insectos y anélidos (9). Cada valor sale de la fuente abierta
en esta sesión, con fecha de consulta, veredicto por campo y destino concreto
cuando difiere de la URL de la fila. Cobertura de energía de 7 a <medido> filas.
EOF
)"
```

En `<medido>` va el número real del Paso 5, y en el cuerpo del mensaje va la tabla corta de cobertura antes/después de la oleada.

### Task 10: Oleada D2 — raíces y tubérculos (19) y balanceados (12)

**Files:**
- Modify: `docs/Catalogos/Catalogo Alimentos.csv` (31 filas), `db/seed/feed-master-canonical.sql` (regenerado)
- Test: `tests/feed-composition-provenance.test.ts` (se amplía)

**Interfaces:**
- Consume: el CLI de la Tarea 2 y el bloque de recarga de la Tarea 9.
- Produce: el pin de honestidad de los 12 concentrados comerciales (spec §7.4).

**Alcance de la oleada (31 filas):**

| Grupo | Ids | Filas |
|---|---|---|
| Raíces y tubérculos | IG-035 … IG-053 | 19 |
| Balanceados (concentrado comercial) | IG-001 … IG-005 y IG-120 … IG-126 | 12 |

**Las 19 raíces y tubérculos** se investigan como en D1. Aquí abunda el veredicto `rango` (la composición depende de la variedad, el corte y el momento de cosecha) y aparecen conversiones MJ → kcal. IG-037 (*Yuca raíz fresca – referencia SIN habilitar*) tiene rol `referencia`: se documenta su valor pero no se habilita su uso, y su `Veredicto por campo` lo dice.

**Los 12 balanceados cierran en `no_generalizable`.** No son un alimento sino un producto de fabricante: su composición real está en la etiqueta del saco. Cada uno de los 12 recibe `Veredicto por campo` con la razón (`no_generalizable: composición de fabricante; confirmar etiqueta del lote`), `Calidad de evidencia` coherente, y las celdas nutricionales **vacías**. Consecuencia registrada para B: un formulador no podrá armar una dieta solo con concentrado comercial.

- [ ] **Paso 1: Medir qué tienen hoy los 12 balanceados**

```bash
export DATABASE_URL=$(grep '^DATABASE_URL=' .env.local | cut -d= -f2- | sed 's|/el_gallinero$|/el_gallinero_test|')
psql "$DATABASE_URL" -c "SELECT id, dry_matter_pct, crude_protein_dm_pct, energy_kcal_kg_dm, calcium_dm_pct FROM public.feed_master_items WHERE id IN ('IG-001','IG-002','IG-003','IG-004','IG-005','IG-120','IG-121','IG-122','IG-123','IG-124','IG-125','IG-126') ORDER BY id;"
```

Expected: casi todo NULL. **Si alguna fila tiene un valor**, el parche de la oleada lo vacía (`"set": { "MS %": "" }`) y escribe la razón en `Notas de composición`: el pin de honestidad del Paso 2 exige las diez celdas en NULL para los 12. Vaciar un valor que la app ya propagó a una granja no borra el dato de la granja —`src/lib/feeding/catalog-alignment.ts:192` solo llena cuando el valor de la granja es NULL y respeta lo confirmado—, y queda consignado en el CHANGELOG de la Tarea 12.

- [ ] **Paso 2: Añadir el pin de honestidad (falla hasta curar la oleada)**

Añadir a `tests/feed-composition-provenance.test.ts`:

```ts
describe("Pin de honestidad de los concentrados comerciales (spec §7.4)", () => {
  const IDS_BALANCEADOS = [
    "IG-001",
    "IG-002",
    "IG-003",
    "IG-004",
    "IG-005",
    "IG-120",
    "IG-121",
    "IG-122",
    "IG-123",
    "IG-124",
    "IG-125",
    "IG-126",
  ];

  it("los 12 conservan veredicto no_generalizable y ninguna celda nutricional rellena", async () => {
    const { rows } = await pool.query(
      `SELECT id, field_verdict, ${CAMPOS_NUTRICIONALES.join(", ")}
         FROM public.feed_master_items
        WHERE id = ANY($1)
        ORDER BY id`,
      [IDS_BALANCEADOS],
    );
    expect(rows).toHaveLength(12);
    for (const fila of rows) {
      expect(fila.field_verdict, `${fila.id} sin veredicto`).toMatch(/no_generalizable/);
      for (const campo of CAMPOS_NUTRICIONALES) {
        expect(fila[campo], `${fila.id} tiene ${campo} relleno contra el pin de honestidad`).toBeNull();
      }
    }
  });
});
```

Run: `DATABASE_URL=postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci DEMO_ADMIN_PASSWORD=ci_local_test_only_12345 npx vitest run tests/feed-composition-provenance.test.ts --reporter=dot`
Expected: FAIL — `field_verdict` todavía es NULL en los 12.

- [ ] **Paso 3: Investigar y escribir el parche**

`/tmp/curacion-d2.json`, una entrada por cada uno de los 31 ids. Forma real de las dos clases de fila de esta oleada:

```json
[
  {
    "id": "IG-035",
    "set": {
      "MS %": "38,00",
      "PB % MS": "1,50",
      "EM kcal/kg MS": "2650",
      "Fecha consulta": "2026-12-24",
      "Rango publicado": "MS 30-45 % según variedad y edad de la raíz",
      "Veredicto por campo": "MS: rango (punto medio); PB: rango; EM: rango, conversión MJ x 238.846",
      "Fuente por campo": "{\"energy\":\"feedipedia.org/es/resources/yuca-root-fresh\"}",
      "Calidad de evidencia": "PROXY",
      "Notas de composición": "Publicado como 11,1 MJ/kg MS: 11,1 x 238.846 = 2651 kcal/kg MS. La composición varía con la variedad y el momento de cosecha."
    }
  },
  {
    "id": "IG-001",
    "set": {
      "MS %": "",
      "PB % MS": "",
      "EM kcal/kg MS": "",
      "Ca % MS": "",
      "Lis dig % MS": "",
      "Met+Cys dig % MS": "",
      "P disp % MS": "",
      "P total % MS": "",
      "Grasa % MS": "",
      "Fibra bruta % MS": "",
      "Fecha consulta": "2026-12-24",
      "Rango publicado": "",
      "Veredicto por campo": "no_generalizable: composición de fabricante; confirmar etiqueta del lote",
      "Fuente por campo": "",
      "Calidad de evidencia": "SIN PERFIL",
      "Notas de composición": "El valor real está en la etiqueta del saco. La app permite escribirlo por encima en el alimento de la granja."
    }
  }
]
```

**Los números de IG-035 son ilustrativos de la forma, no un valor curado:** cada cifra de la oleada sale de abrir la fuente de esa fila en esta sesión. Lo que sí es fijo es el factor `238.846` y la obligación de anotar el MJ original.

Run:

```bash
npx tsx scripts/apply-feed-master-curation.ts --patch /tmp/curacion-d2.json
git diff --numstat "docs/Catalogos/Catalogo Alimentos.csv"
```

Expected: 31 líneas modificadas en esta corrida.

- [ ] **Paso 4: Recargar, re-sembrar CI y verificar**

```bash
export DATABASE_URL=$(grep '^DATABASE_URL=' .env.local | cut -d= -f2- | sed 's|/el_gallinero$|/el_gallinero_test|')
psql "$DATABASE_URL" -c "\copy (SELECT * FROM public.feed_master_items ORDER BY id) TO '/tmp/feed-master-antes-de-d2.csv' CSV HEADER"
psql "$DATABASE_URL" -c "TRUNCATE public.feed_master_items;"
NODE_ENV=test npx tsx scripts/load-feed-master-csv.ts
DATABASE_URL="$DATABASE_URL" npx tsx scripts/generate-reference-catalog-dumps.ts
psql "$DATABASE_URL" -c "SELECT count(*) FILTER (WHERE dry_matter_pct IS NOT NULL) AS ms, count(*) FILTER (WHERE crude_protein_dm_pct IS NOT NULL) AS pb, count(*) FILTER (WHERE energy_kcal_kg_dm IS NOT NULL) AS em, count(*) FILTER (WHERE calcium_dm_pct IS NOT NULL) AS ca, count(*) FILTER (WHERE available_phosphorus_dm_pct IS NOT NULL) AS p_disp, count(*) FILTER (WHERE total_phosphorus_dm_pct IS NOT NULL) AS p_total, count(*) FILTER (WHERE lysine_dig_dm_pct IS NOT NULL) AS lis, count(*) FILTER (WHERE met_cys_dig_dm_pct IS NOT NULL) AS met_cys, count(*) FILTER (WHERE fat_dm_pct IS NOT NULL) AS grasa, count(*) FILTER (WHERE crude_fiber_dm_pct IS NOT NULL) AS fibra FROM public.feed_master_items;"
psql postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci -c "TRUNCATE public.feed_master_items;"
DATABASE_URL=postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci DEMO_ADMIN_PASSWORD=ci_local_test_only_12345 npx vitest run tests/feed-composition-provenance.test.ts tests/feed-master-repository.test.ts tests/standard-feed-catalog-validation.test.ts tests/reference-catalog-migrations.test.ts tests/reference-catalog-privileges.test.ts tests/feed-master-csv.test.ts --reporter=dot
```

Expected: `{"inserted":126,"skipped":0}`; los 12 balanceados sin valores y con veredicto; PASS en los seis archivos. Run: `npx tsc --noEmit` → cero errores.

- [ ] **Paso 5: Commit**

```bash
git add "docs/Catalogos/Catalogo Alimentos.csv" db/seed/feed-master-canonical.sql tests/feed-composition-provenance.test.ts
git commit -m "$(cat <<'EOF'
feat(catalogo): raíces y tubérculos con rango publicado y balanceados sin perfil generalizable

Oleada D2 (31 filas). Las raíces cierran en veredicto rango con el intervalo
literal y la conversión MJ x 238.846 anotada. Los 12 concentrados comerciales
quedan con las diez celdas nutricionales vacías y la razón escrita: su
composición es del fabricante, no del catálogo. Un pin de test impide que una
curaduría futura los rellene por optimismo.
EOF
)"
```

### Task 11: Oleada D3 — hojas y forrajes (28), hortalizas (16) y frutas (9)

**Files:**
- Modify: `docs/Catalogos/Catalogo Alimentos.csv` (53 filas), `db/seed/feed-master-canonical.sql` (regenerado)
- Test: `tests/feed-composition-provenance.test.ts` (se amplía)

**Interfaces:**
- Consume: el CLI de la Tarea 2 y el bloque de recarga de la Tarea 9.
- Produce: las 126 filas con veredicto en cada campo — el catálogo completo.

**Alcance de la oleada (53 filas):**

| Grupo | Ids | Filas |
|---|---|---|
| Hojas y forrajes | IG-054 … IG-081 | 28 |
| Hortalizas y verduras | IG-082 … IG-097 | 16 |
| Frutas | IG-098 … IG-106 | 9 |

**Qué se espera de esta oleada, y por qué no es un fracaso.** Los forrajes y subproductos locales tienen composición muy dependiente de la variedad, el corte y el momento de cosecha: muchos cerrarán en `rango` o `no_generalizable`, y ese es el resultado correcto (spec §9). Los aminoácidos digestibles para aves probablemente solo sean citables en la fracción aviar convencional del catálogo: en un forraje, `Lis dig % MS` y `Met+Cys dig % MS` quedan vacíos con veredicto `no_generalizable` y la razón «la fuente no publica digestibilidad aviar para este alimento». B no podrá juzgar lisina de un forraje, y no debe intentarlo.

Las tres filas `NO USAR` de este rango que conservan rol `alimento` (IG-106 y las que el bloqueo sanitario cubre) siguen bloqueadas por `sanitary_status`: la curaduría de composición no las habilita.

- [ ] **Paso 1: Añadir la aserción de catálogo completo (falla hasta cerrar la oleada)**

Añadir a `tests/feed-composition-provenance.test.ts`:

```ts
describe("Catálogo completo con veredicto (spec §8, cierre de A)", () => {
  it("las 126 filas tienen rol, padre y veredicto por campo", async () => {
    const { rows } = await pool.query(
      `SELECT id FROM public.feed_master_items
        WHERE row_role IS NULL OR base_label IS NULL OR base_label = '' OR field_verdict IS NULL OR field_verdict = ''
        ORDER BY id`,
    );
    expect(rows.map((fila) => fila.id)).toEqual([]);
  });

  it("toda fila con un valor nutricional tiene fecha de consulta de esa sesión", async () => {
    const { rows } = await pool.query(
      "SELECT count(*)::int AS total FROM public.feed_master_items WHERE composition_reviewed_at IS NOT NULL",
    );
    expect(rows[0].total).toBeGreaterThanOrEqual(126);
  });
});
```

Run: `DATABASE_URL=postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci DEMO_ADMIN_PASSWORD=ci_local_test_only_12345 npx vitest run tests/feed-composition-provenance.test.ts --reporter=dot`
Expected: FAIL — 53 filas todavía sin `base_label` ni `field_verdict`.

- [ ] **Paso 2: Investigar y escribir el parche**

`/tmp/curacion-d3.json`, una entrada por cada uno de los 53 ids, con la misma forma del Paso 3 de la Tarea 10 (incluidas las columnas de agrupación `Base`, `Fracción`, `Estado`, `Nota de estado` si la Tarea 3 no las dejó resueltas para este grupo). Un caso `rango` real de forraje:

```json
[
  {
    "id": "IG-054",
    "set": {
      "Base": "Alfalfa",
      "Fracción": "hoja",
      "Estado": "deshidratado",
      "Nota de estado": "Se conserva seco y molido para mezclarlo con el concentrado; pierde carotenos si se guarda mucho tiempo.",
      "MS %": "90,00",
      "PB % MS": "18,00",
      "Fecha consulta": "2026-12-24",
      "Rango publicado": "PB 15-22 % MS según corte y proporción de hoja/tallo",
      "Veredicto por campo": "MS: tabla; PB: rango (punto medio); EM: no_generalizable, la fuente no publica energía para aves; Lis: no_generalizable, sin digestibilidad aviar",
      "Fuente por campo": "",
      "Calidad de evidencia": "PROXY",
      "Notas de composición": "Forraje: la proteína varía con el corte. No se usa como fuente de energía ni de aminoácidos digestibles."
    }
  }
]
```

De nuevo: los números son ilustrativos de la forma. `Base`, `Fracción`, `Estado` y `Nota de estado` sí son obligatorios en las 53 filas, y `Fracción`/`Estado` deben salir de los vocabularios cerrados del spec §3 (17 fracciones, 16 estados) que la Tarea 3 ya valida en el cargador.

Run:

```bash
npx tsx scripts/apply-feed-master-curation.ts --patch /tmp/curacion-d3.json
git diff --numstat "docs/Catalogos/Catalogo Alimentos.csv"
```

Expected: 53 líneas modificadas en esta corrida.

- [ ] **Paso 3: Recargar, re-sembrar CI y verificar**

```bash
export DATABASE_URL=$(grep '^DATABASE_URL=' .env.local | cut -d= -f2- | sed 's|/el_gallinero$|/el_gallinero_test|')
psql "$DATABASE_URL" -c "\copy (SELECT * FROM public.feed_master_items ORDER BY id) TO '/tmp/feed-master-antes-de-d3.csv' CSV HEADER"
psql "$DATABASE_URL" -c "TRUNCATE public.feed_master_items;"
NODE_ENV=test npx tsx scripts/load-feed-master-csv.ts
DATABASE_URL="$DATABASE_URL" npx tsx scripts/generate-reference-catalog-dumps.ts
psql "$DATABASE_URL" -c "SELECT count(*) FILTER (WHERE dry_matter_pct IS NOT NULL) AS ms, count(*) FILTER (WHERE crude_protein_dm_pct IS NOT NULL) AS pb, count(*) FILTER (WHERE energy_kcal_kg_dm IS NOT NULL) AS em, count(*) FILTER (WHERE calcium_dm_pct IS NOT NULL) AS ca, count(*) FILTER (WHERE available_phosphorus_dm_pct IS NOT NULL) AS p_disp, count(*) FILTER (WHERE total_phosphorus_dm_pct IS NOT NULL) AS p_total, count(*) FILTER (WHERE lysine_dig_dm_pct IS NOT NULL) AS lis, count(*) FILTER (WHERE met_cys_dig_dm_pct IS NOT NULL) AS met_cys, count(*) FILTER (WHERE fat_dm_pct IS NOT NULL) AS grasa, count(*) FILTER (WHERE crude_fiber_dm_pct IS NOT NULL) AS fibra FROM public.feed_master_items;"
psql postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci -c "TRUNCATE public.feed_master_items;"
DATABASE_URL=postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci DEMO_ADMIN_PASSWORD=ci_local_test_only_12345 npx vitest run tests/feed-composition-provenance.test.ts tests/feed-master-repository.test.ts tests/standard-feed-catalog-validation.test.ts tests/reference-catalog-migrations.test.ts tests/reference-catalog-privileges.test.ts tests/feed-master-csv.test.ts tests/feed-catalog-grouping.test.ts tests/feed-catalog-agrupacion-ui.test.ts --reporter=dot
```

Expected: `{"inserted":126,"skipped":0}`; PASS en los ocho archivos; `npx tsc --noEmit` en cero.

- [ ] **Paso 4: Commit**

```bash
git add "docs/Catalogos/Catalogo Alimentos.csv" db/seed/feed-master-canonical.sql tests/feed-composition-provenance.test.ts
git commit -m "$(cat <<'EOF'
feat(catalogo): las 126 filas con agrupación y veredicto por campo

Oleada D3 (53 filas): hojas y forrajes, hortalizas y frutas. Cierran en rango o
en no_generalizable donde la fuente no publica energía ni digestibilidad aviar,
que es el resultado correcto para un forraje. El catálogo queda completo: cada
fila tiene padre, fracción, estado, rol y veredicto con su fuente o su razón.
EOF
)"
```

### Task 12: Cierre de A — pisos de cobertura, round-trip del dump, CHANGELOG y tabla antes/después

**Files:**
- Modify: `tests/feed-composition-provenance.test.ts`, `CHANGELOG.md`, `docs/plan-contenido-biocorral.md`
- Test: `tests/feed-composition-provenance.test.ts`

**Interfaces:**
- Consume: la cobertura real medida en los Pasos 1 y 4 de las Tareas 9, 10 y 11.
- Produce: el cierre verificable del sub-proyecto A y el punto de partida documentado de B.

- [ ] **Paso 1: Medir la cobertura final**

```bash
export DATABASE_URL=$(grep '^DATABASE_URL=' .env.local | cut -d= -f2- | sed 's|/el_gallinero$|/el_gallinero_test|')
psql "$DATABASE_URL" -c "SELECT count(*) FILTER (WHERE dry_matter_pct IS NOT NULL) AS ms, count(*) FILTER (WHERE crude_protein_dm_pct IS NOT NULL) AS pb, count(*) FILTER (WHERE energy_kcal_kg_dm IS NOT NULL) AS em, count(*) FILTER (WHERE calcium_dm_pct IS NOT NULL) AS ca, count(*) FILTER (WHERE available_phosphorus_dm_pct IS NOT NULL) AS p_disp, count(*) FILTER (WHERE total_phosphorus_dm_pct IS NOT NULL) AS p_total, count(*) FILTER (WHERE lysine_dig_dm_pct IS NOT NULL) AS lis, count(*) FILTER (WHERE met_cys_dig_dm_pct IS NOT NULL) AS met_cys, count(*) FILTER (WHERE fat_dm_pct IS NOT NULL) AS grasa, count(*) FILTER (WHERE crude_fiber_dm_pct IS NOT NULL) AS fibra, count(*) FILTER (WHERE composition_reviewed_at IS NOT NULL) AS revisadas, count(*) FILTER (WHERE field_sources IS NOT NULL) AS con_fuente_por_campo FROM public.feed_master_items;"
```

Expected: diez números sobre 126. Esta salida alimenta los Pasos 2 y 4; sin ella no se puede escribir el test.

- [ ] **Paso 2: Fijar el piso de cobertura (spec §7.3)**

Añadir a `tests/feed-composition-provenance.test.ts`, con **los números reales del Paso 1** en cada campo:

```ts
/**
 * Piso de cobertura por campo, medido al cerrar la oleada D3. Está aquí para que la
 * cobertura no pueda retroceder sin romper un test: cualquier curaduría futura que
 * vacíe celdas tiene que actualizar estos números a sabiendas y decirlo en el commit.
 */
const PISO_DE_COBERTURA: Record<string, number> = {
  dry_matter_pct: 0,
  crude_protein_dm_pct: 0,
  energy_kcal_kg_dm: 0,
  calcium_dm_pct: 0,
  available_phosphorus_dm_pct: 0,
  total_phosphorus_dm_pct: 0,
  lysine_dig_dm_pct: 0,
  met_cys_dig_dm_pct: 0,
  fat_dm_pct: 0,
  crude_fiber_dm_pct: 0,
};

/** La base medida antes de empezar (spec §1): ningún campo puede quedar por debajo. */
const COBERTURA_INICIAL: Record<string, number> = {
  dry_matter_pct: 44,
  crude_protein_dm_pct: 44,
  energy_kcal_kg_dm: 7,
  calcium_dm_pct: 17,
  available_phosphorus_dm_pct: 4,
  lysine_dig_dm_pct: 5,
  met_cys_dig_dm_pct: 5,
  crude_fiber_dm_pct: 6,
};

describe("Piso de cobertura por campo (spec §7.3)", () => {
  it("ningún campo tiene menos valores que el piso fijado al cerrar A", async () => {
    for (const [campo, piso] of Object.entries(PISO_DE_COBERTURA)) {
      const { rows } = await pool.query(
        `SELECT count(*)::int AS total FROM public.feed_master_items WHERE ${campo} IS NOT NULL`,
      );
      expect(rows[0].total, `cobertura de ${campo}`).toBeGreaterThanOrEqual(piso);
    }
  });

  it("el piso no quedó por debajo de la cobertura que el catálogo ya tenía", () => {
    for (const [campo, inicial] of Object.entries(COBERTURA_INICIAL)) {
      expect(PISO_DE_COBERTURA[campo], `el piso de ${campo} retrocede frente a la base`).toBeGreaterThanOrEqual(inicial);
    }
  });
});
```

El Paso 2 se hace en dos tiempos a propósito: primero se escriben los ceros y se corre el test para ver que la segunda aserción falla (`el piso de dry_matter_pct retrocede frente a la base`), y después se sustituyen los ceros por los números del Paso 1 y se vuelve a correr hasta PASS. Si al sustituirlos algún campo queda por debajo de `COBERTURA_INICIAL`, una oleada vació celdas que ya tenían valor: se investiga cuál y por qué antes de seguir, porque eso contradice el spec §4.5.

- [ ] **Paso 3: Verificar el round-trip del dump con las columnas nuevas (spec §7.5)**

```bash
grep -o '"[a-z_]*"' db/seed/feed-master-canonical.sql | head -50 | tr '\n' ' '
psql "$DATABASE_URL" -c "SELECT count(*) FROM public.feed_master_items;"
```

Expected: la lista de columnas del INSERT incluye `"base_label"`, `"fraction"`, `"state"`, `"row_role"`, `"state_note"`, `"composition_reviewed_at"`, `"published_range"`, `"field_verdict"` y `"field_sources"`. El round-trip completo ya lo cubre `tests/feed-master-repository.test.ts:381-430` (paridad dump ↔ BD) y `tests/reference-catalog-migrations.test.ts:165-179`, que corrieron verdes en la Tarea 11; aquí se comprueba que las nueve columnas viajan en el dump y no solo en la BD.

- [ ] **Paso 4: Publicar el antes y el después en `docs/plan-contenido-biocorral.md`**

Añadir la tabla, con los números del Paso 1 en la columna «después»:

```markdown
### Cobertura de composición del catálogo de alimentos (sub-proyecto A, cerrado el <fecha>)

Sobre las 126 filas del maestro, en base materia seca. «Antes» es lo medido al arrancar
(spec del sub-proyecto A, §1); «después» es lo que quedó al cerrar la oleada D3.

| Campo | Antes | Después |
|---|---|---|
| MS % | 44 | <medido> |
| PB % MS | 44 | <medido> |
| EM kcal/kg MS | 7 | <medido> |
| Ca % MS | 17 | <medido> |
| P disponible % MS | 4 | <medido> |
| P total % MS | <medido en el Paso 1 de la Tarea 9> | <medido> |
| Lisina digestible % MS | 5 | <medido> |
| Met+Cys digestible % MS | 5 | <medido> |
| Grasa % MS | <medido en el Paso 1 de la Tarea 9> | <medido> |
| Fibra bruta % MS | 6 | <medido> |
| Filas con fecha de consulta | 0 | <medido> |

Cada valor tiene su fuente y su fecha en la propia fila del catálogo
(`docs/Catalogos/Catalogo Alimentos.csv`, columnas `Fecha consulta`, `Veredicto por campo`
y `Fuente por campo`). Un hueco no es un olvido: es un veredicto `no_generalizable` con
la razón escrita.
```

- [ ] **Paso 5: CHANGELOG**

Añadir bajo la cabecera de *Unreleased* de `CHANGELOG.md`, en la sección que corresponda (`Agregado` / `Cambiado`):

```markdown
### Cambiado

- **Catálogo de alimentos agrupado y con procedencia.** Las 126 filas del maestro se
  agrupan en 85 alimentos por padre, fracción y estado: la interfaz muestra el alimento
  primero y la presentación después, y las filas que son una advertencia sanitaria
  (papa cruda verde, yuca sin tratar, soya cruda) dejan de ofrecerse como alimento y
  pasan a ser nota del padre. Cada valor nutricional curado lleva su fuente, su fecha de
  consulta y su veredicto por campo (`tabla`, `rango` o `no_generalizable`); los 12
  concentrados comerciales quedan sin perfil generalizable porque su composición es del
  fabricante. Migración `drizzle/0060_feed_master_grouping_and_provenance.sql`.
- **La composición curada empieza a llegar a las granjas.** `catalog-alignment` ya llenaba
  la composición del inventario cuando la granja tenía el valor en NULL: al enriquecer el
  catálogo, esos NULL empiezan a recibir datos reales con su fuente. Lo confirmado a mano
  por la granja se respeta y sigue mandando; la ficha del alimento muestra de dónde sale
  cada número.
```

- [ ] **Paso 5b: Cerrar el hueco de integridad que dejaron las Tareas 5 y 6 (dictado en revisión)**

Dictamen R-1 de la Tarea 6 midió que `POST` (`src/app/api/produccion/alimentacion/route.ts:109`) y `PUT`
(`:244`) validan que el IG exista (`:113-116`) y que no esté `isBlocked` (`:117-124`) pero **no** miran
`row_role`, así que una bodega puede quedar ligada a IG-027/036/046/059/087/109 (`condicion`) o IG-037
(`referencia`) por vía API, y desde la Tarea 6 esa fila ya no tiene `<option>` en el picker: el spec §6 se
cumplía en la UI y no en el servidor. Cambios:

1. En `POST`, tras la comprobación de `isBlocked`, rechazar con 400 y mensaje legible cuando
   `standardItem.rowRole !== "alimento"` (texto: «no se ofrece como alimento: <nombre> · <motivo del rol>»,
   sin cartelismo). Aplicar el mismo filtro en `PUT` cuando el body traiga `standardCatalogId`.
2. Test en `tests/feed-composition-provenance.test.ts`: un `POST` con `standardCatalogId: "IG-027"` devuelve
   400 y el mismo `POST` con un IG de rol `alimento` sigue devolviendo 201/200 (no se debilita el camino feliz).
3. **Regresión a verificar, no a suponer:** los archivos que ejercitan la ruta ya existentes
   (`tests/feed-movement-service.test.ts`, `tests/standard-feed-catalog-validation.test.ts`,
   `tests/p0-offline-domain-autoconsumo.test.ts`) no deben crear filas ligadas a esos siete ids; correrlos y
   reportar la salida. Si alguno sí lo hace, el fix es del test, no del guard.
4. Junto a los pisos de cobertura del Paso 2, añadir la aserción del **vocabulario de `row_role`** en las 126
   filas (dictamen R-8 de la Tarea 5): la columna es `varchar(24)` con cast ciego en
   `src/lib/feeding/feed-master-repository.ts:86`, hoy nada en `src` valida los tres valores.

- [ ] **Paso 6: Suite completa (primera de las dos corridas permitidas)**

```bash
DATABASE_URL=postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci DEMO_ADMIN_PASSWORD=ci_local_test_only_12345 npx vitest run --pool=forks --maxWorkers=2 --reporter=dot
```

Expected: 1182+ pasadas, 0 fallidas (~813 s). Si aparece un rojo en un archivo que no se tocó en este plan, re-correr **solo ese archivo** con `--maxWorkers=1` antes de culpar a la contienda (regla del modo liviano: máximo dos corridas completas por ejecución).

Run: `npx tsc --noEmit`
Expected: cero errores.

- [ ] **Paso 7: Commit**

```bash
git add tests/feed-composition-provenance.test.ts CHANGELOG.md docs/plan-contenido-biocorral.md
git commit -m "$(cat <<'EOF'
test(catalogo): piso de cobertura por campo y cierre documentado del sub-proyecto A

El piso se fija en los números reales alcanzados al cerrar D3 para que la cobertura
no pueda retroceder sin romper un test, y una segunda aserción impide que el piso
quede por debajo de lo que el catálogo ya tenía. Se publica la tabla antes/después
y el CHANGELOG recoge la propagación de la composición curada a las granjas.
EOF
)"
```

- [ ] **Paso 8: Revisión final de rama y handoff**

La revisión final completa es obligatoria (regla 6 del modo liviano): despachar un revisor sobre el rango de commits del plan, no por tarea. Después, presentar el estado al usuario: qué quedó implementado, qué parcial, qué pendiente y qué diferido, con las evidencias (cobertura por campo, suite, `tsc`, capturas o la razón de su ausencia).

**El plan termina en commits locales.** No se hace push, ni PR, ni merge remoto, ni despliegue: eso exige el gate de seguridad profundo y la confirmación explícita del usuario.

Cuando A quede cerrado, el siguiente paso es el spec propio de B (motor guiado de formulación, FCR mecánico con coeficientes citados, herramienta pública y pantalla interna), que no empieza antes.
