import { describe, expect, it } from "vitest";
import { DEFAULT_FARM_ID } from "@/db/tenant-context";
import { getPlanEntitlements, resolveCommercialPlan } from "@/lib/pricing/entitlements";
import { canManagePlatformTenants } from "@/lib/superadmin-tenants";
import { computeIth, evaluateSensorAlert } from "@/lib/sensor-metrics";
import { batchReadiness } from "@/lib/flock";
import { buildIncubationMicroInsight } from "@/lib/micro-insights";
import { suggestCarbonKg } from "@/lib/compost-formula";

import { measuredGrowth } from "@/lib/analytics/measured-feed-conversion";
import { summarizeLayingObservations } from "@/lib/analytics/laying-observations";
import { marketableCollectedEggs } from "@/lib/analytics/marketable-eggs";

describe("Lógica compartida por rutas API", () => {
  it("usa solo el alimento atribuido y exige peso inicial y de las bajas", () => {
    const batch = { id: "lote", startDate: "2026-11-05", initialQuantity: 10, currentQuantity: 9, initialLiveWeightKg: "3", avgWeightKg: "1.5" };
    const feeds = [{ quantity: "9000", unit: "g", unitCost: "1" }, { quantity: "6", unit: "kg", unitCost: "1000" }];
    const losses = [{ quantity: 1, totalWeightKg: "1" }];
    expect(measuredGrowth(batch, feeds, losses)).toEqual({ feedKg: 15, gainKg: 11.5, feedCost: 15000, fcr: 15 / 11.5 });
    expect(measuredGrowth(batch, feeds, [{ quantity: 1, totalWeightKg: null }])).toBeNull();
    expect(measuredGrowth(batch, feeds, [])).toBeNull();
  });

  it("cuenta aves una vez por lugar y día y conserva el porcentaje pendiente si falta el denominador", () => {
    const record = { date: "2026-11-05", species: "gallina", batchId: null, locationId: "galpon", totalCollected: 5, birdsAtStart: 10 };
    const data = [record, { ...record, totalCollected: 3 }, { ...record, date: "2026-11-06", totalCollected: 3, birdsAtStart: 5 }];
    expect(summarizeLayingObservations(data)).toEqual({
      rate: 73.33, series: [{ date: record.date, total: 8, rate: 80 }, { date: "2026-11-06", total: 3, rate: 60 }],
    });
    expect(summarizeLayingObservations([record, { ...record, birdsAtStart: 11 }]).rate).toBeNull();
    expect(marketableCollectedEggs({ totalCollected: 20, broken: 1, discarded: 2, forIncubation: 3, quantityAutoconsumo: 4 })).toBe(10);
  });

  it("resuelve cupos de plan por separado de los roles", () => {
    expect(getPlanEntitlements(resolveCommercialPlan("MEDIANO_MENSUAL", true), 20).maxUserSeats).toBe(20);
    expect(getPlanEntitlements(resolveCommercialPlan("CICLO_60D", true), 3).maxUserSeats).toBe(3);
    expect(getPlanEntitlements(resolveCommercialPlan("COMERCIAL_MEDIANO", true), 15).maxUserSeats).toBe(15);
    expect(getPlanEntitlements(resolveCommercialPlan("PLAN_DESCONOCIDO", false)).maxUserSeats).toBe(1);
  });

  it("limita la gestión global de granjas al tenant base", () => {
    expect(canManagePlatformTenants(null)).toBe(false);
    expect(canManagePlatformTenants({ role: "admin", farmId: "farm-client" })).toBe(false);
    expect(canManagePlatformTenants({ role: "admin", farmId: DEFAULT_FARM_ID })).toBe(true);
    expect(canManagePlatformTenants({ role: "superadmin", farmId: DEFAULT_FARM_ID })).toBe(true);
    expect(canManagePlatformTenants({ role: "propietario", farmId: DEFAULT_FARM_ID })).toBe(false);
    expect(canManagePlatformTenants({ role: "propietario", username: "admin", farmId: DEFAULT_FARM_ID })).toBe(false);
  });

  it("conserva la fórmula ITH y sus alertas", () => {
    expect(computeIth(30, 75)).toBe(82.15);
    const thresholds = {
      "sensors.ith_warning": 72,
      "sensors.ith_critical": 78,
      "sensors.ammonia_critical_ppm": null,
      "sensors.temperature_min_c": 10,
      "sensors.temperature_max_c": 32,
      "sensors.humidity_min_pct": null,
      "sensors.humidity_max_pct": null,
    };
    expect(evaluateSensorAlert("ith", 80, null, thresholds)).toEqual({
      triggered: true,
      reason: "Estrés calórico severo (ITH 80 ≥ 78)",
    });
    expect(evaluateSensorAlert("temperatura", 25, null, thresholds)).toEqual({ triggered: false, reason: null });
    expect(evaluateSensorAlert("amoniaco_ppm", 25, null, thresholds)).toEqual({ triggered: false, reason: null });
  });

  it("mantiene pendiente la aptitud sin metas de edad ni peso", () => {
    const batch = { startDate: "2026-01-01", targetWeeks: null, targetWeightKg: null, avgWeightKg: "2.5" };
    const end = new Date("2026-01-11T12:00:00Z");
    expect(batchReadiness(batch, end)).toMatchObject({ ready: false, reasons: [] });
    expect(batchReadiness({ ...batch, targetWeightKg: "2" }, end)).toMatchObject({ ready: true });
  });

  it("usa el calendario registrado de incubación y exige dato de fertilidad para medir la eclosión", () => {
    const input = { species: "pato", startDate: "2026-01-01", expectedHatchDate: "2026-02-01", eggsSet: 20 };
    expect(buildIncubationMicroInsight(input).metrics[0].value).toBe("31 días");
    const completed = { ...input, isCompletion: true, eggsHatched: 12, hatchTargetPct: 85 };
    expect(buildIncubationMicroInsight(completed).metrics[1].value).toBe("Sin dato");
    expect(buildIncubationMicroInsight({ ...completed, fertileEggs: 15 })).toMatchObject({ tone: "warning" });
  });

  it("sugiere carbono según las relaciones de compostaje configuradas", () => {
    expect(suggestCarbonKg("3:1:1", 300, 20)).toBe(100);
    expect(suggestCarbonKg("7:2:2", 700, 50)).toBe(200);
    expect(suggestCarbonKg("otra", 100, 50)).toBeNull();
    expect(suggestCarbonKg("otra", 100, 50, 30)).toBe(45);
  });
});
