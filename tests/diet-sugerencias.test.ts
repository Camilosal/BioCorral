// tests/diet-sugerencias.test.ts
/**
 * Diagnóstico honesto de la despensa (spec §3): el hueco se certifica contra el rango alcanzable de las filas
 * con precio, y ninguna sugerencia afirma un cierre que no se verificó re-resolviendo con `formularDieta`.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { pool } from "@/db";
import { runPendingMigrations } from "@/db/migrate-prod";
import {
  calcularRacion,
  prepararCandidatos,
  type ResultadoCalculadora,
} from "@/lib/feeding/diet-calculator";
import { formularDieta } from "@/lib/feeding/diet-formulator";
import { getFeedMasterSnapshot } from "@/lib/feeding/feed-master-repository";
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

/** Una despensa que no llega a la proteína de la etapa: filas de baja proteína, con precio, sin tope. */
async function despensaPobreEnProteina(): Promise<string[]> {
  const { items } = await getFeedMasterSnapshot();
  const { ingredientes } = prepararCandidatos({
    items, precios: {}, especie: "gallina", precioReferenciaKg: 2800,
  });
  return ingredientes
    .filter((f) => f.precioKgTalCual > 0 && (f.proteinaDmPct ?? 0) < (ETAPA.proteinDmMinPct ?? 0))
    .sort((a, b) => (b.proteinaDmPct ?? 0) - (a.proteinaDmPct ?? 0))
    .slice(0, 3)
    .map((f) => f.ig);
}

async function calcular(disponibles?: string[]): Promise<ResultadoCalculadora> {
  // El mismo precio de referencia que arma el pool de arriba: sin precio el motor excluye por «sin precio de
  // bodega» y ni las brechas ni las sugerencias tendrían filas activas que mirar.
  return calcularRacion({
    especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800,
    sinReferencia: true, fuentes: FUENTES, disponibles,
  });
}

describe("huecos y sugerencias de la despensa", () => {
  it("el hueco se nombra con la métrica correcta cuando el alcanzable no interseca el rango", async () => {
    const disponibles = await despensaPobreEnProteina();
    expect(disponibles.length).toBeGreaterThan(1);
    const r = await calcular(disponibles);
    expect(r.formulacion.estado).not.toBe("optimada");
    const brecha = r.brechas.find((b) => b.nutriente === "protein_dm");
    expect(brecha, `brechas: ${JSON.stringify(r.brechas)}`).toBeTruthy();
    expect(brecha!.rangoEtapa[0]).toBe(ETAPA.proteinDmMinPct);
    expect(brecha!.alcanzable[1]).toBeLessThan(brecha!.rangoEtapa[0]);
  });

  it("toda sugerencia con cierraLaMezcla: true cierra de verdad al re-resolver con ella agregada", async () => {
    const disponibles = await despensaPobreEnProteina();
    const r = await calcular(disponibles);
    expect(r.sugerencias.length).toBeGreaterThan(0);
    expect(r.sugerencias.length).toBeLessThanOrEqual(3);

    const { items } = await getFeedMasterSnapshot();
    const { ingredientes } = prepararCandidatos({ items, precios: {}, especie: "gallina", precioReferenciaKg: 2800 });
    const porId = new Map(ingredientes.map((f) => [f.ig, f]));
    const marcadas = ingredientes.filter((f) => disponibles.includes(f.ig));
    const rangos = {
      proteinaDmPctMin: ETAPA.proteinDmMinPct, proteinaDmPctMax: ETAPA.proteinDmMaxPct,
      energiaKcalKgDmMin: ETAPA.energyKcalKgDmMin, energiaKcalKgDmMax: ETAPA.energyKcalKgDmMax,
      calcioDmPctMin: ETAPA.calciumDmMinPct, calcioDmPctMax: ETAPA.calciumDmMaxPct,
      fosforoDisponibleDmPctMin: ETAPA.availablePhosphorusDmMinPct,
      fibraDmPctMin: ETAPA.fiberDmMinPct, fibraDmPctMax: ETAPA.fiberDmMaxPct,
    };
    for (const s of r.sugerencias) {
      const fila = porId.get(s.ig)!;
      const prueba = formularDieta({ ingredientes: [...marcadas, fila], rangos });
      // La prueba de la afirmación es la re-resolución, no el texto (spec §3.3).
      expect(s.cierraLaMezcla, `${s.ig}: ${s.motivo}`).toBe(prueba.estado === "optimada");
      if (s.cierraLaMezcla) expect(s.motivo).toContain("cierra");
      else expect(s.motivo).toContain("Podría ayudar");
    }
  });

  it("si ninguna cierra, todas dicen «podría ayudar»; y con mezcla optimada no hay sugerencias", async () => {
    const disponibles = await despensaPobreEnProteina();
    const r = await calcular(disponibles);
    if (r.sugerencias.every((s) => !s.cierraLaMezcla)) {
      for (const s of r.sugerencias) expect(s.motivo).toContain("Podría ayudar");
    }
    // Sin restricción el motor encuentra mezcla: diagnosticar sobre una mezcla que cierra sería ruido.
    const optimada = await calcular();
    expect(optimada.formulacion.estado).toBe("optimada");
    expect(optimada.sugerencias).toEqual([]);
    expect(optimada.brechas).toEqual([]);
  });

  it("el texto del motor no lleva cifras de nutrientes (el paywall lo publica tal cual)", async () => {
    const r = await calcular(await despensaPobreEnProteina());
    for (const s of r.sugerencias) expect(s.motivo).not.toMatch(/\d/);
  });
});
