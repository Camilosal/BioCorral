import { and, eq, inArray, gte, lte } from "drizzle-orm";
import { db } from "@/db";
import { broilerBatches, eggProduction, feedInventory, feedMovements, mortalityRecords } from "@/db/schema";
import { normalizeFeedQuantityToKg } from "@/lib/feeding/inventory";

type Batch = Pick<typeof broilerBatches.$inferSelect,
  "id" | "startDate" | "initialQuantity" | "currentQuantity" | "initialLiveWeightKg" | "avgWeightKg">;

export function measuredGrowth(
  batch: Batch,
  feeds: { quantity: string; unit: string | null; unitCost?: string | null }[],
  losses: { quantity: number; totalWeightKg: string | null }[],
) {
  if (feeds.length === 0 || Number(batch.initialLiveWeightKg) <= 0 || Number(batch.avgWeightKg) <= 0 ||
    losses.some((loss) => Number(loss.totalWeightKg) <= 0) ||
    batch.initialQuantity !== batch.currentQuantity + losses.reduce((sum, row) => sum + row.quantity, 0)) return null;

  const kg = feeds.map((feed) => normalizeFeedQuantityToKg(feed.quantity, feed.unit).quantityKg);
  if (kg.some((value) => value === null)) return null;
  const feedKg = kg.reduce<number>((sum, value) => sum + Number(value), 0);
  const gainKg = batch.currentQuantity * Number(batch.avgWeightKg) +
    losses.reduce((sum, loss) => sum + Number(loss.totalWeightKg), 0) - Number(batch.initialLiveWeightKg);

  const feedCost = feeds.every((feed) => Number(feed.unitCost) > 0)
    ? feeds.reduce((sum, feed) => sum + Number(feed.quantity) * Number(feed.unitCost), 0) : null;
  return gainKg > 0 && feedKg > 0 ? { feedKg, gainKg, feedCost, fcr: feedKg / gainKg } : null;
}

export async function loadMeasuredGrowth(batches: Batch[], asOf: string) {
  if (!batches.length) return new Map<string, NonNullable<ReturnType<typeof measuredGrowth>>>();
  const ids = batches.map((batch) => batch.id);
  const [feeds, losses] = await Promise.all([
    db.select({ batchId: feedMovements.batchId, quantity: feedMovements.quantity, unit: feedInventory.unit, unitCost: feedMovements.unitCost, date: feedMovements.date })
      .from(feedMovements)
      .innerJoin(feedInventory, eq(feedInventory.id, feedMovements.feedId))
      .where(and(inArray(feedMovements.batchId, ids), eq(feedMovements.isEntry, false),
        eq(feedMovements.movementType, "consumo_manual"), lte(feedMovements.date, asOf))),
    db.select({ batchId: mortalityRecords.batchId, quantity: mortalityRecords.quantity, totalWeightKg: mortalityRecords.totalWeightKg, date: mortalityRecords.date })
      .from(mortalityRecords).where(and(inArray(mortalityRecords.batchId, ids), lte(mortalityRecords.date, asOf))),
  ]);

  const result = new Map<string, NonNullable<ReturnType<typeof measuredGrowth>>>();
  for (const batch of batches) {
    const startDate = batch.startDate;
    if (!startDate) continue;
    const batchFeeds = feeds.filter((row) => row.batchId === batch.id && row.date >= startDate);
    const days = Math.floor((Date.parse(asOf) - Date.parse(startDate)) / 86400000) + 1;
    if (days <= 0 || new Set(batchFeeds.map((row) => row.date)).size !== days) continue;
    const performance = measuredGrowth(batch, batchFeeds,
      losses.filter((row) => row.batchId === batch.id && row.date >= startDate));
    if (performance) result.set(batch.id, performance);
  }
  return result;
}

export function calculateEpef(batch: Batch, fcr: number, days: number) {
  return days > 0 && batch.initialQuantity > 0
    ? (batch.currentQuantity / batch.initialQuantity) * Number(batch.avgWeightKg) * 10000 / (days * fcr)
    : null;
}

export async function loadEggFeedConversion(startDate: string, endDate: string) {
  const [production, consumption] = await Promise.all([
    db.select().from(eggProduction).where(and(gte(eggProduction.date, startDate), lte(eggProduction.date, endDate))),
    db.select({
      batchId: feedMovements.batchId, species: feedMovements.species, locationId: feedMovements.locationId,
      date: feedMovements.date, quantity: feedMovements.quantity, unit: feedInventory.unit,
    }).from(feedMovements).innerJoin(feedInventory, eq(feedInventory.id, feedMovements.feedId))
      .where(and(eq(feedMovements.isEntry, false), eq(feedMovements.productionPurpose, "postura_huevo"),
        eq(feedMovements.movementType, "consumo_manual"),
        gte(feedMovements.date, startDate), lte(feedMovements.date, endDate))),
  ]);
  const groupKey = (row: { date: string; batchId: string | null; species: string | null; locationId: string | null }) =>
    JSON.stringify([row.date, row.batchId, row.species, row.locationId]);
  const mass = new Map<string, number>();
  for (const entry of production) {
    const weight = Number(entry.averageEggWeightG);
    if (!entry.locationId || (entry.totalCollected > 0 && weight <= 0)) return null;
    const key = groupKey(entry);
    mass.set(key, (mass.get(key) ?? 0) + entry.totalCollected * weight / 1000);
  }
  const totals = new Map<string, number>();
  for (const entry of consumption) {
    const key = groupKey(entry);
    const kg = normalizeFeedQuantityToKg(entry.quantity, entry.unit).quantityKg;
    if (!mass.has(key) || kg === null) return null;
    totals.set(key, (totals.get(key) ?? 0) + kg);
  }
  if (!mass.size || [...mass.keys()].some((key) => !totals.has(key))) return null;
  const eggKg = [...mass.values()].reduce((sum, quantity) => sum + quantity, 0);
  const feedKg = [...totals.values()].reduce((sum, quantity) => sum + quantity, 0);
  return eggKg > 0 && feedKg > 0 ? Number((feedKg / eggKg).toFixed(2)) : null;
}
