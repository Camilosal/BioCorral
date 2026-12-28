/**
 * Ensamblador de la calculadora de raciones (sub-proyecto B, paso C2).
 *
 * Aquí no hay matemática nueva: el programador lineal vive en `diet-formulator.ts` y la estimación de
 * conversión en `diet-conversion.ts`. Este módulo hace lo que ninguno de los dos puede hacer porque toca la
 * BD —tomar las filas curadas del maestro, sus precios reales de bodega, la etapa declarada y la conversión
 * realmente medida en la granja— y decide, fila por fila, qué se puede afirmar y qué no.
 *
 * Regla que gobierna el archivo: una conversión solo se escala si se conoce la dieta que la produjo. Un FCR
 * medido sin composición de lo echado no se puede trasladar a otra ración, así que se reporta `null` con el
 * motivo en vez de usar la meta de raza como si fuera un dato de la granja.
 */
import { and, eq, gt, gte, inArray, isNotNull, lte } from "drizzle-orm";
import { db } from "@/db";
import { broilerBatches, feedInventory, feedMovements } from "@/db/schema";
import { normalizeFeedQuantityToKg } from "@/lib/feeding/units";
import { getFeedMasterSnapshot } from "@/lib/feeding/feed-master-repository";
import { isFeedCompatibleWithSpecies, type StandardFeedItem } from "@/lib/feeding/standard-feed-catalog";
import { isFreshFeedCategory } from "@/lib/feed-classification";
import {
  formularDieta, type IngredienteFormulable, type RangoEtapa, type ResultadoFormulacion,
} from "@/lib/feeding/diet-formulator";
import {
  costoPorKiloDeProducto, escalarConversion, gramosDiaParaLaMismaEnergia, revisarIngesta,
  type ConversionEstimada, type DensidadEnergetica,
} from "@/lib/feeding/diet-conversion";
import { applyConfirmedNutrition, NUTRITION_STAGES } from "@/lib/configuration/nutrition-master";
import { getSettings } from "@/lib/settings";
import { scoreNutrientContribution, type MetricaNutriente, type StageNutritionRequirement } from "@/lib/feeding/nutrition-validator";
import { loadEggFeedConversion, loadMeasuredGrowth } from "@/lib/analytics/measured-feed-conversion";
import { FEEDING_SPECIES, SPECIES_LABELS, type FeedingSpecies } from "@/lib/species";

/**
 * Especies que pueden tener lote registrado en `broiler_batches`. No es lo mismo que `FeedingSpecies`: el
 * maestro formula para `gallo` y la BD de lotes no tiene ese valor en el enum —lo hace el compilador, no una
 * lista mantenida a mano.
 */
type EspecieDeLote = (typeof broilerBatches.$inferSelect)["species"];

/** Los precios de los supuestos los lee una persona en la pantalla, no un log: separador de miles colombiano. */
const MONEDA = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 });

const CONVERSIONES_DE_CARNE: readonly EspecieDeLote[] = ["pollo", "codorniz", "pato", "conejo", "cuy"];
const CONVERSIONES_DE_HUEVO: readonly EspecieDeLote[] = ["gallina", "codorniz", "pato"];
const tieneCarneMedible = (especie: FeedingSpecies): especie is EspecieDeLote =>
  CONVERSIONES_DE_CARNE.includes(especie as EspecieDeLote);
const tieneHuevoMedible = (especie: FeedingSpecies): especie is EspecieDeLote =>
  CONVERSIONES_DE_HUEVO.includes(especie as EspecieDeLote);

export interface CandidaturaRechazada { ig: string; nombre: string; motivo: string }

export type MetricaBrecha = MetricaNutriente;

export interface BrechaDespensa {
  nutriente: MetricaBrecha;
  /** Rango de la etapa. `null` = sin techo (fósforo disponible solo tiene piso). */
  rangoEtapa: [number, number | null];
  /** Intervalo que alcanza la despensa: [mín, máx] de densidad de sus filas con precio (combinación convexa). */
  alcanzable: [number, number];
}

export interface SugerenciaDespensa {
  ig: string;
  nombre: string;
  /** Texto sin cifras de nutrientes: viaja tal cual al público (spec §3.4). */
  motivo: string;
  /** Verdadero solo si se verificó re-resolviendo con la fila agregada (spec §3.3). */
  cierraLaMezcla: boolean;
}

/** «En palabras» para el motor y para el motivo público: nunca números (spec §7.5). */
export const PALABRA_NUTRIENTE: Record<MetricaBrecha, string> = {
  protein_dm: "la proteína",
  energy_dm: "la energía",
  calcium_dm: "el calcio",
  phosphorus_dm: "el fósforo disponible",
  fiber_dm: "la fibra",
};

const METRICAS_NUTRIENTE: readonly MetricaBrecha[] = [
  "protein_dm", "energy_dm", "calcium_dm", "phosphorus_dm", "fiber_dm",
];

type MetricaRango = {
  nutriente: MetricaBrecha;
  min: number | undefined;
  max: number | undefined;
  valor: (f: IngredienteFormulable) => number | null;
};

function brechasDe(ingredientes: IngredienteFormulable[], rangos: RangoEtapa): BrechaDespensa[] {
  const metricas: MetricaRango[] = [
    { nutriente: "protein_dm", min: rangos.proteinaDmPctMin, max: rangos.proteinaDmPctMax, valor: (f) => f.proteinaDmPct },
    { nutriente: "energy_dm", min: rangos.energiaKcalKgDmMin, max: rangos.energiaKcalKgDmMax, valor: (f) => f.energiaKcalKgDm },
    { nutriente: "calcium_dm", min: rangos.calcioDmPctMin, max: rangos.calcioDmPctMax, valor: (f) => f.calcioDmPct },
    { nutriente: "phosphorus_dm", min: rangos.fosforoDisponibleDmPctMin, max: undefined, valor: (f) => f.fosforoDisponibleDmPct },
    { nutriente: "fiber_dm", min: rangos.fibraDmPctMin, max: rangos.fibraDmPctMax, valor: (f) => f.fibraDmPct },
  ];
  // Solo filas que pueden entrar de verdad: candidatas con precio (el LP excluye el resto por «sin precio»).
  const activas = ingredientes.filter((f) => f.precioKgTalCual > 0 && f.materiaSecaPct > 0);
  const brechas: BrechaDespensa[] = [];
  for (const m of metricas) {
    const valores = activas.map(m.valor).filter((v): v is number => v !== null && Number.isFinite(v));
    if (valores.length === 0) continue;
    const alcanzable: [number, number] = [Math.min(...valores), Math.max(...valores)];
    // Certificado de un solo sentido (spec §3.1): sin intersección es imposible; con intersección y LP roto, la
    // culpa es de topes o fresco y no se nombra un nutriente que no está en falta.
    const porDebajo = m.min !== undefined && alcanzable[1] < m.min;
    const porEncima = m.max !== undefined && alcanzable[0] > m.max;
    if (porDebajo || porEncima) {
      brechas.push({ nutriente: m.nutriente, rangoEtapa: [m.min ?? alcanzable[0], m.max ?? null], alcanzable });
    }
  }
  return brechas;
}

function sugerenciasDe(args: {
  pool: IngredienteFormulable[];
  fuera: IngredienteFormulable[];
  itemsPorId: ReadonlyMap<string, StandardFeedItem>;
  rangos: RangoEtapa;
  brechas: BrechaDespensa[];
}): SugerenciaDespensa[] {
  const puntaje = (f: IngredienteFormulable): number => {
    const item = args.itemsPorId.get(f.ig);
    if (!item) return 0;
    return Math.max(0, ...METRICAS_NUTRIENTE.map((m) => scoreNutrientContribution(m, item)?.score ?? 0));
  };
  // Orden: puntaje del anotador descendente, empate por id ascendente (spec §3.3).
  const orden = [...args.fuera].sort((a, b) => (puntaje(b) - puntaje(a)) || a.ig.localeCompare(b.ig));
  const brechaDe = (f: IngredienteFormulable): MetricaBrecha | null => {
    if (args.brechas.length === 0) return null;
    let mejor: { nutriente: MetricaBrecha; score: number } | null = null;
    for (const b of args.brechas) {
      const hit = scoreNutrientContribution(b.nutriente, args.itemsPorId.get(f.ig)!);
      if (hit && (!mejor || hit.score > mejor.score)) mejor = { nutriente: b.nutriente, score: hit.score };
    }
    return mejor?.nutriente ?? args.brechas[0].nutriente;
  };

  const sugerencias: SugerenciaDespensa[] = [];
  for (const candidato of orden) {
    if (sugerencias.filter((s) => s.cierraLaMezcla).length >= 2) break;
    if (sugerencias.length >= 10) break;
    const prueba = formularDieta({ ingredientes: [...args.pool, candidato], rangos: args.rangos });
    const cierra = prueba.estado === "optimada";
    const nutriente = brechaDe(candidato);
    sugerencias.push({
      ig: candidato.ig,
      nombre: candidato.nombre,
      motivo: cierra
        ? "Si la agregas, la mezcla sí cierra."
        : nutriente
          ? `Podría ayudar con ${PALABRA_NUTRIENTE[nutriente]}.`
          : "Podría ayudar a cerrar la mezcla con lo que tienes.",
      cierraLaMezcla: cierra,
    });
  }
  // Se publican como máximo tres, las que cierran primero (spec §3.3).
  const cierran = sugerencias.filter((s) => s.cierraLaMezcla);
  const otras = sugerencias.filter((s) => !s.cierraLaMezcla);
  return [...cierran, ...otras].slice(0, 3);
}

export interface ReferenciaRap {
  /** kg de alimento por kg de producto, medido en la granja. */
  fcr: number;
  /** Dieta que produjo ese FCR. `null` = no se puede escalar y hay que mostrar «—». */
  densidad: DensidadEnergetica | null;
  /** De dónde salió el número, en legible: lote y fechas, o rango del conteo de huevos. */
  fuente: string;
  motivoSinDensidad: string | null;
}

export interface BloqueConversion {
  estimada: ConversionEstimada | null;
  /** Por qué no hay cifra. Cuando la hay, `null`. */
  motivo: string | null;
  referencia: ReferenciaRap | null;
  costoKiloProducto: number | null;
  /** Ingesta que la nueva ración exigiría para entregar la misma energía diaria que la referencia medida. */
  gramosDiaEquivalente: number | null;
}

export interface ResultadoCalculadora {
  especie: FeedingSpecies;
  etapa: { stageKey: string; stageLabel: string; source: string } | null;
  /** Ración compensada por energía: lo que hay que echar realmente cuando la mezcla lleva agua de finca. */
  consumoDiarioGTalCual: number;
  /** Los gramos que el usuario pidió (o el punto medio de la etapa), antes de compensar la humedad. */
  consumoDeclaradoGTalCual: number;
  /** De los gramos servidos, cuántos son materia seca. `null` si no hay mezcla. */
  materiaSecaDiaG: number | null;
  frescoMaxPct: number | null;
  formulacion: ResultadoFormulacion & { gramosPorAnimal?: Array<{ ig: string; gramosTalCual: number }> };
  /** Filas del maestro descartadas antes del LP (rol, sanidad, especie, nutrientes faltantes) con su razón. */
  descartes: CandidaturaRechazada[];
  /** Filas formulables que el productor NO marcó en su despensa: fuera del conjunto candidato, no un descarte. */
  fueraDeTuLista: Array<{ ig: string; nombre: string }>;
  /** Marcadas en la despensa y formulables, pero sin participación en la mezcla (0 %). Nunca se fuerza su entrada. */
  noEntraron: Array<{ ig: string; nombre: string }>;
  /** Huecos probados de la despensa contra el rango de la etapa (spec §3.1-3.2). [] sin `disponibles`. */
  brechas: BrechaDespensa[];
  /** Máximo 3, verificadas re-resolviendo (spec §3.3). [] sin `disponibles` o si la mezcla es `optimada`. */
  sugerencias: SugerenciaDespensa[];
  filasMaestro: number;
  filasFormulables: number;
  filasConPrecioDeBodega: number;
  /** Cuántas entradas del LP se valoraron con el precio de referencia indicado, no con un precio real. */
  filasConPrecioIndicado: number;
  /** La cantidad declarada confrontada con la ventana de la etapa: el LP no restringe gramos, esta pantalla sí los mira. */
  ingesta: { dentro: boolean; texto: string } | null;
  conversion: { carne: BloqueConversion | null; huevo: BloqueConversion | null };
}

/**
 * Precios de bodega por kilo. `cost_per_unit` está en la unidad del registro (kg, bulto, arroba), así que la
 * conversión la hace `units.ts` —la misma regla del inventario— y no un `/40` copiado acá.
 */
export async function cargarPreciosPorKilo(): Promise<Record<string, number>> {
  const filas = await db
    .select({ ig: feedInventory.standardCatalogId, costo: feedInventory.costPerUnit, unidad: feedInventory.unit })
    .from(feedInventory)
    .where(and(isNotNull(feedInventory.standardCatalogId), isNotNull(feedInventory.costPerUnit)));
  const precios: Record<string, number> = {};
  for (const fila of filas) {
    if (!fila.ig) continue;
    const costo = Number(fila.costo);
    if (!Number.isFinite(costo) || costo <= 0) continue;
    const kg = normalizeFeedQuantityToKg(1, fila.unidad).quantityKg;
    if (kg === null || kg <= 0) continue;
    if (!(fila.ig in precios)) precios[fila.ig] = costo / kg;
  }
  return precios;
}

/**
 * Filtra el maestro con las reglas que ya rigen el resto de la app —`rowRole === "alimento"`, sanidad,
 * especie— sin añadir criterios propios. Una fila NO USAR o una fila de referencia no entran al LP aunque
 * cumpliera los rangos: la calculadora no puede recomendar lo que la plataforma prohíbe.
 */
export function prepararCandidatos(args: {
  items: ReadonlyArray<StandardFeedItem>;
  precios: Readonly<Record<string, number>>;
  especie: FeedingSpecies;
  /** Precio por kilo que el usuario declara para lo que no tiene bodega. Sin él, la fila queda sin precio y el LP la excluye. */
  precioReferenciaKg?: number;
  /**
   * Precio por kilo que el usuario declara para LO QUE ÉL PRODUCE (filas que el maestro clasifica «En Fresco»).
   * Solo cubre donde no hay precio de bodega, así que nunca pisa un dato registrado.
   *
   * Por qué hace falta un segundo precio y no uno solo: el LP minimiza costo por kilo de materia seca. Un forraje
   * al 20 % de MS valorado al mismo precio que un concentrado cuesta cinco veces más por kilo de MS, entonces el
   * optimador lo deja fuera y la mezcla sale 0 % de finca —no porque el forraje no sirva, sino porque el modelo
   * asumió que había que comprarlo. Declarar lo propio más barato es el cambio económico real del productor, y
   * por eso es un dato de entrada y no un truco del motor.
   */
  precioFincaKg?: number;
  /** Lo que el productor tiene o quiere usar: sin él, todas las filas formulables son candidatas (spec §2.1). */
  disponibles?: ReadonlySet<string>;
}): {
  ingredientes: IngredienteFormulable[];
  descartes: CandidaturaRechazada[];
  /** Filas formulables del maestro que no están en la despensa: no son descartes, el productor no las marcó. */
  fueraDeTuLista: Array<{ ig: string; nombre: string }>;
} {
  const ingredientes: IngredienteFormulable[] = [];
  const descartes: CandidaturaRechazada[] = [];
  const fueraDeTuLista: Array<{ ig: string; nombre: string }> = [];
  for (const item of args.items) {
    if (args.disponibles && !args.disponibles.has(item.id)) {
      fueraDeTuLista.push({ ig: item.id, nombre: item.name });
      continue;
    }
    if (item.rowRole !== "alimento") {
      descartes.push({
        ig: item.id, nombre: item.name,
        motivo: item.stateNote?.trim() || `el maestro la marca como "${item.rowRole}", no se ofrece de comer`,
      });
      continue;
    }
    if (item.isBlocked) {
      descartes.push({ ig: item.id, nombre: item.name, motivo: "bloqueada por sanidad (NO USAR)" });
      continue;
    }
    if (item.targetSpecies.length > 0 && !isFeedCompatibleWithSpecies(item.targetSpecies, args.especie)) {
      descartes.push({
        ig: item.id, nombre: item.name,
        motivo: `no aplica a ${SPECIES_LABELS[args.especie]?.plural ?? args.especie}`,
      });
      continue;
    }
    const faltan = [
      item.dryMatterPct === null ? "%MS" : null,
      item.crudeProteinDmPct === null ? "proteína" : null,
      item.energyKcalKgDm === null ? "energía" : null,
      item.calciumDmPct === null ? "calcio" : null,
    ].filter((x): x is string => x !== null);
    if (faltan.length > 0) {
      descartes.push({ ig: item.id, nombre: item.name, motivo: `sin ${faltan.join(", ")} en el maestro` });
      continue;
    }
    const sinBodega = isFreshFeedCategory(item.defaultCategory)
      ? args.precioFincaKg ?? args.precioReferenciaKg
      : args.precioReferenciaKg;
    ingredientes.push({
      ig: item.id, nombre: item.name, categoria: item.defaultCategory,
      materiaSecaPct: item.dryMatterPct!, proteinaDmPct: item.crudeProteinDmPct!,
      energiaKcalKgDm: item.energyKcalKgDm!, calcioDmPct: item.calciumDmPct!,
      fosforoDisponibleDmPct: item.availablePhosphorusDmPct, fibraDmPct: item.crudeFiberDmPct,
      lisinaDmPct: item.lysineDigDmPct, metCistinaDmPct: item.metCysDigDmPct,
      maximoInclusionPct: item.maxInclusionPct ?? undefined,
      precioKgTalCual: args.precios[item.id] ?? sinBodega ?? 0,
    });
  }
  return { ingredientes, descartes, fueraDeTuLista };
}

/**
 * Densidad energética de lo que realmente se comió en un periodo, pesada por kilos consumidos. Devuelve
 * `null` si alguna fila consumida no tiene %MS y energía en el maestro: promediar sobre un hueco produciría
 * una "ración de referencia" inventada, que es justo lo que invalidaría el FCR escalado.
 */
export async function densidadDeLoConsumido(args: {
  desde: string;
  hasta: string;
  items: ReadonlyArray<StandardFeedItem>;
  especie?: string;
  batchId?: string | null;
}): Promise<{ densidad: DensidadEnergetica | null; motivo: string | null; filas: number }> {
  const condiciones = [
    eq(feedMovements.isEntry, false),
    eq(feedMovements.movementType, "consumo_manual"),
    isNotNull(feedMovements.quantity),
    gt(feedMovements.quantity, "0"),
    // El periodo es parte de la definición de la referencia: una dieta "pesada" fuera del rango del FCR
    // medido mezclaría ingredientes que el lote nunca comió.
    gte(feedMovements.date, args.desde),
    lte(feedMovements.date, args.hasta),
  ];
  if (args.batchId) condiciones.push(eq(feedMovements.batchId, args.batchId));
  if (args.especie) condiciones.push(eq(feedMovements.species, args.especie));
  const filas = await db
    .select({ ig: feedInventory.standardCatalogId, cantidad: feedMovements.quantity, unidad: feedInventory.unit })
    .from(feedMovements)
    .innerJoin(feedInventory, eq(feedInventory.id, feedMovements.feedId))
    .where(and(...condiciones));
  if (filas.length === 0) return { densidad: null, motivo: "no hay consumos registrados en el periodo", filas: 0 };

  let kgTalCual = 0;
  let kgMateriaSeca = 0;
  let kcalEnMateriaSeca = 0;
  const sinDato = new Set<string>();
  for (const fila of filas) {
    const kg = normalizeFeedQuantityToKg(fila.cantidad, fila.unidad).quantityKg;
    if (kg === null || kg <= 0) continue;
    const item = fila.ig ? args.items.find((x) => x.id === fila.ig) : undefined;
    if (!item || item.dryMatterPct === null || item.energyKcalKgDm === null || item.dryMatterPct <= 0) {
      sinDato.add(fila.ig ?? "bodega sin vínculo al maestro");
      continue;
    }
    const secos = (kg * item.dryMatterPct) / 100;
    kgTalCual += kg;
    kgMateriaSeca += secos;
    kcalEnMateriaSeca += secos * item.energyKcalKgDm;
  }
  if (kgTalCual <= 0 || kgMateriaSeca <= 0) {
    return { densidad: null, motivo: "los consumos del periodo no tienen unidades convertibles a kilo", filas: filas.length };
  }
  if (sinDato.size > 0) {
    const muestra = [...sinDato].slice(0, 4).join(", ");
    return {
      densidad: null,
      motivo: `${sinDato.size} ingrediente(s) consumido(s) no traen %MS o energía curada en el maestro (${muestra}${sinDato.size > 4 ? "…" : ""})`,
      filas: filas.length,
    };
  }
  return {
    densidad: {
      materiaSecaPct: (kgMateriaSeca / kgTalCual) * 100,
      energiaKcalKgDm: kcalEnMateriaSeca / kgMateriaSeca,
    },
    motivo: null,
    filas: filas.length,
  };
}

/** Referencia cárnica: FCR medido por lote (`loadMeasuredGrowth`) con la dieta del mismo lote y periodo. */
export async function buscarReferenciaCarne(args: {
  items: ReadonlyArray<StandardFeedItem>;
  especie: EspecieDeLote;
  hasta: string;
}): Promise<ReferenciaRap | null> {
  const lotes = await db.select().from(broilerBatches).where(and(
    eq(broilerBatches.purpose, "engorde_carne"),
    eq(broilerBatches.species, args.especie),
    inArray(broilerBatches.status, ["activo", "listo_sacrificio"]),
    gt(broilerBatches.currentQuantity, 0),
  ));
  if (lotes.length === 0) return null;
  const medidos = await loadMeasuredGrowth(lotes, args.hasta);
  const lote = lotes
    .filter((l) => l.startDate && medidos.has(l.id))
    .sort((a, b) => String(b.startDate).localeCompare(String(a.startDate)))[0];
  if (!lote?.startDate) return null;
  const performance = medidos.get(lote.id)!;
  const consumo = await densidadDeLoConsumido({
    desde: lote.startDate, hasta: args.hasta, items: args.items, batchId: lote.id,
  });
  return {
    fcr: performance.fcr,
    densidad: consumo.densidad,
    fuente: `lote ${lote.code} (${lote.startDate} → ${args.hasta}): ${Math.round(performance.feedKg)} kg de alimento / ${performance.gainKg.toFixed(2)} kg ganados`,
    motivoSinDensidad: consumo.motivo,
  };
}

/** Referencia de huevo: conversión kg alimento / kg huevo ya calculada por la plataforma, con su dieta del mismo rango. */
export async function buscarReferenciaHuevo(args: {
  items: ReadonlyArray<StandardFeedItem>;
  especie: EspecieDeLote;
  desde: string;
  hasta: string;
}): Promise<ReferenciaRap | null> {
  const fcr = await loadEggFeedConversion(args.desde, args.hasta);
  if (fcr === null) return null;
  const consumo = await densidadDeLoConsumido({
    desde: args.desde, hasta: args.hasta, items: args.items, especie: args.especie,
  });
  return {
    fcr,
    densidad: consumo.densidad,
    fuente: `masa de huevo y consumo registrados entre ${args.desde} y ${args.hasta}`,
    motivoSinDensidad: consumo.motivo,
  };
}

/**
 * Arma el bloque de conversión. Cada camino sin cifra devuelve su motivo, nunca un cero disfrazado. Exportado para
 * poder probar la cadena completa (referencia → estimación → costo del kilo de producto) con una
 * referencia sintética, sin tener que fabricar lotes y consumos en la BD de pruebas.
 */
export function bloqueDesdeReferencia(args: {
  referencia: ReferenciaRap | null;
  perfil: ResultadoFormulacion["perfil"];
  consumoDiarioGTalCual: number;
  motivoSinReferencia: string;
}): BloqueConversion {
  const vacio = (motivo: string, referencia: ReferenciaRap | null = null): BloqueConversion => ({
    estimada: null, motivo, referencia, costoKiloProducto: null, gramosDiaEquivalente: null,
  });
  if (!args.perfil) return vacio("no hay ración formulada que convertir");
  if (!args.referencia) return vacio(args.motivoSinReferencia);
  if (!args.referencia.densidad) {
    return vacio(args.referencia.motivoSinDensidad ?? "la dieta medida no trae nutrientes suficientes", args.referencia);
  }
  const estimada = escalarConversion({
    fcrReferencia: args.referencia.fcr, referencia: args.referencia.densidad,
    racion: { energiaKcalKgDm: args.perfil.energiaKcalKgDm, materiaSecaPct: args.perfil.materiaSecaPct },
  });
  if (!estimada) return vacio("la referencia no produce una conversión finita", args.referencia);
  return {
    estimada,
    motivo: null,
    referencia: args.referencia,
    costoKiloProducto: costoPorKiloDeProducto(estimada.fcrEstimada, args.perfil.costoKgTalCual),
    gramosDiaEquivalente: gramosDiaParaLaMismaEnergia({
      gramosDiaReferencia: args.consumoDiarioGTalCual, referencia: args.referencia.densidad,
      racion: { energiaKcalKgDm: args.perfil.energiaKcalKgDm, materiaSecaPct: args.perfil.materiaSecaPct },
    }),
  };
}

/**
 * Etapa sobre la que se formula. Primero la referencia del maestro (`stage-nutrition-references.json`); si la
 * granja confirmó TODOS los parámetros de esa etapa en `app_settings`, manda su configuración y la fuente pasa
 * a «Configuración de la granja». Se expone aparte para poder probar el desempate sin escribir `app_settings`.
 */
export function resolverEtapa(
  especie: FeedingSpecies,
  stageKey: string | undefined,
  valoresConfirmados: Readonly<Record<string, string>>,
): StageNutritionRequirement | null {
  const base = stageKey
    ? NUTRITION_STAGES.find((s) => s.stageKey === stageKey && s.species === especie) ?? null
    : NUTRITION_STAGES.find((s) => s.species === especie) ?? null;
  if (!base) return null;
  // `applyConfirmedNutrition` devuelve `null` si falta un solo campo: media confirmación no reemplaza el
  // estándar de la raza, porque mezclaría el piso propio de la granja con el techo del libro.
  return applyConfirmedNutrition(base, valoresConfirmados) ?? base;
}

/**
 * Fuentes que `calcularRacion` leería de la granja. Inyectarlas evita la lectura: la calculadora pública no
 * tiene sesión ni bodega detrás, y tomar el dato por omisión filtraría precios de compra a un visitante.
 */
export interface FuentesCalculadora {
  precios?: Readonly<Record<string, number>>;
  valoresConfirmados?: Readonly<Record<string, string>>;
}

/**
 * Formulación completa para una especie y etapa. `stageKey` fuerza una etapa concreta; sin ella se usa la
 * primera declarada para la especie, que es la que el maestro trae primero.
 */
export async function calcularRacion(args: {
  especie: FeedingSpecies;
  stageKey?: string;
  consumoDiarioGTalCual?: number;
  frescoMaxPct?: number;
  /**
   * Precio por kilo para las filas sin bodega. Es un supuesto del usuario, no un dato de la granja: se declara
   * en `supuestos` y se cuenta en `filasConPrecioIndicado` para que el costo nunca se lea como cifra de compra.
   */
  precioReferenciaKg?: number;
  /**
   * Precio por kilo de lo que el productor cría en su finca, aplicado solo a las filas «En Fresco» que no tienen
   * precio de bodega. Sin él, esas filas se valoran al precio de referencia general y el optimador las deja
   * fuera por costo de materia seca: la mezcla sale comprada aunque el forraje esté curado y disponible. Ver el
   * docstring de `prepararCandidatos`.
   */
  precioFincaKg?: number;
  /** Corte para los datos de conversión; por defecto hoy. Formato `YYYY-MM-DD`. */
  fecha?: string;
  /** Sin lectura de lotes: la ración se formula igual y los bloques de conversión quedan vacíos. */
  sinReferencia?: boolean;
  fuentes?: FuentesCalculadora;
  /** Lo que el productor tiene o quiere usar: marca el conjunto candidato (spec §2.1). */
  disponibles?: string[];
  /** Subconjunto de `disponibles` con sello «a veces»: se prefiere, no se exige (spec §2.6). */
  estacionales?: string[];
}): Promise<ResultadoCalculadora> {
  const fecha = args.fecha ?? new Date().toISOString().slice(0, 10);

  const [{ items }, precios, valores] = await Promise.all([
    getFeedMasterSnapshot(),
    args.fuentes?.precios !== undefined
      ? Promise.resolve(args.fuentes.precios)
      : cargarPreciosPorKilo(),
    args.fuentes?.valoresConfirmados !== undefined
      ? Promise.resolve(args.fuentes.valoresConfirmados)
      : getSettings(),
  ]);
  const etapa = resolverEtapa(args.especie, args.stageKey, valores);
  const frescoMaxPct = args.frescoMaxPct ?? etapa?.freshShareMaxPct ?? null;

  const marcadas = args.disponibles ? new Set(args.disponibles) : undefined;
  const { ingredientes, descartes, fueraDeTuLista } = prepararCandidatos({
    items, precios, especie: args.especie, precioReferenciaKg: args.precioReferenciaKg,
    precioFincaKg: args.precioFincaKg, disponibles: marcadas,
  });
  const consumoDeclarado = args.consumoDiarioGTalCual
    ?? (etapa ? Math.round((etapa.dailyIntakeMinG + etapa.dailyIntakeMaxG) / 2) : 120);

  const rangos: RangoEtapa = etapa ? {
    proteinaDmPctMin: etapa.proteinDmMinPct, proteinaDmPctMax: etapa.proteinDmMaxPct,
    energiaKcalKgDmMin: etapa.energyKcalKgDmMin, energiaKcalKgDmMax: etapa.energyKcalKgDmMax,
    calcioDmPctMin: etapa.calciumDmMinPct, calcioDmPctMax: etapa.calciumDmMaxPct,
    fosforoDisponibleDmPctMin: etapa.availablePhosphorusDmMinPct,
    fibraDmPctMin: etapa.fiberDmMinPct, fibraDmPctMax: etapa.fiberDmMaxPct,
    frescoMaxPct: frescoMaxPct ?? undefined,
  } : { proteinaDmPctMin: 0, energiaKcalKgDmMin: 0, calcioDmPctMin: 0 };

  // El LP optimiza fracciones de materia seca: la cantidad que se pesa no es parte de la solución, se decide
  // después. `consumoDiarioGTalCual` ya no se le pasa —antes repartía los gramos declarados sobre una mezcla
  // que podía traer forraje, y reportar 125 g de una dieta al 73 %MS alimenta igual que 92 g de concentrado.
  const formulacion = formularDieta({ ingredientes, rangos });

  // Lo marcado que el optimador dejó en 0 %: se reporta, no se fuerza. El motor solo conoce topes máximos, y
  // obligar participación inventaría una restricción que el productor no pidió.
  const enMezcla = new Set(formulacion.lineas.map((l) => l.ig));
  const noEntraron = marcadas
    ? ingredientes.filter((f) => !enMezcla.has(f.ig)).map(({ ig, nombre }) => ({ ig, nombre }))
    : [];

  /**
   * Ancla energética. La ventana de ingesta de la etapa (`dailyIntakeMinG`–`MaxG`) está medida sobre dieta
   * concentrada, así que el peso total de la ración no es constante cuando entra agua: hay que comer más para
   * llevar la misma energía. Se resuelve la misma etapa sin alimento de finca y se re-ancla el peso a lo que esa
   * mezcla habría entregado. Solo cuesta una segunda resolución cuando la mezcla trajo forraje de verdad.
   */
  const ancla = formulacion.perfil && formulacion.perfil.frescoPctTalCual > 0
    ? formularDieta({ ingredientes, rangos: { ...rangos, frescoMaxPct: 0 } })
    : null;

  if (args.precioReferenciaKg && args.precioReferenciaKg > 0) {
    const sinPrecioBodega = ingredientes.filter((f) => f.precioKgTalCual > 0 && precios[f.ig] === undefined);
    // Con dos precios declarados, un solo supuesto diría una cifra que no es la que usó el LP: se separan.
    const conPrecioFinca = args.precioFincaKg && args.precioFincaKg > 0
      ? sinPrecioBodega.filter((f) => isFreshFeedCategory(f.categoria))
      : [];
    const conPrecioReferencia = sinPrecioBodega.length - conPrecioFinca.length;
    if (conPrecioReferencia > 0) {
      formulacion.supuestos.push(
        `${conPrecioReferencia} fila(s) sin precio de bodega se valoraron con el precio de referencia indicado ` +
        `($${MONEDA.format(Math.round(args.precioReferenciaKg))}/kg): el costo de la mezcla es una simulación, no una cifra de compra.`,
      );
    }
    if (conPrecioFinca.length > 0) {
      formulacion.supuestos.push(
        `${conPrecioFinca.length} fila(s) de alimento de finca (categoría «En Fresco») se valoraron a $`
        + `${MONEDA.format(Math.round(args.precioFincaKg!))}/kg, el número que tú diste para lo que produces, no al precio del `
        + `saco. Si eso es más caro de lo que te cuesta criarlo, la mezcla cambia: el forraje entra cuando sale `
        + `más barato por kilo de materia seca que el concentrado.`,
      );
    }
  }

  /**
   * Cuántos gramos tal cual hay que echar para que la mezcla con agua lleve la misma energía que la misma
   * etapa sin forraje, y si ese peso sigue siendo comible. La compensación es lineal —multiplica el peso, no
   * toca las fracciones del LP— así que la mezcla declarada sigue en pie; lo que cambia es lo que pesa en el
   * balde. Si el ancla no se resolvió no hay energía que igualar: se dice, no se reporta un peso mudo.
   */
  const igualada = ancla?.perfil && formulacion.perfil
    ? Math.round(gramosDiaParaLaMismaEnergia({
      gramosDiaReferencia: consumoDeclarado, referencia: ancla.perfil, racion: formulacion.perfil,
    }))
    : 0;
  const consumo = Number.isFinite(igualada) && igualada > 0 ? igualada : consumoDeclarado;
  /** La ventana de la etapa está medida sobre dieta concentrada: compensar agua puede exigir más de lo que cabe en el comedero. */
  const exigeMasDeLoQueCabe = etapa !== null && igualada > etapa.dailyIntakeMaxG;

  if (ancla && !ancla.perfil) {
    formulacion.supuestos.push(
      "La mezcla trajo alimento de finca pero no se pudo armar la misma ración sin él: sin una dieta concentrada"
      + " de referencia no hay energía que igualar, así que los gramos reportados no están compensados y el animal"
      + " comería menos de lo que su etapa necesita.",
    );
  } else if (exigeMasDeLoQueCabe && etapa) {
    formulacion.supuestos.push(
      `Para llevar la misma energía que esta mezcla sin forraje hay que echar ${consumo} g por ave, y la etapa come `
      + `hasta ${etapa.dailyIntakeMaxG} g: a este porcentaje de alimento de finca el comedero no alcanza, la ave se `
      + `queda corta de energía aunque la mezcla cumpla los rangos por kilo. Bajar ese porcentaje es lo que hace `
      + `viable la ración, no una preferencia.`,
    );
  } else if (consumo !== consumoDeclarado) {
    formulacion.supuestos.push(
      `Con alimento de finca la ración pesa ${consumo} g por ave en vez de ${consumoDeclarado} g: es lo que hay `
      + "que echar para llevar la misma energía que la misma mezcla sin forraje, porque buena parte de esa mezcla "
      + "es agua. Cambiar concentrado por lo que crías cuesta poco, no es gratis: el precio es ese peso extra y "
      + "el volumen del comedero.",
    );
  }

  // Los gramos de la tabla salen del peso que se va a echar, no del que salió del libro. La materia seca se
  // reporta aparte para que «cuánto echo» y «cuánto alimenta» no vuelvan a confundirse.
  const gramosPorAnimal = formulacion.perfil
    ? formulacion.lineas.map((l) => ({ ig: l.ig, gramosTalCual: (l.participacionTalCualPct / 100) * consumo }))
    : undefined;
  const materiaSecaDiaG = formulacion.perfil
    ? (consumo * formulacion.perfil.materiaSecaPct) / 100
    : null;

  /**
   * El LP no puede restringir gramos: trabaja con fracciones. Esta es la única revisión de la cantidad real
   * que se va a echar, y se hace sobre la que la mezcla exige. Cuando el peso se compensó, la ventana de la
   * etapa ya no describe la dieta servida: se dice en `supuestos`, no se resuelve la mezcla dos veces.
   */
  const ingesta = etapa
    ? revisarIngesta({ gramosDia: consumo, minG: etapa.dailyIntakeMinG, maxG: etapa.dailyIntakeMaxG })
    : null;

  // El mes calendario es el corte de la conversión de huevo: `loadEggFeedConversion` necesita un rango con
  // producción y consumo del mismo periodo, no un día suelto.
  const referencias = args.sinReferencia || !formulacion.perfil ? null : {
    carne: tieneCarneMedible(args.especie)
      ? await buscarReferenciaCarne({ items, especie: args.especie, hasta: fecha }) : null,
    huevo: tieneHuevoMedible(args.especie)
      ? await buscarReferenciaHuevo({ items, especie: args.especie, desde: `${fecha.slice(0, 7)}-01`, hasta: fecha })
      : null,
  };

  /**
   * Diagnóstico solo cuando la despensa no cierra (spec §3): con mezcla optimada, sugerir sería ruido.
   * `fuera` = candidatas válidas NO marcadas, con precio: solo ellas pueden entrar sin tocar tu despensa.
   */
  let brechas: BrechaDespensa[] = [];
  let sugerencias: SugerenciaDespensa[] = [];
  if (marcadas && (formulacion.estado === "infeasible" || formulacion.estado === "sin_candidatos")) {
    const itemsPorId = new Map(items.map((i) => [i.id, i]));
    const { ingredientes: todos } = prepararCandidatos({
      items, precios, especie: args.especie, precioReferenciaKg: args.precioReferenciaKg,
      precioFincaKg: args.precioFincaKg,
    });
    const fuera = todos.filter((f) => !marcadas.has(f.ig) && f.precioKgTalCual > 0);
    brechas = brechasDe(ingredientes, rangos);
    sugerencias = sugerenciasDe({ pool: ingredientes, fuera, itemsPorId, rangos, brechas });
  }

  return {
    especie: args.especie,
    etapa: etapa ? { stageKey: etapa.stageKey, stageLabel: etapa.stageLabel, source: etapa.source } : null,
    consumoDiarioGTalCual: consumo,
    consumoDeclaradoGTalCual: consumoDeclarado,
    materiaSecaDiaG,
    frescoMaxPct,
    formulacion: { ...formulacion, gramosPorAnimal },
    descartes,
    fueraDeTuLista,
    noEntraron,
    brechas,
    sugerencias,
    filasMaestro: items.length,
    filasFormulables: ingredientes.length,
    filasConPrecioDeBodega: ingredientes.filter((f) => precios[f.ig] !== undefined).length,
    filasConPrecioIndicado: ingredientes.filter((f) => f.precioKgTalCual > 0 && precios[f.ig] === undefined).length,
    ingesta,
    conversion: {
      carne: tieneCarneMedible(args.especie)
        ? bloqueDesdeReferencia({
          // La referencia es una ingesta real medida en el lote: se compara contra lo declarado, no contra la
          // ración ya compensada, o el escalamiento duplicaría el agua.
          referencia: referencias?.carne ?? null, perfil: formulacion.perfil, consumoDiarioGTalCual: consumoDeclarado,
          motivoSinReferencia: "ningún lote de engorde de esta especie tiene conversión medida: hacen falta consumo diario, pesos del lote y mortalidad cuadrada",
        })
        : null,
      huevo: tieneHuevoMedible(args.especie)
        ? bloqueDesdeReferencia({
          referencia: referencias?.huevo ?? null, perfil: formulacion.perfil, consumoDiarioGTalCual: consumoDeclarado,
          motivoSinReferencia: "no hay conversión huevo/alimento medida en el mes: hacen falta pesajes de huevo y consumos diarios del mismo rango",
        })
        : null,
    },
  };
}

export const ESPECIES_FORMULABLES: readonly FeedingSpecies[] = FEEDING_SPECIES;
