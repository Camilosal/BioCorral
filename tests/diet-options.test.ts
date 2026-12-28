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

const BASE_OPTS = (disponibles: string[], estacionales?: string[]) => ({
  especie: "gallina" as const,
  stageKey: "gallina_postura",
  precioReferenciaKg: 2800,
  sinReferencia: true as const,
  fuentes: FUENTES,
  disponibles,
  estacionales,
});

/**
 * Una despensa que cierra de verdad: las filas de la mezcla que el motor arma sin restricción. Los ids fijos
 * no sirven —una mezcla de granos no llega al calcio de la postura— y este fixture sobrevive a la curación
 * del maestro.
 */
async function despensaQueCierra(): Promise<string[]> {
  const libre = await calcularRacion({
    especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800,
    sinReferencia: true, fuentes: FUENTES,
  });
  expect(libre.formulacion.estado, `motivo: ${libre.formulacion.motivo ?? "—"}`).toBe("optimada");
  const ids = libre.formulacion.lineas.map((l) => l.ig);
  expect(ids.length).toBeGreaterThan(1); // las tarjetas plan B necesitan mezcla de varias filas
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

  it("sin despensa no hay capa de opciones: la mezcla principal ya es sin restricción", async () => {
    const variantes = await explorarOpciones({
      base: {
        especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800, sinReferencia: true, fuentes: FUENTES,
      },
      mezcla: [{ ig: "IG-013", nombre: "Maíz amarillo" }],
    });
    expect(variantes).toEqual([]);
  });
});
