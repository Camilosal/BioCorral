/**
 * Calculadora de raciones abierta a quien no tiene cuenta (el gancho público).
 *
 * No es otro motor: llama a `calcularRacion` con las fuentes inyectadas vacías, de modo que lo único que se lee
 * es el maestro de alimentos publicado. Un visitante no tiene bodega ni `app_settings`, y exponer esas tablas
 * sería peor que no responder: revelaría precios de compra de una granja ajena.
 *
 * El recorte del resultado es la parte que importa. Viaja la mezcla (nombre, %, gramos por ave) y el costo
 * derivado del precio que el visitante declaró; no viaja ninguna concentración nutricional, ni por ingrediente
 * ni de la ración completa, porque esa tabla —y el contraste contra el rango de la etapa— es lo que la app
 * entrega a quien registra su granja.
 */
import { calcularRacion, type BrechaDespensa, type FuentesCalculadora } from "@/lib/feeding/diet-calculator";
import { PALABRA_NUTRIENTE } from "@/lib/feeding/nutrition-validator";
import { explorarOpciones, type VarianteCalculadora } from "@/lib/feeding/diet-options";
import { KILOS_POR_BULTO } from "@/lib/feeding/racion-rebano";
import { isFreshFeedCategory } from "@/lib/feed-classification";
import type { FeedingSpecies } from "@/lib/species";

/** Sin precios de bodega y sin parámetros confirmados: el LP solo conoce el precio único que escribe el visitante. */
const FUENTES_PUBLICAS: FuentesCalculadora = { precios: {}, valoresConfirmados: {} };

/** El precio se lee en prosa, no en una consola: "$2.800/kg" como en cualquier otra parte de la pantalla. */
const MONEDA = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 });

export interface LineaRacionPublica {
  nombre: string;
  /** % del peso de la mezcla, el número con el que se pesa al mezclar. */
  participacionTalCualPct: number;
  gramosPorAnimalDia: number;
  /**
   * Si la fila pertenece a los alimentos de finca (frescos o semiprocesados de un paso). Se deriva de la
   * clasificación del maestro con `isFreshFeedCategory`, la misma función que usa el tope del LP: viaja el
   * booleano y no la categoría porque la categoría es una clave interna de curación, y lo que decide el
   * productor es cuánto puede echar de lo que cría y cuánto tiene que comprar.
   */
  deLaFinca: boolean;
}

export interface CostoReferencial {
  /** Lo que cuesta preparar 40 kg (un bulto) de esta mezcla al precio declarado. */
  bulto40: number;
  /** Lo que come un animal por día, veces ese precio. */
  animalDia: number;
  // No se publica costo por kilo: con un precio único declarado sería repetir el número que escribió el visitante.
}

export interface ResultadoRacionPublica {
  estado: "optimada" | "infeasible" | "sin_candidatos";
  motivo: string | null;
  especie: FeedingSpecies;
  etapa: string | null;
  /** Lo que hay que echar: los gramos de la etapa ya compensados por el agua que trajo el alimento de finca. */
  consumoDiarioGTalCual: number;
  /** Los gramos que la etapa declara (o el visitante escribió) antes de compensar. Iguales si la mezcla es seca. */
  consumoDeclaradoGTalCual: number;
  /** De los gramos servidos, cuántos son materia seca. El resto es agua: no alimenta, solo llena el buche. */
  materiaSecaDiaG: number | null;
  /** La ración compensada confrontada con la ventana de la etapa. Viaja el texto, no las concentraciones. */
  ingesta: { dentro: boolean; texto: string } | null;
  precioReferenciaKg: number;
  /** Lo que el visitante declaró por kilo de su propio alimento. `null` si no declaró: entonces valió igual que el saco. */
  precioFincaKg: number | null;
  filasDelMaestro: number;
  filasConsideradas: number;
  filasFuera: number;
  mezcla: LineaRacionPublica[];
  /**
   * % del peso tal cual de la mezcla que viene de alimento de finca. `null` cuando no hubo mezcla: afirmar 0 %
   * en una ración que no se pudo armar sería decir algo de una solución que no existe.
   */
  frescoPctTalCual: number | null;
  /** El tope que el visitante pidió (`null` si no pidió ninguno), para que la pantalla lo repita y no lo pierda. */
  frescoMaxPct: number | null;
  costo: CostoReferencial | null;
  supuestos: string[];
  /** Lo que marcaste y no entró a la mezcla, con el motivo en texto llano (sin códigos ni cifras). */
  noEntraron: Array<{ nombre: string; motivo: string }>;
  /**
   * Única identidad del maestro que viaja en el payload de ración (spec §7.5): la pulsación «Agregar y
   * recalcular» necesita la id y el picker público ya publica ids por diseño.
   */
  sugerencias: Array<{ id: string; nombre: string; motivo: string }>;
  /** Variantes «ver opciones», pedidas con `opciones=1`. `mezcla`/`costo` son la misma forma recortada. */
  opciones: Array<{
    clave: string;
    titulo: string;
    motivo: string;
    mezcla: LineaRacionPublica[] | null;
    costo: CostoReferencial | null;
  }>;
}

/**
 * El maestro nombra sus filas con el código interno del catálogo (`IG-013`). En la pantalla de curación eso es
 * trazabilidad; para un visitante son caracteres sin significado, así que el supuesto se conserva y solo se
 * retira la lista entre paréntesis.
 */
const sinCodigosDelMaestro = (texto: string): string => texto.replace(/\s*\((?:IG-[^)]*)\)/g, "");

/**
 * Por qué no hay mezcla, dicho sin abrir el catálogo. El motivo fino que arma `diet-formulator` nombra la fila
 * que traba cada rango y el valor que aporta (`IG-045 llega a 3.215 %`): eso es precisamente la tabla
 * nutricional que pertenece a la cuenta, así que el público se queda con el hecho, no con la evidencia.
 */
const MOTIVO_PUBLICO: Record<"infeasible" | "sin_candidatos", string> = {
  infeasible:
    "Ninguna combinación de los alimentos del maestro cumple a la vez todos los rangos de esta etapa. Dentro de la"
    + " cuenta se ve qué fila la traba y cuánto aporta cada una.",
  sin_candidatos:
    "Ninguna fila del maestro sirve para esta especie con los datos que tiene cargados. Dentro de la cuenta se"
    + " listan las filas y qué les falta.",
};

/**
 * Con despensa, el motivo público nombra el nutriente en falta en palabras —sin números— y sin despensa se usa
 * el texto genérico de `MOTIVO_PUBLICO`. `brechas` no viaja: se lee acá y se publica solo la frase (spec §7.5).
 */
function motivoDeNoCierre(
  estado: "infeasible" | "sin_candidatos",
  conDespensa: boolean,
  brechas: ReadonlyArray<BrechaDespensa>,
): string {
  if (!conDespensa) return MOTIVO_PUBLICO[estado];
  if (estado === "sin_candidatos") {
    return "Ninguna de las filas que marcaste sirve para esta especie con los datos que tiene cargados. "
      + "Revisa tu lista o márcate otra comida.";
  }
  const primera = brechas[0];
  if (!primera) return "Los topes de uso no dejan cerrar la mezcla con lo que marcaste.";
  return `Con los alimentos que marcaste no se llega a ${PALABRA_NUTRIENTE[primera.nutriente]} dentro del rango `
    + "de esta etapa. Agrega un alimento que lo aporte o ajusta tu lista.";
}

export async function calcularRacionPublica(args: {
  especie: FeedingSpecies;
  stageKey?: string;
  consumoDiarioGTalCual?: number;
  frescoMaxPct?: number;
  precioReferenciaKg: number;
  /** Precio del alimento que el visitante cría; ve a las filas «En Fresco» y nunca pisa un precio de bodega. */
  precioFincaKg?: number;
  disponibles?: string[];
  estacionales?: string[];
  opciones?: boolean;
}): Promise<ResultadoRacionPublica> {
  const base = {
    especie: args.especie,
    stageKey: args.stageKey,
    consumoDiarioGTalCual: args.consumoDiarioGTalCual,
    frescoMaxPct: args.frescoMaxPct,
    precioReferenciaKg: args.precioReferenciaKg,
    precioFincaKg: args.precioFincaKg,
    sinReferencia: true as const,
    fuentes: FUENTES_PUBLICAS,
    disponibles: args.disponibles,
    estacionales: args.estacionales,
  };
  const r = await calcularRacion(base);

  // La MISMA proyección recortada para la mezcla principal y para cada variante: misma forma, mismo criterio.
  const proyectar = (fuente: typeof r) => {
    const g = new Map((fuente.formulacion.gramosPorAnimal ?? []).map((x) => [x.ig, x.gramosTalCual]));
    const p = fuente.formulacion.perfil;
    const kilo = p?.costoKgTalCual ?? null;
    return {
      mezcla: p
        ? fuente.formulacion.lineas.map((l) => ({
          nombre: l.nombre,
          participacionTalCualPct: l.participacionTalCualPct,
          gramosPorAnimalDia: g.get(l.ig) ?? 0,
          deLaFinca: isFreshFeedCategory(l.categoria),
        }))
        : null,
      costo: p && kilo !== null
        ? {
          bulto40: kilo * KILOS_POR_BULTO,
          animalDia: (kilo * fuente.consumoDiarioGTalCual) / 1000,
        }
        : null,
    };
  };

  const opcionesPublicas = args.opciones
    ? (await explorarOpciones({ base, mezcla: r.formulacion.lineas.map(({ ig, nombre }) => ({ ig, nombre })) }))
      .map((v: VarianteCalculadora) => {
        const { mezcla, costo } = v.resultado ? proyectar(v.resultado) : { mezcla: null, costo: null };
        return { clave: v.clave, titulo: v.titulo, motivo: v.motivo, mezcla, costo };
      })
    : [];

  // El motivo de cada `noEntraron` viene del cruce con `formulacion.excluidas` («sin %MS o sin precio»…), sin
  // códigos del maestro. Lo que no quedó excluido, fue 0 % del optimador.
  const motivoDeExclusion = new Map(r.formulacion.excluidas.map((e) => [e.ig, sinCodigosDelMaestro(e.motivo)]));
  const principal = proyectar(r);
  const estado = r.formulacion.estado;

  return {
    estado,
    motivo: estado === "optimada"
      ? null
      : motivoDeNoCierre(estado, (args.disponibles?.length ?? 0) > 0, r.brechas),
    especie: r.especie,
    etapa: r.etapa?.stageLabel ?? null,
    consumoDiarioGTalCual: r.consumoDiarioGTalCual,
    consumoDeclaradoGTalCual: r.consumoDeclaradoGTalCual,
    materiaSecaDiaG: r.materiaSecaDiaG,
    ingesta: r.ingesta,
    precioReferenciaKg: args.precioReferenciaKg,
    precioFincaKg: args.precioFincaKg ?? null,
    filasDelMaestro: r.filasMaestro,
    filasConsideradas: r.filasFormulables,
    filasFuera: r.descartes.length + r.formulacion.excluidas.length,
    mezcla: principal.mezcla ?? [],
    frescoPctTalCual: r.formulacion.perfil?.frescoPctTalCual ?? null,
    frescoMaxPct: args.frescoMaxPct ?? null,
    costo: principal.costo,
    supuestos: [
      args.precioFincaKg === undefined
        ? `Todo el alimento se valoró al mismo precio ($${MONEDA.format(Math.round(args.precioReferenciaKg))}/kg) porque sin cuenta no`
          + " leemos tu bodega: con un precio único la mezcla favorece los ingredientes más secos por kilo, no los más"
          + " baratos de tu región. Es un promedio del mercado que tú declaras, no una cifra de compra. Si quieres ver"
          + " tu forraje en la mezcla, dime a cuánto te sale el kilo de lo que crías."
        : `Comprado a $${MONEDA.format(Math.round(args.precioReferenciaKg))}/kg y lo que tú crías a `
          + `$${MONEDA.format(Math.round(args.precioFincaKg))}/kg:`
          + " el forraje entra en la mezcla cuando sale más barato por kilo de materia seca, que es la unidad con la que"
          + " compara el optimador. Un kilo de hoja al 20 % de materia seca rinde una quinta parte de kilo seco que un"
          + " concentrado, así que solo conviene si tu costo de criarlo es bastante más bajo.",
      ...r.formulacion.supuestos.map(sinCodigosDelMaestro),
    ],
    noEntraron: r.noEntraron.map((n) => ({
      nombre: sinCodigosDelMaestro(n.nombre),
      motivo: motivoDeExclusion.get(n.ig)
        ?? "El optimador la dejó fuera de la mezcla que cierra con lo que marcaste.",
    })),
    sugerencias: r.sugerencias.map((s) => ({
      id: s.ig,
      nombre: sinCodigosDelMaestro(s.nombre),
      motivo: s.motivo,
    })),
    opciones: opcionesPublicas,
  };
}
