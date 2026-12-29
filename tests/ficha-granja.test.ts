/**
 * Despensa de la granja → formulador, end-to-end sobre PostgreSQL.
 *
 * `ficha-perfil.test.ts` fija la regla de escala de proteína y de quién es cada número; este archivo prueba lo
 * que solo se ve con BD: que `leerDespensa` entrega las filas DE LA GRANJA QUE FORMULA (no todas las del
 * sistema —el `where farm_id` escrito es lo que se verifica, porque fuera del contexto de granja RLS no
 * filtra), que una fila es un saco y no una clase, que el convertidor de unidades llega al LP con el precio por
 * kilo correcto, y que la conversión medida (huevo y carne) se pesa con los registros de la propia granja.
 *
 * El defecto que previene es el que el productor nombra así: «no entiendo los números, cada vez son
 * diferentes». Dos sacos del mismo IG se reducían a uno por el orden de lectura y la despensa llegaba al
 * formulador con la cifra del catálogo encima. Ahora una fila es un saco con su propio número cuando la finca
 * lo digito, y uno que sigue al maestro cuando no — pero una sola de las dos cosas, nunca las dos.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "node:crypto";
import { readFileSync } from "node:fs";
import { eq, inArray } from "drizzle-orm";
import { db, pool } from "@/db";
import { runPendingMigrations } from "@/db/migrate-prod";
import {
  broilerBatches, eggProduction, farmLocations, feedInventory, feedMovements, farms,
} from "@/db/schema";
import { runWithFarmContext } from "@/db/tenant-context";
import { leerDespensa } from "@/lib/feeding/ficha-repository";
import { buscarReferenciaCarne, buscarReferenciaHuevo, prepararCandidatos } from "@/lib/feeding/diet-calculator";
import { loadEggFeedConversion } from "@/lib/analytics/measured-feed-conversion";
import type { StandardFeedItem } from "@/lib/feeding/standard-feed-catalog";

/** Fila del maestro como la entrega `getFeedMasterSnapshot`: acá interesan los nutrientes, no el enriquecimiento. */
function fila(p: Partial<StandardFeedItem> & { id: string; name: string }): StandardFeedItem {
  return {
    group: "Granos y cereales", botanicalName: null, presentation: null, origin: "comprado",
    sanitaryStatus: null, preparation: null, dryMatterPct: 88, crudeProteinDmPct: 20,
    energyKcalKgDm: 2900, calciumDmPct: 0.4, lysineDigDmPct: 2.5, metCysDigDmPct: 0.7,
    availablePhosphorusDmPct: 0.65, totalPhosphorusDmPct: 0.65, fatDmPct: 2, crudeFiberDmPct: 5,
    evidenceQuality: null, risks: null, sourceUrl: null, compositionNotes: null, priority: null,
    baseLabel: null, fraction: null, state: null, rowRole: "alimento", stateNote: null,
    compositionReviewedAt: null, publishedRange: null, fieldVerdict: null, fieldSources: null,
    defaultCategory: "Concentrado", defaultFeedType: "Otro", defaultUnit: "kg",
    crudeProteinAsFedPct: 18, missingCriticalFields: [], isBlocked: false,
    targetSpecies: ["gallina"], regionalNames: [], description: "", imageUrl: "",
    ...p,
  } as StandardFeedItem;
}

/** Ficha de despensa con los valores que digita el productor; `standardCatalogId` es lo que la ata al maestro. */
async function crearFicha(farmId: string, parte: Partial<typeof feedInventory.$inferInsert> = {}) {
  const [creada] = await runWithFarmContext(farmId, () => db.insert(feedInventory).values({
    name: "Ficha de prueba",
    category: "Concentrado",
    feedType: "Concentrado Aves",
    unit: "kg",
    currentStock: "40",
    costPerUnit: "2900",
    ...parte,
  }).returning());
  fichas.add(creada.id);
  return creada;
}

const granjas = new Set<string>();
const fichas = new Set<string>();

async function granjaDePrueba(slug: string) {
  const farmId = crypto.randomUUID();
  granjas.add(farmId);
  // Slug único por corrida: si una ejecución anterior quedó a medio limpiar, el `afterAll` no puede chocar con
  // una fila huérfana que ya no pertenece a esta prueba.
  await db.insert(farms).values({ id: farmId, slug: `${slug}-${farmId.slice(0, 8)}`, name: `Granja ${slug}` });
  return farmId;
}

beforeAll(async () => {
  await runPendingMigrations(pool);
}, 240_000);

afterAll(async () => {
  // Las fichas y las filas productivas de cada describe se borran antes (sus propios `afterAll`); acá cierra la
  // granja, que no tiene FK desde `farm_id`: por eso mismo hay que borrar en orden inverso, o quedan lotes
  // huérfanos que la próxima consulta sin filtro leerá como datos de la finca.
  if (fichas.size) await db.delete(feedInventory).where(inArray(feedInventory.id, [...fichas]));
  for (const farmId of granjas) await db.delete(farms).where(eq(farms.id, farmId));
});

describe("leerDespensa", () => {
  it("solo ve las fichas de la granja que formula", async () => {
    const mia = await granjaDePrueba("ficha-mia");
    const otra = await granjaDePrueba("ficha-otra");
    await crearFicha(mia, { standardCatalogId: "IG-001", dryMatterPct: "89", crudeProteinPct: "17.5" });
    await crearFicha(otra, { standardCatalogId: "IG-002", dryMatterPct: "89", crudeProteinPct: "18" });

    const leidas = await leerDespensa(mia);
    expect(leidas).toHaveLength(1);
    expect(leidas[0].ig).toBe("IG-001");
    expect(leidas.some((f) => f.ig === "IG-002")).toBe(false);
  });

  /**
   * Mismo inquilino, otra columna. El precio viaja con la fila desde que `cargarPreciosPorKilo` desapareció: sin
   * el `farm_id` escrito, la mezcla de una finca se valora con lo que pagó la vecina.
   */
  it("el precio de bodega tampoco cruza a la granja de al lado", async () => {
    const mia = await granjaDePrueba("precio-mia");
    const otra = await granjaDePrueba("precio-otra");
    await crearFicha(mia, { standardCatalogId: "IG-001", costPerUnit: "2900", unit: "kg" });
    await crearFicha(otra, { standardCatalogId: "IG-002", costPerUnit: "7700", unit: "kg" });

    const leidas = await runWithFarmContext(mia, () => leerDespensa());
    expect(leidas.map((f) => [f.ig, f.precioKgTalCual])).toEqual([["IG-001", 2900]]);
  });

  /** El bulto es la unidad con la que se compra; el LP piensa en kilo. La conversión vive en la lectura, no en cada consumidor. */
  it("convierte el precio a kilo con la unidad del propio saco", async () => {
    const farmId = await granjaDePrueba("precio-bulto");
    await crearFicha(farmId, { standardCatalogId: "IG-001", unit: "bulto", costPerUnit: "116000" });
    await crearFicha(farmId, { standardCatalogId: "IG-002", unit: "libra", costPerUnit: "1450" });

    const leidas = await leerDespensa(farmId);
    expect(leidas.map((f) => f.precioKgTalCual).sort()).toEqual([2900, 2900]);
  });

  /**
   * IG-004 en Granja Iwagé: Pollitas Iniciación $3.200 y Pollo Inicio $3.100. Antes se reducían a una ficha por
   * `updated_at` —el orden de lectura, no una decisión— y la pantalla contaba «un ingrediente». Aquí son dos
   * filas con su propio precio, y la marca IG-004 agrupa a las dos cuando el usuario la toca.
   */
  it("dos sacos del mismo ingrediente son dos filas, no un empate a descifrar", async () => {
    const farmId = await granjaDePrueba("dos-sacos");
    await crearFicha(farmId, {
      standardCatalogId: "IG-004", name: "Pollitas Iniciación", costPerUnit: "3200",
      dryMatterPct: "89", crudeProteinPct: "22", energyKcalKgDm: "3050", calciumDmPct: "1.2",
    });
    await crearFicha(farmId, {
      standardCatalogId: "IG-004", name: "Pollo Inicio", costPerUnit: "3100",
      dryMatterPct: "88", crudeProteinPct: "16", energyKcalKgDm: "3100", calciumDmPct: "1.1",
    });

    const despensa = await leerDespensa(farmId);
    // Ordenadas por precio: cuál sale primero de la BD lo decide la colación y no es parte del contrato.
    const porPrecio = <T extends { nombre: string; precio: number }>(filas: readonly T[]) =>
      [...filas].sort((a, b) => a.precio - b.precio).map((f) => `${f.nombre} $${f.precio}`);
    expect(porPrecio(despensa.map((f) => ({ nombre: f.nombre, precio: f.precioKgTalCual! })))).toEqual([
      "Pollo Inicio $3100", "Pollitas Iniciación $3200",
    ]);

    const { ingredientes, clavesPorMarca } = prepararCandidatos({
      items: [], despensa, especie: "gallina",
    });
    expect(porPrecio(ingredientes.map((f) => ({ nombre: f.nombre, precio: f.precioKgTalCual }))))
      .toEqual(["Pollo Inicio $3100", "Pollitas Iniciación $3200"]);
    // La marca que el usuario toca en la pantalla es IG-004 y representa a las dos bolsas, no a la más reciente.
    expect(clavesPorMarca.get("IG-004")).toEqual(despensa.map((f) => f.clave));
  });

  it("una ficha sin ingrediente vinculado es una fila de la despensa", async () => {
    const farmId = await granjaDePrueba("ficha-suelta");
    await crearFicha(farmId, {
      name: "Sobra de pan del panadero", dryMatterPct: "90", crudeProteinPct: "9",
      energyKcalKgDm: "2500", calciumDmPct: "0.5",
    });
    await crearFicha(farmId, { standardCatalogId: "IG-115", dryMatterPct: "99", crudeProteinPct: "0" });

    const despensa = await leerDespensa(farmId);
    expect(despensa).toHaveLength(2);
    const suelta = despensa.find((f) => f.ig === null)!;
    expect(suelta.nombre).toBe("Sobra de pan del panadero");
    // Sin clase del catálogo no hay nada que eclipsar ni código que mostrar: la fila existe por sí misma.
    const { ingredientes } = prepararCandidatos({ items: [], despensa, especie: "gallina" });
    expect(ingredientes).toHaveLength(1);
    expect(ingredientes[0].nombre).toBe("Sobra de pan del panadero");
    // Sin clase del catálogo no hay código que mostrar al lado del nombre; la clave de fila sigue siendo el id del saco.
    expect(ingredientes[0].clase).toBeNull();
  });

  it("lee los decimales como número y deja el hueco como hueco", async () => {
    const farmId = await granjaDePrueba("ficha-huecos");
    await crearFicha(farmId, { standardCatalogId: "IG-058", dryMatterPct: "26", crudeProteinPct: "5.2" });

    const [leida] = await leerDespensa(farmId);
    expect(leida.perfil.dryMatterPct).toBe(26);
    expect(leida.perfil.crudeProteinDmPct).toBe(20);   // 5,2 ÷ 0,26: convertido con el %MS de su propia fila
    expect(leida.perfil.energyKcalKgDm).toBeNull();
    expect(leida.perfil.calciumDmPct).toBeNull();
    expect(leida.escala).toBe("fresco");
    expect(leida.proteinaConvertida).toBe(true);
    expect(leida.nombre).toBe("Ficha de prueba");
  });

  /**
   * La fusión ya materializó la proteína en base seca (`crude_protein_dm_pct`). Donde el productor no digita
   * `crude_protein_pct` —o donde la ficha viene de una carga que solo escribió el número convertido— la lectura
   * toma esa columna: es el mismo número, una sola vez, sin volver a convertir.
   */
  it("usa la proteína ya convertida que dejó la fusión", async () => {
    const farmId = await granjaDePrueba("ficha-fusionada");
    await crearFicha(farmId, {
      standardCatalogId: "IG-001", crudeProteinPct: null, crudeProteinDmPct: "22", proteinBasis: "ms",
      dryMatterPct: "89",
    });

    const [leida] = await leerDespensa(farmId);
    expect(leida.perfil.crudeProteinDmPct).toBe(22);
    expect(leida.escala).toBe("ms");
    expect(leida.proteinaConvertida).toBe(false);
  });
});

describe("la despensa nace filtrada por granja dentro de la consulta", () => {
  /**
   * Aserción de fuente, no de comportamiento: el `where farm_id` va escrito en cada consulta y no se delega en el
   * esquema. En producción RLS sí aplica —el rol de la app es `capturas_tenant`, sin superusuario ni BYPASSRLS—,
   * pero un superusuario ve las fichas de todas las granjas por mucho `app.current_farm_id` que haya: medido con
   * SQL directo, la consulta devolvió las 19 fichas de la granja demo. Lo que se verifica acá es que el filtro no
   * depende de quién conecta.
   */
  const repositorio = readFileSync("src/lib/feeding/ficha-repository.ts", "utf8");
  const calculador = readFileSync("src/lib/feeding/diet-calculator.ts", "utf8");

  function cuerpoDe(fuente: string, firma: string): string {
    const inicio = fuente.indexOf(firma);
    const siguiente = fuente.indexOf("\nexport ", inicio + 10);
    return siguiente === -1 ? fuente.slice(inicio) : fuente.slice(inicio, siguiente);
  }

  it("la lectura de la despensa filtra por granja", () => {
    expect(cuerpoDe(repositorio, "export async function leerDespensa")).toContain("feedInventory.farmId");
  });

  it("la densidad de lo consumido filtra por granja igual", () => {
    expect(cuerpoDe(calculador, "export async function densidadDeLoConsumido")).toContain("feedInventory.farmId");
  });
});

describe("el motor arma el pool con las filas de la despensa", () => {
  it("una fila reemplaza a su clase del catálogo: no aparecen dos veces", async () => {
    const farmId = await granjaDePrueba("reemplaza-clase");
    await crearFicha(farmId, {
      standardCatalogId: "IG-001", name: "Concentrado del saco", dryMatterPct: "89", crudeProteinPct: "17.5",
      energyKcalKgDm: "3050", calciumDmPct: "3.5",
      // Lo que el productor digita del garante del saco. `profile_source` es lo que separa un número propio de
      // una copia del catálogo: sin esta marca, la fila no tiene autoridad para contradecir al maestro.
      profileSource: {
        dryMatterPct: "ficha", crudeProteinDmPct: "ficha", energyKcalKgDm: "ficha", calciumDmPct: "ficha",
      },
    });
    const items = [
      fila({ id: "IG-001", name: "Concentrado Postura (catálogo)" }),
      fila({ id: "IG-115", name: "Caliza", dryMatterPct: 99, crudeProteinDmPct: 0, energyKcalKgDm: 0, calciumDmPct: 38.5 }),
    ];

    const { ingredientes } = prepararCandidatos({ items, despensa: await leerDespensa(farmId), especie: "gallina" });
    // La clase IG-001 del catálogo quedó tapada por la fila; IG-115, que la granja no registró, sigue disponible.
    expect(ingredientes.map((f) => f.nombre)).toEqual(["Concentrado del saco", "Caliza"]);
    expect(ingredientes[0].proteinaDmPct).toBe(17.5);
    expect(ingredientes[0].energiaKcalKgDm).toBe(3050);
    // Lo que la fila no declaró lo pone el maestro: la lisina no se digita y no por eso la fila llega vacía.
    expect(ingredientes[0].lisinaDmPct).toBe(2.5);
  });

  /**
   * Dos contratos, y la unificación del 29-dic decide el segundo. Un saco vinculado a una clase NO declarada
   * lleva copia, no afirmación: manda el maestro y el hueco del espejo lo cierra el catálogo, que es justamente
   * lo que elimina la segunda tabla como fuente. Lo que la granja declaró como suyo (`profile_source`) sigue
   * intacto —el saco que llegó es el saco que ella pesó— y una fila sin clase, que el catálogo no conoce, sigue
   * nombrando su hueco en vez de rellenarlo con un número ajeno. Ese era el defecto que el productor reclamaba:
   * «no entiendo los números, cada vez son diferentes».
   */
  it("el hueco de un saco sin declarar lo cierra el maestro; el de una fila de la finca se nombra", async () => {
    const farmId = await granjaDePrueba("hueco-estricto");
    const saco = await crearFicha(farmId, {
      standardCatalogId: "IG-001", name: "Concentrado del saco", dryMatterPct: "89", crudeProteinPct: "17.5",
      calciumDmPct: "3.5",
    });
    const items = [fila({ id: "IG-001", name: "Concentrado Postura (catálogo)" })];

    const { ingredientes } = prepararCandidatos({
      items, despensa: await leerDespensa(farmId), especie: "gallina",
    });
    // La energía la publica el maestro y la fila no la digito: entra el número del catálogo, no un descarte por
    // un hueco que la granja no abrió.
    expect(ingredientes.map((i) => i.ig)).toEqual([saco.id]);
    expect(ingredientes[0].energiaKcalKgDm).toBe(2900);

    // La fila sin `standard_catalog_id` es solo de la finca: no hay maestro que la complete, así que el hueco se
    // dice y se dice dónde falta.
    const finca = await crearFicha(farmId, {
      standardCatalogId: null, name: "Subproducto del molino", dryMatterPct: "88", crudeProteinPct: "20",
      calciumDmPct: "0.4",
    });
    const sinClase = prepararCandidatos({ items, despensa: await leerDespensa(farmId), especie: "gallina" });
    expect(sinClase.descartes.map((d) => d.ig)).toContain(finca.id);
    const descarte = sinClase.descartes.find((d) => d.ig === finca.id)!;
    expect(descarte.clase, "una fila sin clase no puede atribuirse a un IG").toBeNull();
    expect(descarte.motivo).toContain("energía");
    expect(descarte.motivo).toContain("en tu ficha");
  });

  /**
   * La fila de la despensa no es el único mundo: lo que la granja no registró sigue siendo formulable con el
   * catálogo curado. Sin esto, la fusión obligaría a digitar las 126 filas antes de poder calcular nada.
   */
  it("las clases sin ficha siguen entrando, con el precio indicado", async () => {
    const farmId = await granjaDePrueba("sin-ficha");
    const items = [fila({ id: "IG-001", name: "Concentrado Postura" })];

    const conPrecio = prepararCandidatos({
      items, despensa: await leerDespensa(farmId), especie: "gallina", precioReferenciaKg: 2500,
    });
    expect(conPrecio.ingredientes).toHaveLength(1);
    expect(conPrecio.ingredientes[0].precioKgTalCual).toBe(2500);
    expect(conPrecio.conPrecioDeBodega.size).toBe(0);
    // Una clase del catálogo no tiene ficha que nombrar: la procedencia solo existe para las filas de la finca.
    expect(conPrecio.origenes.size).toBe(0);

    const sinPrecio = prepararCandidatos({ items, despensa: await leerDespensa(farmId), especie: "gallina" });
    // Sin precio no se borra la fila: llega al LP con costo 0 y ahí se excluye por «sin precio de bodega». El
    // motor no decide que el alimento no exista; el optimador dice que no lo compra.
    expect(sinPrecio.ingredientes).toHaveLength(1);
    expect(sinPrecio.ingredientes[0].precioKgTalCual).toBe(0);
    expect(sinPrecio.conPrecioDeBodega.size).toBe(0);
  });
});

/**
 * La otra mitad del mismo defecto. `leerDespensa` ya filtra por granja; lo que se suma acá es lo MEDIDO, que se
 * lee en `egg_production`, `feed_movements` y `broiler_batches`. Los números están elegidos para que la lectura
 * cruzada no coincida con ninguna correcta: huevo 2,00 (la mía), 5,00 (la otra) y 4,00 (el promedio que sale de
 * agregarlas).
 *
 * Las escrituras corren dentro de `runWithFarmContext` y las lecturas FUERA. Es a propósito: una lectura
 * ambientada quedaría filtrada por el esquema y la prueba pasaría sin el `where farm_id`. Lo que se verifica es
 * el filtro escrito en la consulta —que es justamente lo que estaba faltando en la conversión medida.
 */
describe("la conversión medida tampoco cruza a la granja de al lado", () => {
  const DIA = "2026-10-15";
  /** Fechas fijas en el pasado: los lotes de otras pruebas arrancan «hoy» y `loadMeasuredGrowth` los descarta. */
  const dia = (offset: number) => new Date(Date.UTC(2026, 9, 15 + offset)).toISOString().slice(0, 10);
  const HASTA = dia(3);
  const fechaCon = (desde: string, offset: number) =>
    new Date(Date.parse(`${desde}T00:00:00Z`) + offset * 86400000).toISOString().slice(0, 10);

  const movimientos = new Set<string>();
  const puestas = new Set<string>();
  const lotes = new Set<string>();
  const galpones = new Set<string>();

  afterAll(async () => {
    if (movimientos.size) await db.delete(feedMovements).where(inArray(feedMovements.id, [...movimientos]));
    if (puestas.size) await db.delete(eggProduction).where(inArray(eggProduction.id, [...puestas]));
    if (lotes.size) await db.delete(broilerBatches).where(inArray(broilerBatches.id, [...lotes]));
    if (galpones.size) await db.delete(farmLocations).where(inArray(farmLocations.id, [...galpones]));
  });

  /** Postura de un día con su consumo: `loadEggFeedConversion` solo entrega cifra si cada clave de huevo tiene alimento. */
  async function granjaDePostura(slug: string, codigo: string, huevos: number, consumoKg: string,
    tipo: "consumo_manual" | "consumo_programa" = "consumo_manual") {
    const farmId = await granjaDePrueba(slug);
    const ficha = await crearFicha(farmId, {
      name: `Postura ${codigo}`, unit: "kg", dryMatterPct: "88", crudeProteinPct: "17",
      energyKcalKgDm: "2900", calciumDmPct: "3.5",
    });
    await runWithFarmContext(farmId, async () => {
      const [galpon] = await db.insert(farmLocations)
        .values({ code: `GAL-${codigo}`, name: `Galpón ${codigo}`, type: "galpon" })
        .returning({ id: farmLocations.id });
      galpones.add(galpon.id);
      const [mov] = await db.insert(feedMovements).values({
        feedId: ficha.id, quantity: consumoKg, isEntry: false, movementType: tipo,
        autoGenerated: tipo === "consumo_programa",
        productionPurpose: "postura_huevo", species: "gallina", locationId: galpon.id, date: DIA,
      }).returning({ id: feedMovements.id });
      movimientos.add(mov.id);
      const [puesta] = await db.insert(eggProduction).values({
        date: DIA, species: "gallina", locationId: galpon.id, totalCollected: huevos, averageEggWeightG: "60",
      }).returning({ id: eggProduction.id });
      puestas.add(puesta.id);
    });
    return farmId;
  }

  /** Lote de engorde con consumo continuo desde su arranque: sin día completo `loadMeasuredGrowth` lo descarta. */
  async function granjaDeEngorde(slug: string, codigo: string, desde: string, dias: number, kgPorDia: string,
    pesos: { iniciales: string; final: string },
    tipo: "consumo_manual" | "consumo_programa" = "consumo_manual") {
    const farmId = await granjaDePrueba(slug);
    const ficha = await crearFicha(farmId, {
      name: `Engorde ${codigo}`, unit: "kg", dryMatterPct: "88", crudeProteinPct: "20",
      energyKcalKgDm: "3100", calciumDmPct: "1.0",
    });
    await runWithFarmContext(farmId, async () => {
      const [lote] = await db.insert(broilerBatches).values({
        code: codigo, breed: "Ross 308", startDate: desde, initialQuantity: 100, currentQuantity: 100,
        initialLiveWeightKg: pesos.iniciales, avgWeightKg: pesos.final,
      }).returning({ id: broilerBatches.id });
      lotes.add(lote.id);
      for (let i = 0; i < dias; i++) {
        const [mov] = await db.insert(feedMovements).values({
          feedId: ficha.id, quantity: kgPorDia, isEntry: false, movementType: tipo,
          autoGenerated: tipo === "consumo_programa",
          species: "pollo", batchId: lote.id, date: fechaCon(desde, i),
        }).returning({ id: feedMovements.id });
        movimientos.add(mov.id);
      }
    });
    return farmId;
  }

  it("la conversión de huevo suma solo los huevos y el alimento de la granja", async () => {
    // 100 huevos de 60 g = 6 kg de huevo con 12 kg de alimento → 2,00. La vecina: 200 × 60 g = 12 kg con 60 kg → 5,00.
    const mia = await granjaDePostura("conv-mia", "MIA", 100, "12");
    const otra = await granjaDePostura("conv-otra", "OTRA", 200, "60");

    expect(await loadEggFeedConversion(DIA, DIA, mia)).toBeCloseTo(2, 6);
    expect(await loadEggFeedConversion(DIA, DIA, otra)).toBeCloseTo(5, 6);
  });

  it("la referencia cárnica nombra el lote de la granja que formula", async () => {
    // La mía arranca el día 15 y come 37,5 kg los cuatro días: 150 kg / (100 × 1,7 − 20) kg = 1,00.
    // La vecina arranca el 18 —la fecha más reciente, la que ganaba el desempate sin filtro— y sale en 2,00.
    const mia = await granjaDeEngorde("carne-mia", "CARNE-MIA", dia(0), 4, "37.5",
      { iniciales: "20", final: "1.7" });
    const otra = await granjaDeEngorde("carne-otra", "CARNE-OTRA", dia(3), 1, "220",
      { iniciales: "10", final: "1.2" });

    const miaRef = await buscarReferenciaCarne({ especie: "pollo", hasta: HASTA, farmId: mia });
    expect(miaRef, "la granja tiene un lote medido: no puede devolver null").not.toBeNull();
    expect(miaRef!.fcr).toBeCloseTo(1, 6);
    expect(miaRef!.fuente).toContain("CARNE-MIA");
    // La dieta de referencia también es de la granja: si el consumo pesado viniera de otro saco, faltaría densidad.
    expect(miaRef!.densidad).not.toBeNull();
    expect(miaRef!.motivoSinDensidad).toBeNull();

    const otraRef = await buscarReferenciaCarne({ especie: "pollo", hasta: HASTA, farmId: otra });
    expect(otraRef!.fcr).toBeCloseTo(2, 6);
    expect(otraRef!.fuente).toContain("CARNE-OTRA");
  });

  it("la referencia de huevo llega con la dieta medida en la propia finca", async () => {
    const farmId = await granjaDePostura("conv-ref", "REF", 100, "12");

    const ref = await buscarReferenciaHuevo({ especie: "gallina", desde: DIA, hasta: DIA, farmId });
    expect(ref, "la granja registró su día: no puede devolver null").not.toBeNull();
    expect(ref!.fcr).toBeCloseTo(2, 6);
    expect(ref!.densidad).not.toBeNull();
    expect(ref!.motivoSinDensidad).toBeNull();

    // La densidad que escala esa conversión es la de sus propios sacos (2900 kcal/kg MS al 88 % de materia seca).
    // Pesarla con los consumos de otra finca daría una dieta de referencia ajena, que es lo que invalida el FCR.
    expect(ref!.densidad!.energiaKcalKgDm).toBeCloseTo(2900, 6);
    expect(ref!.densidad!.materiaSecaPct).toBeCloseTo(88, 6);
  });

  /**
   * El otro filtro que dejaba la conversión en «—»: las tres lecturas medidas exigían `consumo_manual`. Medido en
   * producción, Granja Iwagé tiene 648 consumos de programa y ni uno manual, así que ninguna granja que alimente
   * con programa pesaba en su propia referencia. `runProgram` ya descarta el día que tiene registro manual, por
   * eso contar los dos tipos (los que `FEED_ECONOMIC_CONSUMPTION_TYPES` usa en todo el resto de la app) no duplica.
   */
  it("el consumo que registró el programa también pesa en la referencia medida", async () => {
    const postura = await granjaDePostura("conv-prog", "PROG", 100, "12", "consumo_programa");
    expect(await loadEggFeedConversion(DIA, DIA, postura)).toBeCloseTo(2, 6);

    const carne = await granjaDeEngorde("carne-prog", "CARNE-PROG", dia(5), 1, "220",
      { iniciales: "10", final: "1.2" }, "consumo_programa");
    const ref = await buscarReferenciaCarne({ especie: "pollo", hasta: dia(5), farmId: carne });
    expect(ref, "el lote comió su ración de programa: la conversión existe").not.toBeNull();
    expect(ref!.fcr).toBeCloseTo(2, 6);
  });
});
