// tests/dieta-disponibles.test.ts
/**
 * Semántica de «lo que tengo» (rediseño de captura): lo que el productor agrega SE FUERZA dentro de la mezcla
 * con un piso visible (mínimo 5 % tal cual, o el tope de la fila si es menor), el catálogo completo termina de
 * armar la ración al mínimo costo —agregar no restringe el pool, lo obliga—, y si una combinación es imposible
 * el motor nombra el producto que bloquea y ofrece remedios verificados de un toque («quítalo» / «a veces»).
 * «a veces» = no forzado: puede quedarse fuera sin romper la mezcla. Determinismo con `fuentes` inyectado y
 * etapa confirmada (patrón de `tests/formulador-dieta.test.ts:75-109`), para que curar una fila no mueva el
 * contrato.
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

const FUENTES = {
  valoresConfirmados: {} as Record<string, string>,
  // Sin fichas de granja: este archivo fija la semántica de «lo que tengo» sobre el catálogo, y las pruebas de
  // ficha (eclipse, escala de proteína, precio por granja) viven en `ficha-granja.test.ts` y
  // `diet-calculator.test.ts`. Dejarlas entrar amarraría estos contratos a lo que alguien digite mañana.
  despensa: [],
};
const ETAPA = NUTRITION_STAGES.find((s) => s.stageKey === "gallina_postura")!;
const PRECIO_KG = 2800;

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

async function calcular(args: {
  disponibles?: string[];
  estacionales?: string[];
  frescoMaxPct?: number;
}): Promise<ResultadoCalculadora> {
  return calcularRacion({
    especie: "gallina", stageKey: "gallina_postura", sinReferencia: true, fuentes: FUENTES,
    precioReferenciaKg: PRECIO_KG,
    disponibles: args.disponibles,
    estacionales: args.estacionales,
    frescoMaxPct: args.frescoMaxPct,
  });
}

describe("lo que marcas se fuerza y el catálogo completa", () => {
  it("lo que marcas se queda dentro y el catálogo completo termina la mezcla", async () => {
    const { items } = await getFeedMasterSnapshot();
    const { ingredientes } = prepararCandidatos({
      items, especie: "gallina", precioReferenciaKg: PRECIO_KG,
    });
    expect(ingredientes.length).toBeGreaterThan(3);
    // Dos filas que el optimador ya elegía solas: la presencia forzada se mide sin depender del piso
    // (el piso de 5 % tal cual es propiedad del simplex: `tests/diet-formulator.test.ts`).
    const libre = await calcular({});
    expect(libre.formulacion.estado).toBe("optimada");
    const dos = [...libre.formulacion.lineas]
      .sort((a, b) => b.participacionTalCualPct - a.participacionTalCualPct)
      .slice(0, 2).map((l) => l.ig);
    expect(dos).toHaveLength(2);

    const r = await calcular({ disponibles: dos });
    expect(r.formulacion.estado).toBe("optimada");
    for (const ig of dos) {
      const linea = r.formulacion.lineas.find((l) => l.ig === ig);
      expect(linea, `${ig} la marcaste y debe entrar a la mezcla`).toBeDefined();
      // Porción de verdad, no una traza que el optimador pueda esconder.
      expect(linea!.participacionTalCualPct).toBeGreaterThan(3);
    }
    // Pool abierto: marcar no restringe el catálogo, lo obliga. El resto entra al mínimo costo.
    expect(r.filasFormulables).toBe(ingredientes.length);
    expect(r.filasFormulables).toBeGreaterThan(2);
    expect(r.noEntraron).toEqual([]);
    expect(r.sugerencias).toEqual([]);
    const total = r.formulacion.lineas.reduce((s, l) => s + l.participacionTalCualPct, 0);
    expect(total).toBeGreaterThan(99.5);
  });

  it("una marcada que el maestro no deja formular se reporta en noEntraron con su motivo", async () => {
    const { items } = await getFeedMasterSnapshot();
    const incompleta = items.find((i) => i.rowRole === "alimento" && !i.isBlocked
      && (i.dryMatterPct === null || i.crudeProteinDmPct === null || i.energyKcalKgDm === null || i.calciumDmPct === null));
    const deOtraEspecie = items.find((i) => i.rowRole === "alimento" && !i.isBlocked
      && i.targetSpecies.length > 0 && i.targetSpecies.includes("codorniz") && !i.targetSpecies.includes("gallina"));
    const sanas = items.filter((i) => i.rowRole === "alimento" && !i.isBlocked
      && i.dryMatterPct !== null && i.crudeProteinDmPct !== null && i.energyKcalKgDm !== null && i.calciumDmPct !== null
      && i.crudeFiberDmPct !== null)
      .slice(0, 3).map((i) => i.id);
    const marcadas = [...sanas, ...(incompleta ? [incompleta.id] : []), ...(deOtraEspecie ? [deOtraEspecie.id] : [])];
    const r = await calcular({ disponibles: marcadas });

    for (const d of r.descartes) expect(d.motivo.trim().length, `${d.ig} sin motivo`).toBeGreaterThan(3);
    if (incompleta) {
      expect(r.descartes.some((d) => d.ig === incompleta.id && d.motivo.includes("maestro"))).toBe(true);
      // El usuario la agregó: no puede entrar, y se dice por qué en noEntraron (no solo en el auditorio del maestro).
      const n = r.noEntraron.find((x) => x.ig === incompleta.id);
      expect(n, "marcada y sin dato curado: debe verse por qué no está en la mezcla").toBeDefined();
      expect(n!.motivo ?? "").toContain("maestro");
    }
    if (deOtraEspecie) {
      expect(r.descartes.some((d) => d.ig === deOtraEspecie.id && d.motivo.includes("no aplica"))).toBe(true);
      expect(r.noEntraron.some((x) => x.ig === deOtraEspecie.id)).toBe(true);
    }
  });

  it("invariante de dos términos: todo el maestro cae en formulables o en descartes", async () => {
    const r = await calcular({ disponibles: ["IG-013", "IG-045", "IG-025", "IG-018"] });
    expect(r.filasCandidatas).toBe(r.filasFormulables + r.descartes.length);
  });

  it("una combinación imposible nombra el producto que bloquea y trae remedios verificados", async () => {
    // Un candado imposible: frescoMaxPct 0 y una fila «En Fresco» obligada (piso > 0) no pueden coexistir.
    const { items } = await getFeedMasterSnapshot();
    const frescas = items.filter((i) => i.rowRole === "alimento" && !i.isBlocked && i.dryMatterPct !== null
      && i.crudeProteinDmPct !== null && i.energyKcalKgDm !== null && i.calciumDmPct !== null
      && i.crudeFiberDmPct !== null && i.defaultCategory === "En Fresco");
    if (frescas.length === 0) return; // el maestro aún no tiene forraje curado: caso cubierto por el test 1
    const r = await calcular({ disponibles: [frescas[0].id], frescoMaxPct: 0 });
    expect(r.formulacion.estado).toBe("infeasible");
    const bloqueo = r.noEntraron.find((n) => n.ig === frescas[0].id);
    expect(bloqueo, "el producto que bloquea debe nombrarse, no solo decir «no hay mezcla»").toBeDefined();
    expect((bloqueo!.motivo ?? "").trim().length ?? 0).toBeGreaterThan(3);
    const remedio = r.sugerencias.find((s) => s.ig === frescas[0].id);
    expect(remedio, "sin remedio de un toque el usuario no tiene salida").toBeDefined();
    expect(remedio!.motivo ?? "").toContain("a veces");
  });

  it("«a veces» no se fuerza: puede quedarse fuera sin bloquear", async () => {
    const { items } = await getFeedMasterSnapshot();
    const frescas = items.filter((i) => i.rowRole === "alimento" && !i.isBlocked && i.dryMatterPct !== null
      && i.crudeProteinDmPct !== null && i.energyKcalKgDm !== null && i.calciumDmPct !== null
      && i.crudeFiberDmPct !== null && i.defaultCategory === "En Fresco");
    if (frescas.length === 0) return;
    const r = await calcular({ disponibles: [frescas[0].id], estacionales: [frescas[0].id], frescoMaxPct: 0 });
    expect(r.formulacion.estado).toBe("optimada");
    expect(r.formulacion.lineas.some((l) => l.ig === frescas[0].id)).toBe(false);
    // Sin bloqueo no hay remedio que ofrecer; solo se informa dónde quedó.
    expect(r.sugerencias).toEqual([]);
    const info = r.noEntraron.find((n) => n.ig === frescas[0].id);
    expect(info?.motivo ?? "").toContain("a veces");
  });

  it("sin disponibles el resultado es el de hoy: catálogo abierto, sin noEntraron ni sugerencias", async () => {
    const args = {
      especie: "gallina" as const, stageKey: "gallina_postura", precioReferenciaKg: PRECIO_KG,
      sinReferencia: true, fuentes: FUENTES,
    };
    const sin = await calcularRacion(args);
    const otra = await calcularRacion(args);
    expect(otra.formulacion.lineas).toEqual(sin.formulacion.lineas);
    expect(otra.filasFormulables).toBe(sin.filasFormulables);
    expect(otra.descartes).toEqual(sin.descartes);
    expect(sin.noEntraron).toEqual([]);
    expect(sin.sugerencias).toEqual([]);
    expect(sin.formulacion.estado).toBe("optimada");
  });
});
