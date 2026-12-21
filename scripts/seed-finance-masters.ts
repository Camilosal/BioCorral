import { sql } from "drizzle-orm";
import { db } from "@/db";
import { financeConceptFamilies, financeConcepts, financeCapexItems } from "@/db/schema";
import { RAW_STANDARD_EXPENSE_CATALOG } from "@/lib/finance/standard-expense-catalog-data";
import { RAW_STANDARD_CAPEX_CATALOG } from "@/lib/finance/standard-capex-catalog-data";
import { STANDARD_EXPENSE_FAMILIES } from "@/lib/finance/standard-expense-catalog";
import { STANDARD_CAPEX_FAMILIES } from "@/lib/finance/standard-capex-catalog";

export interface SeedSummary {
  expenses: number;
  capex: number;
  families: number;
}

/** Vuelca el maestro hardcodeado a BD como filas farm_id NULL. Idempotente por código. */
export async function seedFinanceMasters(
  executor: Pick<typeof db, "insert" | "select" | "execute"> = db,
): Promise<SeedSummary> {
  const existingExpenses = await executor
    .select({ code: financeConcepts.code })
    .from(financeConcepts)
    .where(sql`${financeConcepts.farmId} IS NULL`);
  const haveExpenses = new Set(existingExpenses.map((r) => r.code));
  const newExpenses: Array<typeof financeConcepts.$inferInsert> = [];
  RAW_STANDARD_EXPENSE_CATALOG.forEach((e, i) => {
    if (haveExpenses.has(e.id)) return;
    newExpenses.push({
      farmId: null,
      code: e.id,
      name: e.concept,
      family: e.family,
      familyCode: e.familyCode,
      familyLabel: e.familyLabel,
      treatment: e.treatment,
      driver: e.driver,
      costUnit: e.costUnit,
      measurementEvidence: e.measurementEvidence,
      csvState: e.csvState,
      poultryAllocationPct: String(e.poultryAllocationPct),
      controlNote: e.controlNote,
      noDuplicateWith: e.noDuplicateWith,
      sourceUrl: e.sourceUrl,
      priority: e.priority,
      sortOrder: i,
    });
  });
  if (newExpenses.length) await executor.insert(financeConcepts).values(newExpenses);

  const existingCapex = await executor
    .select({ code: financeCapexItems.code })
    .from(financeCapexItems)
    .where(sql`${financeCapexItems.farmId} IS NULL`);
  const haveCapex = new Set(existingCapex.map((r) => r.code));
  const newCapex: Array<typeof financeCapexItems.$inferInsert> = [];
  RAW_STANDARD_CAPEX_CATALOG.forEach((c, i) => {
    if (haveCapex.has(c.id)) return;
    newCapex.push({
      farmId: null,
      code: c.id,
      name: c.concept,
      family: c.family,
      familyCode: c.familyCode,
      familyLabel: c.familyLabel,
      subfamily: c.subfamily,
      classification: c.classification,
      destination: c.destination,
      unit: c.unit,
      suggestedLifeMonths: c.suggestedLifeMonths,
      suggestedResidualRate: String(c.suggestedResidualRate),
      driver: c.driver,
      priority: c.priority,
      csvState: c.csvState,
      classificationNote: c.classificationNote,
      sourceUrl: c.sourceUrl,
      noDuplicateWith: c.noDuplicateWith,
      evidence: c.evidence,
      priceHint: c.priceHint,
      sortOrder: i,
    });
  });
  if (newCapex.length) await executor.insert(financeCapexItems).values(newCapex);

  const existingFamilies = await executor
    .select({ kind: financeConceptFamilies.kind, code: financeConceptFamilies.code })
    .from(financeConceptFamilies)
    .where(sql`${financeConceptFamilies.farmId} IS NULL`);
  const haveFamilies = new Set(existingFamilies.map((r) => `${r.kind}:${r.code}`));
  const newFamilies: Array<typeof financeConceptFamilies.$inferInsert> = [
    ...STANDARD_EXPENSE_FAMILIES.filter((f) => !haveFamilies.has(`egresos:${f.code}`)).map((f, i) => ({
      farmId: null,
      kind: "egresos" as const,
      code: f.code,
      name: f.name,
      label: f.label,
      defaultTreatment: f.defaultTreatment,
      defaultDriver: f.defaultDriver,
      isOpex: f.isOpex,
      isNonFeedExpense: f.isNonFeedExpense,
      sortOrder: i,
    })),
    ...STANDARD_CAPEX_FAMILIES.filter((f) => !haveFamilies.has(`capex:${f.code}`)).map((f, i) => ({
      farmId: null,
      kind: "capex" as const,
      code: f.code,
      name: f.name,
      label: f.label,
      defaultClassification: f.defaultClassification,
      defaultDestination: f.defaultDestination,
      sortOrder: i,
    })),
  ];
  if (newFamilies.length) await executor.insert(financeConceptFamilies).values(newFamilies);

  return { expenses: newExpenses.length, capex: newCapex.length, families: newFamilies.length };
}

// CLI: CONTROL_DATABASE_URL=<url> npx tsx scripts/seed-finance-masters.ts
// El maestro son filas farm_id NULL que solo puede escribir el pool de control
// (gallinero_control_role): el pool tenant exige contexto de granja y sus policies
// RLS (mig 0048/0049) no permiten escribir el maestro. Por eso el CLI construye su
// executor desde CONTROL_DATABASE_URL (mismo mecanismo que src/db/control.ts) y
// falla con instrucciones claras si la variable no está definida — nunca cae al
// pool tenant en producción.
const isDirectExecution = Boolean(process.argv[1] && process.argv[1].endsWith("seed-finance-masters.ts"));
if (isDirectExecution) {
  (async () => {
    if (!process.env.CONTROL_DATABASE_URL) {
      console.error(
        "[seed-masters] CONTROL_DATABASE_URL no está definida: el seed del maestro requiere el pool de control " +
          "(gallinero_control_role), no el pool tenant (que exige contexto de granja y no escribe filas farm_id NULL). " +
          "Usa POST /api/superadmin/conceptos-maestros/seed o configura CONTROL_DATABASE_URL.",
      );
      process.exit(1);
    }
    const { controlDb } = await import("@/db/control");
    const s = await seedFinanceMasters(controlDb);
    console.log(
      `[seed-masters] egresos nuevos: ${s.expenses}, capex nuevos: ${s.capex}, familias nuevas: ${s.families}`,
    );
    process.exit(0);
  })().catch((err) => {
    console.error("[seed-masters] Fallo:", err);
    process.exit(1);
  });
}