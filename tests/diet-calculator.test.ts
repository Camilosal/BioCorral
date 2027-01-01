// tests/diet-calculator.test.ts
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "node:crypto";
import { and, eq, inArray, ne } from "drizzle-orm";
import { db, pool } from "@/db";
import { runPendingMigrations } from "@/db/migrate-prod";
import { controlDb } from "@/db/control";
import { farms, feedInventory, feedMasterItems, feedMovements } from "@/db/schema";
import { getFeedMasterSnapshot } from "@/lib/feeding/feed-master-repository";
import { leerDespensa, type FilaDespensa } from "@/lib/feeding/ficha-repository";
import { NUTRITION_SETTINGS, NUTRITION_STAGES } from "@/lib/configuration/nutrition-master";
import type { StandardFeedItem } from "@/lib/feeding/standard-feed-catalog";
import type { PerfilRacion } from "@/lib/feeding/diet-formulator";
import {
  bloqueDesdeReferencia, calcularRacion, densidadDeLoConsumido, prepararCandidatos,
  type ReferenciaRap,
} from "@/lib/feeding/diet-calculator";
import { kcalPorKilogramoTalCual } from "@/lib/feeding/diet-conversion";
import { costoPorKgDeProducto } from "@/lib/feeding/costo-producto";

const suffix = Math.random().toString(36).slice(2, 8);
const creados = { feeds: [] as string[], farmId: "" };

beforeAll(async () => {
  await runPendingMigrations(pool);
});

afterAll(async () => {
  if (creados.feeds.length) {
    await db.delete(feedMovements).where(inArray(feedMovements.feedId, creados.feeds));
    await db.delete(feedInventory).where(inArray(feedInventory.id, creados.feeds));
  }
  if (creados.farmId) await db.delete(farms).where(eq(farms.id, creados.farmId));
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

/** Perfil completo: sin los cuatro números que deciden la mezcla, la fila se descarta antes del LP. */
const PERFIL = {
  dryMatterPct: 88, crudeProteinDmPct: 20, energyKcalKgDm: 2900, calciumDmPct: 0.4,
  availablePhosphorusDmPct: 0.65, crudeFiberDmPct: 5, lysineDigDmPct: 2.5, metCysDigDmPct: 0.7,
};

/**
 * Saco de la despensa escrito a mano. Desde la fusión, el precio de bodega y los nutrientes viven en la fila de
 * `feed_inventory` y no en el maestro: una prueba que necesita «fila con precio de bodega» tiene que escribir el
 * saco, que es justamente el contrato que se fija acá.
 */
const saco = (p: Partial<FilaDespensa> & { clave: string; nombre: string }): FilaDespensa => ({
  ig: null, categoria: "Concentrado", perfil: PERFIL, maximoInclusionPct: null, precioKgTalCual: null,
  escala: "ms", proteinaConvertida: false, especies: [], bloqueada: false, procedencia: null, ...p,
});

describe("qué filas deja entrar la calculadora", () => {
  it("descarta por rol, sanidad, especie y nutrientes faltantes —y lo dice—", () => {
    const { ingredientes, descartes } = prepararCandidatos({
      especie: "gallina", despensa: [],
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
      especie: "gallina", despensa: [],
      items: [fila({ id: "IG-FIB", name: "Afrecho", crudeFiberDmPct: null, availablePhosphorusDmPct: null })],
    });
    expect(ingredientes[0].fibraDmPct).toBeNull();
    expect(ingredientes[0].fosforoDisponibleDmPct).toBeNull();
  });

  /**
   * El camino del código, probado sobre una fila sintética: la misma fila, con los mismos demás campos, pasa de
   * «descartada por falta de energía» a ingrediente del LP solo porque se llenó la celda. Cuántas filas reales
   * del maestro tiene energía se mide en la base (dump canónico y su round-trip), no copiándolas acá.
   */
  it("la energía curada convierte el descarte en ingrediente, sin tocar lo demás", () => {
    const antes = fila({ id: "IG-ENER", name: "Concentrado", energyKcalKgDm: null, dryMatterPct: 25 });
    const sinEnergia = prepararCandidatos({ items: [antes], despensa: [], especie: "gallina" });
    expect(sinEnergia.descartes.map((d) => d.ig)).toEqual(["IG-ENER"]);
    expect(sinEnergia.descartes[0].motivo).toContain("energía");

    const despues = prepararCandidatos({
      items: [{ ...antes, energyKcalKgDm: 2900 }],
      despensa: [],
      especie: "gallina",
    });
    expect(despues.descartes).toEqual([]);
    expect(despues.ingredientes[0].energiaKcalKgDm).toBe(2900);
    // El %MS sigue siendo lo que convierte la ración a tal cual: llenar la energía no lo tocó.
    expect(despues.ingredientes[0].materiaSecaPct).toBe(25);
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

    const soloReferencia = prepararCandidatos({ items, despensa: [], especie: "gallina", precioReferenciaKg: 2800 });
    expect(soloReferencia.ingredientes.map((f) => f.precioKgTalCual)).toEqual([2800, 2800]);

    const conFinca = prepararCandidatos({
      items, despensa: [], especie: "gallina", precioReferenciaKg: 2800, precioFincaKg: 400,
    });
    expect(conFinca.ingredientes.map((f) => f.precioKgTalCual)).toEqual([400, 2800]);

    // La bodega manda: el precio declarado es el último recurso, no una corrección de lo registrado. Y el saco
    // registrado eclipsa a su clase: la fila que entra es la del productor, con su nombre.
    const conBodega = prepararCandidatos({
      items, especie: "gallina", precioReferenciaKg: 2800, precioFincaKg: 400,
      despensa: [saco({
        clave: "saco-morera", ig: "IG-FRESCO", nombre: "Morera del patio", categoria: "En Fresco",
        perfil: { ...PERFIL, dryMatterPct: 25 }, precioKgTalCual: 1900,
      })],
    });
    expect(conBodega.ingredientes.map((f) => f.precioKgTalCual)).toEqual([1900, 2800]);
    expect(conBodega.ingredientes[0].nombre).toBe("Morera del patio");
    expect([...conBodega.conPrecioDeBodega]).toEqual(["saco-morera"]);

    // Sin precio de referencia, el de finca no compra concentrado: la fila comprada queda sin precio y el LP la
    // excluye con su propio motivo, que es el comportamiento viejo.
    const sinReferencia = prepararCandidatos({ items, despensa: [], especie: "gallina", precioFincaKg: 400 });
    expect(sinReferencia.ingredientes.map((f) => f.precioKgTalCual)).toEqual([400, 0]);
  });

  /**
   * El precio por fila entra al optimizador porque la mezcla más barata de verdad depende del precio de cada
   * alimento, no de un promedio: 1900 el maíz del pueblo y 3400 el de la tienda cambian qué conviene echar.
   * Lo que se fija acá es el ORDEN de precedencia, que es donde se puede mentir —el mapa tiene que quedar por
   * encima del promedio y por debajo de un saco registrado, nunca encima de este último.
   */
  it("el precio por fila le gana al promedio y pierde contra el saco registrado", () => {
    const fresco = fila({ id: "IG-FRESCO", name: "Morera fresca", defaultCategory: "En Fresco", dryMatterPct: 25 });
    const conc = fila({ id: "IG-CONC", name: "Maíz", defaultCategory: "Concentrado", dryMatterPct: 88 });
    const items = [fresco, conc];
    const propios = new Map([["IG-CONC", 1500], ["IG-FRESCO", 900]]);

    const declarados = prepararCandidatos({
      items, despensa: [], especie: "gallina", precioReferenciaKg: 2800, precioFincaKg: 400, precioKgPorId: propios,
    });
    expect(declarados.ingredientes.map((f) => f.precioKgTalCual)).toEqual([900, 1500]);

    // Un saco con precio registrado es un dato de la bodega: lo que alguien digite en la calculadora no lo reescribe.
    const conBodega = prepararCandidatos({
      items, especie: "gallina", precioReferenciaKg: 2800, precioFincaKg: 400, precioKgPorId: propios,
      despensa: [saco({
        clave: "saco-morera", ig: "IG-FRESCO", nombre: "Morera del patio", categoria: "En Fresco",
        perfil: { ...PERFIL, dryMatterPct: 25 }, precioKgTalCual: 1900,
      })],
    });
    expect(conBodega.ingredientes.map((f) => f.precioKgTalCual)).toEqual([1900, 1500]);

    // El saco registrado SIN precio sí es un hueco, y se llena por el código del maestro que comparte con la clase.
    const sinPrecio = prepararCandidatos({
      items, especie: "gallina", precioReferenciaKg: 2800, precioKgPorId: propios,
      despensa: [saco({
        clave: "saco-morera", ig: "IG-FRESCO", nombre: "Morera del patio", categoria: "En Fresco",
        perfil: { ...PERFIL, dryMatterPct: 25 }, precioKgTalCual: null,
      })],
    });
    expect(sinPrecio.ingredientes.map((f) => f.precioKgTalCual)).toEqual([900, 1500]);

    // Una fila que nadie precio sigue valorándose como antes: el mapa es opcional por fila, no obligatorio.
    const parcialmente = prepararCandidatos({
      items, despensa: [], especie: "gallina", precioReferenciaKg: 2800, precioKgPorId: new Map([["IG-CONC", 1500]]),
    });
    expect(parcialmente.ingredientes.map((f) => f.precioKgTalCual)).toEqual([2800, 1500]);
  });

  /**
   * El puente de precio dentro de la escalera: el catálogo no publica precios, así que una familia que llega
   * dividida se valoraba ENTERA al promedio —el kilo de gusano fresco costaba el precio de un costal seco— y el
   * plato elegido por «gana la fresca» quedaba mal contado. Se prueba acá, y no solo sobre `puenteDePrecioFamiliar`
   * directo, porque lo que decide es qué considera la escalera «precio afirmado por el productor».
   */
  it("la hermana tasada pone el precio de la presentación que no lo tiene", () => {
    const fresca = fila({
      id: "IG-010", name: "Gusano de harina Tenebrio fresco", defaultCategory: "En Fresco",
      baseLabel: "Gusano de harina", fraction: "larva", state: "fresco", dryMatterPct: 41.1,
    });
    const seca = fila({
      id: "IG-011", name: "Gusano de harina Tenebrio deshidratado", defaultCategory: "Preparados",
      baseLabel: "Gusano de harina", fraction: "larva", state: "deshidratado", dryMatterPct: 94.6,
    });
    const items = [fresca, seca];

    // Precio declarado en la deshidratada: la fresca baja al tope del 50 % y la nota sale con la mezcla.
    const declarado = prepararCandidatos({
      items, despensa: [], especie: "gallina", precioReferenciaKg: 2800, precioKgPorId: new Map([["IG-011", 1900]]),
    });
    expect(declarado.ingredientes.map((f) => f.precioKgTalCual)).toEqual([950, 1900]);
    expect([...declarado.conPrecioDeclarado]).toEqual(["IG-011"]);
    expect(declarado.puentesDePrecio.puentes.map((p) => [p.ig, p.a])).toEqual([["IG-010", 950]]);
    expect(declarado.puentesDePrecio.supuestos.join(" ")).toContain("mitad");

    // El precio de «lo que crío» también lo puso el productor: manda sobre el promedio y no se re-tasa al alza.
    const deFinca = prepararCandidatos({
      items, despensa: [], especie: "gallina", precioReferenciaKg: 2800, precioFincaKg: 300,
    });
    expect(deFinca.ingredientes.map((f) => f.precioKgTalCual)).toEqual([300, 2800]);
    expect(deFinca.puentesDePrecio.puentes).toEqual([]);

    // Y funciona en las dos manos: una fresca cara y afirmada sube la deshidratada al doble del piso.
    const fincaCara = prepararCandidatos({
      items, despensa: [], especie: "gallina", precioReferenciaKg: 2800, precioFincaKg: 2000,
    });
    expect(fincaCara.ingredientes.map((f) => f.precioKgTalCual)).toEqual([2000, 4000]);
    expect(fincaCara.puentesDePrecio.puentes.map((p) => [p.ig, p.a])).toEqual([["IG-011", 4000]]);
  });
});

/**
 * El origen de una fila lo declara quien la echa al balde: la categoría dice cuánta agua trae el bocado, no de
 * quién es. Una «En Fresco» comprada en la plaza no puede contar como propia —y quedar topada como tal—, y el maíz
 * cosechado acá no puede quedar fuera del tope de la finca por ser seco. Se fija la cadena completa de resolución:
 * la marca, después el pago registrado, al final la deducción por presentación.
 */
describe("el origen de una fila lo declara el productor, no la categoría", () => {
  const fresca = fila({ id: "IG-FRESCO", name: "Morera fresca", defaultCategory: "En Fresco", dryMatterPct: 25 });
  const conc = fila({ id: "IG-CONC", name: "Maíz", defaultCategory: "Concentrado", dryMatterPct: 88 });
  const items = [fresca, conc];
  const filaDe = (r: ReturnType<typeof prepararCandidatos>, ig: string) => r.ingredientes.find((f) => f.ig === ig)!;

  it("sin marcas decide la categoría: la hoja es de la finca y el grano no", () => {
    const r = prepararCandidatos({ items, despensa: [], especie: "gallina", precioReferenciaKg: 2800 });
    expect([filaDe(r, "IG-FRESCO").deLaFinca, filaDe(r, "IG-CONC").deLaFinca]).toEqual([true, false]);
  });

  it("marcarla comprada saca al forraje de la finca y lo tasa al precio de la tienda", () => {
    const r = prepararCandidatos({
      items, despensa: [], especie: "gallina", precioReferenciaKg: 2800, precioFincaKg: 400,
      comprados: new Set(["IG-FRESCO"]),
    });
    expect(filaDe(r, "IG-FRESCO").deLaFinca).toBe(false);
    expect(filaDe(r, "IG-FRESCO").precioKgTalCual).toBe(2800);
  });

  it("marcarlo criado mete al grano seco en la finca y lo valora al kilo de lo que crío", () => {
    const r = prepararCandidatos({
      items, despensa: [], especie: "gallina", precioReferenciaKg: 2800, precioFincaKg: 900,
      producidos: new Set(["IG-CONC"]),
    });
    expect([filaDe(r, "IG-FRESCO").deLaFinca, filaDe(r, "IG-CONC").deLaFinca]).toEqual([true, true]);
    expect(r.ingredientes.map((f) => f.precioKgTalCual)).toEqual([900, 900]);
  });

  it("tener el saco en la despensa no declara origen: lo declara la marca o el pago", () => {
    const base = {
      items, especie: "gallina" as const, precioReferenciaKg: 2800, precioFincaKg: 900,
      despensa: [saco({ clave: "saco-maiz", ig: "IG-CONC", nombre: "Maíz" })],
    };
    const sinMarcar = prepararCandidatos(base);
    // `feed_inventory` guarda igual el costal comprado y el cosechado acá: adivinar «propio» tasaría a $900 un
    // saco que alguien pagó en la tienda. Lo que la despensa sí afirma es que el saco existe, y eso es `enBodega`.
    expect(filaDe(sinMarcar, "saco-maiz").deLaFinca).toBe(false);
    expect(filaDe(sinMarcar, "saco-maiz").enBodega).toBe(true);
    expect(filaDe(sinMarcar, "saco-maiz").precioKgTalCual).toBe(2800);

    const criado = prepararCandidatos({ ...base, producidos: new Set(["IG-CONC"]) });
    expect(filaDe(criado, "saco-maiz").deLaFinca).toBe(true);
    // Marcado y sin costo registrado, el grano entra al kilo que el productor declaró para lo que cría.
    expect(filaDe(criado, "saco-maiz").precioKgTalCual).toBe(900);
  });

  it("la marca escrita por clase del maestro le aplica al saco registrado", () => {
    const r = prepararCandidatos({
      items, especie: "gallina", precioReferenciaKg: 2800, precioFincaKg: 900,
      despensa: [saco({ clave: "saco-maiz", ig: "IG-CONC", nombre: "Maíz mío", precioKgTalCual: 1900 })],
      comprados: new Set(["IG-CONC"]),
    });
    expect(filaDe(r, "saco-maiz").deLaFinca).toBe(false);
    // El costo pagado sigue siendo el de bodega: marcar el origen no borra lo que salió de la caja.
    expect(filaDe(r, "saco-maiz").precioKgTalCual).toBe(1900);
  });

  it("una fila marcada de las dos formas cuenta como comprada", () => {
    const r = prepararCandidatos({
      items, despensa: [], especie: "gallina", precioReferenciaKg: 2800, precioFincaKg: 400,
      producidos: new Set(["IG-FRESCO"]), comprados: new Set(["IG-FRESCO"]),
    });
    expect(filaDe(r, "IG-FRESCO").deLaFinca).toBe(false);
    expect(filaDe(r, "IG-FRESCO").precioKgTalCual).toBe(2800);
  });
});

/**
 * Los dos topes van al LP como restricciones separadas porque son dos preguntas distintas: `fresco` acota el agua
 * del plato (lo fija la etapa) y `finca` acota lo criado (lo fija el productor, seco o fresco). Se prueba sobre el
 * motor completo, que es donde `tope=` llega a `rangos.fincaMaxPct`.
 */
describe("los topes de fresco y de finca no son el mismo número", () => {
  it("el tope de la finca frena lo criado, aunque el forraje pediría más", async () => {
    /**
     * Se prueba el FRENO, no la presencia: con un tope apretado la mezcla puede decidir no servir nada propio (el
     * forraje deja de aportar suficiente proteína para valer la fibra), y eso no es un defecto del tope. Lo
     * afirmable es que donde sin tope el plato pedía 8 %, con tope de 5 % no pasa de 5 %.
     */
    const comun = {
      especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800, precioFincaKg: 200,
      frescoMaxPct: 20, sinReferencia: true,
    } as const;
    const sinTope = await calcularRacion(comun);
    const conTope = await calcularRacion({ ...comun, fincaMaxPct: 5 });

    expect(sinTope.formulacion.estado, `infeasible: ${sinTope.formulacion.motivo}`).toBe("optimada");
    expect(conTope.formulacion.estado, `infeasible: ${conTope.formulacion.motivo}`).toBe("optimada");
    expect(sinTope.fincaMaxPct).toBeNull();
    expect(sinTope.formulacion.perfil!.fincaPctTalCual).toBeGreaterThan(5);
    expect(conTope.fincaMaxPct).toBe(5);
    expect(conTope.formulacion.perfil!.fincaPctTalCual).toBeLessThanOrEqual(5 + 1e-6);
    expect(conTope.formulacion.perfil!.fincaPctTalCual).toBeLessThan(sinTope.formulacion.perfil!.fincaPctTalCual);
  });

  it("el tope de fresco no decide quién es el dueño: sin tope de finca lo criado sigue entrando", async () => {
    const r = await calcularRacion({
      especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800, precioFincaKg: 200,
      frescoMaxPct: 20, sinReferencia: true,
    });
    expect(r.fincaMaxPct).toBeNull();
    expect(r.formulacion.perfil!.frescoPctTalCual).toBeLessThanOrEqual(20 + 1e-6);
    expect(r.formulacion.perfil!.fincaPctTalCual).toBeGreaterThan(0);
    // Y el dinero se reparte por origen, no por presentación: si todo lo fresco fuera comprado, la cuota no sube.
    expect(r.formulacion.perfil!.cuotaFincaCosto).toBeGreaterThan(0);
  });

  it("un tope de finca en cero deja el plato puro comprado y la cuota sin plata propia", async () => {
    const r = await calcularRacion({
      especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800, precioFincaKg: 200,
      fincaMaxPct: 0, sinReferencia: true,
    });
    expect(r.formulacion.estado, `infeasible: ${r.formulacion.motivo}`).toBe("optimada");
    expect(r.formulacion.perfil!.fincaPctTalCual).toBeCloseTo(0, 6);
    expect(r.formulacion.perfil!.cuotaFincaCosto).toBe(0);
    expect(r.formulacion.lineas.some((l) => l.deLaFinca)).toBe(false);
  });

  it("marcar comprado un forraje que sí tiene agua saca su peso de lo criado, no del plato", async () => {
    /**
     * El eje que el productor pidió: la hierba comprada en la plaza sigue siendo fresca (agua, gramos, comedero)
     * pero ya no es propia (costo, tope de la finca). Si el motor confundiera los dos ejes —como hacía—, marcarla
     * comprada bajaría también el porcentaje de fresco, y el plato que sale en pantalla no sería el que se pesa.
     */
    const comun = {
      especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800, precioFincaKg: 200,
      frescoMaxPct: 20, sinReferencia: true,
    } as const;
    const sinMarcar = await calcularRacion(comun);
    expect(sinMarcar.formulacion.perfil!.fincaPctTalCual).toBeGreaterThan(0);
    const propia = sinMarcar.formulacion.lineas.find((l) => l.deLaFinca)!;

    const comprada = await calcularRacion({ ...comun, comprados: [propia.clase ?? propia.ig] });
    expect(comprada.formulacion.estado, `infeasible: ${comprada.formulacion.motivo}`).toBe("optimada");
    expect(comprada.formulacion.lineas.some((l) => (l.clase ?? l.ig) === (propia.clase ?? propia.ig)
      && l.deLaFinca)).toBe(false);
    expect(comprada.formulacion.perfil!.fincaPctTalCual).toBeLessThan(sinMarcar.formulacion.perfil!.fincaPctTalCual);
    // Y el agua no se fue con la marca: sigue habiendo fresco en el plato, o esta prueba no estaría mostrando nada.
    expect(comprada.formulacion.perfil!.frescoPctTalCual).toBeGreaterThan(0);
  });
});

/**
 * La pantalla tiene que decir de dónde salió cada número, no solo cuál es. Sin esto, un dato rescatado de un
 * rango publicado de NRC se ve idéntico a uno digitado del garante del saco, y el productor no puede juzgar
 * cuánto fiarse. Los valores NO se duplican acá: viven en `formulacion.lineas`; esto solo nombra al dueño y
 * cita el documento.
 */
describe("quién afirmó cada número de la mezcla", () => {
  it("una fila del catálogo sale con sus citas y su rango publicado", () => {
    const { procedencia } = prepararCandidatos({
      items: [fila({
        id: "IG-CITA", name: "Torta de soya",
        publishedRange: "PB 44-48 % MS — NRC 1994; EM 3.400 kcal/kg MS — FedNA 2021",
        fieldSources: {
          crude_protein: "docs/Catalogos/torta-soya.pdf#p12 (NRC 1994, tabla 5.1)",
          energy: "docs/Catalogos/fedna-2021.pdf#p9 (FedNA 2021)",
        },
      })],
      despensa: [], especie: "gallina", precioReferenciaKg: 2800,
    });
    const p = procedencia.get("IG-CITA");
    expect(p, "la fila del catálogo quedó sin procedencia").toBeDefined();
    expect(p!.origen).toBe("catalogo");
    expect(p!.nombre).toBe("Torta de soya");
    expect(p!.rangoPublicado).toContain("NRC 1994");
    expect(p!.campos.crudeProteinDmPct).toBe("catalogo");
    expect(p!.citas.crudeProteinDmPct).toBe("docs/Catalogos/torta-soya.pdf#p12 (NRC 1994, tabla 5.1)");
    // Un campo afirmado pero sin documento escrito sale sin cláusula: la pantalla muestra «sin fuente», no
    // inventa una.
    expect(p!.campos.calciumDmPct).toBe("catalogo");
    expect(p!.citas.calciumDmPct).toBeUndefined();
  });

  it("un saco mezcla dueños: manda el maestro, y solo es ficha lo declarado o lo que el catálogo no publica", () => {
    const { procedencia, ingredientes, origenes } = prepararCandidatos({
      items: [fila({
        id: "IG-MIX", name: "Maíz del catálogo", publishedRange: "MS 86-88 % de la MS",
        crudeFiberDmPct: null, availablePhosphorusDmPct: null,
      })],
      especie: "gallina", precioReferenciaKg: 2800,
      despensa: [saco({
        clave: "saco-maiz", ig: "IG-MIX", nombre: "Maíz comprado",
        // `profile_source` marca lo copiado al fusionar y lo digitado del garante del saco. La proteína del espejo
        // (20) no está declarada: es la copia callada que el maestro desautoriza. La fibra la pone la granja
        // porque el maestro no la publicó.
        procedencia: { dryMatterPct: "catalogo", energyKcalKgDm: "ficha" },
        perfil: { ...PERFIL, crudeProteinDmPct: 20, energyKcalKgDm: 3100, crudeFiberDmPct: 12, availablePhosphorusDmPct: null },
      })],
    });
    const p = procedencia.get("saco-maiz");
    expect(p, "el saco quedó sin procedencia").toBeDefined();
    expect(p!.origen).toBe("ficha");
    // El nombre que se muestra es el del saco, no el de la clase.
    expect(p!.nombre).toBe("Maíz comprado");
    expect(p!.campos.energyKcalKgDm).toBe("ficha");
    expect(p!.campos.crudeFiberDmPct).toBe("ficha");
    expect(p!.campos.dryMatterPct).toBe("catalogo");
    expect(p!.campos.crudeProteinDmPct).toBe("catalogo");
    // Ni el saco ni el maestro afirman el fósforo: no aparece, para que la pantalla no muestre un dueño falso.
    expect(p!.campos.availablePhosphorusDmPct).toBeUndefined();
    // La cita del campo copiado sigue siendo la del maestro, aunque el número viaje en el saco.
    expect(p!.citas.dryMatterPct).toBeUndefined();
    expect(p!.rangoPublicado).toContain("MS 86-88");
    // Y el número que llega al LP es el del dueño declarado: 45 % de proteína del maestro, no los 20 del espejo.
    const sacoFormulado = ingredientes.find((i) => i.ig === "saco-maiz")!;
    expect(sacoFormulado.proteinaDmPct).toBe(45);
    expect(sacoFormulado.energiaKcalKgDm).toBe(3100);
    expect(sacoFormulado.fibraDmPct).toBe(12);
    // `origenes` no cambia de contrato: sigue nombrando solo las filas con ficha.
    expect([...origenes.keys()]).toEqual(["saco-maiz"]);
  });
});

describe("la densidad de lo consumido se pesa en kilos, no en filas", () => {
  /**
   * Fixture determinístico: dos ingredientes consumidos 10 kg y 30 kg, con %MS y energía escritos EN LA PROPIA
   * FICHA. Desde la fusión `densidadDeLoConsumido` ya no consulta el maestro —la dieta de referencia es lo que
   * había en el comedero—, así que los números que se promedian son los de la fila registrada.
   * A: 10 kg al 50 % de MS → 5 kg secos, a 2000 kcal/kg MS → 10 000 kcal.
   * B: 30 kg al 100 % de MS → 30 kg secos, a 4000 kcal/kg MS → 120 000 kcal.
   * Mezcla: 40 kg tal cual con 35 kg de MS → 87.5 % de MS; (10 000 + 120 000) ÷ 35 = 3714.2857142857 kcal/kg MS.
   *
   * Va en una granja aparte porque las fichas de despensa son ahora la fuente del cálculo: dejarlas en la granja
   * por defecto contaminaría el embudo que se mide más abajo, igual que contaminaba el `updated_at` del resolutor.
   */
  const IG_A = "IG-900";
  const IG_B = "IG-901";
  let granja = "";
  let desde = "";
  let hasta = "";

  beforeAll(async () => {
    granja = crypto.randomUUID();
    creados.farmId = granja;
    await db.insert(farms).values({ id: granja, slug: `densidad-${granja.slice(0, 8)}`, name: "Granja de densidad" });
    // Fecha histórica fija: `feed_movements` de hoy tiene consumos de otras suites y contaminaría el promedio.
    desde = "2019-05-01";
    hasta = "2019-05-31";
    for (const [ig, ms, kcal, cantidad] of [
      [IG_A, "50", "2000", "10"], [IG_B, "100", "4000", "30"],
    ] as const) {
      const [feed] = await db.insert(feedInventory).values({
        farmId: granja, name: `Fixture ${ig} ${suffix}`, category: "Concentrado", feedType: "Otro",
        unit: "kg", currentStock: "100", costPerUnit: "1000", dryMatterPct: ms, energyKcalKgDm: kcal,
      }).returning();
      creados.feeds.push(feed.id);
      await db.insert(feedMovements).values({
        feedId: feed.id, quantity: cantidad, isEntry: false, movementType: "consumo_manual",
        autoGenerated: false, species: "gallina", date: hasta,
      });
    }
  }, 120_000);

  it("promedia por materia seca y no por peso comprado", async () => {
    const r = await densidadDeLoConsumido({ desde, hasta, farmId: granja, especie: "gallina" });
    expect(r.motivo, r.motivo ?? "—").toBeNull();
    expect(r.densidad!.materiaSecaPct).toBeCloseTo(87.5, 6);
    expect(r.densidad!.energiaKcalKgDm).toBeCloseTo(3714.2857142857, 6);
    // 40 kg comprados, 35 kg secos: si el promedio fuera por peso tal cual, la energía saldría 3250.
    expect(r.densidad!.energiaKcalKgDm).toBeGreaterThan(3000);
  });

  it("un consumo cuya ficha no trae %MS o energía anula la afirmación, no se ignora en silencio", async () => {
    const [sinNumeros] = await db.insert(feedInventory).values({
      farmId: granja, name: `Fixture sin números ${suffix}`, category: "Concentrado", feedType: "Otro",
      unit: "kg", currentStock: "10", costPerUnit: "1000",
    }).returning();
    creados.feeds.push(sinNumeros.id);
    await db.insert(feedMovements).values({
      feedId: sinNumeros.id, quantity: "5", isEntry: false, movementType: "consumo_manual",
      autoGenerated: false, species: "gallina", date: hasta,
    });
    const r = await densidadDeLoConsumido({ desde, hasta, farmId: granja, especie: "gallina" });
    // No se puede afirmar la dieta de referencia si parte de lo comido no tiene números: mejor «—» que un
    // promedio calculado sobre un hueco, que después se vendería como la ración de la finca.
    expect(r.densidad).toBeNull();
    expect(r.motivo).toContain("no traen %MS o energía");
    expect(r.motivo).toContain("en su ficha");
  });
});

describe("la calculadora arma la ración con la BD real", () => {
  /**
   * Embudo medido 29-dic-2026 sobre la despensa de la granja por defecto. La despensa NO se pincha por número de
   * sacos: `feed_inventory` de la granja sembrada es estado acumulado por otras pruebas y no es igual entre
   * instancias. Medido con `SELECT count(*), count(DISTINCT standard_catalog_id) FROM feed_inventory WHERE
   * farm_id='00000000-0000-0000-0000-000000000001'`: 22 sacos / 19 clases en `gallinero_ci` y 24 / 19 en
   * `el_gallinero_test`. Los dos sacos extra son solapas de nombres antiguos del propio sembrado (IG-121
   * «Cría y Postura», IG-126 «(Peletizado)», ambos con stock 0 y creados el 15-nov). Cubren clase, así que
   * sacan del pool la fila del catálogo que tapaban: `filasFormulables` pasa de 70 a 69 en gallina y
   * `origenes.aplicadas` de 9 a 10 en conejo/cuy. Lo mismo con los números materializados: la fila IG-015
   * «Maíz en grano» de `el_gallinero_test` trae %MS 88 y proteína 8,8 y la de `gallinero_ci` 86,3 y 7,59 —la
   * copia que el sembrado materializó en su día, no lo que hoy publica el maestro fusionado—.
   *
   * Lo que sí es idéntico en las dos bases, y por eso va pinchado acá: la puerta del catálogo (132 publicadas
   * desde drizzle/0086, 120 candidatas para gallina —ni una ni la otra tocaron a las purgadas: ninguna
   * pasaba la puerta de los cuatro números— desde que `drizzle/0075` a `drizzle/0077` llenaron materia seca, proteína,
   * energía y calcio con fichas citadas y `drizzle/0083` cerró los huecos de la hoja maestra), la mezcla
   * resultante (`IG-001, IG-007, IG-015`) y el perfil completo
   * (DM 89,307795 · proteína 20,902682 · 3300 kcal · Ca 3,6 · fibra 4,860741). O sea que la deriva es de
   * contabilidad del embudo, no de ración. Queda pendiente declarar la despensa del sembrado como fixture
   * del repositorio; mientras tanto las cuentas del embudo se verifican como identidad, no como constante.
   *
   * Con despensa —lo que ve quien formula—: las 126 clases del maestro menos las que la finca ya cubre con un
   * saco, más los sacos. La mezcla cierra `optimada` con IG-001, IG-007 e IG-015, las tres fichas de la finca:
   * `filasConPrecioIndicado` 0, o sea que nadie declaró un precio para que saliera el cálculo.
   *
   * Sin despensa (`despensa: []`): las 126 clases y `sin_candidatos`, porque el precio dejó de ser una columna
   * del maestro. Esta columna formulaba con los sacos de la granja por defecto —IG-001..IG-004 tenían factura en
   * `feed_inventory`—; eso era la segunda fuente, y se cerró. El catálogo aporta números, topes y vetas de
   * plataforma; la factura es de la finca que formula.
   *
   * Las dos columnas se conservan a propósito: si alguien vuelve a mezclar precios de otra granja en el pool, la
   * columna sin despensa deja de estar `sin_candidatos` y esta prueba lo ve.
   */
  let sinPrecio: Awaited<ReturnType<typeof calcularRacion>>;
  let soloCatalogo: Awaited<ReturnType<typeof calcularRacion>>;
  let noAlimento: string[] = [];
  /** La despensa que la calculadora va a leer, contada por separado para poder exigir la identidad del pool. */
  let sacos = 0;
  let clasesCubiertas = 0;
  let publicadas = 0;
  beforeAll(async () => {
    const leidos = await leerDespensa();
    sacos = leidos.length;
    clasesCubiertas = new Set(leidos.map((f) => f.ig).filter((ig): ig is string => ig !== null)).size;
    [sinPrecio, soloCatalogo] = await Promise.all([
      calcularRacion({ especie: "gallina", stageKey: "gallina_postura", sinReferencia: true }),
      // `despensa: []` = la columna sin fichas: el mismo maestro, pero sin una sola factura de bodega.
      calcularRacion({ especie: "gallina", stageKey: "gallina_postura", sinReferencia: true, fuentes: { despensa: [] } }),
    ]);
    const crudas = await controlDb.select({ id: feedMasterItems.id, rol: feedMasterItems.rowRole })
      .from(feedMasterItems).where(and(eq(feedMasterItems.status, "published"), ne(feedMasterItems.rowRole, "alimento")));
    noAlimento = crudas.map((f) => f.id);
    publicadas = (await controlDb.select({ id: feedMasterItems.id }).from(feedMasterItems)
      .where(eq(feedMasterItems.status, "published"))).length;
  }, 180_000);

  it("cada fila se reparte entre candidatas y descartes, sin que se pierda ninguna", () => {
    // El pool es «los sacos, más las clases que ningún saco cubre» —`prepararCandidatos`— y se verifica como
    // identidad contra la misma lectura, no contra un número de sacos que cambia según la instancia.
    expect(soloCatalogo.filasCandidatas).toBe(publicadas);
    expect(sinPrecio.filasCandidatas).toBe(sacos + (publicadas - clasesCubiertas));
    for (const [r, filas] of [[sinPrecio, sinPrecio.filasCandidatas], [soloCatalogo, publicadas]] as const) {
      expect(r.filasCandidatas).toBe(filas);
      expect(r.descartes.length + r.filasFormulables).toBe(filas);
      // Cada descarte tiene que ser legible: «no entra» sin razón no sirve para curar la fila.
      for (const d of r.descartes) expect(d.motivo.trim().length).toBeGreaterThan(3);
      // Las filas que el maestro no ofrece como alimento están todas en descartes: verificadas contra
      // `feed_master_items`, no contra la lista que yo mismo escribí en el test. drizzle/0086 purgó las nueve
      // condición/referencia que había, así que hoy el conjunto es vacío; el lazo se queda porque es la
      // política para cualquier fila no-alimento futura. Se nombra la CLASE porque en la columna con despensa
      // la clave de cálculo puede ser el id de un saco.
      expect(noAlimento).toHaveLength(0);
      for (const ig of noAlimento) {
        expect(r.descartes.some((d) => d.clase === ig && d.motivo.length > 3), `${ig} descartada`).toBe(true);
      }
    }
    // Candidatas del maestro con los cuatro números: 120 para gallina. Reproducible contra la base:
    // `SELECT count(*) FROM feed_master_items WHERE status='published' AND row_role='alimento'
    //    AND sanitary_status<>'NO USAR' AND dry_matter_pct IS NOT NULL AND crude_protein_dm_pct IS NOT NULL
    //    AND calcium_dm_pct IS NOT NULL AND energy_kcal_kg_dm IS NOT NULL
    //    AND target_species_json::jsonb ? 'gallina'` → 120, y 129 sin el filtro de especie. Medido 01-ene sobre
    //    `el_gallinero_test` con `drizzle/0083` y `drizzle/0084` aplicados —eran 105 con solo `drizzle/0075` a
    //    `drizzle/0079`; la tanda de llenado sumó las filas que les faltaba un número y las 16 nuevas de la hoja
    //    maestra—; la tanda de energía (0064 a 0071) había dejado 65, y 0075 sumó las 19 que faltaban por un solo
    //    número. Si una curaduría futura llena o vacía una fila, se vuelve a medir acá contra la misma consulta.
    expect(soloCatalogo.filasFormulables).toBe(120);
    // El catálogo no tiene bodega: sin un solo saco registrado, cero filas llegan al LP con precio real.
    expect(soloCatalogo.filasConPrecioDeBodega).toBe(0);
    expect(soloCatalogo.origenes.aplicadas).toBe(0);
    expect(Object.keys(soloCatalogo.origenes.porIngrediente)).toHaveLength(0);
    // Con la despensa de la granja: 123 filas pueden entrar en `el_gallinero_test` (las 120 del catálogo más tres
    // fichas que traen lo que el maestro no publica; en `gallinero_ci` son 106 por los dos sacos solapa), 7-8
    // traen precio de bodega y 14 deben números a su ficha. Se exige
    // la cota inferior —la que solo depende del catálogo fusionado— y la consistencia interna del recuento.
    expect(sinPrecio.filasDespensa).toBe(sacos);
    expect(sinPrecio.filasFormulables).toBeGreaterThanOrEqual(soloCatalogo.filasFormulables);
    expect(sinPrecio.filasConPrecioDeBodega).toBeGreaterThanOrEqual(7);
    expect(sinPrecio.filasConPrecioDeBodega).toBeLessThanOrEqual(sacos);
    expect(sinPrecio.origenes.aplicadas).toBeGreaterThanOrEqual(13);
    // `porIngrediente` va indexado por la clave con la que el LP nombra la fila, y cubre a `aplicadas`.
    expect(Object.keys(sinPrecio.origenes.porIngrediente)).toHaveLength(sinPrecio.origenes.aplicadas);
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

  it("sin despensa no hay con qué comprar: el catálogo pone los números, nunca la factura", () => {
    expect(soloCatalogo.formulacion.estado).toBe("sin_candidatos");
    expect(soloCatalogo.formulacion.perfil).toBeNull();
    expect(soloCatalogo.formulacion.motivo).toContain("Ningún ingrediente tiene a la vez");
    for (const metrica of ["%MS", "proteína", "energía", "calcio", "precio"]) {
      expect(soloCatalogo.formulacion.motivo).toContain(metrica);
    }
    // El faltante queda en cifras y nombra la fila: las 120 candidatas del maestro están todas en la lista.
    // No es una falta nutricional sino comercial, y la pantalla tiene que decirlo con las mismas palabras.
    expect(soloCatalogo.formulacion.excluidas).toHaveLength(120);
    // Con las reglas de plato (`pool-raciones.ts`) la explicación ya no es monolítica: las presentaciones
    // repetidas y los balanceados de otra etapa se apartan ANTES del LP, así que salen nombrados por su regla y
    // no por el precio. Se exige el reparto —no el `every` de antes—: la cuenta total sigue cerrando.
    const apartadas = soloCatalogo.formulacion.excluidas.filter((e) => e.regla !== undefined);
    const descartadasPorElSolver = soloCatalogo.formulacion.excluidas.filter((e) => e.regla === undefined);
    expect(apartadas.length).toBeGreaterThan(0);
    expect(descartadasPorElSolver.every((e) => e.motivo.includes("precio"))).toBe(true);
    expect(apartadas.length + descartadasPorElSolver.length).toBe(120);
    // Toda exclusión se muestra con su clase, jamás con la clave de cálculo.
    for (const e of soloCatalogo.formulacion.excluidas) expect(e.clase).toMatch(/^IG-\d{3}$/);
  });

  /**
   * El caso del productor real: las fichas de SU despensa traen la fibra y la energía que el maestro no publicó,
   * así que la mezcla cierra con precios de bodega y sin que nadie declare un precio de referencia. Si la
   * despensa se desconectara del LP, esta prueba vuelve a `sin_candidatos` —que es el defecto que se cerró.
   */
  it("con las fichas de la granja la mezcla cierra sin declarar un precio de referencia", () => {
    const f = sinPrecio.formulacion;
    expect(f.estado, `motivo: ${f.motivo ?? "—"}`).toBe("optimada");
    expect(sinPrecio.filasConPrecioIndicado).toBe(0);
    // El corte que queda es solo de precio: las filas que topaban por fibra ya traen el dato de su ficha.
    expect(f.excluidas.filter((e) => e.motivo.includes("fibra"))).toHaveLength(0);
    // El embudo cierra: toda candidata declarada o está en el plato o está nombrada como excluida. Es la
    // afirmación que protege la regla de plato —retirar sin decir qué se retiró sería un silencio— y no depende
    // de cuánto precio de saco haya hoy en la despensa sembrada.
    expect(f.excluidas).toHaveLength(sinPrecio.filasFormulables - f.lineas.length);
    // De ahí se despeja el reparto: `regla` es la marca estructural que pone `pool-raciones.ts`, no un texto que
    // se paree, así que se puede contar lo que apartó la regla antes de resolver.
    expect(f.excluidas.filter((e) => e.regla !== undefined).length).toBeGreaterThan(0);
    // Las que tienen ficha en la despensa se reparten entre el plato, la regla que las apartó y el solver: las
    // tres columnas suman las claves fichadas. Es el reparto el que se afirma, no un número de despensa. Las
    // claves se leen de `origenes.porIngrediente`, que indexa por la misma `fila.clave` que `excluidas[].ig`.
    const conClaveDeSaco = new Set(Object.keys(sinPrecio.origenes.porIngrediente));
    const fichadasPorRegla = f.excluidas
      .filter((e) => e.regla !== undefined && conClaveDeSaco.has(e.ig)).length;
    expect(f.excluidas.filter((e) => e.regla === undefined && conClaveDeSaco.has(e.ig)).length)
      .toBe(conClaveDeSaco.size - f.lineas.length - fichadasPorRegla);
    // La mezcla se nombra con la clase del catálogo, pero se calcula con la fila: `ig` es el id del saco, así que
    // dos sacos de IG-004 nunca se reducen a uno. Ninguna pantalla imprime esa clave.
    // Qué clases salen del LP depende de los números de la despensa sembrada; lo que la regla de plato afirma —y
    // esta prueba puede exigir sin pinchar un plato— es que entre UN solo balanceado, el de la etapa, y que
    // ninguna bolsa apartada por la regla aparezca en el plato.
    const balanceadosApartados = f.excluidas.filter((e) => e.regla === "etapa").map((e) => e.ig);
    expect(balanceadosApartados.length, "la etapa tiene una sola bolsa: no hay regla que contar").toBeGreaterThan(0);
    expect(f.lineas.filter((l) => l.clase === "IG-001")).toHaveLength(1);
    expect(f.lineas.some((l) => balanceadosApartados.includes(l.ig))).toBe(false);
    for (const linea of f.lineas) {
      // Existe ficha que nombrar ⇒ la fila salió de la despensa y no del catálogo: es el id del saco lo que
      // indexa `porIngrediente`, y por eso dos sacos de la misma clase no se reducen a una línea.
      const origen = sinPrecio.origenes.porIngrediente[linea.ig];
      expect(origen, `${linea.clase} sin origen declarado`).toBeDefined();
      expect(origen.nombreFicha.length, `${linea.clase} sin nombre de ficha`).toBeGreaterThan(3);
      expect(origen.deFicha.length, `${linea.clase} entró sin dato de ficha`).toBeGreaterThan(0);
    }
    // El supuesto dice dónde corregir, que es lo que convierte la pantalla en herramienta y no en veredicto.
    // Cuántas filas traen números de ficha lo mide el plato, no un literal clavado: la regla de una sola
    // presentación cambió su tamaño (eran 3 renglones) y el supuesto se escribe con el conteo nuevo.
    const dichos = f.supuestos.join(" ");
    expect(dichos).toContain("corrige el número en la ficha");
    const conNumerosDeFicha = Number(/(\d+) fila\(s\) de la mezcla llevan los números de tus fichas/.exec(dichos)?.[1]);
    expect(conNumerosDeFicha, `supuesto de fichas ausente: ${dichos.slice(0, 240)}`).toBeGreaterThan(0);
    expect(conNumerosDeFicha).toBeLessThanOrEqual(f.lineas.length);
    // Cada fila que se va a pesar tiene dueño declarado por campo: es lo que la pantalla muestra como origen.
    for (const linea of f.lineas) {
      const p = sinPrecio.origenes.procedencia[linea.ig];
      expect(p, `${linea.clase} sin procedencia`).toBeDefined();
      expect(["ficha", "catalogo"]).toContain(p!.origen);
      for (const campo of ["dryMatterPct", "crudeProteinDmPct", "energyKcalKgDm", "calciumDmPct"] as const) {
        expect(p!.campos[campo], `${linea.clase} · ${campo} sin dueño`).toBeTruthy();
      }
    }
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
    // Lo que se reparte entre las aves es la ración compensada, no la ventana de la etapa: la identidad suma↔consumo
    // se exige sea cual sea el óptimo (medido 01-ene con `drizzle/0083`: esta mezcla cierra sin fresca, 125 g —el
    // forraje puenteado dejó de ser necesario—; con `precioFincaKg` declarado, la otra columna sigue pasando de 125).
    expect((r.formulacion.gramosPorAnimal ?? []).reduce((sum, g) => sum + g.gramosTalCual, 0))
      .toBeCloseTo(r.consumoDiarioGTalCual, 3);
    // El costo no es de compra: 112 filas se valoraron con el número del usuario y eso tiene que decirse. Son las
    // filas formulables menos las que ya tenían precio de bodega (120−8 en `el_gallinero_test`, medido 01-ene
    // con `drizzle/0083` y `drizzle/0084` aplicados). La cota baja
    // sale de la puerta del catálogo (120) menos el tope de precios de bodega, así que no depende de la despensa.
    expect(r.filasConPrecioIndicado).toBe(r.filasFormulables - r.filasConPrecioDeBodega);
    expect(r.filasConPrecioIndicado).toBeGreaterThanOrEqual(120 - 8);
    expect(r.formulacion.supuestos.join(" ")).toContain("no una cifra de compra");
    expect(r.formulacion.supuestos.join(" ")).toContain("2.800");
    // Fósforo: la etapa exige mínimo y puede haber filas candidatas sin el dato, así que la restricción se
    // certifica por abajo (cota pesimista). Con el plato que sale hoy —todas sus filas publican fósforo— el
    // perfil también se afirma (30-dic: 0,40); si la curación vuelve a dejar una fila sin el número, el perfil
    // queda null y lo único defendible sigue siendo la cota. La invariante es que las dos cifras se respeten.
    const fosforo = r.formulacion.restricciones.find((x) => x.metrica === "fósforo disponible");
    expect(fosforo?.min).toBe(0.4);
    expect(fosforo?.max).toBeNull();
    expect(fosforo!.obtenido!).toBeGreaterThanOrEqual(0.4 - 1e-6);
    expect(perfil.fosforoDisponibleDmPct ?? fosforo!.obtenido!).toBeGreaterThanOrEqual(0.4 - 1e-6);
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
    // La ventana se juzga contra los gramos que hay que echar, no contra los declarados: 400 g compensados
    // llegan a 421 g sobre una mezcla que trae agua.
    expect(exceso.ingesta?.texto).toContain(`${Math.round(exceso.consumoDiarioGTalCual)} g/día`);
  });

  it("sin referencia medida no devuelve una conversión inventada: muestra el motivo", () => {
    // `gallina` no tiene lotes de engorde en el enum de especies: el bloque cárnico ni se intenta.
    expect(sinPrecio.conversion.carne).toBeNull();
    expect(sinPrecio.conversion.huevo).not.toBeNull();
    expect(sinPrecio.conversion.huevo!.estimada).toBeNull();
    expect(sinPrecio.conversion.huevo!.costoKiloProducto).toBeNull();
    // Con las fichas ya hay mezcla, así que la falta que queda es la medición: la conversión sigue sin cifra y
    // el motivo nombra qué hay que registrar (pesajes y consumos), no un número supuesto.
    expect(sinPrecio.formulacion.perfil).not.toBeNull();
    expect(sinPrecio.conversion.huevo!.motivo).toContain("no hay conversión huevo/alimento medida");
    // La otra falta, que sigue existiendo en la columna sin fichas, se dice antes que esta: sin ración no hay
    // nada que convertir, y ese orden es el que evita culpar al productor de un hueco que es de catálogo.
    expect(soloCatalogo.conversion.huevo!.motivo).toBe("no hay ración formulada que convertir");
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
    // `pollo_engorde` en el JSON: 115–220 g/día. Lo que se afirma es la ventana y el ancla, no el punto medio:
    // el número que sale es el que lleva la energía de la mezcla, así que se mueve con el plato (168 g con el
    // pool viejo, 169 g con un solo balanceado de la etapa y cero familias repetidas).
    expect(pollo.consumoDiarioGTalCual).toBeGreaterThanOrEqual(115);
    expect(pollo.consumoDiarioGTalCual).toBeLessThanOrEqual(220);
    expect(Math.abs(pollo.consumoDiarioGTalCual - 167.5)).toBeLessThanOrEqual(5);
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
   * `TANDAS.concentrados` (28-dic) subió la barra a 28: a IG-124 y IG-126 les cambió la candidatura de conejo y
   * a IG-125 e IG-126 la de cuy, porque un pellet de mamífero entra al LP desde que trae %MS, proteína, energía y
   * calcio —incluida la fibra, que en estas filas sí está publicada y por eso no repiten el corte que sufren
   * IG-001..IG-004 en la columna de gallina—. Las cuatro etapas siguen `optimada`, ahora con un concentrado
   * dentro del pool en vez de solo forraje y fosfato.
   *
   * La columna quedó casi cerrada: medido 30-dic con `drizzle/0075` a `drizzle/0079` aplicados, solo queda UNA
   * fila compatible con conejo/cuy sin energía (antes 27). `SELECT count(*) FROM feed_master_items WHERE
   * (target_species_json::jsonb ? 'conejo' OR target_species_json::jsonb ? 'cuy') AND energy_kcal_kg_dm IS NULL`
   * → 1 sobre 75 compatibles, y esa una es IG-071 «Pasto elefante tierno»: AGROSAVIA (AlimenTro 6arb-d547) le
   * publica MS, proteína y calcio pero no energía metabolizable, y ninguna fuente da MEn de forraje verde para
   * monogástricos sin medirlo en el propio lote. Se deja vacía a propósito: anclarla con DE de cerdo o con un
   * promedio de clase inflaría la ración. El ruling A-9 (`docs/plan-formulador-dietas-a-rulings.md`) sigue
   * vigente: IG-069 (2 310,00, `drizzle/0067`) e IG-061 (2 672,44, `drizzle/0068`) recibieron número de ensayo
   * aviar, no de Wiseman, y por eso ya no estaban entre los huecos que cerró la tanda.
   */
  const ETAPAS = [
    { stageKey: "conejo_gazapo", especie: "conejo" },
    { stageKey: "conejo_engorde", especie: "conejo" },
    { stageKey: "cuy_cria", especie: "cuy" },
    { stageKey: "cuy_engorde", especie: "cuy" },
  ] as const;
  const raciones: Record<string, Awaited<ReturnType<typeof calcularRacion>>> = {};
  /** Identidad del pool, no un conteo fijo: ver el docblock del bloque de gallina para la deriva medida. */
  let pool = 0;
  /** Sacos leídos, para poder acotar cuántas filas extra —dependientes de la instancia— puede aportar la finca. */
  let sacosLeidos = 0;

  beforeAll(async () => {
    const leidos = await leerDespensa();
    sacosLeidos = leidos.length;
    const cubiertas = new Set(leidos.map((f) => f.ig).filter((ig): ig is string => ig !== null)).size;
    const publicadas = (await controlDb.select({ id: feedMasterItems.id }).from(feedMasterItems)
      .where(eq(feedMasterItems.status, "published"))).length;
    pool = leidos.length + (publicadas - cubiertas);
    for (const e of ETAPAS) {
      // Precio de referencia declarado: ninguna de estas filas tiene bodega, y sin precio el LP excluye todo.
      raciones[e.stageKey] = await calcularRacion({
        especie: e.especie, stageKey: e.stageKey, sinReferencia: true, precioReferenciaKg: 1000,
      });
    }
  }, 180_000);

  it("las cuatro etapas optiman y el fosfato dicálcico sigue entrando, sin pasar de su tope", () => {
    for (const e of ETAPAS) {
      const r = raciones[e.stageKey];
      // Sin etapa resuelta el LP se formula con mínimos de 0 y «optimada» no diría nada: se exige la etapa.
      expect(r.etapa?.stageKey, `etapa no resuelta para ${e.stageKey}`).toBe(e.stageKey);
      // Embudo medido 01-ene con `drizzle/0083` aplicado y 0086 purgado: de las 132 publicadas, 129 pasan la puerta de los cuatro
      // números y 120 son candidatas de gallina —las de mamíferos menores van por abajo—, contra 105 de la
      // columna anterior. Reproducible en SQL: la puerta de los cuatro números con
      // `target_species_json::jsonb ? 'cuy'` —igual con 'conejo'— da 73 filas del maestro, y las fichas de la
      // finca agregan hasta tres. Se exige la puerta del catálogo por abajo y puerta + sacos por arriba: el conteo
      // exacto depende de la despensa sembrada, que no es igual entre instancias.
      expect(r.filasCandidatas).toBe(pool);
      expect(r.descartes.length + r.filasFormulables).toBe(pool);
      expect(r.filasFormulables).toBeGreaterThanOrEqual(73);
      expect(r.filasFormulables).toBeLessThanOrEqual(73 + sacosLeidos);
      expect(r.formulacion.estado, `motivo: ${r.formulacion.motivo ?? "—"}`).toBe("optimada");
      const dcp = r.formulacion.lineas.find((l) => l.clase === "IG-117");
      expect(dcp, "IG-117 ausente de la mezcla").toBeDefined();
      // Medido 30-dic con `drizzle/0079` aplicado: 3,00 % en las cuatro etapas (con `drizzle/0072`, conejo gazapo
      // se quedaba en 2,75 %). El tope de la fila es 3, así que el mineral queda clavado en su cota en todas
      // —con el maestro topado ya no hay holgura libre, las demás filas llegan a su techo y el fósforo se cierra
      // usando todo el fosfato permitido—. Que entre y que no pase del tope es el punto: si una curaduría futura
      // lo sacara de la mezcla (0 %) o le diera más de su techo, esta prueba lo ve.
      expect(dcp!.fraccionMateriaSecaPct, `${e.stageKey} fuera de la ventana medida`).toBeGreaterThan(1.5);
      // El simplex devuelve la cota con ruido de punto flotante (medido 3,0000000000000004): la misma tolerancia
      // que se usa abajo con `restricciones`, porque el tope curado es una cota, no un número exacto.
      expect(dcp!.fraccionMateriaSecaPct, `${e.stageKey} superó su tope curado`).toBeLessThanOrEqual(3 + 1e-6);
      // Nueve o diez filas de la despensa alimentan estas etapas (los dos sacos solapa mueven uno) y ninguna
      // perdió viabilidad con el cambio de base.
      expect(r.origenes.aplicadas, `${e.stageKey} sin fichas aplicadas`).toBeGreaterThanOrEqual(9);
      // El techo sigue declarado como restricción del LP aunque ya no esté activo: es la cota de la fila.
      expect(r.formulacion.restricciones.find((x) => x.metrica === "tope de IG-117")?.max).toBe(3);
      for (const metrica of ["calcio", "fósforo disponible"]) {
        const x = r.formulacion.restricciones.find((y) => y.metrica === metrica)!;
        expect(x.obtenido, `${e.stageKey} · ${metrica} sin certificar`).not.toBeNull();
        expect(x.obtenido!).toBeGreaterThanOrEqual(x.min! - 1e-6);
        if (x.max !== null) expect(x.obtenido!).toBeLessThanOrEqual(x.max + 1e-6);
      }
      // Fósforo disponible: medido 01-ene con `drizzle/0083` aplicado, la tanda llenó los fósforos que faltaban en
      // las filas candidatas de estas etapas, así que el perfil ya se afirma y coincide con lo que certifica la
      // restricción (0,547-0,558 según la etapa). Antes era null porque había filas sin el número y solo defendía
      // la cota pesimista por abajo. Si una curaduría futura vuelve a dejar una candidata sin dato, el perfil cae
      // a null y la invariante sigue siendo la cota: se ancla la identidad perfil↔restricción, no la cifra.
      const foso = r.formulacion.restricciones.find((x) => x.metrica === "fósforo disponible")!;
      expect(r.formulacion.perfil!.fosforoDisponibleDmPct, `${e.stageKey} · fósforo sin certificar`).not.toBeNull();
      expect(r.formulacion.perfil!.fosforoDisponibleDmPct).toBeCloseTo(foso.obtenido!, 9);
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
      const curado = prepararCandidatos({ items: maestro, despensa: [], especie });
      expect(curado.descartes.some((d) => d.ig === "IG-117"), `IG-117 descartada para ${especie}`).toBe(false);

      // Rollback simulado de la etiqueta: la misma fila, solo con las aves que traía el nombre comercial. Si
      // este descarte desaparece, la factibilidad dejó de depender de la curación y hay que re-escribir la tanda.
      const sinCurar = maestro.map((i) => (i.id === "IG-117" ? { ...i, targetSpecies: aves } : i));
      const viejo = prepararCandidatos({ items: sinCurar, despensa: [], especie });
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
    frescoPctTalCual: 10, fincaPctTalCual: 10, costoKgMateriaSeca: 3294.1176470588, costoKgTalCual: 2800,
    // El bloque de conversión no mira el reparto por origen; el valor solo completa el tipo, coherente con un
    // 10 % de peso fresco que cuesta menos que su peso (un kilo de hoja rinde poca materia seca).
    cuotaFincaCosto: 0.064,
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
    // El puente de precio familiar sigue tasando lo verde por la mitad de su presentación seca (medido 01-ene con
    // `drizzle/0083`: el supuesto nombra 7 filas frescas re-tasadas desde su par deshidratada). Lo que cambió la
    // tanda de llenado es el óptimo: con los secos ya completos de fibra, energía y minerales, el LP cierra más
    // barato sin forraje y `sinAgua` queda en 0 % fresco —antes entraba un 8,11323 % que empataba con la mezcla
    // que declaraba finca—. Se ancla lo contractual (el puente re-tasa y lo dice) y la realidad medida nueva, no
    // la coincidencia de porcentaje entre las dos columnas.
    expect(sinAgua.formulacion.supuestos.join(" "))
      .toContain("se valoraron por debajo de su presentación deshidratada");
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
    // La recompensa por el agua es real: medido 01-ene, 152 g ya pasa el tope de la ventana 105–145, y `dentro`
    // lo refleja —la compensación dejó de ser un margen invisible—. Se exige la consistencia, no la cifra.
    expect(conForraje.ingesta?.dentro).toBe(conForraje.consumoDiarioGTalCual <= 145 + 1e-6);
  });

  it("cuando la ración compensada no cabe en el comedero, el texto nombra el comedero y manda bajar el porcentaje", async () => {
    /**
     * Las ramas de texto del ancla dependen de cuánto agua traiga hoy el maestro curado, así que ningún caso de
     * este bloque puede afirmarlas. Acá la ventana se achica a propósito —el tope pasa de 145 g a 109 g y se
     * declaran 108 g, que SÍ caben— de modo que la única forma de salir de la ventana es la compensación. Si
     * esta prueba pasa sin decir «comedero», la salida honesta que el productor necesita se cayó del motor.
     * Re-anclado 01-ene-2027 sobre el maestro curado (drizzle/0083+0085): el óptimo con `frescoMaxPct: 40` trae
     * 16,8875 % fresco y compensa 108 → 110 g; con el tope anterior (112) la salida ya no asomaba.
     */
    const confirmados: Record<string, string> = Object.fromEntries(
      NUTRITION_SETTINGS
        .filter((s) => s.definition.key.startsWith("nutrition.gallina_postura."))
        .map((s) => [s.definition.key, s.value]),
    );
    confirmados["nutrition.gallina_postura.dailyIntakeMaxG"] = "109";

    const r = await calcularRacion({
      especie: "gallina", stageKey: "gallina_postura", consumoDiarioGTalCual: 108, frescoMaxPct: 40,
      precioReferenciaKg: 2800, precioFincaKg: 200, sinReferencia: true,
      fuentes: { valoresConfirmados: confirmados, despensa: [] },
    });

    expect(r.etapa?.source, "la ventana no se está tomando de la configuración").toBe("Configuración de la granja");
    expect(r.formulacion.estado, `infeasible: ${r.formulacion.motivo}`).toBe("optimada");
    expect(r.formulacion.perfil!.frescoPctTalCual).toBeGreaterThan(0);
    // Lo declarado está adentro: si esto falla, la salida la provocó el input, no el agua.
    expect(r.consumoDeclaradoGTalCual).toBe(108);
    expect(r.consumoDiarioGTalCual).toBeGreaterThan(109);

    expect(r.ingesta!.dentro).toBe(false);
    expect(r.ingesta!.texto).toContain("está fuera de la ventana");
    expect(r.ingesta!.texto).toContain("109");
    const supuestos = r.formulacion.supuestos.join(" ");
    expect(supuestos).toContain("comedero");
    expect(supuestos).toContain(`${r.consumoDiarioGTalCual} g por ave`);
    expect(supuestos).toContain("109 g");
    // La salida reportada es la que se necesita, no la que cabe: recortar a 109 rompería la paridad de energía.
    expect(r.consumoDiarioGTalCual).not.toBe(109);
  });

  it("cuando la mezcla no trae agua, la compensación es identidad", () => {
    // Con el maestro lleno por `drizzle/0083`, la mezcla sin declarar finca cierra óptima sin fresca (0 %), así
    // que `sinAgua` es hoy también el caso de techo en cero: la compensación es identidad en las dos columnas.
    // El puente sigue re-tasando (ver ancla arriba); lo que cambió es que el óptimo ya no pide lo verde.
    expect(sinAgua.consumoDiarioGTalCual).toBe(sinAgua.consumoDeclaradoGTalCual);

    expect(sinForraje.consumoDiarioGTalCual).toBe(sinForraje.consumoDeclaradoGTalCual);
    expect(sinForraje.materiaSecaDiaG)
      .toBeCloseTo(sinForraje.consumoDiarioGTalCual * sinForraje.formulacion.perfil!.materiaSecaPct / 100, 6);
    expect(sinForraje.ingesta?.texto).toContain("125 g/día");
  });

  it("lo que se agrega es agua, no alimento: la materia seca del día casi no se mueve", () => {
    /**
     * La garantía que le importa al productor: compensar los gramos no es "dar de comer más balanceado". Si la
     * ración pasa de 125 a 147 g, los 147 deben seguir trayendo casi la misma materia seca que los 125 de la
     * mezcla concentrada. Medido 30-dic con `drizzle/0079`: 114,53 g de MS sin forraje contra 117,47 g con el 20 %
     * de forraje pedido —2,57 % de diferencia, que es intercambio de filas, no comida extra: el forraje entra
     * clavado en su techo (19,999 %) y las filas que lo rodean ya no son libres, cada una llega al suyo—. Sin
     * esta invariante, "compensar" habría sido simplemente inflar la ración.
     */
    const msAntes = sinForraje.materiaSecaDiaG!;
    const msDespues = conForraje.materiaSecaDiaG!;
    expect(conForraje.consumoDiarioGTalCual / conForraje.consumoDeclaradoGTalCual).toBeGreaterThan(1.05);
    expect(msDespues / msAntes).toBeGreaterThan(0.98);
    expect(msDespues / msAntes).toBeLessThan(1.03);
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

describe("el tope de uso solo ata a la especie para la que se citó", () => {
  /**
   * Medido 29-dic sobre `drizzle/0072`: de las 105 cláusulas `Uso: tope`, cero nombran al cuy y una al conejo
   * (IG-068); el resto salió de literatura aviar. Aun así el número se aplicaba a las siete especies, y con eso
   * un forraje que en un herbívoro de intestino grueso es base de la dieta quedaba clavado en 0,5 % de la MS
   * (IG-058) o en 5,6 % (IG-039). Con `drizzle/0073` cada fila trae las especies para las que se citó su techo
   * y el LP recibe `null` fuera de ellas —no «sin límite funcional», sino «sin tope curado para esta especie»,
   * que es lo que dice `supuestos`—.
   *
   * El efecto medido, sobre la despensa real de la granja (19 filas citadas por su IG): `cuy_cria` pasaba de
   * `infeasible` a `optimada` con 141 g en una ventana de 65-195 g, y `conejo_gazapo` de `infeasible` a 111 g
   * en una de 60-145 g. La gallina no se mueve: 129 g antes y después, porque sus techos siguen atándola.
   */

  it("un techo citado solo para aves no le llega atado al cuy", async () => {
    const { items } = await getFeedMasterSnapshot();
    const soloAves = items.filter((i) => i.maxInclusionPct !== null
      && (i.maxInclusionPctSpecies?.length ?? 0) > 0 && !i.maxInclusionPctSpecies!.includes("cuy"));
    expect(soloAves.length, "0073 no acotó la tanda aviar").toBeGreaterThan(50);

    const gallina = prepararCandidatos({ items, especie: "gallina", precioReferenciaKg: 1000 });
    const cuy = prepararCandidatos({ items, especie: "cuy", precioReferenciaKg: 1000 });
    const topeGallina = new Map(gallina.ingredientes.map((f) => [f.ig, f.maximoInclusionPct]));
    const topeCuy = new Map(cuy.ingredientes.map((f) => [f.ig, f.maximoInclusionPct]));
    // Se comparan solo las filas que de verdad entran a los dos pools: una descartada para cuy por especie o
    // por huecos de perfil no diría nada del techo.
    const enAmbas = soloAves.filter((i) => topeGallina.has(i.id) && topeCuy.has(i.id));
    expect(enAmbas.map((i) => i.id), "ninguna fila topada para aves sobrevive al embudo de cuy").not.toEqual([]);
    for (const fila of enAmbas) {
      expect(topeGallina.get(fila.id), `${fila.id} perdió su techo ante la gallina`).toBe(fila.maxInclusionPct);
      // `undefined`, no `null`: el contrato del formulador declara el techo como campo opcional
      // (`maximoInclusionPct?: number`, diet-formulator.ts:47) y `prepararCandidatos` ya convirtió el hueco.
      expect(topeCuy.get(fila.id), `${fila.id} llegó atada al cuy con un techo de ave`).toBeUndefined();
    }
  });

  it("el mineral que sí se curó para herbívoros conserva su techo en cuy", async () => {
    const { items } = await getFeedMasterSnapshot();
    const dcp = items.find((i) => i.id === "IG-117")!;
    expect(dcp.maxInclusionPctSpecies).toEqual(expect.arrayContaining(["cuy", "conejo"]));
    const paraCuy = prepararCandidatos({ items, especie: "cuy", precioReferenciaKg: 1000 });
    expect(paraCuy.ingredientes.find((f) => f.ig === "IG-117")?.maximoInclusionPct).toBe(dcp.maxInclusionPct);
  });

  it("las cuatro etapas de herbívoro caben en la ventana de ingesta de su etapa", async () => {
    for (const e of [
      { stageKey: "conejo_gazapo", especie: "conejo" },
      { stageKey: "conejo_engorde", especie: "conejo" },
      { stageKey: "cuy_cria", especie: "cuy" },
      { stageKey: "cuy_engorde", especie: "cuy" },
    ] as const) {
      const r = await calcularRacion({
        especie: e.especie, stageKey: e.stageKey, sinReferencia: true, precioReferenciaKg: 1000,
      });
      expect(r.formulacion.estado, `motivo: ${r.formulacion.motivo ?? "—"}`).toBe("optimada");
      expect(r.ingesta?.dentro, `${e.stageKey} quedó fuera del comedero de la etapa`).toBe(true);
      // `ResultadoCalculadora.etapa` no expone la ventana: se compara contra la tabla de la etapa, que es de
      // donde el motor la leyó.
      const ventana = NUTRITION_STAGES.find((s) => s.stageKey === e.stageKey)!;
      expect(r.consumoDiarioGTalCual).toBeGreaterThanOrEqual(ventana.dailyIntakeMinG!);
      expect(r.consumoDiarioGTalCual).toBeLessThanOrEqual(ventana.dailyIntakeMaxG!);
    }
  });
});

/**
 * El kilo de lo que SALE. La mezcla responde cuánto cuesta el kilo de alimento; lo que el productor decide con
 * eso es si le sale el kilo de huevo o de carne. El puente vive en `calcularRacion` —y no en cada pantalla— para
 * que la app y la calculadora abierta afirmen el mismo número de la misma mezcla.
 */
describe("el costo por kilo de producto sale de la mezcla calculada", () => {
  it("en postura convierte la ración en kg de huevo con su conversión y su fuente", async () => {
    const r = await calcularRacion({
      especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800, sinReferencia: true,
    });
    expect(r.formulacion.estado, `motivo: ${r.formulacion.motivo ?? "—"}`).toBe("optimada");
    expect(r.motivoSinProducto).toBeNull();
    expect(r.producto?.tipo).toBe("huevo");
    expect(r.producto!.gramosProductoDia).toBeGreaterThan(0);
    expect(r.producto!.conversionKgKg).toBeGreaterThan(0);
    // La aritmética que se muestra es la que se hizo: gramos echados ÷ gramos de producto, por el $/kg de LA mezcla.
    expect(r.producto!.costoKg).toBeCloseTo(r.producto!.conversionKgKg * r.formulacion.perfil!.costoKgTalCual, 6);
    expect(r.producto!.formula).toContain("de alimento al día");
    // Es una cifra heredada de la guía, no medición de la finca: sin fuente no se puede afirmar.
    expect(r.producto!.fuente.length).toBeGreaterThan(0);
  });

  it("en engorde convierte en kilo de carne, no en huevo", async () => {
    const r = await calcularRacion({ especie: "pollo", stageKey: "pollo_engorde", precioReferenciaKg: 2800 });
    expect(r.formulacion.estado, `motivo: ${r.formulacion.motivo ?? "—"}`).toBe("optimada");
    if (!r.producto) throw new Error(`sin kilo de producto: ${r.motivoSinProducto}`);
    expect(["canal", "vivo"]).toContain(r.producto.tipo);
    expect(r.producto.costoKg).toBeGreaterThan(0);
    expect(r.producto.etiqueta).toContain("carne");
  });

  it("nunca viajan las dos: o hay kilo de producto, o hay motivo", async () => {
    for (const e of [
      { especie: "gallina", stageKey: "gallina_postura" },
      { especie: "pollo", stageKey: "pollo_engorde" },
      { especie: "codorniz", stageKey: "codorniz_postura" },
    ] as const) {
      const r = await calcularRacion({ ...e, precioReferenciaKg: 2800, sinReferencia: true });
      expect((r.producto === null) !== (r.motivoSinProducto === null), `${e.stageKey} no dijo cuál de las dos`).toBe(true);
    }
  });

  it("sin etapa o sin ración no se inventa un margen: devuelve el motivo", () => {
    const sinEtapa = costoPorKgDeProducto({ especie: "gallina", etapa: null, gramosAlimentoDia: 120, costoKgAlimento: 2800 });
    expect(sinEtapa.producto).toBeNull();
    expect(sinEtapa.motivo).toContain("etapa");
    const etapa = NUTRITION_STAGES.find((x) => x.stageKey === "gallina_postura")!;
    const sinRacion = costoPorKgDeProducto({ especie: "gallina", etapa, gramosAlimentoDia: 0, costoKgAlimento: 0 });
    expect(sinRacion.producto).toBeNull();
    expect(sinRacion.motivo).toContain("ración que convertir");
  });
});
