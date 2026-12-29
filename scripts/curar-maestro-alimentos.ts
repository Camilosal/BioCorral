/**
 * Curación en masa del maestro de alimentos por el mismo camino escrito que usa la pantalla.
 *
 * Por qué existe: la curaduría vive en la tabla desde B0 (`scripts/load-feed-master-csv.ts` se niega a
 * recargar sobre filas curadas) y la pantalla `/configuracion/maestro-alimentos` edita celda por celda. Una
 * tanda de decenas de filas —como la energía por familia del 27-dic— no se cura a mano sin perder el hilo de
 * las citas, y copiar el `UPDATE` de la ruta en un script partiría en dos el contrato del candado y del
 * historial. Este script llama a `aplicarEdicionMaestro` (validación + `FOR UPDATE` + `UPDATE` +
 * `feed_master_edits`, todo en la transacción de la ruta) y a `propagarCambioAlMaestro` (doble candado sobre
 * las bodegas que heredaron la celda). Lo que aporta es solo la tanda declarada y el resumen.
 *
 * Seguridad del comando:
 * - Sin `--apply` es DRY-RUN: lee cada fila, la valida con el guard real y muestra el diff. No escribe.
 * - `--apply` exige `--curador=<uuid>`: la historia registra quién curó, así que el que firma se nombra en la
 *   línea de comandos y no se inventa acá (`feed_master_edits.edited_by` no tiene FK a propósito).
 * - `esperado: null`: el candado optimista existe para una pantalla que puede tener la fila abierta horas.
 *   Acá la lectura y el `UPDATE` ocurren en la misma transacción bajo `FOR UPDATE`, que es el candado que sí
 *   aplica; no hay estado previo de la interfaz que comparar.
 * - Cada fila es su propia transacción: una que falla se cuenta en `fallidas` y la tanda sigue (misma regla
 *   que `apply-reference-to-farms.ts`). El proceso sale con código 1 si algo falló.
 *
 * Uso:
 *   DATABASE_URL=<url> CONTROL_DATABASE_URL=<url> npx tsx --tsconfig tsconfig.cli.json scripts/curar-maestro-alimentos.ts --tanda=energia
 *   ... scripts/curar-maestro-alimentos.ts --tanda=energia --apply --curador=<uuid>
 */
import { controlDb } from "@/db/control";
import { feedMasterItems } from "@/db/schema";
import { eq } from "drizzle-orm";
import { dbRowToStandardFeedItem, invalidateFeedMasterCache } from "@/lib/feeding/feed-master-repository";
import { aplicarEdicionMaestro, diffDeCeldas, normalizarFuentesPorCampo, validarEnvioMaestro } from "@/lib/feeding/feed-master-editable";
import { propagarCambioAlMaestro } from "@/lib/feeding/feed-master-propagation";
import { CELDA_NUTRICIONAL, ETIQUETAS } from "@/lib/feeding/feed-master-fields";
import {
  armarPatch, TANDAS, validarFilaPerfil, type CampoCelda,
} from "@/lib/feeding/feed-master-curation-batches";

interface ResultadoTanda {
  dryRun: boolean;
  filas: number;
  celdas: number;
  bodegasTocadas: number;
  avisos: number;
  sinCambio: string[];
  fallidas: Array<{ ig: string; error: string }>;
}

/** Nombre humano de las celdas nutricionales que realmente cambiaron, para que el log no prometa energía. */
function describirCeldas(columnas: readonly string[]): string {
  const nutrientes = columnas
    .filter((c) => (CELDA_NUTRICIONAL as readonly string[]).includes(c))
    .map((c) => ETIQUETAS[c as CampoCelda]);
  return nutrientes.length > 0 ? nutrientes.join(", ") : "solo procedencia";
}

export async function curarTanda(args: {
  nombre: string;
  apply: boolean;
  curadorId?: string;
}): Promise<ResultadoTanda> {
  const tanda = TANDAS[args.nombre];
  if (!tanda) {
    throw new Error(`Tanda desconocida "${args.nombre}". Disponibles: ${Object.keys(TANDAS).join(", ")}.`);
  }
  const salida: ResultadoTanda = {
    dryRun: !args.apply, filas: 0, celdas: 0, bodegasTocadas: 0, avisos: 0, sinCambio: [], fallidas: [],
  };

  for (const entrada of tanda) {
    try {
      const [fila] = await controlDb.select().from(feedMasterItems).where(eq(feedMasterItems.id, entrada.ig));
      if (!fila) throw new Error("la fila no existe en el maestro");
      // Un perfil se autoafirma por tier (etiqueta / típico / proxy) y eso el guard de celdas no lo sabe leer:
      // rechazar acá, antes de escribir, es lo que impide que un «multi-fuente» de una sola cita entre al
      // maestro con historia firmada.
      if ("celdas" in entrada) {
        const forma = validarFilaPerfil(entrada);
        if (forma.length > 0) throw new Error(`la fila de perfil está mal construida: ${forma.join(" · ")}`);
      }
      // `field_sources` llega del driver como objeto o como la cadena cruda sembrada por SQL; `armarPatch`
      // recibe la forma canónica para no duplicar la regla del guard dentro de un módulo sin base de datos.
      const patch = armarPatch(entrada, {
        publishedRange: fila.publishedRange, fieldVerdict: fila.fieldVerdict,
        fieldSources: normalizarFuentesPorCampo(fila.fieldSources),
      });
      const { errores } = validarEnvioMaestro(patch, fila);
      if (Object.keys(errores).length > 0) throw new Error(`el guard rechaza: ${JSON.stringify(errores)}`);
      const columnas = Object.keys(diffDeCeldas(fila, patch));
      if (columnas.length === 0) {
        salida.sinCambio.push(entrada.ig);
        console.log(`sin cambio ${entrada.ig}`);
        continue;
      }
      if (!args.apply) {
        salida.filas += 1;
        salida.celdas += columnas.length;
        console.log(`propondria ${entrada.ig} ${entrada.nombre}: ${columnas.join(", ")}`);
        continue;
      }

      const editada = await aplicarEdicionMaestro({
        ig: entrada.ig, enviado: patch, esperado: null, curadorId: args.curadorId ?? "",
      });
      if (editada.errores) throw new Error(`rechazada al escribir: ${JSON.stringify(editada.errores)}`);
      const cambiadas = editada.columnas ?? [];
      salida.filas += 1;
      salida.celdas += cambiadas.length;

      const propagacion = await propagarCambioAlMaestro({
        ig: entrada.ig,
        columnas: cambiadas,
        itemAntes: dbRowToStandardFeedItem(editada.antes),
        itemDespues: dbRowToStandardFeedItem(editada.fila),
        retirado: false,
        noUsar: false,
      });
      salida.bodegasTocadas += propagacion.propagadas;
      salida.avisos += propagacion.avisos;
      for (const f of propagacion.fallidas) {
        console.error(`  granja fallida ${f.farmId}: ${f.error}`);
      }
      console.log(
        `curada ${entrada.ig} ${entrada.nombre}: ${describirCeldas(cambiadas)} · ${cambiadas.length} celdas`
        + ` · celdas de bodega ${propagacion.propagadas} · avisos ${propagacion.avisos}`,
      );
    } catch (error) {
      salida.fallidas.push({ ig: entrada.ig, error: error instanceof Error ? error.message : String(error) });
      console.error(`fallo ${entrada.ig}:`, error instanceof Error ? error.message : String(error));
    }
  }

  // Después del commit de todas las filas. En el proceso del script la caché muere con el proceso; se
  // invalida igual porque el mismo comando corre contra una base que un servidor puede tener en caché y el
  // costo de omitirlo es servir el maestro viejo hasta que venza el TTL.
  if (args.apply && salida.celdas > 0) invalidateFeedMasterCache();
  return salida;
}

function parseArgs(argv: readonly string[]) {
  return {
    nombre: argv.find((a) => a.startsWith("--tanda="))?.slice("--tanda=".length) ?? "energia",
    apply: argv.includes("--apply"),
    curadorId: argv.find((a) => a.startsWith("--curador="))?.slice("--curador=".length),
  };
}

const isDirectExecution = Boolean(process.argv[1] && process.argv[1].endsWith("curar-maestro-alimentos.ts"));
if (isDirectExecution) {
  (async () => {
    const args = parseArgs(process.argv.slice(2));
    if (args.apply && !args.curadorId) {
      console.error("--apply necesita --curador=<uuid>: la historia registra quién curó.");
      process.exit(2);
    }
    const resultado = await curarTanda(args);
    console.log(JSON.stringify(resultado, null, 2));
    process.exit(resultado.fallidas.length > 0 ? 1 : 0);
  })().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
