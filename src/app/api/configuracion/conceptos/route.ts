import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { catalogos } from "@/db/schema";
import { getCurrentFarmId } from "@/db/tenant-context";
import { safeParseJson, withApiHandler } from "@/lib/api-handler";
import { requirePermission } from "@/lib/rbac-server";
import { findConceptByCode } from "@/lib/finance/concepts-db";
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
  // Ruling 21 (Fase 1, 1.C): el concepto se valida contra BD (maestro + LOC de la
  // granja, activo o inactivo — la historia sigue siendo válida). Un código retirado
  // del maestro (p. ej. CST-256) sigue devolviendo 404, igual que con el catálogo
  // estático; los LOC propios pasan a ser personalizables también (universo de
  // gestión Ruling 11).
  const conceptId = body.id.trim().toUpperCase();
  const farmId = getCurrentFarmId();
  const existing = await findConceptByCode(farmId, conceptId, body.catalog === "capex" ? "capex" : "egresos");
  if (!existing) return NextResponse.json({ error: "Concepto desconocido" }, { status: 404 });
  const category = conceptCategory(body.catalog);
  if (body.reset === true) {
    await db.delete(catalogos).where(and(eq(catalogos.farmId, farmId), eq(catalogos.category, category), eq(catalogos.value, conceptId)));
    return NextResponse.json({ ok: true });
  }
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const note = typeof body.note === "string" ? body.note.trim() : "";
  if (!name || name.length > 150 || note.length > 500) {
    return NextResponse.json({ error: "Escribe un nombre de hasta 150 caracteres y una nota de hasta 500" }, { status: 400 });
  }
  await db.insert(catalogos).values({ farmId, category, value: conceptId, description: note, customLabel: name }).onConflictDoUpdate({
    target: [catalogos.farmId, catalogos.category, catalogos.value],
    set: { customLabel: name, description: note },
  });
  return NextResponse.json({ ok: true });
});
