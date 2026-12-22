/**
 * Repositorio del maestro global de alimentos (tabla de control
 * feed_master_items, sin farm_id — dato de referencia global como ICA /
 * normativa / DIVIPOLA). Fuente única del seed: dump canónico commiteado
 * db/seed/feed-master-canonical.sql (generado desde la BD curada con
 * scripts/generate-reference-catalog-dumps.ts).
 *
 * Versión B2: solo la siembra idempotente desde el dump. El snapshot async con
 * caché y el mapeo numeric→number llegan con el plan maestro-alimentos (B3/B4).
 */
import { controlDb } from "@/db/control";
import { feedMasterItems } from "@/db/schema";
import {
  executeDumpStatementsGrouped,
  readDumpStatements,
  REFERENCE_DUMP_FILES,
} from "@/lib/db/seed-dump";

export async function seedFeedMasterIfEmpty(): Promise<{
  seeded: boolean;
  count: number;
}> {
  const existing = await controlDb
    .select({ id: feedMasterItems.id })
    .from(feedMasterItems)
    .limit(1);
  if (existing.length > 0) {
    return { seeded: false, count: 0 };
  }

  const counts = await executeDumpStatementsGrouped(
    readDumpStatements(REFERENCE_DUMP_FILES.feedMaster),
    controlDb,
  );
  return { seeded: true, count: counts["feed_master_items"] ?? 0 };
}
