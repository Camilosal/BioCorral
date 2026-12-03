import { hasFixedCatalogCodes } from "@/lib/configuration/coded-lists";
import { db } from "@/db";
import { getCurrentFarmId } from "@/db/tenant-context";
import { catalogos, sanitaryCalendar, feedMovements } from "@/db/schema";
import { eq, asc, and, sql } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/rbac-server";
import { ApiHttpError, withApiHandler, safeParseJson } from "@/lib/api-handler";
import { syncCatalogEntryToContact } from "@/lib/contacts";

export const dynamic = "force-dynamic";

/** Entero opcional: "" -> null, 0 es un valor válido (no se convierte en null). */
function intOrNull(value: unknown): number | null {
  if (value === "" || value === null || value === undefined) return null;
  const n = parseInt(String(value), 10);
  return Number.isNaN(n) ? null : n;
}

function validateCatalogPrices(body: Record<string, unknown>): string | null {
  for (const key of ["price", "eggPrice", "feedCostPerKg", "initialUnitCostCop", "pointOfLayUnitValueCop", "breederUnitValueCop"]) {
    const raw = body[key];
    if (raw === undefined || raw === null || raw === "") continue;
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0) return "Los precios y costos deben ser números mayores o iguales a cero";
  }
  return null;
}

function numericStringOrNull(value: unknown): string | null {
  return value === undefined || value === null || value === "" ? null : String(value);
}

export const GET = withApiHandler(async (req: NextRequest) => {
  const { searchParams } = new URL(req.url);
  const category = searchParams.get("category");
  const tipo = searchParams.get("tipo");

  const manage = searchParams.get("manage") === "1";
  const conditions = [];
  if (manage) conditions.push(eq(catalogos.farmId, getCurrentFarmId()));
  if (!manage && (category || tipo)) conditions.push(eq(catalogos.isActive, true));
  if (category) conditions.push(eq(catalogos.category, category));
  if (tipo) conditions.push(eq(catalogos.tipo, tipo));

  const data = await db.select().from(catalogos).where(and(...conditions))
    .orderBy(asc(catalogos.category), asc(catalogos.sortOrder), asc(catalogos.value));

  return NextResponse.json(data);
});

export const POST = withApiHandler(async (req: NextRequest) => {
  const denied = await requirePermission("catalogs:write");
  if (denied) return denied;
  const body = await safeParseJson(req);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Cuerpo inválido" }, { status: 400 });
  const priceError = validateCatalogPrices(body as Record<string, unknown>);
  if (priceError) return NextResponse.json({ error: priceError }, { status: 400 });
  const category = (body.category || "").toString().trim();
  const value = (body.value || "").toString().trim();
  if (!category || !value) return NextResponse.json({ error: "Categoría y valor son requeridos" }, { status: 400 });

  if (hasFixedCatalogCodes(category)) {
    return NextResponse.json({ error: "Edita el nombre visible de una opción existente" }, { status: 400 });
  }

  const result = await db.transaction(async (tx) => {
    const [existing] = await tx.select().from(catalogos).where(and(eq(catalogos.category, category), eq(catalogos.value, value)));
    if (existing) return { conflict: true as const };

    const [maxOrder] = await tx.select({ max: sql<number>`max(${catalogos.sortOrder})` }).from(catalogos).where(eq(catalogos.category, category));
    const [row] = await tx.insert(catalogos).values({
      category,
      value,
      price: numericStringOrNull(body.price),
      units: intOrNull(body.units),
      tipo: body.tipo !== undefined && body.tipo !== "" ? body.tipo : null,
      minWeeks: intOrNull(body.minWeeks),
      maxWeeks: intOrNull(body.maxWeeks),
      expectedEggsPerHen: numericStringOrNull(body.expectedEggsPerHen),
      dailyFeedG: body.dailyFeedG !== undefined && body.dailyFeedG !== "" ? parseInt(body.dailyFeedG) : null,
      targetWeightKg: numericStringOrNull(body.targetWeightKg),
      feedCostPerKg: numericStringOrNull(body.feedCostPerKg),
      initialUnitCostCop: numericStringOrNull(body.initialUnitCostCop),
      pointOfLayUnitValueCop: numericStringOrNull(body.pointOfLayUnitValueCop),
      breederUnitValueCop: numericStringOrNull(body.breederUnitValueCop),
      feedConversionRatio: numericStringOrNull(body.feedConversionRatio),
      systemType: body.systemType !== undefined && body.systemType !== "" ? body.systemType : null,
      description: body.description !== undefined && body.description !== "" ? body.description : null,
      eggPrice: numericStringOrNull(body.eggPrice),
      sortOrder: (maxOrder?.max ?? -1) + 1,
      confirmedAt: category === "params_especie" && body.confirmReference === true ? new Date() : null,
    }).returning();

    await syncCatalogEntryToContact(tx, {
      action: "upsert",
      category,
      value: row.value,
      isActive: row.isActive,
      description: row.description,
    });

    return { conflict: false as const, row };
  });

  if (result.conflict) {
    return NextResponse.json({ error: "Ese valor ya existe en el catálogo" }, { status: 409 });
  }

  return NextResponse.json(result.row, { status: 201 });
});

export const PUT = withApiHandler(async (req: NextRequest) => {
  const denied = await requirePermission("catalogs:write");
  if (denied) return denied;
  const body = await safeParseJson(req);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Cuerpo inválido" }, { status: 400 });
  const priceError = validateCatalogPrices(body as Record<string, unknown>);
  if (priceError) return NextResponse.json({ error: priceError }, { status: 400 });
  const value = (body.value || "").toString().trim();
  if (!value) return NextResponse.json({ error: "El valor no puede estar vacío" }, { status: 400 });

  if (body.customLabel !== undefined && (typeof body.customLabel !== "string" || body.customLabel.trim().length > 150)) {
    return NextResponse.json({ error: "El nombre visible puede tener hasta 150 caracteres" }, { status: 400 });
  }

  const updated = await db.transaction(async (tx) => {
    const [existing] = await tx.select().from(catalogos).where(and(eq(catalogos.id, body.id), eq(catalogos.farmId, getCurrentFarmId())));
    if (!existing) return null;

    if (hasFixedCatalogCodes(existing.category) && existing.value !== value) {
      throw new ApiHttpError(400, "Conserva el código de la opción y edita su nombre visible");
    }

    const [row] = await tx.update(catalogos).set({
      value,
      customLabel: body.customLabel === undefined ? undefined : body.customLabel.trim() || null,
      price: body.price === undefined ? undefined : numericStringOrNull(body.price),
      units: body.units !== undefined ? intOrNull(body.units) : undefined,
      tipo: body.tipo !== undefined ? (body.tipo === "" ? null : body.tipo) : undefined,
      minWeeks: body.minWeeks !== undefined ? intOrNull(body.minWeeks) : undefined,
      maxWeeks: body.maxWeeks !== undefined ? intOrNull(body.maxWeeks) : undefined,
      expectedEggsPerHen: body.expectedEggsPerHen === undefined ? undefined : numericStringOrNull(body.expectedEggsPerHen),
      dailyFeedG: body.dailyFeedG !== undefined ? intOrNull(body.dailyFeedG) : undefined,
      targetWeightKg: body.targetWeightKg === undefined ? undefined : numericStringOrNull(body.targetWeightKg),
      feedCostPerKg: body.feedCostPerKg === undefined ? undefined : numericStringOrNull(body.feedCostPerKg),
      initialUnitCostCop: body.initialUnitCostCop !== undefined ? numericStringOrNull(body.initialUnitCostCop) : undefined,
      pointOfLayUnitValueCop: body.pointOfLayUnitValueCop !== undefined ? numericStringOrNull(body.pointOfLayUnitValueCop) : undefined,
      breederUnitValueCop: body.breederUnitValueCop !== undefined ? numericStringOrNull(body.breederUnitValueCop) : undefined,
      feedConversionRatio: body.feedConversionRatio === undefined ? undefined : numericStringOrNull(body.feedConversionRatio),
      systemType: body.systemType !== undefined ? (body.systemType === "" ? null : body.systemType) : undefined,
      description: body.description !== undefined ? (body.description === "" ? null : body.description) : undefined,
      eggPrice: body.eggPrice === undefined ? undefined : numericStringOrNull(body.eggPrice),
      isActive: body.isActive !== undefined ? body.isActive : undefined,
      confirmedAt: existing.category === "params_especie" && body.confirmReference === true
        ? new Date()
        : existing.category === "params_especie" && Object.keys(body).some((key) => !["id", "value", "isActive"].includes(key))
          ? null
          : undefined,
    }).where(eq(catalogos.id, body.id)).returning();

    if (row) {
      await syncCatalogEntryToContact(tx, {
        action: "upsert",
        category: row.category,
        value: row.value,
        previousValue: existing.value,
        isActive: row.isActive,
        description: row.description,
      });
    }
    return row;
  });

  if (!updated) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  return NextResponse.json(updated);
});

export const DELETE = withApiHandler(async (req: NextRequest) => {
  const denied = await requirePermission("catalogs:write");
  if (denied) return denied;
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "ID requerido" }, { status: 400 });
  const deactivated = await db.transaction(async (tx) => {
    const [existing] = await tx.select().from(catalogos).where(and(eq(catalogos.id, id), eq(catalogos.farmId, getCurrentFarmId())));
    if (!existing) return null;
    if (hasFixedCatalogCodes(existing.category)) {
      await tx.update(catalogos).set({ isActive: false }).where(eq(catalogos.id, id));
      return true;
    }
    const [{ total }] = await tx.select({ total: sql<number>`count(*)::int` }).from(feedMovements)
      .where(eq(feedMovements.stageCatalogoId, id));
    if (total > 0) {
      // Una etapa con consumos registrados se desactiva: borrarla eliminaría el historial de costos.
      await tx.update(catalogos).set({ isActive: false }).where(eq(catalogos.id, id));
      return true;
    }
    await tx.delete(sanitaryCalendar).where(eq(sanitaryCalendar.targetStageId, id));
    await tx.delete(catalogos).where(eq(catalogos.id, id));
    if (existing) {
      await syncCatalogEntryToContact(tx, {
        action: "delete",
        category: existing.category,
        value: existing.value,
      });
    }
    return false;
  });
  if (deactivated === null) return NextResponse.json({ error: "Valor no encontrado en este catálogo" }, { status: 404 });
  return NextResponse.json({ ok: true, deactivated });
});
