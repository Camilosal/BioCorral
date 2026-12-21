import { NextRequest, NextResponse } from "next/server";
import { withApiHandler } from "@/lib/api-handler";
import { loadExpenseCatalog } from "@/lib/finance/concepts-db";
import { searchStandardExpenseCatalog } from "@/lib/finance/standard-expense-catalog";

export const dynamic = "force-dynamic";

/**
 * GET /api/finanzas/catalogo-egresos
 * Lista y filtra familias/centros y conceptos desde BD: maestro global (CST-###)
 * + conceptos propios de la granja (LOC-###), universo ACTIVO (selectores y
 * pickers; desactivar un concepto bloquea la selección nueva, no la historia).
 * Forma retrocompatible ampliada: cada item agrega `origin` ("maestro" | "propio")
 * y las familias se construyen desde los items cargados de BD (con customizations
 * aplicadas por el loader).
 */
export const GET = withApiHandler(async (req: NextRequest) => {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q") || "";
  const family = searchParams.get("family") || "all";
  const treatment = searchParams.get("treatment") || "all";
  const priority = searchParams.get("priority") || "all";
  const opexOnly = searchParams.get("opexOnly") === "true";
  const excludeFood = searchParams.get("excludeFood") === "true";

  const { items: catalogItems, families } = await loadExpenseCatalog();
  const items = searchStandardExpenseCatalog(q, {
    family,
    treatment,
    priority,
    opexOnly,
    excludeFood,
  }, catalogItems).map((item) => ({
    ...item,
    origin: item.id.startsWith("LOC-") ? ("propio" as const) : ("maestro" as const),
  }));

  return NextResponse.json({
    total: items.length,
    families: excludeFood ? families.filter((f) => f.isNonFeedExpense) : families,
    items,
  });
});
