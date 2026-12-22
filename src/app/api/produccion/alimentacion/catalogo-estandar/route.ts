import { NextRequest, NextResponse } from "next/server";
import { withApiHandler } from "@/lib/api-handler";
import { getFeedMasterSnapshot } from "@/lib/feeding/feed-master-repository";
import {
  deriveFeedGroups,
  searchStandardFeedItems,
  type SanitaryStatus,
} from "@/lib/feeding/standard-feed-catalog";

export const dynamic = "force-dynamic";

/**
 * GET /api/produccion/alimentacion/catalogo-estandar
 * Consulta la base estandarizada de alimentos e ingredientes (IG-001..IG-126)
 * desde el maestro global en BD (feed_master_items, snapshot DB).
 * Cada item incluye el enriquecimiento resuelto por buildStandardFeedItem: la
 * curación persistida en la fila (columnas default_*, *_json, description,
 * image_url) gana cuando está presente y no vacía, con fallback a los builders
 * puros: targetSpecies, regionalNames, description, imageUrl, defaultCategory,
 * defaultFeedType, además de métricas derivadas (crudeProteinAsFedPct,
 * missingCriticalFields, isBlocked).
 */
export const GET = withApiHandler(async (req: NextRequest) => {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q") || "";
  const group = searchParams.get("group") || "all";
  const species = searchParams.get("species") || "all";
  const includeBlocked = searchParams.get("includeBlocked") !== "false";
  const sanitaryStatusParam = searchParams.get("sanitaryStatus");
  const sanitaryStatus =
    sanitaryStatusParam === "CONDICIONAL" ||
    sanitaryStatusParam === "RESTRINGIDO" ||
    sanitaryStatusParam === "NO USAR"
      ? (sanitaryStatusParam as SanitaryStatus)
      : undefined;

  const { items } = await getFeedMasterSnapshot();
  const filtered = searchStandardFeedItems(q, {
    group,
    species,
    includeBlocked,
    sanitaryStatus,
  }, items);

  return NextResponse.json({
    total: filtered.length,
    groups: deriveFeedGroups(items),
    items: filtered,
  });
});
