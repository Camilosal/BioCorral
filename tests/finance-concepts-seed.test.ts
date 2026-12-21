import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";
import { db, pool } from "@/db";
import { runPendingMigrations } from "@/db/migrate-prod";
import {
  FINANCE_MASTER_DUMP_FILE,
  seedFinanceMasters,
  splitDumpStatements,
} from "../scripts/seed-finance-masters";

// Cantidades canónicas del dump curado (Ruling 17): 289 egresos (303 originales
// menos los 14 duplicados de la familia 22 "Activos / inversión" que viven en el
// catálogo CAPEX), 242 CAPEX, 46 familias (25 egresos + 21 capex; la familia 22
// se retiró por vacía). El maestro nace limpio: sin banderas de migración.
const CANONICAL = { expenses: 289, capex: 242, families: 46 };

describe("Seed del maestro financiero (dump canónico único)", () => {
  beforeAll(async () => {
    await runPendingMigrations(pool);
    // El test debe ser autocontenido y determinista en cada corrida: runPendingMigrations
    // no resetea datos, así que borramos los maestros sembrados en corridas anteriores.
    // (Los tests corren como `admin`, superuser con BYPASSRLS: RLS no bloquea.)
    await db.execute(sql`DELETE FROM finance_concepts WHERE farm_id IS NULL`);
    await db.execute(sql`DELETE FROM finance_capex_items WHERE farm_id IS NULL`);
    await db.execute(sql`DELETE FROM finance_concept_families WHERE farm_id IS NULL`);
  });
  afterAll(async () => { await pool.end(); });

  it("el dump canónico existe y contiene exactamente las 3 tablas del maestro", () => {
    const dumpPath = path.resolve(process.cwd(), FINANCE_MASTER_DUMP_FILE);
    expect(fs.existsSync(dumpPath)).toBe(true);
    const statements = splitDumpStatements(fs.readFileSync(dumpPath, "utf8"));
    expect(statements).toHaveLength(3);
    expect(statements.some((s) => s.startsWith("INSERT INTO finance_concept_families ("))).toBe(true);
    expect(statements.some((s) => s.startsWith("INSERT INTO finance_concepts ("))).toBe(true);
    expect(statements.some((s) => s.startsWith("INSERT INTO finance_capex_items ("))).toBe(true);
    // Sin banderas de migración en el contenido: csv_state vacío en filas maestro
    expect(statements.filter((s) => s.startsWith("INSERT INTO finance_concepts (")).join(" ")).not.toContain("'PENDIENTE'");
    expect(statements.filter((s) => s.startsWith("INSERT INTO finance_capex_items (")).join(" ")).not.toContain("'CANDIDATO'");
  });

  it("siembra el maestro completo desde el dump (289 egresos, 242 CAPEX, 46 familias)", async () => {
    const first = await seedFinanceMasters();
    expect(first.expenses).toBe(CANONICAL.expenses);
    expect(first.capex).toBe(CANONICAL.capex);
    expect(first.families).toBe(CANONICAL.families);
    const counts = await db.execute(sql`
      SELECT (SELECT count(*) FROM finance_concepts WHERE farm_id IS NULL) AS eg,
             (SELECT count(*) FROM finance_capex_items WHERE farm_id IS NULL) AS cx,
             (SELECT count(*) FROM finance_concept_families WHERE farm_id IS NULL) AS fam`);
    expect(Number(counts.rows[0]?.eg)).toBe(CANONICAL.expenses);
    expect(Number(counts.rows[0]?.cx)).toBe(CANONICAL.capex);
    expect(Number(counts.rows[0]?.fam)).toBe(CANONICAL.families);
  });

  it("es idempotente: re-ejecutar no duplica", async () => {
    const second = await seedFinanceMasters();
    expect(second.expenses).toBe(0);
    expect(second.capex).toBe(0);
    expect(second.families).toBe(0);
    const counts = await db.execute(sql`SELECT count(*) AS n FROM finance_concepts WHERE farm_id IS NULL`);
    expect(Number(counts.rows[0]?.n)).toBe(CANONICAL.expenses);
  });

  it("el maestro nace limpio: sin banderas, sin familia 22 y con Alimentación integrada (Ruling 17)", async () => {
    const res = await db.execute(sql`
      SELECT (SELECT count(*) FROM finance_concepts
               WHERE farm_id IS NULL AND (csv_state <> '' OR no_duplicate_with <> '' OR control_note <> '')) AS banderas_eg,
             (SELECT count(*) FROM finance_capex_items
               WHERE farm_id IS NULL AND (csv_state <> '' OR no_duplicate_with <> '' OR classification_note <> '')) AS banderas_cx,
             (SELECT count(*) FROM finance_concepts WHERE farm_id IS NULL AND family_code = '22') AS fam22,
             (SELECT name FROM finance_concept_families
               WHERE farm_id IS NULL AND kind = 'egresos' AND code = '24') AS fam24,
             (SELECT is_opex FROM finance_concept_families
               WHERE farm_id IS NULL AND kind = 'egresos' AND code = '24') AS fam24_opex,
             (SELECT count(*) FROM finance_concepts WHERE farm_id IS NULL AND family_code = '24') AS feed_concepts`);
    expect(Number(res.rows[0]?.banderas_eg)).toBe(0);
    expect(Number(res.rows[0]?.banderas_cx)).toBe(0);
    expect(Number(res.rows[0]?.fam22)).toBe(0);
    expect(res.rows[0]?.fam24).toBe("Alimentación");
    expect(res.rows[0]?.fam24_opex).toBe(true);
    // Alimentación integrada al catálogo central: los 9 conceptos de compra/producción/procesado
    expect(Number(res.rows[0]?.feed_concepts)).toBe(9);
  });
});