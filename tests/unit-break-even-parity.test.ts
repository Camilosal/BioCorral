import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { DEFAULT_FARM_ID, runWithFarmContext } from "@/db/tenant-context";
import { __setSettingsCacheForTests } from "@/lib/settings";
import { eggProduction, eggSales, eggSalesItems, transactions } from "@/db/schema";
import { computeAnalyticalAccounting } from "@/lib/analytics/contabilidad-analitica";
import { computeUnitBreakEven } from "@/lib/analytics/unit-break-even";

const FROM = "2026-11-01";
const TO = "2026-11-30";

describe("paridad del punto de equilibrio: app ↔ función pura", () => {
  const ids: { prod?: string; tx?: string; sale?: string } = {};

  beforeAll(async () => {
    await __setSettingsCacheForTests({});
    const [prod] = await db
      .insert(eggProduction)
      .values({
        farmId: DEFAULT_FARM_ID,
        date: "2026-11-10",
        species: "gallina",
        totalCollected: 100,
        broken: 2,
        discarded: 1,
        forIncubation: 1,
        quantityAutoconsumo: 0,
        quantityExcedente: 96,
      })
      .returning({ id: eggProduction.id });
    ids.prod = prod.id;

    const [tx] = await db
      .insert(transactions)
      .values({
        farmId: DEFAULT_FARM_ID,
        date: "2026-11-05",
        type: "egreso",
        category: "control sanitario",
        description: "Medicamento para el lote de postura",
        sourceType: "sanidad",
        amount: "300000",
        species: "gallina",
      })
      .returning({ id: transactions.id });
    ids.tx = tx.id;

    const [sale] = await db
      .insert(eggSales)
      .values({
        farmId: DEFAULT_FARM_ID,
        date: "2026-11-12",
        species: "gallina",
        quantity: 96,
        pricePerUnit: "450",
        totalAmount: "43200",
      })
      .returning({ id: eggSales.id });
    ids.sale = sale.id;

    // Las ventas de huevo se agregan desde eggSalesItems (JOIN con eggSales); sin este detalle, soldEggs = 0.
    await db.insert(eggSalesItems).values({
      farmId: DEFAULT_FARM_ID,
      saleId: sale.id,
      size: "AA",
      quantity: 96,
      pricePerUnit: "450",
      totalAmount: "43200",
    });
  });

  afterAll(async () => {
    if (ids.sale) await db.delete(eggSales).where(eq(eggSales.id, ids.sale));
    if (ids.tx) await db.delete(transactions).where(eq(transactions.id, ids.tx));
    if (ids.prod) await db.delete(eggProduction).where(eq(eggProduction.id, ids.prod));
    await __setSettingsCacheForTests(null);
  });

  it("reproduce breakevenPricePerEgg, realCostPerTray30 y la alerta desde los componentes publicados", async () => {
    // La app invoca computeAnalyticalAccounting dentro de un contexto de granja (withApiHandler),
    // que activa el aislamiento RLS por tenant; sin él se ven residuos de otras granjas de pruebas.
    const payload = await runWithFarmContext(DEFAULT_FARM_ID, () =>
      computeAnalyticalAccounting({ from: FROM, to: TO }),
    );
    const eggs = payload.unitEconomics.eggs;

    expect(eggs.totalEggsCollected).toBe(96);
    expect(eggs.realCostPerEgg).not.toBeNull();
    expect(eggs.soldEggs).toBe(96);

    const c = eggs.costCoverage.components;
    const rebuilt = computeUnitBreakEven({
      directExpenses: c.directExpenses,
      accruedFeedCost: c.feed.amount ?? 0,
      accruedSupplyCost: c.accruedSupplies,
      proratedSharedCost: c.sharedAllocations,
      imputedOwnerLabor: c.ownerLabor,
      depreciationCost: c.depreciation,
      usefulUnits: eggs.totalEggsCollected,
      soldUnits: eggs.soldEggs,
      soldRevenue: 43_200,
    });

    expect(rebuilt.poolCost).toBe(eggs.poolCost);
    expect(rebuilt.costPerUnit).toBe(eggs.realCostPerEgg);
    expect(rebuilt.costPerTray30).toBe(eggs.realCostPerTray30);
    expect(rebuilt.unitMargin).toBe(eggs.saleMargin?.unitMargin);
    expect(rebuilt.belowBreakEven).toBe(eggs.breakevenAlert);
  });
});
