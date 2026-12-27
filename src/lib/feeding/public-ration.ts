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
import { calcularRacion, type FuentesCalculadora } from "@/lib/feeding/diet-calculator";
import type { FeedingSpecies } from "@/lib/species";

/** Sin precios de bodega y sin parámetros confirmados: el LP solo conoce el precio único que escribe el visitante. */
const FUENTES_PUBLICAS: FuentesCalculadora = { precios: {}, valoresConfirmados: {} };

/** El bulto en que se compra el concentrado en la región; el mismo que descuenta el inventario de la app. */
const KILOS_POR_BULTO = 40;

export interface LineaRacionPublica {
  nombre: string;
  /** % del peso de la mezcla, el número con el que se pesa al mezclar. */
  participacionTalCualPct: number;
  gramosPorAnimalDia: number;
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
  consumoDiarioGTalCual: number;
  precioReferenciaKg: number;
  filasDelMaestro: number;
  filasConsideradas: number;
  filasFuera: number;
  mezcla: LineaRacionPublica[];
  costo: CostoReferencial | null;
  supuestos: string[];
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

export async function calcularRacionPublica(args: {
  especie: FeedingSpecies;
  stageKey?: string;
  consumoDiarioGTalCual?: number;
  frescoMaxPct?: number;
  precioReferenciaKg: number;
}): Promise<ResultadoRacionPublica> {
  const r = await calcularRacion({
    especie: args.especie,
    stageKey: args.stageKey,
    consumoDiarioGTalCual: args.consumoDiarioGTalCual,
    frescoMaxPct: args.frescoMaxPct,
    precioReferenciaKg: args.precioReferenciaKg,
    sinReferencia: true,
    fuentes: FUENTES_PUBLICAS,
  });

  const gramos = new Map((r.formulacion.gramosPorAnimal ?? []).map((g) => [g.ig, g.gramosTalCual]));
  const perfil = r.formulacion.perfil;
  const kiloRacion = perfil?.costoKgTalCual ?? null;

  return {
    estado: r.formulacion.estado,
    motivo: r.formulacion.estado === "optimada" ? null : MOTIVO_PUBLICO[r.formulacion.estado],
    especie: r.especie,
    etapa: r.etapa?.stageLabel ?? null,
    consumoDiarioGTalCual: r.consumoDiarioGTalCual,
    precioReferenciaKg: args.precioReferenciaKg,
    filasDelMaestro: r.filasMaestro,
    filasConsideradas: r.filasFormulables,
    filasFuera: r.descartes.length + r.formulacion.excluidas.length,
    mezcla: r.formulacion.lineas.map((l) => ({
      nombre: l.nombre,
      participacionTalCualPct: l.participacionTalCualPct,
      gramosPorAnimalDia: gramos.get(l.ig) ?? 0,
    })),
    costo: perfil && kiloRacion !== null
      ? {
        bulto40: kiloRacion * KILOS_POR_BULTO,
        animalDia: (kiloRacion * r.consumoDiarioGTalCual) / 1000,
      }
      : null,
    supuestos: [
      `Todo el alimento se valoró al mismo precio ($${Math.round(args.precioReferenciaKg)}/kg) porque sin cuenta no`
      + " leemos tu bodega: con un precio único la mezcla favorece los ingredientes más secos por kilo, no los más"
      + " baratos de tu región. Es un promedio del mercado que tú declaras, no una cifra de compra.",
      ...r.formulacion.supuestos.map(sinCodigosDelMaestro),
    ],
  };
}
