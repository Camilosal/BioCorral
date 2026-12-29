/**
 * Genera los dumps canónicos de referencia (ICA vademécum + boletines,
 * catálogo normativo, DIVIPOLA) desde la BD curada. Misma convención que
 * scripts/generate-finance-master-dump.ts: la BD es la fuente única y el dump
 * se commitea como fuente del seed (scripts/seed-reference-catalogs.ts y los
 * modos seed_local de las rutas superadmin).
 *
 * Uso: DATABASE_URL=<url de BD con catálogos curados> npx tsx scripts/generate-reference-catalog-dumps.ts
 *        [--tables=<tabla>[,<tabla>...]] para regenerar solo los dumps de esas tablas
 * Prerrequisito: tablas sembradas (npm run db:seed-reference-catalogs sobre esa BD).
 * `gallinero_ci` solo trae el maestro de alimentos y los ajustes de referencia: con los otros tres
 * catálogos vacíos el script aborta sin escribir, así que sus dumps se regeneran desde la BD curada.
 *
 * Autoridad del maestro de alimentos: `gallinero_ci`. Es la instancia donde ocurrieron las sesiones de
 * curación, y `composition_reviewed_at` guarda esa fecha por fila; regenerar desde otra instancia (p. ej.
 * `el_gallinero_test`, que recibió los lotes por migración y no sesión por sesión) reescribe el historial
 * de revisión con fechas distintas sobre nutrientes idénticos. Los siete campos críticos sí convergieron
 * entre instancias con `drizzle/0069` y `drizzle/0071`, y tests/reference-catalog-dumps.test.ts lo clava.
 */
import fs from "node:fs";
import path from "node:path";
import { Pool } from "pg";
import { buildInsertStatement, REFERENCE_DUMP_FILES } from "@/lib/db/seed-dump";

interface DumpSpec {
  table: string;
  conflict: string;
  orderBy: string;
  file: string;
  label: string;
  /** Columnas de contabilidad de runtime que no forman parte del dato curado. */
  excludeColumns?: readonly string[];
}

const TABLE_SPECS: readonly DumpSpec[] = [
  { table: "ica_vademecum_items", conflict: "(id)", orderBy: "id", file: REFERENCE_DUMP_FILES.icaVademecum, label: "ICA vademécum" },
  { table: "epidemiological_alerts", conflict: "(id)", orderBy: "id", file: REFERENCE_DUMP_FILES.icaVademecum, label: "boletines epidemiológicos" },
  { table: "normative_catalog_items", conflict: "(id)", orderBy: "id", file: REFERENCE_DUMP_FILES.normativeCatalog, label: "ítems del catálogo normativo" },
  { table: "divipola_municipalities", conflict: "(dane_code)", orderBy: "dane_code", file: REFERENCE_DUMP_FILES.divipola, label: "municipios DIVIPOLA" },
  {
    table: "feed_master_items",
    conflict: "(id)",
    orderBy: "id",
    file: REFERENCE_DUMP_FILES.feedMaster,
    label: "ingredientes del maestro de alimentos",
    // `updated_at` la escribe un trigger en cada guardado: es contabilidad del entorno, no nutriente. Con
    // ella dentro, dos instancias curadas fila por fila igual generaban archivos distintos (30 KB de
    // diferencia sin un solo valor nutricional) y sembrar una granja nueva reescribía la hora de edición.
    // `composition_reviewed_at` NO se excluye: es la fecha de la sesión de curación y la lee la prueba de
    // procedencia, así que la historia de revisión sí debe viajar con el seed.
    excludeColumns: ["updated_at"],
  },
  {
    table: "reference_settings",
    conflict: "(key)",
    orderBy: "key",
    file: REFERENCE_DUMP_FILES.referenceSettings,
    label: "parámetros de referencia",
    excludeColumns: ["previous_value", "updated_at"],
  },
];

/** `--tables=a,b` limita la regeneración a esas tablas; sin bandera, todas. */
export function resolveTableSpecs(argv: readonly string[]): readonly DumpSpec[] {
  const arg = argv.find((a) => a.startsWith("--tables="));
  if (!arg) return TABLE_SPECS;
  const pedidas = arg.slice("--tables=".length).split(",").map((t) => t.trim()).filter(Boolean);
  const conocidas = TABLE_SPECS.map((spec) => spec.table);
  const ajenas = pedidas.filter((t) => !conocidas.includes(t));
  if (ajenas.length > 0) {
    throw new Error(`Tablas desconocidas en --tables: ${ajenas.join(", ")}. Disponibles: ${conocidas.join(", ")}.`);
  }
  if (pedidas.length === 0) throw new Error("--tables necesita al menos un nombre de tabla.");
  return TABLE_SPECS.filter((spec) => pedidas.includes(spec.table));
}

export async function generateReferenceDumps(
  pool: Pool,
  specs: readonly DumpSpec[] = resolveTableSpecs(process.argv.slice(2)),
): Promise<Record<string, number>> {
  const statementsByFile = new Map<string, string[]>();
  const labelsByFile = new Map<string, string[]>();
  const counts: Record<string, number> = {};

  for (const spec of specs) {
    const res = await pool.query(`SELECT * FROM ${spec.table} ORDER BY ${spec.orderBy}`);
    if (res.rowCount === 0) {
      throw new Error(
        `Tabla ${spec.table} vacía en la BD — sembrar antes (npm run db:seed-reference-catalogs). El dump no puede generarse sin datos curados.`,
      );
    }
    const allColumns = Object.keys(res.rows[0] as Record<string, unknown>);
    const columns = allColumns.filter((name) => !(spec.excludeColumns ?? []).includes(name));
    statementsByFile.set(spec.file, [
      ...(statementsByFile.get(spec.file) ?? []),
      buildInsertStatement(spec.table, columns, res.rows as Array<Record<string, unknown>>, spec.conflict),
    ]);
    labelsByFile.set(spec.file, [...(labelsByFile.get(spec.file) ?? []), `${res.rowCount} ${spec.label}`]);
    counts[spec.table] = res.rowCount ?? 0;
  }

  for (const [relFile, statements] of statementsByFile) {
    const header = [
      `-- ${relFile}`,
      `-- Datos de referencia canónicos generados desde la BD curada.`,
      "-- Fuente del seed: npm run db:seed-reference-catalogs y modos seed_local de",
      "-- /api/superadmin/{ica-vademecum,normativa,divipola}/sync. Regenerar tras curar:",
      "-- DATABASE_URL=<url> npx tsx scripts/generate-reference-catalog-dumps.ts" +
      (specs.length < TABLE_SPECS.length ? ` --tables=${specs.map((s) => s.table).join(",")}` : ""),
      `-- Contenido: ${(labelsByFile.get(relFile) ?? []).join(", ")}.`,
      "--",
    ].join("\n");
    const body = statements.join("\n--> statement-breakpoint\n");
    const outFile = path.resolve(process.cwd(), relFile);
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    fs.writeFileSync(outFile, `${header}\n${body}\n`, "utf8");
  }
  return counts;
}

const isDirectExecution = Boolean(process.argv[1] && process.argv[1].endsWith("generate-reference-catalog-dumps.ts"));
if (isDirectExecution) {
  (async () => {
    if (!process.env.DATABASE_URL) {
      console.error("[generate-ref-dumps] DATABASE_URL no está definida (BD con catálogos curados).");
      process.exit(1);
    }
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    try {
      const counts = await generateReferenceDumps(pool);
      console.log("[generate-ref-dumps]", JSON.stringify(counts));
      process.exit(0);
    } catch (err) {
      console.error("[generate-ref-dumps] Fallo:", err instanceof Error ? err.message : err);
      process.exit(1);
    } finally {
      await pool.end();
    }
  })();
}