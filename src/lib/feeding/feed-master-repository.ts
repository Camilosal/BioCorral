/**
 * Repositorio del maestro global de alimentos (tabla de control
 * feed_master_items, sin farm_id — dato de referencia global como ICA /
 * normativa / DIVIPOLA). Fuente única del seed: dump canónico commiteado
 * db/seed/feed-master-canonical.sql (generado desde la BD curada con
 * scripts/generate-reference-catalog-dumps.ts).
 *
 * Snapshot async con caché 60s (espejo de ica-vademecum-repository): sin
 * fallback silencioso a datos stale — la BD vacía produce el snapshot
 * `database_empty` explícito y los errores de BD se propagan. Las columnas de
 * enriquecimiento de la tabla (default_*, *_json, description, image_url) son
 * la fuente de curación del runtime: un valor persistido presente y no vacío
 * llega al usuario NORMALIZADO, nunca crudo — strings con trim(), enums
 * filtrados por el vocabulario actual (FEED_CURRENT_CATEGORIES/
 * FEED_CURRENT_TYPES), arreglos pasados por normalizeFeedSpeciesList/
 * normalizeRegionalNamesList e image_url validada por normalizeFeedImageUrl
 * (formato inválido se trata como ausente); ver buildStandardFeedItem. Los
 * builders puros de standard-feed-catalog.ts (categoría/tipo default,
 * especies, nombres regionales, descripción, imagen) quedan como fallback
 * cuando la fila no cura ese campo (NULL, '', arreglo vacío, enum fuera de
 * vocabulario o URL inválida), de modo que una edición manual en la BD sí
 * llega a los consumidores sin romper el contrato de tipos.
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
  findByIdInCatalog,
  toNumberOrNull,
  type RawStandardFeedEntry,
  type RowRole,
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
    // numeric de node-postgres llega como string (o null): toNumberOrNull del
    // catálogo es la conversión canónica del dominio (no se duplica aquí).
    dryMatterPct: toNumberOrNull(row.dryMatterPct),
    crudeProteinDmPct: toNumberOrNull(row.crudeProteinDmPct),
    energyKcalKgDm: toNumberOrNull(row.energyKcalKgDm),
    calciumDmPct: toNumberOrNull(row.calciumDmPct),
    lysineDigDmPct: toNumberOrNull(row.lysineDigDmPct),
    metCysDigDmPct: toNumberOrNull(row.metCysDigDmPct),
    availablePhosphorusDmPct: toNumberOrNull(row.availablePhosphorusDmPct),
    totalPhosphorusDmPct: toNumberOrNull(row.totalPhosphorusDmPct),
    fatDmPct: toNumberOrNull(row.fatDmPct),
    crudeFiberDmPct: toNumberOrNull(row.crudeFiberDmPct),
    maxInclusionPct: toNumberOrNull(row.maxInclusionPct),
    maxInclusionPctSpecies: row.maxInclusionPctSpecies ?? null,
    stageKeys: row.stageKeys ?? null,
    evidenceQuality: row.evidenceQuality,
    risks: row.risks,
    sourceUrl: row.sourceUrl,
    compositionNotes: row.compositionNotes,
    priority: row.priority,
    baseLabel: row.baseLabel,
    fraction: row.fraction,
    state: row.state,
    rowRole: row.rowRole as RowRole,
    stateNote: row.stateNote,
    // date de node-postgres llega como "YYYY-MM-DD": ya es el formato del dominio.
    compositionReviewedAt: row.compositionReviewedAt,
    publishedRange: row.publishedRange,
    fieldVerdict: row.fieldVerdict,
    fieldSources: row.fieldSources,
    // Valores curados de la fila: buildStandardFeedItem los prefiere cuando están
    // presentes y no vacíos, y cae a los builders cuando faltan (la BD cura).
    defaultCategory: row.defaultCategory,
    defaultFeedType: row.defaultFeedType,
    targetSpecies: row.targetSpeciesJson,
    regionalNames: row.regionalNamesJson,
    description: row.description,
    imageUrl: row.imageUrl,
  };
}

/** Fila DB → StandardFeedItem completo: numeric→number, curación de la fila como
 *  fuente preferida de enriquecimiento con fallback a los builders puros. */
export function dbRowToStandardFeedItem(
  row: typeof feedMasterItems.$inferSelect,
): StandardFeedItem {
  return buildStandardFeedItem(dbRowToRawEntry(row));
}

/**
 * Fila para las rutas de plataforma (`GET`, `POST` y `PATCH` de maestro-alimentos): el contrato de granja
 * más lo que solo la pantalla de curatoría necesita. Vive junto a `dbRowToStandardFeedItem` porque las tres
 * rutas tienen que devolver literalmente el mismo cuerpo: si una añade un campo y las otras no, la pantalla
 * reenvía lo que leyó y la edición borra lo que la otra no expuso.
 *
 * `targetSpeciesJson` y `regionalNamesJson` se exponen con el nombre de la COLUMNA, no con
 * `targetSpecies`/`regionalNames` (los nombres del contrato de granja, ya filtrados por vocabulario en
 * `buildStandardFeedItem`), porque `CAMPOS_EDITABLES` —la whitelist que el guard valida y que la pantalla
 * usa para armar el envío— está escrita con los nombres de columna. Sin estas dos claves, un
 * `pick(item, CAMPOS_EDITABLES)` manda `null` en ellas, el guard lo convierte en `[]` y editar la proteína
 * de una fila borra sus especies objetivo dejando historia «honesta» del cambio.
 *
 * Las cuatro columnas de enriquecimiento (`default_category`, `default_feed_type`, `description`,
 * `image_url`) se sobrescriben con el valor almacenado por la misma razón y con su reverso: el payload de
 * plataforma es la fuente de verdad de la curatoría y el nombre por el que valida el guard, mientras que el
 * contrato de granja sí debe ver el valor derivado (`buildStandardFeedItem` cae al builder cuando la columna
 * está vacía, y eso es correcto para una ración). Un `pick` del payload tiene que round-tripear sin inventar
 * celdas: dado que el alta solo escribe lo que el curador mandó, pintar la inferencia como si fuera la fila
 * haría que la primera edición de una fila sin curar guardara enriquecimiento con historia firmada por quien
 * no lo curó, y que la propagación (tarea 7) avisara a las bodegas por él.
 */
export function filaPlataforma(fila: typeof feedMasterItems.$inferSelect) {
  return {
    ...dbRowToStandardFeedItem(fila),
    // `StandardFeedItem` tampoco trae `status` (es el contrato de granja, donde una retirada no existe):
    // sin él la pantalla no puede distinguir published de retirada ni re-activar la fila.
    status: fila.status,
    // El token del candado optimista. `StandardFeedItem` NO tiene `updatedAt` (es el contrato de granja,
    // 126 filas consumidas por catálogo y validaciones) y no se le añade: la ruta de plataforma, que es la
    // única que edita, es la que lo expone. Sin este campo la pantalla no tiene qué devolver en
    // `expectedUpdatedAt` y el candado de la tarea 4 queda decorativo.
    updatedAt: fila.updatedAt.toISOString(),
    targetSpeciesJson: fila.targetSpeciesJson,
    regionalNamesJson: fila.regionalNamesJson,
    defaultCategory: fila.defaultCategory,
    defaultFeedType: fila.defaultFeedType,
    description: fila.description,
    imageUrl: fila.imageUrl,
    // `StandardFeedItem` no trae `accessScale` (drizzle/0084): sin esta línea el reenvío pintado la manda
    // `null` y el guard la cuenta como cambio — la primera edición de otra celda borraría en silencio la
    // escala de la fila, el mismo defecto que las anclas de arriba cierran para el resto de columnas.
    accessScale: fila.accessScale,
  };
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
  // Normalización (trim + uppercase) y búsqueda delegadas en findByIdInCatalog,
  // única implementación del contrato; comportamiento idéntico al histórico.
  return findByIdInCatalog(items, id);
}

/**
 * Ids del maestro para validar la despensa en la frontera de entrada (spec §7.1). Sale del snapshot cacheado
 * (60 s) de `getFeedMasterSnapshot`: no consulta la base por su cuenta ni crea una segunda caché.
 */
export async function idsDelMaestro(): Promise<ReadonlySet<string>> {
  const { items } = await getFeedMasterSnapshot();
  return new Set(items.map((i) => i.id));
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
