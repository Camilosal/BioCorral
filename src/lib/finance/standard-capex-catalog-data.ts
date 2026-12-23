// Generado desde el maestro curado en BD (Fase 1, bloque 1.B — Rulings 15-17):
// las tuplas viven en finance-master-map.ts, regenerable con
// `DATABASE_URL=<url> npx tsx scripts/generate-finance-master-map.ts` (junto con
// el dump canónico db/seed/finance-master-canonical.sql). Esta hoja sólo mapea
// filas → RawStandardCapexEntry y re-exporta los tipos escalares (que viven en
// finance-conventions.ts) por compatibilidad, hasta su borrado en el bloque 1.D.
// Origen histórico: docs/Catalogos/Catalogo Capex - Inversiones.csv
// (242 conceptos · 21 familias · 20 subfamilias — sin cambio en la curaduría).

import type {
  CapexClassificationType,
  CapexDestinationType,
  CapexCsvState,
  CapexPriority,
} from "./finance-conventions";
import type { RawStandardCapexEntry } from "./standard-capex-catalog";
import { CAPEX_MAP_ROWS, type CapexMapRow } from "./finance-master-map";

export type {
  CapexClassificationType,
  CapexDestinationType,
  CapexCsvState,
  CapexPriority,
} from "./finance-conventions";

/** Mapea una tupla del mapa generado a la entrada cruda del maestro (orden = CapexMapRow). */
function capexRowToEntry(row: CapexMapRow): RawStandardCapexEntry {
  const [
    id,
    family,
    familyCode,
    familyLabel,
    subfamily,
    concept,
    classification,
    destination,
    unit,
    suggestedLifeMonths,
    suggestedResidualRate,
    driver,
    priority,
    csvState,
    classificationNote,
    sourceUrl,
    noDuplicateWith,
    evidence,
    priceHint,
    isActive,
  ] = row;
  return {
    id,
    family,
    familyCode,
    familyLabel,
    subfamily,
    concept,
    classification: classification as CapexClassificationType,
    destination: destination as CapexDestinationType,
    unit,
    suggestedLifeMonths,
    suggestedResidualRate,
    driver,
    priority: priority as CapexPriority,
    csvState: csvState as CapexCsvState,
    classificationNote,
    sourceUrl,
    noDuplicateWith,
    evidence,
    priceHint,
    isActive,
  };
}

export const RAW_STANDARD_CAPEX_CATALOG: readonly RawStandardCapexEntry[] =
  CAPEX_MAP_ROWS.map(capexRowToEntry);
