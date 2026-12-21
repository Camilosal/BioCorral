import { normalizeFeedQuantityToKg } from "@/lib/feeding/inventory";
import { db } from "@/db";
import { feedPrograms, feedInventory, feedMovements } from "@/db/schema";
import { eq, and, sql, gte } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { countAnimalsByStageForDate } from "@/lib/feeding/runProgram";
import { withApiHandler, safeParseJson } from "@/lib/api-handler";
import { getConfiguredNumbers, getExternalSyncConfig, getFeedingHorizonDays } from "@/lib/settings";
import { classifyThermalStress, syncWeatherSnapshot } from "@/lib/external-sources/wave1-territory-weather-market";

export const dynamic = "force-dynamic";

function dateStr(d: Date): string {
  return d.toISOString().split("T")[0];
}

function addDays(dateStrValue: string, days: number): string {
  const d = new Date(dateStrValue + "T12:00:00");
  d.setDate(d.getDate() + days);
  return dateStr(d);
}

/**
 * GET /api/produccion/alimentacion/prediccion
 * Proyección de stock por alimento: estima cuándo se agotará el inventario
 * según el consumo diario esperado (programas por etapa × gallinas actuales).
 *
 * Query params:
 * - days: horizonte de predicción en días (default: 14)
 *
 * Cada alimento devuelve:
 * - currentStockKg / dailyNeedKg: punto de partida y ritmo de consumo
 * - daysRemaining y outOfStockDate: cuándo se agota si no se repone
 * - projectedStock: evolución diaria del stock dentro del horizonte
 * - alertLevel: ok | bajo | critico (stock ≤ 0 = deuda/agotado) | sin_programa
 * - suggestedOrderQty: compra sugerida para el horizonte seleccionado
 * - reorderDate: fecha sugerida para reponer antes de llegar al mínimo
 * POST actualiza automáticamente el stock mínimo de los alimentos con consumo previsto.
 */
async function buildPrediction(horizonDays: number, updateMinimums: boolean) {
  const parsedDays = Math.trunc(horizonDays);
  const safeHorizon = Math.min(Math.max(parsedDays, 1), 365);

  const today = new Date();
  const todayStr = dateStr(today);

  // 1. Consumo esperado por alimento (kg/día) según la especie y etapa del programa
  const [animalCounts, syncCfg, weatherSnap, thresholds] = await Promise.all([
    countAnimalsByStageForDate(today),
    getExternalSyncConfig(),
    syncWeatherSnapshot().catch(() => null),
    getConfiguredNumbers(["feeding.stock_critical_days"]),
  ]);

  const temp = weatherSnap?.payload.currentTempC;
  const ith = weatherSnap?.payload.currentIth;
  const stress = weatherSnap?.status === "ok" && temp != null && ith != null
    ? await classifyThermalStress(temp, ith) : null;
  const weatherFactor = syncCfg.autoAdjustFeedByWeather && stress ? stress.feedIntakeFactor : 1;

  const programs = await db
    .select({
      feedId: feedPrograms.feedId,
      feedName: feedInventory.name,
      feedUnit: feedInventory.unit,
      currentStock: feedInventory.currentStock,
      minStock: feedInventory.minStock,
      costPerUnit: feedInventory.costPerUnit,
      stageCatalogoId: feedPrograms.stageCatalogoId,
      dailyAmountPerHen: feedPrograms.dailyAmountPerHen,
    })
    .from(feedPrograms)
    .leftJoin(feedInventory, eq(feedPrograms.feedId, feedInventory.id));

  const needByFeed: Record<
    string,
    {
      feedName: string;
      feedUnit: string;
      currentStockKg: number | null;
      minStockKg: number | null;
      costPerUnit: number;
      costPerKg: number | null;
      conversionFactor: number | null;
      unitConversionVerified: boolean;
      dailyNeedKg: number;
    }
  > = {};

  for (const p of programs) {
    if (!p.feedId) continue;
    if (p.currentStock === null) continue;
    const animalCount = animalCounts[p.stageCatalogoId] || 0;
    const gramsPerHen = Number(p.dailyAmountPerHen);
    const dailyKg = ((gramsPerHen * animalCount) / 1000) * weatherFactor;

    if (!needByFeed[p.feedId]) {
      const feedUnit = p.feedUnit || "kg";
      const stockMass = normalizeFeedQuantityToKg(p.currentStock, feedUnit);
      const minStockMass = normalizeFeedQuantityToKg(p.minStock ?? '', feedUnit);
      const conversionFactor = stockMass.conversionFactor;
      const unitCost = Number(p.costPerUnit);
      needByFeed[p.feedId] = {
        feedName: p.feedName || "",
        feedUnit,
        currentStockKg: stockMass.quantityKg,
        minStockKg: minStockMass.quantityKg,
        costPerUnit: unitCost,
        costPerKg: conversionFactor && Number.isFinite(unitCost) && unitCost > 0 ? unitCost / conversionFactor : null,
        conversionFactor,
        unitConversionVerified: stockMass.isConvertible && minStockMass.isConvertible,
        dailyNeedKg: 0,
      };
    }
    needByFeed[p.feedId].dailyNeedKg += dailyKg;
  }

  let minStockUpdatedCount = 0;
  if (updateMinimums && Object.keys(needByFeed).length > 0) {
    await db.transaction(async (tx) => {
      for (const [feedId, data] of Object.entries(needByFeed)) {
        if (!data.unitConversionVerified || !data.conversionFactor) continue;
        const recommendedMinimumKg = Math.round(data.dailyNeedKg * safeHorizon * 100) / 100;
        const recommendedMinimumUnit = Math.round((recommendedMinimumKg / data.conversionFactor) * 100) / 100;
        if (data.minStockKg === null || Math.abs(data.minStockKg - recommendedMinimumKg) >= 0.005) {
          await tx.update(feedInventory)
            .set({ minStock: recommendedMinimumUnit.toFixed(2), updatedAt: new Date() })
            .where(eq(feedInventory.id, feedId));
          minStockUpdatedCount += 1;
        }
        data.minStockKg = recommendedMinimumKg;
      }
    });
  }

  // 2. Consumo real de los últimos 7 días (referencia de desviación)
  const sevenDaysAgo = new Date(today);
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const sevenDaysAgoStr = dateStr(sevenDaysAgo);

  const recentConsumption = await db
    .select({
      feedId: feedMovements.feedId,
      feedUnit: feedInventory.unit,
      totalQty: sql<string>`coalesce(sum(${feedMovements.quantity}), 0)`,
    })
    .from(feedMovements)
    .leftJoin(feedInventory, eq(feedMovements.feedId, feedInventory.id))
    .where(and(
      eq(feedMovements.isEntry, false),
      gte(feedMovements.date, sevenDaysAgoStr),
    ))
    .groupBy(feedMovements.feedId, feedInventory.unit);

  const actual7dByFeed: Record<string, number | null> = {};
  for (const c of recentConsumption) {
    actual7dByFeed[c.feedId] = normalizeFeedQuantityToKg(c.totalQty, c.feedUnit).quantityKg;
  }

  // 3. Construir proyección diaria y métricas por alimento
  const criticalDays = thresholds["feeding.stock_critical_days"];
  const REORDER_DAYS = safeHorizon;
  const SUGGESTED_COVERAGE_DAYS = safeHorizon;

  const predictions = [];
  const dailyProjection: { day: number; date: string; stocks: Record<string, number | null> }[] = [];

  for (const [feedId, data] of Object.entries(needByFeed)) {
    let stock = data.currentStockKg ?? 0;
    const projected: { day: number; date: string; projectedStockKg: number }[] = [];
    let outOfStockDate: string | null = null;
    let daysRemaining: number | null = null;
    let reorderDate: string | null = null;

    const daily = data.dailyNeedKg;
    if (data.unitConversionVerified && data.minStockKg !== null && data.currentStockKg !== null) {
      for (let i = 1; i <= safeHorizon; i++) {
        stock = stock - daily;
        const dayDate = addDays(todayStr, i);
        projected.push({
          day: i,
          date: dayDate,
          projectedStockKg: Math.round(stock * 100) / 100,
        });
        if (outOfStockDate === null && stock <= 0) {
          outOfStockDate = dayDate;
          daysRemaining = i;
        }
        if (reorderDate === null && stock < data.minStockKg) {
          reorderDate = dayDate;
        }
      }
    }

    // Si nunca llega a 0 dentro del horizonte, queda como null (no se agota)
    let alertLevel: string;
    if (!data.unitConversionVerified || data.currentStockKg === null) {
      alertLevel = "unidad_sin_equivalencia";
    } else if (data.currentStockKg <= 0) {
      alertLevel = "critico";
    } else if (daysRemaining === null) {
      alertLevel = daily <= 0 ? "sin_programa" : "ok";
    } else if (criticalDays !== null && daysRemaining <= criticalDays) {
      alertLevel = "critico";
    } else if (daysRemaining <= REORDER_DAYS) {
      alertLevel = "bajo";
    } else {
      alertLevel = "ok";
    }

    const expected7d = Math.round(daily * 7 * 100) / 100;
    const actual7d = actual7dByFeed[feedId] ?? null;
    const suggestedOrderQty = Math.max(
      Math.round(daily * SUGGESTED_COVERAGE_DAYS * 100) / 100,
      Math.round((data.minStockKg ?? 0) * 100) / 100
    );

    predictions.push({
      feedId,
      feedName: data.feedName,
      feedUnit: data.feedUnit,
      currentStockKg: data.currentStockKg === null ? null : Math.round(data.currentStockKg * 100) / 100,
      unitConversionVerified: data.unitConversionVerified,
      dailyNeedKg: Math.round(daily * 100) / 100,
      minStockKg: data.minStockKg === null ? null : Math.round(data.minStockKg * 100) / 100,
      costPerUnit: data.costPerUnit,
      costPerKg: data.costPerKg,
      daysRemaining,
      outOfStockDate,
      reorderDate,
      alertLevel,
      expected7d,
      actual7d,
      suggestedOrderQty,
      projectedStock: projected,
    });
  }

  // 4. Proyección agregada por día para la gráfica
  for (let i = 1; i <= safeHorizon; i++) {
    const dayDate = addDays(todayStr, i);
    const stocks: Record<string, number | null> = {};
    for (const p of predictions) {
      const entry = p.projectedStock.find((e) => e.day === i);
      if (entry) stocks[p.feedName] = entry.projectedStockKg;
      else if (!p.unitConversionVerified) stocks[p.feedName] = null;
    }
    dailyProjection.push({ day: i, date: dayDate, stocks });
  }

  // 5. Totales consolidados
  const totalDailyNeed = Object.values(needByFeed).reduce((s, d) => s + d.dailyNeedKg, 0);
  const stockCoverageComplete = Object.values(needByFeed).every((d) => d.unitConversionVerified && d.currentStockKg !== null);
  const totalStock = Object.values(needByFeed).reduce((s, d) => s + (d.currentStockKg ?? 0), 0);
  const criticalCount = predictions.filter((p) => p.alertLevel === "critico").length;
  const lowCount = predictions.filter((p) => p.alertLevel === "bajo").length;
  const outCount = predictions.filter((p) => p.alertLevel === "agotado").length;

  predictions.sort((a, b) => (a.alertLevel === b.alertLevel ? 0 : a.alertLevel === "critico" ? -1 : a.alertLevel === "bajo" && b.alertLevel !== "critico" ? -1 : 1));

  return {
    days: safeHorizon,
    generatedAt: todayStr,
    minimumStockCoverageDays: safeHorizon,
    minimumStockUpdatedCount: minStockUpdatedCount,
    summary: {
      totalFeeds: predictions.length,
      totalCurrentStockKg: stockCoverageComplete ? Math.round(totalStock * 100) / 100 : null,
      unconvertedFeedCount: Object.values(needByFeed).filter((d) => !d.unitConversionVerified).length,
      totalDailyNeedKg: Math.round(totalDailyNeed * 100) / 100,
      criticalCount,
      lowCount,
      outCount,
    },
    predictions,
    dailyProjection,
    weatherContext: weatherSnap
      ? {
          status: weatherSnap.status,
          locationLabel: weatherSnap.payload.locationLabel,
          currentTempC: weatherSnap.payload.currentTempC,
          currentIth: weatherSnap.payload.currentIth,
          thermalStressLevel: stress?.level ?? "pendiente",
          feedIntakeFactor: weatherFactor,
          autoAdjusted: syncCfg.autoAdjustFeedByWeather && weatherFactor !== 1,
          summary: stress?.feedIntakeNote ?? "Se conserva la ración base hasta recibir datos de clima.",
        }
      : null,
  };
}

async function resolveHorizon(value: unknown): Promise<number | null> {
  if (value == null) return getFeedingHorizonDays();
  const days = Number(value);
  return Number.isSafeInteger(days) && days >= 1 && days <= 365 ? days : null;
}

export const GET = withApiHandler(async (req: NextRequest) => {
  const days = await resolveHorizon(new URL(req.url).searchParams.get("days"));
  if (days === null) return NextResponse.json({ error: "Horizonte de alimento inválido." }, { status: 400 });
  return NextResponse.json(await buildPrediction(days, false));
});

export const POST = withApiHandler(async (req: NextRequest) => {
  const body = await safeParseJson(req);
  const days = await resolveHorizon(body.days);
  if (days === null) return NextResponse.json({ error: "Horizonte de alimento inválido." }, { status: 400 });
  return NextResponse.json(await buildPrediction(days, true));
});
