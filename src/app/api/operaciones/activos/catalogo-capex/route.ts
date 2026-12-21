import { NextRequest, NextResponse } from "next/server";
import { withApiHandler } from "@/lib/api-handler";
import { loadCapexCatalog } from "@/lib/finance/concepts-db";
import {
  CAPEX_DESTINATIONS,
  searchStandardCapexCatalog,
} from "@/lib/finance/standard-capex-catalog";

export const dynamic = "force-dynamic";

/**
 * GET /api/operaciones/activos/catalogo-capex
 * Lista y filtra familias, subfamilias y conceptos CAPEX desde BD: maestro global
 * (CAP-###) + conceptos propios de la granja (LOC-###), universo ACTIVO
 * (selectores y pickers). Forma retrocompatible ampliada: cada item agrega
 * `origin` ("maestro" | "propio") y familias/subfamilias se derivan de los items
 * cargados de BD. `destinations` sigue siendo vocabulario controlado estático
 * (fuera de alcance editable según el spec §11).
 */
export const GET = withApiHandler(async (req: NextRequest) => {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q") || "";
  const family = searchParams.get("family") || "all";
  const subfamily = searchParams.get("subfamily") || "all";
  const classification = searchParams.get("classification") || "all";
  const destination = searchParams.get("destination") || "all";
  const priority = searchParams.get("priority") || "all";
  const excludeFrontier = searchParams.get("excludeFrontier") === "true";

  const { items: catalogItems, families, subfamilies } = await loadCapexCatalog();
  const items = searchStandardCapexCatalog(q, {
    family,
    subfamily,
    classification,
    destination,
    priority,
    excludeFrontier,
  }, catalogItems).map((item) => ({
    ...item,
    origin: item.id.startsWith("LOC-") ? ("propio" as const) : ("maestro" as const),
  }));

  return NextResponse.json({
    total: items.length,
    families: excludeFrontier ? families.filter((f) => !f.isFrontierFamily) : families,
    subfamilies,
    destinations: CAPEX_DESTINATIONS,
    items,
  });
});
