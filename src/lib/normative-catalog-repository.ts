import { eq } from "drizzle-orm";
import { controlDb } from "@/db/control";
import { normativeCatalogItems } from "@/db/schema";
import {
  NORMATIVE_CATALOG_VERSION,
  buildNormativeCatalogMeta,
  type NormativeCatalogItem,
  type NormativeCatalogMeta,
} from "@/lib/normative-catalog";
import {
  readDumpStatements,
  executeDumpStatementsGrouped,
  REFERENCE_DUMP_FILES,
} from "@/lib/db/seed-dump";

export interface NormativeCatalogSnapshot {
  source: "database" | "database_empty";
  items: NormativeCatalogItem[];
  syncedAt: string | null;
}

const CACHE_TTL_MS = 60_000;
let cachedSnapshot: { expiresAt: number; data: NormativeCatalogSnapshot } | null = null;

export function invalidateNormativeCatalogCache(): void {
  cachedSnapshot = null;
}

function mapRowToItem(row: typeof normativeCatalogItems.$inferSelect): NormativeCatalogItem {
  return {
    id: row.id,
    code: row.code,
    kind: row.kind as NormativeCatalogItem["kind"],
    kindLabel: row.kindLabel,
    legalBinding: row.legalBinding as NormativeCatalogItem["legalBinding"],
    authority: row.authority,
    jurisdiction: row.jurisdiction,
    title: row.title,
    version: row.version,
    applicableScope: row.applicableScope,
    publishedAt: row.publishedAt,
    effectiveFrom: row.effectiveFrom,
    lastVerifiedAt: row.lastVerifiedAt,
    verifiedBy: row.verifiedBy,
    verificationStatus: row.verificationStatus as NormativeCatalogItem["verificationStatus"],
    verificationNote: row.verificationNote ?? undefined,
    sourceKind: row.sourceKind as NormativeCatalogItem["sourceKind"],
    updateFrequencyLabel: row.updateFrequencyLabel,
    species: Array.isArray(row.speciesJson) ? row.speciesJson : [],
    module: row.module,
    moduleLabel: row.moduleLabel,
    appRoute: row.appRoute,
    appRouteLabel: row.appRouteLabel,
    sourceUrl: row.sourceUrl,
    sourceLabel: row.sourceLabel,
    summary: row.summary,
    keyReferences: Array.isArray(row.keyReferencesJson) ? row.keyReferencesJson : [],
    complianceChecklist: Array.isArray(row.complianceChecklistJson) ? row.complianceChecklistJson : [],
    ginaPrompts: Array.isArray(row.ginaPromptsJson) ? row.ginaPromptsJson : [],
  };
}

export async function getNormativeCatalogSnapshot(options?: {
  bypassCache?: boolean;
}): Promise<NormativeCatalogSnapshot> {
  // Guard de fase de build: el prerender estático de /bitacora/[slug] corre
  // `next build` sin CONTROL_DATABASE_URL (y sin la tabla normativa en prod,
  // que nace con la migración 0049 aplicada post-build). Devolvemos el vacío
  // explícito de la doctrina DB-only —sin fallback stale— sin tocar la BD.
  // En runtime NEXT_PHASE no está definido: el comportamiento no cambia.
  if (process.env.NEXT_PHASE === "phase-production-build") {
    return { source: "database_empty", items: [], syncedAt: null };
  }

  if (!options?.bypassCache && cachedSnapshot && cachedSnapshot.expiresAt > Date.now()) {
    return cachedSnapshot.data;
  }

  const rows = await controlDb
    .select()
    .from(normativeCatalogItems)
    .where(eq(normativeCatalogItems.status, "published"));

  if (rows.length === 0) {
    // Vacío explícito: sin fallback silencioso a datos stale. Se cachea igual (60s).
    const empty: NormativeCatalogSnapshot = { source: "database_empty", items: [], syncedAt: null };
    cachedSnapshot = { expiresAt: Date.now() + CACHE_TTL_MS, data: empty };
    return empty;
  }

  const latestSync = rows
    .map((r) => r.syncedAt)
    .filter((d): d is Date => Boolean(d))
    .sort((a, b) => (a > b ? -1 : 1))[0];

  const snapshot: NormativeCatalogSnapshot = {
    source: "database",
    items: rows.map(mapRowToItem),
    syncedAt: latestSync ? latestSync.toISOString() : null,
  };
  cachedSnapshot = { expiresAt: Date.now() + CACHE_TTL_MS, data: snapshot };
  return snapshot;
}

export async function getNormativeCatalogMetaAsync(
  lastSyncIso?: string | null,
  customItems: NormativeCatalogItem[] = [],
  lastSourceCheckedIso?: string | null,
): Promise<NormativeCatalogMeta> {
  const snapshot = await getNormativeCatalogSnapshot();
  return buildNormativeCatalogMeta(snapshot.items, customItems, {
    // La versión del pack semilla siempre referencia la constante TS; los ítems trae su propia version en BD.
    version: NORMATIVE_CATALOG_VERSION,
    lastSyncIso: lastSyncIso ?? snapshot.syncedAt,
    lastSourceCheckedIso,
  });
}

export async function syncNormativeCatalogFromPayload(payload: {
  items?: NormativeCatalogItem[];
}): Promise<{ itemsUpserted: number; syncedAt: string }> {
  const itemsInput = Array.isArray(payload.items) ? payload.items : [];
  const now = new Date();

  await controlDb.transaction(async (tx) => {
    for (const item of itemsInput) {
      const values = {
        id: item.id,
        code: item.code,
        kind: item.kind,
        kindLabel: item.kindLabel,
        legalBinding: item.legalBinding,
        authority: item.authority,
        jurisdiction: item.jurisdiction,
        title: item.title,
        version: item.version,
        applicableScope: item.applicableScope,
        publishedAt: item.publishedAt ?? null,
        effectiveFrom: item.effectiveFrom ?? null,
        lastVerifiedAt: item.lastVerifiedAt ?? null,
        verifiedBy: item.verifiedBy ?? null,
        verificationStatus: item.verificationStatus ?? "pendiente",
        verificationNote: item.verificationNote ?? null,
        sourceKind: item.sourceKind,
        updateFrequencyLabel: item.updateFrequencyLabel,
        speciesJson: Array.isArray(item.species) ? item.species : [],
        module: item.module,
        moduleLabel: item.moduleLabel,
        appRoute: item.appRoute,
        appRouteLabel: item.appRouteLabel,
        sourceUrl: item.sourceUrl,
        sourceLabel: item.sourceLabel,
        summary: item.summary,
        keyReferencesJson: Array.isArray(item.keyReferences) ? item.keyReferences : [],
        complianceChecklistJson: Array.isArray(item.complianceChecklist) ? item.complianceChecklist : [],
        ginaPromptsJson: Array.isArray(item.ginaPrompts) ? item.ginaPrompts : [],
        isMaster: true,
        status: "published",
        syncedAt: now,
        updatedAt: now,
      };
      await tx
        .insert(normativeCatalogItems)
        .values(values)
        .onConflictDoUpdate({ target: normativeCatalogItems.id, set: values });
    }
  });

  invalidateNormativeCatalogCache();
  return {
    itemsUpserted: itemsInput.length,
    syncedAt: now.toISOString(),
  };
}

export async function seedNormativeCatalogIfEmpty(): Promise<{
  seeded: boolean;
  itemsCount: number;
}> {
  const existing = await controlDb
    .select({ id: normativeCatalogItems.id })
    .from(normativeCatalogItems)
    .limit(1);

  if (existing.length > 0) {
    return { seeded: false, itemsCount: 0 };
  }

  // Fuente única del seed: dump canónico commiteado (idempotente por ON CONFLICT DO NOTHING).
  const counts = await executeDumpStatementsGrouped(
    readDumpStatements(REFERENCE_DUMP_FILES.normativeCatalog),
    controlDb,
  );
  invalidateNormativeCatalogCache();
  return {
    seeded: true,
    itemsCount: counts["normative_catalog_items"] ?? 0,
  };
}