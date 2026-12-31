// tests/diet-options.test.ts
/**
 * «Ver opciones» (spec §4): cada tarjeta es el mismo motor re-resuelto con otra restricción, no una tabla
 * curada. El «insustituible» es honesto por construcción —el motor no adivina sustitutos, los calcula—.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { pool } from "@/db";
import { runPendingMigrations } from "@/db/migrate-prod";
import { calcularRacion, type ResultadoCalculadora } from "@/lib/feeding/diet-calculator";
import { explorarOpciones } from "@/lib/feeding/diet-options";
import { NUTRITION_STAGES } from "@/lib/configuration/nutrition-master";

const FUENTES = { precios: {}, valoresConfirmados: {} as Record<string, string> };
const ETAPA = NUTRITION_STAGES.find((s) => s.stageKey === "gallina_postura")!;

beforeAll(async () => {
  await runPendingMigrations(pool);
  for (const campo of [
    "dailyIntakeMinG", "dailyIntakeMaxG", "proteinDmMinPct", "proteinDmMaxPct", "energyKcalKgDmMin",
    "energyKcalKgDmMax", "calciumDmMinPct", "calciumDmMaxPct", "availablePhosphorusDmMinPct",
    "fiberDmMinPct", "fiberDmMaxPct", "freshShareMaxPct",
  ] as const) {
    const valor = ETAPA[campo];
    if (valor !== undefined) FUENTES.valoresConfirmados[`nutrition.gallina_postura.${campo}`] = String(valor);
  }
}, 180_000);

async function mezclaActual(disponibles: string[], estacionales?: string[]): Promise<ResultadoCalculadora> {
  return calcularRacion({
    especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800, sinReferencia: true,
    fuentes: FUENTES, disponibles, estacionales,
  });
}

const BASE_OPTS = (disponibles?: string[], estacionales?: string[]) => ({
  especie: "gallina" as const,
  stageKey: "gallina_postura",
  precioReferenciaKg: 2800,
  sinReferencia: true as const,
  fuentes: FUENTES,
  disponibles,
  estacionales,
});

/**
 * Una despensa que cierra de verdad: las filas de la mezcla que el motor arma sin restricción, menos las que el
 * propio motor declara culpables al forzarlas todas. Los ids fijos no sirven —una mezcla de granos no llega al
 * calcio de la postura— y la resta tampoco se puede escribir a mano.
 *
 * Por qué hace falta restar, medido 29-dic sobre las dos instancias (`gallinero_postura`, $2.800/kg de
 * referencia): el óptimo sin marcas usa el carbonato de calcio al 0,43 % de la materia seca y la conchilla al
 * techo del 10 %, mientras que el piso de inclusión de «Todos entran» —`diet-formulator.ts`,
 * `min(5 %, 0,9·tope)` en peso tal cual— obliga al carbonato al 5 %, doce veces lo que la dieta pide. Con esa
 * carga el calcio pasa el techo de 4,8 % y la mezcla sale `infeasible`. No es un dato roto ni la despensa
 * acumulada de la granja (pasa igual con `despensa: []`, verificado): es la regla del piso chocando con un
 * mineral de dosis baja. Quitar las filas que el motor señala en `sugerencias` —cada una probada re-resolviendo,
 * no deducida— deja un fixture que no depende de qué saco dejó la última corrida ni de cuántas filas cambie la
 * curación, y la última aserción verifica que esa lista de culpables dice la verdad.
 */
async function despensaQueCierra(): Promise<string[]> {
  const libre = await calcularRacion({
    especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800,
    sinReferencia: true, fuentes: FUENTES,
  });
  expect(libre.formulacion.estado, `motivo: ${libre.formulacion.motivo ?? "—"}`).toBe("optimada");
  const todas = libre.formulacion.lineas.map((l) => l.ig);
  expect(todas.length).toBeGreaterThan(1); // las tarjetas plan B necesitan mezcla de varias filas

  const culpables = new Set((await mezclaActual(todas)).sugerencias.map((s) => s.ig));
  const ids = todas.filter((id) => !culpables.has(id));
  const cierre = await mezclaActual(ids);
  expect(cierre.formulacion.estado, `los culpables del motor no explican el bloqueo: ${cierre.formulacion.motivo ?? "—"}`)
    .toBe("optimada");
  return ids;
}

describe("explorarOpciones", () => {
  it("plan B por ingrediente, con y sin cierre; el insustituible trae resultado null y su motivo", async () => {
    const disponibles = await despensaQueCierra();
    const r = await mezclaActual(disponibles);
    expect(r.formulacion.estado, `motivo: ${r.formulacion.motivo ?? "—"}`).toBe("optimada");
    const mezcla = r.formulacion.lineas.map(({ ig, nombre }) => ({ ig, nombre }));

    const variantes = await explorarOpciones({ base: BASE_OPTS(disponibles), mezcla });

    const planB = variantes.filter((v) => v.clave === "plan_b");
    expect(planB.map((v) => v.titulo)).toEqual(mezcla.map((l) => `Sin ${l.nombre}`));
    for (const [i, v] of planB.entries()) {
      const sin = mezcla[i];
      if (v.resultado === null) {
        expect(v.motivo).toContain("insustituible");
      } else {
        expect(v.resultado.formulacion.estado).toBe("optimada");
        expect(v.motivo).toContain("cierra sin esta fila");
        // El pool abierto la dejaría volver como completado barato: la variante «Sin X» no la arrastra.
        expect(v.resultado.formulacion.lineas.some((l) => l.ig === sin.ig), `«Sin ${sin.nombre}» la trae de vuelta`)
          .toBe(false);
      }
    }
  });

  it("«sin restricción» ignora la despensa y ninguna variante arrastra conversión", async () => {
    const disponibles = await despensaQueCierra();
    const r = await mezclaActual(disponibles);
    const variantes = await explorarOpciones({
      base: BASE_OPTS(disponibles),
      mezcla: r.formulacion.lineas.map(({ ig, nombre }) => ({ ig, nombre })),
    });
    const libre = variantes.find((v) => v.clave === "sin_restriccion")!;
    expect(libre.titulo).toContain("maestro");
    expect(libre.resultado).not.toBeNull();
    // El FCR pertenece a la dieta que el productor eligió, no a planes hipotéticos (spec §4.5).
    for (const v of variantes) {
      if (!v.resultado) continue;
      expect(v.resultado.conversion.carne).toBeNull();
      expect(v.resultado.conversion.huevo).toBeNull();
      // La ventana del comedero sí es válida para cualquier mezcla (spec §4.5).
      expect(v.resultado.ingesta).not.toBeNull();
    }
  });

  it("«sin lo estacional» excluye exactamente los sellados y no aparece sin ningún sello", async () => {
    const disponibles = await despensaQueCierra();
    const estacional = disponibles[disponibles.length - 1];
    const r = await mezclaActual(disponibles, [estacional]);
    const variantes = await explorarOpciones({
      base: BASE_OPTS(disponibles, [estacional]),
      mezcla: r.formulacion.lineas.map(({ ig, nombre }) => ({ ig, nombre })),
    });
    const sinEstacional = variantes.find((v) => v.clave === "sin_estacional")!;
    expect(sinEstacional.titulo).toContain("estacional");
    if (sinEstacional.resultado) {
      expect(sinEstacional.resultado.formulacion.lineas.some((l) => l.ig === estacional)).toBe(false);
    }
    const sinSellos = await explorarOpciones({
      base: BASE_OPTS(disponibles),
      mezcla: r.formulacion.lineas.map(({ ig, nombre }) => ({ ig, nombre })),
    });
    expect(sinSellos.some((v) => v.clave === "sin_estacional")).toBe(false);
  });

  it("orden determinista: plan B en el orden de la mezcla, luego sin restricción, luego sin estacional", async () => {
    const disponibles = await despensaQueCierra();
    const estacional = disponibles[disponibles.length - 1];
    const r = await mezclaActual(disponibles, [estacional]);
    const mezcla = r.formulacion.lineas.map(({ ig, nombre }) => ({ ig, nombre }));
    const args = { base: BASE_OPTS(disponibles, [estacional]), mezcla };
    const una = await explorarOpciones(args);
    const otra = await explorarOpciones(args);
    expect(una.map((v) => [v.clave, v.titulo])).toEqual(otra.map((v) => [v.clave, v.titulo]));
    const claves = una.map((v) => v.clave);
    expect(claves.indexOf("sin_restriccion")).toBeGreaterThan(claves.lastIndexOf("plan_b"));
    expect(claves.indexOf("sin_estacional")).toBe(claves.length - 1);
  });

  /**
   * El contrato de «Usar esta mezcla» (mejora de uso 2): lo que la pantalla escribe en el formulario son las tres
   * listas que el motor usó (`aplicar`), así que re-resolver con ellas tiene que dar la misma mezcla al mismo
   * precio. Si este renglón se rompe, la tarjeta promete una mezcla que la app no reproduce.
   */
  it("la tripleta `aplicar` reproduce la mezcla de su tarjeta", async () => {
    const disponibles = await despensaQueCierra();
    const r = await mezclaActual(disponibles);
    const variantes = await explorarOpciones({
      base: BASE_OPTS(disponibles),
      mezcla: r.formulacion.lineas.map(({ ig, nombre }) => ({ ig, nombre })),
    });
    expect(variantes.length).toBeGreaterThan(1);

    const senas = new Set<string>();
    for (const v of variantes) {
      // `clave` repite entre planes B (uno por fila): sin seña propia dos tarjetas serían la misma para la pantalla.
      expect(senas.has(v.id), `seña repetida: ${v.id}`).toBe(false);
      senas.add(v.id);
      if (!v.resultado) continue;

      const esperada = [...v.resultado.formulacion.lineas.map((l) => l.ig)].sort();
      const repro = await calcularRacion({
        ...BASE_OPTS(v.aplicar.disponibles ?? undefined),
        estacionales: v.aplicar.estacionales.length > 0 ? v.aplicar.estacionales : undefined,
        excluidos: v.aplicar.excluidos,
      });
      expect(repro.formulacion.estado, `${v.titulo}: ${repro.formulacion.motivo ?? "—"}`).toBe("optimada");
      expect([...repro.formulacion.lineas.map((l) => l.ig)].sort()).toEqual(esperada);
      expect(repro.formulacion.perfil?.costoKgMateriaSeca ?? 0)
        .toBeCloseTo(v.resultado.formulacion.perfil?.costoKgMateriaSeca ?? 0, 4);
    }
  });

  /**
   * La calculadora arranca con el catálogo abierto (la mezcla manda sobre el inventario), así que `disponibles`
   * llega vacío. Si ahí se devuelve `[]`, el botón «Ver mezclas alternativas» queda mudo: el productor lo pulsa y
   * no cambia nada en la pantalla. Con el maestro abierto la variante no recorta un pool, prohíbe la fila.
   */
  it("con el maestro abierto hay un plan B por fila y ninguna tarjeta «sin restricción»", async () => {
    const libre = await calcularRacion({
      especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800, sinReferencia: true, fuentes: FUENTES,
    });
    expect(libre.formulacion.estado).toBe("optimada");
    const mezcla = libre.formulacion.lineas.map(({ ig, nombre }) => ({ ig, nombre }));
    expect(mezcla.length).toBeGreaterThan(1);

    const variantes = await explorarOpciones({
      base: {
        especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800, sinReferencia: true,
        fuentes: FUENTES,
      },
      mezcla,
    });

    expect(variantes.length).toBe(mezcla.length);
    expect(variantes.every((v) => v.clave === "plan_b")).toBe(true);
    expect(variantes.some((v) => v.clave === "sin_restriccion")).toBe(false);
    for (const [i, v] of variantes.entries()) {
      expect(v.id).toBe(`plan_b:${mezcla[i].ig}`);
      // `disponibles: null` = el maestro sigue abierto; lo único que cambia es la fila prohibida.
      expect(v.aplicar.disponibles).toBeNull();
      expect(v.aplicar.excluidos).toEqual([mezcla[i].ig]);
      if (v.resultado) {
        expect(v.resultado.formulacion.lineas.some((l) => l.ig === mezcla[i].ig), v.titulo).toBe(false);
      }
    }
  });

  it("las variantes heredan los descartes que el productor ya había hecho", async () => {
    const disponibles = await despensaQueCierra();
    const descartado = disponibles[0];
    const r = await mezclaActual(disponibles.filter((ig) => ig !== descartado), undefined);
    const variantes = await explorarOpciones({
      base: { ...BASE_OPTS(disponibles), excluidos: [descartado] },
      mezcla: r.formulacion.lineas.map(({ ig, nombre }) => ({ ig, nombre })),
    });
    expect(variantes.length).toBeGreaterThan(0);
    for (const v of variantes) {
      // Aplicar la tarjeta no debe devolver a la bodega lo que se quitó a propósito.
      expect(v.aplicar.excluidos, `${v.titulo} pierde el descarte`).toContain(descartado);
    }
  });
});
