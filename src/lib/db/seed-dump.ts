/**
 * Helpers compartidos para dumps SQL de siembra (convención fin-conceptos,
 * Rulings 15-17 de esa rama): el dump es la fuente única del seed y la BD
 * curada es la fuente del dump. Parseo, serialización y ejecución con conteo
 * por tabla. Sin imports de pools: cualquier script o repository lo usa.
 */
import fs from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";

export const REFERENCE_DUMP_FILES = {
  icaVademecum: "db/seed/ica-vademecum-canonical.sql",
  normativeCatalog: "db/seed/normative-catalog-canonical.sql",
  divipola: "db/seed/divipola-municipalities-canonical.sql",
  feedMaster: "db/seed/feed-master-canonical.sql",
  referenceSettings: "db/seed/reference-settings-canonical.sql",
} as const;

/** Parte el dump en sentencias: separador `--> statement-breakpoint`, ignora líneas `--`. */
export function splitDumpStatements(fileText: string): string[] {
  return fileText
    .split("--> statement-breakpoint")
    .map((chunk) =>
      chunk
        .split("\n")
        .filter((line) => !line.trimStart().startsWith("--"))
        .join("\n")
        .trim(),
    )
    .filter((stmt) => stmt.length > 0);
}

/** Literal SQL. Los objetos/array (jsonb devuelto parseado por node-pg) se serializan JSON. */
export function lit(value: unknown): string {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "NULL";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (value instanceof Date) return `'${value.toISOString()}'`;
  if (typeof value === "object") return `'${JSON.stringify(value).replace(/'/g, "''")}'`;
  return `'${String(value).replace(/'/g, "''")}'`;
}

/** INSERT multi-fila idempotente (ON CONFLICT DO NOTHING sobre el target dado).
 *  Los identificadores de columna se emiten entrecomillados: feed_master_items
 *  tiene la columna reservada `group` y sin comillas el dump no es ejecutable. */
export function buildInsertStatement(
  table: string,
  columns: readonly string[],
  rows: Array<Record<string, unknown>>,
  conflictTarget: string,
): string {
  const header = `INSERT INTO ${table} (${columns.map((c) => `"${c}"`).join(", ")}) VALUES`;
  const tuples = rows.map((row) => `  (${columns.map((c) => lit(row[c])).join(", ")})`);
  return `${header}\n${tuples.join(",\n")}\nON CONFLICT ${conflictTarget} DO NOTHING;`;
}

export function resolveDumpFile(relPath: string): string {
  return path.resolve(process.cwd(), relPath);
}

/** Lee y valida un dump del repo (fallback: cwd del proceso = raíz del repo). */
export function readDumpStatements(relPath: string): string[] {
  const file = resolveDumpFile(relPath);
  if (!fs.existsSync(file)) {
    throw new Error(
      `Dump no encontrado en ${file}. Regenerar con: DATABASE_URL=<url> npx tsx scripts/generate-reference-catalog-dumps.ts`,
    );
  }
  const statements = splitDumpStatements(fs.readFileSync(file, "utf8"));
  if (statements.length === 0) {
    throw new Error(`El dump ${file} no contiene sentencias INSERT.`);
  }
  return statements;
}

/** Ejecuta sentencias INSERT del dump y devuelve filas realmente insertadas por tabla
 *  (RETURNING + ON CONFLICT DO NOTHING: las filas no insertadas no se cuentan). */
export async function executeDumpStatementsGrouped(
  statements: string[],
  executor: { execute: (query: ReturnType<typeof sql.raw>) => Promise<{ rows: unknown[] }> },
): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const stmt of statements) {
    const match = /^INSERT INTO ([a-z_]+)\b/i.exec(stmt);
    if (!match) {
      throw new Error(`Sentencia no reconocida en el dump: ${stmt.slice(0, 80)}…`);
    }
    const table = match[1];
    const result = await executor.execute(sql.raw(`${stmt.replace(/;\s*$/, "")} RETURNING *`));
    counts[table] = (counts[table] ?? 0) + result.rows.length;
  }
  return counts;
}