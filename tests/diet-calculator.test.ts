// tests/diet-calculator.test.ts
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq, inArray, ne } from "drizzle-orm";
import { db, pool } from "@/db";
import { runPendingMigrations } from "@/db/migrate-prod";
import { controlDb } from "@/db/control";
import { feedInventory, feedMasterItems, feedMovements } from "@/db/schema";
import { getFeedMasterSnapshot } from "@/lib/feeding/feed-master-repository";
import { TANDAS } from "@/lib/feeding/feed-master-curation-batches";
import { NUTRITION_SETTINGS } from "@/lib/configuration/nutrition-master";
import type { StandardFeedItem } from "@/lib/feeding/standard-feed-catalog";
import type { PerfilRacion } from "@/lib/feeding/diet-formulator";
import {
  bloqueDesdeReferencia, calcularRacion, densidadDeLoConsumido, prepararCandidatos,
  type ReferenciaRap,
} from "@/lib/feeding/diet-calculator";
import { kcalPorKilogramoTalCual } from "@/lib/feeding/diet-conversion";

const suffix = Math.random().toString(36).slice(2, 8);
const creados = { feeds: [] as string[] };

beforeAll(async () => {
  await runPendingMigrations(pool);
});

afterAll(async () => {
  if (creados.feeds.length) {
    await db.delete(feedMovements).where(inArray(feedMovements.feedId, creados.feeds));
    await db.delete(feedInventory).where(inArray(feedInventory.id, creados.feeds));
  }
});

/** Fila del maestro como la entrega `getFeedMasterSnapshot`: lo que interesa acá son los filtros, no el enriquecimiento. */
const fila = (p: Partial<StandardFeedItem> & { id: string; name: string }): StandardFeedItem => ({
  group: "Granos y cereales", botanicalName: null, presentation: null, origin: "comprado",
  sanitaryStatus: "CONDICIONAL", preparation: null, dryMatterPct: 88, crudeProteinDmPct: 45,
  energyKcalKgDm: 2900, calciumDmPct: 0.4, lysineDigDmPct: 2.5, metCysDigDmPct: 0.7,
  availablePhosphorusDmPct: 0.65, totalPhosphorusDmPct: 0.65, fatDmPct: 2, crudeFiberDmPct: 5,
  evidenceQuality: null, risks: null, sourceUrl: null, compositionNotes: null, priority: null,
  baseLabel: null, fraction: null, state: null, rowRole: "alimento", stateNote: null,
  compositionReviewedAt: null, publishedRange: null, fieldVerdict: null, fieldSources: null,
  defaultCategory: "Concentrado", defaultFeedType: "Otro", defaultUnit: "kg",
  crudeProteinAsFedPct: 40, missingCriticalFields: [], isBlocked: false,
  targetSpecies: ["gallina", "pollo"], regionalNames: [], description: "", imageUrl: "",
  ...p,
} as StandardFeedItem);

describe("qué filas deja entrar la calculadora", () => {
  it("descarta por rol, sanidad, especie y nutrientes faltantes —y lo dice—", () => {
    const { ingredientes, descartes } = prepararCandidatos({
      especie: "gallina",
      precios: { "IG-OK": 1500, "IG-SIN-PRECIO": 0 },
      items: [
        fila({ id: "IG-OK", name: "Pasta proteica" }),
        fila({ id: "IG-ROL", name: "Fila de comparación", rowRole: "referencia" }),
        fila({ id: "IG-BLOQ", name: "Harina de carne", sanitaryStatus: "NO USAR", isBlocked: true }),
        fila({ id: "IG-ESP", name: "Concentrado de Engorde pollo", targetSpecies: ["pollo"] }),
        fila({ id: "IG-SINEM", name: "Grano sin energía", energyKcalKgDm: null }),
        fila({ id: "IG-SINMS", name: "Forraje sin seco", dryMatterPct: null, crudeProteinDmPct: null }),
        fila({ id: "IG-SIN-PRECIO", name: "Ingrediente curado sin bodega" }),
      ],
    });
    // Un bloqueado por sanidad no se formula aunque cumpla: la calculadora no puede recomendar lo prohibido.
    expect(descartes.map((d) => d.ig).sort()).toEqual(
      ["IG-BLOQ", "IG-ESP", "IG-ROL", "IG-SINEM", "IG-SINMS"].sort(),
    );
    expect(ingredientes.map((i) => i.ig)).toEqual(["IG-OK", "IG-SIN-PRECIO"]);
    expect(descartes.find((d) => d.ig === "IG-BLOQ")?.motivo).toContain("NO USAR");
    expect(descartes.find((d) => d.ig === "IG-ESP")?.motivo).toContain("no aplica a");
    // La fila sin energía y sin proteína nombra LOS DOS huecos: el curador necesita saber qué falta, no solo que falta algo.
    expect(descartes.find((d) => d.ig === "IG-SINMS")?.motivo).toContain("%MS, proteína");
    expect(descartes.find((d) => d.ig === "IG-SINEM")?.motivo).toContain("energía");
    // El rol no-alimento usa la nota curada si existe; si no, explica el rol.
    expect(descartes.find((d) => d.ig === "IG-ROL")?.motivo).toContain("referencia");
    // Sin precio la fila sigue siendo candidata: es el LP el que la excluye, con su propio motivo.
    expect(ingredientes.find((i) => i.ig === "IG-SIN-PRECIO")?.precioKgTalCual).toBe(0);
  });

  it("arrastra al LP los nutrientes opcionales sin convertirlos en cero", () => {
    const { ingredientes } = prepararCandidatos({
      especie: "gallina", precios: { "IG-FIB": 1200 },
      items: [fila({ id: "IG-FIB", name: "Afrecho", crudeFiberDmPct: null, availablePhosphorusDmPct: null })],
    });
    expect(ingredientes[0].fibraDmPct).toBeNull();
    expect(ingredientes[0].fosforoDisponibleDmPct).toBeNull();
  });

  /**
   * El efecto que la oleada de energía 27-dic vino a buscar, probado sobre el dato curado y no sobre un
   * número inventado: la misma fila, con los mismos demás campos, pasa de «descartada por falta de energía»
   * a ingrediente del LP solo porque la tanda le puso la celda. Si la tanda se cura mal (cero, texto, valor
   * vacío), este test lo ve. Aquí se prueba el camino del código sobre una fila sintética con calcio; cuántas
   * filas reales del maestro desbloquea cada tanda se mide en la base, no en esta prueba.
   */
  it("la energía curada por familia convierte el descarte en ingrediente, sin tocar lo demás", () => {
    for (const entrada of TANDAS.energia) {
      const antes = fila({
        id: entrada.ig, name: entrada.nombre, energyKcalKgDm: null,
        dryMatterPct: 25,
      });
      const sinEnergia = prepararCandidatos({ items: [antes], precios: { [entrada.ig]: 900 }, especie: "gallina" });
      expect(sinEnergia.descartes.map((d) => d.ig), `${entrada.ig} ya entraba sin energía`).toEqual([entrada.ig]);
      expect(sinEnergia.descartes[0].motivo).toContain("energía");

      const despues = prepararCandidatos({
        items: [{ ...antes, energyKcalKgDm: entrada.kcalKgDm }],
        precios: { [entrada.ig]: 900 },
        especie: "gallina",
      });
      expect(despues.descartes, `${entrada.ig} sigue fuera con energía curada`).toEqual([]);
      expect(despues.ingredientes[0].energiaKcalKgDm).toBe(entrada.kcalKgDm);
      // El %MS de la fila sigue siendo lo que convierte la ración a tal cual: la tanda no lo tocó.
      expect(despues.ingredientes[0].materiaSecaPct).toBe(25);
    }
  });
  /**
   * El precio de finca es la única entrada nueva del motor que puede tocar dinero de una granja real, así que se
   * prueba su límite y no su efecto: solo llena huecos y solo en filas «En Fresco». Un `precioFincaKg` que
   * pisara un precio de bodega reescribiría el costo de una compra registrada; uno que se aplicara a un
   * concentrado comprado regalaría energía a la mezcla.
   */
  it("el precio de finca cubre el hueco, nunca un precio de bodega ni un concentrado", () => {
    const fresco = fila({ id: "IG-FRESCO", name: "Morera fresca", defaultCategory: "En Fresco", dryMatterPct: 25 });
    const conc = fila({ id: "IG-CONC", name: "Maíz", defaultCategory: "Concentrado", dryMatterPct: 88 });
    const items = [fresco, conc];

    const soloReferencia = prepararCandidatos({ items, precios: {}, especie: "gallina", precioReferenciaKg: 2800 });
    expect(soloReferencia.ingredientes.map((f) => f.precioKgTalCual)).toEqual([2800, 2800]);

    const conFinca = prepararCandidatos({
      items, precios: {}, especie: "gallina", precioReferenciaKg: 2800, precioFincaKg: 400,
    });
    expect(conFinca.ingredientes.map((f) => f.precioKgTalCual)).toEqual([400, 2800]);

    // La bodega manda: el precio declarado es el último recurso, no una corrección de lo registrado.
    const conBodega = prepararCandidatos({
      items, precios: { "IG-FRESCO": 1900 }, especie: "gallina", precioReferenciaKg: 2800, precioFincaKg: 400,
    });
    expect(conBodega.ingredientes.map((f) => f.precioKgTalCual)).toEqual([1900, 2800]);

    // Sin precio de referencia, el de finca no compra concentrado: la fila comprada queda sin precio y el LP la
    // excluye con su propio motivo, que es el comportamiento viejo.
    const sinReferencia = prepararCandidatos({ items, precios: {}, especie: "gallina", precioFincaKg: 400 });
    expect(sinReferencia.ingredientes.map((f) => f.precioKgTalCual)).toEqual([400, 0]);
  });
});

describe("la densidad de lo consumido se pesa en kilos, no en filas", () => {
  /**
   * Fixture determinístico: dos ingredientes con %MS y EM puestos por la prueba, consumidos 10 kg y 30 kg.
   * A: 10 kg al 50 % de MS → 5 kg secos, a 2000 kcal/kg MS → 10 000 kcal.
   * B: 30 kg al 100 % de MS → 30 kg secos, a 4000 kcal/kg MS → 120 000 kcal.
   * Mezcla: 40 kg tal cual con 35 kg de MS → 87.5 % de MS; (10 000 + 120 000) ÷ 35 = 3714.2857142857 kcal/kg MS.
   */
  const IG_A = "IG-900";
  const IG_B = "IG-901";
  const items = [
    fila({ id: IG_A, name: "Ingrediente A", dryMatterPct: 50, energyKcalKgDm: 2000 }),
    fila({ id: IG_B, name: "Ingrediente B", dryMatterPct: 100, energyKcalKgDm: 4000 }),
  ];
  let desde = "";
  let hasta = "";

  beforeAll(async () => {
    // Fecha histórica fija: `feed_movements` de hoy tiene consumos de otras suites y contaminaría el promedio.
    desde = "2019-05-01";
    hasta = "2019-05-31";
    for (const [ig, cantidad] of [[IG_A, "10"], [IG_B, "30"]] as const) {
      const [feed] = await db.insert(feedInventory).values({
        name: `Fixture ${ig} ${suffix}`, category: "Concentrado", feedType: "Otro", unit: "kg",
        currentStock: "100", costPerUnit: "1000", standardCatalogId: ig,
      }).returning();
      creados.feeds.push(feed.id);
      await db.insert(feedMovements).values({
        feedId: feed.id, quantity: cantidad, isEntry: false, movementType: "consumo_manual",
        autoGenerated: false, species: "gallina", date: hasta,
      });
    }
  }, 120_000);

  it("promedia por materia seca y no por peso comprado", async () => {
    const r = await densidadDeLoConsumido({ desde, hasta, items, especie: "gallina" });
    expect(r.motivo, r.motivo ?? "—").toBeNull();
    expect(r.densidad!.materiaSecaPct).toBeCloseTo(87.5, 6);
    expect(r.densidad!.energiaKcalKgDm).toBeCloseTo(3714.2857142857, 6);
    // 40 kg comprados, 35 kg secos: si el promedio fuera por peso tal cual, la energía saldría 3250.
    expect(r.densidad!.energiaKcalKgDm).toBeGreaterThan(3000);
  });

  it("un consumo sin vínculo al maestro anula la afirmación, no se ignora en silencio", async () => {
    const [huerfano] = await db.insert(feedInventory).values({
      name: `Fixture huérfano ${suffix}`, category: "Concentrado", feedType: "Otro", unit: "kg",
      currentStock: "10", costPerUnit: "1000",
    }).returning();
    creados.feeds.push(huerfano.id);
    await db.insert(feedMovements).values({
      feedId: huerfano.id, quantity: "5", isEntry: false, movementType: "consumo_manual",
      autoGenerated: false, species: "gallina", date: hasta,
    });
    const r = await densidadDeLoConsumido({ desde, hasta, items, especie: "gallina" });
    // No se puede afirmar la dieta de referencia si parte de lo comido no está curado: mejor «—» que un número mentiroso.
    expect(r.densidad).toBeNull();
    expect(r.motivo).toContain("no traen %MS o energía");
  });
});

describe("la calculadora arma la ración con la BD real", () => {
  /**
   * Embudo re-medido en `gallinero_ci` tras la tanda de energía por familia del 27-dic-2026
   * (`TANDAS.energia`, 13 filas con cita): 126 filas del maestro → 39 candidatas (alimento, no bloqueadas,
   * compatibles con gallina, con %MS/proteína/energía/calcio) → solo 2 con precio real de bodega. Eran 27
   * candidatas: +12 son exactamente las filas curadas que ya tenían los otros tres nutrientes y les faltaba
   * energía (IG-099 no subió porque sigue sin calcio, tal como lo avisaba su propia cláusula). El salto que
   * sigue haciendo infeasible la mezcla sin precio declarado no es el nutricional, es el de 39 → 2: no falta
   * algoritmo, falta precio de bodega.
   */
  let sinPrecio: Awaited<ReturnType<typeof calcularRacion>>;
  let noAlimento: string[] = [];
  beforeAll(async () => {
    sinPrecio = await calcularRacion({ especie: "gallina", stageKey: "gallina_postura", sinReferencia: true });
    const crudas = await controlDb.select({ id: feedMasterItems.id, rol: feedMasterItems.rowRole })
      .from(feedMasterItems).where(and(eq(feedMasterItems.status, "published"), ne(feedMasterItems.rowRole, "alimento")));
    noAlimento = crudas.map((f) => f.id);
  }, 180_000);

  it("las 126 filas se reparten entre candidatas y descartes, sin que se pierda ninguna", () => {
    expect(sinPrecio.filasMaestro).toBe(126);
    expect(sinPrecio.descartes.length + sinPrecio.filasFormulables).toBe(126);
    expect(sinPrecio.filasFormulables).toBe(39);
    expect(sinPrecio.filasConPrecioDeBodega).toBe(2);
    // Cada descarte tiene que ser legible: «no entra» sin razón no sirve para curar la fila.
    for (const d of sinPrecio.descartes) expect(d.motivo.trim().length).toBeGreaterThan(3);
    // Las filas que el maestro no ofrece como alimento (1 referencia + 8 condición) están todas en descartes:
    // verificadas contra `feed_master_items`, no contra la lista que yo mismo escribí en el test.
    expect(noAlimento).toHaveLength(9);
    for (const ig of noAlimento) {
      expect(sinPrecio.descartes.some((d) => d.ig === ig && d.motivo.length > 3), `${ig} descartada`).toBe(true);
    }
  });

  it("toma la etapa declarada y su ingesta por defecto, no un número inventado", () => {
    expect(sinPrecio.etapa).toEqual({
      stageKey: "gallina_postura", stageLabel: expect.any(String), source: "FEDNA / ISA Brown Guide",
    });
    // `dailyIntakeMinG` 105 y `dailyIntakeMaxG` 145 del JSON → punto medio 125 g/ave/día.
    expect(sinPrecio.consumoDiarioGTalCual).toBe(125);
    expect(sinPrecio.frescoMaxPct).toBe(20);
    expect(sinPrecio.ingesta?.dentro).toBe(true);
    expect(sinPrecio.ingesta?.texto).toContain("105–145");
  });

  it("sin precio de bodega no formula: dice que no existe combinación y nombra las métricas", () => {
    expect(sinPrecio.formulacion.estado).toBe("infeasible");
    expect(sinPrecio.formulacion.perfil).toBeNull();
    expect(sinPrecio.formulacion.motivo).toContain("No existe combinación de las 2 filas candidatas");
    for (const metrica of ["proteína", "energía", "calcio"]) {
      expect(sinPrecio.formulacion.motivo).toContain(metrica);
    }
    // El faltante queda en cifras: 37 de las 39 candidatas no tienen precio (39 − 2 de bodega). Esa lista es la
    // de quehacer comercial, no nutricional, y subió con la tanda porque las filas nuevas ya son candidatas.
    expect(sinPrecio.formulacion.excluidas.filter((e) => e.motivo.includes("precio"))).toHaveLength(37);
  });

  it("con un precio de referencia declarado, la mezcla sale y el supuesto queda escrito", async () => {
    const r = await calcularRacion({
      especie: "gallina", stageKey: "gallina_postura", sinReferencia: true, precioReferenciaKg: 2800,
    });
    expect(r.formulacion.estado, `motivo: ${r.formulacion.motivo ?? "—"}`).toBe("optimada");
    const perfil = r.formulacion.perfil!;
    expect(perfil.proteinaDmPct).toBeGreaterThanOrEqual(17.5 - 1e-6);
    expect(perfil.proteinaDmPct).toBeLessThanOrEqual(21.5 + 1e-6);
    expect(perfil.energiaKcalKgDm).toBeGreaterThanOrEqual(2850 - 1e-6);
    expect(perfil.calcioDmPct).toBeGreaterThanOrEqual(3.6 - 1e-6);
    expect(perfil.frescoPctTalCual).toBeLessThanOrEqual(20 + 1e-6);
    expect(r.formulacion.lineas.length).toBeGreaterThan(1);
    expect((r.formulacion.gramosPorAnimal ?? []).reduce((sum, g) => sum + g.gramosTalCual, 0)).toBeCloseTo(125, 3);
    // El costo no es de compra: 37 filas se valoraron con el número del usuario y eso tiene que decirse.
    expect(r.filasConPrecioIndicado).toBe(37);
    expect(r.formulacion.supuestos.join(" ")).toContain("no una cifra de compra");
    expect(r.formulacion.supuestos.join(" ")).toContain("2.800");
    // Fósforo: la etapa exige mínimo y hay filas candidatas sin el dato, así que la restricción se certifica
    // por abajo (cota pesimista) mientras el perfil se queda sin afirmar. Omitirla no era una opción.
    const fosforo = r.formulacion.restricciones.find((x) => x.metrica === "fósforo disponible");
    expect(fosforo?.min).toBe(0.4);
    expect(fosforo?.max).toBeNull();
    expect(fosforo!.obtenido!).toBeGreaterThanOrEqual(0.4 - 1e-6);
    expect(perfil.fosforoDisponibleDmPct).toBeNull();
    // Fibra: gallina_postura la topa en 7,5 % de la MS y las filas sin fibra quedan fuera del LP, no dentro.
    const fibra = r.formulacion.restricciones.find((x) => x.metrica === "fibra");
    expect(fibra?.max).toBe(7.5);
    expect(perfil.fibraDmPct).not.toBeNull();
    expect(perfil.fibraDmPct!).toBeLessThanOrEqual(7.5 + 1e-6);
  });

  it("una cantidad fuera de la ventana de la etapa se señala, aunque el LP sea factible", async () => {
    const exceso = await calcularRacion({
      especie: "gallina", stageKey: "gallina_postura", consumoDiarioGTalCual: 400, sinReferencia: true,
      precioReferenciaKg: 2800,
    });
    expect(exceso.formulacion.estado).toBe("optimada");
    expect(exceso.ingesta?.dentro).toBe(false);
    expect(exceso.ingesta?.texto).toContain("fuera de la ventana");
    expect(exceso.ingesta?.texto).toContain("400 g/día");
  });

  it("sin referencia medida no devuelve una conversión inventada: muestra el motivo", () => {
    // `gallina` no tiene lotes de engorde en el enum de especies: el bloque cárnico ni se intenta.
    expect(sinPrecio.conversion.carne).toBeNull();
    expect(sinPrecio.conversion.huevo).not.toBeNull();
    expect(sinPrecio.conversion.huevo!.estimada).toBeNull();
    expect(sinPrecio.conversion.huevo!.costoKiloProducto).toBeNull();
    // Acá la falta previa es la ración: sin mezcla no hay nada que convertir, y eso se dice antes que lo otro.
    expect(sinPrecio.conversion.huevo!.motivo).toBe("no hay ración formulada que convertir");
  });

  it("la etapa de engorde no ofrece bloque de huevo y declara su referencia cárnica", async () => {
    const pollo = await calcularRacion({ especie: "pollo", stageKey: "pollo_engorde", precioReferenciaKg: 2800 });
    expect(pollo.formulacion.estado).toBe("optimada");
    expect(pollo.etapa?.stageKey).toBe("pollo_engorde");
    expect(pollo.conversion.huevo).toBeNull();
    const carne = pollo.conversion.carne;
    expect(carne).not.toBeNull();
    // invariantes del bloque, con o sin medición en la BD: si hay cifra es auditable, si no la hay hay motivo.
    if (carne!.estimada) {
      expect(carne!.referencia!.fuente.length).toBeGreaterThan(5);
      expect(carne!.estimada.formula).toContain("×");
      expect(carne!.estimada.fcrEstimada).toBeGreaterThan(0);
      expect(carne!.costoKiloProducto).not.toBeNull();
    } else {
      // Con ración formulada y sin lote medido, el motivo tiene que ser la falta de medición —no la ración.
      expect(carne!.motivo).toContain("lote de engorde");
      expect(carne!.costoKiloProducto).toBeNull();
      expect(carne!.gramosDiaEquivalente).toBeNull();
    }
    // `pollo_engorde` en el JSON: 115–220 g/día → punto medio 168 g, dentro de la ventana por construcción.
    expect(pollo.consumoDiarioGTalCual).toBe(168);
    expect(pollo.ingesta?.texto).toContain("115–220");
  });
});

describe("conejo y cuy quedan formulables desde que el maestro abre el fosfato dicálcico", () => {
  /**
   * Medido en `gallinero_ci`: la barrera de estas cuatro etapas NO es la energía. Antes de la tanda, inyectar
   * una EM simulada en las filas de forraje sin energía las dejaba `infeasible` (el resultado no cambiaba entre
   * EM 1500 y 2500); abrir únicamente la lista de especies de IG-117 —sin tocar un solo número— las pasaba a
   * `optimada`. El hueco era mineral: antes de ese cambio la mejor fila de calcio llegaba a 0,44 % de la MS
   * contra un mínimo exigido de 0,70-0,85 %, y la de fósforo disponible a 0,41 % contra 0,42 %.
   *
   * La tanda de energía por familia del 27-dic lo confirma con dato real en vez de simulación: nueve filas
   * compatibles con mamíferos pequeños ganaron energía aviar publicada y el embudo pasó de 17 a 26 candidatas; las
   * cuatro etapas siguen `optimada` y el fosfato dicálcico compró menos (bajó del tope exacto de 3 % a 1,81-2,28 %)
   * porque el forraje curado ya aporta parte del mineral. O sea que la energía dejó de ser falta en esas familias
   * sin que eso moviera la estructura de la mezcla.
   *
   * Queda abierto curar más filas de esta columna, no se hizo más acá: el ruling A-9
   * (`docs/plan-formulador-dietas-a-rulings.md`) la declara AMEn de gallo, y por eso salieron de la tanda
   * IG-061 y IG-069, cuya única cifra publicada era DE/MEn de cerdo. Siguen 48 filas compatibles con
   * conejo/cuy sin energía.
   */
  const ETAPAS = [
    { stageKey: "conejo_gazapo", especie: "conejo" },
    { stageKey: "conejo_engorde", especie: "conejo" },
    { stageKey: "cuy_cria", especie: "cuy" },
    { stageKey: "cuy_engorde", especie: "cuy" },
  ] as const;
  const raciones: Record<string, Awaited<ReturnType<typeof calcularRacion>>> = {};

  beforeAll(async () => {
    for (const e of ETAPAS) {
      // Precio de referencia declarado: ninguna de estas filas tiene bodega, y sin precio el LP excluye todo.
      raciones[e.stageKey] = await calcularRacion({
        especie: e.especie, stageKey: e.stageKey, sinReferencia: true, precioReferenciaKg: 1000,
      });
    }
  }, 180_000);

  it("las cuatro etapas optiman y el fosfato dicálcico sigue entrando, ahora por debajo de su tope", () => {
    for (const e of ETAPAS) {
      const r = raciones[e.stageKey];
      // Sin etapa resuelta el LP se formula con mínimos de 0 y «optimada» no diría nada: se exige la etapa.
      expect(r.etapa?.stageKey, `etapa no resuelta para ${e.stageKey}`).toBe(e.stageKey);
      // Embudo medido tras la tanda de energía: 126 filas del maestro → 26 candidatas para mamíferos menores
      // (vs. 27 antes de la tanda y 39 de gallina). La diferencia entre ambas columnas es de especie declarada
      // en la fila, no de nutrientes: 9 de las 13 filas curadas son compatibles con conejo o cuy.
      expect(r.filasFormulables).toBe(26);
      expect(r.formulacion.estado, `motivo: ${r.formulacion.motivo ?? "—"}`).toBe("optimada");
      const dcp = r.formulacion.lineas.find((l) => l.ig === "IG-117");
      expect(dcp, "IG-117 ausente de la mezcla").toBeDefined();
      // Medido 27-dic: 1,81 % (conejo_gazapo), 2,02 % (conejo_engorde), 2,28 % (cuy_cria), 1,93 % (cuy_engorde).
      // Antes de la tanda clavaba los 3 % exactos en las cuatro etapas: el forraje curado ya trae calcio y
      // fósforo, así que el fosfato comprado dejó de ser la única salida mineral. Que siga por debajo del tope y
      // no en cero es el punto —si una curaduría futura lo sacara de la mezcla, esta prueba lo ve.
      expect(dcp!.fraccionMateriaSecaPct, `${e.stageKey} fuera de la ventana medida`).toBeGreaterThan(1.5);
      expect(dcp!.fraccionMateriaSecaPct, `${e.stageKey} volvió a clavar el tope`).toBeLessThan(3);
      // El techo sigue declarado como restricción del LP aunque ya no esté activo: es la cota de la fila.
      expect(r.formulacion.restricciones.find((x) => x.metrica === "tope de IG-117")?.max).toBe(3);
      for (const metrica of ["calcio", "fósforo disponible"]) {
        const x = r.formulacion.restricciones.find((y) => y.metrica === metrica)!;
        expect(x.obtenido, `${e.stageKey} · ${metrica} sin certificar`).not.toBeNull();
        expect(x.obtenido!).toBeGreaterThanOrEqual(x.min! - 1e-6);
        if (x.max !== null) expect(x.obtenido!).toBeLessThanOrEqual(x.max + 1e-6);
      }
      // Fósforo disponible: hay filas candidatas sin el dato, así que la cota se certifica por abajo y el
      // perfil no se afirma. Es el mismo contrato que la gallina, no una concesión a las nuevas especies.
      expect(r.formulacion.perfil!.fosforoDisponibleDmPct).toBeNull();
    }
  });

  it("la autorización viene de la fila curada, no del respaldo de código", async () => {
    const [fila] = await controlDb.select({ especies: feedMasterItems.targetSpeciesJson })
      .from(feedMasterItems).where(eq(feedMasterItems.id, "IG-117"));
    const aves = (fila.especies as StandardFeedItem["targetSpecies"]).filter(
      (s) => s !== "conejo" && s !== "cuy");
    expect(aves.length).toBeGreaterThan(0);

    const maestro = (await getFeedMasterSnapshot()).items;
    for (const especie of ["conejo", "cuy"] as const) {
      // Con el maestro tal como está, la fila es candidata: no aparece en descartes.
      const curado = prepararCandidatos({ items: maestro, precios: {}, especie });
      expect(curado.descartes.some((d) => d.ig === "IG-117"), `IG-117 descartada para ${especie}`).toBe(false);

      // Rollback simulado de la etiqueta: la misma fila, solo con las aves que traía el nombre comercial. Si
      // este descarte desaparece, la factibilidad dejó de depender de la curación y hay que re-escribir la tanda.
      const sinCurar = maestro.map((i) => (i.id === "IG-117" ? { ...i, targetSpecies: aves } : i));
      const viejo = prepararCandidatos({ items: sinCurar, precios: {}, especie });
      const descarte = viejo.descartes.find((d) => d.ig === "IG-117");
      expect(descarte, `IG-117 coló sin la etiqueta de especies`).toBeDefined();
      expect(descarte!.motivo).toContain("no aplica a");
    }
  });
});

describe("el bloque de conversión se arma con la referencia o se niega", () => {
  const perfil: PerfilRacion = {
    materiaSecaPct: 85, proteinaDmPct: 18, energiaKcalKgDm: 2900, calcioDmPct: 1,
    fosforoDisponibleDmPct: null, fibraDmPct: null, lisinaDmPct: null, metCistinaDmPct: null,
    frescoPctTalCual: 10, costoKgMateriaSeca: 3294.1176470588, costoKgTalCual: 2800,
  };

  it("con referencia medida: FCR escalado, costo del kilo de producto e ingesta equivalente", () => {
    const b = bloqueDesdeReferencia({
      perfil, consumoDiarioGTalCual: 120, motivoSinReferencia: "no hay lote",
      referencia: {
        fcr: 2.35, densidad: { energiaKcalKgDm: 3000, materiaSecaPct: 88 },
        fuente: "lote L-1 (2026-11-01 → 2026-12-26): 210 kg de alimento / 89.36 kg ganados",
        motivoSinDensidad: null,
      },
    });
    expect(b.motivo).toBeNull();
    // Referencia 3000×0.88 = 2640 kcal/kg tal cual; ración 2900×0.85 = 2465 → factor 2640÷2465.
    expect(b.estimada!.factor).toBeCloseTo(1.0709939148, 9);
    expect(b.estimada!.fcrEstimada).toBeCloseTo(2.5168357, 6);
    // 2.5168357 kg de alimento × $2800/kg = $7047.14 por kilo de peso vivo.
    expect(b.costoKiloProducto).toBeCloseTo(7047.14, 2);
    // 120 g de la dieta de referencia equivalen a 128.5192698 g de la ración propuesta (misma energía).
    expect(b.gramosDiaEquivalente).toBeCloseTo(128.5192698, 6);
    expect(b.referencia!.fuente).toContain("lote L-1");
  });

  it("cada falta de referencia devuelve su motivo y conserva lo que sí se midió", () => {
    const sinLote = bloqueDesdeReferencia({
      perfil, consumoDiarioGTalCual: 120, motivoSinReferencia: "no hay lote medido", referencia: null,
    });
    expect(sinLote.estimada).toBeNull();
    expect(sinLote.motivo).toBe("no hay lote medido");

    const sinRacion = bloqueDesdeReferencia({
      perfil: null, consumoDiarioGTalCual: 120, motivoSinReferencia: "no hay lote",
      referencia: { fcr: 2.35, densidad: { energiaKcalKgDm: 3000, materiaSecaPct: 88 }, fuente: "lote", motivoSinDensidad: null },
    });
    expect(sinRacion.motivo).toBe("no hay ración formulada que convertir");

    const sinDiet = bloqueDesdeReferencia({
      perfil, consumoDiarioGTalCual: 120, motivoSinReferencia: "no hay lote",
      referencia: {
        fcr: 2.35, densidad: null, fuente: "lote L-2",
        motivoSinDensidad: "3 ingrediente(s) consumido(s) no traen %MS o energía curada en el maestro (IG-010, IG-011, IG-012)",
      },
    });
    expect(sinDiet.estimada).toBeNull();
    expect(sinDiet.costoKiloProducto).toBeNull();
    // El FCR medido sí se muestra aunque no se pueda escalar: es un dato de la granja, perdido sería peor.
    expect(sinDiet.referencia!.fcr).toBe(2.35);
    expect(sinDiet.motivo).toContain("no traen %MS o energía");
  });
});

describe("la ración se ancla a la energía, no al peso de la etiqueta", () => {
  /**
   * El programador lineal garantiza concentraciones por kilo de materia seca; la cantidad que se pesa es otra
   * decisión. Antes de esta tanda, `calcularRacion` anclaba el peso total a la ventana de ingesta de la etapa
   * —una ventana medida para dieta concentrada— de modo que cada punto de forraje (16 %MS la remolacha, 18 %MS
   * la morera) quitaba energía de la ración sin cambiar los gramos reportados. Medido en producción el
   * 28-dic-2026: con 20 % de remolacha, 125 g llevaban 319 kcal en vez de 381 (−16,3 %) y el costo bajaba
   * −17,5 %: el descuento era, peso a peso, la factura de alimentar menos.
   */
  let sinForraje: Awaited<ReturnType<typeof calcularRacion>>;
  let conForraje: Awaited<ReturnType<typeof calcularRacion>>;
  let sinAgua: Awaited<ReturnType<typeof calcularRacion>>;

  beforeAll(async () => {
    sinForraje = await calcularRacion({
      especie: "gallina", stageKey: "gallina_postura", frescoMaxPct: 0, precioReferenciaKg: 2800,
      sinReferencia: true,
    });
    conForraje = await calcularRacion({
      especie: "gallina", stageKey: "gallina_postura", frescoMaxPct: 20, precioReferenciaKg: 2800,
      precioFincaKg: 200, sinReferencia: true,
    });
    // Sin tope declarado y sin precio de finca: el forraje se valora como comprado y no entra.
    sinAgua = await calcularRacion({
      especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800, sinReferencia: true,
    });
  }, 180_000);

  it("la mezcla de prueba sí trae forraje, si no, este bloque no estaría probando nada", () => {
    expect(sinForraje.formulacion.estado, `ancla infeasible: ${sinForraje.formulacion.motivo}`).toBe("optimada");
    expect(conForraje.formulacion.estado, `ración infeasible: ${conForraje.formulacion.motivo}`).toBe("optimada");
    expect(conForraje.formulacion.perfil!.frescoPctTalCual).toBeGreaterThan(0);
    expect(sinForraje.formulacion.perfil!.frescoPctTalCual).toBe(0);
    expect(sinAgua.formulacion.perfil!.frescoPctTalCual).toBe(0);
  });

  it("lo declarado y lo que hay que echar son cifras distintas cuando la mezcla trae agua", () => {
    expect(conForraje.consumoDeclaradoGTalCual).toBe(125);
    expect(conForraje.consumoDiarioGTalCual).toBeGreaterThan(conForraje.consumoDeclaradoGTalCual);
    // Medido 28-dic en CI con morera al 20 %: 142 g. El número exacto mueve la curación del maestro, así que se
    // fija el orden de magnitud y la invariante, no la cifra.
    expect(conForraje.consumoDiarioGTalCual).toBeLessThan(175);
  });

  it("los gramos por ave reparten la ración compensada, no la ventana de la etapa", () => {
    const suma = (conForraje.formulacion.gramosPorAnimal ?? []).reduce((s, g) => s + g.gramosTalCual, 0);
    expect(suma).toBeCloseTo(conForraje.consumoDiarioGTalCual, 3);
  });

  it("la energía diaria de la ración compensada es la de la mezcla sin forraje", () => {
    const densidad = (p: PerfilRacion) => kcalPorKilogramoTalCual(p) / 1000; // kcal por gramo tal cual
    const antes = densidad(sinForraje.formulacion.perfil!) * sinForraje.consumoDiarioGTalCual;
    const despues = densidad(conForraje.formulacion.perfil!) * conForraje.consumoDiarioGTalCual;

    /**
     * El residuo máximo posible es medio gramo: `consumo` se reporta en gramos enteros porque nadie pesa
     * 141,6 g en el balde. Afirmar igualdad exacta sería afirmar un número que la pantalla no muestra; la
     * cota es `0,5 g × densidad`, y aquí eso es ~1,3 kcal sobre 381.
     */
    expect(Math.abs(despues - antes)).toBeLessThanOrEqual(densidad(conForraje.formulacion.perfil!) * 0.5 + 1e-9);
    expect(Math.abs(despues - antes) / antes).toBeLessThan(0.01);

    // La fuga que se cerró: los 125 g de la ventana, servidos sobre la mezcla con agua, alimentaban menos.
    const sinCompensar = densidad(conForraje.formulacion.perfil!) * conForraje.consumoDeclaradoGTalCual;
    expect((antes - sinCompensar) / antes).toBeGreaterThan(0.05);
  });

  it("la ventana de la etapa se mide contra los gramos que hay que echar", () => {
    expect(conForraje.ingesta?.texto).toContain(`${Math.round(conForraje.consumoDiarioGTalCual)} g/día`);
    expect(conForraje.ingesta?.texto).not.toContain("125 g/día");
    // La recompensa por el agua es real: 142 g sigue dentro de 105–145, pero ya no es un margen invisible.
    expect(conForraje.ingesta?.dentro).toBe(conForraje.consumoDiarioGTalCual <= 145 + 1e-6);
  });

  it("cuando la ración compensada no cabe en el comedero, el texto nombra el comedero y manda bajar el porcentaje", async () => {
    /**
     * Las ramas de texto del ancla dependen de cuánto agua traiga hoy el maestro curado, así que ningún caso de
     * este bloque puede afirmarlas. Acá la ventana se achica a propósito —el tope pasa de 145 g a 112 g y se
     * declaran 108 g, que SÍ caben— de modo que la única forma de salir de la ventana es la compensación. Si
     * esta prueba pasa sin decir «comedero», la salida honesta que el productor necesita se cayó del motor.
     */
    const confirmados: Record<string, string> = Object.fromEntries(
      NUTRITION_SETTINGS
        .filter((s) => s.definition.key.startsWith("nutrition.gallina_postura."))
        .map((s) => [s.definition.key, s.value]),
    );
    confirmados["nutrition.gallina_postura.dailyIntakeMaxG"] = "112";

    const r = await calcularRacion({
      especie: "gallina", stageKey: "gallina_postura", consumoDiarioGTalCual: 108, frescoMaxPct: 40,
      precioReferenciaKg: 2800, precioFincaKg: 200, sinReferencia: true,
      fuentes: { precios: {}, valoresConfirmados: confirmados },
    });

    expect(r.etapa?.source, "la ventana no se está tomando de la configuración").toBe("Configuración de la granja");
    expect(r.formulacion.estado, `infeasible: ${r.formulacion.motivo}`).toBe("optimada");
    expect(r.formulacion.perfil!.frescoPctTalCual).toBeGreaterThan(0);
    // Lo declarado está adentro: si esto falla, la salida la provocó el input, no el agua.
    expect(r.consumoDeclaradoGTalCual).toBe(108);
    expect(r.consumoDiarioGTalCual).toBeGreaterThan(112);

    expect(r.ingesta!.dentro).toBe(false);
    expect(r.ingesta!.texto).toContain("está fuera de la ventana");
    expect(r.ingesta!.texto).toContain("112");
    const supuestos = r.formulacion.supuestos.join(" ");
    expect(supuestos).toContain("comedero");
    expect(supuestos).toContain(`${r.consumoDiarioGTalCual} g por ave`);
    expect(supuestos).toContain("112 g");
    // La salida reportada es la que se necesita, no la que cabe: recortar a 112 rompería la paridad de energía.
    expect(r.consumoDiarioGTalCual).not.toBe(112);
  });

  it("cuando la mezcla no trae agua, la compensación es identidad", () => {
    for (const r of [sinForraje, sinAgua]) {
      expect(r.consumoDiarioGTalCual).toBe(r.consumoDeclaradoGTalCual);
      expect(r.materiaSecaDiaG).toBeCloseTo(r.consumoDiarioGTalCual * r.formulacion.perfil!.materiaSecaPct / 100, 6);
    }
    expect(sinForraje.ingesta?.texto).toContain("125 g/día");
  });

  it("lo que se agrega es agua, no alimento: la materia seca del día casi no se mueve", () => {
    /**
     * La garantía que le importa al productor: compensar los gramos no es "dar de comer más balanceado". Si la
     * ración pasa de 125 a 142 g, los 142 deben seguir trayendo la misma materia seca y la misma energía que
     * los 125 de la mezcla concentrada. Medido en CI el 28-dic: 115,5 g de MS sin forraje contra 115,1 g con
     * 20 % de forraje —el 0,4 % de diferencia es redondeo a gramo entero y un intercambio de filas, no comida
     * extra—. Sin esta invariante, "compensar" habría sido simplemente inflar la ración.
     */
    const msAntes = sinForraje.materiaSecaDiaG!;
    const msDespues = conForraje.materiaSecaDiaG!;
    expect(conForraje.consumoDiarioGTalCual / conForraje.consumoDeclaradoGTalCual).toBeGreaterThan(1.05);
    expect(msDespues / msAntes).toBeGreaterThan(0.98);
    expect(msDespues / msAntes).toBeLessThan(1.02);
  });

  it("la conversión estimada se ancla a lo declarado: pasarle gramos ya compensados duplicaría el agua", () => {
    // `escalarConversion` compara densidades; `gramosDiaEquivalente` escala una ingesta REAL medida en el lote.
    // Si esa ingesta ya trajera la compensación, el forraje se contaría dos veces en la misma cifra.
    const referencia: ReferenciaRap = {
      fcr: 2.4, densidad: { energiaKcalKgDm: 3000, materiaSecaPct: 88 },
      fuente: "lote sintético", motivoSinDensidad: null,
    };
    const p = conForraje.formulacion.perfil!;
    const esperado = conForraje.consumoDeclaradoGTalCual
      * (kcalPorKilogramoTalCual(referencia.densidad!) / kcalPorKilogramoTalCual(p));
    const desdeDeclarado = bloqueDesdeReferencia({
      referencia, perfil: p, consumoDiarioGTalCual: conForraje.consumoDeclaradoGTalCual, motivoSinReferencia: "",
    });
    expect(desdeDeclarado.gramosDiaEquivalente).toBeCloseTo(esperado, 6);

    // Y la prueba de que la elección importa: con los gramos compensados el número otro sería.
    const desdeCompensado = bloqueDesdeReferencia({
      referencia, perfil: p, consumoDiarioGTalCual: conForraje.consumoDiarioGTalCual, motivoSinReferencia: "",
    });
    expect(desdeCompensado.gramosDiaEquivalente).not.toBeCloseTo(esperado, 6);
  });

  it("cada fila de la mezcla trae su materia seca para poder pesar en seco y en húmedo", () => {
    for (const l of conForraje.formulacion.lineas) {
      expect(l.materiaSecaPct, `${l.ig} sin %MS`).toBeGreaterThan(0);
      expect(l.materiaSecaPct).toBeLessThanOrEqual(100);
    }
    const seco = conForraje.formulacion.lineas.reduce((s, l) => {
      const g = conForraje.formulacion.gramosPorAnimal!.find((x) => x.ig === l.ig)!.gramosTalCual;
      return s + (g * l.materiaSecaPct) / 100;
    }, 0);
    expect(seco).toBeCloseTo(conForraje.materiaSecaDiaG!, 4);
  });
});
