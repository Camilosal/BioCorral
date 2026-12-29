/**
 * Propagación de una edición del maestro a las bodegas que la heredaron (spec B0 §5, tarea 7).
 *
 * El doble candado es lo que impide que la plataforma pise un número medido por el granjero: se reemplaza una
 * celda **solo si** sigue declarada en `nutrition_profile.derivedFromMaster` (candado 1) **y** el valor guardado
 * coincide con el que el maestro tenía antes del cambio, tras `round2` (candado 2). Una celda cerrada junto con
 * su bodega (los cierres diarios guardan su propia instantánea en `daily_closures.summary_snapshot`) nunca se
 * recalcula: acá no se toca `daily_closures`.
 *
 * El trabajo por celda se hace **como la granja**, dentro de su contexto RLS, porque el rol de plataforma no
 * tiene privilegios sobre `feed_inventory` (medido con `has_table_privilege('gallinero_control_role', …)` =
 * `false`); las granjas se descubren leyendo `farms` con `controlDb`, que sí puede. La alternativa era darle a
 * la plataforma lectura de todo el inventario de todas las granjas.
 */
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { controlDb } from "@/db/control";
import { feedInventory } from "@/db/schema";
import { runWithFarmContext } from "@/db/tenant-context";
import {
  leerCamposDerivados, round2, valorDelMaestroPara,
  type FeedDerivedColumn, type StandardFeedItem,
} from "@/lib/feeding/standard-feed-catalog";

export interface ResultadoPropagacion {
  propagadas: number;
  fallidas: Array<{ farmId: string; error: string }>;
}

/**
 * Columna del maestro → columna de bodega que ese mismo número alimenta. **No es identidad:**
 * `crudeProteinDmPct` (maestro, base seca) alimenta `crudeProteinPct` (bodega, tal cual) a través de
 * `crudeProteinAsFedPct`, y `COLUMNAS_DERIVABLES_DEL_MAESTRO` está escrita con nombres de **bodega**. Filtrar el
 * diff del maestro contra ese arreglo sin traducir descartaría la proteína en silencio — la celda no se propaga
 * y el test sigue verde. `totalPhosphorusDmPct` y `fatDmPct` no tienen columna de bodega derivable: se quedan
 * sin propagar a propósito, no por olvido. El tipado (`FeedDerivedColumn`) ya imposibilita un valor fuera de la
 * lista cerrada; que las ocho estén cubiertas lo ancla `tests/feed-master-propagation.test.ts`.
 */
export const MAESTRO_A_BODEGA: Record<string, FeedDerivedColumn | undefined> = {
  dryMatterPct: "dryMatterPct",
  crudeProteinDmPct: "crudeProteinPct",
  energyKcalKgDm: "energyKcalKgDm",
  calciumDmPct: "calciumDmPct",
  availablePhosphorusDmPct: "availablePhosphorusDmPct",
  lysineDigDmPct: "lysineDigDmPct",
  metCysDigDmPct: "metCysDigDmPct",
  crudeFiberDmPct: "crudeFiberDmPct",
};

/**
 * Vacío con vacío sí casa (la bodega nunca se desvió); vacío con número no. Sin esta fila, un hueco del maestro
 * contra una celda vacía de bodega daba `round2(NaN) !== round2(NaN)` y el caso se descartaba en silencio.
 */
function coincideConElMaestro(guardado: unknown, antes: number | null): boolean {
  const vacio = (x: unknown) => x === null || x === undefined || String(x).trim() === "";
  if (vacio(guardado) || antes === null) return vacio(guardado) && antes === null;
  const g = Number(guardado);
  return Number.isFinite(g) && round2(g) === round2(antes);
}

/**
 * Reescribe las celdas derivadas de las bodegas de `ig` en todas las granjas. Nunca lanza: una granja que falla se registra en `fallidas` y no convierte en 500 una edición del
 * maestro que ya está commiteada.
 */
export async function propagarCambioAlMaestro(args: {
  ig: string;
  columnas: string[];
  itemAntes: StandardFeedItem;
  itemDespues: StandardFeedItem;
  retirado: boolean;
  noUsar: boolean;
}): Promise<ResultadoPropagacion> {
  const pares = args.columnas
    .map((c) => [c, MAESTRO_A_BODEGA[c]] as const)
    .filter((par): par is [string, FeedDerivedColumn] => par[1] !== undefined);
  const salida: ResultadoPropagacion = { propagadas: 0, fallidas: [] };
  if (pares.length === 0 && !args.retirado && !args.noUsar) return salida;

  const granjas = await controlDb.execute(sql.raw("SELECT id FROM farms ORDER BY created_at"));
  const farmIds = (granjas as unknown as { rows: Array<{ id: string }> }).rows.map((r) => r.id);

  for (const farmId of farmIds) {
    try {
      await runWithFarmContext(farmId, async () =>
        db.transaction(async (tx) => {
          const bodegas = await tx.select().from(feedInventory)
            .where(eq(feedInventory.standardCatalogId, args.ig));
          for (const bodega of bodegas) {
            const declaradas = new Set<string>(leerCamposDerivados(bodega.nutritionProfile));
            const nuevo: Record<string, unknown> = {};
            for (const [maestro, bodegaCol] of pares) {
              if (!declaradas.has(bodegaCol)) continue;              // candado 1: sigue declarada derivada
              const antes = valorDelMaestroPara(bodegaCol, args.itemAntes);
              const despues = valorDelMaestroPara(bodegaCol, args.itemDespues);
              if (despues === null) continue;                        // sin dato nuevo no se borra un número
              const guardado = (bodega as unknown as Record<string, string | null>)[bodegaCol];
              if (!coincideConElMaestro(guardado, antes)) continue;  // candado 2: el número es suyo
              // `toFixed(2)` no es cosmético: `feed_inventory` guarda estas ocho columnas como
              // `numeric(5,2)`/`numeric(7,2)` y el candado 2 compara `round2(guardado)`. Dejar más decimales
              // desajustaría el candado en la pasada siguiente.
              nuevo[bodegaCol] = despues.toFixed(2);
            }
            if (Object.keys(nuevo).length === 0) continue;
            await tx.update(feedInventory).set(nuevo).where(eq(feedInventory.id, bodega.id));
            salida.propagadas += Object.keys(nuevo).length;
          }
        }));
    } catch (error) {
      salida.fallidas.push({ farmId, error: error instanceof Error ? error.message : String(error) });
    }
  }
  return salida;
}
