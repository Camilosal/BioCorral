import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { appSettings, broilerBatches, farmLocations, feedInventory, feedMovements, transactions } from "@/db/schema";
import { ApiHttpError } from "@/lib/api-handler";
import { todayColombiaIso } from "@/lib/date-validation";
import { isPurchasedFeedCategory } from "@/lib/feed-classification";
import { resolveExpenseClassification } from "@/lib/finance/standard-expense-catalog";
import { normalizeFeedingSpecies } from "@/lib/species";
import { AUTO_CONSUME_PROGRAMS_KEY, runFeedProgramCatchup } from "./runProgram";

export interface RegisterFeedMovementOptions {
  id?: string;
  isOfflineSync?: boolean;
}

export interface RegisterFeedMovementResult {
  inserted: typeof feedMovements.$inferSelect;
  feedName: string;
  feedUnit: string;
  feedCost: string | null;
  resolvedLocationName: string | null;
  deduplicated: boolean;
}

/**
 * Servicio único transaccional para movimientos de alimento (entradas y consumos)
 * invocado por `/api/produccion/alimentacion/movimientos` y `/api/sync/batch`.
 */
export async function registerFeedMovement(
  body: Record<string, any>,
  options: RegisterFeedMovementOptions = {},
): Promise<RegisterFeedMovementResult> {
  const recordId =
    typeof options.id === "string" && options.id.trim()
      ? options.id.trim()
      : typeof body.id === "string" && body.id.trim()
        ? body.id.trim()
        : undefined;

  if (recordId) {
    const [existing] = await db
      .select()
      .from(feedMovements)
      .where(eq(feedMovements.id, recordId));
    if (existing) {
      return {
        inserted: existing,
        feedName: "",
        feedUnit: "",
        feedCost: existing.unitCost,
        resolvedLocationName: null,
        deduplicated: true,
      };
    }
  }

  const qty = Number(body.quantity);
  if (!Number.isFinite(qty) || qty <= 0) {
    throw new ApiHttpError(400, "Cantidad inválida");
  }
  if (typeof body.isEntry !== "boolean") {
    throw new ApiHttpError(400, "Tipo de movimiento inválido");
  }
  if (typeof body.feedId !== "string" || !body.feedId.trim()) {
    throw new ApiHttpError(400, "Alimento requerido");
  }
  if (!body.isEntry && !body.locationId) {
    throw new ApiHttpError(400, "Selecciona el lugar al que se suministró el alimento");
  }

  let resolvedLocationName: string | null = null;
  if (body.locationId) {
    const [location] = await db
      .select({
        id: farmLocations.id,
        name: farmLocations.name,
        status: farmLocations.status,
        operationalStatus: farmLocations.operationalStatus,
      })
      .from(farmLocations)
      .where(eq(farmLocations.id, String(body.locationId)));

    if (
      !location ||
      location.status !== "activa" ||
      (!body.isEntry && ["restringida", "fuera_servicio"].includes(location.operationalStatus))
    ) {
      throw new ApiHttpError(400, "Selecciona un lugar activo y disponible");
    }
    resolvedLocationName = location.name;
  }

  if (
    typeof body.date !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(body.date) ||
    Number.isNaN(new Date(`${body.date}T00:00:00.000Z`).getTime()) ||
    new Date(`${body.date}T00:00:00.000Z`).toISOString().slice(0, 10) !== body.date
  ) {
    throw new ApiHttpError(400, "Fecha inválida");
  }

  const maxAllowedUtc = new Date().toISOString().slice(0, 10);
  const maxAllowedCo = todayColombiaIso();
  if (body.date > maxAllowedUtc && body.date > maxAllowedCo) {
    throw new ApiHttpError(400, "No se pueden registrar movimientos de alimento en una fecha futura");
  }

  const isConsumption = !body.isEntry && (!body.movementType || body.movementType === "consumo_manual");
  if (isConsumption && (body.batchId || body.productionPurpose === "postura_huevo")) {
    const [mode] = await db.select({ value: appSettings.value, confirmedAt: appSettings.confirmedAt })
      .from(appSettings).where(eq(appSettings.key, AUTO_CONSUME_PROGRAMS_KEY));
    if (mode?.value === "true" && mode.confirmedAt) {
      throw new ApiHttpError(409, "Desactiva el descuento automático en Catálogos, Datos de la granja, Alimentación para registrar consumo medido");
    }
  }

  // Materializar consumos pendientes del programa antes de aplicar el movimiento manual
  await runFeedProgramCatchup();

  const created = await db.transaction(async (tx) => {
    const [feed] = await tx
      .select()
      .from(feedInventory)
      .where(eq(feedInventory.id, body.feedId))
      .for("update");

    if (!feed) {
      throw new ApiHttpError(404, "Alimento no encontrado");
    }

    if (!body.isEntry && qty > Number(feed.currentStock)) {
      throw new ApiHttpError(
        400,
        `Stock insuficiente: ${feed.name} solo tiene ${feed.currentStock} ${feed.unit}`,
      );
    }

    const batchId = isConsumption && typeof body.batchId === "string" && body.batchId ? body.batchId : null;
    let species = normalizeFeedingSpecies(body.species);
    let productionPurpose: string | null = null;
    if (isConsumption && body.productionPurpose === "postura_huevo") {
      species ??= "gallina";
      if (!["gallina", "codorniz", "pato"].includes(species)) {
        throw new ApiHttpError(400, "Selecciona una especie de postura");
      }
      productionPurpose = "postura_huevo";
    }
    if (batchId) {
      if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(batchId)) throw new ApiHttpError(400, "Lote inválido");
      const [batch] = await tx.select().from(broilerBatches).where(eq(broilerBatches.id, batchId));
      if (!batch || batch.locationId !== body.locationId || (batch.startDate && body.date < batch.startDate)) {
        throw new ApiHttpError(400, "El lote debe corresponder al lugar y la fecha del consumo");
      }
      species = normalizeFeedingSpecies(batch.species);
      productionPurpose = batch.purpose === "postura_huevo" || batch.purpose === "engorde_carne" ? batch.purpose : null;
    }

    if (productionPurpose && species && body.locationId) {
      const [alreadyDeducted] = await tx.select({ id: feedMovements.id }).from(feedMovements).where(and(
        eq(feedMovements.feedId, feed.id), eq(feedMovements.locationId, body.locationId),
        eq(feedMovements.species, species), eq(feedMovements.date, body.date), eq(feedMovements.autoGenerated, true),
      )).limit(1);
      if (alreadyDeducted) {
        throw new ApiHttpError(409, "Esta fecha y lugar ya tienen un descuento automático del mismo alimento");
      }
    }

    const [inserted] = await tx
      .insert(feedMovements)
      .values({
        id: recordId || undefined,
        feedId: body.feedId,
        quantity: String(body.quantity),
        isEntry: body.isEntry,
        movementType: body.movementType || (body.isEntry ? "compra" : "consumo_manual"),
        autoGenerated: false,
        stageCatalogoId: body.stageCatalogoId || null,
        henCount: body.henCount || null,
        species, batchId, productionPurpose,
        unitCost: body.isEntry ? null : feed.costPerUnit,
        locationId: body.locationId || null,
        date: body.date,
        notes: body.notes || null,
      })
      .returning();

    await tx
      .update(feedInventory)
      .set({
        currentStock: body.isEntry
          ? sql`(${feedInventory.currentStock}::numeric + ${qty})`
          : sql`(${feedInventory.currentStock}::numeric - ${qty})`,
        updatedAt: new Date(),
      })
      .where(eq(feedInventory.id, body.feedId));

    if (body.isEntry && isPurchasedFeedCategory(feed.category) && Number(feed.costPerUnit) > 0) {
      const amount = (qty * Number(feed.costPerUnit)).toFixed(2);
      const description = options.isOfflineSync
        ? `Compra de ${body.quantity} ${feed.unit} de ${feed.name} (offline sync)`
        : `Compra de ${body.quantity} ${feed.unit} de ${feed.name}`;
      const resolvedFeedTx = resolveExpenseClassification({
        type: "egreso",
        category: "Compra de alimento",
        sourceType: "alimento",
        description,
      });
      await tx.insert(transactions).values({
        date: body.date,
        type: "egreso",
        category: "Compra de alimento",
        description,
        amount,
        quantity: String(body.quantity),
        unitPrice: feed.costPerUnit,
        unit: feed.unit,
        counterparty: feed.supplier || null,
        sourceType: "alimento",
        sourceId: inserted.id,
        species: body.species || null,
        locationId: body.locationId || null,
        batchId: body.batchId || null,
        expenseCatalogId: resolvedFeedTx.expenseCatalogId,
        expenseFamily: resolvedFeedTx.expenseFamily,
        expenseConcept: resolvedFeedTx.expenseConcept,
        expenseTreatment: resolvedFeedTx.expenseTreatment,
        expenseDriver: resolvedFeedTx.expenseDriver,
      });
    }

    return {
      inserted,
      feedName: feed.name,
      feedUnit: feed.unit,
      feedCost: Number(feed.costPerUnit) > 0 ? feed.costPerUnit : null,
    };
  });

  return {
    ...created,
    resolvedLocationName,
    deduplicated: false,
  };
}
