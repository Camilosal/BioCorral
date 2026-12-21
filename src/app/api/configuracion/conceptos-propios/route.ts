import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { financeCapexItems, financeConceptFamilies, financeConcepts } from "@/db/schema";
import { getCurrentFarmId } from "@/db/tenant-context";
import { safeParseJson, withApiHandler } from "@/lib/api-handler";
import { requirePermission } from "@/lib/rbac-server";
import {
  CAPEX_CLASSIFICATION_LABELS,
  CAPEX_DESTINATIONS,
  type CapexClassificationType,
  type CapexDestinationType,
  type CapexPriority,
} from "@/lib/finance/standard-capex-catalog";
import {
  DRIVER_LABELS,
  OPEX_TREATMENTS,
  TREATMENT_LABELS,
  type ExpenseDriverType,
  type ExpensePriority,
  type ExpenseTreatmentType,
} from "@/lib/finance/standard-expense-catalog";
import {
  countConceptUsage,
  createLocalConcept,
  deleteLocalConcept,
  updateLocalConcept,
  type ConceptKind,
} from "@/lib/finance/concepts-db";

export const dynamic = "force-dynamic";

// Vocabularios controlados reutilizados de los catálogos estándar (misma fuente que las
// constraints CHECK de las tablas finance_*): sin duplicar literales.
const EXPENSE_TREATMENTS = Object.keys(TREATMENT_LABELS) as ExpenseTreatmentType[];
const EXPENSE_DRIVERS = Object.keys(DRIVER_LABELS) as ExpenseDriverType[];
const EXPENSE_PRIORITIES: readonly ExpensePriority[] = ["P1", "P2"];
const CAPEX_CLASSIFICATIONS = Object.keys(CAPEX_CLASSIFICATION_LABELS) as CapexClassificationType[];
const CAPEX_PRIORITIES: readonly CapexPriority[] = ["P1", "P2", "P3"];
const CAPEX_DESTINATION_VALUES: (CapexDestinationType | "")[] = ["", ...CAPEX_DESTINATIONS];

function isKind(value: unknown): value is ConceptKind {
  return value === "egresos" || value === "capex";
}

function conceptTable(kind: ConceptKind) {
  return kind === "egresos" ? financeConcepts : financeCapexItems;
}

function str(value: unknown, max = 500): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : "";
}

/** Valida vocabularios controlados; devuelve el error o null si es válido. */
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

// ─── Familias propias de la granja (código auto T<nn>) ───

async function nextLocalFamilyCode(farmId: string, kind: ConceptKind): Promise<string> {
  const rows = await db
    .select({ code: financeConceptFamilies.code })
    .from(financeConceptFamilies)
    .where(and(
      eq(financeConceptFamilies.farmId, farmId),
      eq(financeConceptFamilies.kind, kind),
      sql`${financeConceptFamilies.code} LIKE 'T%'`,
    ));
  let current = 0;
  for (const row of rows) {
    const n = Number(row.code.slice(1));
    if (Number.isFinite(n)) current = Math.max(current, n);
  }
  return `T${String(current + 1).padStart(2, "0")}`;
}

/**
 * Resuelve `newFamily`: si el nombre ya existe como familia de la granja (para este
 * kind) se reutiliza; si no, crea la fila de familia propia con código T<nn> y los
 * defaults del payload (tratamiento/driver o clasificación/destino).
 */
async function ensureLocalFamily(
  farmId: string,
  kind: ConceptKind,
  body: Record<string, unknown>,
  name: string,
): Promise<{ code: string; label: string }> {
  const [existing] = await db
    .select({ code: financeConceptFamilies.code, label: financeConceptFamilies.label })
    .from(financeConceptFamilies)
    .where(and(
      eq(financeConceptFamilies.farmId, farmId),
      eq(financeConceptFamilies.kind, kind),
      eq(financeConceptFamilies.name, name),
    ))
    .limit(1);
  if (existing) return { code: existing.code, label: existing.label || name };

  const code = await nextLocalFamilyCode(farmId, kind);
  const label = str(body.familyLabel, 120) || name;
  if (kind === "egresos") {
    const treatment = body.treatment as ExpenseTreatmentType;
    await db.insert(financeConceptFamilies).values({
      farmId,
      kind,
      code,
      name,
      label,
      defaultTreatment: EXPENSE_TREATMENTS.includes(treatment) ? treatment : null,
      defaultDriver: EXPENSE_DRIVERS.includes(body.driver as ExpenseDriverType) ? (body.driver as ExpenseDriverType) : null,
      isOpex: OPEX_TREATMENTS.has(treatment),
      isNonFeedExpense: treatment !== "ALIMENTO",
    });
  } else {
    await db.insert(financeConceptFamilies).values({
      farmId,
      kind,
      code,
      name,
      label,
      defaultClassification: CAPEX_CLASSIFICATIONS.includes(body.classification as CapexClassificationType)
        ? (body.classification as CapexClassificationType)
        : null,
      defaultDestination: CAPEX_DESTINATION_VALUES.includes(body.destination as CapexDestinationType | "")
        ? (body.destination as CapexDestinationType)
        : null,
    });
  }
  return { code, label };
}

/** Extrae kind+code del body JSON o de los query params (DELETE con o sin body). */
async function readKindAndCode(req: NextRequest): Promise<{ kind?: ConceptKind; code?: string }> {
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
  return {
    kind: isKind(kindRaw) ? kindRaw : undefined,
    code: code || undefined,
  };
}

// GET /api/configuracion/conceptos-propios?kind=egresos|capex → solo LOC de la granja.
export const GET = withApiHandler(async (req: NextRequest) => {
  const kindRaw = req.nextUrl.searchParams.get("kind") ?? "egresos";
  if (!isKind(kindRaw)) {
    return NextResponse.json({ error: "kind inválido: se esperaba egresos o capex" }, { status: 400 });
  }
  const farmId = getCurrentFarmId();
  const concepts = kindRaw === "egresos"
    ? await (async () => {
        const rows = await db
          .select()
          .from(financeConcepts)
          .where(eq(financeConcepts.farmId, farmId))
          .orderBy(asc(financeConcepts.code));
        return Promise.all(rows.map(async (row) => ({
          code: row.code,
          name: row.name,
          family: row.family,
          familyCode: row.familyCode,
          familyLabel: row.familyLabel,
          treatment: row.treatment,
          classification: null,
          driver: row.driver,
          priority: row.priority,
          costUnit: row.costUnit,
          isActive: row.isActive,
          usos: await countConceptUsage(farmId, row.code, "egresos"),
        })));
      })()
    : await (async () => {
        const rows = await db
          .select()
          .from(financeCapexItems)
          .where(eq(financeCapexItems.farmId, farmId))
          .orderBy(asc(financeCapexItems.code));
        return Promise.all(rows.map(async (row) => ({
          code: row.code,
          name: row.name,
          family: row.family,
          familyCode: row.familyCode,
          familyLabel: row.familyLabel,
          treatment: null,
          classification: row.classification,
          driver: row.driver,
          priority: row.priority,
          costUnit: row.unit,
          isActive: row.isActive,
          usos: await countConceptUsage(farmId, row.code, "capex"),
        })));
      })();
  return NextResponse.json({ concepts });
});

// POST /api/configuracion/conceptos-propios → crea LOC auto-numerado para la granja.
export const POST = withApiHandler(async (req: NextRequest) => {
  const denied = await requirePermission("catalogs:write");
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

  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name || name.length > 150) {
    return NextResponse.json({ error: "El nombre del concepto debe tener entre 1 y 150 caracteres" }, { status: 400 });
  }
  const family = typeof body.family === "string" ? body.family.trim() : "";
  if (!family) {
    return NextResponse.json({ error: "La familia del concepto es obligatoria" }, { status: 400 });
  }

  const farmId = getCurrentFarmId();
  let familyCode = str(body.familyCode, 10) ?? "";
  let familyLabel = str(body.familyLabel, 120) ?? "";
  const newFamily = typeof body.newFamily === "string" ? body.newFamily.trim().slice(0, 120) : "";
  if (newFamily) {
    const created = await ensureLocalFamily(farmId, kind, body, newFamily);
    familyCode = familyCode || created.code;
    familyLabel = familyLabel || created.label;
  }

  const code = kind === "egresos"
    ? await createLocalConcept(farmId, "egresos", {
        name,
        family,
        familyCode,
        familyLabel,
        treatment: body.treatment as ExpenseTreatmentType,
        driver: body.driver as ExpenseDriverType,
        costUnit: str(body.costUnit, 60),
        priority: EXPENSE_PRIORITIES.includes(body.priority as ExpensePriority) ? (body.priority as ExpensePriority) : undefined,
        controlNote: str(body.note) || str(body.controlNote),
      })
    : await createLocalConcept(farmId, "capex", {
        name,
        family,
        familyCode,
        familyLabel,
        subfamily: str(body.subfamily, 120),
        classification: body.classification as CapexClassificationType,
        destination: body.destination as CapexDestinationType | undefined,
        unit: str(body.unit, 60),
        driver: str(body.driver, 60),
        priority: CAPEX_PRIORITIES.includes(body.priority as CapexPriority) ? (body.priority as CapexPriority) : undefined,
        classificationNote: str(body.note) || str(body.classificationNote),
      });
  return NextResponse.json({ code }, { status: 201 });
});

// PUT /api/configuracion/conceptos-propios → edita un LOC propio; 404 si no es de la granja.
export const PUT = withApiHandler(async (req: NextRequest) => {
  const denied = await requirePermission("catalogs:write");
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

  if (body.name !== undefined) {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name || name.length > 150) {
      return NextResponse.json({ error: "El nombre del concepto debe tener entre 1 y 150 caracteres" }, { status: 400 });
    }
  }

  const farmId = getCurrentFarmId();
  const isActive = typeof body.isActive === "boolean" ? body.isActive : undefined;
  const family = body.family !== undefined ? (str(body.family, 120) || undefined) : undefined;
  const familyCode = body.familyCode !== undefined ? str(body.familyCode, 10) : undefined;
  const familyLabel = body.familyLabel !== undefined ? str(body.familyLabel, 120) : undefined;
  const note = body.note !== undefined ? (str(body.note) ?? undefined) : undefined;

  try {
    if (kind === "egresos") {
      await updateLocalConcept(farmId, "egresos", code, {
        name: body.name !== undefined ? (body.name as string).trim() : undefined,
        family,
        familyCode,
        familyLabel,
        treatment: body.treatment as ExpenseTreatmentType | undefined,
        driver: body.driver as ExpenseDriverType | undefined,
        costUnit: body.costUnit !== undefined ? str(body.costUnit, 60) : undefined,
        controlNote: note,
        priority: EXPENSE_PRIORITIES.includes(body.priority as ExpensePriority) ? (body.priority as ExpensePriority) : undefined,
        isActive,
      });
    } else {
      await updateLocalConcept(farmId, "capex", code, {
        name: body.name !== undefined ? (body.name as string).trim() : undefined,
        family,
        familyCode,
        familyLabel,
        subfamily: body.subfamily !== undefined ? str(body.subfamily, 120) : undefined,
        classification: body.classification as CapexClassificationType | undefined,
        destination: body.destination as CapexDestinationType | undefined,
        unit: body.unit !== undefined ? str(body.unit, 60) : undefined,
        driver: body.driver !== undefined ? str(body.driver, 60) : undefined,
        classificationNote: note,
        priority: CAPEX_PRIORITIES.includes(body.priority as CapexPriority) ? (body.priority as CapexPriority) : undefined,
        isActive,
      });
    }
  } catch {
    // updateLocalConcept solo actualiza LOC de la granja (farm_id = sesión): maestros
    // y LOC ajenos nunca matchean → 404.
    return NextResponse.json({ error: "Concepto propio no encontrado" }, { status: 404 });
  }
  return NextResponse.json({ ok: true, code });
});

// DELETE /api/configuracion/conceptos-propios → borra un LOC propio sin historia; con
// usos → 409; si no es propio de la granja → 404.
export const DELETE = withApiHandler(async (req: NextRequest) => {
  const denied = await requirePermission("catalogs:write");
  if (denied) return denied;

  const { kind, code } = await readKindAndCode(req);
  if (!kind) {
    return NextResponse.json({ error: "kind inválido: se esperaba egresos o capex" }, { status: 400 });
  }
  if (!code) {
    return NextResponse.json({ error: "El código del concepto es obligatorio" }, { status: 400 });
  }

  const farmId = getCurrentFarmId();
  const table = conceptTable(kind);
  const [existing] = await db
    .select({ code: table.code })
    .from(table)
    .where(and(eq(table.farmId, farmId), eq(table.code, code)))
    .limit(1);
  if (!existing) {
    return NextResponse.json({ error: "Concepto propio no encontrado" }, { status: 404 });
  }

  // D2: un concepto con historia NUNCA se borra; se desactiva.
  const usos = await countConceptUsage(farmId, code, kind);
  if (usos > 0) {
    return NextResponse.json(
      { error: `El concepto ${code} tiene ${usos} uso(s) registrados; desactívalo en lugar de borrarlo`, usos },
      { status: 409 },
    );
  }

  await deleteLocalConcept(farmId, kind, code);
  return NextResponse.json({ ok: true, code });
});