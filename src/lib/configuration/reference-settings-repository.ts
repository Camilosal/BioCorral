/**
 * Repositorio de la referencia curada de parámetros (tabla de control
 * reference_settings, sin farm_id). Fuente única del seed: dump canónico
 * commiteado db/seed/reference-settings-canonical.sql, y las mismas 216 filas
 * viajan dentro de drizzle/0056_reference_settings.sql para que db:migrate
 * deje la referencia poblada sin paso adicional.
 *
 * Snapshot async con caché 60s (espejo de feed-master-repository): sin fallback
 * silencioso — tabla vacía produce `database_empty` y los errores de BD se
 * propagan sin cacheare. Los metadatos del parámetro (SETING_DEFS: etiqueta,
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

export function invalidateReferenceSettingsCache(): void {
  cachedSnapshot = null;
}

export async function getReferenceSettingsSnapshot(options?: {
  bypassCache?: boolean;
}): Promise<ReferenceSettingsSnapshot> {
  if (!options?.bypassCache && cachedSnapshot && cachedSnapshot.expiresAt > Date.now()) {
    return cachedSnapshot.data;
  }

  const rows = await controlDb
    .select({ key: referenceSettings.key, value: referenceSettings.value })
    .from(referenceSettings)
    .orderBy(asc(referenceSettings.key));

  // Vacío explícito: sin fallback a datos stale. Se cachea igual (60s).
  const data: ReferenceSettingsSnapshot = rows.length === 0
    ? { source: "database_empty", values: {} }
    : { source: "database", values: Object.fromEntries(rows.map((r) => [r.key, r.value])) };

  cachedSnapshot = { expiresAt: Date.now() + CACHE_TTL_MS, data };
  return data;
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

  const counts = await executeDumpStatementsGrouped(
    readDumpStatements(REFERENCE_DUMP_FILES.referenceSettings),
    controlDb,
  );
  invalidateReferenceSettingsCache();
  return { seeded: true, valuesCount: counts["reference_settings"] ?? 0 };
}
