import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { db, pool } from "@/db";
import { runPendingMigrations } from "@/db/migrate-prod";
import { seedFinanceMasters } from "../scripts/seed-finance-masters";
import { RAW_STANDARD_EXPENSE_CATALOG } from "@/lib/finance/standard-expense-catalog-data";
import { RAW_STANDARD_CAPEX_CATALOG } from "@/lib/finance/standard-capex-catalog-data";

describe("Seed del maestro financiero", () => {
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

  it("vuelca los 303 egresos y 242 CAPEX como filas maestro (farm_id NULL)", async () => {
    const first = await seedFinanceMasters();
    expect(first.expenses).toBe(RAW_STANDARD_EXPENSE_CATALOG.length);
    expect(first.capex).toBe(RAW_STANDARD_CAPEX_CATALOG.length);
    const counts = await db.execute(sql`
      SELECT (SELECT count(*) FROM finance_concepts WHERE farm_id IS NULL) AS eg,
             (SELECT count(*) FROM finance_capex_items WHERE farm_id IS NULL) AS cx`);
    expect(Number(counts.rows[0]?.eg)).toBe(RAW_STANDARD_EXPENSE_CATALOG.length);
    expect(Number(counts.rows[0]?.cx)).toBe(RAW_STANDARD_CAPEX_CATALOG.length);
  });

  it("es idempotente: re-ejecutar no duplica", async () => {
    const second = await seedFinanceMasters();
    expect(second.expenses).toBe(0);
    expect(second.capex).toBe(0);
    const counts = await db.execute(sql`SELECT count(*) AS n FROM finance_concepts WHERE farm_id IS NULL`);
    expect(Number(counts.rows[0]?.n)).toBe(RAW_STANDARD_EXPENSE_CATALOG.length);
  });

  it("siembra las 26 familias de egresos y las familias CAPEX", async () => {
    const res = await db.execute(sql`
      SELECT kind, count(*)::int AS n FROM finance_concept_families WHERE farm_id IS NULL GROUP BY kind`);
    const byKind = Object.fromEntries(res.rows.map((r) => [r.kind, r.n]));
    expect(byKind.egresos).toBeGreaterThanOrEqual(26);
    expect(byKind.capex).toBeGreaterThanOrEqual(1);
  });
});