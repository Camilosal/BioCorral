/**
 * Lectura y rechazo de la consulta de ración, compartida por `/api/formulador/dieta` (con sesión) y
 * `/api/public/racion` (sin ella).
 *
 * Vive aparte porque las dos calculadoras formulan con el mismo motor y tienen que rechazar lo mismo: una
 * copia del validador en cada ruta garantiza que una de las dos se quede atrás cuando se agregue un parámetro.
 * `precioObligatorio` es la única diferencia real —fuera de la app no hay bodega que consulte, así que sin
 * precio declarado del visitante no hay costo posible.
 */
import { NUTRITION_STAGES } from "@/lib/configuration/nutrition-master";
import { isFeedingSpecies, SPECIES_LABELS, type FeedingSpecies } from "@/lib/species";

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const ID_MAESTRO = /^IG-\d{3}$/;
const MAX_MARCADAS = 40;

/**
 * `"IG-013,ig-045"` → `["IG-013","IG-045"]`. `undefined` = no viene (vacío cuenta como ausente, spec §7.1);
 * `null` = viene inválida.
 */
function leerIds(params: URLSearchParams, clave: string): string[] | null | undefined {
  const crudo = params.get(clave);
  if (crudo === null || crudo.trim() === "") return undefined;
  const ids = crudo.split(",").map((x) => x.trim().toUpperCase()).filter((x) => x !== "");
  if (ids.length === 0 || ids.length > MAX_MARCADAS) return null;
  if (ids.some((x) => !ID_MAESTRO.test(x))) return null;
  return [...new Set(ids)];
}

export interface ConsultaRacion {
  especie: FeedingSpecies;
  stageKey?: string;
  gramos?: number;
  fresco?: number;
  precio?: number;
  /** Valor que el visitante asigna al kilo de lo que él produce. Opcional: sin él, lo propio se paga al precio de referencia. */
  finca?: number;
  /** Lo que el productor tiene o quiere usar: marca el conjunto candidato (spec §2.1). */
  disponibles?: string[];
  /** Subconjunto de `disponibles` con sello «a veces»: se prefiere, no se exige (spec §2.6). */
  estacionales?: string[];
  /** El visitante pidió variantes de la mezcla (spec §4). */
  opciones?: boolean;
  fecha?: string;
  sinReferencia: boolean;
}

export type LecturaConsulta =
  | { ok: true; consulta: ConsultaRacion }
  | { ok: false; mensaje: string };

/** `undefined` = no viene; `null` = viene inválido. El llamador distingue los dos casos. */
function leerNumero(params: URLSearchParams, clave: string, min: number, max: number): number | null | undefined {
  const crudo = params.get(clave);
  if (crudo === null || crudo.trim() === "") return undefined;
  const valor = Number(crudo);
  return Number.isFinite(valor) && valor >= min && valor <= max ? valor : null;
}

export function leerConsultaRacion(
  params: URLSearchParams,
  args: { precioObligatorio: boolean; idsDelMaestro?: ReadonlySet<string> },
): LecturaConsulta {
  const especie = params.get("especie");
  if (!especie) {
    return { ok: false, mensaje: "Di qué especie vas a formular (gallina, pollo, codorniz, pato, conejo, cuy o gallo)." };
  }
  if (!isFeedingSpecies(especie)) {
    return { ok: false, mensaje: `«${especie}» no es una especie formulable.` };
  }

  const etapa = params.get("etapa");
  if (etapa && !NUTRITION_STAGES.some((s) => s.stageKey === etapa && s.species === especie)) {
    const validas = NUTRITION_STAGES.filter((s) => s.species === especie).map((s) => s.stageKey).join(", ");
    return { ok: false, mensaje: `La ${SPECIES_LABELS[especie].singular} no tiene la etapa «${etapa}». Etapas: ${validas}.` };
  }

  const gramos = leerNumero(params, "gramos", 1, 5000);
  if (gramos === null) return { ok: false, mensaje: "La ración diaria debe ser un número entre 1 y 5000 gramos." };

  const fresco = leerNumero(params, "fresco", 0, 100);
  if (fresco === null) return { ok: false, mensaje: "El tope de fresco es un porcentaje entre 0 y 100." };

  const precio = leerNumero(params, "precio", 1, 100000);
  if (precio === null) return { ok: false, mensaje: "El precio de referencia debe ser un valor entre $1 y $100.000 por kilo." };
  if (args.precioObligatorio && precio === undefined) {
    return { ok: false, mensaje: "Escribe el precio de referencia por kilo: sin él no hay costo que calcular." };
  }

  const finca = leerNumero(params, "finca", 1, 100000);
  if (finca === null) {
    // El piso es 1 y no 0 por una razón del motor: una fila con precio $0 se descarta como «sin precio», así que
    // decir «gratis» quitaría el forraje de la mezcla en vez de darle todo el peso. Se dice, no se calla.
    return {
      ok: false,
      mensaje: "El precio de tu propio alimento debe ser un valor entre $1 y $100.000 por kilo. Si te sale gratis, "
        + "escribe 1: el motor toma $0 como «sin precio registrado» y saca la fila de la mezcla.",
    };
  }

  const disponibles = leerIds(params, "disponibles");
  if (disponibles === null) {
    return {
      ok: false,
      mensaje: `«${params.get("disponibles")}» no es una lista de ids del maestro: usa el código IG-###, `
        + `separados por coma (IG-013,IG-045), máximo ${MAX_MARCADAS}.`,
    };
  }
  const estacionales = leerIds(params, "estacionales");
  if (estacionales === null) {
    return {
      ok: false,
      mensaje: `«${params.get("estacionales")}» no es una lista de ids del maestro: usa el código IG-###, `
        + "separados por coma.",
    };
  }
  if (estacionales && (!disponibles || !estacionales.every((id) => disponibles.includes(id)))) {
    const sobran = estacionales.filter((id) => !disponibles?.includes(id)).join(", ");
    return { ok: false, mensaje: `Marcaste ${sobran} como estacional sin tenerlo en tu lista.` };
  }
  if (disponibles && args.idsDelMaestro) {
    const maestro = args.idsDelMaestro;
    const desconocidas = disponibles.filter((id) => !maestro.has(id));
    if (desconocidas.length > 0) {
      return {
        ok: false,
        mensaje: `Estos códigos no están en el maestro de alimentos: ${desconocidas.join(", ")}.`,
      };
    }
  }

  const fecha = params.get("fecha");
  if (fecha !== null && fecha !== "" && !FECHA.test(fecha)) {
    return { ok: false, mensaje: "La fecha debe tener el formato AAAA-MM-DD." };
  }

  return {
    ok: true,
    consulta: {
      especie,
      stageKey: etapa ?? undefined,
      gramos,
      fresco,
      precio,
      finca,
      fecha: fecha || undefined,
      disponibles,
      estacionales,
      opciones: params.get("opciones") === "1",
      sinReferencia: params.get("sinReferencia") === "1",
    },
  };
}
