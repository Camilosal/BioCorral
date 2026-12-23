import "server-only";
import { and, eq, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { budgetItems, costAllocations, farmAssets, financeCapexItems, financeConceptFamilies, financeConcepts, purchaseProducts, transactions } from "@/db/schema";
import { getCurrentFarmId } from "@/db/tenant-context";
import {
  buildExpenseFamilies,
  buildExpenseItem,
  resolveExpenseClassificationFrom,
  type ExpenseCsvState,
  type ExpenseDriverType,
  type ExpensePriority,
  type ExpenseTreatmentType,
  type RawStandardExpenseEntry,
  type StandardExpenseFamilyMeta,
  type StandardExpenseItem,
} from "./standard-expense-catalog";
import {
  buildCapexFamilies,
  buildCapexItem,
  buildCapexSubfamilies,
  resolveCapexClassificationFrom,
  type CapexClassificationType,
  type CapexCsvState,
  type CapexDestinationType,
  type CapexPriority,
  type RawStandardCapexEntry,
  type StandardCapexFamilyMeta,
  type StandardCapexItem,
  type StandardCapexSubfamilyMeta,
} from "./standard-capex-catalog";
import { loadConceptCustomizations } from "./concept-customizations-db";
import { applyConceptCustomizations } from "./concept-customizations";
import {
  getFinanceCapexSnapshot,
  getFinanceExpenseSnapshot,
  invalidateFinanceCatalogCache,
} from "./finance-catalog-snapshot";

export { seedFinanceMasters, type SeedSummary } from "../../../scripts/seed-finance-masters";

export type ConceptKind = "egresos" | "capex";

// ─── Mappers fila → entrada cruda del maestro (los builders derivan todo lo demás) ───

function rowToRawExpense(row: typeof financeConcepts.$inferSelect): RawStandardExpenseEntry {
  return {
    id: row.code,
    family: row.family,
    familyCode: row.familyCode,
    familyLabel: row.familyLabel,
    concept: row.name,
    treatment: row.treatment as ExpenseTreatmentType,
    driver: row.driver as ExpenseDriverType,
    costUnit: row.costUnit,
    measurementEvidence: row.measurementEvidence,
    csvState: row.csvState as ExpenseCsvState,
    poultryAllocationPct: Number(row.poultryAllocationPct),
    controlNote: row.controlNote,
    noDuplicateWith: row.noDuplicateWith,
    sourceUrl: row.sourceUrl,
    priority: row.priority as ExpensePriority,
    isActive: row.isActive,
  };
}

function rowToRawCapex(row: typeof financeCapexItems.$inferSelect): RawStandardCapexEntry {
  return {
    id: row.code,
    family: row.family,
    familyCode: row.familyCode,
    familyLabel: row.familyLabel,
    subfamily: row.subfamily,
    concept: row.name,
    classification: row.classification as CapexClassificationType,
    destination: row.destination as CapexDestinationType,
    unit: row.unit,
    suggestedLifeMonths: row.suggestedLifeMonths,
    suggestedResidualRate: Number(row.suggestedResidualRate),
    driver: row.driver,
    priority: row.priority as CapexPriority,
    csvState: row.csvState as CapexCsvState,
    classificationNote: row.classificationNote,
    sourceUrl: row.sourceUrl,
    noDuplicateWith: row.noDuplicateWith,
    evidence: row.evidence,
    priceHint: row.priceHint,
    isActive: row.isActive,
  };
}

/** Orden del catálogo: maestro primero (farm_id NULL), luego sortOrder y, a igualdad, código. */
function compareCatalogRows(a: { farmId: string | null; sortOrder: number; code: string }, b: { farmId: string | null; sortOrder: number; code: string }): number {
  return (a.farmId === null ? 0 : 1) - (b.farmId === null ? 0 : 1)
    || a.sortOrder - b.sortOrder
    || a.code.localeCompare(b.code, "es");
}

// ─── Familias desde DB (Ruling 21, Fase 1 bloque 1.C) ───

/**
 * Filas de familia de BD (maestro `farm_id IS NULL` + propias `T##` de la granja)
 * indexadas por code; las filas del tenant ganan sobre el maestro (mismo criterio
 * que `findConceptByCode`). Las familias gobiernan BANDERAS Y DEFAULTS:
 * `isOpex`/`isNonFeedExpense` (egresos) y `defaultTreatment`/`defaultDriver`,
 * `defaultClassification`/`defaultDestination` (capex). Nombres, label y estructura
 * siguen derivándose de los conceptos (son la llave de unión con las categorías de
 * transacciones). Reconcilia la divergencia fam-24: la BD curada tiene
 * `is_opex=true` en "24 Alimentación", mientras `buildExpenseFamilies` deriva
 * `false` (ALIMENTO ∉ OPEX_TREATMENTS).
 */
async function loadFamilyRowsByCode(
  kind: ConceptKind,
  farmId: string,
): Promise<Map<string, typeof financeConceptFamilies.$inferSelect>> {
  const rows = await db
    .select()
    .from(financeConceptFamilies)
    .where(and(
      eq(financeConceptFamilies.kind, kind),
      or(isNull(financeConceptFamilies.farmId), eq(financeConceptFamilies.farmId, farmId)),
    ));
  const byCode = new Map<string, (typeof rows)[number]>();
  for (const row of rows.sort((a, b) => (a.farmId === null ? 0 : 1) - (b.farmId === null ? 0 : 1))) {
    byCode.set(row.code, row);
  }
  return byCode;
}

// ─── Loaders de catálogo (maestro + LOC de la granja) ───

export interface LoadCatalogOptions {
  /**
   * Incluye conceptos INACTIVOS: maestros globales desactivados (`farm_id IS NULL`)
   * y LOC inactivos de la granja. La desactivación debe bloquear la selección
   * NUEVA, nunca la resolución de historia (mismo criterio que
   * `assertConceptCodeAllowed`: "la historia sigue siendo válida").
   * - `false` (default): universo activo — selectores, pickers y enums de selección.
   * - `true`: universo de historia — clasificación, analytics, exports y alignment.
   */
  includeInactive?: boolean;
}

export async function loadExpenseCatalog(
  farmId: string = getCurrentFarmId(),
  options: LoadCatalogOptions = {},
): Promise<{ items: StandardExpenseItem[]; families: StandardExpenseFamilyMeta[] }> {
  const rows = await db
    .select()
    .from(financeConcepts)
    .where(
      options.includeInactive
        ? or(isNull(financeConcepts.farmId), eq(financeConcepts.farmId, farmId))
        : and(
            eq(financeConcepts.isActive, true),
            or(isNull(financeConcepts.farmId), eq(financeConcepts.farmId, farmId)),
          ),
    );
  rows.sort(compareCatalogRows);
  const customizations = await loadConceptCustomizations("egresos");
  const items = applyConceptCustomizations(
    rows.map((row) => buildExpenseItem(rowToRawExpense(row))),
    customizations,
  );
  const familyRows = await loadFamilyRowsByCode("egresos", farmId);
  const families = buildExpenseFamilies(items).map((fam) => {
    const row = familyRows.get(fam.code);
    if (!row) return fam;
    return {
      ...fam,
      isOpex: row.isOpex,
      isNonFeedExpense: row.isNonFeedExpense,
      isQuickCapture: row.isQuickCapture,
      defaultTreatment: (row.defaultTreatment as ExpenseTreatmentType | null) ?? fam.defaultTreatment,
      defaultDriver: (row.defaultDriver as ExpenseDriverType | null) ?? fam.defaultDriver,
    };
  });
  return { items, families };
}

export async function loadCapexCatalog(
  farmId: string = getCurrentFarmId(),
  options: LoadCatalogOptions = {},
): Promise<{ items: StandardCapexItem[]; families: StandardCapexFamilyMeta[]; subfamilies: StandardCapexSubfamilyMeta[] }> {
  const rows = await db
    .select()
    .from(financeCapexItems)
    .where(
      options.includeInactive
        ? or(isNull(financeCapexItems.farmId), eq(financeCapexItems.farmId, farmId))
        : and(
            eq(financeCapexItems.isActive, true),
            or(isNull(financeCapexItems.farmId), eq(financeCapexItems.farmId, farmId)),
          ),
    );
  rows.sort(compareCatalogRows);
  const customizations = await loadConceptCustomizations("capex");
  const items = applyConceptCustomizations(
    rows.map((row) => buildCapexItem(rowToRawCapex(row))),
    customizations,
  );
  const familyRows = await loadFamilyRowsByCode("capex", farmId);
  const families = buildCapexFamilies(items).map((fam) => {
    const row = familyRows.get(fam.code);
    if (!row) return fam;
    return {
      ...fam,
      defaultClassification: (row.defaultClassification as CapexClassificationType | null) ?? fam.defaultClassification,
      defaultDestination: (row.defaultDestination as CapexDestinationType | null) ?? fam.defaultDestination,
    };
  });
  return { items, families, subfamilies: buildCapexSubfamilies(items) };
}

// ─── Lookup por código ───

export async function findConceptByCode(
  farmId: string,
  code: string,
  kind: ConceptKind,
): Promise<{ name: string; isActive: boolean } | null> {
  if (kind === "egresos") {
    const rows = await db
      .select({ name: financeConcepts.name, isActive: financeConcepts.isActive })
      .from(financeConcepts)
      .where(and(
        eq(financeConcepts.code, code),
        or(isNull(financeConcepts.farmId), eq(financeConcepts.farmId, farmId)),
      ))
      .orderBy(sql`${financeConcepts.farmId} IS NULL`) // la fila del tenant gana sobre el maestro
      .limit(1);
    return rows[0] ?? null;
  }
  const rows = await db
    .select({ name: financeCapexItems.name, isActive: financeCapexItems.isActive })
    .from(financeCapexItems)
    .where(and(
      eq(financeCapexItems.code, code),
      or(isNull(financeCapexItems.farmId), eq(financeCapexItems.farmId, farmId)),
    ))
    .orderBy(sql`${financeCapexItems.farmId} IS NULL`)
    .limit(1);
  return rows[0] ?? null;
}

// ─── Clasificación DB-aware (misma heurística pura, datos de BD: maestro + LOC) ───

/**
 * Clasifica un egreso contra el snapshot del catálogo en BD (maestro global + LOC de la
 * granja, INCLUYENDO inactivos: la desactivación no invalida la historia de códigos
 * ya escritos). Se consume el snapshot, no el loader crudo: por fila el loader eran 3
 * consultas, y el caché por granja las reduce a una lectura cada 60 s (más el índice
 * memoizado del WeakMap). Los mutadores invalidan la clave de la granja al escribir.
 * El ciclo de imports con `finance-catalog-snapshot` es inocuo: solo referencias
 * resueltas en tiempo de llamada.
 */
export async function resolveExpenseClassificationFromDb(
  input: Parameters<typeof resolveExpenseClassificationFrom>[0],
  farmId: string = getCurrentFarmId(),
) {
  const snapshot = await getFinanceExpenseSnapshot({ farmId, includeInactive: true });
  return resolveExpenseClassificationFrom(input, snapshot);
}

/**
 * Clasifica un activo CAPEX contra el snapshot del catálogo en BD (maestro global + LOC
 * de la granja, INCLUYENDO inactivos: la desactivación no invalida la historia de códigos
 * ya escritos). Mismo criterio de caché que su equivalente de egresos.
 */
export async function resolveCapexClassificationFromDb(
  input: Parameters<typeof resolveCapexClassificationFrom>[0],
  farmId: string = getCurrentFarmId(),
) {
  const snapshot = await getFinanceCapexSnapshot({ farmId, includeInactive: true });
  return resolveCapexClassificationFrom(input, snapshot);
}

// ─── Validación de códigos de concepto en escrituras ───

/**
 * Valida que un código de concepto escrito en una transacción/activo/presupuesto
 * exista en el maestro (fila activa o inactiva — la historia sigue siendo válida)
 * o sea un LOC propio de la granja activa. Códigos null/vacíos se permiten (la
 * columna queda sin código). Un LOC de OTRA granja no existe para esta granja:
 * `findConceptByCode` solo casa maestro (farm_id NULL) o LOC del tenant.
 */
export async function assertConceptCodeAllowed(
  farmId: string,
  code: string | null | undefined,
  kind: ConceptKind,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const trimmed = typeof code === "string" ? code.trim() : "";
  if (!trimmed) return { ok: true };
  const row = await findConceptByCode(farmId, trimmed, kind);
  if (row) return { ok: true };
  const catalogLabel = kind === "egresos" ? "egresos" : "capex";
  return {
    ok: false,
    error: `El código ${trimmed} no existe en el catálogo de ${catalogLabel} (maestro global o conceptos propios de esta granja)`,
  };
}

// ─── Numeración LOC-### por granja y tipo (los inactivos siguen ocupando su número) ───

export async function nextLocalConceptCode(farmId: string, kind: ConceptKind): Promise<string> {
  if (kind === "egresos") {
    const rows = await db
      .select({ code: financeConcepts.code })
      .from(financeConcepts)
      .where(and(eq(financeConcepts.farmId, farmId), sql`${financeConcepts.code} LIKE 'LOC-%'`))
      .orderBy(sql`CAST(SUBSTRING(${financeConcepts.code} FROM 5) AS INTEGER) DESC`)
      .limit(1);
    const current = rows[0] ? Number(rows[0].code.slice(4)) : 0;
    return `LOC-${String(current + 1).padStart(3, "0")}`;
  }
  const rows = await db
    .select({ code: financeCapexItems.code })
    .from(financeCapexItems)
    .where(and(eq(financeCapexItems.farmId, farmId), sql`${financeCapexItems.code} LIKE 'LOC-%'`))
    .orderBy(sql`CAST(SUBSTRING(${financeCapexItems.code} FROM 5) AS INTEGER) DESC`)
    .limit(1);
  const current = rows[0] ? Number(rows[0].code.slice(4)) : 0;
  return `LOC-${String(current + 1).padStart(3, "0")}`;
}

// ─── Uso del concepto (para bloquear borrados con historia) ───

/**
 * Cuenta TODAS las historias del código en la granja (D2: un concepto con historia
 * nunca se borra). Egresos: transactions.expense_catalog_id, budget_items,
 * cost_allocations (prorrateos) y purchase_products (productos frecuentes de compra).
 * Capex: farm_assets.capex_catalog_id y transactions.capex_catalog_id (compras cash
 * de activos). Los cuatro orígenes persisten códigos ampliados por mig 0052/0053.
 */
export async function countConceptUsage(farmId: string, code: string, kind: ConceptKind): Promise<number> {
  if (kind === "egresos") {
    const [txRows, budgetRows, allocRows, purchaseRows] = await Promise.all([
      db.select({ n: sql<number>`count(*)::int` }).from(transactions)
        .where(and(eq(transactions.farmId, farmId), eq(transactions.expenseCatalogId, code))),
      db.select({ n: sql<number>`count(*)::int` }).from(budgetItems)
        .where(and(eq(budgetItems.farmId, farmId), eq(budgetItems.expenseCatalogId, code))),
      db.select({ n: sql<number>`count(*)::int` }).from(costAllocations)
        .where(and(eq(costAllocations.farmId, farmId), eq(costAllocations.expenseCatalogId, code))),
      db.select({ n: sql<number>`count(*)::int` }).from(purchaseProducts)
        .where(and(eq(purchaseProducts.farmId, farmId), eq(purchaseProducts.expenseCatalogId, code))),
    ]);
    return Number(txRows[0]?.n ?? 0) + Number(budgetRows[0]?.n ?? 0)
      + Number(allocRows[0]?.n ?? 0) + Number(purchaseRows[0]?.n ?? 0);
  }
  const [assetRows, txRows] = await Promise.all([
    db.select({ n: sql<number>`count(*)::int` }).from(farmAssets)
      .where(and(eq(farmAssets.farmId, farmId), eq(farmAssets.capexCatalogId, code))),
    db.select({ n: sql<number>`count(*)::int` }).from(transactions)
      .where(and(eq(transactions.farmId, farmId), eq(transactions.capexCatalogId, code))),
  ]);
  return Number(assetRows[0]?.n ?? 0) + Number(txRows[0]?.n ?? 0);
}

// ─── Mutaciones de conceptos propios (LOC) de la granja ───

export interface CreateExpenseConceptInput {
  name: string;
  family: string;
  familyCode?: string;
  familyLabel?: string;
  treatment: ExpenseTreatmentType;
  driver: ExpenseDriverType;
  costUnit?: string;
  measurementEvidence?: string;
  controlNote?: string;
  noDuplicateWith?: string;
  sourceUrl?: string;
  priority?: ExpensePriority;
  poultryAllocationPct?: number;
  isActive?: boolean;
}

export interface CreateCapexConceptInput {
  name: string;
  family: string;
  familyCode?: string;
  familyLabel?: string;
  subfamily?: string;
  classification: CapexClassificationType;
  destination?: CapexDestinationType;
  unit?: string;
  suggestedLifeMonths?: number;
  suggestedResidualRate?: number;
  driver?: string;
  priority?: CapexPriority;
  classificationNote?: string;
  sourceUrl?: string;
  noDuplicateWith?: string;
  evidence?: string;
  priceHint?: string;
  isActive?: boolean;
}

export interface UpdateExpenseConceptPatch {
  name?: string;
  family?: string;
  familyCode?: string;
  familyLabel?: string;
  treatment?: ExpenseTreatmentType;
  driver?: ExpenseDriverType;
  costUnit?: string;
  measurementEvidence?: string;
  controlNote?: string;
  noDuplicateWith?: string;
  sourceUrl?: string;
  priority?: ExpensePriority;
  poultryAllocationPct?: number;
  isActive?: boolean;
}

export interface UpdateCapexConceptPatch {
  name?: string;
  family?: string;
  familyCode?: string;
  familyLabel?: string;
  subfamily?: string;
  classification?: CapexClassificationType;
  destination?: CapexDestinationType;
  unit?: string;
  suggestedLifeMonths?: number;
  suggestedResidualRate?: number;
  driver?: string;
  priority?: CapexPriority;
  classificationNote?: string;
  sourceUrl?: string;
  noDuplicateWith?: string;
  evidence?: string;
  priceHint?: string;
  isActive?: boolean;
}

function defined<T extends Record<string, unknown>>(obj: T): Partial<T> {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as Partial<T>;
}

export async function createLocalConcept(
  farmId: string,
  kind: "egresos",
  input: CreateExpenseConceptInput,
): Promise<string>;
export async function createLocalConcept(
  farmId: string,
  kind: "capex",
  input: CreateCapexConceptInput,
): Promise<string>;
export async function createLocalConcept(
  farmId: string,
  kind: ConceptKind,
  input: CreateExpenseConceptInput | CreateCapexConceptInput,
): Promise<string> {
  const code = await nextLocalConceptCode(farmId, kind);
  if (kind === "egresos") {
    const typed = input as CreateExpenseConceptInput;
    await db.insert(financeConcepts).values({
      farmId,
      code,
      name: typed.name,
      family: typed.family,
      familyCode: typed.familyCode ?? "",
      familyLabel: typed.familyLabel ?? "",
      treatment: typed.treatment,
      driver: typed.driver,
      costUnit: typed.costUnit ?? "",
      measurementEvidence: typed.measurementEvidence ?? "",
      // Ruling 17: los conceptos nacen sin banderas de migración (csv_state vacío).
      csvState: "",
      poultryAllocationPct: String(typed.poultryAllocationPct ?? 100),
      controlNote: typed.controlNote ?? "",
      noDuplicateWith: typed.noDuplicateWith ?? "",
      sourceUrl: typed.sourceUrl ?? "",
      priority: typed.priority ?? "P2",
      isActive: typed.isActive ?? true,
      sortOrder: 0,
    });
  } else {
    const typed = input as CreateCapexConceptInput;
    await db.insert(financeCapexItems).values({
      farmId,
      code,
      name: typed.name,
      family: typed.family,
      familyCode: typed.familyCode ?? "",
      familyLabel: typed.familyLabel ?? "",
      subfamily: typed.subfamily ?? "",
      classification: typed.classification,
      destination: typed.destination ?? "",
      unit: typed.unit ?? "",
      suggestedLifeMonths: typed.suggestedLifeMonths ?? 0,
      suggestedResidualRate: String(typed.suggestedResidualRate ?? 0),
      driver: typed.driver ?? "",
      priority: typed.priority ?? "P2",
      // Ruling 17: los conceptos nacen sin banderas de migración (csv_state vacío).
      csvState: "",
      classificationNote: typed.classificationNote ?? "",
      sourceUrl: typed.sourceUrl ?? "",
      noDuplicateWith: typed.noDuplicateWith ?? "",
      evidence: typed.evidence ?? "",
      priceHint: typed.priceHint ?? "",
      isActive: typed.isActive ?? true,
      sortOrder: 0,
    });
  }
  // El snapshot tiene TTL: sin esto, la app seguiría ofreciendo el catálogo viejo hasta
  // 60 s después de que el usuario creó o desactivó un concepto propio.
  invalidateFinanceCatalogCache(farmId);
  return code;
}

export async function updateLocalConcept(
  farmId: string,
  kind: "egresos",
  code: string,
  patch: UpdateExpenseConceptPatch,
): Promise<void>;
export async function updateLocalConcept(
  farmId: string,
  kind: "capex",
  code: string,
  patch: UpdateCapexConceptPatch,
): Promise<void>;
export async function updateLocalConcept(
  farmId: string,
  kind: ConceptKind,
  code: string,
  patch: UpdateExpenseConceptPatch | UpdateCapexConceptPatch,
): Promise<void> {
  if (kind === "egresos") {
    const typed = patch as UpdateExpenseConceptPatch;
    const values = defined({
      name: typed.name,
      family: typed.family,
      familyCode: typed.familyCode,
      familyLabel: typed.familyLabel,
      treatment: typed.treatment,
      driver: typed.driver,
      costUnit: typed.costUnit,
      measurementEvidence: typed.measurementEvidence,
      controlNote: typed.controlNote,
      noDuplicateWith: typed.noDuplicateWith,
      sourceUrl: typed.sourceUrl,
      priority: typed.priority,
      poultryAllocationPct: typed.poultryAllocationPct !== undefined ? String(typed.poultryAllocationPct) : undefined,
      isActive: typed.isActive,
      updatedAt: new Date(),
    });
    const updated = await db.update(financeConcepts)
      .set(values as Partial<typeof financeConcepts.$inferInsert>)
      .where(and(eq(financeConcepts.farmId, farmId), eq(financeConcepts.code, code)))
      .returning({ code: financeConcepts.code });
    if (!updated.length) throw new Error("Concepto no encontrado");
  } else {
    const typed = patch as UpdateCapexConceptPatch;
    const values = defined({
      name: typed.name,
      family: typed.family,
      familyCode: typed.familyCode,
      familyLabel: typed.familyLabel,
      subfamily: typed.subfamily,
      classification: typed.classification,
      destination: typed.destination,
      unit: typed.unit,
      suggestedLifeMonths: typed.suggestedLifeMonths,
      suggestedResidualRate: typed.suggestedResidualRate !== undefined ? String(typed.suggestedResidualRate) : undefined,
      driver: typed.driver,
      priority: typed.priority,
      classificationNote: typed.classificationNote,
      sourceUrl: typed.sourceUrl,
      noDuplicateWith: typed.noDuplicateWith,
      evidence: typed.evidence,
      priceHint: typed.priceHint,
      isActive: typed.isActive,
      updatedAt: new Date(),
    });
    const updated = await db.update(financeCapexItems)
      .set(values as Partial<typeof financeCapexItems.$inferInsert>)
      .where(and(eq(financeCapexItems.farmId, farmId), eq(financeCapexItems.code, code)))
      .returning({ code: financeCapexItems.code });
    if (!updated.length) throw new Error("Concepto no encontrado");
  }
  // El snapshot tiene TTL: sin esto, la app seguiría ofreciendo el catálogo viejo hasta
  // 60 s después de que el usuario creó o desactivó un concepto propio.
  invalidateFinanceCatalogCache(farmId);
}

/**
 * Borra un concepto propio (LOC). Rechaza borrar conceptos con historia
 * (la API de tenant traduce este error a 409). Nunca toca filas maestro:
 * el filtro `farm_id = farmId` garantiza que solo se borran LOC de la granja.
 */
export async function deleteLocalConcept(farmId: string, kind: ConceptKind, code: string): Promise<void> {
  if (code.startsWith("LOC-")) {
    const usage = await countConceptUsage(farmId, code, kind);
    if (usage > 0) {
      throw new Error(`El concepto ${code} tiene ${usage} uso(s) registrados y no puede eliminarse`);
    }
  }
  if (kind === "egresos") {
    const deleted = await db.delete(financeConcepts)
      .where(and(eq(financeConcepts.farmId, farmId), eq(financeConcepts.code, code)))
      .returning({ code: financeConcepts.code });
    if (!deleted.length) throw new Error("Concepto no encontrado");
  } else {
    const deleted = await db.delete(financeCapexItems)
      .where(and(eq(financeCapexItems.farmId, farmId), eq(financeCapexItems.code, code)))
      .returning({ code: financeCapexItems.code });
    if (!deleted.length) throw new Error("Concepto no encontrado");
  }
  // El snapshot tiene TTL: sin esto, la app seguiría ofreciendo el catálogo viejo hasta
  // 60 s después de que el usuario creó o desactivó un concepto propio.
  invalidateFinanceCatalogCache(farmId);
}