/**
 * Genera `src/lib/finance/finance-master-map.ts`: mapa compacto del maestro
 * financiero (egresos + CAPEX) desde la BD curada (filas farm_id NULL), con el
 * mismo criterio y conexión que scripts/generate-finance-master-dump.ts
 * (Rulings 15-17: la curaduría vive en la BD; el dump canónico y este mapa son
 * artefactos generados, no datos quemados a mano).
 *
 * Propósito (Fase 1, bloque 1.B): reemplazar las hojas RAW estáticas
 * (standard-expense-catalog-data.ts / standard-capex-catalog-data.ts, ~10.000
 * líneas quemadas desde CSV) por tuplas generadas de una línea por concepto.
 * Las familias NO se incluyen: buildExpenseFamilies/buildCapexFamilies las
 * derivan de los items, igual que hoy.
 *
 * Flujo tras curar el maestro:
 *   DATABASE_URL=<url> npx tsx scripts/generate-finance-master-dump.ts
 *   DATABASE_URL=<url> npx tsx scripts/generate-finance-master-map.ts
 * (ambos artefactos deben regenerarse juntos: misma BD curada, mismo estado).
 */
import fs from "node:fs";
import path from "node:path";
import { Pool } from "pg";

export const FINANCE_MASTER_MAP_FILE = "src/lib/finance/finance-master-map.ts";

// Columnas por concepto (sin farm_id ni sort_order: el orden del mapa es
// ORDER BY code, igual que el catálogo estático histórico y el dump).
// El orden de esta lista DEBE coincidir posición a posición con las tuplas
// ExpenseMapRow/CapexMapRow del archivo generado (validadas al final con
// assertRowInvariants).
const EXPENSE_COLUMNS = [
  "code", "family", "family_code", "family_label", "name",
  "treatment", "driver", "cost_unit", "measurement_evidence",
  "csv_state", "poultry_allocation_pct", "control_note", "no_duplicate_with", "source_url",
  "priority", "is_active",
] as const;

const CAPEX_COLUMNS = [
  "code", "family", "family_code", "family_label", "subfamily", "name",
  "classification", "destination", "unit",
  "suggested_life_months", "suggested_residual_rate", "driver", "priority",
  "csv_state", "classification_note", "source_url", "no_duplicate_with",
  "evidence", "price_hint", "is_active",
] as const;

// Índices de columnas numéricas/booleanas por tipo de fila (pg devuelve numeric
// como string; el mapa debe llevar number/boolean para tipar las tuplas).
const EXPENSE_NUMERIC = new Set(["poultry_allocation_pct"]);
const EXPENSE_BOOL = new Set(["is_active"]);
const CAPEX_NUMERIC = new Set(["suggested_life_months", "suggested_residual_rate"]);
const CAPEX_BOOL = new Set(["is_active"]);

function cell(value: unknown, numeric: Set<string>, bool: Set<string>, column: string): unknown {
  if (value === null || value === undefined) {
    return numeric.has(column) ? 0 : bool.has(column) ? false : "";
  }
  if (numeric.has(column)) return Number(value);
  if (bool.has(column)) return Boolean(value);
  return String(value);
}

function rowLiteral(values: unknown[]): string {
  return `[${values.map((v) => JSON.stringify(v)).join(", ")}]`;
}

/**
 * Validación estructural por fila: atrapa errores de orden de columnas (una
 * tupla desplazada produce códigos/familias que no cumplen estos invariantes)
 * antes de escribir el archivo. Los enums de tratamiento/classification ya los
 * garantizan los CHECK constraints de la migración 0048 en la BD.
 */
function assertRowInvariants(kind: "egreso" | "capex", row: Record<string, unknown>): void {
  const id = String(row.code ?? "");
  const family = String(row.family ?? "");
  const familyCode = String(row.family_code ?? "");
  if (!/^(CST|CAP)-\d{3}$/.test(id)) {
    throw new Error(`[generate-map] ${kind}: código de concepto inválido "${id}"`);
  }
  if (!/^\d{2}$/.test(familyCode)) {
    throw new Error(`[generate-map] ${kind} ${id}: family_code inválido "${familyCode}"`);
  }
  if (!family.startsWith(`${familyCode} `)) {
    throw new Error(`[generate-map] ${kind} ${id}: family "${family}" no empieza por el code "${familyCode}"`);
  }
  if (!String(row.name ?? "").trim()) {
    throw new Error(`[generate-map] ${kind} ${id}: concept vacío`);
  }
}

export async function generateMasterMap(
  pool: Pool,
  outFile: string = path.resolve(process.cwd(), FINANCE_MASTER_MAP_FILE),
): Promise<{ expenses: number; capex: number }> {
  const expenses = await pool.query(
    `SELECT ${EXPENSE_COLUMNS.join(", ")} FROM finance_concepts WHERE farm_id IS NULL ORDER BY code`,
  );
  const capex = await pool.query(
    `SELECT ${CAPEX_COLUMNS.join(", ")} FROM finance_capex_items WHERE farm_id IS NULL ORDER BY code`,
  );
  if ((expenses.rowCount ?? 0) === 0 || (capex.rowCount ?? 0) === 0) {
    throw new Error(
      `El maestro de la BD está vacío (egresos=${expenses.rowCount}, capex=${capex.rowCount}). ` +
        "El mapa de clasificación no puede generarse sin maestro curado.",
    );
  }

  const expenseRows = expenses.rows.map((row) => {
    assertRowInvariants("egreso", row);
    return rowLiteral(EXPENSE_COLUMNS.map((c) => cell(row[c], EXPENSE_NUMERIC, EXPENSE_BOOL, c)));
  });
  const capexRows = capex.rows.map((row) => {
    assertRowInvariants("capex", row);
    return rowLiteral(CAPEX_COLUMNS.map((c) => cell(row[c], CAPEX_NUMERIC, CAPEX_BOOL, c)));
  });

  const content = [
    "// AUTO-GENERADO — no editar a mano.",
    `// Generado desde la BD curada (filas farm_id NULL) el ${new Date().toISOString()},`,
    "// mismo criterio que db/seed/finance-master-canonical.sql (Rulings 15-17).",
    "// Regenerar tras curar (dump + mapa juntos):",
    "//   DATABASE_URL=<url> npx tsx scripts/generate-finance-master-dump.ts",
    "//   DATABASE_URL=<url> npx tsx scripts/generate-finance-master-map.ts",
    `// Contenido: ${expenseRows.length} egresos (CST-###), ${capexRows.length} CAPEX (CAP-###).`,
    "// Una tupla por concepto; las familias las derivan buildExpenseFamilies/",
    "// buildCapexFamilies en los wrappers standard-*-catalog.",
    "",
    "export type ExpenseMapRow = readonly [",
    "  id: string,",
    "  family: string,",
    "  familyCode: string,",
    "  familyLabel: string,",
    "  concept: string,",
    "  treatment: string,",
    "  driver: string,",
    "  costUnit: string,",
    "  measurementEvidence: string,",
    "  csvState: string,",
    "  poultryAllocationPct: number,",
    "  controlNote: string,",
    "  noDuplicateWith: string,",
    "  sourceUrl: string,",
    "  priority: string,",
    "  isActive: boolean,",
    "];",
    "",
    "export const EXPENSE_MAP_ROWS: readonly ExpenseMapRow[] = [",
    ...expenseRows.map((r) => `  ${r},`),
    "];",
    "",
    "export type CapexMapRow = readonly [",
    "  id: string,",
    "  family: string,",
    "  familyCode: string,",
    "  familyLabel: string,",
    "  subfamily: string,",
    "  concept: string,",
    "  classification: string,",
    "  destination: string,",
    "  unit: string,",
    "  suggestedLifeMonths: number,",
    "  suggestedResidualRate: number,",
    "  driver: string,",
    "  priority: string,",
    "  csvState: string,",
    "  classificationNote: string,",
    "  sourceUrl: string,",
    "  noDuplicateWith: string,",
    "  evidence: string,",
    "  priceHint: string,",
    "  isActive: boolean,",
    "];",
    "",
    "export const CAPEX_MAP_ROWS: readonly CapexMapRow[] = [",
    ...capexRows.map((r) => `  ${r},`),
    "];",
    "",
  ].join("\n");

  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, content, "utf8");
  return { expenses: expenseRows.length, capex: capexRows.length };
}

const isDirectExecution = Boolean(process.argv[1] && process.argv[1].endsWith("generate-finance-master-map.ts"));
if (isDirectExecution) {
  (async () => {
    if (!process.env.DATABASE_URL) {
      console.error("[generate-map] DATABASE_URL no está definida (BD con el maestro curado).");
      process.exit(1);
    }
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    try {
      const counts = await generateMasterMap(pool);
      console.log(
        `[generate-map] ${counts.expenses} egresos, ${counts.capex} CAPEX → ${FINANCE_MASTER_MAP_FILE}`,
      );
      process.exit(0);
    } catch (err) {
      console.error("[generate-map] Fallo:", err instanceof Error ? err.message : err);
      process.exit(1);
    } finally {
      await pool.end();
    }
  })();
}
