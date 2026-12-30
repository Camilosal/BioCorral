/**
 * El lote vivo, convertido en el punto de partida de la calculadora.
 *
 * La pantalla pedía a mano cuántos animales hay y qué etapa usar, y el productor —que ya tiene sus lotes
 * registrados— terminaba escribiendo de memoria un número que la app sabía. Este módulo lee los lotes activos de
 * la granja y les pone edad en semanas, etapa nutricional y animales vivos, con los mismos dos helpers que ya
 * resuelven el ciclo de vida de las aves (`ageInWeeks`, `stageForAge` en `lifecycle.ts`) sobre las etapas
 * publicadas de `NUTRITION_STAGES`: no hay una segunda regla de semanas acá.
 *
 * Lo que NO hace: no decide la mezcla ni toca precios. Si la edad cae fuera de las ventanas publicadas —un lote
 * sin fecha de inicio, o una especie cuya tabla termina antes— devuelve la etapa en `null` y la pantalla deja
 * elegirla, en vez de asignar la última que cupo.
 */
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { broilerBatches } from "@/db/schema";
import { getCurrentFarmId } from "@/db/tenant-context";
import { NUTRITION_STAGES } from "@/lib/configuration/nutrition-master";
import { ageInWeeks, stageForAge } from "@/lib/lifecycle";
import { isFeedingSpecies, type FeedingSpecies } from "@/lib/species";

/** Etapa resuelta desde la edad: `null` cuando la tabla publicada no cubre esa semana. */
export function etapaDeEdad(especie: FeedingSpecies, semanas: number): { stageKey: string; stageLabel: string } | null {
  if (!Number.isFinite(semanas)) return null;
  const filas = NUTRITION_STAGES.filter((s) => s.species === especie).map((s) => ({
    id: s.stageKey, value: s.stageLabel, minWeeks: s.minWeeks, maxWeeks: s.maxWeeks,
  }));
  const etapa = stageForAge(filas, semanas);
  return etapa ? { stageKey: etapa.id, stageLabel: etapa.value } : null;
}

/** Un lote que todavía come: con su edad, su etapa y cuántos animales hay que multiplicar. */
export interface LoteFormulador {
  id: string;
  /** Código del lote (`L-2026-03`), que es como el productor lo nombra en el galpón. */
  nombre: string;
  especie: FeedingSpecies;
  etapa: string | null;
  etapaLabel: string | null;
  semanas: number;
  animales: number;
}

/**
 * Los lotes vivos de la granja, del más viejo al más nuevo. `activo` y `listo_sacrificio` siguen comiendo —un
 * lote listo todavía no se faenó—; `vendido` y `faena` ya no tienen ración que calcular.
 */
export async function leerLotesVivos(farmId: string = getCurrentFarmId()): Promise<LoteFormulador[]> {
  const filas = await db
    .select({
      id: broilerBatches.id,
      nombre: broilerBatches.code,
      especie: broilerBatches.species,
      startDate: broilerBatches.startDate,
      animales: broilerBatches.currentQuantity,
    })
    .from(broilerBatches)
    .where(and(
      eq(broilerBatches.farmId, farmId),
      inArray(broilerBatches.status, ["activo", "listo_sacrificio"]),
    ))
    .orderBy(broilerBatches.startDate, broilerBatches.code);

  return filas.flatMap((f): LoteFormulador[] => {
    if (!isFeedingSpecies(f.especie)) return [];
    const semanas = ageInWeeks(f.startDate);
    const etapa = Number.isFinite(semanas) ? etapaDeEdad(f.especie, semanas) : null;
    return [{
      id: f.id,
      nombre: f.nombre,
      especie: f.especie,
      etapa: etapa?.stageKey ?? null,
      etapaLabel: etapa?.stageLabel ?? null,
      semanas,
      animales: f.animales,
    }];
  });
}
