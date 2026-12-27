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

  it("un mínimo con hueco sigue restringido: se certifica en cota pesimista y se nombra la fila", () => {
    const sinFosforo = { ...soya(3000), fosforoDisponibleDmPct: null };
    const r = formularDieta({
      ingredientes: [maiz(1200), sinFosforo],
      rangos: { ...soloProteina, fosforoDisponibleDmPctMin: 0.05 },
    });
    expect(r.estado, `motivo: ${r.motivo ?? "—"}`).toBe("optimada");
    // El maíz es la fila barata y la que aporta fósforo, así que el mínimo no mueve el vértice de proteína.
    expect(r.lineas.find((l) => l.ig === "IG-T1-soya")?.fraccionMateriaSecaPct).toBeCloseTo(21.00456621, 6);
    // No se omitió la restricción: está en la auditoría, con su mínimo y su valor certificado.
    const fosforo = r.restricciones.find((x) => x.metrica === "fósforo disponible");
    expect(fosforo?.min).toBe(0.05);
    expect(fosforo?.max).toBeNull();
    // Cota pesimista medida a mano: 0,7899543379 de maíz al 0,07 % y la soya contada en 0 = 0,05529680.
    expect(fosforo?.obtenido).toBeCloseTo(0.7899543379 * 0.07, 8);
    // Y el perfil no afirma la cifra: 0,0553 es el piso certificado, no el fósforo de la ración.
    expect(r.perfil?.fosforoDisponibleDmPct).toBeNull();
    expect(r.supuestos.join(" ")).toContain("cota pesimista");
    expect(r.supuestos.join(" ")).toContain("IG-T1-soya");
  });

  it("un mínimo que solo se cumple contando huecos en cero reporta infeasible, no una ración falsa", () => {
    const sinFosforo = { ...soya(3000), fosforoDisponibleDmPct: null };
    // Exigible por separado (el maíz llega a 0,07) pero no junto con el 18 % de proteína, que obliga a dejar
    // solo 0,78995 de maíz: 0,0553 < 0,06. Antes este caso devolvía una ración «optimada» sin mirar el fósforo.
    const r = formularDieta({
      ingredientes: [maiz(1200), sinFosforo],
      rangos: { ...soloProteina, fosforoDisponibleDmPctMin: 0.06 },
    });
    expect(r.estado).toBe("infeasible");
    expect(r.perfil).toBeNull();
    expect(r.motivo).toContain("el conflicto es entre varias a la vez");
  });

  it("una fila sin el nutriente que la etapa topa sale del LP y se nombra con su motivo", () => {
    const sinFibra = { ...soya(3000), fibraDmPct: null };
    // Misma composición que la soya salvo la fibra y más cara: sin el tope el LP la descarta, con el tope es la
    // única proteína que queda — así se ve el precio que cuesta excluir la fila.
    const harina = { ...soya(3400), ig: "IG-T1-harina", nombre: "Harina con fibra", fibraDmPct: 4 };
    const r = formularDieta({
      ingredientes: [maiz(1200), sinFibra, harina],
      rangos: { ...soloProteina, fibraDmPctMax: 8 },
    });
    expect(r.estado, `motivo: ${r.motivo ?? "—"}`).toBe("optimada");
    const ex = r.excluidas.find((e) => e.ig === "IG-T1-soya");
    expect(ex?.motivo).toContain("fibra");
    expect(ex?.motivo).toContain("no se puede acotar lo que no se conoce");
    expect(r.lineas.map((l) => l.ig)).not.toContain("IG-T1-soya");
    expect(r.lineas.find((l) => l.ig === "IG-T1-harina")?.fraccionMateriaSecaPct).toBeCloseTo(21.00456621, 6);
    // El tope solo se pudo imponer porque la fila sin dato salió: ahora la fibra de la ración SÍ es afirmable, y
    // vale lo que suma el plato (no 18,9 % como cuando la restricción se omitía).
    expect(r.perfil!.fibraDmPct).toBeCloseTo(0.7899543379 * 2.6 + 0.2100456621 * 4, 6);

    const libre = formularDieta({ ingredientes: [maiz(1200), sinFibra, harina], rangos: soloProteina });
    expect(libre.excluidas).toEqual([]);
    expect(libre.perfil!.fibraDmPct).toBeNull();
    // Excluir cuesta: la soya barata estaba fuera de la lista y el LP tuvo que pagar la harina.
    expect(r.perfil!.costoKgMateriaSeca).toBeGreaterThan(libre.perfil!.costoKgMateriaSeca);
  });

  it("el tope de inclusión recorta la fila, no la exigencia de la etapa", () => {
    const maizTopado = { ...maiz(1200), maximoInclusionPct: 50 };
    const r = formularDieta({ ingredientes: [maizTopado, soya(3000)], rangos: soloProteina });
    expect(r.estado, `motivo: ${r.motivo ?? "—"}`).toBe("optimada");
    // El maíz es la fila barata y sin tope se queda con el 78,99 %; con tope de 50 % empata el techo.
    const tope = r.restricciones.find((x) => x.metrica === "tope de IG-T1-maiz");
    expect(tope?.max).toBe(50);
    expect(tope?.obtenido).toBeCloseTo(50, 6);
    expect(r.lineas.find((l) => l.ig === "IG-T1-maiz")?.fraccionMateriaSecaPct).toBeCloseTo(50, 6);
    expect(r.lineas.find((l) => l.ig === "IG-T1-soya")?.fraccionMateriaSecaPct).toBeCloseTo(50, 6);
    // 0,5·8,8 + 0,5·52,6 = 30,7 % de proteína: el tope no rompe la exigencia, solo quita la salida barata.
    expect(r.perfil!.proteinaDmPct).toBeCloseTo(30.7, 6);
  });

  it("el hueco de una fila que no entró al plato no borra el perfil", () => {
    const caraSinDatos = { ...soya(9000), fibraDmPct: null, lisinaDmPct: null };
    const r = formularDieta({
      ingredientes: [maiz(1200), caraSinDatos],
      rangos: { proteinaDmPctMin: 5, energiaKcalKgDmMin: 0, calcioDmPctMin: 0 },
    });
    expect(r.estado, `motivo: ${r.motivo ?? "—"}`).toBe("optimada");
    // Con 5 % de proteína bastando el maíz, la soya cara queda al 0 % y su hueco es irrelevante para la ración.
    expect(r.lineas.map((l) => l.ig)).toEqual(["IG-T1-maiz"]);
    expect(r.perfil!.fibraDmPct).toBeCloseTo(2.6, 6);
    expect(r.perfil!.lisinaDmPct).toBeCloseTo(0.22, 6);
  });

  it("el motivo de un infeasible nombra la fila que es el cuello de botella", () => {
    // Mínimo inalcanzable: la fila que más calcio aporta es la soya con 0,38 % MS.
    const sinCalcio = formularDieta({
      ingredientes: [maiz(1200), soya(3000)],
      rangos: { ...soloProteina, calcioDmPctMin: 5 },
    });
    expect(sinCalcio.estado).toBe("infeasible");
    expect(sinCalcio.motivo)
      .toContain("calcio: la fila que más aporta llega a 0.38 % MS (IG-T1-soya) y la etapa exige 5");
    // Máximo insalvable: aun la fila más fibrosa (maíz, 2,6 %) pasa del tope de 0,5 %.
    const fibraForzada = formularDieta({
      ingredientes: [maiz(1200), soya(3000)],
      rangos: { ...soloProteina, fibraDmPctMax: 0.5 },
    });
    expect(fibraForzada.estado).toBe("infeasible");
    expect(fibraForzada.motivo)
      .toContain("fibra: la fila que menos aporta está en 2.6 % MS (IG-T1-maiz) y la etapa lo topa a 0.5");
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
    tope: number | null; categoria: string | null;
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
        mc: feedMasterItems.metCysDigDmPct, tope: feedMasterItems.maxInclusionPct,
        categoria: feedMasterItems.defaultCategory,
      })
      .from(feedMasterItems);
    filas = crudas.map((f) => ({
      ig: f.ig, nombre: f.nombre,
      ms: f.ms === null ? null : Number(f.ms), pc: f.pc === null ? null : Number(f.pc),
      em: f.em === null ? null : Number(f.em), ca: f.ca === null ? null : Number(f.ca),
      p: f.p === null ? null : Number(f.p), fib: f.fib === null ? null : Number(f.fib),
      lis: f.lis === null ? null : Number(f.lis), mc: f.mc === null ? null : Number(f.mc),
      tope: f.tope === null ? null : Number(f.tope), categoria: f.categoria,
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
      maximoInclusionPct: f.tope ?? undefined, precioKgTalCual: precioPorIg(f),
    }));

  const topeDe = (ig: string): number | null => filas.find((f) => f.ig === ig)?.tope ?? null;

  it("las 126 filas del maestro tienen la cobertura que declara el plan", () => {
    expect(filas).toHaveLength(126);
    const con = (leer: (f: FilaMaestro) => number | null) => filas.filter((f) => leer(f) !== null).length;
    // Cobertura re-medida en `gallinero_ci` tras las tandas C4 a C7 y la tanda de energía (27-dic-2026): el
    // formulador no puede prometer más que esto. La energía saltó de 28 a 41 —las 13 forrajeras de la tanda— y
    // ningún otro campo se movió, que es exactamente el contrato de `fusionarVeredicto`.
    expect(con((f) => f.ms)).toBe(65);
    expect(con((f) => f.pc)).toBe(66);
    expect(con((f) => f.em)).toBe(41);
    expect(con((f) => f.ca)).toBe(60);
    expect(con((f) => f.fib)).toBe(59);
    // Fósforo disponible: 12 tras C4 y 22 tras C5. La C7 lo dejó donde está: declarar en cero el fósforo
    // disponible de la sal o del carbonato sería afirmar una medición que ninguna ficha publica.
    expect(con((f) => f.p)).toBe(22);
    // Lisina: 10 antes de C5, 20 tras C5 y 24 tras C7, que declaró en cero los cuatro portadores minerales puros.
    // Met+Cys es una fila menos: IG-011 tiene proteína publicada y el aminoácido sin curar.
    expect(con((f) => f.lis)).toBe(24);
    expect(con((f) => f.mc)).toBe(23);
    // Topes de uso: cinco filas curadas en 0062 (conchilla, carbonato, cáscara, fosfato y sal).
    expect(con((f) => f.tope)).toBe(5);
  });

  it("gallina en postura: cumple proteína, energía, calcio y fibra con datos reales", () => {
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
    // Fibra: el tope de la etapa era el defecto. Con una sola candidata sin fibra el LP borraba la restricción
    // y devolvía una ración de postura al 18,9 % contra los 7,5 % declarados. Hoy la fila sale y el tope manda.
    expect(r.excluidas.map((e) => e.ig)).toEqual(["IG-010"]);
    expect(r.excluidas[0]!.motivo).toContain("no se puede acotar lo que no se conoce");
    const fibra = r.restricciones.find((x) => x.metrica === "fibra");
    expect(fibra?.min).toBeNull();
    expect(fibra?.max).toBe(7.5);
    expect(fibra?.obtenido).toBeCloseTo(7.5, 6);
    expect(r.perfil!.fibraDmPct).not.toBeNull();
    expect(r.perfil!.fibraDmPct!).toBeLessThanOrEqual(7.5 + 1e-6);
    // Fósforo: 22 de 126 filas lo traen y cinco candidatas no, así que la exigencia se certifica por abajo
    // (cota pesimista) mientras el perfil se declara sin afirmar — `0,78 %` sería una medición inventada.
    const fosforo = r.restricciones.find((x) => x.metrica === "fósforo disponible");
    expect(fosforo?.min).toBe(0.4);
    expect(fosforo?.max).toBeNull();
    expect(fosforo!.obtenido!).toBeGreaterThanOrEqual(0.4 - 1e-6);
    expect(r.perfil!.fosforoDisponibleDmPct).toBeNull();
    expect(r.supuestos.join(" ")).toContain("cota pesimista");
    // Lisina afirmable: la tanda C7 declaró en cero los portadores minerales puros, que son justamente las
    // filas que siempre entran en postura. Medido en `gallinero_ci`; se prueba la banda, no la cuarta decimal.
    expect(r.perfil!.lisinaDmPct).not.toBeNull();
    expect(r.perfil!.lisinaDmPct!).toBeGreaterThan(0.6);
    expect(r.perfil!.lisinaDmPct!).toBeLessThan(1.5);
    // Ninguna fila pasa de su tope curado; los tres minerales que la mezcla necesita lo empatan (el LP usaba
    // la sal como relleno barato al 29,59 % antes de que existiera la columna).
    for (const l of r.lineas) {
      const tope = topeDe(l.ig);
      if (tope === null) continue;
      expect(l.fraccionMateriaSecaPct, `${l.ig} al ${l.fraccionMateriaSecaPct} % con tope ${tope}`)
        .toBeLessThanOrEqual(tope + 1e-6);
    }
    expect(r.lineas.find((l) => l.ig === "IG-114")?.fraccionMateriaSecaPct).toBeCloseTo(10, 6);
    expect(r.lineas.find((l) => l.ig === "IG-117")?.fraccionMateriaSecaPct).toBeCloseTo(3, 6);
    expect(r.lineas.find((l) => l.ig === "IG-119")?.fraccionMateriaSecaPct).toBeCloseTo(0.5, 6);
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
    // El maíz IG-015 es de las pocas filas con precio real registrado en bodega ($4.500/kg medido en
    // `gallinero_ci`). No entra en esta solución: la auditoría del costo por línea, con precio de entrada, vive
    // en el bloque sintético; acá queda el hecho de que el maestro y la bodega sí están vinculados.
    expect(preciosReal["IG-015"]).toBeCloseTo(4500, 2);
    // El motor no inventa exclusiones: la única fila que sale es IG-010, sin fibra registrada frente a un tope
    // de fibra. Sale por el nutriente que la etapa topa, no por precio ni por %MS (eso lo prueba "sin precio").
    expect(r.excluidas.map((e) => e.ig)).toEqual(["IG-010"]);
    const fibraPollo = r.restricciones.find((x) => x.metrica === "fibra");
    expect(fibraPollo?.max).toBe(6.5);
    expect(fibraPollo?.obtenido).toBeCloseTo(6.5, 6);
    expect(r.perfil!.fibraDmPct!).toBeLessThanOrEqual(6.5 + 1e-6);
    for (const l of r.lineas) {
      const tope = topeDe(l.ig);
      if (tope === null) continue;
      expect(l.fraccionMateriaSecaPct, `${l.ig} al ${l.fraccionMateriaSecaPct} % con tope ${tope}`)
        .toBeLessThanOrEqual(tope + 1e-6);
    }
    // Cinco filas traen tope curado; las demás se pueden usar hasta el 100 % y eso el usuario tiene derecho a leerlo.
    expect(r.supuestos.join(" ")).toContain("cota pesimista");
    // Dato que el plan necesita en claro: de las filas que el LP puede usar, sólo unas pocas tienen precio
    // registrado en bodega; el resto se formula con precio de relleno y por eso el costo no es cifra de venta.
    const candidatas = aIngres(() => 3000);
    const conPrecio = candidatas.filter((f) => preciosReal[f.ig] !== undefined).length;
    expect(conPrecio).toBeGreaterThan(0);
    expect(conPrecio).toBeLessThan(candidatas.length);
  });

  it("etapa de cuy: la fibra mínima y máxima se restringen porque las filas la traen", () => {
    const r = formularDieta({
      ingredientes: aIngres(() => 2500),
      rangos: {
        proteinaDmPctMin: 16.5, proteinaDmPctMax: 21,
        energiaKcalKgDmMin: 2600, energiaKcalKgDmMax: 3100,
        calcioDmPctMin: 0.8, calcioDmPctMax: 1.5,
        fosforoDisponibleDmPctMin: 0.4, fibraDmPctMin: 11, fibraDmPctMax: 23,
      },
    });
    expect(r.estado, `motivo: ${r.motivo ?? "—"}`).toBe("optimada");
    // La fibra la traen 59 de 126 filas y solo una candidata (IG-010) no: esa sale del LP y el rango, afirmable.
    const fibra = r.restricciones.find((x) => x.metrica === "fibra");
    expect(fibra?.min).toBe(11);
    expect(fibra?.max).toBe(23);
    expect(r.perfil!.fibraDmPct).not.toBeNull();
    expect(r.perfil!.fibraDmPct!).toBeGreaterThanOrEqual(11 - 1e-6);
    expect(r.perfil!.fibraDmPct!).toBeLessThanOrEqual(23 + 1e-6);
    // El mínimo dejó de ser decorativo: la forrajera barata es fibrosa y el LP la lleva justo al techo declarado.
    expect(fibra?.obtenido).toBeCloseTo(23, 6);
    expect(r.perfil!.proteinaDmPct).toBeGreaterThanOrEqual(16.5 - 1e-6);
    expect(r.perfil!.calcioDmPct).toBeLessThanOrEqual(1.5 + 1e-6);
    // Lisina: dejó de ser afirmable y así se declara. La tanda de energía hizo candidata a la moringa
    // deshidratada (IG-055), que entra en la mezcla de cuy y no publica lisina, y `sumaMetrica` se niega a
    // sumar sobre un hueco. No es un retroceso del motor: la fila ya era real y barata, estaba fuera del plato
    // solo por no tener energía. 16 de las 40 candidatas actuales no publican lisina.
    expect(r.lineas.some((l) => l.ig === "IG-055")).toBe(true);
    expect(r.perfil!.lisinaDmPct).toBeNull();
  });

  it("unas filas sin el calcio mínimo reportan infeasible nombrando la métrica y la fila", () => {
    // Reproducción sintética del cuello medido en `gallinero_ci` para cuy y conejo: las forrajeras ricas en
    // calcio de esas especies (IG-054 moringa 2,65 %, IG-069 nacedero 3,22 %, IG-070 ramio 3,18 %, IG-083
    // subproducto de calabaza 4,64 %) nunca llegan a ser candidatas porque `energy_kcal_kg_dm` está en null, así
    // que la fila más cálcica usable se queda en 0,44 % MS frente a un mínimo de 0,8.
    const candidatas = [
      { ig: "IG-T1-grano", nombre: "Grano de ejemplo", categoria: "Grano", materiaSecaPct: 88, proteinaDmPct: 12,
        energiaKcalKgDm: 3300, calcioDmPct: 0.44, fosforoDisponibleDmPct: 0.27, fibraDmPct: 2.3,
        lisinaDmPct: 0.45, metCistinaDmPct: 0.22, precioKgTalCual: 2500 },
      { ig: "IG-T1-concentrado", nombre: "Concentrado de ejemplo", categoria: "Concentrado", materiaSecaPct: 90,
        proteinaDmPct: 17, energiaKcalKgDm: 2900, calcioDmPct: 0.3, fosforoDisponibleDmPct: 0.8, fibraDmPct: 12,
        lisinaDmPct: 0.8, metCistinaDmPct: 0.4, precioKgTalCual: 2500 },
    ];
    const r = formularDieta({
      ingredientes: candidatas,
      rangos: {
        proteinaDmPctMin: 16.5, proteinaDmPctMax: 21,
        energiaKcalKgDmMin: 2600, energiaKcalKgDmMax: 3100,
        calcioDmPctMin: 0.8, calcioDmPctMax: 1.5,
        fosforoDisponibleDmPctMin: 0.4, fibraDmPctMin: 11, fibraDmPctMax: 23,
      },
    });
    expect(r.estado).toBe("infeasible");
    expect(r.perfil).toBeNull();
    expect(r.restricciones).toEqual([]);
    // El motivo nombra la métrica, el valor alcanzable y la fila que lo manda: «no hay solución» no cura nada.
    expect(r.motivo).toContain("calcio: la fila que más aporta llega a 0.44 % MS (IG-T1-grano) y la etapa exige 0.8");
    // Y no nombra las otras: proteína, energía, fósforo y fibra sí se cumplen aisladamente con estas dos filas.
    expect(r.motivo).not.toContain("proteína: la fila que más aporta");
    expect(r.motivo).not.toContain("fibra: la fila que");
  });
});
