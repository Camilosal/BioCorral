import { and, eq, gte, lte } from "drizzle-orm";
import { db } from "@/db";
import { healthControl, payrollEntries, supplyInventory, supplyMovements } from "@/db/schema";
import { getSettings, MissingMasterSettingsError } from "@/lib/settings";
import {
  computeTaxAndDeductionsSummary,
  round2,
  type TransactionTaxFieldsLike,
} from "@/lib/analytics/payroll-tax-supplies";

export interface SupplyConsumptionRow {
  species: string | null;
  locationId: string | null;
  quantity: string;
  unitCost: string | null;
  fallbackCost: string;
  movementType: string;
}

export async function loadPeriodPayrollAndSupplies(options: {
  from: string;
  to: string;
  farmId?: string | null;
  speciesFilter?: string | null;
  locationIdFilter?: string | null;
  batchIdFilter?: string | null;
}) {
  const { from, to, farmId = null, speciesFilter = null, locationIdFilter = null, batchIdFilter = null } = options;

  const supplyConds = [
    eq(supplyMovements.isEntry, false),
    gte(supplyMovements.date, from),
    lte(supplyMovements.date, to),
  ];
  if (farmId) supplyConds.push(eq(supplyMovements.farmId, farmId));
  if (batchIdFilter) supplyConds.push(eq(healthControl.batchId, batchIdFilter));

  const payrollConds = [gte(payrollEntries.date, from), lte(payrollEntries.date, to)];
  if (farmId) payrollConds.push(eq(payrollEntries.farmId, farmId));

  const [rawSupplyMovs, rawPayroll, settings] = await Promise.all([
    db
      .select({
        species: supplyMovements.species,
        locationId: supplyMovements.locationId,
        quantity: supplyMovements.quantity,
        unitCost: supplyMovements.unitCost,
        fallbackCost: supplyInventory.costPerUnit,
        movementType: supplyMovements.movementType,
      })
      .from(supplyMovements)
      .innerJoin(supplyInventory, eq(supplyMovements.supplyId, supplyInventory.id))
      .leftJoin(healthControl, eq(supplyMovements.healthControlId, healthControl.id))
      .where(and(...supplyConds)),
    batchIdFilter ? Promise.resolve([]) : db.select().from(payrollEntries).where(and(...payrollConds)),
    getSettings(),
  ]);

  const supplyConsumptions: SupplyConsumptionRow[] = rawSupplyMovs.filter((m) => {
    if (speciesFilter && m.species !== speciesFilter) return false;
    if (locationIdFilter && m.locationId !== locationIdFilter) return false;
    return true;
  });

  const accruedSupplyCostCop = round2(
    supplyConsumptions.reduce(
      (s, m) => s + Number(m.quantity || 0) * Number(m.unitCost ?? m.fallbackCost ?? 0),
      0,
    ),
  );
  const hasSupplyConsumptionRecords = supplyConsumptions.length > 0 && accruedSupplyCostCop > 0;

  const filteredPayroll = rawPayroll.filter((p) => {
    if (speciesFilter && p.species && p.species !== speciesFilter) return false;
    if (locationIdFilter && p.locationId && p.locationId !== locationIdFilter) return false;
    return true;
  });

  const imputedPayroll = filteredPayroll.filter((p) => p.accountingMode === "imputed_economic");
  const includeImputed = settings["payroll.include_imputed_owner_labor"];
  if (imputedPayroll.length && includeImputed === undefined) {
    throw new MissingMasterSettingsError(["payroll.include_imputed_owner_labor"]);
  }
  const includeImputedOwnerLabor = includeImputed === "true";
  const imputedOwnerLaborCop = includeImputedOwnerLabor
    ? round2(imputedPayroll.reduce((s, p) => s + Math.max(0, Number(p.totalEmployerCostCop || 0)), 0))
    : 0;
  const gmf = settings["tax.gmf_4x1000_enabled"];
  const gmfRate = settings["tax.gmf_rate_pct"];

  return {
    supplyConsumptions,
    accruedSupplyCostCop,
    hasSupplyConsumptionRecords,
    payrollEntries: filteredPayroll,
    imputedOwnerLaborCop,
    taxConfig: { includeImputedOwnerLabor },
    summarizeTaxes: (txRows: TransactionTaxFieldsLike[], cashOutflowsCop: number) =>
      gmf === undefined || (gmf === "true" && gmfRate === undefined)
        ? null
        : computeTaxAndDeductionsSummary({
          transactions: txRows,
          payrollEntries: filteredPayroll,
          cashOutflowsCop,
          gmf4x1000Enabled: gmf === "true",
          gmfRatePct: gmfRate === undefined ? 0 : Number(gmfRate),
          includeImputedOwnerLabor,
        }),
  };
}
