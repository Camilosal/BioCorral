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
import { and, desc, eq, gt, gte, inArray, isNotNull, lte } from "drizzle-orm";
import { db } from "@/db";
import { broilerBatches, feedInventory, feedMovements } from "@/db/schema";
import { getCurrentFarmId } from "@/db/tenant-context";
import { normalizeFeedQuantityToKg } from "@/lib/feeding/units";
import { REMEDIO_AMBOS, REMEDIO_SOLO_A_VECES, REMEDIO_SOLO_QUITAR } from "@/lib/feeding/remedios";
import { getFeedMasterSnapshot } from "@/lib/feeding/feed-master-repository";
import {
  CAMPOS_DE_FICHA, numeroEfectivo, numeroLegible, type DuenoDeNumero, type EscalaProteina, type FichaCampo,
  type PerfilNumerico,
} from "@/lib/feeding/ficha-perfil";
import { leerDespensa, type FilaDespensa } from "@/lib/feeding/ficha-repository";
import { etiquetaDeCampo, fuenteDeCampo, rescatarDePublicado, type ValorPublicado } from "@/lib/feeding/rango-publicado";
import { isFeedCompatibleWithSpecies, normalizeSearch, type StandardFeedItem } from "@/lib/feeding/standard-feed-catalog";
import { isFreshFeedCategory } from "@/lib/feed-classification";
import { costoPorKgDeProducto, type CostoProducto } from "@/lib/feeding/costo-producto";
import { puenteDePrecioFamiliar, type ResultadoPrecioFamiliar } from "@/lib/feeding/pool-raciones";
import {
  formularDieta, type IngredienteFormulable, type RangoEtapa, type ResultadoFormulacion,
} from "@/lib/feeding/diet-formulator";
import {
  costoPorKiloDeProducto, escalarConversion, gramosDiaParaLaMismaEnergia, revisarIngesta,
  type ConversionEstimada, type DensidadEnergetica,
} from "@/lib/feeding/diet-conversion";
import { applyConfirmedNutrition, NUTRITION_STAGES } from "@/lib/configuration/nutrition-master";
import { getSettings } from "@/lib/settings";
import type { StageNutritionRequirement } from "@/lib/feeding/nutrition-validator";
import { loadEggFeedConversion, loadEggFeedConversionEstimada, loadMeasuredGrowth } from "@/lib/analytics/measured-feed-conversion";
import { FEED_ECONOMIC_CONSUMPTION_TYPES } from "@/lib/analytics/feed-consumption";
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

export interface CandidaturaRechazada {
  ig: string;
  nombre: string;
  /** Clase del catálogo (`IG-###`) o `null` en un producto sin clase: lo que se muestra, no la clave de cálculo. */
  clase: string | null;
  motivo: string;
}

/** De dónde salió cada número de una fila que tiene ficha en la despensa de la granja. */
export interface OrigenAplicado {
  /** Nombre con el que el productor conoce el producto: en el saco no dice «IG-001». */
  nombreFicha: string;
  /** Escala en que se leyó la proteína de la ficha; `fresco` significa que hubo conversión por %MS. */
  escala: EscalaProteina;
  proteinaConvertida: boolean;
  /** %MS con el que se convirtió: el divisor tiene que verse, porque es lo que cambia la mezcla. */
  materiaSecaPct: number | null;
  /** Nutrientes cuyo número vino de la ficha; los que no están vinieron del catálogo curado. */
  deFicha: FichaCampo[];
  /** true si el precio de la fila salió de un registro de bodega, no de un precio declarado por el usuario. */
  precioDeBodega: boolean;
}

/**
 * Dueño y cita de cada número de una fila que entró en el LP. Los valores NO se duplican acá —viven en
 * `formulacion.lineas`— para que la pantalla no pueda mostrar dos versiones del mismo número. El vocabulario de
 * dueños (`ficha`, `catalogo`, `publicado`) y su redacción viven en `ficha-perfil.ts`, el módulo puro que
 * comparten las dos calculadoras.
 */
export interface ProcedenciaFila {
  /** Nombre que se muestra: el del saco cuando hay ficha, el de la clase del catálogo cuando no. */
  nombre: string;
  /** Si la fila que se pesó es un saco de la granja o una clase del maestro. */
  origen: "ficha" | "catalogo";
  /** Solo los campos que alguien afirmó: un hueco no tiene dueño, y mostrarlo lo inventaría. */
  campos: Partial<Record<FichaCampo, DuenoDeNumero>>;
  /** Documento que respalda los números que no puso el productor, campo por campo. */
  citas: Partial<Record<FichaCampo, string>>;
  /** El `published_range` de la fila, para poder leer la cláusula completa de donde salió el número. */
  rangoPublicado: string | null;
}

/**
 * Motivo de `noEntraron` cuando el bloqueo pide varios cambios a la vez. La capa pública lo distingue por
 * igualdad —no por olfato— para no prometer un remedio de un toque que no existe.
 */
export const MOTIVO_CAMBIOS_VARIOS =
  "Lo que marcaste no cabe todo junto en esta etapa y hacen falta varios cambios.";

export interface ReferenciaRap {
  /** kg de alimento por kg de producto, medido en la granja. */
  fcr: number;
  /** Dieta que produjo ese FCR. `null` = no se puede escalar y hay que mostrar «—». */
  densidad: DensidadEnergetica | null;
  /** De dónde salió el número, en legible: lote y fechas, o rango del conteo de huevos. */
  fuente: string;
  /** Lo que se supuso para poder dar la cifra. Vacío o ausente = medida con datos propios. */
  supuestos?: string[];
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
  /** Tope de lo criado en la finca que quedó vigente (seco o fresco), `null` si nadie lo pidió. */
  fincaMaxPct: number | null;
  formulacion: ResultadoFormulacion & { gramosPorAnimal?: Array<{ ig: string; gramosTalCual: number }> };
  /** Filas de la despensa y clases del catálogo que quedaron fuera antes del LP, cada una con su razón. */
  descartes: CandidaturaRechazada[];
  /**
   * Marcadas en la despensa y sin participación en la mezcla, con el motivo. La cadena por fila: primero lo que
   * la dejó fuera por regla (ficha o catálogo, según de dónde venga), luego lo que «a veces» no necesitó, y solo
   * al final el fallback del optimador. `ig` es la marca que el usuario tocó; `clase`, el código que se le muestra.
   */
  noEntraron: Array<{ ig: string; nombre: string; clase: string | null; motivo: string }>;
  /**
   * Remedios de un toque verificados re-resolviendo: solo aparece un culpable cuando aflojarlo o quitarlo hizo
   * cerrar la mezcla de verdad. Vacío con mezcla `optimada` (no hay bloqueo que remediar).
   */
  sugerencias: Array<{ ig: string; nombre: string; clase: string | null; motivo: string }>;
  /**
   * Qué hay que conseguir para que la mezcla sea buena: las líneas que la mezcla usa sin saco en la bodega, o
   * —cuando no cierra— los ingredientes del catálogo con los que sí cierra, cada uno verificado re-resolviendo.
   */
  porConseguir: Array<{
    ig: string; nombre: string; clase: string | null;
    /** % de la mezcla en materia seca que ocupa cuando ya está en la mezcla; `null` cuando es una propuesta. */
    fraccionMateriaSecaPct: number | null;
    motivo: string;
  }>;
  /** Sacos registrados en la despensa de la granja: cada uno es una fila de cálculo, aunque compartan clase. */
  filasDespensa: number;
  /** Lo que el LP miró: los sacos de la despensa más las clases del catálogo que la granja no registró. */
  filasCandidatas: number;
  filasFormulables: number;
  filasConPrecioDeBodega: number;
  /**
   * De dónde salió cada número de la mezcla: `aplicadas` son las filas con al menos un número propio de la
   * despensa y `porIngrediente` trae, por clave de fila, los campos y la escala de proteína. Una fila del
   * catálogo no aparece ahí —no hay ficha que nombrar— pero sí en `procedencia`, que cubre toda la mezcla.
   */
  origenes: {
    aplicadas: number;
    porIngrediente: Record<string, OrigenAplicado>;
    /**
     * Dueño y cita de cada número, solo de las líneas que el LP efectivamente usó y ya está en JSON (un `Map`
     * viaja vacío en `NextResponse.json`). Es lo que la pantalla pinta como origen de la mezcla.
     */
    procedencia: Record<string, ProcedenciaFila>;
  };
  /**
   * Números de la mezcla que vinieron de un rango publicado —el dato está en la pantalla junto al documento que
   * lo publicó, no escondido detrás de un promedio—. Vacío si cada número ya estaba escrito en la fila.
   */
  valoresPublicados: Array<{ nombre: string; campo: string; valor: number; fuente: string }>;
  /** Cuántas entradas del LP se valoraron con el precio de referencia indicado, no con un precio real. */
  filasConPrecioIndicado: number;
  /** La cantidad declarada confrontada con la ventana de la etapa: el LP no restringe gramos, esta pantalla sí los mira. */
  ingesta: { dentro: boolean; texto: string } | null;
  conversion: { carne: BloqueConversion | null; huevo: BloqueConversion | null };
  /**
   * Lo que cuesta el kilo de lo que SALE con esta mezcla (carne en canal, huevo o peso vivo), derivado de la curva
   * publicada de la raza y del costo de la ración servida. No es medición de la finca: por eso viaja con su
   * aritmética y su fuente adentro del objeto.
   */
  producto: CostoProducto | null;
  /** Por qué no hay kilo de producto que afirmar. `null` cuando sí lo hay. */
  motivoSinProducto: string | null;
}

/** Fila ya reducida a lo que decide la mezcla, venga de la despensa o de la plantilla del catálogo. */
interface FilaCandidata {
  clave: string;
  ig: string | null;
  nombre: string;
  categoria: string;
  perfil: PerfilNumerico;
  maximoInclusionPct: number | null;
  /** `null` = sin precio de bodega: se valora con el precio indicado, que es un supuesto declarado. */
  precioKgTalCual: number | null;
  /** Regla de plataforma que la deja fuera antes de mirar nutrientes (sanidad, rol, especie). */
  veto: string | null;
  /** `null` en las filas que vienen del catálogo: no hay ficha que nombrar ni número propio que etiquetar. */
  origen: OrigenAplicado | null;
  /**
   * Fila del maestro que documenta esta candidata, o `null` si no hay clase. De su `published_range` y sus
   * `field_sources` se saca el número que la columna no tiene —fuente externa citada, antes que un promedio—.
   */
  maestro: StandardFeedItem | null;
}

/**
 * Los ocho números que el LP compara. Un campo publicado que el modelo no usa —grasa, fósforo total— no se
 * rescata ni se muestra: llenarlo sería adornar la pantalla con un dato que no decide la mezcla.
 */
type CampoLp = (typeof CAMPOS_DE_FICHA)[number];
const CAMPOS_DEL_LP = new Set<string>(CAMPOS_DE_FICHA);
const delLp = (r: ValorPublicado): r is ValorPublicado & { campo: CampoLp } => CAMPOS_DEL_LP.has(r.campo);

/**
 * Números de una fila de bodega vinculada a una clase del catálogo. Manda el maestro: un valor del espejo sin
 * declarar es copia del seed o del último `PATCH` que nadie volvió a tocar (medido en la base, las 37 filas
 * vinculadas llevaban las tres copias y ninguna declarada como copia, así que la propagación nunca las actualizó
 * y llevaban semanas desviadas —89,00 contra 90,00 de materia seca—). `drizzle/0074` borra esas copias. La granja
 * sí conserva número propio en dos casos: cuando lo declaró al digitar la ficha del saco (cualquier marca
 * `ficha*` en `profile_source[campo]`, incluida `ficha_convertida`: proteína tal cual que la fila pasó a base
 * seca) y donde el catálogo calla. Ese hueco no se inventa: `energia_kcal_kg_dm` falta en 27 de las 75 filas compatibles con cuy/conejo, y
 * si la fila no lo rellenara el pool de herbívoro cae de 47 a 45 candidatas y se pierde la viabilidad que costó
 * `drizzle/0073`. Los dos casos quedan marcados en `deFicha`, que es lo que lee el productor.
 */
function perfilEfectivoDeFila(f: FilaDespensa, maestro: StandardFeedItem): { perfil: PerfilNumerico; deLaGranja: FichaCampo[] } {
  const deLaGranja: FichaCampo[] = [];
  const tomar = (campo: FichaCampo, deMaestro: number | null): number | null => {
    const { valor, deLaGranja: propio } = numeroEfectivo(campo, f.perfil[campo], deMaestro, f.procedencia);
    if (propio) deLaGranja.push(campo);
    return valor;
  };
  return {
    perfil: {
      dryMatterPct: tomar("dryMatterPct", maestro.dryMatterPct),
      crudeProteinDmPct: tomar("crudeProteinDmPct", maestro.crudeProteinDmPct),
      energyKcalKgDm: tomar("energyKcalKgDm", maestro.energyKcalKgDm),
      calciumDmPct: tomar("calciumDmPct", maestro.calciumDmPct),
      availablePhosphorusDmPct: tomar("availablePhosphorusDmPct", maestro.availablePhosphorusDmPct),
      crudeFiberDmPct: tomar("crudeFiberDmPct", maestro.crudeFiberDmPct),
      lysineDigDmPct: tomar("lysineDigDmPct", maestro.lysineDigDmPct),
      metCysDigDmPct: tomar("metCysDigDmPct", maestro.metCysDigDmPct),
    },
    deLaGranja,
  };
}

/**
 * El techo del catálogo solo ata a la especie para la que se citó (`drizzle/0073`). Los 105 topes de la tanda
 * 0072 salieron de literatura aviar —0 cláusulas nombran al cuy y 1 al conejo—, y un techo de forraje de
 * gallina ponedora aplicado a un herbívoro de intestino grueso corta el ingrediente base de su dieta: la mezcla
 * pide más volumen del que cabe en la ventana de ingesta de la etapa. Devolver `null` no es «sin límite
 * funcional»: es «sin tope curado para esta especie», y el formulador lo declara en `supuestos`.
 */
function topeParaEspecie(item: StandardFeedItem, especie: FeedingSpecies): number | null {
  if (item.maxInclusionPct === null) return null;
  const especies = item.maxInclusionPctSpecies;
  return especies == null || especies.includes(especie) ? item.maxInclusionPct : null;
}

/**
 * Clave del alimento padre, en la forma que lee `src/lib/feeding/pool-raciones.ts`: `base_label` + `fraction`.
 * La fracción entra porque «batata raíz» (IG-039) y «hojas de batata» (IG-061) son dos alimentos distintos en
 * el plato de un animal, mientras «Tenebrio fresco» (IG-010) y «Tenebrio deshidratado» (IG-011) son uno solo en
 * dos presentaciones. Sin la fracción la regla de presentación se comía las hojas de la finca.
 */
function familiaDeItem(item: StandardFeedItem): string {
  const base = normalizeSearch(item.baseLabel?.trim() || item.name);
  const fraccion = item.fraction ? normalizeSearch(item.fraction) : "";
  return fraccion ? `${base}·${fraccion}` : base;
}

/**
 * Candidatas a entrar en la mezcla: las filas de la despensa primero, y después las clases del catálogo que la
 * granja no registró. Una fila de `feed_inventory` reemplaza a su clase —no se suman ni se compiten— así que dos
 * sacos del mismo IG (IG-004 en Granja Iwagé: Pollitas Iniciación $3.200 y Pollo Inicio $3.100) son dos
 * candidatas con su propio precio, no un empate a descifrar por `updated_at`.
 *
 * Las reglas que ya rigen el resto de la app se aplican igual a los dos orígenes —sanidad, especie, y en el
 * catálogo `rowRole === "alimento"`— sin añadir criterios propios: una fila NO USAR no entra aunque cumpliera
 * los rangos, la calculadora no puede recomendar lo que la plataforma prohíbe.
 */
export function prepararCandidatos(args: {
  items: ReadonlyArray<StandardFeedItem>;
  /**
   * Filas de `feed_inventory` de la granja que formula (`leerDespensa`), cada una con sus números, su precio y
   * su tope. Sin despensa el pool es el catálogo curado, que es lo que ve la calculadora pública.
   */
  despensa?: readonly FilaDespensa[];
  especie: FeedingSpecies;
  /** Precio por kilo que el usuario declara para lo que no tiene bodega. Sin él, la fila queda sin precio y el LP la excluye. */
  precioReferenciaKg?: number;
  /**
   * Precio por kilo que el usuario declara para LO QUE ÉL PRODUCE (las filas cuyo origen quedó en «de la finca»,
   * secas o frescas). Solo cubre donde no hay precio de bodega, así que nunca pisa un dato registrado.
   *
   * Por qué hace falta un segundo precio y no uno solo: el LP minimiza costo por kilo de materia seca. Un forraje
   * al 20 % de MS valorado al mismo precio que un concentrado cuesta cinco veces más por kilo de MS, entonces el
   * optimador lo deja fuera y la mezcla sale 0 % de finca —no porque el forraje no sirva, sino porque el modelo
   * asumió que había que comprarlo. Declarar lo propio más barato es el cambio económico real del productor, y
   * por eso es un dato de entrada y no un truco del motor.
   */
  precioFincaKg?: number;
  /**
   * Lo que el productor afirmó sobre el ORIGEN de cada fila: `producidos` = lo cría él, `comprados` = lo compra,
   * aunque el maestro lo tenga clasificado como fresco. Van en la clave del maestro o en la clave de fila, igual
   * que los precios.
   *
   * Hacen falta porque la categoría responde otra pregunta —cuánta agua trae el bocado— y en la finca también se
   * cría maíz, trigo, sorgo o un deshidratado, mientras el forraje se puede comprar en la plaza. Donde no hay
   * marca se deduce: estar en la despensa es prueba de origen, y si no, manda la categoría.
   */
  producidos?: ReadonlySet<string>;
  comprados?: ReadonlySet<string>;
  /**
   * Precio por kilo declarado para UN alimento concreto, indexado por código del maestro o por clave de fila.
   * Existe porque un promedio único no puede decir qué conviene mezclar: el maíz del pueblo a $1.900 y el de la
   * tienda a $3.400 son dos mezclas distintas, y el LP solo lo sabe si se los dan por fila. Es el último precio
   * que se consulta antes del promedio —un saco con precio registrado manda siempre— porque lo escrito a mano en
   * la calculadora no es una compra registrada.
   */
  precioKgPorId?: ReadonlyMap<string, number>;
  /** Filas sacadas del pool a propósito (las variantes «sin X» del panel de opciones). Aceptan la clave o el IG. */
  excluidos?: ReadonlySet<string>;
}): {
  ingredientes: IngredienteFormulable[];
  descartes: CandidaturaRechazada[];
  /** Por clave de fila: de dónde salió cada número. Solo las filas de la despensa tienen ficha que nombrar. */
  origenes: Map<string, OrigenAplicado>;
  /**
   * Por clave de fila: dueño y cita por campo, de las filas que superaron el filtro de datos. A diferencia de
   * `origenes`, también nombra a las filas que vinieron solo del catálogo.
   */
  procedencia: Map<string, ProcedenciaFila>;
  /** Marca (IG o clave de fila) → claves que representa: el usuario marca el producto, no el saco. */
  clavesPorMarca: Map<string, string[]>;
  /** Claves de fila cuyo precio salió de un registro de bodega, no del precio indicado por el usuario. */
  conPrecioDeBodega: Set<string>;
  /** Claves de fila cuyo precio escribió el usuario para ESA fila, no el promedio que declaró para todo lo demás. */
  conPrecioDeclarado: Set<string>;
  /** Claves tasadas con `precioFincaKg`: número del productor sobre lo que cría, aunque no sea fila por fila. */
  conPrecioDeFinca: Set<string>;
  /** Re-tasaciones por familia (fresco contra deshidratado) y las notas que hay que publicar con ellas. */
  puentesDePrecio: ResultadoPrecioFamiliar;
} {
  const ingredientes: IngredienteFormulable[] = [];
  const descartes: CandidaturaRechazada[] = [];
  const origenes = new Map<string, OrigenAplicado>();
  const procedencia = new Map<string, ProcedenciaFila>();
  const clavesPorMarca = new Map<string, string[]>();
  const conPrecioDeBodega = new Set<string>();
  const conPrecioDeclarado = new Set<string>();
  const conPrecioDeFinca = new Set<string>();

  const despensa = args.despensa ?? [];
  const excluidos = args.excluidos ?? new Set<string>();
  const cubiertas = new Set(despensa.map((f) => f.ig).filter((ig): ig is string => ig !== null));
  const clases = new Map(args.items.map((item) => [item.id, item] as const));
  const vetada = (especies: readonly string[]): string | null =>
    especies.length > 0 && !isFeedCompatibleWithSpecies(especies, args.especie)
      ? `no aplica a ${SPECIES_LABELS[args.especie]?.plural ?? args.especie}`
      : null;

  const filas: FilaCandidata[] = [
    ...despensa.map((f) => {
      // Una fila vinculada a una clase del catálogo no es una fuente nutricional independiente: los números son los
      // del maestro, y la fila pone el precio, el stock y el nombre con el que la conoce la granja. El espejo de
      // `feed_inventory` define por sí solo las filas sin `standard_catalog_id` —los ingredientes de la finca que
      // no están en el catálogo— y ahí `maestro` es `null`.
      const maestro = f.ig ? clases.get(f.ig) ?? null : null;
      const { perfil, deLaGranja } = maestro
        ? perfilEfectivoDeFila(f, maestro)
        : {
            perfil: f.perfil,
            deLaGranja: CAMPOS_DE_FICHA.filter((campo) => f.perfil[campo] !== null
              && !String(f.procedencia?.[campo] ?? "").startsWith("catalogo")),
          };
      return {
        clave: f.clave, ig: f.ig, nombre: f.nombre,
        categoria: maestro?.defaultCategory ?? f.categoria,
        perfil,
        maximoInclusionPct: maestro ? topeParaEspecie(maestro, args.especie) : f.maximoInclusionPct,
        precioKgTalCual: f.precioKgTalCual,
        veto: (f.bloqueada || maestro?.isBlocked)
          ? "bloqueada por sanidad (NO USAR)"
          : vetada(maestro ? maestro.targetSpecies : f.especies),
        maestro,
        origen: {
          nombreFicha: f.nombre,
          escala: maestro && !deLaGranja.includes("crudeProteinDmPct") ? ("ms" as const) : f.escala,
          proteinaConvertida: maestro && !deLaGranja.includes("crudeProteinDmPct") ? false : f.proteinaConvertida,
          materiaSecaPct: perfil.dryMatterPct,
          // Un número del catálogo no es un número de la ficha: lo que se etiqueta acá es «número tuyo», y
          // decirlo de la ficha cuando la afirmación vino del maestro sería inventar procedencia.
          deFicha: deLaGranja,
          precioDeBodega: f.precioKgTalCual !== null,
        } satisfies OrigenAplicado,
      };
    }),
    ...args.items.filter((item) => !cubiertas.has(item.id)).map((item) => ({
      clave: item.id, ig: item.id, nombre: item.name, categoria: item.defaultCategory, perfil: item,
      maximoInclusionPct: topeParaEspecie(item, args.especie), precioKgTalCual: null,
      veto: item.rowRole !== "alimento"
        ? item.stateNote?.trim() || `el maestro la marca como "${item.rowRole}", no se ofrece de comer`
        : item.isBlocked ? "bloqueada por sanidad (NO USAR)" : vetada(item.targetSpecies),
      origen: null,
      maestro: item,
    })),
  ];

  for (const fila of filas) {
    clavesPorMarca.set(fila.clave, [...(clavesPorMarca.get(fila.clave) ?? []), fila.clave]);
    if (fila.ig) clavesPorMarca.set(fila.ig, [...(clavesPorMarca.get(fila.ig) ?? []), fila.clave]);

    if (excluidos.has(fila.clave) || (fila.ig !== null && excluidos.has(fila.ig))) {
      descartes.push({ ig: fila.clave, nombre: fila.nombre, clase: fila.ig, motivo: "excluida a propósito de esta simulación" });
      continue;
    }
    if (fila.veto !== null) {
      descartes.push({ ig: fila.clave, nombre: fila.nombre, clase: fila.ig, motivo: fila.veto });
      continue;
    }
    // Fuente antes que promedio: lo que la columna no tiene, lo publica el rango de la fila del maestro, y el
    // documento queda anotado junto al número. Un campo afirmado —incluido el cero de la sal— no se toca.
    const rescatados = fila.maestro
      ? rescatarDePublicado(fila.maestro, fila.perfil).filter(delLp)
      : [];
    const perfil: Partial<Record<CampoLp, number | null>> = { ...fila.perfil };
    for (const r of rescatados) perfil[r.campo] = r.valor;

    const sinDato = (v: number | null | undefined): boolean => v === null || v === undefined;
    const faltan = [
      sinDato(perfil.dryMatterPct) ? "%MS" : null,
      sinDato(perfil.crudeProteinDmPct) ? "proteína" : null,
      sinDato(perfil.energyKcalKgDm) ? "energía" : null,
      sinDato(perfil.calciumDmPct) ? "calcio" : null,
    ].filter((x): x is string => x !== null);
    if (faltan.length > 0) {
      // Con la fila en la despensa, decir «en el maestro» mentiría: el cálculo ya no lo consulta; lo que falta
      // falta en la ficha, y eso es lo que hay que digitar para que el producto entre.
      descartes.push({
        ig: fila.clave, nombre: fila.nombre, clase: fila.ig,
        motivo: `sin ${faltan.join(", ")} ${fila.origen ? "en tu ficha" : "en el maestro"}`
          + (fila.maestro?.publishedRange?.trim() ? ", y su rango publicado tampoco lo trae" : ""),
      });
      continue;
    }
    const propio = args.precioKgPorId?.get(fila.clave)
      ?? (fila.ig ? args.precioKgPorId?.get(fila.ig) : undefined);
    // Las marcas vienen por producto (el IG del maestro) o por fila (`despensa:7`), igual que los precios: hay que
    // mirar las dos formas, si no la marca escrita desde el catálogo no aplicaría al saco registrado.
    const marcado = (marcas: ReadonlySet<string> | undefined) => marcas !== undefined
      && (marcas.has(fila.clave) || (fila.ig !== null && marcas.has(fila.ig)));
    /**
     * Origen resuelto UNA sola vez y acá: ninguna pantalla vuelve a deducirlo.
     *
     * 1. La marca del productor manda en las dos direcciones: `comprados` antes que `producidos` porque es la
     *    afirmación que le cuesta, así que ninguna lista desordenada le regala un precio propio no declarado.
     * 2. Sin marca, un saco con precio registrado se compró: hay un pago detrás, y eso pesa más que la categoría.
     * 3. Sin marca ni pago, la categoría es la inferencia —la que falla cuando el productor compra el forraje o
     *    cría el grano, y por eso el campo existe—.
     *
     * Estar en la despensa NO es prueba de origen: el `feed_inventory` guarda igual el costal comprado y el
     * cosechado acá, y tratarlo como propio tasaría al «kilo de lo que crías» un saco que salió de la tienda,
     * regalándole a la mezcla un costo que nadie pagó. Lo que la despensa afirma es que el saco existe, y eso viaja
     * en `enBodega` (el desempate entre presentaciones del mismo alimento).
     */
    const deLaFinca = marcado(args.comprados) ? false : marcado(args.producidos) ? true
      : fila.precioKgTalCual !== null ? false
      : isFreshFeedCategory(fila.categoria);
    /**
     * El «kilo de lo que crías» también es un número del productor, no un promedio: se marca para que la regla de
     * precio por familia lo tome como ancla y nunca lo pise. Se decide acá, y no comparando al final, porque es
     * la única forma de saber si la fila se tasó con un número propio o cayó al precio de referencia general.
     * Un precio escrito para ESA fila cuenta como número propio: lo que se escribió para un grano criado acá es
     * lo que cuesta ese grano, no el promedio de la tienda.
     */
    const deFinca = fila.precioKgTalCual === null && deLaFinca
      && (propio !== undefined || (args.precioFincaKg ?? 0) > 0);
    const sinBodega = propio ?? (deFinca ? args.precioFincaKg : args.precioReferenciaKg);
    ingredientes.push({
      ig: fila.clave, nombre: fila.nombre, clase: fila.ig, categoria: fila.categoria,
      materiaSecaPct: perfil.dryMatterPct!, proteinaDmPct: perfil.crudeProteinDmPct!,
      energiaKcalKgDm: perfil.energyKcalKgDm!, calcioDmPct: perfil.calciumDmPct!,
      fosforoDisponibleDmPct: perfil.availablePhosphorusDmPct ?? null,
      fibraDmPct: perfil.crudeFiberDmPct ?? null,
      lisinaDmPct: perfil.lysineDigDmPct ?? null, metCistinaDmPct: perfil.metCysDigDmPct ?? null,
      maximoInclusionPct: fila.maximoInclusionPct ?? undefined,
      precioKgTalCual: fila.precioKgTalCual ?? sinBodega ?? 0,
      // Datos de familia y etapa para las reglas de pool: sin ellos, `pool-raciones.ts` no puede saber que dos
      // renglones son el mismo alimento ni qué bolsa de balanceado corresponde a esta etapa.
      familia: fila.maestro ? familiaDeItem(fila.maestro) : null,
      estado: fila.maestro?.state ?? null,
      etapasCubiertas: fila.maestro?.stageKeys ?? null,
      deLaFinca,
      // El desempate de presentaciones quiere saber si el saco ESTÁ, no de quién es: con `deLaFinca` ampliado al
      // origen, un forraje del catálogo le ganaba la fila a un saco propio registrado en la despensa.
      enBodega: fila.origen !== null,
      valoresDeFuente: rescatados.length
        ? rescatados.map((r) => ({ campo: etiquetaDeCampo(r.campo), valor: r.valor, fuente: `${r.frase} — ${r.fuente}` }))
        : undefined,
    });
    // Dueño por campo, con las mismas reglas que produjeron el número: `perfil` es lo que va al LP, así que lo
    // declarado acá es exactamente lo que se va a pesar. Un campo vacío se omite —no tiene a quién atribuirlo—.
    const delRango = new Set(rescatados.map((r) => r.campo));
    const campos: Partial<Record<FichaCampo, DuenoDeNumero>> = {};
    const citas: Partial<Record<FichaCampo, string>> = {};
    for (const campo of CAMPOS_DE_FICHA) {
      if (sinDato(perfil[campo])) continue;
      const dueno: DuenoDeNumero = delRango.has(campo) ? "publicado"
        : fila.origen?.deFicha.includes(campo) ? "ficha" : "catalogo";
      campos[campo] = dueno;
      // La cita responde por el número del maestro, no por el del productor: achacarle a NRC lo que salió del
      // garante del saco sería inventar la procedencia.
      const cita = dueno === "ficha" || fila.maestro === null ? null : fuenteDeCampo(fila.maestro, campo);
      if (cita) citas[campo] = cita;
    }
    procedencia.set(fila.clave, {
      nombre: fila.nombre, origen: fila.origen ? "ficha" : "catalogo", campos, citas,
      rangoPublicado: fila.maestro?.publishedRange?.trim() || null,
    });
    if (fila.precioKgTalCual !== null) conPrecioDeBodega.add(fila.clave);
    // Solo cuenta como «precio declarado por fila» el que de verdad se aplicó: con saco registrado, el número
    // escrito en la calculadora quedó por debajo y afirmarlo sería mentirle al supuesto que lee el productor.
    if (propio !== undefined && fila.precioKgTalCual === null) conPrecioDeclarado.add(fila.clave);
    if (deFinca) conPrecioDeFinca.add(fila.clave);
    if (fila.origen) origenes.set(fila.clave, fila.origen);
  }

  /**
   * Antes de devolver la lista se puentea el precio entre presentaciones del mismo alimento. Va acá y no dentro
   * de `aplicarReglasDePool` por dos razones: necesita las tres marcas de «precio escrito por la finca» que se
   * acaban de calcular, y tiene que correr antes de que la regla de plato aparte la presentación perdedora —si
   * no, el puente se calcularía contra una fila que ya no está y el desempate por $/kg de MS elegiría con el
   * supuesto inflado que se quería corregir.
   */
  const puente = puenteDePrecioFamiliar(ingredientes, {
    afirmados: new Set([...conPrecioDeBodega, ...conPrecioDeclarado, ...conPrecioDeFinca]),
  });
  return {
    ingredientes: puente.ingredientes, descartes, origenes, procedencia, clavesPorMarca,
    conPrecioDeBodega, conPrecioDeclarado, conPrecioDeFinca, puentesDePrecio: puente,
  };
}

/**
 * Densidad energética de lo que realmente se comió en un periodo, pesada por kilos consumidos. Los números salen
 * de la ficha que se consumió (`feed_movements.feed_id`), no del catálogo: la dieta de referencia es lo que había
 * en el comedero de ESTA granja, y mezclarlo con el valor típico de la clase daría una referencia ajena. Devuelve
 * `null` si algún consumo registrado no trae %MS y energía en su propia fila: promediar sobre un hueco produciría
 * una "ración de referencia" inventada, que es justo lo que invalidaría el FCR escalado.
 */
export async function densidadDeLoConsumido(args: {
  desde: string;
  hasta: string;
  especie?: string;
  batchId?: string | null;
  farmId?: string;
}): Promise<{ densidad: DensidadEnergetica | null; motivo: string | null; filas: number }> {
  const condiciones = [
    // El filtro de granja va escrito: donde RLS no alcanza —CI como superusuario, consultas fuera del contexto
    // de granja— la dieta de referencia se pesaría con los consumos registrados en otra finca.
    eq(feedInventory.farmId, args.farmId ?? getCurrentFarmId()),
    eq(feedMovements.isEntry, false),
    // Los dos consumos económicos, no solo el digitado: `runProgram` ya descarta el día que tiene registro
    // manual, así que contar ambos no duplica —y exigir `consumo_manual` dejaba fuera a toda granja que
    // alimenta con programa, que en producción son 648 consumos contra cero manuales.
    inArray(feedMovements.movementType, FEED_ECONOMIC_CONSUMPTION_TYPES),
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
    .select({
      nombre: feedInventory.name,
      materiaSecaPct: feedInventory.dryMatterPct,
      energiaKcalKgDm: feedInventory.energyKcalKgDm,
      cantidad: feedMovements.quantity,
      unidad: feedInventory.unit,
    })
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
    const ms = numeroLegible(fila.materiaSecaPct);
    const kcal = numeroLegible(fila.energiaKcalKgDm);
    if (ms === null || ms <= 0 || kcal === null) {
      sinDato.add(fila.nombre);
      continue;
    }
    const secos = (kg * ms) / 100;
    kgTalCual += kg;
    kgMateriaSeca += secos;
    kcalEnMateriaSeca += secos * kcal;
  }
  if (kgTalCual <= 0 || kgMateriaSeca <= 0) {
    return { densidad: null, motivo: "los consumos del periodo no tienen unidades convertibles a kilo", filas: filas.length };
  }
  if (sinDato.size > 0) {
    const muestra = [...sinDato].slice(0, 4).join(", ");
    return {
      densidad: null,
      motivo: `${sinDato.size} ingrediente(s) consumido(s) no traen %MS o energía en su ficha (${muestra}${sinDato.size > 4 ? "…" : ""})`,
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

/**
 * Referencia cárnica: FCR medido por lote (`loadMeasuredGrowth`) con la dieta del mismo lote y periodo.
 *
 * `farmId` es opcional porque el llamador normal (`calcularRacion`) ya corre en el contexto de la granja; quien
 * calcula fuera de contexto —una herramienta, un test— tiene que nombrar la finca. Sin el filtro, el desempate por
 * `startDate` más reciente se llevaba el lote de cualquier otra granja del sistema y la pantalla reportaba como
 * «tu conversión» un número ajeno.
 */
export async function buscarReferenciaCarne(args: {
  especie: EspecieDeLote;
  hasta: string;
  farmId?: string;
}): Promise<ReferenciaRap | null> {
  const granja = args.farmId ?? getCurrentFarmId();
  const lotes = await db.select().from(broilerBatches).where(and(
    eq(broilerBatches.farmId, granja),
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
    desde: lote.startDate, hasta: args.hasta, batchId: lote.id, farmId: granja,
  });
  return {
    fcr: performance.fcr,
    densidad: consumo.densidad,
    fuente: `lote ${lote.code} (${lote.startDate} → ${args.hasta}): ${Math.round(performance.feedKg)} kg de alimento / ${performance.gainKg.toFixed(2)} kg ganados`,
    motivoSinDensidad: consumo.motivo,
  };
}

/** Referencia de huevo: conversión kg alimento / kg huevo de la propia granja, con su dieta del mismo rango. */
export async function buscarReferenciaHuevo(args: {
  especie: EspecieDeLote;
  desde: string;
  hasta: string;
  farmId?: string;
}): Promise<ReferenciaRap | null> {
  const granja = args.farmId ?? getCurrentFarmId();
  const medido = await loadEggFeedConversion(args.desde, args.hasta, granja);
  let fcr = medido;
  let supuestos: string[] = [];
  if (fcr === null) {
    // Sin peso de huevo ni propósito marcado no hay cifra medida, y eso no se relaja. Lo que sí se puede es
    // estimarla con lo disponible y decir exactamente qué se supuso: el número viaja con su origen.
    const estimada = await loadEggFeedConversionEstimada(args.desde, args.hasta, granja);
    fcr = estimada.conversion;
    supuestos = estimada.supuestos;
  }
  if (fcr === null) return null;
  const consumo = await densidadDeLoConsumido({
    desde: args.desde, hasta: args.hasta, especie: args.especie, farmId: granja,
  });
  return {
    fcr,
    densidad: consumo.densidad,
    fuente: supuestos.length > 0
      ? `estimada entre ${args.desde} y ${args.hasta} con supuestos`
      : `masa de huevo y consumo registrados entre ${args.desde} y ${args.hasta}`,
    motivoSinDensidad: consumo.motivo,
    supuestos,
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
  valoresConfirmados?: Readonly<Record<string, string>>;
  /**
   * Filas de la despensa ya leídas. Inyectarlas evita la lectura: la calculadora pública no tiene granja detrás
   * y tomaría las fichas de la finca por defecto, con sus precios de compra. Vacía = solo catálogo. Sin
   * inyectar, `calcularRacion` lee la del contexto de inquilino (`leerDespensa`).
   */
  despensa?: readonly FilaDespensa[];
}

/**
 * Los números de la mezcla que no estaban escritos en ninguna columna: rescatados del rango publicado de la fila,
 * con la cláusula literal y el documento que los publicó. Lista vacía = la mezcla se armó con números de la ficha
 * o del maestro. Se limita a las líneas que el LP efectivamente usó porque lo que hay que declarar es lo que el
 * productor va a pesar, no lo que se quedó fuera.
 */
export function valoresPublicadosDeLaMezcla(
  lineas: ReadonlyArray<{ ig: string }>,
  ingredientes: ReadonlyArray<Pick<IngredienteFormulable, "ig" | "nombre" | "valoresDeFuente">>,
): Array<{ nombre: string; campo: string; valor: number; fuente: string }> {
  const usada = new Set(lineas.map((l) => l.ig));
  return ingredientes
    .filter((f) => usada.has(f.ig) && (f.valoresDeFuente?.length ?? 0) > 0)
    .flatMap((f) => (f.valoresDeFuente ?? []).map((v) => ({ nombre: f.nombre, ...v })));
}

/**
 * Formulación completa para una especie y etapa. `stageKey` fuerza una etapa concreta; sin ella se usa la
 * primera declarada para la especie, que es la que el maestro trae primero.
 */
export async function calcularRacion(args: {
  especie: FeedingSpecies;
  stageKey?: string;
  consumoDiarioGTalCual?: number;
  /**
   * Tope del alimento FRESCO (el que trae agua), que es una regla de la etapa. Si el usuario pide más de lo que
   * la etapa soporta, se obedece la etapa: este número puede apretar la regla biológica, no aflojarla.
   */
  frescoMaxPct?: number;
  /**
   * Tope del productor sobre LO QUE SALE DE SU FINCA, seco o fresco (maíz, sorgo, trigo, deshidratados aparte de
   * los forrajes). Es un decisión de manejo, no una regla biológica, y no depende de `frescoMaxPct`.
   */
  fincaMaxPct?: number;
  /** Lo que el productor marcó como criado en su finca / comprado afuera. Ver `prepararCandidatos`. */
  producidos?: string[];
  comprados?: string[];
  /**
   * Precio por kilo para las filas sin bodega. Es un supuesto del usuario, no un dato de la granja: se declara
   * en `supuestos` y se cuenta en `filasConPrecioIndicado` para que el costo nunca se lea como cifra de compra.
   */
  precioReferenciaKg?: number;
  /**
   * Precio por kilo de lo que el productor cría en su finca, aplicado solo a las filas cuyo origen quedó «de la
   * finca» y que no tienen precio de bodega. Sin él, esas filas se valoran al precio de referencia general y el
   * optimador las deja fuera por costo de materia seca: la mezcla sale comprada aunque el grano esté curado y
   * disponible. Ver el docstring de `prepararCandidatos`.
   */
  precioFincaKg?: number;
  /** Lo que el productor escribió para ESE alimento (`precios=IG-013:1900`). Ver el docstring de `prepararCandidatos`. */
  precioKgPorId?: ReadonlyMap<string, number>;
  /** Corte para los datos de conversión; por defecto hoy. Formato `YYYY-MM-DD`. */
  fecha?: string;
  /** Sin lectura de lotes: la ración se formula igual y los bloques de conversión quedan vacíos. */
  sinReferencia?: boolean;
  fuentes?: FuentesCalculadora;
  /** Lo que el productor ya da a sus animales: se fuerza dentro de la mezcla con un piso de inclusión. */
  disponibles?: string[];
  /** Subconjunto de `disponibles` con sello «a veces»: se prefiere, no se exige (spec §2.6). */
  estacionales?: string[];
  /** Filas sacadas del pool a propósito (las variantes «sin X» del panel de opciones). */
  excluidos?: string[];
  /** Tope de alimentos distintos del plato; por defecto `MAXIMO_ALIMENTOS_POR_MEZCLA` (regla de preparación). */
  maximoAlimentos?: number;
}): Promise<ResultadoCalculadora> {
  const fecha = args.fecha ?? new Date().toISOString().slice(0, 10);

  // Números y precio salen de la misma lectura porque viven en la misma fila de `feed_inventory`: leer la tabla
  // dos veces abriría la ventana de que una edición a mano cambie entre las dos y la mezcla combine dos
  // versiones del mismo saco.
  const [{ items }, valores, despensa] = await Promise.all([
    getFeedMasterSnapshot(),
    args.fuentes?.valoresConfirmados !== undefined
      ? Promise.resolve(args.fuentes.valoresConfirmados)
      : getSettings(),
    args.fuentes?.despensa !== undefined ? Promise.resolve(args.fuentes.despensa) : leerDespensa(),
  ]);
  const etapa = resolverEtapa(args.especie, args.stageKey, valores);
  /**
   * Dos topes que no son el mismo número: `frescoMaxPct` limita el agua del plato y `fincaMaxPct` lo que salió de
   * la finca, criado o comprado. Lo que pida el visitante puede apretar la regla de la etapa, nunca aflojarla —
   * una gallina en postura no tolera 80 % de forraje porque alguien escriba 80.
   */
  const frescoMaxPct = args.frescoMaxPct === undefined ? etapa?.freshShareMaxPct ?? null
    : Math.min(args.frescoMaxPct, etapa?.freshShareMaxPct ?? args.frescoMaxPct);
  const fincaMaxPct = args.fincaMaxPct ?? null;

  const marcadas = args.disponibles ? new Set(args.disponibles) : undefined;
  const excluidos = args.excluidos ? new Set(args.excluidos) : undefined;
  const {
    ingredientes, descartes, origenes, procedencia, clavesPorMarca, conPrecioDeBodega, conPrecioDeclarado,
    puentesDePrecio,
  } = prepararCandidatos({
    items, despensa, especie: args.especie, precioReferenciaKg: args.precioReferenciaKg,
    precioFincaKg: args.precioFincaKg, precioKgPorId: args.precioKgPorId, excluidos,
    producidos: args.producidos ? new Set(args.producidos) : undefined,
    comprados: args.comprados ? new Set(args.comprados) : undefined,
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
    fincaMaxPct: fincaMaxPct ?? undefined,
  } : { proteinaDmPctMin: 0, energiaKcalKgDmMin: 0, calcioDmPctMin: 0 };

  // El LP optimiza fracciones de materia seca: la cantidad que se pesa no es parte de la solución, se decide
  // después. `consumoDiarioGTalCual` ya no se le pasa —antes repartía los gramos declarados sobre una mezcla
  // que podía traer forraje, y reportar 125 g de una dieta al 73 %MS alimenta igual que 92 g de concentrado.
  // «Todos entran»: lo que el productor ya da se fuerza dentro con un piso de inclusión visible, el sello
  // «a veces» se prefiere y no se exige, y el catálogo completo termina la mezcla al mínimo costo.
  const estacional = new Set(args.estacionales ?? []);
  /**
   * El usuario marca el producto; el LP resuelve por fila. Una marca arrastra todos los sacos de esa clase, así
   * que forzar «IG-004» obliga a las dos bolsas registradas —lo que el productor afirmó es que da eso, no cuál.
   */
  const clavesDe = (marcas: Iterable<string>) =>
    new Set([...marcas].flatMap((marca) => clavesPorMarca.get(marca) ?? [marca]));
  const forzadas = marcadas ? [...marcadas].filter((marca) => !estacional.has(marca)) : undefined;
  const forzados = forzadas ? clavesDe(forzadas) : undefined;
  /** Las reglas de pool hablan con la clave de etapa (`stage_keys_json`, drizzle/0082): sin ella no se puede
   *  elegir el balanceado de la etapa, y los sondeos de remedio anunciarían un arreglo calculado con otras
   *  reglas que las del plato que se está explicando. */
  const reglasDePool = { etapa: etapa?.stageKey ?? null, maximoAlimentos: args.maximoAlimentos };
  const formulacion = formularDieta({ ingredientes, rangos, forzados, ...reglasDePool });

  /**
   * Ancla energética. La ventana de ingesta de la etapa (`dailyIntakeMinG`–`MaxG`) está medida sobre dieta
   * concentrada, así que el peso total de la ración no es constante cuando entra AGUA: hay que comer más para
   * llevar la misma energía. Se resuelve la misma etapa sin nada de agua en el bocado (`frescoMaxPct: 0`) y se
   * re-ancla el peso a lo que esa mezcla habría entregado.
   *
   * El tope de la finca NO se toca acá. Lo que se corrige es el agua, no la propiedad: un maíz cosechado acá
   * entra al plato con la misma concentración que el comprado, así que no cambia los gramos, y anularlo además
   * preguntaría otra cosa —«¿y si nada fuera tuyo?»— que en una finca cuya despensa trae la proteína del plato
   * resulta infeasible. Un ancla infeasible se descarta y la compensación desaparece en silencio.
   */
  const ancla = formulacion.perfil && formulacion.perfil.frescoPctTalCual > 0
    ? formularDieta({ ingredientes, rangos: { ...rangos, frescoMaxPct: 0 }, ...reglasDePool })
    : null;

  // Las re-tasaciones por familia se publican aunque no haya precio de referencia: el puente también dispara
  // contra un precio de bodega, y un costo que no es el que alguien pagó tiene que decirlo la pantalla.
  formulacion.supuestos.push(...puentesDePrecio.supuestos);
  const puenteado = new Set(puentesDePrecio.puentes.map((p) => p.ig));

  if (args.precioReferenciaKg && args.precioReferenciaKg > 0) {
    const sinPrecioBodega = ingredientes.filter((f) => f.precioKgTalCual > 0 && !conPrecioDeBodega.has(f.ig));
    // Las filas con precio propio ya no son «valoradas al promedio», así que se sacan antes de contar las otras
    // dos: si no, el supuesto afirmaría un promedio que el LP no usó para esas filas.
    const conPrecioPropio = sinPrecioBodega.filter((f) => conPrecioDeclarado.has(f.ig));
    // Una fila re-tasada por su hermana de familia tampoco se valoró al promedio: su nota ya dijo con qué precio
    // entró, y contarla acá afirmaría dos cifras distintas para la misma línea.
    const conPromedio = sinPrecioBodega.filter((f) => !conPrecioDeclarado.has(f.ig) && !puenteado.has(f.ig));
    // Con dos precios declarados, un solo supuesto diría una cifra que no es la que usó el LP: se separan.
    const conPrecioFinca = args.precioFincaKg && args.precioFincaKg > 0
      ? conPromedio.filter((f) => f.deLaFinca === true)
      : [];
    const conPrecioReferencia = conPromedio.length - conPrecioFinca.length;
    if (conPrecioPropio.length > 0) {
      formulacion.supuestos.push(
        `${conPrecioPropio.length} fila(s) se valoraron con el precio que escribiste para ese alimento, no con el `
        + `promedio: la mezcla salió de tus precios, así que si cambian, cambia la mezcla.`,
      );
    }
    if (conPrecioReferencia > 0) {
      formulacion.supuestos.push(
        `${conPrecioReferencia} fila(s) sin precio de bodega se valoraron con el precio de referencia indicado ` +
        `($${MONEDA.format(Math.round(args.precioReferenciaKg))}/kg): el costo de la mezcla es una simulación, no una cifra de compra.`,
      );
    }
    if (conPrecioFinca.length > 0) {
      formulacion.supuestos.push(
        `${conPrecioFinca.length} fila(s) de alimento tuyo (criado en la finca, seco o fresco) se valoraron a $`
        + `${MONEDA.format(Math.round(args.precioFincaKg!))}/kg, el número que tú diste para lo que produces, no al precio del `
        + `saco. Si eso es más caro de lo que te cuesta criarlo, la mezcla cambia: lo propio entra cuando sale `
        + `más barato por kilo de materia seca que lo comprado.`,
      );
    }
  }

  /**
   * Procedencia de los números de la mezcla. Se dice acá y no solo en la tabla porque la diferencia no es
   * cosmética: con la base de proteína equivocada la misma finca pasa de $1.274 a $1.837 por kilo de materia
   * seca, y el único modo de que el productor lo detecte es que sepa qué número es suyo.
   */
  const conFicha = formulacion.lineas
    .map((l) => origenes.get(l.ig))
    // Una ficha sin ningún nutriente digitado puso el precio, no los números: no va en este conteo.
    .filter((o): o is OrigenAplicado => o !== undefined && o.deFicha.length > 0);
  if (conFicha.length > 0) {
    const convertidas = conFicha.filter((o) => o.proteinaConvertida).length;
    formulacion.supuestos.push(
      `${conFicha.length} fila(s) de la mezcla llevan los números de tus fichas, no el valor típico del `
      + `catálogo curado${convertidas > 0 ? `, y ${convertidas} convirtieron la proteína de base fresca a materia `
        + `seca con su propio %MS` : ""}. Si el garantiado de tu saco reporta la proteína en la otra base, corrige `
      + `el número en la ficha: con la base equivocada la mezcla cambia de costo sin cambiar de forma.`,
    );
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
      ? await buscarReferenciaCarne({ especie: args.especie, hasta: fecha }) : null,
    huevo: tieneHuevoMedible(args.especie)
      ? await buscarReferenciaHuevo({ especie: args.especie, desde: `${fecha.slice(0, 7)}-01`, hasta: fecha })
      : null,
  };

  /**
   * Qué quedó fuera de tu lista y por qué. Con mezcla que cierra basta la cadena por fila; cuando no cierra se
   * prueba producto por producto quién bloquea —y solo se promete el remedio que cerró al aplicarlo—, o se
   * piden varios cambios a la vez si ningún producto explica el bloqueo solo.
   */
  const nombres = new Map<string, string>([
    ...ingredientes.map((f) => [f.ig, f.nombre] as const),
    ...descartes.map((d) => [d.ig, d.nombre] as const),
    ...formulacion.excluidas.map((e) => [e.ig, e.nombre] as const),
  ]);
  // La clave de cálculo puede ser el id de un saco; el código que se le muestra a quien mira la pantalla es la
  // clase del catálogo, y en un producto sin clase no hay nada que mostrar —el nombre ya lo identifica.
  const clases = new Map<string, string | null>([
    ...ingredientes.map((f) => [f.ig, f.clase ?? null] as const),
    ...descartes.map((d) => [d.ig, d.clase] as const),
    ...formulacion.excluidas.map((e) => [e.ig, e.clase] as const),
  ]);
  const enMezcla = new Set(formulacion.lineas.map((l) => l.ig));
  const descartadas = new Map(descartes.map((d) => [d.ig, d.motivo]));
  const excluidas = new Map(formulacion.excluidas.map((e) => [e.ig, e.motivo]));
  let noEntraron: Array<{ ig: string; nombre: string; clase: string | null; motivo: string }> = [];
  let sugerencias: Array<{ ig: string; nombre: string; clase: string | null; motivo: string }> = [];

  if (marcadas && marcadas.size > 0) {
    /** Lo que se reporta es la MARCA que el usuario tocó, no el saco: detrás puede haber dos bolsas del mismo IG. */
    const sacosDe = (marca: string) => clavesPorMarca.get(marca) ?? [marca];
    const primera = <T,>(claves: readonly string[], leer: (c: string) => T | undefined): T | undefined => {
      for (const c of claves) {
        const v = leer(c);
        if (v !== undefined) return v;
      }
      return undefined;
    };
    const fila = (marca: string, motivo: string) => ({
      ig: marca,
      nombre: primera(sacosDe(marca), (c) => nombres.get(c)) ?? nombres.get(marca) ?? marca,
      clase: primera(sacosDe(marca), (c) => clases.get(c) ?? undefined) ?? (marca.startsWith("IG-") ? marca : null),
      motivo,
    });
    // Regla primero: si el alimento no puede entrar (ficha o pool), eso es lo que hay que decir, sin importar
    // cómo se marcó. Después viene el caso «pudo entrar y no lo necesitaron», que desde que `formularDieta`
    // nombra cada cero con «la mezcla óptima no le dio peso» se llevaba la línea «a veces» por delante y la
    // dejaba inalcanzable. La marca no sacó el alimento: le permitió salir. Decirlo evita que se lea como veto.
    const motivoDe = (marca: string): string => {
      const regla = primera(sacosDe(marca), (c) => descartadas.get(c));
      if (regla !== undefined) return regla;
      const cero = primera(sacosDe(marca), (c) => excluidas.get(c));
      if (cero === undefined) {
        return estacional.has(marca)
          ? "La marcaste como «a veces» y esta mezcla no la necesitó."
          : "El optimador la dejó fuera de la mezcla que cierra con lo que marcaste.";
      }
      return estacional.has(marca) ? `La marcaste como «a veces» y ${cero}` : cero;
    };
    const rechazadas = () => [...marcadas]
      .filter((marca) => sacosDe(marca).some((c) => descartadas.has(c) || excluidas.has(c)))
      .map((marca) => fila(marca, motivoDe(marca)));

    if (formulacion.estado === "infeasible") {
      // Sondeos verificados: si el catálogo solo ya cierra, se recorre lo forzado en el orden del usuario y se
      // prueba aflojar cada fila (sacarla de forzados) y quitarla del pool. Solo lo que cerró la mezcla de
      // verdad se promete como remedio.
      const sinPisos = formularDieta({ ingredientes, rangos, ...reglasDePool });
      const culpables: Array<{ ig: string; remedio: string }> = [];
      const forzadasMarcas = (forzadas ?? []).filter((marca) => sacosDe(marca)
        .some((c) => ingredientes.some((f) => f.ig === c)));
      if (sinPisos.estado === "optimada") {
        for (const marca of forzadasMarcas) {
          const claves = new Set(sacosDe(marca));
          // Se prueba la marca completa —sacar todos sus sacos— porque eso es lo que hace el botón de la
          // pantalla: prometer el remedio de una bolsa cuando quitar el producto no lo reproduce sería mentir.
          const aflojando = formularDieta({
            ingredientes, rangos, forzados: new Set([...(forzados ?? [])].filter((c) => !claves.has(c))), ...reglasDePool,
          });
          const sinLaFila = formularDieta({
            ingredientes: ingredientes.filter((f) => !claves.has(f.ig)), rangos, forzados, ...reglasDePool,
          });
          const cierraAflojando = aflojando.estado === "optimada";
          const cierraQuitando = sinLaFila.estado === "optimada";
          if (!cierraAflojando && !cierraQuitando) continue;
          culpables.push({
            ig: marca,
            remedio: cierraAflojando && cierraQuitando
              ? REMEDIO_AMBOS
              : cierraAflojando
                ? REMEDIO_SOLO_A_VECES
                : REMEDIO_SOLO_QUITAR,
          });
        }
      }
      if (culpables.length > 0) {
        sugerencias = culpables.map((c) => fila(c.ig, c.remedio));
        noEntraron = [
          ...culpables.map((c) => fila(c.ig, "Obligarla dentro no deja combinación posible con lo demás que marcaste.")),
          ...rechazadas(),
        ];
      } else {
        // Sin un culpable solo que explique el bloqueo: se piden varios cambios, no un remedio que no existe.
        noEntraron = [
          ...(sinPisos.estado === "optimada" ? forzadasMarcas.map((marca) => fila(marca, MOTIVO_CAMBIOS_VARIOS)) : []),
          ...rechazadas(),
        ];
      }
    } else {
      noEntraron = [...marcadas].filter((marca) => !sacosDe(marca).some((c) => enMezcla.has(c)))
        .map((marca) => fila(marca, motivoDe(marca)));
    }
  }

  /**
   * Qué hay que conseguir. Dos casos y ninguno es una promesa: (a) la mezcla cerró y alguna línea no tiene saco
   * en la bodega —eso se consigue, y sus números son del catálogo, no medidos en la finca—; (b) la mezcla no
   * cerró, y se prueba ingrediente por ingrediente del catálogo si con él dentro cierra de verdad.
   */
  const deBodega = new Set(origenes.keys());
  let porConseguir: ResultadoCalculadora["porConseguir"] = [];
  if (formulacion.estado === "optimada") {
    porConseguir = formulacion.lineas
      .filter((l) => !deBodega.has(l.ig))
      .map((l) => ({
        ig: l.ig, nombre: l.nombre, clase: l.clase,
        fraccionMateriaSecaPct: l.fraccionMateriaSecaPct,
        motivo: "No está en tu bodega: hay que conseguirlo. Sus números son valores típicos del catálogo, no medidos en tu finca.",
      }));
  } else {
    // El cierre de una mezcla no depende del precio: factibilidad y optimalidad son cosas distintas. Por eso el
    // sondeo puede darle un precio nominal al catálogo y afirmar solo que «cierra», nunca cuánto cuesta. Un solo
    // complemento casi nunca basta —una postura sin proteína ni calcio necesita dos— así que se resuelve con
    // todo el catálogo disponible y se reporta el conjunto que hace falta conseguir.
    const conPrecio = ingredientes.filter((f) => f.precioKgTalCual > 0);
    const nominal = args.precioReferenciaKg && args.precioReferenciaKg > 0
      ? args.precioReferenciaKg
      : conPrecio.length > 0
        ? conPrecio.reduce((suma, f) => suma + f.precioKgTalCual, 0) / conPrecio.length
        : 1;
    const prueba = formularDieta({
      ingredientes: ingredientes.map((x) => (deBodega.has(x.ig) ? x : { ...x, precioKgTalCual: nominal })),
      rangos,
      forzados,
      ...reglasDePool,
    });
    if (prueba.estado === "optimada") {
      porConseguir = prueba.lineas
        .filter((l) => !deBodega.has(l.ig))
        .map((l) => ({
          ig: l.ig, nombre: l.nombre, clase: l.clase,
          fraccionMateriaSecaPct: l.fraccionMateriaSecaPct,
          motivo: "Con esto dentro la mezcla cierra (verificado re-resolviendo con lo que ya marcas). Falta tu "
            + "precio: el costo se sabe cuando registres el saco. Sus números son valores típicos del catálogo.",
        }));
    }
  }

  // El kilo de producto se deriva de la mezcla que acaba de salir, no de un promedio aparte: la curva publicada de
  // la raza pone los gramos de huevo o la ganancia de peso por día y la ración servida pone el costo. Por eso el
  // número solo existe cuando hay perfil tasado; si la curva no llega a la etapa, se devuelve el motivo y la
  // pantalla muestra el hueco en vez de inventar un margen.
  const kiloProducto = costoPorKgDeProducto({
    especie: args.especie,
    etapa,
    gramosAlimentoDia: consumo,
    costoKgAlimento: formulacion.perfil?.costoKgTalCual ?? 0,
  });

  return {
    especie: args.especie,
    etapa: etapa ? { stageKey: etapa.stageKey, stageLabel: etapa.stageLabel, source: etapa.source } : null,
    consumoDiarioGTalCual: consumo,
    consumoDeclaradoGTalCual: consumoDeclarado,
    materiaSecaDiaG,
    frescoMaxPct,
    fincaMaxPct,
    formulacion: { ...formulacion, gramosPorAnimal },
    descartes,
    noEntraron,
    sugerencias,
    porConseguir,
    filasDespensa: despensa.length,
    filasCandidatas: ingredientes.length + descartes.length,
    filasFormulables: ingredientes.length,
    filasConPrecioDeBodega: conPrecioDeBodega.size,
    filasConPrecioIndicado: ingredientes.filter((f) => f.precioKgTalCual > 0 && !conPrecioDeBodega.has(f.ig)).length,
    origenes: {
      aplicadas: [...origenes.values()].filter((o) => o.deFicha.length > 0).length,
      porIngrediente: Object.fromEntries(origenes),
      // Filtrado a las líneas servidas: de lo descartado no hay que dar cuenta ante el productor, y la pantalla
      // no necesita 63 dueños para tres ingredientes.
      procedencia: Object.fromEntries(formulacion.lineas
        .map((l) => [l.ig, procedencia.get(l.ig)] as const)
        .filter((e): e is readonly [string, ProcedenciaFila] => e[1] !== undefined)),
    },
    valoresPublicados: valoresPublicadosDeLaMezcla(formulacion.lineas, ingredientes),
    ingesta,
    producto: kiloProducto.producto,
    motivoSinProducto: kiloProducto.motivo,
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
