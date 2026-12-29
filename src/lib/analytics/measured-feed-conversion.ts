import { and, eq, gt, inArray, gte, lte } from "drizzle-orm";
import { db } from "@/db";
import { getCurrentFarmId } from "@/db/tenant-context";
import { broilerBatches, eggProduction, feedInventory, feedMovements, mortalityRecords } from "@/db/schema";
import { FEED_ECONOMIC_CONSUMPTION_TYPES } from "@/lib/analytics/feed-consumption";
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
        inArray(feedMovements.movementType, FEED_ECONOMIC_CONSUMPTION_TYPES), lte(feedMovements.date, asOf))),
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

/**
 * Conversión medida huevo:alimento de UNA granja. El `farmId` va escrito en la consulta porque fuera del contexto
 * de granja —CI, que conecta como superusuario, y los CLIs— la política de `tenant_isolation_policy` no filtra y
 * el único filtro que queda es este. Antes de este parámetro la suma era de todo el sistema, así que la conversión
 * que reporta la calculadora mezclaba las puestas del vecino.
 */
export async function loadEggFeedConversion(startDate: string, endDate: string, farmId: string = getCurrentFarmId()) {
  const [production, consumption] = await Promise.all([
    db.select().from(eggProduction)
      .where(and(eq(eggProduction.farmId, farmId), gte(eggProduction.date, startDate), lte(eggProduction.date, endDate))),
    db.select({
      batchId: feedMovements.batchId, species: feedMovements.species, locationId: feedMovements.locationId,
      date: feedMovements.date, quantity: feedMovements.quantity, unit: feedInventory.unit,
    }).from(feedMovements).innerJoin(feedInventory, eq(feedInventory.id, feedMovements.feedId))
      .where(and(eq(feedMovements.farmId, farmId), eq(feedMovements.isEntry, false),
        eq(feedMovements.productionPurpose, "postura_huevo"),
        inArray(feedMovements.movementType, FEED_ECONOMIC_CONSUMPTION_TYPES),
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

/**
 * Peso de huevo de referencia por especie, en gramos. Es un valor de referencia zootécnica, no una medición de
 * la granja: se usa solo cuando la finca no ha pesado ningún huevo de esa especie, y viaja como supuesto.
 */
const PESO_HUEVO_REFERENCIA_G: Record<string, number> = { gallina: 60, codorniz: 10, pato: 70 };

/**
 * Conversión de huevo con lo que haya, y la lista de supuestos que se usó para lograrla.
 *
 * La medida (`loadEggFeedConversion`) exige peso de huevo y propósito de consumo: es lo correcto para un número
 * que se llama «medido». Pero en estos rubros nadie pesa cada huevo ni marca cada comedero, y sin dato la cifra
 * no aparece nunca. Esta vía rellena en este orden, y dice cuál usó:
 *
 * 1. el peso que la granja registró alguna vez (dato de campo propio, promedio por especie);
 * 2. un peso de referencia por especie, si no hay ninguno;
 * 3. los consumos con propósito declarado; si no alcanzan, los del mismo día, especie y galpón.
 *
 * Si falta algo que no se puede suponer —una especie sin peso ni referencia, un galpón sin registrar, un
 * consumo sin unidad convertible— devuelve `null` en vez de inventar.
 */
export async function loadEggFeedConversionEstimada(
  startDate: string, endDate: string, farmId: string = getCurrentFarmId(),
): Promise<{ conversion: number | null; supuestos: string[] }> {
  const [production, consumption, pesajes] = await Promise.all([
    db.select().from(eggProduction)
      .where(and(eq(eggProduction.farmId, farmId), gte(eggProduction.date, startDate), lte(eggProduction.date, endDate))),
    db.select({
      batchId: feedMovements.batchId, species: feedMovements.species, locationId: feedMovements.locationId,
      date: feedMovements.date, quantity: feedMovements.quantity, unit: feedInventory.unit,
      proposito: feedMovements.productionPurpose,
    }).from(feedMovements).innerJoin(feedInventory, eq(feedInventory.id, feedMovements.feedId))
      .where(and(eq(feedMovements.farmId, farmId), eq(feedMovements.isEntry, false),
        inArray(feedMovements.movementType, FEED_ECONOMIC_CONSUMPTION_TYPES),
        gte(feedMovements.date, startDate), lte(feedMovements.date, endDate))),
    db.select({ species: eggProduction.species, peso: eggProduction.averageEggWeightG })
      .from(eggProduction).where(and(eq(eggProduction.farmId, farmId), gt(eggProduction.averageEggWeightG, "0"))),
  ]);

  const supuestos: string[] = [];
  const groupKey = (row: { date: string; batchId: string | null; species: string | null; locationId: string | null }) =>
    JSON.stringify([row.date, row.batchId, row.species, row.locationId]);

  const acumulado = new Map<string, { total: number; n: number }>();
  for (const fila of pesajes) {
    const peso = Number(fila.peso);
    if (!(peso > 0)) continue;
    const actual = acumulado.get(fila.species) ?? { total: 0, n: 0 };
    acumulado.set(fila.species, { total: actual.total + peso, n: actual.n + 1 });
  }
  const propio = new Map([...acumulado].map(([especie, a]) => [especie, a.total / a.n] as const));

  const mass = new Map<string, number>();
  const pesoUsado = new Map<string, "propio" | "referencia">();
  for (const entry of production) {
    if (!entry.locationId) return { conversion: null, supuestos: [] };
    let peso = Number(entry.averageEggWeightG);
    if (!(peso > 0) && entry.totalCollected > 0) {
      const deLaGranja = propio.get(entry.species);
      if (deLaGranja !== undefined) {
        peso = deLaGranja;
        pesoUsado.set(entry.species, "propio");
      } else {
        const referencia = PESO_HUEVO_REFERENCIA_G[entry.species];
        if (referencia === undefined) return { conversion: null, supuestos: [] };
        peso = referencia;
        pesoUsado.set(entry.species, "referencia");
      }
    }
    const key = groupKey(entry);
    mass.set(key, (mass.get(key) ?? 0) + entry.totalCollected * peso / 1000);
  }
  for (const [especie, origen] of pesoUsado) {
    supuestos.push(origen === "propio"
      ? `peso de huevo: promedio de los pesajes de tu propia granja para ${especie}`
      : `peso de huevo: valor de referencia de ${PESO_HUEVO_REFERENCIA_G[especie]} g por huevo de ${especie}, no medido en tu finca`);
  }

  const totalesDe = (filas: typeof consumption): Map<string, number> | null => {
    const mapa = new Map<string, number>();
    for (const fila of filas) {
      const kg = normalizeFeedQuantityToKg(fila.quantity, fila.unit).quantityKg;
      if (kg === null) return null;
      const key = groupKey(fila);
      mapa.set(key, (mapa.get(key) ?? 0) + kg);
    }
    return mapa;
  };
  const cubre = (totales: Map<string, number> | null): totales is Map<string, number> =>
    totales !== null && mass.size > 0 && [...mass.keys()].every((key) => totales.has(key));

  const declarados = totalesDe(consumption.filter((fila) => fila.proposito === "postura_huevo"));
  let totales = declarados;
  if (!cubre(declarados)) {
    const todos = totalesDe(consumption);
    if (cubre(todos)) {
      totales = todos;
      supuestos.push("consumos sin propósito marcado: se tomaron los del mismo día, especie y galpón");
    }
  }
  if (!cubre(totales)) return { conversion: null, supuestos };

  const eggKg = [...mass.values()].reduce((sum, quantity) => sum + quantity, 0);
  const feedKg = [...totales.values()].reduce((sum, quantity) => sum + quantity, 0);
  return eggKg > 0 && feedKg > 0
    ? { conversion: Number((feedKg / eggKg).toFixed(2)), supuestos }
    : { conversion: null, supuestos };
}
