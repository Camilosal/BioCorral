import { NextResponse } from "next/server";
import { db } from "@/db";
import { eggProduction, mortalityRecords, feedMovements, feedInventory, hens } from "@/db/schema";
import { sql, eq, and, gte, desc, lt } from "drizzle-orm";
import { withApiHandler, safeParseJson } from "@/lib/api-handler";
import { computeAnimalInventory } from "@/lib/animal-inventory";
import { normalizeFeedQuantityToKg } from "@/lib/feeding/units";

export const GET = withApiHandler(async () => {
  try {
    const hace30Dias = new Date();
    hace30Dias.setDate(hace30Dias.getDate() - 30);
    const hace30DiasStr = hace30Dias.toISOString().split("T")[0];

    const [produccionMes] = await db
      .select({ total: sql<number>`sum(${eggProduction.totalCollected})` })
      .from(eggProduction)
      .where(gte(eggProduction.date, hace30DiasStr));

    const [mortalidadMes] = await db
      .select({ total: sql<number>`sum(${mortalityRecords.quantity})` })
      .from(mortalityRecords)
      .where(gte(mortalityRecords.date, hace30DiasStr));

    const consumoAlimentoMesRows = await db
      .select({ unit: feedInventory.unit, quantity: sql<string>`coalesce(sum(${feedMovements.quantity}::numeric), 0)::text`, movementCount: sql<number>`count(*)::int` })
      .from(feedMovements)
      .innerJoin(feedInventory, eq(feedMovements.feedId, feedInventory.id))
      .where(and(eq(feedMovements.isEntry, false), gte(feedMovements.date, hace30DiasStr)))
      .groupBy(feedInventory.unit);
    const consumoAlimentoMesMass = consumoAlimentoMesRows.map((row) => ({ ...normalizeFeedQuantityToKg(row.quantity, row.unit), movementCount: row.movementCount }));
    const consumoAlimentoMesUnconvertedMovements = consumoAlimentoMesMass.filter((row) => !row.isConvertible).reduce((sum, row) => sum + row.movementCount, 0);
    const consumoAlimentoMesKg = consumoAlimentoMesUnconvertedMovements > 0 ? null
      : Number(consumoAlimentoMesMass.reduce((sum, row) => sum + (row.quantityKg ?? 0), 0).toFixed(3));

    const [totalGallinas] = await db
      .select({ count: sql<number>`count(*)` })
      .from(hens)
      .where(eq(hens.status, "activa"));

    const productividad = totalGallinas?.count ? 
      Number(produccionMes?.total || 0) / Number(totalGallinas?.count || 1) : 0;

    const animals = await computeAnimalInventory();

    return NextResponse.json({
      produccionMes: Number(produccionMes?.total || 0),
      mortalidadMes: Number(mortalidadMes?.total || 0),
      consumoAlimentoMes: consumoAlimentoMesKg,
      consumoAlimentoMesKg: consumoAlimentoMesKg,
      unconvertedFeedMovements: consumoAlimentoMesUnconvertedMovements,
      totalGallinas: Number(totalGallinas?.count || 0),
      totalAnimals: animals.summary.totalAnimals,
      totalBirds: animals.summary.totalBirds,
      species: animals.species,
      productividad: productividad.toFixed(2),
    });
  } catch (error) {
    console.error("Error en resumen analisis:", error);
    return NextResponse.json(
      { error: "Error al obtener resumen de análisis" },
      { status: 500 }
    );
  }
});
