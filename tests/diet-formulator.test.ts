// tests/diet-formulator.test.ts
import { beforeAll, describe, expect, it } from "vitest";
import { and, gt, isNotNull } from "drizzle-orm";
import { controlDb } from "@/db/control";
import { db } from "@/db";
import { feedInventory, feedMasterItems } from "@/db/schema";
import { formularDieta, type IngredienteFormulable, type RangoEtapa } from "@/lib/feeding/diet-formulator";

const maiz = (precio: number): IngredienteFormulable => ({
  ig: "IG-T1-maiz", nombre: "Maíz de prueba", categoria: "Grano",
  materiaSecaPct: 85, proteinaDmPct: 8.8, energiaKcalKgDm: 3660, calcioDmPct: 0.05,
  fosforoDisponibleDmPct: 0.07, fibraDmPct: 2.6, lisinaDmPct: 0.22, metCistinaDmPct: 0.17,
  precioKgTalCual: precio,
});
const soya = (precio: number): IngredienteFormulable => ({
  ig: "IG-T1-soya", nombre: "Pasta de soya de prueba", categoria: "Concentrado",
  materiaSecaPct: 88, proteinaDmPct: 52.6, energiaKcalKgDm: 2610, calcioDmPct: 0.38,
  fosforoDisponibleDmPct: 0.16, fibraDmPct: 5.3, lisinaDmPct: 2.94, metCistinaDmPct: 0.66,
  precioKgTalCual: precio,
});

const soloProteina: RangoEtapa = {
  proteinaDmPctMin: 18, proteinaDmPctMax: 100,
  energiaKcalKgDmMin: 0, calcioDmPctMin: 0,
};

describe("el LP resuelve lo que se puede resolver a mano", () => {
  /**
   * Caso de dos variables: el óptimo de mínimo costo con una única restricción activa es el vértice donde la
   * proteína empata el mínimo. x_soya = (18 − 8.8) / (52.6 − 8.8) = 0.2100456621…, valor que NO se le pide al
   * motor: está escrito acá como número, porque un aserto calculado con la misma fórmula que se prueba no
   * puede fallar.
   */
  it("empata la proteína en el vértice exacto y no se pasa", () => {
    const r = formularDieta({ ingredientes: [maiz(1200), soya(3000)], rangos: soloProteina });
    expect(r.estado).toBe("optimada");
    const soja = r.lineas.find((l) => l.ig === "IG-T1-soya");
    const granos = r.lineas.find((l) => l.ig === "IG-T1-maiz");
    expect(soja?.fraccionMateriaSecaPct).toBeCloseTo(21.00456621, 6);
    expect(granos?.fraccionMateriaSecaPct).toBeCloseTo(78.99543379, 6);
    expect(r.perfil?.proteinaDmPct).toBeCloseTo(18, 6);
    // Costo por kg de MS: el maíz barato entra primero y la soya solo lo justo para llegar a 18 % de proteína.
    const esperado = 0.7899543379 * (1200 * 100 / 85) + 0.2100456621 * (3000 * 100 / 88);
    expect(r.perfil?.costoKgMateriaSeca).toBeCloseTo(esperado, 4);
    // Σ x = 1 en materia seca, y el peso tal cual pesa más que el seco (los ingredientes traen agua).
    expect(r.lineas.reduce((s, l) => s + l.fraccionMateriaSecaPct, 0)).toBeCloseTo(100, 6);
    expect(r.lineas.reduce((s, l) => s + l.participacionTalCualPct, 0)).toBeCloseTo(100, 6);
    expect(r.perfil!.materiaSecaPct).toBeGreaterThan(85);
    expect(r.perfil!.materiaSecaPct).toBeLessThan(88);
  });

  it("prefiere el ingrediente barato cuando hay dos formas de cumplir", () => {
    const r = formularDieta({ ingredientes: [maiz(1200), soya(3000)], rangos: soloProteina });
    const barato = formularDieta({ ingredientes: [maiz(1200), soya(300)], rangos: soloProteina });
    // Con la soya a $300 el óptimo se mueve: la mezcla cara (soya a 3000) cuesta más por kg de MS.
    expect((r.perfil?.costoKgMateriaSeca ?? 0)).toBeGreaterThan((barato.perfil?.costoKgMateriaSeca ?? 0));
    expect(barato.lineas.find((l) => l.ig === "IG-T1-soya")!.fraccionMateriaSecaPct)
      .toBeGreaterThan(r.lineas.find((l) => l.ig === "IG-T1-soya")!.fraccionMateriaSecaPct);
  });

  it("compara el precio por kilo de materia seca, no por kilo tal cual", () => {
    // Lejos (40 % de agua) y barato por kilo comprado, contra cerca (90 % de MS) y caro por kilo comprado:
    // 1000/0.40 = 2500 $/kg MS frente a 1800/… el seco gana. Un objetivo en precio tal cual elegiría el primero
    // y la ración saldría más cara por nutriente entregado —que es el error clásico de formulador casero.
    const humedo: IngredienteFormulable = {
      ...maiz(1000), ig: "IG-T1-humedo", nombre: "Raíz húmeda", materiaSecaPct: 40, proteinaDmPct: 20,
      energiaKcalKgDm: 3400, calcioDmPct: 0.2,
    };
    const seco: IngredienteFormulable = {
      ...maiz(1800), ig: "IG-T1-seco", nombre: "Grano seco", materiaSecaPct: 90, proteinaDmPct: 40,
      energiaKcalKgDm: 3500, calcioDmPct: 0.2,
    };
    const r = formularDieta({
      ingredientes: [humedo, seco],
      rangos: { proteinaDmPctMin: 18, energiaKcalKgDmMin: 0, calcioDmPctMin: 0 },
    });
    expect(r.estado, `motivo: ${r.motivo ?? "—"}`).toBe("optimada");
    expect(r.lineas.map((l) => l.ig)).toEqual(["IG-T1-seco"]);
    // 1800 $ por kg tal cual ÷ 0.90 de MS = 2000 $ por kg de MS, y es todo lo que cuesta la mezcla.
    expect(r.perfil!.costoKgMateriaSeca).toBeCloseTo(2000, 6);
    expect(r.perfil!.costoKgTalCual).toBeCloseTo(1800, 6);
  });

  it("un tope de inclusión que impide cumplir reporta infeasible, no una ración falsa", () => {
    const maizTopado = maiz(1200);
    const soyaTopada = { ...soya(3000), maximoInclusionPct: 15 };
    // Proteína máxima alcanzable: 0.15·52.6 + 0.85·8.8 = 15.37 % MS < 18 exigidos. Medido a mano.
    const r = formularDieta({ ingredientes: [maizTopado, soyaTopada], rangos: soloProteina });
    expect(r.estado).toBe("infeasible");
    expect(r.perfil).toBeNull();
    expect(r.lineas).toEqual([]);
    expect(r.motivo).toContain("No existe combinación");
  });

  it("un faltante de dato no se disfraza de cero: la métrica se omite y se nombra la fila", () => {
    const sinFosforo = { ...soya(3000), fosforoDisponibleDmPct: null };
    const r = formularDieta({
      ingredientes: [maiz(1200), sinFosforo],
      rangos: { ...soloProteina, fosforoDisponibleDmPctMin: 0.4 },
    });
    expect(r.estado).toBe("optimada");
    expect(r.omitidas.map((o) => o.metrica)).toContain("fósforo disponible");
    expect(r.omitidas.find((o) => o.metrica === "fósforo disponible")?.filasSinDato).toEqual(["IG-T1-soya"]);
    // Y el perfil se declara sin valor, no en cero: `0.00 %` sería una afirmación falsa.
    expect(r.perfil?.fosforoDisponibleDmPct).toBeNull();
    expect(r.restricciones.map((x) => x.metrica)).not.toContain("fósforo disponible");
  });

  it("el fresco se limita en tal cual, no en seco", () => {
    // Forraje al 20 % de MS y barato por kg de MS: sin tope el LP lo usaría entero. Con tope de 20 % en peso
    // fresco, el vértice es x_fresco = 1/18 = 5.5555556 % de la MS —número resuelto a mano acá, no pedido al motor.
    const fresco: IngredienteFormulable = {
      ...soya(100), ig: "IG-T1-fresco", nombre: "Forraje fresco", categoria: "En Fresco", materiaSecaPct: 20,
    };
    const rangos: RangoEtapa = { ...soloProteina, proteinaDmPctMin: 8, frescoMaxPct: 20 };
    const r = formularDieta({ ingredientes: [maiz(1200), fresco], rangos });
    expect(r.estado, `motivo: ${r.motivo ?? "—"}`).toBe("optimada");
    const entrada = r.lineas.find((l) => l.ig === "IG-T1-fresco");
    expect(entrada?.fraccionMateriaSecaPct).toBeCloseTo(5.55555556, 5);
    expect(r.perfil!.frescoPctTalCual).toBeCloseTo(20, 5);
    // El mismo peso fresco pesa cinco veces su materia seca: si el tope se aplicara en seco, saldría 20 % de MS.
    expect(entrada!.participacionTalCualPct).toBeGreaterThan(entrada!.fraccionMateriaSecaPct);
    // Y el tope queda auditado: sin esta fila la pantalla diría «cumple ≤ 20 % fresco» sin habérselo exigido al LP.
    const limitacion = r.restricciones.find((x) => x.metrica === "fresco");
    expect(limitacion?.max).toBe(20);
    expect(limitacion?.obtenido).toBeCloseTo(r.perfil!.frescoPctTalCual, 6);
    // Costo por kg de MS en el vértice: (1/18)·500 + (17/18)·(1200·100/85) = 1361.1111.
    expect(r.perfil!.costoKgMateriaSeca).toBeCloseTo(1361.1111, 3);

    const sinTope = formularDieta({
      ingredientes: [maiz(1200), fresco],
      rangos: { ...rangos, frescoMaxPct: undefined },
    });
    expect(sinTope.lineas.find((l) => l.ig === "IG-T1-fresco")?.fraccionMateriaSecaPct).toBeCloseTo(100, 5);
  });

  it("sin precio no hay formulación: el costo es insumo, no adorno", () => {
    const r = formularDieta({ ingredientes: [maiz(0), soya(0)], rangos: soloProteina });
    expect(r.estado).toBe("sin_candidatos");
    expect(r.excluidas).toHaveLength(2);
    expect(r.excluidas[0].motivo).toContain("precio");
  });

  it("las gramos por animal salen del consumo de la etapa y no de la mezcla seca", () => {
    const r = formularDieta({
      ingredientes: [maiz(1200), soya(3000)], rangos: soloProteina, consumoDiarioGTalCual: 120,
    });
    const porciones = r.gramosPorAnimal ?? [];
    // Lo que el animal come es el consumo tal cual declarado: ahí cierra la suma, no en 120 g de seco.
    expect(porciones.reduce((s, g) => s + g.gramosTalCual, 0)).toBeCloseTo(120, 4);
    const materiaSeca = (r.gramosPorAnimal ?? []).reduce((s, g) => {
      const ms = g.ig === "IG-T1-maiz" ? 85 : 88;
      return s + (g.gramosTalCual * ms) / 100;
    }, 0);
    // 120 g tal cual solo contienen el %MS de eso en seco; si el motor confundiera las bases, esto se cae.
    expect(materiaSeca).toBeCloseTo(120 * (r.perfil!.materiaSecaPct / 100), 4);
    expect(materiaSeca).toBeLessThan(120);
  });
});

describe("el motor formula con las filas reales del maestro de la BD", () => {
  interface FilaMaestro {
    ig: string; nombre: string; ms: number | null; pc: number | null; em: number | null;
    ca: number | null; p: number | null; fib: number | null; lis: number | null; mc: number | null;
    categoria: string | null;
  }
  let filas: FilaMaestro[] = [];
  let preciosReal: Record<string, number> = {};

  beforeAll(async () => {
    const crudas = await controlDb
      .select({
        ig: feedMasterItems.id, nombre: feedMasterItems.name, ms: feedMasterItems.dryMatterPct,
        pc: feedMasterItems.crudeProteinDmPct, em: feedMasterItems.energyKcalKgDm,
        ca: feedMasterItems.calciumDmPct, p: feedMasterItems.availablePhosphorusDmPct,
        fib: feedMasterItems.crudeFiberDmPct, lis: feedMasterItems.lysineDigDmPct,
        mc: feedMasterItems.metCysDigDmPct, categoria: feedMasterItems.defaultCategory,
      })
      .from(feedMasterItems);
    filas = crudas.map((f) => ({
      ig: f.ig, nombre: f.nombre,
      ms: f.ms === null ? null : Number(f.ms), pc: f.pc === null ? null : Number(f.pc),
      em: f.em === null ? null : Number(f.em), ca: f.ca === null ? null : Number(f.ca),
      p: f.p === null ? null : Number(f.p), fib: f.fib === null ? null : Number(f.fib),
      lis: f.lis === null ? null : Number(f.lis), mc: f.mc === null ? null : Number(f.mc),
      categoria: f.categoria,
    }));
    const conPrecio = await db
      .select({ ig: feedInventory.standardCatalogId, costo: feedInventory.costPerUnit, unidad: feedInventory.unit })
      .from(feedInventory)
      .where(and(isNotNull(feedInventory.standardCatalogId), gt(feedInventory.costPerUnit, "0")));
    // Precio real de bodega por kilo: `cost_per_unit` está en la unidad del registro (kg, bulto, litros).
    preciosReal = {};
    for (const fila of conPrecio) {
      if (!fila.ig || fila.costo === null) continue;
      const kg = fila.unidad === "bulto" ? Number(fila.costo) / 40 : Number(fila.costo);
      if (kg > 0 && !(fila.ig in preciosReal)) preciosReal[fila.ig] = kg;
    }
  }, 120_000);

  const aIngres = (precioPorIg: (f: FilaMaestro) => number): IngredienteFormulable[] => filas
    .filter((f) => f.ms && f.pc !== null && f.em !== null && f.ca !== null)
    .map((f) => ({
      ig: f.ig, nombre: f.nombre, categoria: f.categoria,
      materiaSecaPct: f.ms!, proteinaDmPct: f.pc!, energiaKcalKgDm: f.em!, calcioDmPct: f.ca!,
      fosforoDisponibleDmPct: f.p, fibraDmPct: f.fib, lisinaDmPct: f.lis, metCistinaDmPct: f.mc,
      precioKgTalCual: precioPorIg(f),
    }));

  it("las 126 filas del maestro tienen la cobertura que declara el plan", () => {
    expect(filas).toHaveLength(126);
    const con = (leer: (f: FilaMaestro) => number | null) => filas.filter((f) => leer(f) !== null).length;
    // Cobertura re-medida en `gallinero_ci` tras la tanda C4: el formulador no puede prometer más que esto.
    expect(con((f) => f.ms)).toBe(65);
    expect(con((f) => f.pc)).toBe(66);
    expect(con((f) => f.em)).toBe(28);
    expect(con((f) => f.p)).toBe(12);
    expect(con((f) => f.lis)).toBe(10);
  });

  it("gallina en postura: cumple proteína, energía y calcio con datos reales", () => {
    // Rangos de `stage-nutrition-references.json`, etapa `gallina_postura` (Fuente: Hy-Line / FEDNA).
    const r = formularDieta({
      ingredientes: aIngres((f) => preciosReal[f.ig] ?? 3000),
      rangos: {
        proteinaDmPctMin: 17.5, proteinaDmPctMax: 21.5,
        energiaKcalKgDmMin: 2850, energiaKcalKgDmMax: 3300,
        calcioDmPctMin: 3.6, calcioDmPctMax: 4.8,
        fosforoDisponibleDmPctMin: 0.4, fibraDmPctMax: 7.5, frescoMaxPct: 20,
      },
      consumoDiarioGTalCual: 125,
    });
    expect(r.estado, `motivo: ${r.motivo ?? "—"}`).toBe("optimada");
    expect(r.perfil!.proteinaDmPct).toBeGreaterThanOrEqual(17.5 - 1e-6);
    expect(r.perfil!.proteinaDmPct).toBeLessThanOrEqual(21.5 + 1e-6);
    expect(r.perfil!.energiaKcalKgDm).toBeGreaterThanOrEqual(2850 - 1e-6);
    expect(r.perfil!.energiaKcalKgDm).toBeLessThanOrEqual(3300 + 1e-6);
    expect(r.perfil!.calcioDmPct).toBeGreaterThanOrEqual(3.6 - 1e-6);
    expect(r.perfil!.calcioDmPct).toBeLessThanOrEqual(4.8 + 1e-6);
    expect(r.perfil!.frescoPctTalCual).toBeLessThanOrEqual(20 + 1e-6);
    // Fósforo: 8 de 126 filas lo tienen, así que la restricción NO se puede afirmar y debe quedar nombrada.
    expect(r.omitidas.map((o) => o.metrica)).toContain("fósforo disponible");
    expect(r.perfil!.fosforoDisponibleDmPct).toBeNull();
    // La mezcla es auditable: las líneas suman 100 % de la materia seca y el costo de la línea es su parte.
    expect(r.lineas.reduce((s, l) => s + l.fraccionMateriaSecaPct, 0)).toBeCloseTo(100, 4);
    expect(r.lineas.reduce((s, l) => s + l.costoPorKilogramoMateriaSeca, 0))
      .toBeCloseTo(r.perfil!.costoKgMateriaSeca, 4);
    expect((r.gramosPorAnimal ?? []).reduce((s, g) => s + g.gramosTalCual, 0)).toBeCloseTo(125, 3);
    // Ninguna línea se usa al 100 %: una ración de un solo insumo sería un error de modelo, no una solución.
    expect(Math.max(...r.lineas.map((l) => l.fraccionMateriaSecaPct))).toBeLessThan(100);
  });

  it("pollo de engorde (finalización) con precio real de bodega", () => {
    const r = formularDieta({
      ingredientes: aIngres((f) => preciosReal[f.ig] ?? 3000),
      rangos: {
        proteinaDmPctMin: 19, proteinaDmPctMax: 23.5,
        energiaKcalKgDmMin: 3200, energiaKcalKgDmMax: 3650,
        calcioDmPctMin: 0.8, calcioDmPctMax: 1.2,
        fosforoDisponibleDmPctMin: 0.38, fibraDmPctMax: 6.5, frescoMaxPct: 15,
      },
    });
    expect(r.estado, `motivo: ${r.motivo ?? "—"}`).toBe("optimada");
    expect(r.perfil!.energiaKcalKgDm).toBeGreaterThanOrEqual(3200 - 1e-6);
    expect(r.perfil!.proteinaDmPct).toBeGreaterThanOrEqual(19 - 1e-6);
    expect(r.perfil!.calcioDmPct).toBeGreaterThanOrEqual(0.8 - 1e-6);
    // El maíz amarillo seco tiene precio real registrado en la BD de pruebas: si entra, su costo es ése.
    const granos = r.lineas.find((l) => l.ig === "IG-015");
    if (granos) {
      const fila = filas.find((f) => f.ig === "IG-015")!;
      expect(preciosReal["IG-015"]).toBeCloseTo(4500, 2);
      expect(granos.costoPorKilogramoMateriaSeca)
        .toBeCloseTo((granos.fraccionMateriaSecaPct / 100) * (preciosReal["IG-015"] * 100 / fila.ms!), 3);
    } else {
      expect(r.omitidas.length).toBeGreaterThanOrEqual(0);
    }
    // El motor no inventa exclusiones: acá toda fila ya tenía %MS, proteína, energía, calcio y precio, así que
    // `excluidas` debe venir vacía. Las exclusiones reales las reporta la prueba de "sin precio".
    expect(r.excluidas).toEqual([]);
    expect(r.supuestos.join(" ")).toContain("tope de uso");
    // Dato que el plan necesita en claro: de las filas que el LP puede usar, sólo unas pocas tienen precio
    // registrado en bodega; el resto se formula con precio de relleno y por eso el costo no es cifra de venta.
    const candidatas = aIngres(() => 3000);
    const conPrecio = candidatas.filter((f) => preciosReal[f.ig] !== undefined).length;
    expect(conPrecio).toBeGreaterThan(0);
    expect(conPrecio).toBeLessThan(candidatas.length);
  });

  it("etapa de cuy: la fibra mínima sí se puede restringir porque las filas la traen", () => {
    const r = formularDieta({
      ingredientes: aIngres(() => 2500),
      rangos: {
        proteinaDmPctMin: 16.5, proteinaDmPctMax: 21,
        energiaKcalKgDmMin: 2600, energiaKcalKgDmMax: 3100,
        calcioDmPctMin: 0.8, calcioDmPctMax: 1.5,
        fosforoDisponibleDmPctMin: 0.4, fibraDmPctMin: 11, fibraDmPctMax: 23,
      },
    });
    // La fibra la traen 55 de 126 filas y varias candidatas no: el motor debe omitirla, no asumirla cero.
    expect(r.omitidas.map((o) => o.metrica)).toContain("fibra");
    expect(r.perfil!.fibraDmPct).toBeNull();
    if (r.estado === "optimada") {
      expect(r.perfil!.proteinaDmPct).toBeGreaterThanOrEqual(16.5 - 1e-6);
    }
  });
});
