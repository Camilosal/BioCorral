import { readOperationalReconciliation } from "@/lib/operational-reconciliation";
import { db, runInBusinessTransaction } from "@/db";
import { getCurrentFarmId } from "@/db/tenant-context";
import {
  dailyClosures, eggProduction, eggSales, chickenSales, meatSales, mortalityRecords,
  transactions, healthControl, feedMovements, supplyMovements, animalLocationMovements,
} from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import { ApiHttpError } from "@/lib/api-handler";

export async function buildDailySnapshot(dateStr: string) {
  const [eggs, eSales, bSales, mSales, deaths, txs, health, feed, supplies, transfers, reconciliation] = await Promise.all([
    db.select({
      count: sql<number>`count(*)::int`,
      total: sql<number>`coalesce(sum(${eggProduction.totalCollected}), 0)::int`,
    }).from(eggProduction).where(eq(eggProduction.date, dateStr)),
    db.select({
      count: sql<number>`count(*)::int`,
      total: sql<string>`coalesce(sum(${eggSales.totalAmount}), 0)::text`,
    }).from(eggSales).where(eq(eggSales.date, dateStr)),
    db.select({
      count: sql<number>`count(*)::int`,
      total: sql<string>`coalesce(sum(${chickenSales.totalAmount}), 0)::text`,
    }).from(chickenSales).where(eq(chickenSales.date, dateStr)),
    db.select({
      count: sql<number>`count(*)::int`,
      total: sql<string>`coalesce(sum(${meatSales.totalAmount}), 0)::text`,
    }).from(meatSales).where(eq(meatSales.date, dateStr)),
    db.select({
      total: sql<number>`coalesce(sum(${mortalityRecords.quantity}), 0)::int`,
    }).from(mortalityRecords).where(eq(mortalityRecords.date, dateStr)),
    db.select({
      income: sql<string>`coalesce(sum(case when ${transactions.type} = 'ingreso' then ${transactions.amount} else 0 end), 0)::text`,
      expense: sql<string>`coalesce(sum(case when ${transactions.type} = 'egreso' then ${transactions.amount} else 0 end), 0)::text`,
    }).from(transactions).where(eq(transactions.date, dateStr)),
    db.select({
      count: sql<number>`count(*)::int`,
    }).from(healthControl).where(eq(healthControl.date, dateStr)),
    db.select({ count: sql<number>`count(*)::int` })
      .from(feedMovements).where(eq(feedMovements.date, dateStr)),
    db.select({ count: sql<number>`count(*)::int` })
      .from(supplyMovements).where(eq(supplyMovements.date, dateStr)),
    db.select({ count: sql<number>`count(*)::int` })
      .from(animalLocationMovements).where(eq(animalLocationMovements.date, dateStr)),
    readOperationalReconciliation(dateStr),
  ]);

  return {
    closureDate: dateStr,
    eggsCollected: eggs[0]?.total || 0,
    eggRecords: eggs[0]?.count || 0,
    mortalityUnits: deaths[0]?.total || 0,
    sanitaryEvents: health[0]?.count || 0,
    salesCount: (eSales[0]?.count || 0) + (bSales[0]?.count || 0) + (mSales[0]?.count || 0),
    salesTotalCop: Math.round(
      Number(eSales[0]?.total || 0) + Number(bSales[0]?.total || 0) + Number(mSales[0]?.total || 0),
    ),
    incomeCop: Math.round(Number(txs[0]?.income || 0)),
    expenseCop: Math.round(Number(txs[0]?.expense || 0)),
    feedMovementCount: feed[0].count,
    supplyMovementCount: supplies[0].count,
    animalTransferCount: transfers[0].count,
    reconciliation,
    capturedAt: new Date().toISOString(),
  };
}

export async function closeOperationalDay(input: {
  date: string;
  actorId: string | null;
  notes?: string;
  id?: string;
  existingId?: string;
  requireExisting?: boolean;
  acceptClosed?: boolean;
}) {
  const { date } = input;
  return runInBusinessTransaction(async () => {
    await db.execute(sql`select public.lock_operational_day(${getCurrentFarmId()}::uuid, ${date}::date)`);
    const [existing] = await db.select().from(dailyClosures)
      .where(eq(dailyClosures.closureDate, date)).limit(1);
    if ((input.requireExisting && !existing) || (input.existingId && existing?.id !== input.existingId)) {
      throw new ApiHttpError(404, "Cierre diario no encontrado para la fecha indicada");
    }
    if (existing?.status === "cerrado") {
      if (input.acceptClosed) return { row: existing, status: 200, deduplicated: true };
      throw new ApiHttpError(409, `La fecha ${date} ya se encuentra cerrada`);
    }
    const values = {
      status: "cerrado",
      closedBy: input.actorId,
      closedAt: new Date(),
      summarySnapshot: await buildDailySnapshot(date),
      notes: input.notes || existing?.notes || null,
    };
    if (existing) {
      const [row] = await db.update(dailyClosures).set(values)
        .where(eq(dailyClosures.id, existing.id)).returning();
      return { row, status: 200, deduplicated: false };
    }
    const [row] = await db.insert(dailyClosures)
      .values({ ...values, id: input.id, closureDate: date }).returning();
    return { row, status: 201, deduplicated: false };
  });
}

export async function reopenOperationalDay(input: {
  id?: string;
  date: string | null;
  actorId: string | null;
  reason: string;
}) {
  return runInBusinessTransaction(async () => {
    const where = input.id ? eq(dailyClosures.id, input.id) : eq(dailyClosures.closureDate, input.date!);
    const [existing] = await db.select().from(dailyClosures).where(where).limit(1);
    if (!existing || (input.date && existing.closureDate !== input.date)) {
      throw new ApiHttpError(404, "Cierre diario no encontrado");
    }
    await db.execute(sql`select public.lock_operational_day(${getCurrentFarmId()}::uuid, ${existing.closureDate}::date)`);
    const [row] = await db.update(dailyClosures)
      .set({ status: "reabierto", reopenedBy: input.actorId, reopenedAt: new Date(), reopenReason: input.reason })
      .where(eq(dailyClosures.id, existing.id)).returning();
    if (!row) throw new ApiHttpError(404, "Cierre diario no encontrado");
    return row;
  });
}
