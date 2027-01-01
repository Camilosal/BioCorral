/**
 * Guardar la mezcla elegida y activarla como programa de su etapa.
 *
 * El cuerpo del request trae la **cadena de consulta** de la calculadora, no las filas. Guardar lo que el
 * navegador dice que vio permitiría registrar un plato que el motor no puede servir: recalculá con la misma
 * consulta (`baseDesdeConsulta`) y las tres copias del número —`insumos`, `feed_diet_items`, `feed_programs`—
 * salen de un solo cálculo. `docs/plan-dietas-guardadas.md` §4.1.
 *
 * Todo el reemplazo del programa va en una sola transacción, tomada con la misma llave adaptativa que usa el
 * catch-up (`runProgram.ts`): activar mientras se materializa el día dejaría un programa a medias.
 */
import { and, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { feedDiets, feedDietItems, feedInventory } from "@/db/schema";
import { getCurrentFarmId } from "@/db/tenant-context";
import { calcularRacion } from "@/lib/feeding/diet-calculator";
import { baseDesdeConsulta, leerConsultaRacion, type ConsultaRacion } from "@/lib/feeding/diet-query";
import { idsDelMaestro } from "@/lib/feeding/feed-master-repository";
import { type ClientePrograma, reemplazarPrograma, validarPrograma } from "@/lib/feeding/program-apply";
import { costoAnimalDia } from "@/lib/feeding/racion-rebano";
import { markFeedingProgramsReviewed } from "@/lib/feeding/review";
import { resolverEtapaDeStageKey, type EtapaDeFinca } from "@/lib/feeding/stage-catalog-resolver";
import { proximoDiaDeConsumo } from "@/lib/feeding/runProgram";
import { hashExportToken } from "@/lib/export/auth";

export type { ConsultaRacion };

export type OrigenPrecio = "bodega" | "declarado" | "referencia";

/** Fila ya reducida a lo que se persiste en `feed_diet_items`. */
export type LineaGuardada = {
  /** La clave de fila que usó el LP: `feed_inventory.id` si vino de la despensa, `IG-###` si vino del maestro. */
  ig: string;
  nombre: string;
  gramosPorAnimal: number;
  participacionTalCualPct: number;
  precioKgTalCual: number;
  deLaFinca: boolean;
  origenPrecio: OrigenPrecio;
  camposEstimados: string[];
  /** Lo escribe `resolverSacos`: null hasta saber en qué saco de la finca cae la clase. */
  feedInventoryId: string | null;
};

export type DietaConLineas = (typeof feedDiets.$inferSelect) & { lineas: LineaGuardada[] };

export type GuardarDietaInput = {
  nombre: string;
  /** La cadena de consulta, tal cual la arma `aQuery`. No un objeto: ver §2.1 de la spec. */
  consulta: string;
  loteId: string | null;
  animales: number;
  origenBorradorToken: string | null;
};

export type ResultadoGuardado =
  | { ok: true; dieta: DietaConLineas; descontaraDesde: string }
  | { ok: false; status: 400 | 404; error: string }
  | {
    ok: false; status: 409; error: string;
    motivo: "sin_etapa" | "ambigua" | "conflicto"; etapas: EtapaDeFinca[];
  };

/** `lote` y `id` de dieta llegan por URL y se comparan antes de tocar la tabla. */
export const ES_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Un id imposible y un id que no es de esta finca son la misma noticia para el productor; la ruta y el lib la
 *  comparten para que la pantalla no muestre dos redacciones del mismo 404. */
export const NO_EXISTE = { error: "Esa mezcla no existe en tu finca." };
const PATRON_TOKEN = /^[A-Za-z0-9_-]{32}$/;

/** `precios` es `ReadonlyMap`; JSON lo convierte en `{}`. Se aplan acá y solo acá. */
function insumosDe(c: ConsultaRacion): Record<string, unknown> {
  return { ...c, precios: c.precios === undefined ? null : Object.fromEntries(c.precios) };
}

/** Drizzle envuelve el error de Postgres en `Failed query: …` y el nombre de la restricción queda en `cause`. */
function textoDelError(e: unknown): string {
  const partes: string[] = [];
  let actual: unknown = e;
  for (let i = 0; i < 5 && actual; i++) {
    partes.push(actual instanceof Error ? actual.message : String(actual));
    actual = (actual as { cause?: unknown }).cause;
  }
  return partes.join(" ");
}

export function parsearPlato(body: unknown): { ok: true; input: GuardarDietaInput } | { ok: false; error: string } {
  if (typeof body !== "object" || body === null) return { ok: false, error: "El cuerpo debe ser un objeto JSON." };
  const b = body as Record<string, unknown>;
  const nombre = typeof b.nombre === "string" ? b.nombre.trim() : "";
  if (nombre.length === 0 || nombre.length > 120) return { ok: false, error: "Ponle un nombre a la mezcla (1 a 120 caracteres)." };
  const consulta = typeof b.consulta === "string" ? b.consulta.trim() : "";
  if (consulta.length === 0 || consulta.length > 4000) {
    return { ok: false, error: "Falta `consulta`: sin la cadena de la calculadora no hay mezcla que recalcular." };
  }
  const animales = Number(b.animales);
  if (!Number.isInteger(animales) || animales <= 0 || animales > 1_000_000) {
    return { ok: false, error: "`animales` debe ser un entero mayor que 0." };
  }
  return {
    ok: true,
    input: {
      nombre, consulta, animales,
      loteId: typeof b.lote === "string" && ES_UUID.test(b.lote) ? b.lote : null,
      origenBorradorToken: typeof b.origenBorradorToken === "string" && PATRON_TOKEN.test(b.origenBorradorToken)
        ? b.origenBorradorToken : null,
    },
  };
}

/**
 * Saco de cada fila. `linea.ig` es la clave que usó el LP: uuid ⇒ es `feed_inventory.id` (la fila es un saco de
 * la finca); `IG-###` ⇒ puede que la finca ya tenga un saco de esa clase, y si no, se funda uno con el precio
 * que el productor declaró para esa fila.
 *
 * La fila uuid ajena se rechaza en vez de ignorarse: aceptar una id que no es de la finca escribiría un
 * programa que descuenta el inventario de otra granja.
 */
async function resolverSacos(
  tx: ClientePrograma, farmId: string, lineas: LineaGuardada[],
): Promise<{ ok: true } | { ok: false; error: string }> {
  const ids = lineas.map((l) => l.ig).filter((ig) => ES_UUID.test(ig));
  const deLaFinca = ids.length === 0 ? [] : await tx.select({ id: feedInventory.id }).from(feedInventory)
    .where(and(eq(feedInventory.farmId, farmId), inArray(feedInventory.id, ids)));
  const validos = new Set(deLaFinca.map((f) => f.id));
  const ajeno = lineas.find((l) => ES_UUID.test(l.ig) && !validos.has(l.ig));
  if (ajeno) return { ok: false, error: `«${ajeno.nombre}» no es un alimento de tu inventario.` };

  const clases = [...new Set(lineas.map((l) => l.ig).filter((ig) => !ES_UUID.test(ig)))];
  const existentes = clases.length === 0 ? [] : await tx.select({
    id: feedInventory.id, standardCatalogId: feedInventory.standardCatalogId,
  }).from(feedInventory)
    .where(and(eq(feedInventory.farmId, farmId), inArray(feedInventory.standardCatalogId, clases)));
  const porClase = new Map(existentes.map((f) => [f.standardCatalogId as string, f.id]));

  for (const linea of lineas) {
    if (ES_UUID.test(linea.ig)) { linea.feedInventoryId = linea.ig; continue; }
    const conocido = porClase.get(linea.ig);
    if (conocido) { linea.feedInventoryId = conocido; continue; }
    if (linea.precioKgTalCual <= 0) {
      return { ok: false, error: `«${linea.nombre}» no tiene saco en tu inventario y no hay precio con el que fundarlo.` };
    }
    const [creado] = await tx.insert(feedInventory).values({
      farmId, standardCatalogId: linea.ig, name: linea.nombre, unit: "kg",
      costPerUnit: linea.precioKgTalCual.toFixed(4), currentStock: "0",
    }).returning({ id: feedInventory.id });
    porClase.set(linea.ig, creado.id);
    linea.feedInventoryId = creado.id;
  }
  return { ok: true };
}

/**
 * Filas del plato convertidas en entradas de programa. Dos filas pueden caer en el mismo saco (el maíz del
 * lote y el maíz del catálogo) y `normalizeProgramEntries` rechaza repetir `feedId`, así que se suman acá.
 * `percentage` en 0 no es un dato falso: le pide al normalizador que lo derive de los gramos.
 */
function fusionarPorSaco(lineas: LineaGuardada[]): { feedId: string; dailyAmountPerHen: number; percentage: number }[] {
  const sumas = new Map<string, number>();
  for (const l of lineas) {
    if (l.feedInventoryId === null || l.gramosPorAnimal <= 0) continue;
    sumas.set(l.feedInventoryId, (sumas.get(l.feedInventoryId) ?? 0) + l.gramosPorAnimal);
  }
  return [...sumas].map(([feedId, gramos]) => ({ feedId, percentage: 0, dailyAmountPerHen: gramos }));
}

/**
 * Transacción tomada con la misma llave adaptativa del catch-up (`runProgram.ts`): activar mientras se
 * materializa el día dejaría un programa a medias. Un solo sitio escribe el `pg_advisory_xact_lock` porque
 * guardar, reactivar y cobrar el día tienen que pelearse por la MISMA llave; si una de las tres se toma la
 * transacción por su cuenta, las escrituras del programa de una etapa se entrelazan.
 */
export async function conLockDePrograma<T>(farmId: string, fn: (tx: ClientePrograma) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${"feed-program:" + farmId}, 0))`);
    return fn(tx);
  });
}

export async function guardarYActivar(input: GuardarDietaInput): Promise<ResultadoGuardado> {
  const farmId = getCurrentFarmId();

  const leida = leerConsultaRacion(new URLSearchParams(input.consulta), {
    precioObligatorio: false, idsDelMaestro: await idsDelMaestro(),
  });
  if (!leida.ok) return { ok: false, status: 400, error: leida.mensaje };
  const consulta = leida.consulta;
  if (!consulta.stageKey) return { ok: false, status: 400, error: "Di la etapa antes de guardar la mezcla." };

  const resolucion = await resolverEtapaDeStageKey(farmId, consulta.especie, consulta.stageKey);
  if (!resolucion.ok) {
    const lista = resolucion.etapas.map((e) => e.value).join(", ");
    return {
      ok: false, status: 409, motivo: resolucion.motivo, etapas: resolucion.etapas,
      error: resolucion.motivo === "ambigua"
        ? `«${consulta.stageKey}» le cabe a más de una etapa tuya. Elige cuál: ${lista}.`
        : `No tienes publicada la etapa «${consulta.stageKey}». Tus etapas de ${consulta.especie}: ${lista || "ninguna"}.`,
    };
  }

  // Recálculo servidor: `insumos`, `feed_diet_items` y `feed_programs` salen del mismo número, no de tres
  // declaraciones que puedan discrepar.
  const racion = await calcularRacion(baseDesdeConsulta(consulta));
  const perfil = racion.formulacion.perfil;
  if (racion.formulacion.estado !== "optimada") {
    return { ok: false, status: 400, error: racion.formulacion.motivo ?? "La mezcla no cerró con esos alimentos y precios." };
  }
  if (perfil === null) return { ok: false, status: 400, error: "La mezcla no tiene perfil: no hay costo que registrar." };

  const gramos = racion.consumoDiarioGTalCual;
  const linea: LineaGuardada[] = racion.formulacion.lineas.map((l) => {
    const origen = racion.origenes.porIngrediente[l.ig];
    const declarado = consulta.precios?.get(l.clase ?? l.ig) ?? consulta.precios?.get(l.ig);
    return {
      ig: l.ig, nombre: l.nombre,
      gramosPorAnimal: (l.participacionTalCualPct / 100) * gramos,
      participacionTalCualPct: l.participacionTalCualPct,
      precioKgTalCual: l.precioKgTalCual, deLaFinca: l.deLaFinca,
      origenPrecio: origen?.precioDeBodega ? "bodega" : declarado !== undefined ? "declarado" : "referencia",
      camposEstimados: origen?.deFicha ?? [],
      feedInventoryId: null,
    };
  });

  const guardado = await conLockDePrograma(farmId, async (tx) => {
    const resuelto = await resolverSacos(tx, farmId, linea);
    if (!resuelto.ok) throw new Error(resuelto.error);

    const [rev] = await tx.select({ n: sql<number>`coalesce(max(${feedDiets.revision}), 0)::int` }).from(feedDiets)
      .where(and(eq(feedDiets.farmId, farmId), eq(feedDiets.stageKey, consulta.stageKey!)));

    // Degradar ANTES de insertar: el índice único parcial no es diferido, así que una segunda mezcla aún no
    // nacida chocaría contra la activa si el orden fuera el inverso. Y degradar, no borrar: la historia de qué
    // se dio de comer sobrevive al reemplazo (§2.1).
    await tx.update(feedDiets).set({ estado: "reemplazada", updatedAt: new Date() })
      .where(and(eq(feedDiets.farmId, farmId), eq(feedDiets.stageCatalogoId, resolucion.stageCatalogoId),
        eq(feedDiets.estado, "activa")));

    const [dieta] = await tx.insert(feedDiets).values({
      farmId, nombre: input.nombre, especie: consulta.especie, stageKey: consulta.stageKey!,
      stageCatalogoId: resolucion.stageCatalogoId, batchId: input.loteId,
      gramosPorAnimal: gramos.toFixed(2), animales: input.animales,
      costoKgTalCual: perfil.costoKgTalCual.toFixed(4),
      costoAnimalDia: costoAnimalDia(perfil.costoKgTalCual, gramos).toFixed(4),
      insumos: insumosDe(consulta), revision: rev.n + 1, estado: "activa",
      origenBorradorHash: input.origenBorradorToken ? hashExportToken(input.origenBorradorToken) : null,
      activatedAt: new Date(),
    }).returning();

    await tx.insert(feedDietItems).values(linea.map((l, i) => ({
      farmId, dietId: dieta.id, ordinal: i, ig: l.ig, feedInventoryId: l.feedInventoryId, nombre: l.nombre,
      gramosPorAnimal: l.gramosPorAnimal.toFixed(2), participacionTalCualPct: l.participacionTalCualPct.toFixed(2),
      precioKgTalCual: l.precioKgTalCual.toFixed(4), deLaFinca: l.deLaFinca,
      origenPrecio: l.origenPrecio, camposEstimados: l.camposEstimados,
    })));

    const entradas = fusionarPorSaco(linea);
    if (entradas.length === 0) throw new Error("El plato no tiene ninguna fila con gramos que servir.");
    const valido = await validarPrograma(entradas, tx);
    if (!valido.ok) throw new Error(valido.error);
    await reemplazarPrograma(tx, resolucion.stageCatalogoId, valido.entries);
    return { dieta, linea };
  }).catch((e: unknown): { error: string; conflicto: boolean } => {
    const msg = textoDelError(e);
    // El índice único parcial es el backstop de dos guardados concurrentes, no el mecanismo.
    if (/feed_diets_unica_activa_idx/.test(msg)) {
      return { conflicto: true, error: "Otra mezcla se activó al mismo tiempo en esta etapa. Vuelve a intentar." };
    }
    return { conflicto: false, error: e instanceof Error ? e.message : msg };
  });

  if ("error" in guardado) {
    return guardado.conflicto
      ? { ok: false, status: 409, error: guardado.error, motivo: "conflicto", etapas: [] }
      : { ok: false, status: 400, error: guardado.error };
  }

  await markFeedingProgramsReviewed(farmId);   // fuera de la transacción, como hace la ruta de programas hoy
  return {
    ok: true,
    dieta: { ...guardado.dieta, lineas: guardado.linea },
    descontaraDesde: await proximoDiaDeConsumo(),
  };
}

/**
 * Fila de `feed_diet_items` reducida al renglón que pinta la pantalla. Vive en un solo sitio porque `activarDieta`
 * necesita la misma forma: si la lista y la reactivación proyectaran distinto, el productor reactivaría algo que
 * no es lo que vio.
 */
export function proyectarLinea(item: typeof feedDietItems.$inferSelect): LineaGuardada {
  return {
    ig: item.ig, nombre: item.nombre, gramosPorAnimal: Number(item.gramosPorAnimal),
    participacionTalCualPct: Number(item.participacionTalCualPct),
    precioKgTalCual: item.precioKgTalCual === null ? 0 : Number(item.precioKgTalCual),
    deLaFinca: item.deLaFinca, origenPrecio: item.origenPrecio as OrigenPrecio,
    camposEstimados: (item.camposEstimados as string[]) ?? [], feedInventoryId: item.feedInventoryId,
  };
}

/**
 * Lo que la pantalla pinta. Las claves de dinero van en camelCase exacto porque `FINANCE_ONLY_FIELDS` compara en
 * minúsculas sobre las claves de la respuesta (`api-handler.ts:43`), y `insumos` no sale: la cadena cruda de la
 * consulta ya quedó en la tabla para recomputar, no para re-pintar.
 */
export type DietaResumen = {
  id: string; nombre: string; especie: string; stageKey: string; revision: number; estado: string;
  gramosPorAnimal: string; animales: number; costoKgTalCual: string; costoAnimalDia: string;
  createdAt: string; activatedAt: string | null; lineas: LineaGuardada[];
};

/**
 * Mezclas de la finca, más nuevas primero, con `descontaraDesde` al lado: la lista existe para responder «qué
 * estoy dando y desde cuándo me lo cobran», y separar las dos respuestas invita a que el día-prometido discrepe
 * del que el catch-up cumple.
 *
 * Una sola consulta con `leftJoin` porque la pantalla se abre en el galpón con señal mala: un `select` de renglones
 * por dieta sería N+1 sobre un listado que el productor mira de paso.
 */
export async function listarDietas(
  filtro: { stageKey?: string; loteId?: string }, limite = 20,
): Promise<{ dietas: DietaResumen[]; descontaraDesde: string }> {
  const farmId = getCurrentFarmId();
  const condiciones = [eq(feedDiets.farmId, farmId)];
  if (filtro.stageKey) condiciones.push(eq(feedDiets.stageKey, filtro.stageKey));
  if (filtro.loteId) condiciones.push(eq(feedDiets.batchId, filtro.loteId));

  const filas = await db.select({ dieta: feedDiets, item: feedDietItems }).from(feedDiets)
    .leftJoin(feedDietItems, and(eq(feedDietItems.dietId, feedDiets.id), eq(feedDietItems.farmId, farmId)))
    .where(and(...condiciones))
    // `createdAt`, no `revision`: la revisión numera una etapa, así que ordenar por ella cruzaría las etapas y
    // el recorte de la cláusula `limit` se llevaría los platos viejos de una etapa antes que los de otra.
    .orderBy(desc(feedDiets.createdAt))
    .limit(limite * 40);

  const porDieta = new Map<string, DietaResumen>();
  for (const f of filas) {
    if (!f.dieta) continue;
    const existente = porDieta.get(f.dieta.id) ?? {
      id: f.dieta.id, nombre: f.dieta.nombre, especie: f.dieta.especie, stageKey: f.dieta.stageKey,
      revision: f.dieta.revision, estado: f.dieta.estado, gramosPorAnimal: f.dieta.gramosPorAnimal,
      animales: f.dieta.animales, costoKgTalCual: f.dieta.costoKgTalCual,
      costoAnimalDia: f.dieta.costoAnimalDia, createdAt: f.dieta.createdAt.toISOString(),
      activatedAt: f.dieta.activatedAt?.toISOString() ?? null, lineas: [] as LineaGuardada[],
    };
    if (f.item) existente.lineas.push(proyectarLinea(f.item));
    porDieta.set(f.dieta.id, existente);
  }
  return {
    dietas: [...porDieta.values()].slice(0, limite),
    descontaraDesde: await proximoDiaDeConsumo(),
  };
}

/**
 * Reactivar una mezcla guardada. **No recalcula**: re-aplica la instantánea de `feed_diet_items`, que es lo que el
 * productor vio cuando eligió. Recalcular con la bodega de hoy serviría un plato distinto del que aprobó —y con
 * precio distinto— sin avisarle nada.
 *
 * Lo que sí puede haber cambiado es el mundo alrededor del plato: el saco se retiró de Inventarios o la etapa
 * perdió su publicación. Esos casos son 409, no 400; el productor no escribió nada malo en esta petición.
 */
export async function activarDieta(id: string): Promise<ResultadoGuardado> {
  const farmId = getCurrentFarmId();
  const [dieta] = await db.select().from(feedDiets)
    .where(and(eq(feedDiets.farmId, farmId), eq(feedDiets.id, id)));
  if (!dieta) return { ok: false, status: 404, error: NO_EXISTE.error };
  // `stage_catalogo_id` es `on delete set null`: si la etapa se borró, el programa no tiene a quién escribirse.
  // Se saca a constante porque el narrowing de una propiedad no sobrevive al closures de la transacción.
  const stageId = dieta.stageCatalogoId;
  if (!stageId) {
    return {
      ok: false, status: 409, motivo: "sin_etapa", etapas: [],
      error: `La mezcla «${dieta.nombre}» perdió su etapa: vuelve a calcularla.`,
    };
  }
  const items = await db.select().from(feedDietItems)
    .where(and(eq(feedDietItems.farmId, farmId), eq(feedDietItems.dietId, id)));
  const lineas = items.map(proyectarLinea);

  // `feed_inventory_id` es `on delete set null`, así que el plato queda sin saco cuando el productor lo retira de
  // Inventarios. Reaplicar sin esa fila serviría una mezcla distinta a la que eligió, por eso se pregunta.
  const huerfana = lineas.find((l) => l.gramosPorAnimal > 0 && l.feedInventoryId === null);
  if (huerfana) {
    return {
      ok: false, status: 409, motivo: "conflicto", etapas: [],
      error: `«${huerfana.nombre}» ya no tiene saco en tu inventario: calcula una mezcla nueva.`,
    };
  }

  const activada = await conLockDePrograma<{ dieta: DietaConLineas; descontaraDesde: string }>(farmId, async (tx) => {
    const entradas = fusionarPorSaco(lineas);
    if (entradas.length === 0) throw new Error("Esta mezcla no tiene ninguna fila con gramos que servir.");
    const valido = await validarPrograma(entradas, tx);
    if (!valido.ok) throw new Error(valido.error);

    // Degradar a las demás ANTES de promover: el índice único parcial no es diferido, así que en el orden
    // inverso el `UPDATE` chocaría contra la activa. `ne(id)` deja fuera la que se va a promover, para que
    // reactivar la mezcla que ya manda sea un solo write en vez de degradarse y volverse a subir.
    await tx.update(feedDiets).set({ estado: "reemplazada", updatedAt: new Date() })
      .where(and(eq(feedDiets.farmId, farmId), eq(feedDiets.stageCatalogoId, stageId),
        eq(feedDiets.estado, "activa"), ne(feedDiets.id, id)));
    const [promovida] = await tx.update(feedDiets)
      .set({ estado: "activa", activatedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(feedDiets.farmId, farmId), eq(feedDiets.id, id))).returning();
    if (!promovida) throw new Error("Esa mezcla se retiró mientras la activabas.");

    await reemplazarPrograma(tx, stageId, valido.entries);
    return { dieta: { ...promovida, lineas }, descontaraDesde: await proximoDiaDeConsumo(tx) };
  }).catch((e: unknown): { ok: false; status: 409; error: string; motivo: "conflicto"; etapas: EtapaDeFinca[] } => ({
    ok: false, status: 409, motivo: "conflicto", etapas: [],
    error: e instanceof Error ? e.message : textoDelError(e),
  }));

  if (!("dieta" in activada)) return activada;
  await markFeedingProgramsReviewed(farmId);
  return { ok: true, ...activada };
}

/**
 * Retirar una mezcla del historial. La que está alimentando no se toca: borrarla dejaría el programa de la etapa
 * sin la dieta que lo escribió, y el catch-up seguiría cobrando un plato que ya nadie puede nombrar.
 */
export async function borrarDieta(
  id: string,
): Promise<{ ok: true } | { ok: false; status: 404 | 409; error: string }> {
  const farmId = getCurrentFarmId();
  const [dieta] = await db.select({ id: feedDiets.id, nombre: feedDiets.nombre, estado: feedDiets.estado })
    .from(feedDiets).where(and(eq(feedDiets.farmId, farmId), eq(feedDiets.id, id)));
  if (!dieta) return { ok: false, status: 404, error: NO_EXISTE.error };
  if (dieta.estado === "activa") {
    return {
      ok: false, status: 409,
      error: `«${dieta.nombre}» está alimentando ahora mismo: activa otra mezcla antes de retirarla.`,
    };
  }
  // Los renglones caen por `on delete cascade`; el `farm_id` del filtro es lo que impide retirar la mezcla de
  // otra finca con solo adivinar su id.
  await db.delete(feedDiets).where(and(eq(feedDiets.farmId, farmId), eq(feedDiets.id, id)));
  return { ok: true };
}
