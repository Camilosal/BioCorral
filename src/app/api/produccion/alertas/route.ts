import { db } from "@/db";
import { hens, eggProduction, sanitaryCalendar, weightLogs, breedWeightStandards, catalogos, broilerBatches } from "@/db/schema";
import { eq, sql, and, lt, gte, desc, inArray, gt } from "drizzle-orm";
import { NextResponse } from "next/server";
import { ageInWeeks } from "@/lib/lifecycle";
import { withApiHandler, safeParseJson } from "@/lib/api-handler";
import { evaluateHarvestWindowWarning, HARVEST_WINDOW_KEYS } from "@/lib/micro-insights";
import { getConfiguredNumbers } from "@/lib/settings";
import { syncWeatherSnapshot } from "@/lib/external-sources/wave1-territory-weather-market";
import { syncIcaVademecumAndAlertsSnapshot } from "@/lib/external-sources/wave2-standards-sanitary-ica";

export const dynamic = "force-dynamic";

interface Alert {
  type: "feed_change" | "point_of_lay" | "overdue_vaccination" | "production_drop" | "weight_deviation" | "harvest_window" | "weather_ith" | "epidemiology_ica";
  severity: "info" | "warning" | "critical";
  title: string;
  message: string;
  date: string;
  birdGroup?: string;
}

export const GET = withApiHandler(async () => {
  const alerts: Alert[] = [];
  const today = new Date();
  const todayStr = today.toISOString().split("T")[0];

  // 1. Point of lay: hens 16-20 weeks old, status activa
  const allHens = await db.select({ id: hens.id, birthDate: hens.birthDate, status: hens.status }).from(hens);
  const approachingLay = allHens.filter((h) => {
    if (h.status !== "activa") return false;
    const weeks = ageInWeeks(h.birthDate, today);
    return weeks >= 14 && weeks <= 20;
  });
  if (approachingLay.length > 0) {
    alerts.push({
      type: "point_of_lay",
      severity: "info",
      title: `${approachingLay.length} gallinas próximas a postura`,
      message: `Edad 14-20 semanas: preparar alimentación de postura y nidos`,
      date: todayStr,
    });
  }

  // 2. Feed change alerts: hens near stage boundaries
  const stages = await db
    .select()
    .from(catalogos)
    .where(eq(catalogos.category, "etapa_crecimiento"))
    .orderBy(catalogos.minWeeks);

  for (const stage of stages) {
    if (stage.maxWeeks == null) continue;
    const hensNearBoundary = allHens.filter((h) => {
      if (h.status !== "activa") return false;
      const weeks = ageInWeeks(h.birthDate, today);
      return weeks >= stage.maxWeeks! - 2 && weeks <= stage.maxWeeks! + 1;
    });
    if (hensNearBoundary.length > 0) {
      alerts.push({
        type: "feed_change",
        severity: "warning",
        title: `Transición de alimentación próxima`,
        message: `${hensNearBoundary.length} gallinas cerca de cambiar de etapa (${stage.value}, ${stage.maxWeeks} sem)`,
        date: todayStr,
        birdGroup: stage.value,
      });
    }
  }

  // 3. Overdue vaccinations
  const overdue = await db
    .select()
    .from(sanitaryCalendar)
    .where(and(
      eq(sanitaryCalendar.isActive, true),
      eq(sanitaryCalendar.type, "vacunacion"),
      lt(sanitaryCalendar.nextDueDate, todayStr)
    ));

  for (const v of overdue) {
    const dueDate = new Date(v.nextDueDate + "T12:00:00");
    const daysOverdue = Math.floor((today.getTime() - dueDate.getTime()) / 86400000);
    alerts.push({
      type: "overdue_vaccination",
      severity: daysOverdue > 14 ? "critical" : "warning",
      title: `${v.name} vencida`,
      message: `${daysOverdue} días de retraso`,
      date: v.nextDueDate,
      birdGroup: v.targetBirds || undefined,
    });
  }

  // 4. Production drop: compare last 7 days vs previous 7 days
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const fourteenDaysAgo = new Date();
  fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);
  const sevenStr = sevenDaysAgo.toISOString().split("T")[0];
  const fourteenStr = fourteenDaysAgo.toISOString().split("T")[0];

  const [recentRow] = await db
    .select({ total: sql<number>`coalesce(sum(${eggProduction.totalCollected}), 0)::int` })
    .from(eggProduction)
    .where(gte(eggProduction.date, sevenStr));

  const [prevRow] = await db
    .select({ total: sql<number>`coalesce(sum(${eggProduction.totalCollected}), 0)::int` })
    .from(eggProduction)
    .where(and(gte(eggProduction.date, fourteenStr), lt(eggProduction.date, sevenStr)));

  const settings = await getConfiguredNumbers([
    "alerts.production_drop_pct", "alerts.production_drop_critical_pct",
    "alerts.weight_deviation_pct", "alerts.weight_deviation_critical_pct",
    "sensors.ith_warning", "sensors.ith_critical", "sensors.ith_forecast_warning", "sensors.temperature_min_c",
    ...Object.values(HARVEST_WINDOW_KEYS).flat(),
  ]);
  const productionDropPct = settings["alerts.production_drop_pct"];
  const productionDropCriticalPct = settings["alerts.production_drop_critical_pct"];
  const weightDeviationPct = settings["alerts.weight_deviation_pct"];
  const weightDeviationCriticalPct = settings["alerts.weight_deviation_critical_pct"];
  const recentTotal = recentRow?.total || 0;
  const prevTotal = prevRow?.total || 0;
  if (prevTotal > 0) {
    const dropPercent = ((prevTotal - recentTotal) / prevTotal) * 100;
    if (productionDropPct !== null && dropPercent > productionDropPct) {
      alerts.push({
        type: "production_drop",
        severity: productionDropCriticalPct !== null && dropPercent > productionDropCriticalPct ? "critical" : "warning",
        title: `Caída de producción: ${dropPercent.toFixed(0)}%`,
        message: `${prevTotal} → ${recentTotal} huevos (últimos 7 días vs anteriores)`,
        date: todayStr,
      });
    }
  }

  // 5. Weight deviation: latest weight log vs breed standard
  const latestWeights = await db
    .select()
    .from(weightLogs)
    .orderBy(desc(weightLogs.date))
    .limit(10);

  for (const w of latestWeights) {
    if (!w.breed || w.weekNumber == null) continue;
    const standards = await db
      .select()
      .from(breedWeightStandards)
      .where(and(
        eq(breedWeightStandards.breed, w.breed),
        eq(breedWeightStandards.weekNumber, w.weekNumber)
      ));

    if (standards.length === 0) continue;
    if (!w.avgWeightKg) continue;
    const neutral = standards.find((s) => s.gender === "mixto");
    const targetG = neutral
      ? parseFloat(neutral.targetWeightG)
      : standards.reduce((sum, s) => sum + parseFloat(s.targetWeightG), 0) / standards.length;
    if (!Number.isFinite(targetG) || targetG <= 0) continue;
    const actualG = parseFloat(w.avgWeightKg) * 1000;
    const deviation = Math.abs(actualG - targetG) / targetG;

    if (weightDeviationPct !== null && deviation * 100 > weightDeviationPct) {
      alerts.push({
        type: "weight_deviation",
        severity: weightDeviationCriticalPct !== null && deviation * 100 > weightDeviationCriticalPct ? "critical" : "warning",
        title: `Desviación de peso: ${(deviation * 100).toFixed(0)}%`,
        message: `${w.breed} semana ${w.weekNumber}: ${actualG.toFixed(0)}g vs objetivo ${targetG.toFixed(0)}g`,
        date: w.date,
        birdGroup: w.henGroup || undefined,
      });
    }
  }

  // 6. Ventana óptima de sacrificio / venta (lotes de carne)
  const activeBatches = await db
    .select({
      code: broilerBatches.code,
      species: broilerBatches.species,
      startDate: broilerBatches.startDate,
    })
    .from(broilerBatches)
    .where(and(inArray(broilerBatches.status, ["activo", "listo_sacrificio"]), gt(broilerBatches.currentQuantity, 0)));

  const todayMs = Date.now();
  for (const b of activeBatches) {
    const startMs = new Date(`${b.startDate}T00:00:00Z`).getTime();
    const ageDays = Number.isFinite(startMs) ? Math.max(0, Math.floor((todayMs - startMs) / 86400000)) : 0;
    const keys = HARVEST_WINDOW_KEYS[b.species as keyof typeof HARVEST_WINDOW_KEYS];
    if (!keys) continue;
    const hw = evaluateHarvestWindowWarning({
      species: b.species, ageDays, code: b.code,
      ageWarningDays: settings[keys[0]],
      ageCriticalDays: settings[keys[1]],
    });
    if (hw) {
      alerts.push({
        type: "harvest_window",
        severity: hw.severity,
        title: hw.title,
        message: hw.message,
        date: todayStr,
        birdGroup: b.code,
      });
    }
  }

  // 7. Clima externo / ITH y bodega NTC 1240 (Open-Meteo + caché offline-first)
  const weatherSnap = await syncWeatherSnapshot().catch(() => null);
  const wPayload = weatherSnap?.payload;
  if (weatherSnap?.status === "ok" && wPayload && wPayload.currentIth !== null && wPayload.currentTempC !== null) {
    const warningIth = settings["sensors.ith_warning"];
    const criticalIth = settings["sensors.ith_critical"];
    const forecastIth = settings["sensors.ith_forecast_warning"];
    const minTemp = settings["sensors.temperature_min_c"];
    const critical = criticalIth !== null && wPayload.currentIth >= criticalIth;
    const cold = minTemp !== null && wPayload.currentTempC < minTemp;
    if (critical || cold || (warningIth !== null && wPayload.currentIth >= warningIth)) {
      alerts.push({
        type: "weather_ith",
        severity: critical ? "critical" : "warning",
        title: cold
          ? `Alerta climática: baja temperatura (${wPayload.currentTempC} °C)`
          : `Alerta de estrés térmico en ${wPayload.locationLabel}`,
        message: `Temperatura ${wPayload.currentTempC} °C · ITH ${wPayload.currentIth}`,
        date: todayStr,
      });
    }
    const maxForecast = wPayload.forecast?.find((day) =>
      (forecastIth !== null && day.maxIth >= forecastIth) || (minTemp !== null && day.minTempC < minTemp),
    );
    if (maxForecast) {
      alerts.push({
        type: "weather_ith",
        severity: criticalIth !== null && maxForecast.maxIth >= criticalIth ? "critical" : "warning",
        title: `Pronóstico climático (${maxForecast.date})`,
        message: `Mínima ${maxForecast.minTempC} °C · máxima ${maxForecast.maxTempC} °C · ITH máximo ${maxForecast.maxIth}`,
        date: maxForecast.date,
      });
    }
    if (wPayload.ntc1240StorageRisk?.outOfRange && wPayload.ntc1240StorageRisk.reason) {
      alerts.push({
        type: "weather_ith",
        severity: "info",
        title: "Riesgo ambiental para bodega de huevo (NTC 1240)",
        message: wPayload.ntc1240StorageRisk.reason,
        date: todayStr,
      });
    }
  }

  // 8. Vigilancia epidemiológica regional ICA / OMSA (Ola 2)
  const epiSnap = await syncIcaVademecumAndAlertsSnapshot().catch(() => null);
  const epiAlerts = epiSnap?.payload?.alerts || [];
  for (const item of epiAlerts) {
    if (item.riskLevel === "alto" || item.riskLevel === "medio") {
      alerts.push({
        type: "epidemiology_ica",
        severity: item.riskLevel === "alto" ? "critical" : "warning",
        title: `Vigilancia ICA (${item.department}): ${item.disease}`,
        message: `${item.recommendation} Ref.: ${item.resolutionRef}.`,
        date: todayStr,
      });
    }
  }

  return NextResponse.json(alerts);
});
