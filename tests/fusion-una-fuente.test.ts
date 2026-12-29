/**
 * Una sola fuente de números para el formulador (28-dic-2026).
 *
 * El defecto que cierra este archivo es el que el productor ve como «los números cambian solos»: la mezcla se
 * arma con los nutrientes del catálogo (`feed_master_items`) y el precio de la ficha (`feed_inventory`). Dos
 * tablas, dos dueños, y una edición en cualquiera de las dos mueve la ración de mañana sin que nadie toque la
 * finca. Estos contratos afirman el comportamiento nuevo, que no deja margen de interpretación:
 *
 * 1. La fila de la mezcla se llama como la llamó el productor, no como la llama el catálogo.
 * 2. Una ficha sin vínculo al catálogo es un ingrediente tan válido como cualquier otro: la despensa no se
 *    limita a lo que alguien curó.
 * 3. Cambiar un número del catálogo no cambia la mezcla de la granja.
 * 4. La fusión rellena huecos y no pisa lo digitado.
 * 5. La fusión es idempotente y en seco no escribe.
 * 6. Un saco registrado hoy nace con los mismos números que tendría si lo hubiera pasado la tanda: el alta no
 *    puede dejar una fila coja, porque una fila coja eclipsea a su clase del catálogo y la hace desaparecer.
 *
 * Corre contra PostgreSQL (no hay arnés de render) y con granjas propias, sembradas aquí, para que ningún dato
 * de otra finca entre en el resultado. Las filas del maestro que se tocan se restauran en el mismo test.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import crypto from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { eq, inArray } from "drizzle-orm";
import { db, pool } from "@/db";
import { runPendingMigrations } from "@/db/migrate-prod";
import { farms, feedInventory, feedMasterItems } from "@/db/schema";
import { runWithFarmContext } from "@/db/tenant-context";
import { getSessionUser } from "@/lib/auth";
import { POST as feedPost } from "@/app/api/produccion/alimentacion/route";
import { calcularRacion } from "@/lib/feeding/diet-calculator";
import { fusionarFichasConCatalogo, fusionarFichaRecien } from "@/lib/feeding/fusion-catalogo";

const granjas = new Set<string>();
const fichas = new Set<string>();

/** Etapa de gallina en postura, leída del libro: el piso de calcio es lo que hace cara a la caliza. */
const ETAPA = "gallina_postura";

async function granjaNueva(slug: string) {
  const farmId = crypto.randomUUID();
  granjas.add(farmId);
  await db.insert(farms).values({ id: farmId, slug: `${slug}-${farmId.slice(0, 8)}`, name: `Granja ${slug}` });
  return farmId;
}

async function sembrar(farmId: string, parte: Partial<typeof feedInventory.$inferInsert>) {
  const [fila] = await runWithFarmContext(farmId, () => db.insert(feedInventory).values({
    name: "Ficha", category: "Concentrado", feedType: "Otro", unit: "kg",
    currentStock: "40", costPerUnit: "2800",
    dryMatterPct: "90", crudeProteinPct: "18", energyKcalKgDm: "3000",
    calciumDmPct: "3.8", availablePhosphorusDmPct: "0.5", crudeFiberDmPct: "5",
    ...parte,
  }).returning());
  fichas.add(fila.id);
  return fila;
}

/** Los números de la fila, como quedan después de fusionar: es lo que la pantalla va a mostrar. */
async function leerFicha(farmId: string) {
  const [fila] = await db.select({
    materiaSeca: feedInventory.dryMatterPct,
    proteinaDigitada: feedInventory.crudeProteinPct,
    proteinaMateriaSeca: feedInventory.crudeProteinDmPct,
    escala: feedInventory.proteinBasis,
    energia: feedInventory.energyKcalKgDm,
    calcio: feedInventory.calciumDmPct,
    fosforo: feedInventory.availablePhosphorusDmPct,
    fibra: feedInventory.crudeFiberDmPct,
    tope: feedInventory.maxInclusionPct,
    procedencia: feedInventory.profileSource,
  }).from(feedInventory).where(eq(feedInventory.farmId, farmId)).orderBy(feedInventory.name);
  return fila ?? null;
}

/** Fija la fibra del catálogo IG-001 mientras corre el bloque y devuelve lo que había antes. */
async function conFibraDelCatalogo(valor: string | null, fn: () => Promise<void>) {
  const original = (await db.select({ v: feedMasterItems.crudeFiberDmPct })
    .from(feedMasterItems).where(eq(feedMasterItems.id, "IG-001")))[0]?.v ?? null;
  try {
    await db.update(feedMasterItems).set({ crudeFiberDmPct: valor }).where(eq(feedMasterItems.id, "IG-001"));
    await fn();
  } finally {
    await db.update(feedMasterItems).set({ crudeFiberDmPct: original }).where(eq(feedMasterItems.id, "IG-001"));
  }
}

/** La mezcla como la vería la pantalla: estado, líneas con su nombre y el costo por kilo de materia seca. */
async function mezclar(farmId: string) {
  const r = await runWithFarmContext(farmId, () => calcularRacion({
    especie: "gallina", stageKey: ETAPA, sinReferencia: true,
  }));
  return {
    estado: r.formulacion.estado,
    lineas: r.formulacion.lineas.map((l) => l.nombre),
    costo: r.formulacion.perfil
      ? Math.round(r.formulacion.lineas.reduce(
        (s, l) => s + l.costoPorKilogramoMateriaSeca * l.fraccionMateriaSecaPct / 100, 0))
      : null,
    resultado: r,
  };
}

beforeAll(async () => {
  await runPendingMigrations(pool);
}, 240_000);

afterAll(async () => {
  if (fichas.size) await db.delete(feedInventory).where(inArray(feedInventory.id, [...fichas]));
  for (const farmId of granjas) await db.delete(farms).where(eq(farms.id, farmId));
});

describe("la despensa de la granja es la única fuente del cálculo", () => {
  it("la fila de la mezcla lleva el nombre que le puso el productor", async () => {
    const farmId = await granjaNueva("nombre-ficha");
    await sembrar(farmId, {
      standardCatalogId: "IG-001", name: "Concentrado Postura 20+ (bolsa azul del molinero)",
    });

    const m = await mezclar(farmId);
    expect(m.estado, `motivo: ${m.resultado.formulacion.motivo ?? "—"}`).toBe("optimada");
    expect(m.lineas).toEqual(["Concentrado Postura 20+ (bolsa azul del molinero)"]);
  });

  it("una ficha sin catálogo detrás es un ingrediente y puede sola con la ración", async () => {
    const farmId = await granjaNueva("sin-catalogo");
    await sembrar(farmId, { name: "Sobra de pan del panadero", standardCatalogId: null, costPerUnit: "600" });
    await sembrar(farmId, { standardCatalogId: "IG-001", name: "Concentrado caro", costPerUnit: "29000" });

    const m = await mezclar(farmId);
    // El pan cuesta una fracción y cumple solo: si el motor sigue dependiendo del catálogo, esta fila no
    // existe para él y la mezcla sale con el concentrado caro.
    expect(m.estado, `motivo: ${m.resultado.formulacion.motivo ?? "—"}`).toBe("optimada");
    expect(m.lineas).toEqual(["Sobra de pan del panadero"]);
    expect(m.costo!).toBeLessThan(2000);
  });

  it("tocar un número del catálogo no mueve la mezcla de la granja", async () => {
    const farmId = await granjaNueva("maestro-sordo");
    await sembrar(farmId, { standardCatalogId: "IG-001", name: "Concentrado Postura", crudeFiberDmPct: null });
    // La ficha no declara fibra y el catálogo sí: hoy ese número viaja del catálogo a la mezcla en cada
    // petición, y si mañana el catálogo cambia la ración cambia sola. Fusionada, la fibra vive en la ficha.
    await conFibraDelCatalogo("5", async () => {
      await fusionarFichasConCatalogo(farmId);
      expect((await leerFicha(farmId))!.fibra).toBe("5.00");

      const antes = await mezclar(farmId);
      expect(antes.estado, "la fibra copiada a la ficha debe alcanzar para formular").toBe("optimada");

      await conFibraDelCatalogo("99", async () => {
        const despues = await mezclar(farmId);
        expect(despues.estado).toBe(antes.estado);
        expect(despues.lineas).toEqual(antes.lineas);
        expect(despues.costo).toBe(antes.costo);
      });
    });
  });

  it("la fusión no pisa el número que digitó el productor", async () => {
    const farmId = await granjaNueva("no-pisar");
    await sembrar(farmId, { standardCatalogId: "IG-001", name: "Concentrado del saco", crudeFiberDmPct: "12" });
    await conFibraDelCatalogo("5", async () => {
      const r = await fusionarFichasConCatalogo(farmId);
      expect(r.actualizadas, "la proteína sí se materializa, así que la fila se toca").toBeGreaterThan(0);
      expect((await leerFicha(farmId))!.fibra).toBe("12.00");
    });
  });

  it("correrla dos veces da la misma fila y en seco no escribe nada", async () => {
    const farmId = await granjaNueva("idempotente");
    await sembrar(farmId, {
      standardCatalogId: "IG-002", name: "Concentrado pre-postura", dryMatterPct: "88", crudeProteinPct: "20",
    });
    const antes = await leerFicha(farmId);

    const enSeco = await fusionarFichasConCatalogo(farmId, { dryRun: true });
    expect(enSeco.dryRun).toBe(true);
    expect(enSeco.fichas).toBe(1);
    expect(await leerFicha(farmId)).toEqual(antes);

    await fusionarFichasConCatalogo(farmId);
    const primera = await leerFicha(farmId);
    // La proteína del saco, en su propia escala, ya está convertida y guardada: 20 % sobre un 88 % de MS de
    // alimento seco es 20 % en materia seca. Es el número que el LP usa sin volver a calcular nada.
    expect(primera.proteinaMateriaSeca).toBe("20.00");
    expect(primera.escala).toBe("ms");
    expect(primera.procedencia).toMatchObject({ crudeProteinDmPct: "ficha" });

    await fusionarFichasConCatalogo(farmId);
    expect(await leerFicha(farmId)).toEqual(primera);
  });
});

/**
 * El contrato que falta cuando la fusión es solo una tanda: lo que se registra mañana. Un alta nueva copia los
 * nutrientes del catálogo en las columnas de bodega, pero el tope de uso y la escala de la proteína no viajan,
 * y `profile_source` queda vacío —o sea, la pantalla no puede decir de dónde salió cada número—. Peor todavía:
 * una fila coja eclipsea a su clase del catálogo (es lo que significa «una fila, un ingrediente»), así que
 * registrar un saco quitaría de la mezcla el ingrediente que representa.
 */
describe("el alta de un saco nace fusionada", () => {
  it("hereda el tope de uso del catálogo y deja escrito quién manda en cada número", async () => {
    const farmId = await granjaNueva("alta-tope");
    const [creada] = await runWithFarmContext(farmId, () => db.insert(feedInventory).values({
      name: "Carbonato de la ferretería", standardCatalogId: "IG-115", category: "Preparados", feedType: "Otro",
      unit: "kg", currentStock: "40", costPerUnit: "3700",
      dryMatterPct: "99", crudeProteinPct: "0", energyKcalKgDm: "0", calciumDmPct: "38.5",
    }).returning());
    fichas.add(creada.id);
    expect((await leerFicha(farmId))!.tope, "el alta no trajo tope").toBeNull();

    await fusionarFichaRecien(db, creada.id, farmId);

    const fila = await leerFicha(farmId);
    // Carbonato de calcio grado alimenticio: 10 % de la ración en materia seca, ni un gramo más. Sin este tope
    // el optimador puede llevar el calcio por las nubes porque es lo más barato de la lista.
    expect(fila!.tope).toBe("10.00");
    expect(fila!.procedencia).toMatchObject({ maxInclusionPct: "catalogo", escalaProteina: "asumida_por_humedad" });
    // Lo que el productor sí digitó conserva su dueño: la fusión no reescribe la historia de la fila.
    expect(fila!.procedencia).toMatchObject({ dryMatterPct: "ficha", calciumDmPct: "ficha" });
    expect(fila!.escala).toBe("ms");
  });

  it("un saco sin clase del catálogo no se fusiona: no hay de dónde copiar", async () => {
    const farmId = await granjaNueva("alta-sin-clase");
    const [creada] = await runWithFarmContext(farmId, () => db.insert(feedInventory).values({
      name: "Sobra de pan del panadero", category: "Preparados", feedType: "Otro", unit: "kg",
      currentStock: "10", costPerUnit: "600", dryMatterPct: "90", crudeProteinPct: "9",
      energyKcalKgDm: "2500", calciumDmPct: "0.5",
    }).returning());
    fichas.add(creada.id);

    await fusionarFichaRecien(db, creada.id, farmId);

    const fila = await leerFicha(farmId);
    expect(fila!.tope).toBeNull();
    expect(fila!.procedencia).toBeNull();
  });

  it("correr el alta dos veces no duplica ni mueve cifras", async () => {
    const farmId = await granjaNueva("alta-idempotente");
    const [creada] = await runWithFarmContext(farmId, () => db.insert(feedInventory).values({
      name: "Núcleo mineral nuevo", standardCatalogId: "IG-117", category: "Preparados", feedType: "Otro",
      unit: "kg", currentStock: "5", costPerUnit: "8400",
      dryMatterPct: "99", crudeProteinPct: "0", energyKcalKgDm: "0", calciumDmPct: "23",
      availablePhosphorusDmPct: "18",
    }).returning());
    fichas.add(creada.id);

    await fusionarFichaRecien(db, creada.id, farmId);
    const primera = await leerFicha(farmId);
    expect(primera!.tope).toBe("3.00");

    await fusionarFichaRecien(db, creada.id, farmId);
    expect(await leerFicha(farmId)).toEqual(primera);
  });

  /**
   * Prueba de sitio, no de algoritmo: `fusionarFichaRecien` existe y está probada arriba, lo que se verifica acá
   * es que LA RUTA DE ALTA la llama. Una regla que solo corre la tanda deja fuera todo lo que se registre
   * después, y ese es justo el saco que el productor va a medir mañana.
   */
  it("el alta por API escribe en la granja de la sesión, con tope y procedencia", async () => {
    // `tests/setup.ts` deja la sesión de las rutas en la granja por defecto, que es LA despensa que
    // `diet-calculator.test.ts` tiene fijada en 22 sacos: un alta de prueba ahí mueve el embudo de otra prueba
    // (medido: quedó un saco IG-115 más y 129 filas pasaron a 130). El saco de esta prueba es de su granja.
    const farmId = await granjaNueva("alta-api");
    vi.mocked(getSessionUser).mockResolvedValueOnce({
      id: "test-user", username: "test", name: "Test User", role: "admin", farmId,
    });

    const res = await feedPost(new NextRequest("http://localhost:3000/api/produccion/alimentacion", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Carbonato de calcio del ferretero", standardCatalogId: "IG-115", unit: "kg",
        currentStock: "0", costPerUnit: "3700",
      }),
    }));
    const respuesta = await res.text();
    expect(res.status, respuesta).toBe(201);
    const creado = JSON.parse(respuesta) as { id: string };
    fichas.add(creado.id);

    const [fila] = await db.select({
      granja: feedInventory.farmId,
      tope: feedInventory.maxInclusionPct,
      escala: feedInventory.proteinBasis,
      procedencia: feedInventory.profileSource,
    }).from(feedInventory).where(eq(feedInventory.id, creado.id));
    expect(fila.granja, "el alta cayó en otra granja: la fusión no respeta la sesión").toBe(farmId);
    expect(fila.tope).toBe("10.00");
    expect(fila.procedencia).toMatchObject({ maxInclusionPct: "catalogo" });
  });
});

/**
 * Guarda de sitio, no de algoritmo. La fusión dejó de ser un lote que se corre una vez: `fusionarFichaRecien`
 * tiene que correr en cada camino que crea una ficha, porque un saco registrado sin números no es un dato
 * incompleto sino un ingrediente que desaparece —la fila reemplaza a su clase del catálogo y la clase se va con
 * ella—. `src/db/seed.ts` queda fuera del contrato a propósito: siembra fichas de demostración sin vínculo al
 * maestro, y sin vínculo no hay nada que copiar (regla 5).
 */
describe("no hay alta de ficha vinculada al catálogo que no la fusione", () => {
  function archivosConAlimentoSembrado(dir: string): string[] {
    const encontrados: string[] = [];
    for (const entrada of readdirSync(dir, { withFileTypes: true })) {
      const ruta = join(dir, entrada.name);
      if (entrada.isDirectory()) {
        encontrados.push(...archivosConAlimentoSembrado(ruta));
        continue;
      }
      if (!ruta.endsWith(".ts") && !ruta.endsWith(".tsx")) continue;
      const fuente = readFileSync(ruta, "utf8");
      if (fuente.includes("insert(feedInventory)") && fuente.includes("standardCatalogId:")) {
        encontrados.push(ruta);
      }
    }
    return encontrados;
  }

  it("toda ruta que siembra una ficha vinculada la pasa por la fusión", () => {
    const rutas = archivosConAlimentoSembrado("src");
    // Si alguien añade una sexta forma de crear fichas y olvida la fusión, esta lista la muestra por su nombre.
    expect(rutas.length).toBeGreaterThanOrEqual(4);
    for (const ruta of rutas) {
      expect(readFileSync(ruta, "utf8"), `${ruta} crea fichas del catálogo y no las fusiona`)
        .toContain("fusionarFichaRecien(");
    }
  });
});
