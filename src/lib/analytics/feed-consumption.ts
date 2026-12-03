import { and, eq, gte, inArray, lte } from "drizzle-orm";
import { db } from "@/db";
import { feedInventory, feedMovements } from "@/db/schema";

export const FEED_ECONOMIC_CONSUMPTION_TYPES = [
  "consumo_programa",
  "consumo_manual",
] as const;

export function feedEconomicConsumptionQuery(from: string, to: string) {
  return db
    .select({
      id: feedMovements.id,
      feedId: feedMovements.feedId,
      movementType: feedMovements.movementType,
      batchId: feedMovements.batchId,
      productionPurpose: feedMovements.productionPurpose,
      species: feedMovements.species,
      locationId: feedMovements.locationId,
      quantity: feedMovements.quantity,
      unit: feedInventory.unit,
      unitCost: feedMovements.unitCost,
      fallbackCost: feedInventory.costPerUnit,
    })
    .from(feedMovements)
    .innerJoin(feedInventory, eq(feedMovements.feedId, feedInventory.id))
    .where(and(
      eq(feedMovements.isEntry, false),
      gte(feedMovements.date, from),
      lte(feedMovements.date, to),
      inArray(feedMovements.movementType, FEED_ECONOMIC_CONSUMPTION_TYPES),
    ));
}

export function loadFeedEconomicConsumptions(from: string, to: string) {
  return feedEconomicConsumptionQuery(from, to);
}
