/**
 * Une el vocabulario canónico de etapas con las etapas que la finca publicó.
 *
 * La calculadora entera trabaja con `stageKey` (`gallina_postura`) y `feed_programs` cuelga de `catalogos.id`,
 * que es una fila que cada finca escribió con su propio nombre y su propia ventana de semanas. Nadie unía los
 * dos mundos: sin este resolver, guardar una mezcla sería imposible.
 *
 * Decide por solapamiento de semanas, no por pareo de texto, y **pregunta en el empate**. El sembrado canónico
 * (`STARTER_STAGE_PROGRAMS`) coincide al día con `stage-nutrition-references.json`, así que parear por nombre
 * funcionaba hasta que alguien publicara «Levante 6-20», que cabría en dos etapas a la vez. Adivinar ahí
 * escribiría un programa de alimentación sobre una etapa que el productor no eligió; preguntar cuesta un clic.
 *
 * Lo que NO hace: no crea la fila de `catalogos`. La app no inventa etapas del productor.
 */
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { catalogos } from "@/db/schema";
import { NUTRITION_STAGES } from "@/lib/configuration/nutrition-master";
import { getStageSpecies, type FeedingSpecies } from "@/lib/feeding/stage-species";

const SIN_FIN = Number.POSITIVE_INFINITY;
type ClienteLectura = Pick<typeof db, "select">;

export interface EtapaDeFinca {
  id: string;
  value: string;
  minWeeks: number | null;
  maxWeeks: number | null;
}

export type ResolucionEtapa =
  | { ok: true; stageCatalogoId: string; etapa: { id: string; value: string } }
  | { ok: false; motivo: "sin_etapa" | "ambigua"; etapas: EtapaDeFinca[] };

/** Semanas en común entre la ventana canónica y la publicada; 0 si no se tocan. */
function solapamiento(aMin: number, aMax: number, bMin: number, bMax: number): number {
  return Math.max(0, Math.min(aMax, bMax) - Math.max(aMin, bMin));
}

export async function resolverEtapaDeStageKey(
  farmId: string,
  especie: FeedingSpecies,
  stageKey: string,
  client: ClienteLectura = db,
): Promise<ResolucionEtapa> {
  const canonica = NUTRITION_STAGES.find((s) => s.species === especie && s.stageKey === stageKey) ?? null;
  if (!canonica) return { ok: false, motivo: "sin_etapa", etapas: [] };

  const filas = await client
    .select({
      id: catalogos.id, value: catalogos.value, tipo: catalogos.tipo,
      minWeeks: catalogos.minWeeks, maxWeeks: catalogos.maxWeeks,
    })
    .from(catalogos)
    .where(and(
      eq(catalogos.farmId, farmId),
      eq(catalogos.category, "etapa_crecimiento"),
      eq(catalogos.isActive, true),
    ));

  // `getStageSpecies` ya cubre las filas legacy sin `tipo` (stage-species.ts:19-36); no comparar `tipo` a mano.
  const deLaEspecie = filas.filter((f) => getStageSpecies(f) === especie).map(aProyeccion);
  const aMin = canonica.minWeeks ?? 0;
  const aMax = canonica.maxWeeks ?? SIN_FIN;

  const puntuadas = deLaEspecie
    .map((f) => ({ f, puntos: solapamiento(aMin, aMax, f.minWeeks ?? 0, f.maxWeeks ?? SIN_FIN) }))
    .filter((x) => x.puntos > 0);

  if (puntuadas.length === 0) return { ok: false, motivo: "sin_etapa", etapas: deLaEspecie };
  const mejor = Math.max(...puntuadas.map((x) => x.puntos));
  const empatadas = puntuadas.filter((x) => x.puntos === mejor);
  if (empatadas.length > 1) return { ok: false, motivo: "ambigua", etapas: empatadas.map((x) => x.f) };

  const ganadora = empatadas[0].f;
  return { ok: true, stageCatalogoId: ganadora.id, etapa: { id: ganadora.id, value: ganadora.value } };
}

/** Un solo proyector: la lista que se devuelve en el error tiene la misma forma que la etapa resuelta. */
function aProyeccion(
  f: { id: string; value: string; minWeeks: number | null; maxWeeks: number | null },
): EtapaDeFinca {
  return { id: f.id, value: f.value, minWeeks: f.minWeeks, maxWeeks: f.maxWeeks };
}
