// src/lib/feeding/diet-options.ts
/**
 * «Ver opciones» (spec §4): la segunda capa de la calculadora. Cada variante es `calcularRacion` re-resuelto
 * con otra restricción —el snapshot del maestro está cacheado 60 s—, no una tabla curada: el motor no adivina
 * sustitutos, los calcula. La petición es perezosa (`opciones=1`): el productor no siempre la necesita.
 */
import { calcularRacion, type ResultadoCalculadora } from "@/lib/feeding/diet-calculator";

/**
 * Lo que la variante le cambió a la consulta. No es una etiqueta para la pantalla: es el par de listas que el
 * motor usó de verdad, así que «usar esta mezcla» reproduce la tarjeta en lugar de prometerla. `disponibles: null`
 * significa abierta al maestro entero —lo que el productor desmarcó—, y `excluidos` reemplaza (no suma) la lista
 * que venía, porque el resolver también la reemplaza.
 */
export type VarianteAplicable = {
  disponibles: string[] | null;
  estacionales: string[];
  excluidos: string[];
};

/**
 * Una variante, distinguida por `id` y no por `clave`: hay tantas tarjetas `plan_b` como filas en la mezcla, así que
 * la clase no las separa. `id` es lo que usa la pantalla como clave de lista y como seña al aplicar una.
 */
export type VarianteCalculadora = {
  /** Estable dentro de una consulta: `plan_b:<ig>` de la fila quitada, o el nombre de la variante general. */
  id: string;
  clave: "plan_b" | "sin_restriccion" | "sin_estacional";
  titulo: string;
  motivo: string;
  /** `null` = «insustituible»/infeasible honesto (spec §4.1): sin mezcla, sin costo. */
  resultado: ResultadoCalculadora | null;
  aplicar: VarianteAplicable;
};

export type RespuestaFormulador = ResultadoCalculadora & { opciones: VarianteCalculadora[] };

export async function explorarOpciones(args: {
  /** Mismos args de `calcularRacion` (incluye `disponibles`/`estacionales`). */
  base: Parameters<typeof calcularRacion>[0];
  /** Mezcla actual, en el orden del LP: define el orden determinista de las tarjetas plan B. */
  mezcla: ReadonlyArray<{ ig: string; nombre: string }>;
}): Promise<VarianteCalculadora[]> {
  const disponibles = args.base.disponibles ?? [];
  const excluidosBase = args.base.excluidos ?? [];
  /**
   * Con la despensa marcada, el plan B recorta el pool; con el maestro abierto (así arranca la calculadora desde
   * que la mezcla manda sobre el inventario) no hay pool que recortar y la variante se hace solo prohibiendo la
   * fila. Salir antes cuando `disponibles` estaba vacío dejaba el botón «Ver mezclas alternativas» sin respuesta.
   */
  const poolAbierto = disponibles.length === 0;

  const resolver = async (extra: {
    disponibles?: string[];
    estacionales?: string[];
    excluidos?: string[];
  }): Promise<{ resultado: ResultadoCalculadora; aplicar: VarianteAplicable }> => {
    const r = await calcularRacion({
      ...args.base,
      disponibles: extra.disponibles,
      estacionales: extra.estacionales,
      excluidos: extra.excluidos,
      // Las variantes no arrastran FCR (spec §4.5): `sinReferencia` ahorra la lectura de lotes y el bloque se
      // recorta igual, para que `conversion` sea null y no un «sin referencia» que nadie pidió.
      sinReferencia: true,
    });
    return {
      resultado: { ...r, conversion: { carne: null, huevo: null } },
      // Se devuelve LA MISMA lista que se le pasó al motor: si alguien cambia una de las dos y olvida la otra, la
      // tarjeta dejaría de reproducirse al aplicarla.
      aplicar: {
        disponibles: extra.disponibles ?? null,
        estacionales: extra.estacionales ?? [],
        excluidos: extra.excluidos ?? [],
      },
    };
  };

  const variantes: VarianteCalculadora[] = [];

  // 1. Plan B por ingrediente: una tarjeta por fila de la mezcla actual (spec §4.1).
  for (const fila of args.mezcla) {
    const sinFila = disponibles.filter((ig) => ig !== fila.ig);
    const estacionalesSinFila = (args.base.estacionales ?? []).filter((ig) => ig !== fila.ig);
    // `excluidos` es la garantía: el pool abierto la traería de vuelta como completado barato. Se heredan los
    // descartes que el productor ya había hecho —si no, aplicar la tarjeta los resucitaría.
    const { resultado: r, aplicar } = await resolver({
      disponibles: poolAbierto ? undefined : sinFila,
      estacionales: estacionalesSinFila,
      excluidos: [...excluidosBase, fila.ig],
    });
    const cierra = r.formulacion.estado === "optimada";
    variantes.push({
      id: `plan_b:${fila.ig}`,
      clave: "plan_b",
      titulo: `Sin ${fila.nombre}`,
      motivo: cierra
        ? poolAbierto
          ? "La mezcla cierra sin esta fila: otra combinación del maestro cumple la etapa."
          : "La mezcla cierra sin esta fila: otra combinación de lo que marcaste cumple la etapa."
        : `Sin ${fila.nombre} es insustituible con lo que tienes: la mezcla no cierra.`,
      resultado: cierra ? r : null,
      aplicar,
    });
  }

  // 2. La más barata sin restricción: enseña cuánto cuesta limitarse (spec §4.2). Con el maestro ya abierto la
  // tarjeta sería idéntica a la mezcla principal, así que no se ofrece.
  if (!poolAbierto) {
    // Abre el pool pero respeta los descartes: «no limitarte a lo que marcaste» no significa devolver lo que
    // quitaste a propósito.
    const { resultado: r, aplicar } = await resolver({
      disponibles: undefined,
      estacionales: undefined,
      excluidos: excluidosBase,
    });
    const cierra = r.formulacion.estado === "optimada";
    variantes.push({
      id: "sin_restriccion",
      clave: "sin_restriccion",
      titulo: "Lo más barato del maestro",
      motivo: cierra
        ? "Esta mezcla usa todo el maestro, sin limitarte a lo que marcaste: es la referencia para saber cuánto cuesta limitarse."
        : "Sin tu lista el motor tampoco encontró mezcla para esta etapa.",
      resultado: cierra ? r : null,
      aplicar,
    });
  }

  // 3. Sin lo estacional: solo si hay al menos un chip «a veces» (spec §4.3).
  const estacionales = args.base.estacionales ?? [];
  if (estacionales.length > 0) {
    const { resultado: r, aplicar } = await resolver({
      disponibles: poolAbierto ? undefined : disponibles.filter((ig) => !estacionales.includes(ig)),
      excluidos: [...excluidosBase, ...estacionales],
    });
    const cierra = r.formulacion.estado === "optimada";
    variantes.push({
      id: "sin_estacional",
      clave: "sin_estacional",
      titulo: "Sin lo estacional",
      motivo: cierra
        ? "La mezcla cierra sin lo que marcaste como «a veces»: es el plan para cuando no lo consigas."
        : poolAbierto
          ? "Sin lo estacional la mezcla no cierra con lo que queda del maestro."
          : "Sin lo estacional la mezcla no cierra con lo que queda en tu lista.",
      resultado: cierra ? r : null,
      aplicar,
    });
  }

  return variantes;
}
