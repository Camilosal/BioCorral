import { count } from "drizzle-orm";
import { db } from "@/db";
import { controlDb } from "@/db/control";
import { appSettings, breedWeightStandards, vaccinationTemplates } from "@/db/schema";
import { getCurrentFarmId } from "@/db/tenant-context";
import { ALL_BREED_STANDARD_DEFS } from "@/lib/breed-standards";
import { VACCINATION_SCHEDULES, VACCINATION_SCHEDULE_SPECIES } from "@/lib/vaccination-schedules";
import { getSettings, invalidateSettingsCache } from "@/lib/settings";
import { type ZoneCoverageScope } from "@/lib/divipola-catalog";
import { resolveZoneWithFallbackAsync } from "@/lib/divipola-catalog-repository";
import {
  NORMATIVE_CATALOG_VERSION,
  type NormativeCatalogItem,
} from "@/lib/normative-catalog";
import { getNormativeCatalogMetaAsync } from "@/lib/normative-catalog-repository";
import {
  getExternalSnapshot,
  isSnapshotExpired,
  saveExternalSnapshot,
  type StoredExternalSnapshot,
} from "./snapshot-store";

export const STANDARDS_FEED_VERSION = "2026.11-ICA-NTC1240-FEDNA";

export interface FednaNutritionRef {
  species: "gallina" | "pollo" | "codorniz" | "pato" | "conejo" | "cuy";
  speciesLabel: string;
  stage: string;
  crudeProteinPct: string;
  metabolizableEnergyKcalKg: number;
  calciumPct: string;
  phosphorusPct: string;
  dailyIntakeG: string;
  source: string;
}

export const FEDNA_NRC_NUTRITION_TABLES: FednaNutritionRef[] = [
  { species: "gallina", speciesLabel: "Gallina ponedora", stage: "Cría (0–6 sem)", crudeProteinPct: "19.5%", metabolizableEnergyKcalKg: 2900, calciumPct: "1.0%", phosphorusPct: "0.45%", dailyIntakeG: "15–45 g", source: "FEDNA / Hy-Line Management" },
  { species: "gallina", speciesLabel: "Gallina ponedora", stage: "Postura Pico (18–45 sem)", crudeProteinPct: "17.5%", metabolizableEnergyKcalKg: 2780, calciumPct: "3.9%", phosphorusPct: "0.42%", dailyIntakeG: "110–118 g", source: "FEDNA / ISA Brown Guide" },
  { species: "pollo", speciesLabel: "Pollo de engorde", stage: "Pre-iniciador / Inicio (0–21 d)", crudeProteinPct: "22.0%", metabolizableEnergyKcalKg: 3000, calciumPct: "0.95%", phosphorusPct: "0.48%", dailyIntakeG: "20–105 g", source: "Aviagen Ross 308 / Cobb 500" },
  { species: "pollo", speciesLabel: "Pollo de engorde", stage: "Finalizador (22–42 d)", crudeProteinPct: "19.0%", metabolizableEnergyKcalKg: 3180, calciumPct: "0.80%", phosphorusPct: "0.40%", dailyIntakeG: "115–195 g", source: "Aviagen / NRC Poultry" },
  { species: "codorniz", speciesLabel: "Codorniz", stage: "Postura activa (6+ sem)", crudeProteinPct: "21.0%", metabolizableEnergyKcalKg: 2850, calciumPct: "3.0%", phosphorusPct: "0.45%", dailyIntakeG: "23–28 g", source: "NRC Quail / Coturnicultura" },
  { species: "pato", speciesLabel: "Pato", stage: "Levante / Engorde (3–7 sem)", crudeProteinPct: "16.5%", metabolizableEnergyKcalKg: 2950, calciumPct: "0.85%", phosphorusPct: "0.40%", dailyIntakeG: "130–210 g", source: "FAO Peking Duck Table / NRC" },
  { species: "conejo", speciesLabel: "Conejo", stage: "Ceba / Engorde (destete–75 d)", crudeProteinPct: "15.5%", metabolizableEnergyKcalKg: 2450, calciumPct: "0.85%", phosphorusPct: "0.50%", dailyIntakeG: "110–140 g + forraje", source: "FEDNA Cunicultura / NRC" },
  { species: "cuy", speciesLabel: "Cuy / Curí", stage: "Crecimiento–Engorde", crudeProteinPct: "18.0% (+ Vit. C 200mg/kg)", metabolizableEnergyKcalKg: 2700, calciumPct: "0.90%", phosphorusPct: "0.45%", dailyIntakeG: "35–45 g conc. + 180 g forraje", source: "INIA Perú / NRC Guinea Pig" },
];

export interface IcaVademecumItem {
  id: string;
  commercialName: string;
  activeIngredient: string;
  icaRegistration: string;
  laboratory: string;
  category: "antibiotico" | "antiparasitario" | "coccidicida" | "biologico";
  species: string[];
  route: string;
  withdrawalDaysMeat: number;
  withdrawalDaysEggs: number;
  contraindicatedInLayingHens: boolean;
  notes: string;
}

export interface EpidemiologicalAlertItem {
  id: string;
  department: string;
  disease: string;
  speciesAffected: string[];
  riskLevel: "alto" | "medio" | "vigilancia";
  authority: string;
  resolutionRef: string;
  recommendation: string;
  active: boolean;
}

function normalizeKey(value: string | null | undefined): string {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

export function matchIcaDrug(
  items: IcaVademecumItem[],
  productName: string | null | undefined,
  species?: string | null,
): IcaVademecumItem | null {
  const clean = normalizeKey(productName);
  if (!clean || clean.length < 3) return null;
  const sp = normalizeKey(species);

  const candidates = items.filter((item) => {
    const hay = [
      normalizeKey(item.commercialName),
      normalizeKey(item.activeIngredient),
      normalizeKey(item.icaRegistration),
    ].join(" ");

    const tokenMatched =
      hay.includes(clean) ||
      clean.includes(normalizeKey(item.activeIngredient.split(" ")[0])) ||
      normalizeKey(item.commercialName)
        .split(/[\s/()-]+/)
        .some((tok) => tok.length >= 5 && clean.includes(tok));

    if (!tokenMatched) return false;
    return true;
  });

  return candidates[0] || null;
}

export function filterEpidemiologicalAlerts(
  alerts: EpidemiologicalAlertItem[],
  department: string | null | undefined,
): EpidemiologicalAlertItem[] {
  const cleanDept = normalizeKey(department);
  const filtered = alerts.filter((item) => {
    if (!item.active) return false;
    if (item.department === "Nacional") return true;
    if (!cleanDept || cleanDept === "promedio nacional") return true;
    const itemDept = normalizeKey(item.department);
    return cleanDept.includes(itemDept) || itemDept.includes(cleanDept);
  });

  // Priorizar alertas específicas del departamento antes que las nacionales generales
  return filtered.sort((a, b) => {
    const aDirect = cleanDept && normalizeKey(a.department).includes(cleanDept) ? 0 : a.department === "Nacional" ? 2 : 1;
    const bDirect = cleanDept && normalizeKey(b.department).includes(cleanDept) ? 0 : b.department === "Nacional" ? 2 : 1;
    return aDirect - bDirect;
  });
}

export interface StandardsFeedSnapshotPayload extends Record<string, unknown> {
    feedVersion: string;
    installedVersion: string;
    geneticsCurvesInFeed: number;
    geneticsCurvesInDb: number;
    weightPointsInDb: number;
    vaccineTemplatesInFeed: number;
    vaccineTemplatesInDb: number;
    nutritionTablesCount: number;
    normativeStandards: string[];
    normativeCatalogVersion: string;
    normativeCatalogCount: number;
    normativeLastCheckedAt: null;
    normativeCatalog: NormativeCatalogItem[];
    nutritionTables: FednaNutritionRef[];
    upToDate: boolean;
  }

  export async function syncStandardsNormativeSnapshot(
    options?: { forceRefresh?: boolean },
  ): Promise<StoredExternalSnapshot<StandardsFeedSnapshotPayload>> {
    const [existing, settings, weightCountRow, vaccineCountRow, distinctBreedRows] = await Promise.all([
      getExternalSnapshot<StandardsFeedSnapshotPayload>("standards_normative_feed"),
      getSettings(),
      db.select({ n: count() }).from(breedWeightStandards),
      db.select({ n: count() }).from(vaccinationTemplates),
      db.select({ breed: breedWeightStandards.breed, species: breedWeightStandards.species }).from(breedWeightStandards),
    ]);

    const normativeMeta = await getNormativeCatalogMetaAsync(null, [], null);

    const hasCurrentCatalog =
      existing?.payload?.normativeCatalogVersion === NORMATIVE_CATALOG_VERSION &&
      Array.isArray(existing?.payload?.normativeCatalog) &&
      existing.payload.normativeCatalog.length === normativeMeta.items.length;

    if (
      !options?.forceRefresh &&
      existing &&
      !isSnapshotExpired(existing) &&
      hasCurrentCatalog &&
      existing.providerName.startsWith("Catálogo interno versionado")
    ) {
      return existing;
    }

    let installedVersion = STANDARDS_FEED_VERSION;
    try {
      const rawPack = settings["normative.pack_version"];
      if (rawPack) {
        const parsed = JSON.parse(rawPack) as { version?: string };
        if (parsed.version) installedVersion = parsed.version;
      }
    } catch {
      // Usar versión por defecto
    }

    const totalFeedVaccines = Object.values(VACCINATION_SCHEDULES).reduce((sum, list) => sum + list.length, 0);
    const totalFeedWeightPoints = ALL_BREED_STANDARD_DEFS.reduce((sum, def) => sum + def.points.length, 0);
    const weightPointsInDb = Number(weightCountRow[0]?.n || 0);
    const vaccineTemplatesInDb = Number(vaccineCountRow[0]?.n || 0);
    const geneticsCurvesInDb = new Set(distinctBreedRows.map((r) => `${r.species || "ave"}::${r.breed}`)).size;

    const upToDate = weightPointsInDb >= totalFeedWeightPoints && vaccineTemplatesInDb >= totalFeedVaccines;

    const payload: StandardsFeedSnapshotPayload = {
      feedVersion: STANDARDS_FEED_VERSION,
      installedVersion,
      geneticsCurvesInFeed: new Set(ALL_BREED_STANDARD_DEFS.map((d) => `${d.species}::${d.breed}`)).size,
      geneticsCurvesInDb,
      weightPointsInDb,
      vaccineTemplatesInFeed: totalFeedVaccines,
      vaccineTemplatesInDb,
      nutritionTablesCount: FEDNA_NRC_NUTRITION_TABLES.length,
      normativeStandards: normativeMeta.items.map((item) => `${item.code} (${item.title})`),
      normativeCatalogVersion: normativeMeta.version,
      normativeCatalogCount: normativeMeta.totalItems,
      normativeLastCheckedAt: null,
      normativeCatalog: normativeMeta.items,
      nutritionTables: FEDNA_NRC_NUTRITION_TABLES,
      upToDate,
    };

    return saveExternalSnapshot({
      sourceKey: "standards_normative_feed",
      wave: 2,
      status: "fallback",
      providerName: "Catálogo interno versionado; consulta normativa externa pendiente",
      sourceUrl: "https://www.ica.gov.co/normatividad",
      payload,
      summary: `Catálogo local ${normativeMeta.version}: ${normativeMeta.totalItems} referencias, ${geneticsCurvesInDb} curvas genéticas (${weightPointsInDb} pts), ${vaccineTemplatesInDb} esquemas vacunales y ${FEDNA_NRC_NUTRITION_TABLES.length} tablas nutricionales. No se valida automáticamente contra ICA/NTC/FEDNA/NRC.`,
      ttlHours: 24 * 7,
    });
  }

  export async function applyStandardsNormativeFeedToDb() {
    const farmId = getCurrentFarmId();

    const [existingWeights, existingVaccines] = await Promise.all([
      db.select({ breed: breedWeightStandards.breed, gender: breedWeightStandards.gender, weekNumber: breedWeightStandards.weekNumber }).from(breedWeightStandards),
      db.select({ species: vaccinationTemplates.species, breed: vaccinationTemplates.breed, weekNumber: vaccinationTemplates.weekNumber, name: vaccinationTemplates.name }).from(vaccinationTemplates),
    ]);

    const weightKeys = new Set(existingWeights.map((w) => `${w.breed}|${w.gender}|${w.weekNumber}`));
    const flattenedWeights = ALL_BREED_STANDARD_DEFS.flatMap((def) =>
      def.points.map((pt) => ({
        species: def.species,
        breed: def.breed,
        gender: def.gender,
        weekNumber: pt.week,
        targetWeightG: String(pt.targetG),
        minWeightG: pt.minG != null ? String(pt.minG) : null,
        maxWeightG: pt.maxG != null ? String(pt.maxG) : null,
      })),
    );
    const missingWeights = flattenedWeights.filter(
      (s) => !weightKeys.has(`${s.breed}|${s.gender}|${s.weekNumber}`),
    );
    if (missingWeights.length > 0) {
      // Referencia global (sin farm_id): la siembra del catálogo compartido es del rol de
      // control, no del pool de la granja (mig 0058).
      await controlDb
        .insert(breedWeightStandards)
        .values(missingWeights)
        .onConflictDoNothing();
    }

    const vaccineKeys = new Set(existingVaccines.map((v) => `${v.species}|${v.breed}|${v.weekNumber}|${v.name}`));
    const missingVaccines: Array<{
      species: string;
      breed: string;
      weekNumber: number;
      name: string;
      description: string;
      type: string;
      frequencyDays: number | null;
    }> = [];
    for (const [breedName, events] of Object.entries(VACCINATION_SCHEDULES)) {
      const sp = VACCINATION_SCHEDULE_SPECIES[breedName] || "gallina";
      for (const item of events) {
        const k = `${sp}|${breedName}|${item.weekNumber}|${item.name}`;
        if (!vaccineKeys.has(k)) {
          missingVaccines.push({
            species: sp,
            breed: breedName,
            weekNumber: item.weekNumber,
            name: item.name,
            description: item.description,
            type: item.type,
            frequencyDays: item.frequencyDays,
          });
        }
      }
    }
    if (missingVaccines.length > 0) {
      await controlDb.insert(vaccinationTemplates).values(missingVaccines).onConflictDoNothing();
    }

    const normativePayload = JSON.stringify({
      version: STANDARDS_FEED_VERSION,
      updatedAt: new Date().toISOString(),
      standards: [
        "NTC 1240",
        "ICA Res. 3650-3652/2014",
        "MADR Res. 205/2022",
        "ICA Res. 16409/2024",
        "ICA Res. 8452/2025",
        "ICA Res. 30292/2017",
      ],
    });

    await db
      .insert(appSettings)
      .values({
        farmId,
        key: "normative.pack_version",
        value: normativePayload,
      })
      .onConflictDoUpdate({
        target: [appSettings.farmId, appSettings.key],
        set: { value: normativePayload, updatedAt: new Date() },
      });
    invalidateSettingsCache();

    const snapshot = await syncStandardsNormativeSnapshot({ forceRefresh: true });
    return {
      addedWeightPoints: missingWeights.length,
      addedVaccineTemplates: missingVaccines.length,
      snapshot,
    };
  }

  export interface IcaVademecumSnapshotPayload extends Record<string, unknown> {
    department: string;
    coverageScope: ZoneCoverageScope;
    coverageLabel: string;
    periodLabel: string;
    vademecumCount: number;
    activeAlertsCount: number;
    alerts: EpidemiologicalAlertItem[];
    lastAuthorityCheck: string;
  }

  export async function syncIcaVademecumAndAlertsSnapshot(
    options?: { forceRefresh?: boolean },
  ): Promise<StoredExternalSnapshot<IcaVademecumSnapshotPayload>> {
    const [settings, existing] = await Promise.all([
      getSettings(),
      getExternalSnapshot<IcaVademecumSnapshotPayload>("ica_vademecum_alerts"),
    ]);

      const zone = await resolveZoneWithFallbackAsync({
        daneCode: settings["farm.dane_municipality_code"],
        city: settings["farm.city"],
        department: settings["farm.department"],
        country: settings["farm.country"],
      });
      const department = zone.matchedDepartment || settings["farm.department"] || "Promedio Nacional";

      if (
        !options?.forceRefresh &&
        existing &&
        !isSnapshotExpired(existing) &&
        existing.providerName.startsWith("Referencias locales ICA") &&
        normalizeKey(existing.payload.department) === normalizeKey(department)
      ) {
        return existing;
      }

      const { getIcaVademecumSnapshot, getEpidemiologicalAlertsAsync } = await import("@/lib/ica-vademecum-repository");
      const [vademecumSnapshot, alerts] = await Promise.all([
        getIcaVademecumSnapshot(),
        getEpidemiologicalAlertsAsync(department),
      ]);
      const hasDirectDeptAlert = alerts.some(
        (a) => a.department !== "Nacional" && normalizeKey(a.department).includes(normalizeKey(department)),
      );
      const coverageScope: ZoneCoverageScope =
        zone.coverageScope === "nacional"
          ? "nacional"
          : hasDirectDeptAlert
            ? zone.coverageScope
            : "nacional";
      const coverageLabel =
        coverageScope === "nacional"
          ? `Vigilancia nacional Colombia (${zone.periodLabel})`
          : hasDirectDeptAlert
            ? `${zone.coverageLabel}`
            : `Promedio nacional Colombia (${zone.periodLabel})`;

      const status: "fallback" = "fallback";
      const lastError = "La consulta automática del vademécum y los boletines ICA aún no está conectada; se muestran referencias locales que requieren revisión antes de decisiones sanitarias.";

      const payload: IcaVademecumSnapshotPayload = {
        department,
        coverageScope,
        coverageLabel,
        periodLabel: zone.periodLabel,
        vademecumCount: vademecumSnapshot.items.length,
        activeAlertsCount: alerts.length,
        alerts,
        lastAuthorityCheck: "Sin conexión automática",
      };

      return saveExternalSnapshot({
        sourceKey: "ica_vademecum_alerts",
        wave: 2,
        status,
        providerName: "Referencias locales ICA; conexión automática pendiente",
        sourceUrl: "https://www.ica.gov.co/areas/pecuaria/servicios/epidemiologia-veterinaria",
        payload,
        summary: `${vademecumSnapshot.items.length} referencias de productos · ${alerts.length} alertas de catálogo local (${coverageLabel}); sin verificación automática ICA.`,
        ttlHours: 24,
        lastError,
      });
    }
