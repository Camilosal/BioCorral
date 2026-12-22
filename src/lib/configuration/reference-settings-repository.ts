/**
 * Repositorio de la referencia curada de parámetros (tabla de control
 * reference_settings, sin farm_id). Fuente única del seed: dump canónico
 * commiteado db/seed/reference-settings-canonical.sql, y las mismas 216 filas
 * viajan dentro de drizzle/0056_reference_settings.sql para que db:migrate
 * deje la referencia poblada sin paso adicional.
 *
 * Todo este archivo habla con `controlDb`: es el único camino legítimo, porque
 * 0056 revoca INSERT/UPDATE/DELETE del rol tenant sobre la tabla (SELECT se
 * queda) — el runtime no puede curar la referencia ni por accidente.
 *
 * Snapshot async con caché 60s (espejo de feed-master-repository): sin fallback
 * silencioso — tabla vacía produce `database_empty` y los errores de BD se
 * propagan sin cachearlos. Los metadatos del parámetro (SETTING_DEFS: etiqueta,
 * unidad, límites, procedencia legal) siguen en código a propósito.
 */
import { asc } from "drizzle-orm";
import { controlDb } from "@/db/control";
import { referenceSettings } from "@/db/schema";
import {
  executeDumpStatementsGrouped,
  readDumpStatements,
  REFERENCE_DUMP_FILES,
} from "@/lib/db/seed-dump";

export interface ReferenceSettingsSnapshot {
  source: "database" | "database_empty";
  values: Record<string, string>;
}

const CACHE_TTL_MS = 60_000;
let cachedSnapshot: { expiresAt: number; data: ReferenceSettingsSnapshot } | null = null;
// Dedupe de lecturas en vuelo e invalidación que suelta la promesa (espejo de
// `settingsLoads`, src/lib/settings.ts:1552): dos registros concurrentes comparten UN solo
// SELECT de 216 filas y `invalidateReferenceSettingsCache()` desengancha la lectura en vuelo
// para que no rescriba la caché al resolver — el mismo guard de identidad de `settings.ts:1592-1594`.
let pendingSnapshot: Promise<ReferenceSettingsSnapshot> | null = null;

export function invalidateReferenceSettingsCache(): void {
  cachedSnapshot = null;
  pendingSnapshot = null;
}

async function loadReferenceSettingsSnapshot(): Promise<ReferenceSettingsSnapshot> {
  const rows = await controlDb
    .select({ key: referenceSettings.key, value: referenceSettings.value })
    .from(referenceSettings)
    .orderBy(asc(referenceSettings.key));

  // Vacío explícito: sin fallback a datos stale. El vacío se cachea igual (60s) desde
  // la llamada, sujeto al guard de invalidación.
  return rows.length === 0
    ? { source: "database_empty", values: {} }
    : { source: "database", values: Object.fromEntries(rows.map((r) => [r.key, r.value])) };
}

export async function getReferenceSettingsSnapshot(options?: {
  bypassCache?: boolean;
}): Promise<ReferenceSettingsSnapshot> {
  if (!options?.bypassCache && cachedSnapshot && cachedSnapshot.expiresAt > Date.now()) {
    return cachedSnapshot.data;
  }

  // `bypassCache` sigue saltándose la caché de datos: lo único que puede reutilizar
  // es la lectura ya en vuelo, no un snapshot guardado (mismo matiz que
  // `loadStoredSettings`, src/lib/settings.ts:1579).
  if (pendingSnapshot) return pendingSnapshot;

  const request = loadReferenceSettingsSnapshot();
  pendingSnapshot = request;
  try {
    const data = await request;
    // Solo escribimos si nadie invalidó mientras estaba en vuelo (espejo de settings.ts:1592-1594).
    if (pendingSnapshot === request) {
      cachedSnapshot = { expiresAt: Date.now() + CACHE_TTL_MS, data };
    }
    return data;
  } finally {
    if (pendingSnapshot === request) pendingSnapshot = null;
  }
}

/** Solo los valores: lo que necesita el seed de granja y la columna referencia. */
export async function getReferenceValues(): Promise<Record<string, string>> {
  return (await getReferenceSettingsSnapshot()).values;
}

export async function seedReferenceSettingsIfEmpty(): Promise<{
  seeded: boolean;
  valuesCount: number;
}> {
  const snapshot = await getReferenceSettingsSnapshot({ bypassCache: true });
  if (snapshot.source === "database") {
    return { seeded: false, valuesCount: Object.keys(snapshot.values).length };
  }

  try {
    const counts = await executeDumpStatementsGrouped(
      readDumpStatements(REFERENCE_DUMP_FILES.referenceSettings),
      controlDb,
    );
    return { seeded: true, valuesCount: counts["reference_settings"] ?? 0 };
  } finally {
    // Si el dump falló a mitad, la lectura bypassCache de arriba no debe quedar
    // sirviendo vacío 60 s: la caché se limpia siempre, con seed exitoso o no.
    invalidateReferenceSettingsCache();
  }
}
