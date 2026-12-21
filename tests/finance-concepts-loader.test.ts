import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import crypto from "node:crypto";
import { db, pool } from "@/db";
import { runPendingMigrations } from "@/db/migrate-prod";
import { financeConcepts, farms } from "@/db/schema";
import { runWithFarmContext, DEFAULT_FARM_ID } from "@/db/tenant-context";
import { loadExpenseCatalog } from "@/lib/finance/concepts-db";
import { STANDARD_EXPENSE_CATALOG, STANDARD_EXPENSE_FAMILIES } from "@/lib/finance/standard-expense-catalog";
import { seedFinanceMasters } from "../scripts/seed-finance-masters";

describe("Loader de conceptos desde BD", () => {
  const createdFarmIds: string[] = [];
  beforeAll(async () => {
    await runPendingMigrations(pool);
    await seedFinanceMasters();
  });
  afterAll(async () => {
    for (const farmId of createdFarmIds) {
      await db.delete(financeConcepts).where(eq(financeConcepts.farmId, farmId));
    }
    await pool.end();
  });

  it("con cero conceptos propios reproduce el catálogo estático legacy", async () => {
    const { items, families } = await loadExpenseCatalog(DEFAULT_FARM_ID);
    expect(items.length).toBe(STANDARD_EXPENSE_CATALOG.length);
    expect(items.map((i) => i.id)).toEqual(STANDARD_EXPENSE_CATALOG.map((i) => i.id));
    expect(families.map((f) => f.code)).toEqual(STANDARD_EXPENSE_FAMILIES.map((f) => f.code));
    const sample = items[0];
    const legacy = STANDARD_EXPENSE_CATALOG[0];
    expect(sample.treatment).toBe(legacy.treatment);
    expect(sample.isOpex).toBe(legacy.isOpex);
    expect(sample.defaultLegacyCategory).toBe(legacy.defaultLegacyCategory);
    expect(sample.recommendedProrationBasis).toBe(legacy.recommendedProrationBasis);
  });

  it("incluye LOC propios de la granja y los aísla entre tenants", async () => {
    const suffix = crypto.randomUUID().slice(0, 8);
    const [farm] = await db.insert(farms).values({ name: `Finca LOC ${suffix}`, slug: `loc-${suffix}`, lifecycleState: "active", deploymentMode: "saas" }).returning({ id: farms.id });
    createdFarmIds.push(farm.id);
    await runWithFarmContext(farm.id, async () => {
      await db.insert(financeConcepts).values({
        farmId: farm.id, code: "LOC-001", name: "Concepto propio", family: "26 Otros",
        familyCode: "26", familyLabel: "Otros", treatment: "VARIABLE", driver: "EVENTO",
        priority: "P2", sortOrder: 999,
      });
    });
    const own = await runWithFarmContext(farm.id, () => loadExpenseCatalog(farm.id));
    expect(own.items.some((i) => i.id === "LOC-001" && i.concept === "Concepto propio")).toBe(true);
    const other = await loadExpenseCatalog(DEFAULT_FARM_ID);
    expect(other.items.some((i) => i.id === "LOC-001")).toBe(false);
  });

  it("excluye conceptos inactivos", async () => {
    const suffix = crypto.randomUUID().slice(0, 8);
    const [farm] = await db.insert(farms).values({ name: `Finca OFF ${suffix}`, slug: `off-${suffix}`, lifecycleState: "active", deploymentMode: "saas" }).returning({ id: farms.id });
    createdFarmIds.push(farm.id);
    await runWithFarmContext(farm.id, async () => {
      await db.insert(financeConcepts).values({
        farmId: farm.id, code: "LOC-002", name: "Inactivo", family: "26 Otros",
        familyCode: "26", familyLabel: "Otros", treatment: "FIJO", driver: "MES",
        priority: "P2", isActive: false, sortOrder: 998,
      });
    });
    const res = await runWithFarmContext(farm.id, () => loadExpenseCatalog(farm.id));
    expect(res.items.some((i) => i.id === "LOC-002")).toBe(false);
  });
});