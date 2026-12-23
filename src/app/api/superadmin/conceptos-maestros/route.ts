import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { controlDb } from "@/db/control";
import {
  budgetItems,
  costAllocations,
  farmAssets,
  financeCapexItems,
  financeConceptFamilies,
  financeConcepts,
  purchaseProducts,
  transactions,
} from "@/db/schema";
import { safeParseJson, withApiHandler } from "@/lib/api-handler";
import { getSessionUser } from "@/lib/auth";
import { canManagePlatformTenants } from "@/lib/superadmin-tenants";
import {
  CAPEX_CLASSIFICATION_LABELS,
  CAPEX_DESTINATIONS,
  type CapexClassificationType,
  type CapexDestinationType,
  type CapexPriority,
} from "@/lib/finance/standard-capex-catalog";
import {
  DRIVER_LABELS,
  TREATMENT_LABELS,
  type ExpenseDriverType,
  type ExpensePriority,
  type ExpenseTreatmentType,
} from "@/lib/finance/standard-expense-catalog";
import { invalidateFinanceCatalogCache } from "@/lib/finance/finance-catalog-snapshot";

// Curación del maestro global: las filas `farm_id IS NULL` afectan a TODAS las granjas,
// así que cada escritura confirmada invalida sin `farmId` (cae el caché completo y se
// suelta la lectura en vuelo). Sin esto la TTL dejaría hasta 60 s sirviendo a todas las
// granjas un catálogo que la BD ya no tiene — mismo contrato de los mutadores LOC en
// concepts-db.ts (create/update/delete), que ya invalidan al terminar.

export const dynamic = "force-dynamic";

type ConceptKind = "egresos" | "capex";

// Vocabularios controlados reutilizados de los catálogos estándar (misma fuente que las
// constraints CHECK de las tablas finance_*): sin duplicar literales.
const EXPENSE_TREATMENTS = Object.keys(TREATMENT_LABELS) as ExpenseTreatmentType[];
const EXPENSE_DRIVERS = Object.keys(DRIVER_LABELS) as ExpenseDriverType[];
const EXPENSE_PRIORITIES: readonly ExpensePriority[] = ["P1", "P2"];
const CAPEX_CLASSIFICATIONS = Object.keys(CAPEX_CLASSIFICATION_LABELS) as CapexClassificationType[];
const CAPEX_PRIORITIES: readonly CapexPriority[] = ["P1", "P2", "P3"];
const CAPEX_DESTINATION_VALUES: (CapexDestinationType | "")[] = [
  "",
  ...CAPEX_DESTINATIONS,
];

function isKind(value: unknown): value is ConceptKind {
  return value === "egresos" || value === "capex";
}

function masterTable(kind: ConceptKind) {
  return kind === "egresos" ? financeConcepts : financeCapexItems;
}

/**
 * Guard super-admin replicando el patrón de /api/superadmin/granjas:
 * la sesión debe pertenecer a la granja base Y tener rol admin/superadmin.
 * Devuelve la respuesta de rechazo o null si la solicitud está autorizada.
 */
async function guardSuperAdmin(): Promise<NextResponse | null> {
  const user = await getSessionUser();
  if (!canManagePlatformTenants(user)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  return null;
}

/**
 * Uso de un concepto del MAESTRO a través de todas las granjas. A diferencia de
 * countConceptUsage (acotado a una granja para LOC), el maestro es compartido: un
 * CST-###/CAP-### puede tener historia en cualquier tenant, así que el conteo de
 * borrado/uso se hace sin filtro de farm_id, desde el pool de control (rol de
 * plataforma con SELECT-only sobre las tablas de historia, mig 0049).
 * Egresos: transactions.expense_catalog_id, budget_items, cost_allocations y
 * purchase_products. Capex: farm_assets.capex_catalog_id y transactions.capex_catalog_id.
 * CONCERN prod: gallinero_control_role aún no tiene GRANT SELECT + policy
 * control_usage_read sobre cost_allocations y purchase_products (mig 0049 solo cubre
 * transactions/budget_items/farm_assets); sin una migración de grants adicional el
 * conteo cross-farm de egresos falla con permission denied en producción.
 */
async function countMasterUsageByCode(kind: ConceptKind): Promise<Map<string, number>> {
  const usage = new Map<string, number>();
  const add = (rows: Array<{ code: string | null; n: number }>) => {
    for (const row of rows) {
      if (row.code) usage.set(row.code, (usage.get(row.code) ?? 0) + Number(row.n));
    }
  };
  if (kind === "egresos") {
    const [txRows, budgetRows, allocRows, purchaseRows] = await Promise.all([
      controlDb
        .select({ code: transactions.expenseCatalogId, n: sql<number>`count(*)::int` })
        .from(transactions)
        .where(sql`${transactions.expenseCatalogId} LIKE 'CST-%'`)
        .groupBy(transactions.expenseCatalogId),
      controlDb
        .select({ code: budgetItems.expenseCatalogId, n: sql<number>`count(*)::int` })
        .from(budgetItems)
        .where(sql`${budgetItems.expenseCatalogId} LIKE 'CST-%'`)
        .groupBy(budgetItems.expenseCatalogId),
      controlDb
        .select({ code: costAllocations.expenseCatalogId, n: sql<number>`count(*)::int` })
        .from(costAllocations)
        .where(sql`${costAllocations.expenseCatalogId} LIKE 'CST-%'`)
        .groupBy(costAllocations.expenseCatalogId),
      controlDb
        .select({ code: purchaseProducts.expenseCatalogId, n: sql<number>`count(*)::int` })
        .from(purchaseProducts)
        .where(sql`${purchaseProducts.expenseCatalogId} LIKE 'CST-%'`)
        .groupBy(purchaseProducts.expenseCatalogId),
    ]);
    add(txRows);
    add(budgetRows);
    add(allocRows);
    add(purchaseRows);
    return usage;
  }
  const [assetRows, txRows] = await Promise.all([
    controlDb
      .select({ code: farmAssets.capexCatalogId, n: sql<number>`count(*)::int` })
      .from(farmAssets)
      .where(sql`${farmAssets.capexCatalogId} LIKE 'CAP-%'`)
      .groupBy(farmAssets.capexCatalogId),
    controlDb
      .select({ code: transactions.capexCatalogId, n: sql<number>`count(*)::int` })
      .from(transactions)
      .where(sql`${transactions.capexCatalogId} LIKE 'CAP-%'`)
      .groupBy(transactions.capexCatalogId),
  ]);
  add(assetRows);
  add(txRows);
  return usage;
}

/** Correlativo auto del maestro: max sufijo numérico CST-/CAP- de filas farm_id NULL + 1. */
async function nextMasterCode(kind: ConceptKind): Promise<string> {
  const prefix = kind === "egresos" ? "CST" : "CAP";
  const table = masterTable(kind);
  const pattern = `${prefix}-%`;
  // El inicio de SUBSTRING va como literal (sql.raw): con parámetro sin tipar,
  // PostgreSQL resuelve SUBSTRING(text FROM text) y el max sale erróneo.
  const start = sql.raw(String(prefix.length + 2));
  const rows = await controlDb
    .select({
      n: sql<number>`coalesce(max(CAST(SUBSTRING(${table.code} FROM ${start}) AS INTEGER)), 0)::int`,
    })
    .from(table)
    .where(and(isNull(table.farmId), sql`${table.code} LIKE ${pattern}`));
  const current = Number(rows[0]?.n ?? 0);
  return `${prefix}-${String(current + 1).padStart(3, "0")}`;
}

async function nextMasterSortOrder(kind: ConceptKind): Promise<number> {
  const table = masterTable(kind);
  const rows = await controlDb
    .select({ n: sql<number>`coalesce(max(${table.sortOrder}), 0)::int` })
    .from(table)
    .where(isNull(table.farmId));
  return Number(rows[0]?.n ?? 0) + 1;
}

function str(value: unknown, max = 500): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : "";
}

function num(value: unknown): number | undefined {
  if (value === undefined) return undefined;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

/** Valida vocabularios controlados del maestro; devuelve el error o null si es válido. */
function validateVocabulary(body: Record<string, unknown>, kind: ConceptKind): string | null {
  if (kind === "egresos") {
    if (body.treatment !== undefined && !EXPENSE_TREATMENTS.includes(body.treatment as ExpenseTreatmentType)) {
      return `Tratamiento inválido: se esperaba uno de ${EXPENSE_TREATMENTS.join(", ")}`;
    }
    if (body.driver !== undefined && !EXPENSE_DRIVERS.includes(body.driver as ExpenseDriverType)) {
      return `Driver inválido: se esperaba uno de ${EXPENSE_DRIVERS.join(", ")}`;
    }
    if (body.priority !== undefined && !EXPENSE_PRIORITIES.includes(body.priority as ExpensePriority)) {
      return "Prioridad inválida: se esperaba P1 o P2";
    }
    return null;
  }
  if (body.classification !== undefined && !CAPEX_CLASSIFICATIONS.includes(body.classification as CapexClassificationType)) {
    return `Clasificación inválida: se esperaba una de ${CAPEX_CLASSIFICATIONS.join(", ")}`;
  }
  if (body.destination !== undefined && !CAPEX_DESTINATION_VALUES.includes(body.destination as CapexDestinationType | "")) {
    return `Destino inválido: se esperaba uno de ${CAPEX_DESTINATION_VALUES.filter(Boolean).join(", ")} (o vacío)`;
  }
  if (body.priority !== undefined && !CAPEX_PRIORITIES.includes(body.priority as CapexPriority)) {
    return "Prioridad inválida: se esperaba P1, P2 o P3";
  }
  return null;
}

// GET /api/superadmin/conceptos-maestros?kind=egresos|capex|families
export const GET = withApiHandler(async (req: NextRequest) => {
  const denied = await guardSuperAdmin();
  if (denied) return denied;

  const kind = req.nextUrl.searchParams.get("kind") ?? "egresos";
  if (kind === "families") {
    const families = await controlDb
      .select()
      .from(financeConceptFamilies)
      .where(isNull(financeConceptFamilies.farmId))
      .orderBy(asc(financeConceptFamilies.kind), asc(financeConceptFamilies.sortOrder));
    return NextResponse.json({ families });
  }
  if (!isKind(kind)) {
    return NextResponse.json(
      { error: "kind inválido: se esperaba egresos, capex o families" },
      { status: 400 },
    );
  }

  const table = masterTable(kind);
  const rows = await controlDb
    .select()
    .from(table)
    .where(isNull(table.farmId))
    .orderBy(asc(table.sortOrder), asc(table.code));
  const usage = await countMasterUsageByCode(kind);
  const items = rows.map((row) => ({ ...row, usos: usage.get(row.code) ?? 0 }));
  return NextResponse.json({ items });
});

// POST /api/superadmin/conceptos-maestros → crea concepto maestro con código auto.
export const POST = withApiHandler(async (req: NextRequest) => {
  const denied = await guardSuperAdmin();
  if (denied) return denied;

  const body = await safeParseJson(req);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Solicitud inválida" }, { status: 400 });
  }
  const kind = body.kind;
  if (!isKind(kind)) {
    return NextResponse.json({ error: "kind inválido: se esperaba egresos o capex" }, { status: 400 });
  }

  const vocabularyError = validateVocabulary(body, kind);
  if (vocabularyError) {
    return NextResponse.json({ error: vocabularyError }, { status: 400 });
  }

  const name = str(body.name, 200);
  if (!name || name.length < 2) {
    return NextResponse.json({ error: "El nombre del concepto es obligatorio (mínimo 2 caracteres)" }, { status: 400 });
  }
  const family = str(body.family, 120);
  if (!family) {
    return NextResponse.json({ error: "La familia del concepto es obligatoria" }, { status: 400 });
  }

  const code = await nextMasterCode(kind);
  const sortOrder = await nextMasterSortOrder(kind);
  const familyCode = str(body.familyCode, 10) ?? "";
  const familyLabel = str(body.familyLabel, 120) ?? "";
  const isActive = typeof body.isActive === "boolean" ? body.isActive : true;

  if (kind === "egresos") {
    if (!EXPENSE_TREATMENTS.includes(body.treatment as ExpenseTreatmentType)) {
      return NextResponse.json({ error: "El tratamiento es obligatorio y debe ser válido" }, { status: 400 });
    }
    if (!EXPENSE_DRIVERS.includes(body.driver as ExpenseDriverType)) {
      return NextResponse.json({ error: "El driver es obligatorio y debe ser válido" }, { status: 400 });
    }
    const [row] = await controlDb
      .insert(financeConcepts)
      .values({
        farmId: null,
        code,
        name,
        family,
        familyCode,
        familyLabel,
        treatment: body.treatment as ExpenseTreatmentType,
        driver: body.driver as ExpenseDriverType,
        costUnit: str(body.costUnit, 60) ?? "",
        measurementEvidence: str(body.measurementEvidence) ?? "",
        csvState: "PENDIENTE",
        poultryAllocationPct: String(num(body.poultryAllocationPct) ?? 100),
        controlNote: str(body.controlNote) ?? "",
        noDuplicateWith: str(body.noDuplicateWith) ?? "",
        sourceUrl: str(body.sourceUrl) ?? "",
        priority: (body.priority as ExpensePriority) ?? "P2",
        isActive,
        sortOrder,
      })
      .returning();
    invalidateFinanceCatalogCache();
    return NextResponse.json({ ok: true, code, item: row }, { status: 201 });
  }

  if (!CAPEX_CLASSIFICATIONS.includes(body.classification as CapexClassificationType)) {
    return NextResponse.json({ error: "La clasificación es obligatoria y debe ser válida" }, { status: 400 });
  }
  const [row] = await controlDb
    .insert(financeCapexItems)
    .values({
      farmId: null,
      code,
      name,
      family,
      familyCode,
      familyLabel,
      subfamily: str(body.subfamily, 120) ?? "",
      classification: body.classification as CapexClassificationType,
      destination: (body.destination as CapexDestinationType | undefined) ?? "",
      unit: str(body.unit, 60) ?? "",
      suggestedLifeMonths: num(body.suggestedLifeMonths) ?? 0,
      suggestedResidualRate: String(num(body.suggestedResidualRate) ?? 0),
      driver: str(body.driver, 60) ?? "",
      priority: (body.priority as CapexPriority) ?? "P2",
      csvState: "CANDIDATO",
      classificationNote: str(body.classificationNote) ?? "",
      sourceUrl: str(body.sourceUrl) ?? "",
      noDuplicateWith: str(body.noDuplicateWith) ?? "",
      evidence: str(body.evidence) ?? "",
      priceHint: str(body.priceHint, 120) ?? "",
      isActive,
      sortOrder,
    })
    .returning();
  invalidateFinanceCatalogCache();
  return NextResponse.json({ ok: true, code, item: row }, { status: 201 });
});

// PUT /api/superadmin/conceptos-maestros → edita campos del maestro; 404 si no existe.
export const PUT = withApiHandler(async (req: NextRequest) => {
  const denied = await guardSuperAdmin();
  if (denied) return denied;

  const body = await safeParseJson(req);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Solicitud inválida" }, { status: 400 });
  }
  const kind = body.kind;
  if (!isKind(kind)) {
    return NextResponse.json({ error: "kind inválido: se esperaba egresos o capex" }, { status: 400 });
  }
  const code = typeof body.code === "string" ? body.code.trim() : "";
  if (!code) {
    return NextResponse.json({ error: "El código del concepto es obligatorio" }, { status: 400 });
  }

  const vocabularyError = validateVocabulary(body, kind);
  if (vocabularyError) {
    return NextResponse.json({ error: vocabularyError }, { status: 400 });
  }

  const patch: Record<string, unknown> = { updatedAt: new Date() };
  const assign = (key: string, value: string | number | boolean | undefined) => {
    if (value !== undefined) patch[key] = value;
  };
  assign("name", str(body.name, 200) || undefined);
  assign("family", str(body.family, 120) || undefined);
  assign("familyCode", str(body.familyCode, 10));
  assign("familyLabel", str(body.familyLabel, 120));
  assign("isActive", typeof body.isActive === "boolean" ? body.isActive : undefined);

  if (kind === "egresos") {
    assign("treatment", body.treatment as ExpenseTreatmentType | undefined);
    assign("driver", body.driver as ExpenseDriverType | undefined);
    assign("priority", body.priority as ExpensePriority | undefined);
    assign("costUnit", str(body.costUnit, 60));
    assign("measurementEvidence", str(body.measurementEvidence));
    assign("controlNote", str(body.controlNote));
    assign("noDuplicateWith", str(body.noDuplicateWith));
    assign("sourceUrl", str(body.sourceUrl));
    const pct = num(body.poultryAllocationPct);
    if (pct !== undefined) patch.poultryAllocationPct = String(pct);
  } else {
    assign("classification", body.classification as CapexClassificationType | undefined);
    assign("destination", body.destination as CapexDestinationType | undefined);
    assign("priority", body.priority as CapexPriority | undefined);
    assign("subfamily", str(body.subfamily, 120));
    assign("unit", str(body.unit, 60));
    assign("driver", str(body.driver, 60));
    assign("classificationNote", str(body.classificationNote));
    assign("sourceUrl", str(body.sourceUrl));
    assign("noDuplicateWith", str(body.noDuplicateWith));
    assign("evidence", str(body.evidence));
    assign("priceHint", str(body.priceHint, 120));
    const life = num(body.suggestedLifeMonths);
    if (life !== undefined) patch.suggestedLifeMonths = life;
    const residual = num(body.suggestedResidualRate);
    if (residual !== undefined) patch.suggestedResidualRate = String(residual);
  }

  if (kind === "egresos") {
    const [row] = await controlDb
      .update(financeConcepts)
      .set(patch as Partial<typeof financeConcepts.$inferInsert>)
      .where(and(isNull(financeConcepts.farmId), eq(financeConcepts.code, code)))
      .returning();
    if (!row) {
      return NextResponse.json({ error: "Concepto maestro no encontrado" }, { status: 404 });
    }
    invalidateFinanceCatalogCache();
    return NextResponse.json({ ok: true, item: row });
  }
  const [row] = await controlDb
    .update(financeCapexItems)
    .set(patch as Partial<typeof financeCapexItems.$inferInsert>)
    .where(and(isNull(financeCapexItems.farmId), eq(financeCapexItems.code, code)))
    .returning();
  if (!row) {
    return NextResponse.json({ error: "Concepto maestro no encontrado" }, { status: 404 });
  }
  invalidateFinanceCatalogCache();
  return NextResponse.json({ ok: true, item: row });
});

// DELETE /api/superadmin/conceptos-maestros?kind=&code= (o body JSON) → borrado del maestro.
export const DELETE = withApiHandler(async (req: NextRequest) => {
  const denied = await guardSuperAdmin();
  if (denied) return denied;

  let kindRaw = req.nextUrl.searchParams.get("kind");
  let code = req.nextUrl.searchParams.get("code");
  if (!code) {
    const body = await safeParseJson(req).catch(() => null);
    if (body && typeof body === "object") {
      if (!kindRaw && typeof (body as { kind?: unknown }).kind === "string") {
        kindRaw = (body as { kind: string }).kind;
      }
      if (typeof (body as { code?: unknown }).code === "string") {
        code = (body as { code: string }).code.trim();
      }
    }
  }
  if (!isKind(kindRaw)) {
    return NextResponse.json({ error: "kind inválido: se esperaba egresos o capex" }, { status: 400 });
  }
  if (!code) {
    return NextResponse.json({ error: "El código del concepto es obligatorio" }, { status: 400 });
  }

  const table = masterTable(kindRaw);
  const [existing] = await controlDb
    .select({ code: table.code })
    .from(table)
    .where(and(isNull(table.farmId), eq(table.code, code)))
    .limit(1);
  if (!existing) {
    return NextResponse.json({ error: "Concepto maestro no encontrado" }, { status: 404 });
  }

  // D2: un concepto con historia NUNCA se borra; se desactiva.
  const usage = await countMasterUsageByCode(kindRaw);
  const usos = usage.get(code) ?? 0;
  if (usos > 0) {
    return NextResponse.json(
      { error: "El concepto tiene historia registrada; desactívalo en lugar de borrarlo", usos },
      { status: 409 },
    );
  }

  await controlDb.delete(table).where(and(isNull(table.farmId), eq(table.code, code)));
  invalidateFinanceCatalogCache();
  return NextResponse.json({ ok: true, code });
});