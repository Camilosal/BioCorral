/**
 * Cuánto cuesta un kilo de lo que el animal produce, partiendo de la mezcla calculada.
 *
 * El optimador responde «cuánto cuesta el kilo de alimento»; lo que el productor decide con eso es si le sale el
 * kilo de carne o de huevo. El puente es la definición de conversión alimenticia, no un modelo nuevo:
 *
 *   $/kg producto = $/kg alimento × (gramos echados por día ÷ gramos de producto por día)
 *
 * Los gramos echados los afirma la mezcla. Los gramos de producto salen de las curvas publicadas que la plataforma
 * ya usa en `/produccion/peso` (`standard-curves.ts`: Aviagen, Hy-Line, FAO, INIA, Ohio 4-H) y del rendimiento de
 * faena del maestro de parámetros. En la calculadora abierta no hay lotes medidos, así que esta cifra es el
 * promedio esperado de la raza publicada —no la conversión de la finca— y se dice con su aritmética a la vista.
 *
 * Qué NO hace: no escala una conversión de raza por la energía de otra dieta (`diet-conversion.ts` explica por qué
 * eso sería fabricar el denominador) y no rellena una cifra cuando no hay curva. Sin curva, sin ventana o con
 * ganancia nula, devuelve el motivo y la pantalla muestra «Sin dato».
 */
import { HY_LINE_BROWN_HEN } from "@/lib/breed-standards";
import { getStandardCurves } from "@/lib/standard-curves";
import { concentracion, decimal, entero, moneda } from "@/lib/numeros-es-co";
import { PESO_HUEVO_REFERENCIA_G, getAllSpeciesParams } from "@/lib/species-params";
import type { StageNutritionRequirement } from "@/lib/feeding/nutrition-validator";
import type { FeedingSpecies } from "@/lib/species";

/** Semana por semana, en gramos de peso vivo (curva) o en gramos de producto por animal y día. */
interface PuntoCurva {
  week: number;
  target: number;
}

interface CurvaPublicada {
  puntos: PuntoCurva[];
  /** La fuente se muestra tal cual: la cifra heredada de una guía no puede parecer medida en la finca. */
  fuente: string;
}

export interface CostoProducto {
  /** `canal` = kilo de carne en canal; `vivo` = kilo de peso vivo (especie sin rendimiento publicado); `huevo`. */
  tipo: "canal" | "vivo" | "huevo";
  /** Cómo se nombra la cifra en la barra: «kg de carne en canal», «kg de huevo». */
  etiqueta: string;
  costoKg: number;
  /** Gramos de producto por animal y día: el denominador de la conversión. */
  gramosProductoDia: number;
  /** Kilos de alimento por kilo de producto: la conversión, que es el puente entre los dos precios. */
  conversionKgKg: number;
  /** La multiplicación con los números puestos, para que cualquiera la verifique sin creerle al software. */
  formula: string;
  fuente: string;
}

/**
 * Rendimiento de faena publicado para la especie, en %. El maestro trae un valor por raza (`pollo` 68–73,
 * `cuy` 64–68), y la calculadora abierta no sabe de qué línea es el animal del visitante: se promedian las razas
 * publicadas de esa especie y el promedio se nombra en el tooltip, en vez de elegir una raza al azar.
 */
export function rendimientoCanalPct(especie: FeedingSpecies): number | null {
  const valores = getAllSpeciesParams(especie)
    .map((p) => Number(p.carcassYieldPercent))
    .filter((v) => Number.isFinite(v) && v > 0 && v <= 100);
  if (valores.length === 0) return null;
  return valores.reduce((a, b) => a + b, 0) / valores.length;
}

/** Interpolación lineal con los extremos planos: fuera de la curva publicada no se extrapola crecimiento. */
function valorEnSemana(puntos: PuntoCurva[], semana: number): number {
  if (puntos.length === 0) return 0;
  if (semana <= puntos[0].week) return puntos[0].target;
  const ultimo = puntos[puntos.length - 1];
  if (semana >= ultimo.week) return ultimo.target;
  const arriba = puntos.findIndex((p) => p.week > semana);
  const bajo = puntos[arriba - 1];
  const alto = puntos[arriba];
  const r = (semana - bajo.week) / (alto.week - bajo.week);
  return bajo.target + (alto.target - bajo.target) * r;
}

/** La curva de peso vivo publicada: para `gallina` no hay curva de peso en `standard-curves` (solo postura). */
function curvaDePeso(especie: FeedingSpecies): CurvaPublicada | null {
  if (especie === "gallina") {
    return {
      puntos: HY_LINE_BROWN_HEN.map((p) => ({ week: p.week, target: p.targetG })),
      fuente: "Hy-Line Brown Management Guide, peso vivo semanal",
    };
  }
  const curva = getStandardCurves(especie).find((c) => c.metric === "peso");
  if (!curva) return null;
  return { puntos: curva.points.map((p) => ({ week: p.week, target: p.target })), fuente: curva.sourceLabel };
}

function curvaDePostura(especie: FeedingSpecies): CurvaPublicada | null {
  const curva = getStandardCurves(especie).find((c) => c.metric === "postura");
  if (!curva) return null;
  return { puntos: curva.points.map((p) => ({ week: p.week, target: p.target })), fuente: curva.sourceLabel };
}

/** % de postura ave-día del ciclo: el promedio de la curva desde que abre la etapa, no el pico. */
function posturaPromedio(curva: CurvaPublicada, desdeSemana: number): number | null {
  const tramo = curva.puntos.filter((p) => p.week >= desdeSemana);
  if (tramo.length === 0) return null;
  return tramo.reduce((a, b) => a + b.target, 0) / tramo.length;
}

/**
 * Costo por kilo de producto de la ración servida.
 *
 * Una etapa pone, la otra no: las de postura se costean contra la masa de huevo y las de crecimiento contra la
 * ganancia de peso. La ventana de semanas la declara la etapa (`minWeeks`/`maxWeeks`); si la etapa es abierta
 * («3+ semanas») la ventana cierra en la última semana publicada de la curva, que es hasta donde la guía afirma.
 */
export function costoPorKgDeProducto(args: {
  especie: FeedingSpecies;
  etapa: StageNutritionRequirement | null;
  /** Gramos tal cual que hay que echar por animal y día, ya corregidos por el agua del forraje. */
  gramosAlimentoDia: number;
  /** Lo que cuesta un kilo de esta mezcla tal cual. */
  costoKgAlimento: number;
}): { producto: CostoProducto | null; motivo: string | null } {
  const { especie, etapa, gramosAlimentoDia, costoKgAlimento } = args;
  const sinDato = (motivo: string) => ({ producto: null, motivo });

  if (!etapa) return sinDato("Falta elegir una etapa, y sin etapa no hay curva ni ventana de semanas.");
  if (!(gramosAlimentoDia > 0) || !(costoKgAlimento > 0)) {
    return sinDato("Sin mezcla calculada no hay ración que convertir en kilos de producto.");
  }

  const peso = curvaDePeso(especie);
  const postura = curvaDePostura(especie);
  const esPostura = etapa.stageKey.includes("postura") && !etapa.stageKey.includes("prepostura");
  const desde = etapa.minWeeks;
  const hasta = etapa.maxWeeks ?? peso?.puntos[peso.puntos.length - 1]?.week ?? null;

  if (esPostura) {
    const huevoG = PESO_HUEVO_REFERENCIA_G[especie];
    if (huevoG === undefined) {
      return sinDato(`El maestro no publica el peso del huevo de ${etapa.stageLabel.toLowerCase()}.`);
    }
    // La curva publicada manda; si la especie no tiene curva de postura, queda la puesta por ave-día del maestro.
    const pct = postura ? posturaPromedio(postura, desde) : null;
    const huevosDia = postura ? (pct as number) / 100 : valorDePuestaMaestro(especie) ?? 0;
    const porDia = huevosDia * huevoG;
    if (porDia <= 0) {
      return sinDato(
        postura
          ? `La curva de postura publicada no llega a la semana ${desde}, así que no hay huevos que costear.`
          : "El maestro no publica postura por ave y día para esta especie.",
      );
    }
    const conversion = gramosAlimentoDia / porDia;
    return {
      producto: {
        tipo: "huevo",
        etiqueta: "kg de huevo",
        costoKg: conversion * costoKgAlimento,
        gramosProductoDia: porDia,
        conversionKgKg: conversion,
        formula: `${entero(gramosAlimentoDia)} g de alimento al día ÷ ${entero(porDia)} g de huevo al día`
          + ` = ${concentracion(conversion)} kg de alimento por kg de huevo`,
        fuente: postura
          ? `${postura.fuente}, promedio desde la semana ${desde}, con huevo de ${huevoG} g de referencia`
          : `Puesta de ${concentracion(valorDePuestaMaestro(especie))} huevo por ave y día del maestro de`
            + ` parámetros, con huevo de ${huevoG} g de referencia`,
      },
      motivo: null,
    };
  }

  if (!peso) return sinDato(`No hay curva de peso vivo publicada para ${etapa.stageLabel.toLowerCase()}.`);
  if (hasta === null || hasta <= desde) {
    return sinDato("La etapa no declara una ventana de semanas, así que no hay ganancia de peso que medir.");
  }
  const gananciaG = valorEnSemana(peso.puntos, hasta) - valorEnSemana(peso.puntos, desde);
  const dias = (hasta - desde) * 7;
  if (!(gananciaG > 0) || !(dias > 0)) {
    return sinDato("La curva publicada no espera ganancia de peso dentro de esta etapa.");
  }
  const gananciaDia = gananciaG / dias;
  const conversion = gramosAlimentoDia / gananciaDia;
  const costoKgVivo = conversion * costoKgAlimento;
  const canal = rendimientoCanalPct(especie);

  if (canal === null) {
    return {
      producto: {
        tipo: "vivo",
        etiqueta: "kg de peso vivo",
        costoKg: costoKgVivo,
        gramosProductoDia: gananciaDia,
        conversionKgKg: conversion,
        formula: `${entero(gramosAlimentoDia)} g al día ÷ ${decimal(gananciaDia)} g ganados al día`
          + ` = ${concentracion(conversion)} kg de alimento por kg ganado`,
        fuente: `${peso.fuente}, semanas ${desde}–${hasta}`,
      },
      motivo: null,
    };
  }
  return {
    producto: {
      tipo: "canal",
      etiqueta: "kg de carne en canal",
      // Un kilo de canal cuesta el alimento de los kilos vivos que hacen falta para sacarlo.
      costoKg: costoKgVivo / (canal / 100),
      gramosProductoDia: gananciaDia * (canal / 100),
      conversionKgKg: conversion / (canal / 100),
      formula: `${concentracion(conversion)} kg de alimento por kg ganado × ${moneda(costoKgAlimento)}/kg`
        + ` ÷ ${entero(canal)} % de faena`,
      fuente: `${peso.fuente}, semanas ${desde}–${hasta}; faena ${entero(canal)} %`
        + " (promedio de las razas publicadas en el maestro de parámetros)",
    },
    motivo: null,
  };
}

/** Puesta por ave y día del maestro de parámetros, solo para las especies que no tienen curva publicada. */
function valorDePuestaMaestro(especie: FeedingSpecies): number | null {
  const valores = getAllSpeciesParams(especie)
    .map((p) => Number(p.eggsPerDayPerFemale))
    .filter((v) => Number.isFinite(v) && v > 0 && v <= 1);
  if (valores.length === 0) return null;
  return valores.reduce((a, b) => a + b, 0) / valores.length;
}
