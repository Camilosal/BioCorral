/**
 * Fusión del catálogo con la despensa: cada ficha de la granja queda con TODOS sus números.
 *
 * El defecto que esto cierra es estructural, no de digitación. Hasta ahora el formulador resolvía la fila en
 * cada petición: tomaba el nutriente de `feed_master_items` y solo usaba la ficha donde el productor había
 * digitado, así que un mismo ingrediente tenía dos dueños —editar el catálogo movía la ración de una granja que
 * nunca tocó su ficha— y dos sacos del mismo IG en la misma bodega (IG-004 en Granja Iwagé: Pollitas Iniciación
 * $3.200 y Pollo Inicio $3.100) se resolvían por la fecha de edición, es decir por el azar del orden de lectura.
 *
 * Esta función copia una vez, sobre la fila del productor, y después el catálogo ya no participa del cálculo.
 * La tanda (`fusionarFichasConCatalogo`) pone al día lo que ya estaba registrado; `fusionarFichaRecien` corre el
 * mismo plan sobre un saco que nace, para que lo registrado mañana no llegue a la mezcla con menos datos que lo
 * registrado hoy. Reglas, cada una con su prueba en `tests/fusion-una-fuente.test.ts`:
 *
 * 1. **Rellena huecos, nunca pisa un dato digitado.** Si la ficha afirma un número, ese número se queda aunque
 *    el catálogo diga otro. Perder lo que el productor midió sería cambiar un defecto por una pérdida.
 * 2. **La proteína se escribe ya convertida a base materia seca** (`crude_protein_dm_pct`) y la escala de su
 *    propia fila queda declarada en `protein_basis`. La conversión deja de ocurrir en tiempo de petición: se
 *    puede mirar, corregir y auditar sin volver a calcular nada.
 * 3. **Idempotente.** Volver a correrla no duplica ni mueve cifras. Lo único que se recalcula es la proteína
 *    derivada de un `crude_protein_pct` digitado, porque esa es cálculo del propio saco.
 * 4. **No borra ni inventa.** Si ninguna de las dos tablas tiene el dato, el hueco se reporta como hueco.
 * 5. **Sin vínculo al catálogo no hay nada que copiar**: la ficha ya es el dato.
 *
 * Cada fila es su propio `UPDATE`: una rechazada por un candado o un check se cuenta en `fallidas` y la tanda
 * sigue. `dryRun` deja el plan sin escribir, que es como se mira una despensa real antes de tocarla; quien lo
 * usa es el CLI (`scripts/fusion-alimentos.ts`), que arranca en seco y exige `--apply` para escribir.
 */
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { feedInventory } from "@/db/schema";
import { getCurrentFarmId } from "@/db/tenant-context";
import {
  CAMPOS_DE_FICHA, fusionarPerfil, numeroLegible,
  type PerfilFicha, type PerfilNumerico,
} from "@/lib/feeding/ficha-perfil";
import { getFeedMasterSnapshot, invalidateFeedMasterCache } from "@/lib/feeding/feed-master-repository";
import type { StandardFeedItem } from "@/lib/feeding/standard-feed-catalog";

/** Dueño del valor que quedó en la fila. `declarada`/`asumida_por_humedad` describen la escala de la proteína. */
export type ProcedenciaDeValor =
  | "ficha" | "ficha_convertida" | "catalogo" | "vacio" | "declarada" | "asumida_por_humedad";

/** `db` o la transacción del alta: la fusión escribe donde le digan que escriba. */
type DbExecutor = Pick<typeof db, "select" | "update">;

/** Clave de `profile_source`: los ocho nutrientes, el tope de uso y la escala de la proteína. */
export type CampoFusionado =
  | "dryMatterPct" | "crudeProteinDmPct" | "energyKcalKgDm" | "calciumDmPct"
  | "availablePhosphorusDmPct" | "crudeFiberDmPct" | "lysineDigDmPct" | "metCysDigDmPct"
  | "maxInclusionPct" | "escalaProteina";

/** Columna de `feed_inventory` donde vive cada campo fusionado. */
const COLUMNA: Record<CampoFusionado, keyof typeof feedInventory.$inferInsert> = {
  dryMatterPct: "dryMatterPct",
  crudeProteinDmPct: "crudeProteinDmPct",
  energyKcalKgDm: "energyKcalKgDm",
  calciumDmPct: "calciumDmPct",
  availablePhosphorusDmPct: "availablePhosphorusDmPct",
  crudeFiberDmPct: "crudeFiberDmPct",
  lysineDigDmPct: "lysineDigDmPct",
  metCysDigDmPct: "metCysDigDmPct",
  maxInclusionPct: "maxInclusionPct",
  escalaProteina: "proteinBasis",
};

export interface FusionFila {
  id: string;
  nombre: string;
  ig: string | null;
  /** Campo → valor escrito, para que el dry-run se lea sin abrir la BD. */
  copias: Partial<Record<CampoFusionado, string>>;
  /** Campos sin valor en la ficha ni en el catálogo: trabajo de despensa, no de curatoría. */
  huecos: CampoFusionado[];
}

export interface ResultadoFusion {
  dryRun: boolean;
  fichas: number;
  actualizadas: number;
  camposEscritos: number;
  /** Fichas sin `standard_catalog_id`: no tienen de dónde copiar porque ya son el dato. */
  sinVinculo: number;
  /** Fichas ligadas a un IG que el catálogo no publica: conservan lo suyo, el catálogo calla. */
  igNoPublicado: number;
  fallidas: Array<{ id: string; nombre: string; error: string }>;
  detalle: FusionFila[];
}

/** `numeric(*,2)`: se escribe con sus dos decimales para que releer la fila dé exactamente lo fusionado. */
function texto(valor: number): string {
  return valor.toFixed(2);
}

/** Las ocho columnas del maestro que la ficha puede heredar (el maestro ya las trae en base materia seca). */
function perfilDelMaestro(item: StandardFeedItem | null): PerfilNumerico {
  if (!item) {
    return {
      dryMatterPct: null, crudeProteinDmPct: null, energyKcalKgDm: null, calciumDmPct: null,
      availablePhosphorusDmPct: null, crudeFiberDmPct: null, lysineDigDmPct: null, metCysDigDmPct: null,
    };
  }
  return {
    dryMatterPct: item.dryMatterPct,
    crudeProteinDmPct: item.crudeProteinDmPct,
    energyKcalKgDm: item.energyKcalKgDm,
    calciumDmPct: item.calciumDmPct,
    availablePhosphorusDmPct: item.availablePhosphorusDmPct,
    crudeFiberDmPct: item.crudeFiberDmPct,
    lysineDigDmPct: item.lysineDigDmPct,
    metCysDigDmPct: item.metCysDigDmPct,
  };
}

/**
 * La ficha como la ve el resolutor de siempre. La fila puede traer la proteína digitada en cualquier escala
 * (`crude_protein_pct` + `protein_basis`) o venir directa en base materia seca de una fusión anterior; el
 * segundo caso se entrega como `crude_protein_pct` con escala `ms`, que es por donde `fusionarPerfil` la deja
 * pasar sin tocarla.
 */
function fichaDesdeFila(fila: typeof feedInventory.$inferSelect): PerfilFicha {
  const digitada = numeroLegible(fila.crudeProteinPct);
  const enMateriaSeca = numeroLegible(fila.crudeProteinDmPct);
  const declarada = fila.proteinBasis === "ms" || fila.proteinBasis === "fresco" ? fila.proteinBasis : undefined;
  return {
    ig: fila.standardCatalogId,
    nombre: fila.name,
    dryMatterPct: numeroLegible(fila.dryMatterPct),
    crudeProteinPct: digitada ?? enMateriaSeca,
    energyKcalKgDm: numeroLegible(fila.energyKcalKgDm),
    calciumDmPct: numeroLegible(fila.calciumDmPct),
    availablePhosphorusDmPct: numeroLegible(fila.availablePhosphorusDmPct),
    crudeFiberDmPct: numeroLegible(fila.crudeFiberDmPct),
    lysineDigDmPct: numeroLegible(fila.lysineDigDmPct),
    metCysDigDmPct: numeroLegible(fila.metCysDigDmPct),
    escala: digitada !== null ? declarada : "ms",
  };
}

/** Decide qué se escribe en una ficha y con qué procedencia. No toca la BD: la llama `fusionarUnaFila`. */
function planDeFusion(fila: typeof feedInventory.$inferSelect, item: StandardFeedItem | null): {
  set: Record<string, unknown>;
  fuente: Partial<Record<CampoFusionado, ProcedenciaDeValor>>;
  fusion: FusionFila;
} {
  const ficha = fichaDesdeFila(fila);
  const { perfil, origen, escala } = fusionarPerfil(perfilDelMaestro(item), ficha);
  const proteinaDigitada = numeroLegible(fila.crudeProteinPct) !== null;
  const previa = (fila.profileSource ?? {}) as Partial<Record<CampoFusionado, string>>;

  const set: Record<string, unknown> = {};
  const fuente: Partial<Record<CampoFusionado, ProcedenciaDeValor>> = {};
  const copias: FusionFila["copias"] = {};
  const huecos: FusionFila["huecos"] = [];

  for (const campo of CAMPOS_DE_FICHA) {
    const guardado = numeroLegible(fila[COLUMNA[campo] as keyof typeof fila]);
    const valor = perfil[campo];
    if (guardado !== null && !(campo === "crudeProteinDmPct" && proteinaDigitada)) {
      fuente[campo] = (previa[campo] as ProcedenciaDeValor) ?? "ficha"; // regla 1: no se pisa ni se le cambia el dueño
      continue;
    }
    if (valor === null) {
      if (guardado === null) huecos.push(campo);
      fuente[campo] = guardado !== null ? "ficha" : "vacio";
      continue;
    }
    // Regla 3: la proteína derivada del saco sí se recalcula; lo demás entra solo donde había hueco.
    if (guardado !== null && Number(texto(guardado)) === Number(texto(valor))) {
      fuente[campo] = (previa[campo] as ProcedenciaDeValor) ?? "ficha";
      continue;
    }
    set[COLUMNA[campo]] = texto(valor);
    copias[campo] = texto(valor);
    fuente[campo] = origen[campo] === "maestro"
      ? "catalogo"
      : (campo === "crudeProteinDmPct" && escala === "fresco" ? "ficha_convertida" : "ficha");
  }

  const tope = item?.maxInclusionPct ?? null;
  if (numeroLegible(fila.maxInclusionPct) === null) {
    if (tope === null) huecos.push("maxInclusionPct");
    else {
      set[COLUMNA.maxInclusionPct] = texto(tope);
      copias.maxInclusionPct = texto(tope);
      fuente.maxInclusionPct = "catalogo";
    }
  } else {
    fuente.maxInclusionPct = (previa.maxInclusionPct as ProcedenciaDeValor) ?? "ficha";
  }

  // La escala se escribe cuando no estaba: es el supuesto que hoy decide `escalaPorDefecto` en cada petición.
  // Queda marcada como `asumida_por_humedad` para que la pantalla pueda decir «esto no lo declaraste tú».
  const declarada = fila.proteinBasis === "ms" || fila.proteinBasis === "fresco";
  fuente.escalaProteina = declarada ? "declarada" : "asumida_por_humedad";
  if (!declarada) {
    set[COLUMNA.escalaProteina] = escala;
    copias.escalaProteina = escala;
  }

  // Especie y sanidad también viajan con la fila: mientras vivan solo en el catálogo, el cálculo sigue teniendo
  // dos fuentes —y son las dos columnas que deciden si la fila puede entrar a la mezcla de esta granja.
  if ((fila.allowedSpecies ?? []).length === 0 && (item?.targetSpecies.length ?? 0) > 0) {
    set.allowedSpecies = item!.targetSpecies;
  }
  if (!fila.sanitaryStatus && item?.sanitaryStatus) set.sanitaryStatus = item.sanitaryStatus;

  return {
    set,
    fuente,
    fusion: { id: fila.id, nombre: fila.name, ig: fila.standardCatalogId, copias, huecos },
  };
}

async function fusionarUnaFila(
  fila: typeof feedInventory.$inferSelect,
  item: StandardFeedItem | null,
  dryRun: boolean,
  executor: DbExecutor = db,
): Promise<{ fusion: FusionFila; escritas: number }> {
  const { set, fuente, fusion } = planDeFusion(fila, item);
  // `allowedSpecies`/`sanitaryStatus` son columnas sin clave de nutriente: su dueño no se registra en
  // `profile_source`, se ve en la propia fila.
  const escritas = Object.keys(set).filter((k) => k !== "allowedSpecies" && k !== "sanitaryStatus").length;
  if (escritas === 0) return { fusion, escritas: 0 };

  const anterior = (fila.profileSource ?? {}) as Record<string, string>;
  if (!dryRun) {
    // El filtro de granja va escrito en el WHERE: donde RLS no alcanza —CI como superusuario, CLIs fuera del
    // contexto de granja— el WHERE es lo único que separa dos fincas.
    await executor.update(feedInventory).set({ ...set, profileSource: { ...anterior, ...fuente } }).where(
      and(eq(feedInventory.id, fila.id), eq(feedInventory.farmId, fila.farmId)),
    );
  }
  return { fusion, escritas };
}

/**
 * Fusiona el saco que acaba de crearse, con las mismas reglas de la tanda.
 *
 * Se llama dentro de la transacción del alta —por eso recibe el ejecutor, no usa el `db` global— y resuelve el
 * hueco que deja la firma anterior: un `INSERT` nuevo copia los nutrientes del catálogo en las columnas de
 * bodega, pero no el tope de uso ni la escala de la proteína, y deja `profile_source` vacío. Con el motor leyendo
 * solo la fila, eso tiene dos consecuencias peores que un dato faltante: la clase pierde su tope (un carbonato
 * sin el 10 % del catálogo entra a la mezcla en cualquier proporción) y la pantalla no puede decir de dónde
 * salió cada número. Y donde la ficha llega todavía más coja —sin nutrientes— pasa lo que nadie espera de un
 * alta: registrar un saco quita el ingrediente, porque una fila reemplaza a su clase del catálogo.
 *
 * Una ficha sin `standard_catalog_id` no se toca: es la regla 5 de la tanda, no hay de dónde copiar.
 */
export async function fusionarFichaRecien(
  executor: DbExecutor,
  fichaId: string,
  farmId: string = getCurrentFarmId(),
): Promise<void> {
  const [fila] = await executor.select().from(feedInventory)
    .where(and(eq(feedInventory.id, fichaId), eq(feedInventory.farmId, farmId)));
  if (!fila?.standardCatalogId) return;

  const { items } = await getFeedMasterSnapshot();
  await fusionarUnaFila(fila, items.find((i) => i.id === fila.standardCatalogId) ?? null, false, executor);
}

/**
 * Copia el catálogo en las fichas de una granja. Escribe salvo que se le pida `dryRun`: el nombre de la función
 * dice lo que hace, y la cautela le corresponde a quien la llama desde la línea de comandos.
 */
export async function fusionarFichasConCatalogo(
  farmId: string = getCurrentFarmId(),
  opts?: { dryRun?: boolean },
): Promise<ResultadoFusion> {
  const dryRun = opts?.dryRun ?? false;
  invalidateFeedMasterCache();
  const { items } = await getFeedMasterSnapshot();
  const porIg = new Map(items.map((i) => [i.id, i]));

  const filas = await db.select().from(feedInventory)
    .where(eq(feedInventory.farmId, farmId))
    .orderBy(asc(feedInventory.standardCatalogId), asc(feedInventory.name));

  const resultado: ResultadoFusion = {
    dryRun, fichas: filas.length, actualizadas: 0, camposEscritos: 0, sinVinculo: 0, igNoPublicado: 0,
    fallidas: [], detalle: [],
  };

  for (const fila of filas) {
    if (!fila.standardCatalogId) {
      resultado.sinVinculo += 1; // regla 5: la ficha sin clase no se fusiona, ya es el dato
      continue;
    }
    const item = porIg.get(fila.standardCatalogId) ?? null;
    if (!item) resultado.igNoPublicado += 1;
    try {
      const { fusion, escritas } = await fusionarUnaFila(fila, item, dryRun);
      resultado.detalle.push(fusion);
      if (escritas > 0) {
        resultado.actualizadas += 1;
        resultado.camposEscritos += escritas;
      }
    } catch (error) {
      resultado.fallidas.push({
        id: fila.id, nombre: fila.name, error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return resultado;
}
