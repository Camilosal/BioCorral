import { describe, expect, it } from "vitest";
import { computeUnitBreakEven } from "@/lib/analytics/unit-break-even";

const base = {
  directExpenses: 200_000,
  accruedFeedCost: 600_000,
  accruedSupplyCost: 100_000,
  proratedSharedCost: 150_000,
  imputedOwnerLabor: 100_000,
  depreciationCost: 50_000,
};

describe("computeUnitBreakEven (fórmula FIN-05)", () => {
  it("calcula el precio de equilibrio por huevo y por bandeja de 30", () => {
    const r = computeUnitBreakEven({ ...base, usefulUnits: 3_000 });
    expect(r.poolCost).toBe(1_200_000);
    expect(r.costPerUnit).toBe(400);
    expect(r.breakEvenPrice).toBe(400);
    expect(r.costPerTray30).toBe(12_000);
  });

  it("calcula margen unitario y por bandeja frente al precio de venta", () => {
    const r = computeUnitBreakEven({ ...base, usefulUnits: 3_000, soldUnits: 2_500, soldRevenue: 1_100_000 });
    expect(r.avgSalePrice).toBe(440);
    expect(r.unitMargin).toBe(40);
    expect(r.marginPerTray30).toBe(1_200);
    expect(r.belowBreakEven).toBe(false);
  });

  it("alerta cuando el precio promedio queda bajo el costo unitario", () => {
    const r = computeUnitBreakEven({ ...base, usefulUnits: 3_000, soldUnits: 2_500, soldRevenue: 900_000 });
    expect(r.avgSalePrice).toBe(360);
    expect(r.unitMargin).toBe(-40);
    expect(r.marginPerTray30).toBe(-1_200);
    expect(r.belowBreakEven).toBe(true);
  });

  it("devuelve nulls sin venta, sin producción o sin costos", () => {
    const sinVenta = computeUnitBreakEven({ ...base, usefulUnits: 3_000 });
    expect(sinVenta.avgSalePrice).toBeNull();
    expect(sinVenta.unitMargin).toBeNull();
    expect(sinVenta.belowBreakEven).toBeNull();

    const sinProduccion = computeUnitBreakEven({ ...base, usefulUnits: 0 });
    expect(sinProduccion.costPerUnit).toBeNull();
    expect(sinProduccion.costPerTray30).toBeNull();
    expect(sinProduccion.breakEvenPrice).toBeNull();

    const sinCostos = computeUnitBreakEven({
      directExpenses: 0, accruedFeedCost: 0, accruedSupplyCost: 0,
      proratedSharedCost: 0, imputedOwnerLabor: 0, depreciationCost: 0,
      usefulUnits: 3_000,
    });
    expect(sinCostos.costPerUnit).toBeNull();
  });

  it("redondea a dos decimales y desglosa el pool con porcentajes que suman 100", () => {
    const r = computeUnitBreakEven({ ...base, usefulUnits: 3 });
    expect(r.costPerUnit).toBe(400_000);

    const tercio = computeUnitBreakEven({
      directExpenses: 100, accruedFeedCost: 0, accruedSupplyCost: 0,
      proratedSharedCost: 0, imputedOwnerLabor: 0, depreciationCost: 0,
      usefulUnits: 3,
    });
    expect(tercio.costPerUnit).toBe(33.33);

    expect(r.poolBreakdown).toHaveLength(6);
    expect(r.poolBreakdown.reduce((s, e) => s + e.sharePct, 0)).toBe(100);
    expect(r.poolBreakdown.find((e) => e.key === "accruedFeedCost")).toEqual({
      key: "accruedFeedCost", amount: 600_000, sharePct: 50,
    });
  });
});
