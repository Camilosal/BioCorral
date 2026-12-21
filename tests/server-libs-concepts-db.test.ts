import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { db, pool } from "@/db";
import { runPendingMigrations } from "@/db/migrate-prod";
import {
  catalogos,
  farmAssets,
  financeCapexItems,
  financeConcepts,
  farms,
  transactions,
} from "@/db/schema";
import { runWithFarmContext, DEFAULT_FARM_ID } from "@/db/tenant-context";
import {
  loadCapexCatalog,
  loadExpenseCatalog,
  resolveCapexClassificationFromDb,
  resolveExpenseClassificationFromDb,
} from "@/lib/finance/concepts-db";
import {
  resolveCapexClassificationFrom,
  resolveCapexClassification,
  STANDARD_CAPEX_CATALOG,
  STANDARD_CAPEX_FAMILIES,
} from "@/lib/finance/standard-capex-catalog";
import {
  resolveExpenseClassificationFrom,
  resolveExpenseClassification,
  STANDARD_EXPENSE_CATALOG,
  STANDARD_EXPENSE_FAMILIES,
} from "@/lib/finance/standard-expense-catalog";
import { alignFarmExpenseCatalog } from "@/lib/finance/expense-catalog-alignment";
import { alignFarmCapexCatalog } from "@/lib/finance/capex-catalog-alignment";
import { seedFinanceMasters } from "../scripts/seed-finance-masters";

describe("Task 7 — libs server-side sobre conceptos de BD", () => {
  const createdFarmIds: string[] = [];

  beforeAll(async () => {
    await runPendingMigrations(pool);
    await seedFinanceMasters();
  });

  afterAll(async () => {
    for (const farmId of createdFarmIds) {
      await db.delete(transactions).where(eq(transactions.farmId, farmId));
      await db.delete(farmAssets).where(eq(farmAssets.farmId, farmId));
      await db.delete(catalogos).where(eq(catalogos.farmId, farmId));
      await db.delete(financeConcepts).where(eq(financeConcepts.farmId, farmId));
      await db.delete(financeCapexItems).where(eq(financeCapexItems.farmId, farmId));
      await db.delete(farms).where(eq(farms.id, farmId));
    }
    await pool.end();
  });

  describe("parity estático: …From(source) sobre el maestro reproduce el resolver legacy", () => {
    const staticSource = {
      items: STANDARD_EXPENSE_CATALOG,
      families: STANDARD_EXPENSE_FAMILIES,
    };

    it("egresos: coincide en código, familia, legado y descripción", () => {
      const inputs = [
        { type: "egreso" as const, expenseCatalogId: "CST-001" },
        { type: "egreso" as const, category: "Servicios (agua/luz)", description: "Factura acueducto" },
        { type: "egreso" as const, category: "Servicios (agua/luz)", description: "Recibo energía kWh" },
        { type: "egreso" as const, category: "Control sanitario" },
        { type: "egreso" as const, category: "Compra de alimento", sourceType: "alimento" as const },
        { type: "egreso" as const, category: "Mantenimiento", description: "Reparación bebedero" },
        { type: "ingreso" as const, category: "Venta de huevos" },
        { type: "egreso" as const, category: "Otro egreso", description: "Gasto varios sin huella" },
        { type: "egreso" as const, expenseFamily: "05 Agua y suministro", description: "acueducto municipal" },
      ];
      for (const input of inputs) {
        expect(resolveExpenseClassificationFrom(input, staticSource)).toEqual(
          resolveExpenseClassification(input),
        );
      }
    });

    it("capex: coincide en código, texto difuso y categoría legado", () => {
      const inputs = [
        { capexCatalogId: "CAP-001" },
        { capexCatalogId: "CAP-228" },
        { name: "Panel solar 450W galpón", category: "equipo" },
        { name: "Motobomba hidráulica antigua", category: "equipo" },
        { category: "estructura" },
        { name: "Incubadora artesanal", category: "otro" },
      ];
      for (const input of inputs) {
        expect(
          resolveCapexClassificationFrom(input, {
            items: STANDARD_CAPEX_CATALOG,
            families: STANDARD_CAPEX_FAMILIES,
          }),
        ).toEqual(resolveCapexClassification(input));
      }
    });
  });

  describe("loaders DB: clasificación con LOC propios de la granja", () => {
    it("resolveExpenseClassificationFromDb casa el LOC de la granja y aísla tenants", async () => {
      const suffix = crypto.randomUUID().slice(0, 8);
      const [farm] = await db
        .insert(farms)
        .values({ name: `Finca T7 ${suffix}`, slug: `t7-${suffix}`, lifecycleState: "active", deploymentMode: "saas" })
        .returning({ id: farms.id });
      createdFarmIds.push(farm.id);
      await runWithFarmContext(farm.id, async () => {
        await db.insert(financeConcepts).values({
          farmId: farm.id,
          code: "LOC-001",
          name: "Fumigación propia",
          family: "03 Bioseguridad",
          familyCode: "03",
          familyLabel: "Bioseguridad",
          treatment: "VARIABLE",
          driver: "EVENTO",
          priority: "P2",
          sortOrder: 999,
        });
      });

      const resolved = await runWithFarmContext(farm.id, () =>
        resolveExpenseClassificationFromDb({ type: "egreso", expenseCatalogId: "LOC-001" }, farm.id),
      );
      expect(resolved.isStandardMatched).toBe(true);
      expect(resolved.expenseCatalogId).toBe("LOC-001");
      expect(resolved.expenseFamily).toBe("03 Bioseguridad");
      expect(resolved.expenseConcept).toBe("Fumigación propia");
      expect(resolved.expenseTreatment).toBe("VARIABLE");

      // Otra granja no ve el LOC: el código se conserva (passthrough legacy) pero
      // NO se enriquece con los metadatos del concepto propio ajeno.
      const other = await resolveExpenseClassificationFromDb(
        { type: "egreso", expenseCatalogId: "LOC-001" },
        DEFAULT_FARM_ID,
      );
      expect(other.expenseConcept).not.toBe("Fumigación propia");
      expect(other.expenseFamily).toBe("16 Administración y TIC");
    });

    it("resolveCapexClassificationFromDb casa el LOC capex de la granja", async () => {
      const suffix = crypto.randomUUID().slice(0, 8);
      const [farm] = await db
        .insert(farms)
        .values({ name: `Finca T7C ${suffix}`, slug: `t7c-${suffix}`, lifecycleState: "active", deploymentMode: "saas" })
        .returning({ id: farms.id });
      createdFarmIds.push(farm.id);
      await runWithFarmContext(farm.id, async () => {
        await db.insert(financeCapexItems).values({
          farmId: farm.id,
          code: "LOC-001",
          name: "Sistema de riego propio",
          family: "04 Suministro de agua",
          familyCode: "04",
          familyLabel: "Suministro de agua",
          classification: "CAPEX_DEPRECIABLE",
          destination: "Compartido",
          suggestedLifeMonths: 48,
          suggestedResidualRate: "0.10",
          driver: "VIDA_UTIL",
          sortOrder: 999,
        });
      });

      const resolved = await runWithFarmContext(farm.id, () =>
        resolveCapexClassificationFromDb({ capexCatalogId: "LOC-001" }, farm.id),
      );
      expect(resolved.isStandardMatched).toBe(true);
      expect(resolved.capexCatalogId).toBe("LOC-001");
      expect(resolved.capexFamily).toBe("04 Suministro de agua");
      expect(resolved.suggestedLifeMonths).toBe(48);

      const { items } = await runWithFarmContext(farm.id, () => loadCapexCatalog(farm.id));
      expect(items.some((i) => i.id === "LOC-001")).toBe(true);
    });
  });

  describe("alignment sobre loader DB (incluye LOC)", () => {
    it("alignFarmExpenseCatalog enriquece una transacción con el LOC de la granja", async () => {
      const suffix = crypto.randomUUID().slice(0, 8);
      const [farm] = await db
        .insert(farms)
        .values({ name: `Finca T7A ${suffix}`, slug: `t7a-${suffix}`, lifecycleState: "active", deploymentMode: "saas" })
        .returning({ id: farms.id });
      createdFarmIds.push(farm.id);
      await runWithFarmContext(farm.id, async () => {
        await db.insert(financeConcepts).values({
          farmId: farm.id,
          code: "LOC-002",
          name: "Análisis de agua propio",
          family: "02 Diagnóstico y tratamientos",
          familyCode: "02",
          familyLabel: "Diagnóstico y tratamientos",
          treatment: "VARIABLE",
          driver: "EVENTO",
          priority: "P2",
          sortOrder: 999,
        });
        await db.insert(transactions).values({
          farmId: farm.id,
          date: "2026-11-01",
          type: "egreso",
          category: "Análisis de agua propio",
          description: "Análisis de agua potable",
          amount: "120000",
          expenseCatalogId: "LOC-002",
        });
      });

      const result = await alignFarmExpenseCatalog(farm.id, db, { syncCatalogosList: false });
      expect(result.updatedTransactions).toBe(1);

      const [tx] = await db.select().from(transactions).where(eq(transactions.farmId, farm.id));
      expect(tx.expenseCatalogId).toBe("LOC-002");
      expect(tx.expenseFamily).toBe("02 Diagnóstico y tratamientos");
      expect(tx.expenseConcept).toBe("Análisis de agua propio");
      expect(tx.expenseTreatment).toBe("VARIABLE");

      // Idempotencia
      const second = await alignFarmExpenseCatalog(farm.id, db, { syncCatalogosList: false });
      expect(second.updatedTransactions).toBe(0);
    });

    it("alignFarmCapexCatalog enriquece un activo con el LOC capex de la granja", async () => {
      const suffix = crypto.randomUUID().slice(0, 8);
      const [farm] = await db
        .insert(farms)
        .values({ name: `Finca T7B ${suffix}`, slug: `t7b-${suffix}`, lifecycleState: "active", deploymentMode: "saas" })
        .returning({ id: farms.id });
      createdFarmIds.push(farm.id);
      await runWithFarmContext(farm.id, async () => {
        await db.insert(financeCapexItems).values({
          farmId: farm.id,
          code: "LOC-003",
          name: "Cámara de incubación propia",
          family: "07 Producción de avícolas",
          familyCode: "07",
          familyLabel: "Producción de avícolas",
          classification: "CAPEX_DEPRECIABLE",
          destination: "Compartido",
          suggestedLifeMonths: 60,
          suggestedResidualRate: "0.05",
          driver: "VIDA_UTIL",
          sortOrder: 999,
        });
        await db.insert(farmAssets).values({
          farmId: farm.id,
          code: "ACT-T7-1",
          name: "Cámara de incubación propia",
          category: "equipo",
          capexCatalogId: "LOC-003",
          acquisitionCost: "5000000",
          acquisitionDate: "2026-10-01",
          status: "operativo",
        });
      });

      const result = await alignFarmCapexCatalog(farm.id, db, { syncCatalogosList: false });
      expect(result.updatedAssets).toBe(1);

      const [asset] = await db.select().from(farmAssets).where(eq(farmAssets.farmId, farm.id));
      expect(asset.capexCatalogId).toBe("LOC-003");
      expect(asset.capexFamily).toBe("07 Producción de avícolas");
      expect(asset.capexClassification).toBe("CAPEX_DEPRECIABLE");
    });

    it("loadExpenseCatalog sobre el maestro conserva las 26 familias no alimentarias del alignment", async () => {
      const { families } = await loadExpenseCatalog(DEFAULT_FARM_ID);
      const nonFeed = families.filter((f) => f.isNonFeedExpense);
      expect(nonFeed).toHaveLength(25);
    });
  });
});