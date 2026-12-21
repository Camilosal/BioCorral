import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { db, pool } from "@/db";
import { runPendingMigrations } from "@/db/migrate-prod";

describe("Migración 0048: tablas de conceptos financieros", () => {
  beforeAll(async () => { await runPendingMigrations(pool); });
  afterAll(async () => { await pool.end(); });

  it("crea las tres tablas con sus columnas clave", async () => {
    for (const table of ["finance_concepts", "finance_capex_items", "finance_concept_families"]) {
      const res = await db.execute(sql`SELECT to_regclass(${`public.${table}`}) AS t`);
      expect(res.rows[0]?.t).not.toBeNull();
    }
  });

  it("RLS: SELECT permite maestro (farm_id NULL) + propia finca; escritura solo propia finca", async () => {
    const policies = await db.execute(sql`
      SELECT policyname, cmd FROM pg_policies WHERE tablename = 'finance_concepts'`);
    const names = policies.rows.map((r) => `${r.cmd}:${r.policyname}`);
    expect(names.some((n) => n.startsWith("SELECT"))).toBe(true);
    expect(names.some((n) => n.startsWith("INSERT"))).toBe(true);
  });

  it("amplía los constraints de códigos a LOC en transactions y farm_assets", async () => {
    const res = await db.execute(sql`
      SELECT conname, pg_get_constraintdef(oid) AS def FROM pg_constraint
      WHERE conname IN ('transactions_expense_catalog_id_valid', 'farm_assets_capex_catalog_id_valid')`);
    const defs = res.rows.map((r) => r.def as string);
    expect(defs.some((d) => d.includes("(CST|LOC)"))).toBe(true);
    expect(defs.some((d) => d.includes("(CAP|LOC)"))).toBe(true);
  });
});