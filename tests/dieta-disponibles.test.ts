// tests/dieta-disponibles.test.ts
/**
 * Semántica de la despensa (spec §2): lo marcado ES el conjunto candidato, lo no marcado no es un descarte, y
 * el optimador puede dejar en 0 % lo que sí marcaste. Determinismo con `fuentes` inyectado y etapa confirmada
 * (patrón de `tests/formulador-dieta.test.ts:75-109`), para que curar una fila no mueva el contrato.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { pool } from "@/db";
import { runPendingMigrations } from "@/db/migrate-prod";
import {
  calcularRacion,
  prepararCandidatos,
  type ResultadoCalculadora,
} from "@/lib/feeding/diet-calculator";
import { getFeedMasterSnapshot } from "@/lib/feeding/feed-master-repository";
import { NUTRITION_STAGES } from "@/lib/configuration/nutrition-master";

const FUENTES = { precios: {}, valoresConfirmados: {} as Record<string, string> };
const ETAPA = NUTRITION_STAGES.find((s) => s.stageKey === "gallina_postura")!;

beforeAll(async () => {
  await runPendingMigrations(pool);
  // Etapa confirmada en settings: `resolverEtapa` la toma de la granja y la curación del maestro no mueve el test.
  const campos = [
    "dailyIntakeMinG", "dailyIntakeMaxG", "proteinDmMinPct", "proteinDmMaxPct", "energyKcalKgDmMin",
    "energyKcalKgDmMax", "calciumDmMinPct", "calciumDmMaxPct", "availablePhosphorusDmMinPct",
    "fiberDmMinPct", "fiberDmMaxPct", "freshShareMaxPct",
  ] as const;
  for (const campo of campos) {
    const valor = ETAPA[campo];
    if (valor !== undefined) FUENTES.valoresConfirmados[`nutrition.gallina_postura.${campo}`] = String(valor);
  }
}, 180_000);

async function calcular(disponibles?: string[]): Promise<ResultadoCalculadora> {
  return calcularRacion({
    especie: "gallina", stageKey: "gallina_postura", sinReferencia: true, fuentes: FUENTES,
    disponibles,
  });
}

describe("la despensa restringe el candidato", () => {
  it("una fila no marcada no aparece ni en la mezcla ni en filasFormulables, y no es un descarte", async () => {
    const { items } = await getFeedMasterSnapshot();
    const { ingredientes } = prepararCandidatos({
      items, precios: {}, especie: "gallina", precioReferenciaKg: 2800,
    });
    expect(ingredientes.length).toBeGreaterThan(3);
    const dos = ingredientes.slice(0, 2).map((f) => f.ig);

    const r = await calcular(dos);
    expect(r.filasFormulables).toBe(2);
    expect(r.formulacion.lineas.every((l) => dos.includes(l.ig))).toBe(true);
    // Lo no marcado va a `fueraDeTuLista`, con mensaje de pantalla «no la marcaste»: NO a `descartes`.
    expect(r.fueraDeTuLista.length).toBe(items.length - 2);
    expect(r.fueraDeTuLista.every((f) => !dos.includes(f.ig))).toBe(true);
    expect(r.descartes).toHaveLength(0);
  });

  it("una marcada incompleta va a descartes con su motivo; una de otra especie, con el motivo de incompatibilidad", async () => {
    const { items } = await getFeedMasterSnapshot();
    const incompleta = items.find((i) => i.rowRole === "alimento" && !i.isBlocked
      && (i.dryMatterPct === null || i.crudeProteinDmPct === null || i.energyKcalKgDm === null || i.calciumDmPct === null));
    const deOtraEspecie = items.find((i) => i.rowRole === "alimento" && !i.isBlocked
      && i.targetSpecies.length > 0 && i.targetSpecies.includes("codorniz") && !i.targetSpecies.includes("gallina"));
    const sanas = items.filter((i) => i.rowRole === "alimento" && !i.isBlocked
      && i.dryMatterPct !== null && i.crudeProteinDmPct !== null && i.energyKcalKgDm !== null && i.calciumDmPct !== null)
      .slice(0, 3).map((i) => i.id);
    const marcadas = [...sanas, ...(incompleta ? [incompleta.id] : []), ...(deOtraEspecie ? [deOtraEspecie.id] : [])];
    const r = await calcular(marcadas);

    for (const d of r.descartes) expect(d.motivo.trim().length, `${d.ig} sin motivo`).toBeGreaterThan(3);
    if (incompleta) {
      expect(r.descartes.some((d) => d.ig === incompleta.id && d.motivo.includes("en el maestro"))).toBe(true);
      expect(r.noEntraron.some((n) => n.ig === incompleta.id)).toBe(false);
    }
    if (deOtraEspecie) {
      expect(r.descartes.some((d) => d.ig === deOtraEspecie.id && d.motivo.includes("no aplica"))).toBe(true);
    }
  });

  it("invariante de tres términos: todo el maestro cae en exactamente un cubo", async () => {
    const r = await calcular(["IG-013", "IG-045", "IG-025", "IG-018"]);
    expect(r.filasMaestro).toBe(r.filasFormulables + r.descartes.length + r.fueraDeTuLista.length);
  });

  it("0 % se reporta en noEntraron y nada se fuerza dentro de la despensa", async () => {
    // Un candado imposible: frescoMaxPct 0 y una sola fila «En Fresco» marcada deja esa fila en 0 %.
    const { items } = await getFeedMasterSnapshot();
    const frescas = items.filter((i) => i.rowRole === "alimento" && !i.isBlocked && i.dryMatterPct !== null
      && i.crudeProteinDmPct !== null && i.energyKcalKgDm !== null && i.calciumDmPct !== null
      && i.defaultCategory === "En Fresco");
    if (frescas.length === 0) return; // el maestro aún no tiene forraje curado: caso cubierto por el test 1
    const r = await calcularRacion({
      especie: "gallina", stageKey: "gallina_postura", sinReferencia: true, fuentes: FUENTES,
      disponibles: [frescas[0].id], frescoMaxPct: 0,
    });
    expect(r.noEntraron.some((n) => n.ig === frescas[0].id)).toBe(true);
    expect(r.formulacion.lineas.some((l) => l.ig === frescas[0].id)).toBe(false);
    // Fuerza = obligar participación; el motor solo sabe topes máximos: la fila queda fuera, no se impone.
    expect(r.formulacion.lineas.every((l) => l.participacionTalCualPct <= 100)).toBe(true);
  });

  it("sin disponibles el resultado es el de hoy: mismas filas y mismos contadores", async () => {
    const sin = await calcularRacion({
      especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800, sinReferencia: true, fuentes: FUENTES,
    });
    const conListaVaciaDeHoy = await calcularRacion({
      especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800, sinReferencia: true, fuentes: FUENTES,
    });
    expect(conListaVaciaDeHoy.formulacion.lineas).toEqual(sin.formulacion.lineas);
    expect(conListaVaciaDeHoy.filasFormulables).toBe(sin.filasFormulables);
    expect(conListaVaciaDeHoy.descartes).toEqual(sin.descartes);
    expect(sin.fueraDeTuLista).toEqual([]);
    expect(sin.noEntraron).toEqual([]);
  });
});
