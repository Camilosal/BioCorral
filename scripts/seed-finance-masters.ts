import fs from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";
import { db } from "@/db";

export interface SeedSummary {
  expenses: number;
  capex: number;
  families: number;
}

/** Archivo canónico del maestro (fuente ÚNICA del seed — Rulings 15-17). */
export const FINANCE_MASTER_DUMP_FILE = "db/seed/finance-master-canonical.sql";

/**
 * Parte el dump en sentencias: separador `--> statement-breakpoint` (convención
 * drizzle, la misma que migrate-prod) descartando líneas de comentario `--`.
 */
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

/** Ruta del dump: override por env o default relativo al cwd (mismo patrón que migrate-prod). */
export function resolveDumpPath(): string {
  return process.env.FINANCE_MASTER_DUMP_PATH
    ? path.resolve(process.env.FINANCE_MASTER_DUMP_PATH)
    : path.resolve(process.cwd(), FINANCE_MASTER_DUMP_FILE);
}

/**
 * Siembra el maestro financiero (filas farm_id NULL) aplicando EXCLUSIVAMENTE el
 * dump canónico curado en BD. No hay datos quemados en el código: la curaduría
 * vive en la base de datos y el dump se regenera desde ella
 * (scripts/generate-finance-master-dump.ts).
 *
 * Siembra única de arranque: el guard 409 de POST /api/superadmin/conceptos-maestros/seed
 * rechaza seeds sobre maestros ya sembrados; los `ON CONFLICT DO NOTHING` del dump
 * lo hacen seguro ante re-ejecuciones (idempotente por código).
 *
 * Corre en el pool de control (controlDb / gallinero_control_role) para escritura
 * del maestro: el pool tenant exige contexto de granja y sus policies RLS (mig
 * 0048/0049) no permiten escribir filas farm_id NULL.
 */
export async function seedFinanceMasters(
  executor: Pick<typeof db, "execute"> = db,
): Promise<SeedSummary> {
  const dumpPath = resolveDumpPath();
  if (!fs.existsSync(dumpPath)) {
    throw new Error(
      `Dump del maestro no encontrado en ${dumpPath}. Regenerar con: DATABASE_URL=<url> npx tsx scripts/generate-finance-master-dump.ts`,
    );
  }
  const statements = splitDumpStatements(fs.readFileSync(dumpPath, "utf8"));
  if (statements.length === 0) {
    throw new Error(`El dump ${dumpPath} no contiene sentencias INSERT.`);
  }

  const summary: SeedSummary = { expenses: 0, capex: 0, families: 0 };
  for (const stmt of statements) {
    const match = /^INSERT INTO (finance_concept_families|finance_concepts|finance_capex_items)\b/.exec(stmt);
    if (!match) {
      throw new Error(`Sentencia no reconocida en el dump: ${stmt.slice(0, 80)}…`);
    }
    // RETURNING permite contar solo las filas realmente insertadas
    // (ON CONFLICT DO NOTHING no las reporta en rowCount de pg).
    const result = await executor.execute(sql.raw(`${stmt.replace(/;\s*$/, "")} RETURNING code`));
    const inserted = result.rows.length;
    if (match[1] === "finance_concepts") summary.expenses += inserted;
    else if (match[1] === "finance_capex_items") summary.capex += inserted;
    else summary.families += inserted;
  }
  return summary;
}

// CLI: CONTROL_DATABASE_URL=<url> npx tsx scripts/seed-finance-masters.ts
// El maestro son filas farm_id NULL que solo puede escribir el pool de control
// (gallinero_control_role): el pool tenant exige contexto de granja y sus policies
// RLS (mig 0048/0049) no permiten escribir el maestro. Por eso el CLI construye su
// executor desde CONTROL_DATABASE_URL (mismo mecanismo que src/db/control.ts) y
// falla con instrucciones claras si la variable no está definida — nunca cae al
// pool tenant en producción.
const isDirectExecution = Boolean(process.argv[1] && process.argv[1].endsWith("seed-finance-masters.ts"));
if (isDirectExecution) {
  (async () => {
    if (!process.env.CONTROL_DATABASE_URL) {
      console.error(
        "[seed-masters] CONTROL_DATABASE_URL no está definida: el seed del maestro requiere el pool de control " +
          "(gallinero_control_role), no el pool tenant (que exige contexto de granja y no escribe filas farm_id NULL). " +
          "Usa POST /api/superadmin/conceptos-maestros/seed o configura CONTROL_DATABASE_URL.",
      );
      process.exit(1);
    }
    const { controlDb } = await import("@/db/control");
    const s = await seedFinanceMasters(controlDb);
    console.log(
      `[seed-masters] egresos nuevos: ${s.expenses}, capex nuevos: ${s.capex}, familias nuevas: ${s.families}`,
    );
    process.exit(0);
  })().catch((err) => {
    console.error("[seed-masters] Fallo:", err instanceof Error ? err.message : err);
    process.exit(1);
  });
}