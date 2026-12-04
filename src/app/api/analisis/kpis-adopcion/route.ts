import { db } from "@/db";
import { getCurrentFarmId } from "@/db/tenant-context";
import {
  appSettings,
  birdAcquisitions,
  broilerBatches,
  dailyClosures,
  eggProduction,
  farms,
  farmLocations,
  feedMovements,
  hens,
  mortalityRecords,
  offlineMutationReceipts,
  onboardingPurposeProfiles,
  sanitaryCalendar,
  transactions,
} from "@/db/schema";
import { and, desc, eq, gte, inArray, gt, or, sql } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { withApiHandler, safeParseJson } from "@/lib/api-handler";
import { getSessionUser } from "@/lib/auth";
import { todayColombiaIso } from "@/lib/date-validation";
import { ADOPTION_ACTIONS, summarizeAdoption } from "@/lib/adoption-progress";
import { normalizeFarmPurposes, PROGRESSIVE_CONFIG_SETTING_KEY } from "@/lib/onboarding";

export const dynamic = "force-dynamic";

const ADOPTION_TELEMETRY_KEY_PREFIX = "telemetry.adoption_metrics.v2:";

function adoptionTelemetryKey(userId?: string | null): string | null {
  return userId ? `${ADOPTION_TELEMETRY_KEY_PREFIX}${userId}` : null;
}

interface CaptureSample {
  mode: string;
  durationSec: number;
  recordedAt: string;
}

interface AdoptionTelemetryState {
  onboardingDurationSec: number | null;
  onboardingCompletedAt: string | null;
  captureSamples: CaptureSample[];
}

function emptyTelemetry(): AdoptionTelemetryState {
  return {
    onboardingDurationSec: null,
    onboardingCompletedAt: null,
    captureSamples: [],
  };
}

function parseTelemetry(raw: string | undefined | null): AdoptionTelemetryState {
  if (!raw) return emptyTelemetry();
  try {
    const parsed = JSON.parse(raw) as Partial<AdoptionTelemetryState>;
    return {
      onboardingDurationSec:
        typeof parsed.onboardingDurationSec === "number" && Number.isFinite(parsed.onboardingDurationSec)
          ? parsed.onboardingDurationSec
          : null,
      onboardingCompletedAt:
        typeof parsed.onboardingCompletedAt === "string" ? parsed.onboardingCompletedAt : null,
      captureSamples: Array.isArray(parsed.captureSamples)
        ? parsed.captureSamples
            .filter(
              (s): s is CaptureSample =>
                Boolean(s) &&
                typeof s.mode === "string" &&
                typeof s.durationSec === "number" &&
                Number.isFinite(s.durationSec) &&
                s.durationSec > 0,
            )
            .slice(-100)
        : [],
    };
  } catch {
    return emptyTelemetry();
  }
}

function parseDatabaseTimestamp(value: unknown): Date | null {
  if (value instanceof Date) {
    return Number.isFinite(value.getTime()) ? value : null;
  }
  if (typeof value !== "string" || !value.trim()) return null;
  const normalized = value.trim().replace(" ", "T");
  const withTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(normalized)
    ? normalized
    : `${normalized}Z`;
  const parsed = new Date(withTimezone);
  return Number.isFinite(parsed.getTime()) ? parsed : null;
}

function shiftIsoDays(baseIso: string, deltaDays: number): string {
  const dt = new Date(`${baseIso}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

export const POST = withApiHandler(async (req: NextRequest) => {
  const user = await getSessionUser();
  const body = await safeParseJson(req);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Cuerpo inválido." }, { status: 400 });
  }

  const type = String(body.type || "");
  if (type !== "onboarding" && type !== "capture") {
    return NextResponse.json({ error: "Tipo de telemetría inválido (onboarding | capture)." }, { status: 400 });
  }

  if (!user?.id) {
    return NextResponse.json({ error: "Se requiere una sesión autenticada." }, { status: 401 });
  }
  const farmId = getCurrentFarmId();
  const telemetryKey = adoptionTelemetryKey(user.id)!;
  const [existing] = await db
    .select()
    .from(appSettings)
    .where(and(eq(appSettings.farmId, farmId), eq(appSettings.key, telemetryKey)))
    .limit(1);

  const state = parseTelemetry(existing?.value);
  const nowIso = new Date().toISOString();

  if (type === "onboarding") {
    const rawDuration = Number(body.durationSec);
    if (!Number.isFinite(rawDuration) || rawDuration <= 0 || rawDuration > 3600) {
      return NextResponse.json({ error: "durationSec debe estar entre 1 y 3600." }, { status: 400 });
    }
    state.onboardingDurationSec = Math.round(rawDuration * 10) / 10;
    state.onboardingCompletedAt = nowIso;
  } else {
    // Lote de muestras (flush offline) o muestra única; dedup por recordedAt+mode.
    const rawSamples: unknown[] = Array.isArray(body.samples)
      ? body.samples.slice(0, 200)
      : [{ mode: body.mode, durationSec: body.durationSec, recordedAt: body.recordedAt }];

    const seen = new Set(state.captureSamples.map((s) => `${s.recordedAt}|${s.mode}`));
    const accepted: CaptureSample[] = [];
    let validCount = 0;
    for (const raw of rawSamples) {
      if (!raw || typeof raw !== "object") continue;
      const item = raw as { mode?: unknown; durationSec?: unknown; recordedAt?: unknown };
      const rawDuration = Number(item.durationSec);
      if (!Number.isFinite(rawDuration) || rawDuration <= 0 || rawDuration > 3600) continue;
      validCount += 1;
      const mode = String(item.mode || "general").slice(0, 40);
      const recordedAt =
        typeof item.recordedAt === "string" && Number.isFinite(new Date(item.recordedAt).getTime())
          ? new Date(item.recordedAt).toISOString()
          : nowIso;
      const key = `${recordedAt}|${mode}`;
      if (seen.has(key)) continue;
      seen.add(key);
      accepted.push({ mode, durationSec: Math.round(rawDuration * 10) / 10, recordedAt });
    }

    if (validCount === 0) {
      return NextResponse.json({ error: "No hay muestras de captura válidas (durationSec entre 1 y 3600)." }, { status: 400 });
    }
    // Lote íntegramente duplicado (flush offline repetido): respuesta idempotente sin cambios.
    if (accepted.length === 0) {
      return NextResponse.json({ ok: true, telemetry: state, deduplicated: true }, { status: 201 });
    }
    state.captureSamples = [...state.captureSamples, ...accepted].slice(-100);
  }

  await db
    .insert(appSettings)
    .values({
      farmId,
      key: telemetryKey,
      value: JSON.stringify(state),
      updatedBy: user?.id ?? null,
    })
    .onConflictDoUpdate({
      target: [appSettings.farmId, appSettings.key],
      set: {
        value: JSON.stringify(state),
        updatedBy: user?.id ?? null,
        updatedAt: new Date(),
      },
    });

  return NextResponse.json({ ok: true, telemetry: state }, { status: 201 });
});

export const GET = withApiHandler(async () => {
  const user = await getSessionUser();
  const farmId = getCurrentFarmId();
  const telemetryKey = adoptionTelemetryKey(user?.id);
  const todayIso = todayColombiaIso();
  const cutoff7d = shiftIsoDays(todayIso, -6);
  const cutoff21d = shiftIsoDays(todayIso, -20);

  const [
    settingsRows,
    [farmRow],
    closures21d,
    eggs21d,
    feeds21d,
    morts21d,
    activeHensRows,
    activeBatchRows,
    activeSanitaryRows,
    txRows,
    activeLocationRows,
    firstEggRows,
    firstFeedRows,
    firstMortalityRows,
    firstAcquisitionRows,
    firstTransactionRows,
    firstOperationalFeedRows,
    firstOperationalAcquisitionRows,
    purposeProfiles,
    actionReceipts,
  ] = await Promise.all([
    db
      .select()
      .from(appSettings)
      .where(
        and(
          eq(appSettings.farmId, farmId),
          inArray(appSettings.key, [
            PROGRESSIVE_CONFIG_SETTING_KEY,
            ...(telemetryKey ? [telemetryKey] : []),
          ]),
        ),
      ),
    db.select({ createdAt: sql<Date | string | null>`${farms.createdAt}::text` }).from(farms).where(eq(farms.id, farmId)).limit(1),
    db
      .select({ closureDate: dailyClosures.closureDate, status: dailyClosures.status })
      .from(dailyClosures)
      .where(and(eq(dailyClosures.farmId, farmId), gte(dailyClosures.closureDate, cutoff21d))),
    db
      .select({ date: eggProduction.date })
      .from(eggProduction)
      .where(and(eq(eggProduction.farmId, farmId), gte(eggProduction.date, cutoff21d))),
    db
      .select({ date: feedMovements.date })
      .from(feedMovements)
      .where(and(eq(feedMovements.farmId, farmId), gte(feedMovements.date, cutoff21d))),
    db
      .select({ date: mortalityRecords.date })
      .from(mortalityRecords)
      .where(and(eq(mortalityRecords.farmId, farmId), gte(mortalityRecords.date, cutoff21d))),
    db
      .select({ id: hens.id, breed: hens.breed })
      .from(hens)
      .where(and(eq(hens.farmId, farmId), inArray(hens.status, ["activa", "empollando"]))),
    db
      .select({ id: broilerBatches.id, breed: broilerBatches.breed, species: broilerBatches.species })
      .from(broilerBatches)
      .where(
        and(
          eq(broilerBatches.farmId, farmId),
          inArray(broilerBatches.status, ["activo", "listo_sacrificio"]),
          gt(broilerBatches.currentQuantity, 0),
        ),
      ),
    db
      .select({ id: sanitaryCalendar.id, targetBirds: sanitaryCalendar.targetBirds })
      .from(sanitaryCalendar)
      .where(and(eq(sanitaryCalendar.farmId, farmId), eq(sanitaryCalendar.isActive, true))),
    db
      .select({ species: transactions.species, locationId: transactions.locationId })
      .from(transactions)
      .where(eq(transactions.farmId, farmId)),
    db
      .select({ id: farmLocations.id })
      .from(farmLocations)
      .where(and(eq(farmLocations.farmId, farmId), eq(farmLocations.status, "activa"))),
    db.select({ firstAt: sql<Date | string | null>`min(${eggProduction.createdAt})` })
      .from(eggProduction).where(eq(eggProduction.farmId, farmId)),
    db.select({ firstAt: sql<Date | string | null>`min(${feedMovements.createdAt})` })
      .from(feedMovements).where(eq(feedMovements.farmId, farmId)),
    db.select({ firstAt: sql<Date | string | null>`min(${mortalityRecords.createdAt})` })
      .from(mortalityRecords).where(eq(mortalityRecords.farmId, farmId)),
    db.select({ firstAt: sql<Date | string | null>`min(${birdAcquisitions.createdAt})` })
      .from(birdAcquisitions).where(eq(birdAcquisitions.farmId, farmId)),
    db.select({ firstAt: sql<Date | string | null>`min(${transactions.createdAt})` })
      .from(transactions).where(eq(transactions.farmId, farmId)),
    db.select({ firstAt: sql<Date | string | null>`min(${feedMovements.createdAt})` })
      .from(feedMovements).where(and(eq(feedMovements.farmId, farmId),
        inArray(feedMovements.movementType, ["consumo_programa", "consumo_manual", "uso_interno", "compra", "merma"]))),
    db.select({ firstAt: sql<Date | string | null>`min(${birdAcquisitions.createdAt})` })
      .from(birdAcquisitions).where(and(eq(birdAcquisitions.farmId, farmId),
        sql`coalesce(${birdAcquisitions.notes}, '') <> 'Saldo vivo inicial registrado en Onboarding Día 1 (sin histórico).'`)),
    user?.id ? db.select({ purposes: onboardingPurposeProfiles.purposes })
      .from(onboardingPurposeProfiles).where(and(eq(onboardingPurposeProfiles.farmId, farmId), eq(onboardingPurposeProfiles.userId, user.id))) : [],
    user?.id ? db.select({
      path: offlineMutationReceipts.path,
      confirmedAt: offlineMutationReceipts.createdAt,
      response: offlineMutationReceipts.responseBody,
      egg: {
        id: eggProduction.id,
        date: eggProduction.date,
        totalCollected: eggProduction.totalCollected,
        broken: eggProduction.broken,
        discarded: eggProduction.discarded,
        forIncubation: eggProduction.forIncubation,
        quantityAutoconsumo: eggProduction.quantityAutoconsumo,
        quantityExcedente: eggProduction.quantityExcedente,
      },
    }).from(offlineMutationReceipts).leftJoin(eggProduction, and(
      eq(offlineMutationReceipts.path, "/api/produccion/huevos"),
      eq(eggProduction.farmId, offlineMutationReceipts.farmId),
      sql`${eggProduction.id}::text = ${offlineMutationReceipts.responseBody}->>'id'`,
    )).where(and(eq(offlineMutationReceipts.farmId, farmId),
      eq(offlineMutationReceipts.actorId, user.id),
      or(
        and(eq(offlineMutationReceipts.method, "POST"), eq(offlineMutationReceipts.statusCode, 201),
          inArray(offlineMutationReceipts.path, Object.keys(ADOPTION_ACTIONS))),
        and(eq(offlineMutationReceipts.path, "/api/produccion/huevos"), eq(offlineMutationReceipts.method, "PUT"),
          eq(offlineMutationReceipts.statusCode, 200)),
      ),
    )).orderBy(desc(offlineMutationReceipts.createdAt)) : [],
  ]);

  const farmCreatedAt = parseDatabaseTimestamp(farmRow?.createdAt);

  const telemetryRaw = telemetryKey
    ? settingsRows.find((r) => r.key === telemetryKey)?.value
    : undefined;
  const telemetry = parseTelemetry(telemetryRaw);

  const onboardingConfigRaw = settingsRows.find((r) => r.key === PROGRESSIVE_CONFIG_SETTING_KEY)?.value;
  let onboardingCompletedAtIso: string | null = telemetry.onboardingCompletedAt;
  if (!onboardingCompletedAtIso && onboardingConfigRaw) {
    try {
      const parsedCfg = JSON.parse(onboardingConfigRaw) as { completedAt?: string; onboardingCompletedAt?: string };
      onboardingCompletedAtIso = parsedCfg.onboardingCompletedAt || parsedCfg.completedAt || null;
    } catch {
      // ignore invalid JSON
    }
  }

  // 1. Time to Value (duración de onboarding) + KPI-08 Time to First Value (primera utilidad operativa registrada)
  let timeToValueMinutes: number | null = null;
  if (telemetry.onboardingDurationSec !== null) {
    timeToValueMinutes = Math.round((telemetry.onboardingDurationSec / 60) * 100) / 100;
  } else if (farmCreatedAt && onboardingCompletedAtIso) {
    const diffMs = new Date(onboardingCompletedAtIso).getTime() - farmCreatedAt.getTime();
    if (Number.isFinite(diffMs) && diffMs >= 0) {
      timeToValueMinutes = Math.round((diffMs / 60000) * 100) / 100;
    }
  }

  // First value is a persisted operational event created by the server, never client telemetry.
  const operationalTimestamps = [
    firstEggRows[0]?.firstAt,
    firstFeedRows[0]?.firstAt,
    firstMortalityRows[0]?.firstAt,
    firstAcquisitionRows[0]?.firstAt,
    firstTransactionRows[0]?.firstAt,
  ]
    .map(parseDatabaseTimestamp)
    .filter((value): value is Date => value !== null);
  const firstOperationalAt = operationalTimestamps.reduce<Date | null>(
    (earliest, value) => !earliest || value < earliest ? value : earliest,
    null,
  );
  let firstValueAchieved = false;
  let timeToFirstValueMinutes: number | null = null;
  if (farmCreatedAt && firstOperationalAt) {
    const elapsedMs = firstOperationalAt.getTime() - farmCreatedAt.getTime();
    if (Number.isFinite(elapsedMs) && elapsedMs >= 0) {
      firstValueAchieved = true;
      timeToFirstValueMinutes = Math.round((elapsedMs / 60000) * 100) / 100;
    }
  }

  const legacyFirstValue = { firstValueAchieved, timeToFirstValueMinutes };
  const correctedFirstAt = [
    firstEggRows[0]?.firstAt, firstOperationalFeedRows[0]?.firstAt, firstMortalityRows[0]?.firstAt,
    firstOperationalAcquisitionRows[0]?.firstAt, firstTransactionRows[0]?.firstAt,
  ].map(parseDatabaseTimestamp).filter((date): date is Date => date !== null)
    .sort((left, right) => left.getTime() - right.getTime())[0];
  firstValueAchieved = Boolean(farmCreatedAt && correctedFirstAt && correctedFirstAt >= farmCreatedAt);
  timeToFirstValueMinutes = firstValueAchieved && farmCreatedAt && correctedFirstAt
    ? Math.round((correctedFirstAt.getTime() - farmCreatedAt.getTime()) / 600) / 100 : null;
  const profile = purposeProfiles[0];
  const adoptionProgress = summarizeAdoption(actionReceipts.flatMap((receipt) => {
    const source = receipt.path === "/api/produccion/huevos" ? receipt.egg : receipt.response;
    if (!source || typeof source !== "object") return [];
    const response = source as Record<string, unknown>;
    const date = response.date ?? response.eventDate ?? response.closureDate ?? response.startDate;
    return typeof response.id === "string" ? [{
      path: receipt.path, recordId: response.id,
      date: typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : todayColombiaIso(receipt.confirmedAt),
      response,
    }] : [];
  }), normalizeFarmPurposes(profile?.purposes));

  // 2. Tiempo medio y mediano de captura en galpón
  const captureSamplesCount = telemetry.captureSamples.length;
  const avgFieldCaptureSeconds =
    captureSamplesCount > 0
      ? Math.round(
          (telemetry.captureSamples.reduce((sum, s) => sum + s.durationSec, 0) / captureSamplesCount) * 10,
        ) / 10
      : null;
  const sortedDurations = telemetry.captureSamples.map((s) => s.durationSec).sort((a, b) => a - b);
  const medianCaptureSec =
    sortedDurations.length > 0
      ? Math.round(
          (sortedDurations.length % 2 === 1
            ? sortedDurations[(sortedDurations.length - 1) / 2]
            : (sortedDurations[sortedDurations.length / 2 - 1] + sortedDurations[sortedDurations.length / 2]) / 2) * 10,
        ) / 10
      : null;

  // 3. Adherencia semanal / 21 días (días con cierre cerrado o actividad diaria)
  const closedDays7 = new Set<string>();
  const activeDays7 = new Set<string>();
  const activeDays21 = new Set<string>();

  for (const c of closures21d) {
    if (c.status === "cerrado") {
      activeDays21.add(c.closureDate);
      if (c.closureDate >= cutoff7d) {
        closedDays7.add(c.closureDate);
        activeDays7.add(c.closureDate);
      }
    }
  }
  for (const row of [...eggs21d, ...feeds21d, ...morts21d]) {
    if (!row.date) continue;
    activeDays21.add(row.date);
    if (row.date >= cutoff7d) activeDays7.add(row.date);
  }

  const weeklyClosureDaysCount = closedDays7.size > 0 ? closedDays7.size : activeDays7.size;
  const weeklyClosureAdherencePct = Math.min(100, Math.round((weeklyClosureDaysCount / 7) * 100));
  const adherence21dPct = Math.min(100, Math.round((activeDays21.size / 21) * 100));

  // Racha de días consecutivos con actividad (cierre o captura), viva hasta hoy o ayer
  let captureStreakDays = 0;
  let cursorIso = activeDays21.has(todayIso) ? todayIso : shiftIsoDays(todayIso, -1);
  while (activeDays21.has(cursorIso) && captureStreakDays < 21) {
    captureStreakDays += 1;
    cursorIso = shiftIsoDays(cursorIso, -1);
  }

  // 4. Integridad sanitaria y genealógica/raza (% unidades activas con raza + cobertura sanitaria activa)
  const totalActiveUnits = activeHensRows.length + activeBatchRows.length;
  const hasSanitaryPlan = activeSanitaryRows.length > 0;
  let unitsWithIntegrity = 0;
  for (const h of activeHensRows) {
    if (Boolean(h.breed && h.breed.trim().length > 0) && hasSanitaryPlan) {
      unitsWithIntegrity += 1;
    }
  }
  for (const b of activeBatchRows) {
    if (Boolean(b.breed && b.breed.trim().length > 0) && hasSanitaryPlan) {
      unitsWithIntegrity += 1;
    }
  }
  const sanitaryAndGenealogyIntegrityPct =
    totalActiveUnits > 0 ? Math.round((unitsWithIntegrity / totalActiveUnits) * 100) : hasSanitaryPlan ? 100 : 0;

  // 5. Centros de costos analíticos activos (anti-subsidio cruzado)
  const costCenters = new Set<string>();
  const speciesSet = new Set<string>();
  for (const tx of txRows) {
    if (tx.species) speciesSet.add(tx.species);
    if (tx.species || tx.locationId) {
      costCenters.add(`${tx.species || "general"}:${tx.locationId || "general"}`);
    }
  }

  return NextResponse.json({
    farmId,
    timeToValueMinutes,
    timeToFirstValueMinutes,
    firstValueAchieved,
    legacyFirstValue,
    adoptionProgress,
    avgFieldCaptureSeconds,
    medianCaptureSec,
    captureSamplesCount,
    captureStreakDays,
    weeklyClosureAdherencePct,
    adherence21dPct,
    activeDays7: activeDays7.size,
    closedDays7: closedDays7.size,
    activeDays21: activeDays21.size,
    sanitaryAndGenealogyIntegrityPct,
    totalActiveUnits,
    activeSanitaryEventsCount: activeSanitaryRows.length,
    costCentersActiveCount: costCenters.size,
    distinctSpeciesWithTransactions: Array.from(speciesSet),
    activeLocationsCount: activeLocationRows.length,
  });
});
