import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { db, pool } from "@/db";
import { runPendingMigrations } from "@/db/migrate-prod";
import { financeConcepts, farms } from "@/db/schema";
import { runWithFarmContext, DEFAULT_FARM_ID } from "@/db/tenant-context";
import { loadExpenseCatalog } from "@/lib/finance/concepts-db";
import {
  FINANCE_MASTER_DUMP_FILE,
  seedFinanceMasters,
  splitDumpStatements,
} from "../scripts/seed-finance-masters";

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

  it("con cero conceptos propios reproduce el catálogo canónico del dump (Rulings 15-17)", async () => {
    const { items, families } = await loadExpenseCatalog(DEFAULT_FARM_ID);
    // El dump canónico es la fuente ÚNICA del seed: el loader debe reproducirlo exacto.
    const conceptsStmt = splitDumpStatements(
      fs.readFileSync(path.resolve(process.cwd(), FINANCE_MASTER_DUMP_FILE), "utf8"),
    ).find((s) => s.startsWith("INSERT INTO finance_concepts ("));
    expect(conceptsStmt).toBeDefined();
    // Cada tupla del INSERT empieza `(NULL, '<code>'` (farm_id NULL explícito, code primera columna).
    const canonicalCodes = [...conceptsStmt!.matchAll(/\(NULL,\s*'([^']+)'/g)].map((m) => m[1]);
    expect(canonicalCodes).toHaveLength(289);
    expect(items.filter((i) => i.id.startsWith("CST-")).map((i) => i.id)).toEqual(canonicalCodes);
    expect(items.length).toBe(canonicalCodes.length);
    // Familia 22 "Activos / inversión" retirada (sus duplicados viven en el catálogo CAPEX).
    expect(families.some((f) => f.code === "22")).toBe(false);
    // Familia 24 = Alimentación integrada (compra Y producción propia en finca).
    // Ruling 21 (Fase 1, 1.C): las banderas de familia vienen SIEMPRE de BD
    // (finance_concept_families overlayeado en el loader). La fila curada tiene
    // is_opex=true (verificado en finance-concepts-seed.test); buildExpenseFamilies
    // sola derivaría false (ALIMENTO ∉ OPEX_TREATMENTS) — la divergencia está
    // reconciliada: el loader aplica la fila DB sobre el meta derivado.
    const feed = families.find((f) => f.code === "24");
    expect(feed?.name).toContain("Alimentación");
    expect(feed?.isNonFeedExpense).toBe(false);
    expect(feed?.isOpex).toBe(true);
    expect(feed?.defaultTreatment).toBe("ALIMENTO");
    expect(items.some((i) => i.id === "CST-283")).toBe(true); // costo de producción de forraje
    expect(items.some((i) => i.id === "CST-284")).toBe(true); // procesamiento de alimento propio
    // Maestro limpio: sin banderas de migración (csv_state vacío en todo el catálogo).
    expect(items.every((i) => (i.csvState ?? "") === "")).toBe(true);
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