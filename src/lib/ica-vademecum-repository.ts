import { eq } from "drizzle-orm";
import { controlDb } from "@/db/control";
import { icaVademecumItems, epidemiologicalAlerts } from "@/db/schema";
import {
  filterEpidemiologicalAlerts,
  matchIcaDrug,
  type EpidemiologicalAlertItem,
  type IcaVademecumItem,
} from "@/lib/external-sources/wave2-standards-sanitary-ica";
import {
  readDumpStatements,
  executeDumpStatementsGrouped,
  REFERENCE_DUMP_FILES,
} from "@/lib/db/seed-dump";

export interface IcaVademecumSnapshot {
  source: "database" | "database_empty";
  items: IcaVademecumItem[];
  alerts: EpidemiologicalAlertItem[];
  syncedAt: string | null;
}

const CACHE_TTL_MS = 60_000;
let cachedSnapshot: { expiresAt: number; data: IcaVademecumSnapshot } | null = null;

export function invalidateIcaVademecumCache(): void {
  cachedSnapshot = null;
}

function mapRowToItem(row: typeof icaVademecumItems.$inferSelect): IcaVademecumItem {
  return {
    id: row.id,
    commercialName: row.commercialName,
    activeIngredient: row.activeIngredient,
    icaRegistration: row.icaRegistration,
    laboratory: row.laboratory,
    category: row.category as IcaVademecumItem["category"],
    species: Array.isArray(row.speciesJson) ? row.speciesJson : [],
    route: row.route,
    withdrawalDaysMeat: row.withdrawalDaysMeat,
    withdrawalDaysEggs: row.withdrawalDaysEggs,
    contraindicatedInLayingHens: row.contraindicatedInLayingHens,
    notes: row.notes,
  };
}

function mapRowToAlert(row: typeof epidemiologicalAlerts.$inferSelect): EpidemiologicalAlertItem {
  return {
    id: row.id,
    department: row.department,
    disease: row.disease,
    speciesAffected: Array.isArray(row.speciesAffectedJson) ? row.speciesAffectedJson : [],
    riskLevel: row.riskLevel as EpidemiologicalAlertItem["riskLevel"],
    authority: row.authority,
    resolutionRef: row.resolutionRef,
    recommendation: row.recommendation,
    active: row.active,
  };
}

export async function getIcaVademecumSnapshot(options?: {
  bypassCache?: boolean;
}): Promise<IcaVademecumSnapshot> {
  if (!options?.bypassCache && cachedSnapshot && cachedSnapshot.expiresAt > Date.now()) {
    return cachedSnapshot.data;
  }

  const [itemRows, alertRows] = await Promise.all([
    controlDb.select().from(icaVademecumItems).where(eq(icaVademecumItems.status, "published")),
    controlDb.select().from(epidemiologicalAlerts).where(eq(epidemiologicalAlerts.status, "published")),
  ]);

  if (itemRows.length === 0 && alertRows.length === 0) {
    // Vacío explícito: sin fallback silencioso a datos stale. Se cachea igual (60s).
    const empty: IcaVademecumSnapshot = { source: "database_empty", items: [], alerts: [], syncedAt: null };
    cachedSnapshot = { expiresAt: Date.now() + CACHE_TTL_MS, data: empty };
    return empty;
  }

  const latestSync = [...itemRows, ...alertRows]
    .map((r) => r.syncedAt)
    .filter((d): d is Date => Boolean(d))
    .sort((a, b) => (a > b ? -1 : 1))[0];

  const snapshot: IcaVademecumSnapshot = {
    source: "database",
    items: itemRows.map(mapRowToItem),
    alerts: alertRows.map(mapRowToAlert),
    syncedAt: latestSync ? latestSync.toISOString() : null,
  };
  cachedSnapshot = { expiresAt: Date.now() + CACHE_TTL_MS, data: snapshot };
  return snapshot;
}

export async function findIcaDrugByProductAsync(
  productName: string | null | undefined,
  species?: string | null,
): Promise<IcaVademecumItem | null> {
  const { items } = await getIcaVademecumSnapshot();
  return matchIcaDrug(items, productName, species);
}

export async function getEpidemiologicalAlertsAsync(
  department: string | null | undefined,
): Promise<EpidemiologicalAlertItem[]> {
  const { alerts } = await getIcaVademecumSnapshot();
  return filterEpidemiologicalAlerts(alerts, department);
}

export async function syncIcaVademecumFromPayload(payload: {
  items?: IcaVademecumItem[];
  alerts?: EpidemiologicalAlertItem[];
}): Promise<{ itemsUpserted: number; alertsUpserted: number; syncedAt: string }> {
  const itemsInput = Array.isArray(payload.items) ? payload.items : [];
  const alertsInput = Array.isArray(payload.alerts) ? payload.alerts : [];
  const now = new Date();

  await controlDb.transaction(async (tx) => {
    for (const item of itemsInput) {
      const values = {
        id: item.id,
        commercialName: item.commercialName,
        activeIngredient: item.activeIngredient,
        icaRegistration: item.icaRegistration,
        laboratory: item.laboratory,
        category: item.category,
        speciesJson: Array.isArray(item.species) ? item.species : [],
        route: item.route,
        withdrawalDaysMeat: Number(item.withdrawalDaysMeat ?? 0),
        withdrawalDaysEggs: Number(item.withdrawalDaysEggs ?? 0),
        contraindicatedInLayingHens: Boolean(item.contraindicatedInLayingHens),
        notes: item.notes || "",
        status: "published",
        syncedAt: now,
        updatedAt: now,
      };
      await tx
        .insert(icaVademecumItems)
        .values(values)
        .onConflictDoUpdate({ target: icaVademecumItems.id, set: values });
    }

    for (const alert of alertsInput) {
      const values = {
        id: alert.id,
        department: alert.department,
        disease: alert.disease,
        speciesAffectedJson: Array.isArray(alert.speciesAffected) ? alert.speciesAffected : [],
        riskLevel: alert.riskLevel,
        authority: alert.authority,
        resolutionRef: alert.resolutionRef,
        recommendation: alert.recommendation,
        active: Boolean(alert.active),
        status: "published",
        syncedAt: now,
        updatedAt: now,
      };
      await tx
        .insert(epidemiologicalAlerts)
        .values(values)
        .onConflictDoUpdate({ target: epidemiologicalAlerts.id, set: values });
    }
  });

  invalidateIcaVademecumCache();
  return {
    itemsUpserted: itemsInput.length,
    alertsUpserted: alertsInput.length,
    syncedAt: now.toISOString(),
  };
}

export async function seedIcaVademecumIfEmpty(): Promise<{
  seeded: boolean;
  itemsCount: number;
  alertsCount: number;
}> {
  const existing = await controlDb
    .select({ id: icaVademecumItems.id })
    .from(icaVademecumItems)
    .limit(1);
  if (existing.length > 0) {
    return { seeded: false, itemsCount: 0, alertsCount: 0 };
  }

  // Fuente única del seed: dump canónico commiteado (idempotente por ON CONFLICT DO NOTHING).
  const counts = await executeDumpStatementsGrouped(
    readDumpStatements(REFERENCE_DUMP_FILES.icaVademecum),
    controlDb,
  );
  invalidateIcaVademecumCache();
  return {
    seeded: true,
    itemsCount: counts["ica_vademecum_items"] ?? 0,
    alertsCount: counts["epidemiological_alerts"] ?? 0,
  };
}