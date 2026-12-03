import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { catalogos } from "@/db/schema";
import { getCurrentFarmId } from "@/db/tenant-context";
import { safeParseJson, withApiHandler } from "@/lib/api-handler";
import { requirePermission } from "@/lib/rbac-server";
import { findStandardCapexById } from "@/lib/finance/standard-capex-catalog";
import { findStandardExpenseById } from "@/lib/finance/standard-expense-catalog";
import { conceptCategory, loadConceptCustomizations } from "@/lib/finance/concept-customizations-db";

export const GET = withApiHandler(async (req: NextRequest) => {
  const catalog = req.nextUrl.searchParams.get("catalog");
  if (catalog !== "capex" && catalog !== "egresos") return NextResponse.json({ error: "Catálogo inválido" }, { status: 400 });
  return NextResponse.json(await loadConceptCustomizations(catalog));
});

export const PUT = withApiHandler(async (req: NextRequest) => {
  const denied = await requirePermission("catalogs:write");
  if (denied) return denied;
  const body = await safeParseJson(req);
  if (!body || (body.catalog !== "capex" && body.catalog !== "egresos") || typeof body.id !== "string") {
    return NextResponse.json({ error: "Selecciona un concepto válido" }, { status: 400 });
  }
  const item = body.catalog === "capex" ? findStandardCapexById(body.id) : findStandardExpenseById(body.id);
  if (!item) return NextResponse.json({ error: "Concepto desconocido" }, { status: 404 });
  const farmId = getCurrentFarmId();
  const category = conceptCategory(body.catalog);
  if (body.reset === true) {
    await db.delete(catalogos).where(and(eq(catalogos.farmId, farmId), eq(catalogos.category, category), eq(catalogos.value, item.id)));
    return NextResponse.json({ ok: true });
  }
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const note = typeof body.note === "string" ? body.note.trim() : "";
  if (!name || name.length > 150 || note.length > 500) {
    return NextResponse.json({ error: "Escribe un nombre de hasta 150 caracteres y una nota de hasta 500" }, { status: 400 });
  }
  await db.insert(catalogos).values({ farmId, category, value: item.id, description: note, customLabel: name }).onConflictDoUpdate({
    target: [catalogos.farmId, catalogos.category, catalogos.value],
    set: { customLabel: name, description: note },
  });
  return NextResponse.json({ ok: true });
});
