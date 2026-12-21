import { describe, expect, it } from "vitest";
import {
  computeConsumptionTotals,
  deductStockWithoutFloor,
  nextCatchupStart,
} from "@/lib/feeding/program-consumption";

describe("program-consumption (puro)", () => {
  it("agrupa el consumo total por alimento", () => {
    const totals = computeConsumptionTotals([
      { feedId: "a", quantity: "0.10" },
      { feedId: "b", quantity: "0.25" },
      { feedId: "a", quantity: "0.05" },
    ]);
    expect(totals).toEqual({ a: 0.15, b: 0.25 });
  });

  it("ignora cantidades no numéricas o no positivas", () => {
    const totals = computeConsumptionTotals([
      { feedId: "a", quantity: "0.10" },
      { feedId: "b", quantity: "no-num" },
      { feedId: "c", quantity: "0" },
      { feedId: "d", quantity: "-1" },
    ]);
    expect(totals).toEqual({ a: 0.1 });
  });

  it("el stock puede quedar negativo (deuda de alimento)", () => {
    expect(deductStockWithoutFloor(0, 0.1)).toBe("-0.10000");
    expect(deductStockWithoutFloor(3.68, 0.5)).toBe("3.18000");
    expect(deductStockWithoutFloor(-0.2, 0.3)).toBe("-0.50000");
  });

  it("nextCatchupStart arranca al día posterior al último procesado o en la fecha de referencia", () => {
    expect(nextCatchupStart("2026-11-22", "2026-12-21")).toBe("2026-11-23");
    expect(nextCatchupStart(null, "2026-12-21")).toBe("2026-12-21");
  });
});