import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { catalogos } from "@/db/schema";
import { SPECIES_PARAMS } from "@/lib/species-params";

/** Siembra parámetros productivos por especie cuando una especie aún no tiene filas en catálogos. */
export async function seedSpeciesReferences(farmId: string, executor: Pick<typeof db, "insert" | "select"> = db): Promise<number> {
  const existing = await executor
    .select({ tipo: catalogos.tipo, sortOrder: catalogos.sortOrder })
    .from(catalogos)
    .where(and(eq(catalogos.farmId, farmId), eq(catalogos.category, "params_especie")));
  const presentSpecies = new Set(existing.map((r) => r.tipo).filter(Boolean));
  const missing = SPECIES_PARAMS.filter((p) => !presentSpecies.has(p.species));
  if (missing.length === 0) return 0;

  let nextOrder = existing.reduce((max, r) => Math.max(max, r.sortOrder ?? 0), 0) + 1;
  let added = 0;
  for (const p of missing) {
    const [inserted] = await executor
      .insert(catalogos)
      .values({
        farmId,
        category: "params_especie",
        value: p.label,
        tipo: p.species,
        minWeeks: p.cycleWeeks,
        maxWeeks: p.cycleDays ?? p.cycleWeeks * 7,
        targetWeightKg: String(p.targetWeightKg),
        units: p.carcassYieldPercent,
        dailyFeedG: p.dailyFeedGPerHead,
        feedCostPerKg: p.feedCostPerKgCOP > 0 ? String(p.feedCostPerKgCOP) : null,
        initialUnitCostCop: p.initialUnitCostCOP != null ? String(p.initialUnitCostCOP) : null,
        pointOfLayUnitValueCop: p.pointOfLayUnitValueCOP != null ? String(p.pointOfLayUnitValueCOP) : null,
        breederUnitValueCop: p.breederUnitValueCOP != null ? String(p.breederUnitValueCOP) : null,
        feedConversionRatio: String(p.feedConversionRatio),
        price: p.marketPriceKgCanalCOP > 0 ? String(p.marketPriceKgCanalCOP) : null,
        eggPrice: p.marketPriceEggUnitCOP != null ? String(p.marketPriceEggUnitCOP) : null,
        expectedEggsPerHen: p.eggsPerDayPerFemale != null ? String(p.eggsPerDayPerFemale) : null,
        systemType: p.systemType,
        description: p.notes,
        sortOrder: nextOrder++,
        isActive: true,
      })
      .onConflictDoNothing()
      .returning({ id: catalogos.id });
    if (inserted) added += 1;
  }
  return added;
}
