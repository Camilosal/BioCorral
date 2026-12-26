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
import { feedInventory, feedMasterNotices } from "@/db/schema";
import { runWithFarmContext } from "@/db/tenant-context";
import {
  leerCamposDerivados, round2, valorDelMaestroPara,
  type FeedDerivedColumn, type StandardFeedItem,
} from "@/lib/feeding/standard-feed-catalog";

export interface ResultadoPropagacion {
  propagadas: number;
  avisos: number;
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
 * Reescribe las celdas derivadas de las bodegas de `ig` en todas las granjas y deja un aviso por
 * (granja, columna cambiada) — `feed_master_notices.column_name` es singular para que el acuse pueda ser
 * parcial. Nunca lanza: una granja que falla se registra en `fallidas` y no convierte en 500 una edición del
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
  const salida: ResultadoPropagacion = { propagadas: 0, avisos: 0, fallidas: [] };
  if (pares.length === 0 && !args.retirado && !args.noUsar) return salida;

  const granjas = await controlDb.execute(sql.raw("SELECT id FROM farms ORDER BY created_at"));
  const farmIds = (granjas as unknown as { rows: Array<{ id: string }> }).rows.map((r) => r.id);

  for (const farmId of farmIds) {
    try {
      const tocadas = await runWithFarmContext(farmId, async () =>
        db.transaction(async (tx) => {
          const bodegas = await tx.select().from(feedInventory)
            .where(eq(feedInventory.standardCatalogId, args.ig));
          const porColumna: Record<string, number> = {};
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
              porColumna[maestro] = (porColumna[maestro] ?? 0) + 1;
            }
            if (Object.keys(nuevo).length === 0) continue;
            await tx.update(feedInventory).set(nuevo).where(eq(feedInventory.id, bodega.id));
            salida.propagadas += Object.keys(nuevo).length;
          }
          return { bodegas: bodegas.length, porColumna };
        }));

      const avisos: Array<{ columna: string; antes: string; despues: string; n: number }> = [];
      for (const [maestro, n] of Object.entries(tocadas.porColumna)) {
        const bodegaCol = MAESTRO_A_BODEGA[maestro] as FeedDerivedColumn;
        avisos.push({
          columna: maestro,
          antes: String(valorDelMaestroPara(bodegaCol, args.itemAntes) ?? ""),
          despues: String(valorDelMaestroPara(bodegaCol, args.itemDespues) ?? ""),
          n,
        });
      }
      if ((args.retirado || args.noUsar) && tocadas.bodegas > 0) {
        // Solo las granjas que tienen esta fila en bodega reciben el aviso: medido en `gallinero_ci`, hay 132
        // filas en `farms` y una retirada que avisara a todas llenaría de pendientes la pantalla de quien no
        // compra ese ingrediente. La plataforma no puede preguntar `feed_inventory` directo (el rol de control
        // no tiene SELECT ahí), por eso el conteo sale de la propia pasada por granja.
        avisos.push({
          columna: args.retirado ? "status" : "sanitaryStatus",
          antes: args.retirado ? "published" : "",
          despues: args.retirado ? "retirada" : "NO USAR",
          n: tocadas.bodegas,
        });
      }
      for (const aviso of avisos) {
        // Lo escribe la plataforma, no la granja: por eso `feed_master_notices` lleva una política a nombre de
        // `gallinero_control_role` además de la de la granja (`tests/reference-catalog-migrations.test.ts`).
        await controlDb.insert(feedMasterNotices).values({
          farmId,
          masterId: args.ig,
          columnName: aviso.columna,
          valueBefore: aviso.antes,
          valueAfter: aviso.despues,
          bodegasAfectadas: aviso.n,
        });
        salida.avisos += 1;
      }
    } catch (error) {
      salida.fallidas.push({ farmId, error: error instanceof Error ? error.message : String(error) });
    }
  }
  return salida;
}
