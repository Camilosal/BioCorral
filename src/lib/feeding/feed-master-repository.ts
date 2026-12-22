/**
 * Repositorio del maestro global de alimentos (tabla de control
 * feed_master_items, sin farm_id — dato de referencia global como ICA /
 * normativa / DIVIPOLA). Fuente única del seed: dump canónico commiteado
 * db/seed/feed-master-canonical.sql (generado desde la BD curada con
 * scripts/generate-reference-catalog-dumps.ts).
 *
 * Snapshot async con caché 60s (espejo de ica-vademecum-repository): sin
 * fallback silencioso a datos stale — la BD vacía produce el snapshot
 * `database_empty` explícito y los errores de BD se propagan. El enriquecimiento
 * (categoría/tipo default, especies, nombres regionales, descripción, imagen) se
 * reconstruye con los builders puros de standard-feed-catalog.ts, única fuente
 * de esa lógica; las columnas *_json/description/image_url de la tabla quedan
 * persistidas como copia denormalizada (fidelidad round-trip del dump); el
 * runtime hoy no las lee — el enriquecimiento que llega a consumidores siempre
 * se reconstruye con los builders.
 */
import { asc, eq } from "drizzle-orm";
import { controlDb } from "@/db/control";
import { feedMasterItems } from "@/db/schema";
import {
  executeDumpStatementsGrouped,
  readDumpStatements,
  REFERENCE_DUMP_FILES,
} from "@/lib/db/seed-dump";
import {
  buildStandardFeedItem,
  type RawStandardFeedEntry,
  type SanitaryStatus,
  type StandardFeedItem,
} from "@/lib/feeding/standard-feed-catalog";

export interface FeedMasterSnapshot {
  source: "database" | "database_empty";
  items: StandardFeedItem[];
  syncedAt: string | null;
}

const CACHE_TTL_MS = 60_000;
let cachedSnapshot: { expiresAt: number; data: FeedMasterSnapshot } | null = null;

export function invalidateFeedMasterCache(): void {
  cachedSnapshot = null;
}

/** numeric de node-postgres llega como string (o null): convertir a number. */
function numericToNumber(value: string | null): number | null {
  if (value === null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function dbRowToRawEntry(row: typeof feedMasterItems.$inferSelect): RawStandardFeedEntry {
  return {
    id: row.id,
    group: row.group,
    name: row.name,
    botanicalName: row.botanicalName,
    presentation: row.presentation,
    origin: row.origin ?? "",
    sanitaryStatus: row.sanitaryStatus as SanitaryStatus,
    preparation: row.preparation,
    dryMatterPct: numericToNumber(row.dryMatterPct),
    crudeProteinDmPct: numericToNumber(row.crudeProteinDmPct),
    energyKcalKgDm: numericToNumber(row.energyKcalKgDm),
    calciumDmPct: numericToNumber(row.calciumDmPct),
    lysineDigDmPct: numericToNumber(row.lysineDigDmPct),
    metCysDigDmPct: numericToNumber(row.metCysDigDmPct),
    availablePhosphorusDmPct: numericToNumber(row.availablePhosphorusDmPct),
    totalPhosphorusDmPct: numericToNumber(row.totalPhosphorusDmPct),
    fatDmPct: numericToNumber(row.fatDmPct),
    crudeFiberDmPct: numericToNumber(row.crudeFiberDmPct),
    evidenceQuality: row.evidenceQuality,
    risks: row.risks,
    sourceUrl: row.sourceUrl,
    compositionNotes: row.compositionNotes,
    formulationStatus: row.formulationStatus,
    priority: row.priority,
  };
}

/** Fila DB → StandardFeedItem completo: numeric→number y enriquecimiento vía builders puros. */
export function dbRowToStandardFeedItem(
  row: typeof feedMasterItems.$inferSelect,
): StandardFeedItem {
  return buildStandardFeedItem(dbRowToRawEntry(row));
}

export async function getFeedMasterSnapshot(options?: {
  bypassCache?: boolean;
}): Promise<FeedMasterSnapshot> {
  if (!options?.bypassCache && cachedSnapshot && cachedSnapshot.expiresAt > Date.now()) {
    return cachedSnapshot.data;
  }

  const rows = await controlDb
    .select()
    .from(feedMasterItems)
    .where(eq(feedMasterItems.status, "published"))
    .orderBy(asc(feedMasterItems.id));

  if (rows.length === 0) {
    // Vacío explícito: sin fallback silencioso a datos stale. Se cachea igual (60s).
    const empty: FeedMasterSnapshot = { source: "database_empty", items: [], syncedAt: null };
    cachedSnapshot = { expiresAt: Date.now() + CACHE_TTL_MS, data: empty };
    return empty;
  }

  const latestSync = rows
    .map((r) => r.syncedAt)
    .filter((d): d is Date => Boolean(d))
    .sort((a, b) => (a > b ? -1 : 1))[0];

  const snapshot: FeedMasterSnapshot = {
    source: "database",
    items: rows.map(dbRowToStandardFeedItem),
    syncedAt: latestSync ? latestSync.toISOString() : null,
  };
  cachedSnapshot = { expiresAt: Date.now() + CACHE_TTL_MS, data: snapshot };
  return snapshot;
}

export async function findStandardFeedByIdAsync(
  id: string | null | undefined,
): Promise<StandardFeedItem | null> {
  if (!id) return null;
  const { items } = await getFeedMasterSnapshot();
  const normalized = id.trim().toUpperCase();
  return items.find((item) => item.id === normalized) ?? null;
}

export async function seedFeedMasterIfEmpty(): Promise<{
  seeded: boolean;
  itemsCount: number;
}> {
  const existing = await controlDb
    .select({ id: feedMasterItems.id })
    .from(feedMasterItems)
    .limit(1);
  if (existing.length > 0) {
    return { seeded: false, itemsCount: 0 };
  }

  // Fuente única del seed: dump canónico commiteado (idempotente por ON CONFLICT DO NOTHING).
  const counts = await executeDumpStatementsGrouped(
    readDumpStatements(REFERENCE_DUMP_FILES.feedMaster),
    controlDb,
  );
  invalidateFeedMasterCache();
  return { seeded: true, itemsCount: counts["feed_master_items"] ?? 0 };
}
