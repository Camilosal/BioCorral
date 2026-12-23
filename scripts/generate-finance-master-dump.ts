/**
 * Genera `db/seed/finance-master-canonical.sql` a partir del maestro curado en BD
 * (filas farm_id NULL de finance_concept_families, finance_concepts y
 * finance_capex_items).
 *
 * El dump es la ÚNICA fuente del seed del maestro (Rulings 15-17): la curaduría
 * vive en la base de datos y no hay datos quemados en el código. Flujo:
 *   1. Curar el maestro (vía UI super-admin o SQL directo sobre la BD).
 *   2. Regenerar el dump:  DATABASE_URL=<url> npx tsx scripts/generate-finance-master-dump.ts
 *   3. El seed de instalaciones frescas (POST /api/superadmin/conceptos-maestros/seed
 *      o CLI CONTROL_DATABASE_URL) aplica exclusivamente este archivo.
 *
 * Formato: una sentencia INSERT multi-fila por tabla (farm_id NULL explícito),
 * `ON CONFLICT ... DO NOTHING` sobre los índices parciales de 0048, sentencias
 * separadas por `--> statement-breakpoint` (convención drizzle, la parsea
 * scripts/seed-finance-masters.ts). Comments de línea `--` son ignorados por
 * ambos. El archivo es SQL válido standalone (ejecutable con psql).
 */
import fs from "node:fs";
import path from "node:path";
import { Pool } from "pg";

export const FINANCE_MASTER_DUMP_FILE = "db/seed/finance-master-canonical.sql";

const FAMILY_COLUMNS = [
  "kind", "code", "name", "label",
  "default_treatment", "default_driver", "default_classification", "default_destination",
  "is_opex", "is_non_feed_expense", "is_quick_capture", "sort_order",
] as const;

const EXPENSE_COLUMNS = [
  "code", "name", "family", "family_code", "family_label",
  "treatment", "driver", "cost_unit", "measurement_evidence",
  "csv_state", "poultry_allocation_pct", "control_note", "no_duplicate_with", "source_url",
  "priority", "is_active", "sort_order",
] as const;

const CAPEX_COLUMNS = [
  "code", "name", "family", "family_code", "family_label", "subfamily",
  "classification", "destination", "unit",
  "suggested_life_months", "suggested_residual_rate", "driver", "priority",
  "csv_state", "classification_note", "source_url", "no_duplicate_with",
  "evidence", "price_hint", "is_active", "sort_order",
] as const;

function lit(value: unknown): string {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "NULL";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (value instanceof Date) return `'${value.toISOString()}'`;
  return `'${String(value).replace(/'/g, "''")}'`;
}

function insertStatement(
  table: string,
  columns: readonly string[],
  rows: Array<Record<string, unknown>>,
  conflictTarget: string,
): string {
  const header = `INSERT INTO ${table} (farm_id, ${columns.join(", ")}) VALUES`;
  const tuples = rows.map(
    (row) => `  (${["NULL", ...columns.map((c) => lit(row[c]))].join(", ")})`,
  );
  return `${header}\n${tuples.join(",\n")}\nON CONFLICT ${conflictTarget} DO NOTHING;`;
}

export async function generateDump(
  pool: Pool,
  outFile: string = path.resolve(process.cwd(), FINANCE_MASTER_DUMP_FILE),
): Promise<{ families: number; expenses: number; capex: number }> {
  const families = await pool.query(
    `SELECT ${FAMILY_COLUMNS.join(", ")} FROM finance_concept_families WHERE farm_id IS NULL ORDER BY kind, sort_order, code`,
  );
  const expenses = await pool.query(
    `SELECT ${EXPENSE_COLUMNS.join(", ")} FROM finance_concepts WHERE farm_id IS NULL ORDER BY code`,
  );
  const capex = await pool.query(
    `SELECT ${CAPEX_COLUMNS.join(", ")} FROM finance_capex_items WHERE farm_id IS NULL ORDER BY code`,
  );
  if (families.rowCount === 0 || expenses.rowCount === 0 || capex.rowCount === 0) {
    throw new Error(
      `El maestro de la BD está vacío (familias=${families.rowCount}, egresos=${expenses.rowCount}, capex=${capex.rowCount}). ` +
        "El dump canónico no puede generarse sin maestro curado.",
    );
  }

  const statements = [
    insertStatement("finance_concept_families", FAMILY_COLUMNS, families.rows, "(kind, code) WHERE farm_id IS NULL"),
    insertStatement("finance_concepts", EXPENSE_COLUMNS, expenses.rows, "(code) WHERE farm_id IS NULL"),
    insertStatement("finance_capex_items", CAPEX_COLUMNS, capex.rows, "(code) WHERE farm_id IS NULL"),
  ];

  const header = [
    "-- db/seed/finance-master-canonical.sql",
    `-- Maestro financiero canónico generado desde la BD curada el ${new Date().toISOString()}.`,
    "-- Fuente única del seed (POST /api/superadmin/conceptos-maestros/seed y",
    "-- CONTROL_DATABASE_URL npx tsx scripts/seed-finance-masters.ts). Solo para",
    "-- instalaciones frescas: si el maestro ya tiene filas el seed rechaza con 409.",
    `-- Regenerar tras curar: DATABASE_URL=<url> npx tsx scripts/generate-finance-master-dump.ts`,
    `-- Contenido: ${families.rowCount} familias, ${expenses.rowCount} egresos (CST-###), ${capex.rowCount} CAPEX (CAP-###).`,
    "--",
  ].join("\n");

  const body = statements.join("\n--> statement-breakpoint\n");
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, `${header}\n${body}\n`, "utf8");
  return { families: families.rowCount ?? 0, expenses: expenses.rowCount ?? 0, capex: capex.rowCount ?? 0 };
}

const isDirectExecution = Boolean(process.argv[1] && process.argv[1].endsWith("generate-finance-master-dump.ts"));
if (isDirectExecution) {
  (async () => {
    if (!process.env.DATABASE_URL) {
      console.error("[generate-dump] DATABASE_URL no está definida (BD con el maestro curado).");
      process.exit(1);
    }
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    try {
      const counts = await generateDump(pool);
      console.log(
        `[generate-dump] ${counts.families} familias, ${counts.expenses} egresos, ${counts.capex} CAPEX → ${FINANCE_MASTER_DUMP_FILE}`,
      );
      process.exit(0);
    } catch (err) {
      console.error("[generate-dump] Fallo:", err instanceof Error ? err.message : err);
      process.exit(1);
    } finally {
      await pool.end();
    }
  })();
}
