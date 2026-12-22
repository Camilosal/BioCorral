import { asc, eq } from "drizzle-orm";
import { controlDb } from "@/db/control";
import { divipolaMunicipalities } from "@/db/schema";
import {
  resolveDivipolaMunicipality,
  resolveZoneWithFallback,
  type DivipolaMunicipality,
  type ZoneResolutionResult,
} from "@/lib/divipola-catalog";
import {
  readDumpStatements,
  executeDumpStatementsGrouped,
  REFERENCE_DUMP_FILES,
} from "@/lib/db/seed-dump";

export interface DivipolaSnapshot {
  source: "database" | "database_empty";
  municipalities: DivipolaMunicipality[];
  departments: string[];
  syncedAt: string | null;
}

const CACHE_TTL_MS = 60_000;
let cachedSnapshot: { expiresAt: number; data: DivipolaSnapshot } | null = null;

export function invalidateDivipolaCache(): void {
  cachedSnapshot = null;
}

// node-postgres devuelve columnas `numeric` como string: la conversión a number
// ocurre aquí, donde el tipo de dominio lo espera.
function mapRowToMunicipality(row: typeof divipolaMunicipalities.$inferSelect): DivipolaMunicipality {
  return {
    daneCode: row.daneCode,
    departmentCode: row.departmentCode,
    department: row.department,
    municipality: row.municipality,
    region: row.region as DivipolaMunicipality["region"],
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    altitudeMeters: row.altitudeMeters,
    thermalFloor: row.thermalFloor as DivipolaMunicipality["thermalFloor"],
    avgTempC: Number(row.avgTempC),
    avgHumidityPct: row.avgHumidityPct,
    nearestMarketHub: row.nearestMarketHub,
  };
}

function buildDepartments(municipalities: DivipolaMunicipality[]): string[] {
  return Array.from(new Set(municipalities.map((m) => m.department))).sort((a, b) =>
    a.localeCompare(b, "es"),
  );
}

export async function getDivipolaSnapshot(options?: {
  bypassCache?: boolean;
}): Promise<DivipolaSnapshot> {
  if (!options?.bypassCache && cachedSnapshot && cachedSnapshot.expiresAt > Date.now()) {
    return cachedSnapshot.data;
  }

  const rows = await controlDb
    .select()
    .from(divipolaMunicipalities)
    .where(eq(divipolaMunicipalities.status, "published"))
    .orderBy(asc(divipolaMunicipalities.department), asc(divipolaMunicipalities.municipality));

  if (rows.length === 0) {
    // Vacío explícito: sin fallback silencioso a datos stale. Se cachea igual (60s).
    const empty: DivipolaSnapshot = {
      source: "database_empty",
      municipalities: [],
      departments: [],
      syncedAt: null,
    };
    cachedSnapshot = { expiresAt: Date.now() + CACHE_TTL_MS, data: empty };
    return empty;
  }

  const latestSync = rows
    .map((r) => r.syncedAt)
    .filter((d): d is Date => Boolean(d))
    .sort((a, b) => (a > b ? -1 : 1))[0];

  const municipalities = rows.map(mapRowToMunicipality);
  const snapshot: DivipolaSnapshot = {
    source: "database",
    municipalities,
    departments: buildDepartments(municipalities),
    syncedAt: latestSync ? latestSync.toISOString() : null,
  };
  cachedSnapshot = { expiresAt: Date.now() + CACHE_TTL_MS, data: snapshot };
  return snapshot;
}

export async function resolveZoneWithFallbackAsync(
  input: Parameters<typeof resolveZoneWithFallback>[0],
): Promise<ZoneResolutionResult> {
  const { municipalities } = await getDivipolaSnapshot();
  return resolveZoneWithFallback(input, municipalities);
}

export async function resolveDivipolaMunicipalityAsync(
  codeOrCity?: string | null,
  department?: string | null,
): Promise<DivipolaMunicipality> {
  const { municipalities } = await getDivipolaSnapshot();
  return resolveDivipolaMunicipality(codeOrCity, department, municipalities);
}

export async function getMunicipalitiesByDepartmentAsync(
  department?: string | null,
): Promise<DivipolaMunicipality[]> {
  const { municipalities } = await getDivipolaSnapshot();
  const normDept = normalizeCatalogText(department);
  if (!normDept) return municipalities;
  return municipalities.filter((m) => normalizeCatalogText(m.department) === normDept);
}

// Misma normalización que `normalizeText` en divipola-catalog (no exportado: el
// contrato sync de `getMunicipalitiesByDepartment` no cambia en esta tarea).
function normalizeCatalogText(value?: string | null): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

export async function syncDivipolaFromPayload(payload: {
  municipalities?: DivipolaMunicipality[];
}): Promise<{ municipalitiesUpserted: number; syncedAt: string }> {
  const municipalitiesInput = Array.isArray(payload.municipalities) ? payload.municipalities : [];
  const now = new Date();

  await controlDb.transaction(async (tx) => {
    for (const municipality of municipalitiesInput) {
      const values = {
        daneCode: municipality.daneCode,
        departmentCode: municipality.departmentCode,
        department: municipality.department,
        municipality: municipality.municipality,
        region: municipality.region,
        latitude: String(Number(municipality.latitude)),
        longitude: String(Number(municipality.longitude)),
        altitudeMeters: Math.round(Number(municipality.altitudeMeters)),
        thermalFloor: municipality.thermalFloor,
        avgTempC: String(Number(municipality.avgTempC.toFixed(1))),
        avgHumidityPct: Math.round(Number(municipality.avgHumidityPct)),
        nearestMarketHub: municipality.nearestMarketHub,
        status: "published",
        syncedAt: now,
        updatedAt: now,
      };
      await tx
        .insert(divipolaMunicipalities)
        .values(values)
        .onConflictDoUpdate({ target: divipolaMunicipalities.daneCode, set: values });
    }
  });

  invalidateDivipolaCache();
  return {
    municipalitiesUpserted: municipalitiesInput.length,
    syncedAt: now.toISOString(),
  };
}

export async function seedDivipolaIfEmpty(): Promise<{
  seeded: boolean;
  municipalitiesCount: number;
}> {
  const existing = await controlDb
    .select({ daneCode: divipolaMunicipalities.daneCode })
    .from(divipolaMunicipalities)
    .limit(1);

  if (existing.length > 0) {
    return { seeded: false, municipalitiesCount: 0 };
  }

  // Fuente única del seed: dump canónico commiteado (idempotente por ON CONFLICT DO NOTHING).
  const counts = await executeDumpStatementsGrouped(
    readDumpStatements(REFERENCE_DUMP_FILES.divipola),
    controlDb,
  );
  invalidateDivipolaCache();
  return {
    seeded: true,
    municipalitiesCount: counts["divipola_municipalities"] ?? 0,
  };
}