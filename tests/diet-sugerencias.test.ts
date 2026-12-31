// tests/diet-sugerencias.test.ts
/**
 * Remedios verificados del rediseño «lo que tengo»: ninguna sugerencia promete un cierre sin antes haber
 * re-resuelto la mezcla con el remedio aplicado. Tres contratos: el catálogo completa una despensa pobre,
 * el remedio de un toque cierra de verdad, y sin culpable único no se promete ninguno.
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

const FUENTES = { valoresConfirmados: {} as Record<string, string>, despensa: [] };
const ETAPA = NUTRITION_STAGES.find((s) => s.stageKey === "gallina_postura")!;
const PRECIO_KG = 2800;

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

async function calcular(args: {
  disponibles?: string[];
  estacionales?: string[];
  frescoMaxPct?: number;
}): Promise<ResultadoCalculadora> {
  return calcularRacion({
    especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: PRECIO_KG,
    sinReferencia: true, fuentes: FUENTES,
    disponibles: args.disponibles, estacionales: args.estacionales, frescoMaxPct: args.frescoMaxPct,
  });
}

/** Una despensa que por sí sola no llega a la proteína de la etapa: filas de baja proteína, con precio. */
async function despensaPobreEnProteina(): Promise<{ ig: string; tope: number }[]> {
  const { items } = await getFeedMasterSnapshot();
  const { ingredientes } = prepararCandidatos({
    items, especie: "gallina", precioReferenciaKg: PRECIO_KG,
  });
  return ingredientes
    .filter((f) => f.precioKgTalCual > 0 && f.fibraDmPct !== null
      && (f.proteinaDmPct ?? 0) > 0 && (f.proteinaDmPct ?? 0) < (ETAPA.proteinDmMinPct ?? 0)
      && (f.maximoInclusionPct ?? 100) >= 6
      // Fuera las bolsas de balanceado de otra etapa: un plato lleva un solo concentrado desde `80b5ead`, así
      // que marcar IG-003 (levante) en postura se responde con «es balanceado de otra etapa», no con un piso.
      // Acá se prueba que el catálogo completa la proteína, y eso necesita filas que el pool pueda admitir.
      && !(f.etapasCubiertas?.length && !f.etapasCubiertas.includes(ETAPA.stageKey)))
    .sort((a, b) => (b.proteinaDmPct ?? 0) - (a.proteinaDmPct ?? 0))
    .slice(0, 3)
    .map((f) => ({ ig: f.ig, tope: f.maximoInclusionPct ?? 100 }));
}

/** Filas «En Fresco» completas: con frescoMaxPct 0 obligarlas dentro no deja combinación posible. */
async function frescas(): Promise<string[]> {
  const { items } = await getFeedMasterSnapshot();
  return items.filter((i) => i.rowRole === "alimento" && !i.isBlocked && i.dryMatterPct !== null
    && i.crudeProteinDmPct !== null && i.energyKcalKgDm !== null && i.calciumDmPct !== null
    && i.crudeFiberDmPct !== null && i.defaultCategory === "En Fresco")
    .map((i) => i.id);
}

describe("remedios verificados de lo que tengo", () => {
  it("una despensa pobre en proteína cierra: el catálogo completa lo que falta", async () => {
    const despensa = await despensaPobreEnProteina();
    expect(despensa.length).toBeGreaterThan(1);
    const r = await calcular({ disponibles: despensa.map((d) => d.ig) });
    // Marcar no restringe el pool: el catálogo completo pone la proteína que falta al mínimo costo.
    expect(r.formulacion.estado, `motivo: ${r.formulacion.motivo ?? "—"}`).toBe("optimada");
    for (const d of despensa) {
      const linea = r.formulacion.lineas.find((l) => l.ig === d.ig);
      expect(linea, `${d.ig} la marcaste y debe entrar a la mezcla`).toBeDefined();
      // Piso de la porción chica: mínimo 5 % tal cual, o el tope de la fila si es menor.
      const piso = Math.min(5, d.tope * 0.9);
      expect(linea!.participacionTalCualPct).toBeGreaterThanOrEqual(piso - 0.1);
    }
    expect(r.noEntraron).toEqual([]);
    expect(r.sugerencias).toEqual([]);
  });

  it("el remedio prometido cierra de verdad al aplicarlo", async () => {
    const lista = await frescas();
    if (lista.length === 0) return; // el maestro aún no tiene forraje curado: caso cubierto por diet-formulator
    const r = await calcular({ disponibles: [lista[0]], frescoMaxPct: 0 });
    expect(r.formulacion.estado).toBe("infeasible");
    const remedio = r.sugerencias.find((s) => s.ig === lista[0]);
    expect(remedio, "sin remedio de un toque el usuario no tiene salida").toBeDefined();
    expect(remedio!.motivo ?? "").toContain("a veces");
    expect(remedio!.motivo ?? "").not.toMatch(/\d/);
    // La prueba de la afirmación es la re-resolución con el remedio aplicado, no el texto.
    const conRemedio = await calcular({ disponibles: [lista[0]], estacionales: [lista[0]], frescoMaxPct: 0 });
    expect(conRemedio.formulacion.estado, "«a veces» prometido y la mezcla sigue sin cerrar").toBe("optimada");
    expect(conRemedio.formulacion.lineas.some((l) => l.ig === lista[0])).toBe(false);
    expect(conRemedio.sugerencias).toEqual([]);
  });

  it("sin culpable único no se promete ningún remedio", async () => {
    const lista = await frescas();
    if (lista.length < 2) return;
    const [una, otra] = lista;
    // Candado doble: cada fila forzada sola ya desborda el tope de fresco; quitar una no alcanza. Con el tope
    // de fresco en 1 % el candado se volvió falso desde `drizzle/0072`: IG-049 trae tope 1 y su piso cae a 0,9,
    // así que quitar la otra fila basta y el remedio prometido es legítimo (el motor lo verificó re-resolviendo).
    // En 0 ningún forraje cabe ni a su piso, cualquiera de las dos basta para desbordar y ninguna basta sola.
    const r = await calcular({ disponibles: [una, otra], frescoMaxPct: 0 });
    expect(r.formulacion.estado).toBe("infeasible");
    expect(r.sugerencias, "ningún cambio de un toque cierra: no se promete remedio").toEqual([]);
    for (const ig of [una, otra]) {
      const n = r.noEntraron.find((x) => x.ig === ig);
      expect(n, `${ig} forzada y sin mezcla: debe nombrarse`).toBeDefined();
      expect((n!.motivo ?? "")).toContain("cambios");
    }
    // Un solo cambio de los dos que harían falta no cierra: por eso no hay botón mágico.
    const conUnCambio = await calcular({ disponibles: [una, otra], estacionales: [una], frescoMaxPct: 0 });
    expect(conUnCambio.formulacion.estado).toBe("infeasible");
    const conAmbosCambios = await calcular({ disponibles: [una, otra], estacionales: [una, otra], frescoMaxPct: 0 });
    expect(conAmbosCambios.formulacion.estado).toBe("optimada");
  });
});
