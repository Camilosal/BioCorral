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
 *
 * Query param aditivo `includeInactive=true` (Ruling 11, solo UI de Configuración):
 * resultado = maestros ACTIVOS + TODOS los LOC de la granja (activos e inactivos),
 * para poder reactivar/editar conceptos propios desactivados. Sin el param el
 * comportamiento es active-only exacto. Los LOC inactivos ya son solo de la
 * granja del caller (filtro farm_id del loader): sin fuga cross-tenant.
 */
export const GET = withApiHandler(async (req: NextRequest) => {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q") || "";
  const family = searchParams.get("family") || "all";
  const treatment = searchParams.get("treatment") || "all";
  const priority = searchParams.get("priority") || "all";
  const opexOnly = searchParams.get("opexOnly") === "true";
  const excludeFood = searchParams.get("excludeFood") === "true";
  const includeInactive = searchParams.get("includeInactive") === "true";

  const { items: loadedItems, families } = await loadExpenseCatalog(
    undefined,
    includeInactive ? { includeInactive: true } : {},
  );
  // Con includeInactive se piden todas las filas, pero los maestros globales
  // desactivados siguen excluidos: el universo de gestión = maestros activos +
  // todos los LOC de la granja.
  const catalogItems = includeInactive
    ? loadedItems.filter((item) => item.id.startsWith("LOC-") || item.isActive !== false)
    : loadedItems;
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
    // Lista de "1 toque": curada en finance_concept_families.is_quick_capture (0059).
    // Se deriva de `families` sin filtrar para que excludeFood no cambie los botones.
    quickCaptureFamilies: families.filter((f) => f.isQuickCapture).map((f) => f.name),
  });
});
