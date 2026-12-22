// Generado desde el maestro curado en BD (Fase 1, bloque 1.B — Rulings 15-17):
// las tuplas viven en finance-master-map.ts, regenerable con
// `DATABASE_URL=<url> npx tsx scripts/generate-finance-master-map.ts` (junto con
// el dump canónico db/seed/finance-master-canonical.sql). Esta hoja sólo mapea
// filas → RawStandardExpenseEntry y re-exporta los tipos escalares (que viven en
// finance-conventions.ts) por compatibilidad, hasta su borrado en el bloque 1.D.
// Origen histórico: docs/Catalogos/Catalogo Egresos.csv (303 conceptos · 26
// familias); el maestro canónico tiene 289 conceptos · 25 familias (la curaduría
// retiró la familia 22 "Activos / inversión" y sus 14 conceptos de referencia
// cruzada CST-255..CST-268, y renombró la familia 24 a "24 Alimentación").

import type {
  ExpenseDriverType,
  ExpensePriority,
  ExpenseCsvState,
  ExpenseTreatmentType,
} from "./finance-conventions";
import { EXPENSE_MAP_ROWS, type ExpenseMapRow } from "./finance-master-map";

export type {
  ExpenseDriverType,
  ExpensePriority,
  ExpenseCsvState,
  ExpenseTreatmentType,
} from "./finance-conventions";

export interface RawStandardExpenseEntry {
  id: string;
  family: string;
  familyCode: string;
  familyLabel: string;
  concept: string;
  treatment: ExpenseTreatmentType;
  driver: ExpenseDriverType;
  costUnit: string;
  measurementEvidence: string;
  csvState: ExpenseCsvState;
  poultryAllocationPct: number;
  controlNote: string;
  noDuplicateWith: string;
  sourceUrl: string;
  priority: ExpensePriority;
  /**
   * Estado de activación de la fila (presente en el mapa generado y en los items
   * cargados desde BD; el maestro canónico está entero activo). Permite a la UI
   * de Configuración (Ruling 11) marcar LOC inactivos.
   */
  isActive?: boolean;
}

/** Mapea una tupla del mapa generado a la entrada cruda del maestro (orden = ExpenseMapRow). */
function expenseRowToEntry(row: ExpenseMapRow): RawStandardExpenseEntry {
  const [
    id,
    family,
    familyCode,
    familyLabel,
    concept,
    treatment,
    driver,
    costUnit,
    measurementEvidence,
    csvState,
    poultryAllocationPct,
    controlNote,
    noDuplicateWith,
    sourceUrl,
    priority,
    isActive,
  ] = row;
  return {
    id,
    family,
    familyCode,
    familyLabel,
    concept,
    treatment: treatment as ExpenseTreatmentType,
    driver: driver as ExpenseDriverType,
    costUnit,
    measurementEvidence,
    csvState: csvState as ExpenseCsvState,
    poultryAllocationPct,
    controlNote,
    noDuplicateWith,
    sourceUrl,
    priority: priority as ExpensePriority,
    isActive,
  };
}

export const RAW_STANDARD_EXPENSE_CATALOG: ReadonlyArray<RawStandardExpenseEntry> =
  EXPENSE_MAP_ROWS.map(expenseRowToEntry);
