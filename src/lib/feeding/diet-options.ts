// src/lib/feeding/diet-options.ts
/**
 * «Ver opciones» (spec §4): la segunda capa de la calculadora. Cada variante es `calcularRacion` re-resuelto
 * con otra restricción —el snapshot del maestro está cacheado 60 s—, no una tabla curada: el motor no adivina
 * sustitutos, los calcula. La petición es perezosa (`opciones=1`): el productor no siempre la necesita.
 */
import { calcularRacion, type ResultadoCalculadora } from "@/lib/feeding/diet-calculator";

export type VarianteCalculadora = {
  clave: "plan_b" | "sin_restriccion" | "sin_estacional";
  titulo: string;
  motivo: string;
  /** `null` = «insustituible»/infeasible honesto (spec §4.1): sin mezcla, sin costo. */
  resultado: ResultadoCalculadora | null;
};

export type RespuestaFormulador = ResultadoCalculadora & { opciones: VarianteCalculadora[] };

export async function explorarOpciones(args: {
  /** Mismos args de `calcularRacion` (incluye `disponibles`/`estacionales`). */
  base: Parameters<typeof calcularRacion>[0];
  /** Mezcla actual, en el orden del LP: define el orden determinista de las tarjetas plan B. */
  mezcla: ReadonlyArray<{ ig: string; nombre: string }>;
}): Promise<VarianteCalculadora[]> {
  const disponibles = args.base.disponibles ?? [];
  if (disponibles.length === 0) return []; // sin despensa la mezcla principal ya es «sin restricción»

  const resolver = async (extra: {
    disponibles?: string[];
    estacionales?: string[];
    excluidos?: string[];
  }): Promise<ResultadoCalculadora> => {
    const r = await calcularRacion({
      ...args.base,
      disponibles: extra.disponibles,
      estacionales: extra.estacionales,
      excluidos: extra.excluidos,
      // Las variantes no arrastran FCR (spec §4.5): `sinReferencia` ahorra la lectura de lotes y el bloque se
      // recorta igual, para que `conversion` sea null y no un «sin referencia» que nadie pidió.
      sinReferencia: true,
    });
    return { ...r, conversion: { carne: null, huevo: null } };
  };

  const variantes: VarianteCalculadora[] = [];

  // 1. Plan B por ingrediente: una tarjeta por fila de la mezcla actual (spec §4.1).
  for (const fila of args.mezcla) {
    const sinFila = disponibles.filter((ig) => ig !== fila.ig);
    const estacionalesSinFila = (args.base.estacionales ?? []).filter((ig) => ig !== fila.ig);
    // `excluidos` es la garantía: el pool abierto la traería de vuelta como completado barato.
    const r = await resolver({ disponibles: sinFila, estacionales: estacionalesSinFila, excluidos: [fila.ig] });
    const cierra = r.formulacion.estado === "optimada";
    variantes.push({
      clave: "plan_b",
      titulo: `Sin ${fila.nombre}`,
      motivo: cierra
        ? `La mezcla cierra sin esta fila: otra combinación de lo que marcaste cumple la etapa.`
        : `Sin ${fila.nombre} es insustituible con lo que tienes: la mezcla no cierra.`,
      resultado: cierra ? r : null,
    });
  }

  // 2. La más barata sin restricción: enseña cuánto cuesta limitarse (spec §4.2).
  {
    const r = await resolver({ disponibles: undefined, estacionales: undefined });
    const cierra = r.formulacion.estado === "optimada";
    variantes.push({
      clave: "sin_restriccion",
      titulo: "Lo más barato del maestro",
      motivo: cierra
        ? "Esta mezcla usa todo el maestro, sin limitarte a lo que marcaste: es la referencia para saber cuánto cuesta limitarse."
        : "Sin tu lista el motor tampoco encontró mezcla para esta etapa.",
      resultado: cierra ? r : null,
    });
  }

  // 3. Sin lo estacional: solo si hay al menos un chip «a veces» (spec §4.3).
  const estacionales = args.base.estacionales ?? [];
  if (estacionales.length > 0) {
    const r = await resolver({
      disponibles: disponibles.filter((ig) => !estacionales.includes(ig)),
      excluidos: estacionales,
    });
    const cierra = r.formulacion.estado === "optimada";
    variantes.push({
      clave: "sin_estacional",
      titulo: "Sin lo estacional",
      motivo: cierra
        ? "La mezcla cierra sin lo que marcaste como «a veces»: es el plan para cuando no lo consigas."
        : "Sin lo estacional la mezcla no cierra con lo que queda en tu lista.",
      resultado: cierra ? r : null,
    });
  }

  return variantes;
}
