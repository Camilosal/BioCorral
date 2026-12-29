/**
 * «Qué se debería obtener» (29-dic-2026).
 *
 * El productor pide dos cosas en la misma frase: usar lo que tiene y que le recomienden qué conseguir para que
 * la mezcla sea buena. El motor ya resuelve con el catálogo como complemento, pero no lo dice: una línea de la
 * mezcla que no tiene saco en la bodega se ve igual que una que sí, y cuando la mezcla no cierra nadie le dice
 * qué le falta conseguir.
 *
 * Lo que se verifica acá es que la recomendación no sea una promesa: cada ingrediente que se propone conseguir
 * se prueba re-resolviendo, y solo aparece si la mezcla cerró con él dentro.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { db, pool } from "@/db";
import { runPendingMigrations } from "@/db/migrate-prod";
import { farms, feedInventory } from "@/db/schema";
import { runWithFarmContext } from "@/db/tenant-context";
import { calcularRacion } from "@/lib/feeding/diet-calculator";

const ETAPA = "gallina_postura";
const granjas = new Set<string>();
const fichas = new Set<string>();

async function granjaNueva(slug: string) {
  const farmId = crypto.randomUUID();
  granjas.add(farmId);
  await db.insert(farms).values({ id: farmId, slug: `${slug}-${farmId.slice(0, 8)}`, name: `Granja ${slug}` });
  return farmId;
}

/** Maíz solo: 9 % de proteína y 0,05 % de calcio en materia seca no sostienen una gallina en postura. */
async function sembrarMaiz(farmId: string) {
  const [fila] = await runWithFarmContext(farmId, () => db.insert(feedInventory).values({
    name: "Maíz de la finca", category: "Concentrado", feedType: "Otro", unit: "kg",
    currentStock: "500", costPerUnit: "2000",
    dryMatterPct: "88", crudeProteinPct: "8", crudeProteinDmPct: "9", proteinBasis: "ms",
    energyKcalKgDm: "3300", calciumDmPct: "0.05", availablePhosphorusDmPct: "0.25", crudeFiberDmPct: "2",
  }).returning());
  fichas.add(fila.id);
  return fila;
}

beforeAll(async () => {
  await runPendingMigrations(pool);
}, 240_000);

afterAll(async () => {
  if (fichas.size) await db.delete(feedInventory).where(inArray(feedInventory.id, [...fichas]));
  for (const farmId of granjas) await db.delete(farms).where(eq(farms.id, farmId));
});

describe("la calculadora dice qué hay que conseguir", () => {
  it("lo que la mezcla usa y no está en la bodega se marca como «hay que conseguirlo»", async () => {
    const farmId = await granjaNueva("conseguir-cierra");
    await sembrarMaiz(farmId);

    const r = await runWithFarmContext(farmId, () => calcularRacion({
      especie: "gallina", stageKey: ETAPA, sinReferencia: true, precioReferenciaKg: 3000,
    }));

    expect(r.formulacion.estado, r.formulacion.motivo ?? "—").toBe("optimada");

    const deBodega = new Set(Object.keys(r.origenes.porIngrediente));
    const enMezcla = new Set(r.formulacion.lineas.map((l) => l.ig));
    const pedidos = r.porConseguir.map((c) => c.ig);

    expect(pedidos.length, "la mezcla cerró con complemento del catálogo y no lo reportó").toBeGreaterThan(0);
    for (const ig of pedidos) {
      expect(enMezcla.has(ig), `${ig} se pidió conseguir y no está en la mezcla`).toBe(true);
      expect(deBodega.has(ig), `${ig} está en la bodega: no hay nada que conseguir`).toBe(false);
    }
    for (const linea of r.formulacion.lineas) {
      if (deBodega.has(linea.ig)) continue;
      expect(pedidos, `la línea «${linea.nombre}» no tiene saco en la bodega y no se reportó`).toContain(linea.ig);
    }
    // El origen del número no se esconde: es del catálogo, no medido en la finca.
    for (const c of r.porConseguir) expect(c.motivo).toMatch(/catálogo/);
  });

  it("sin precio de referencia la mezcla no cierra, y lo que se recomienda se verifica re-resolviendo", async () => {
    const farmId = await granjaNueva("conseguir-no-cierra");
    await sembrarMaiz(farmId);

    const r = await runWithFarmContext(farmId, () => calcularRacion({
      especie: "gallina", stageKey: ETAPA, sinReferencia: true,
    }));

    expect(r.formulacion.estado, "con un solo maíz y sin complemento la mezcla no podía cerrar").not.toBe("optimada");
    expect(r.porConseguir.length, "no propuso nada para conseguir").toBeGreaterThan(0);

    // La recomendación no es una promesa: con ese ingrediente dentro, la mezcla cierra de verdad.
    const primero = r.porConseguir[0];
    const verificado = await runWithFarmContext(farmId, () => calcularRacion({
      especie: "gallina", stageKey: ETAPA, sinReferencia: true,
      precioReferenciaKg: 3000, disponibles: [primero.ig],
    }));
    expect(verificado.formulacion.estado, verificado.formulacion.motivo ?? "—").toBe("optimada");
    expect(primero.motivo).toMatch(/cierra/);
  });
});
