import { __setSettingsCacheForTests } from "@/lib/settings";
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db, pool } from "@/db";
import { runPendingMigrations } from "@/db/migrate-prod";
import { catalogos, feedInventory, feedMovements, feedPrograms, feedMasterItems } from "@/db/schema";
import { eq, inArray, sql } from "drizzle-orm";
import {
  buildStandardFeedItem,
  CAMPOS_CRITICOS,
  resolveEffectiveFeedProfile,
  searchStandardFeedItems,
} from "@/lib/feeding/standard-feed-catalog";
import {
  findStandardFeedByIdAsync,
  getFeedMasterSnapshot,
  invalidateFeedMasterCache,
  seedFeedMasterIfEmpty,
} from "@/lib/feeding/feed-master-repository";
import {
  suggestSafeSubstitutesForStandardId,
  validateFeedingProgram,
} from "@/lib/feeding/nutrition-validator";
import { POST as feedPost, GET as feedGet } from "@/app/api/produccion/alimentacion/route";
import { POST as alinearCatalogoPost } from "@/app/api/produccion/alimentacion/alinear-catalogo/route";
import { GET as stdCatalogGet } from "@/app/api/produccion/alimentacion/catalogo-estandar/route";
import { GET as etapasGet, POST as etapasPost } from "@/app/api/produccion/etapas/route";
import { POST as programaPost } from "@/app/api/produccion/etapas/[id]/programa/route";
import { POST as configProgramPost } from "@/app/api/configuracion/programas-alimentacion/route";
import { inferLegacyFeedAlignment } from "@/lib/feeding/catalog-alignment";
import {
  STARTER_FEED_DEFINITIONS,
  STARTER_STAGE_PROGRAMS,
} from "@/lib/feeding/default-tenant-seed";

type SacoEnDespensa = {
  id: string;
  category?: string | null;
  feedType?: string | null;
  sanitaryStatus?: string | null;
  allowedSpecies?: string[] | null;
  regionalNames?: string[] | null;
  imageUrl?: string | null;
  description?: string | null;
};

describe("Catálogo estandarizado de alimentos y validación nutricional de dietas", () => {
  const createdFeedIds: string[] = [];
  /**
   * Saco leído por el endpoint de la despensa. `drizzle/0080` dejó la clasificación en el maestro, así que la
   * fila cruda no la trae: lo que el productor y el formulador ven es la proyección.
   */
  const sacoEnDespensa = async (id: string): Promise<SacoEnDespensa | undefined> => {
    const items: SacoEnDespensa[] = await (
      await feedGet(new NextRequest("http://localhost:3000/api/produccion/alimentacion"))
    ).json();
    return items.find((f) => f.id === id);
  };
  const createdStageIds: string[] = [];

  beforeAll(async () => {
    await runPendingMigrations(pool);
    // Garantiza el maestro de alimentos sembrado (dump canónico, idempotente)
    await seedFeedMasterIfEmpty();
    invalidateFeedMasterCache();
  });

  afterAll(async () => {
    await __setSettingsCacheForTests(null);
    if (createdStageIds.length > 0) {
      await db.delete(feedPrograms).where(inArray(feedPrograms.stageCatalogoId, createdStageIds));
      await db.delete(catalogos).where(inArray(catalogos.id, createdStageIds));
    }
    if (createdFeedIds.length > 0) {
      await db.delete(feedMovements).where(inArray(feedMovements.feedId, createdFeedIds));
      await db.delete(feedInventory).where(inArray(feedInventory.id, createdFeedIds));
    }
    // Fixture de maestro del guard NO USAR: se borra acá porque `seedFeedMasterIfEmpty` no lo toca
    // (vive solo mientras corre este archivo) y dejarla filtraría a las pruebas de catálogo.
    await db.delete(feedMasterItems).where(eq(feedMasterItems.id, "IG-903"));
    invalidateFeedMasterCache();
  });

  it("sincroniza los ingredientes base y concentrados multi-especie de docs/Catalogos/Catalogo Alimentos.csv", async () => {
    const csvPath = path.join(process.cwd(), "docs/Catalogos/Catalogo Alimentos.csv");
    const rawLines = fs.readFileSync(csvPath).toString("latin1").trim().split(/\r?\n/);
    expect(rawLines.length - 1).toBe(126);
    const snapshot = await getFeedMasterSnapshot({ bypassCache: true });
    expect(snapshot.source).toBe("database");
    // 132 = las 126 del CSV + las 16 altas de `drizzle/0083`, menos las 10 `NO USAR` que purgó
    // `drizzle/0086`. El CSV sigue siendo 126: es la hoja fuente, no el estado del maestro.
    expect(snapshot.items).toHaveLength(132);
    expect((await findStandardFeedByIdAsync("IG-120"))?.targetSpecies).toContain("pollo");
    expect((await findStandardFeedByIdAsync("IG-122"))?.targetSpecies).toContain("codorniz");
    expect((await findStandardFeedByIdAsync("IG-123"))?.targetSpecies).toContain("pato");
    expect((await findStandardFeedByIdAsync("IG-124"))?.targetSpecies).toContain("conejo");
    expect((await findStandardFeedByIdAsync("IG-125"))?.targetSpecies).toContain("cuy");
    expect((await findStandardFeedByIdAsync("IG-126"))?.targetSpecies).toEqual(["conejo", "cuy"]);

    const maize = await findStandardFeedByIdAsync("IG-015");
    expect(maize).toMatchObject({
      id: "IG-015",
      name: "Maíz amarillo seco en grano",
      sanitaryStatus: "CONDICIONAL",
      dryMatterPct: 86.3,
      crudeProteinDmPct: 8.8,
      energyKcalKgDm: 3660,
      calciumDmPct: 0.05,
      availablePhosphorusDmPct: 0.07,
      crudeFiberDmPct: 2.6,
      isBlocked: false,
    });
    expect(maize?.crudeProteinAsFedPct).toBeCloseTo(7.59, 2);

    // drizzle/0086 purgó las 10 filas `NO USAR` (soya cruda, aguacate, yuca sin tratar…): el filtro
    // de bloqueados debe venir vacío y las purgadas no pueden seguir recuperables por id. La rama
    // `includeBlocked` del buscador queda cubierta por fixtures sintéticas en feed-catalog-grouping.
    const blocked = searchStandardFeedItems("", { sanitaryStatus: "NO USAR" }, snapshot.items);
    expect(blocked).toHaveLength(0);
    expect(await findStandardFeedByIdAsync("IG-027")).toBeNull(); // Soya cruda
    expect(await findStandardFeedByIdAsync("IG-106")).toBeNull(); // Aguacate
  });

  it("permite consultar el endpoint /api/produccion/alimentacion/catalogo-estandar con filtros", async () => {
    const res = await stdCatalogGet(
      new NextRequest("http://localhost:3000/api/produccion/alimentacion/catalogo-estandar?q=soya"),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.total).toBeGreaterThanOrEqual(3);
    expect(body.items.some((i: { id: string }) => i.id === "IG-025")).toBe(true);
  });

  // Los siete campos críticos son los que la ficha pinta como
  // "Campos por completar de etiqueta/lote" (AlimentacionTab usa
  // item.missingCriticalFields). Hasta ahora la lista omitía los dos aminoácidos
  // digestibles: una fila con Lis/Met+Cys vacíos se mostraba como completa.
  // El orden esperado es el del CSV, no un orden alfabético ni de relevancia.
  it("reporta los siete campos críticos del CSV, aminoácidos digestibles incluidos", async () => {
    const criticosEnOrdenDelCsv = [
      "MS %",
      "PB % MS",
      "EM kcal/kg MS",
      "Ca % MS",
      "Lis dig % MS",
      "Met+Cys dig % MS",
      "P disp % MS",
    ];

    // Las tres de relleno: el hueco que queda cuando la fila ya trae los cuatro números que lee el LP pero la
    // ficha no publica aminoácidos ni fósforo disponible.
    const tresDeRelleno = ["Lis dig % MS", "Met+Cys dig % MS", "P disp % MS"];

    // Qué fila está curada es dato y cambia la vez siguiente que alguien escribe una columna; qué reporta la
    // ficha cuando la columna está vacía es mecánica. Este bloque se re-apuntó cuatro veces (IG-001, IG-009,
    // IG-011 e IG-030) por confundir las dos cosas, y el rojo del 31-dic era el pin, no la ficha: IG-030 ya trae
    // MS · PB · EM · Ca medidos. Se prueba la mecánica apagándole los campos a una fila real, así no envejece.
    const snapshot = await getFeedMasterSnapshot({ bypassCache: true });
    const base = snapshot.items.find((i) => i.missingCriticalFields.length === 0);
    expect(base, "el maestro tiene al menos una fila con los siete campos").toBeDefined();

    type CampoCritico = (typeof CAMPOS_CRITICOS)[number]["campo"];
    const apagar: Partial<Record<CampoCritico, null>> = {};
    for (const c of CAMPOS_CRITICOS) apagar[c.campo] = null;
    expect(buildStandardFeedItem({ ...base!, ...apagar }).missingCriticalFields).toEqual(criticosEnOrdenDelCsv);

    // El bug que originó la prueba: la lista omitía los dos aminoácidos digestibles, y una fila sin Lis/Met+Cys
    // ni fósforo disponible se pintaba como completa. Cada etiqueta por separado, además, para que un intercambio
    // entre las dos vecinas («Met+Cys» por «Lis») se vea y no pase como hueco correcto.
    expect(buildStandardFeedItem({
      ...base!, lysineDigDmPct: null, metCysDigDmPct: null, availablePhosphorusDmPct: null,
    }).missingCriticalFields).toEqual(tresDeRelleno);
    expect(buildStandardFeedItem({ ...base!, metCysDigDmPct: null }).missingCriticalFields)
      .toEqual(["Met+Cys dig % MS"]);
    expect(buildStandardFeedItem({ ...base!, lysineDigDmPct: null }).missingCriticalFields)
      .toEqual(["Lis dig % MS"]);

    // Sobre las filas vivas queda la forma, no el contenido: ninguna etiqueta inventada, ningún orden distinto
    // al del CSV. Cuánto falta en cada fila ya no se pincha acá —eso lo lee quien cura en
    // `npm run exportar:huecos-maestro`—.
    for (const item of snapshot.items) {
      expect(criticosEnOrdenDelCsv.filter((e) => item.missingCriticalFields.includes(e)), item.id)
        .toEqual(item.missingCriticalFields);
    }
  });

  it("precarga ficha estandarizada al crear alimento y bloquea ingredientes NO USAR", async () => {
    // `drizzle/0086` purgó a IG-106 (aguacate), que era el NO USAR vivo sobre el que corría este guard;
    // sin fila bloqueada en el catálogo la ruta respondería «no encontrado» y la rama `isBlocked` no se
    // ejercitaría. Se siembra un fixture NO USAR —mismo patrón de IG-902 en provenance— y se borra en
    // el `afterAll` del describe.
    await db.execute(sql.raw(
      `INSERT INTO feed_master_items (id, "group", name, sanitary_status, risks, status, row_role)
       VALUES ('IG-903', 'Balanceados', 'Fixture bloqueada NO USAR', 'NO USAR',
               'Riesgo de prueba: no se ofrece como alimento.', 'published', 'alimento')
       ON CONFLICT (id) DO UPDATE SET sanitary_status = 'NO USAR', row_role = 'alimento', status = 'published'`,
    ));
    invalidateFeedMasterCache();

    const blockedRes = await feedPost(
      new NextRequest("http://localhost:3000/api/produccion/alimentacion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ standardCatalogId: "IG-903", currentStock: "0" }),
      }),
    );
    expect(blockedRes.status).toBe(400);
    const blockedPayload = await blockedRes.json();
    expect(blockedPayload.error).toContain("NO USAR");

    const okRes = await feedPost(
      new NextRequest("http://localhost:3000/api/produccion/alimentacion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          standardCatalogId: "IG-015",
          name: "Maíz Amarillo Base Test",
          currentStock: "25",
          unit: "kg",
        }),
      }),
    );
    expect(okRes.status).toBe(201);
    const createdMaize = await okRes.json();
    createdFeedIds.push(createdMaize.id);

    expect(createdMaize.standardCatalogId).toBe("IG-015");
    expect(createdMaize.sanitaryStatus, "un alta vinculada no copia el estado sanitario de la ficha").toBeNull();
    expect((await sacoEnDespensa(createdMaize.id))?.sanitaryStatus, "la despensa sí reporta el de la ficha")
      .toBe("CONDICIONAL");
    // Alta vinculada sin números digitados: la fila queda limpia. Copiar el maestro acá era tener dos tablas
    // con el mismo dato y un solo dueño; `drizzle/0074` borró las copias que ya existían. Que el vacío no
    // cuesta nada lo prueba este mismo test más abajo, cuando el maíz solo produce déficit severo de proteína
    // y calcio —es decir, el motor sigue leyendo 86,3 % de MS y 3 660 kcal del maestro.
    expect(createdMaize.dryMatterPct, "un alta vinculada no copia la materia seca del maestro").toBeNull();
    expect(createdMaize.energyKcalKgDm, "un alta vinculada no copia la energía del maestro").toBeNull();
    expect(createdMaize.profileSource ?? {}, "sin número no hay dueño que declarar").toEqual({});

    const soyaRes = await feedPost(
      new NextRequest("http://localhost:3000/api/produccion/alimentacion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          standardCatalogId: "IG-025",
          name: "Harina de Soya 48% Test",
          currentStock: "15",
          unit: "kg",
        }),
      }),
    );
    expect(soyaRes.status).toBe(201);
    const createdSoya = await soyaRes.json();
    createdFeedIds.push(createdSoya.id);

    // IG-001 ya no llega vacía: `TANDAS.concentrados` publicó su perfil TÍPICO y aun así el productor
    // completa la etiqueta real de su saco, que es lo que el validador debe terminar usando.
    const concRes = await feedPost(
      new NextRequest("http://localhost:3000/api/produccion/alimentacion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          standardCatalogId: "IG-001",
          name: "Concentrado Postura Etiqueta Real Test",
          dryMatterPct: "89",
          crudeProteinPct: "17.5",
          energyKcalKgDm: "2980",
          calciumDmPct: "4.10",
          availablePhosphorusDmPct: "0.45",
          crudeFiberDmPct: "4.20",
          currentStock: "40",
          unit: "kg",
        }),
      }),
    );
    expect(concRes.status).toBe(201);
    const createdConc = await concRes.json();
    createdFeedIds.push(createdConc.id);

    const invRes = await feedGet(new NextRequest("http://localhost:3000/api/produccion/alimentacion"));
    expect(invRes.status).toBe(200);
    const invItems = await invRes.json();
    expect(invItems.some((item: { id: string; standardCatalogId?: string }) => item.id === createdMaize.id && item.standardCatalogId === "IG-015")).toBe(true);

    // Crear etapa y validar cumplimiento nutricional real en GET /api/produccion/etapas
    const stageRes = await etapasPost(
      new NextRequest("http://localhost:3000/api/produccion/etapas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          species: "gallina",
          value: "Postura Validada Test",
          minWeeks: 20,
          maxWeeks: null,
          programs: [{ feedId: createdConc.id, dailyAmountPerHen: "115" }],
        }),
      }),
    );
    expect(stageRes.status).toBe(201);
    const createdStage = await stageRes.json();
    createdStageIds.push(createdStage.id);

    const listRes = await etapasGet(new NextRequest("http://localhost:3000/api/produccion/etapas"));
    expect(listRes.status).toBe(200);
    const listBody = await listRes.json();
    const matchedStage = listBody.find((s: { id: string }) => s.id === createdStage.id);
    expect(matchedStage?.nutritionValidation?.status).toBe("advertencia");
    expect(matchedStage?.nutritionValidation?.requirement).toBeNull();
    await __setSettingsCacheForTests({});
    const reviewedResponse = await etapasGet(new NextRequest("http://localhost:3000/api/produccion/etapas"));
    const reviewedStage = (await reviewedResponse.json()).find((stage: { id: string }) => stage.id === createdStage.id);
    expect(reviewedStage?.nutritionValidation?.status).toBe("cumple");
    expect(matchedStage?.nutritionValidation?.summary?.calciumPctDm).toBeCloseTo(4.1, 2);

    // Si cambiamos el programa a solo Maíz (IG-015), detecta déficit severo de proteína y calcio en postura
    const updateProgRes = await programaPost(
      new NextRequest(`http://localhost:3000/api/produccion/etapas/${createdStage.id}/programa`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entries: [{ feedId: createdMaize.id, dailyAmountPerHen: "115" }] }),
      }),
      { params: Promise.resolve({ id: createdStage.id }) },
    );
    expect(updateProgRes.status).toBe(201);

    const listAfterRes = await etapasGet(new NextRequest("http://localhost:3000/api/produccion/etapas"));
    const listAfter = await listAfterRes.json();
    const updatedStage = listAfter.find((s: { id: string }) => s.id === createdStage.id);
    expect(updatedStage?.nutritionValidation?.status).toBe("rechazado");
    expect(
      updatedStage?.nutritionValidation?.checks?.some(
        (c: { metric: string; status: string }) => c.metric === "calcium_dm" && c.status === "error",
      ),
    ).toBe(true);
    expect(
      updatedStage?.nutritionValidation?.recommendations?.some(
        (r: { id: string; candidates: Array<{ name: string }> }) =>
          r.id === "add-calcium" && r.candidates.length > 0,
      ),
    ).toBe(true);
    expect(
      updatedStage?.nutritionValidation?.recommendations?.some(
        (r: { id: string; candidates: Array<{ feedId?: string }> }) =>
          r.id === "add-protein" &&
          r.candidates.some((cand) => cand.feedId === createdSoya.id),
      ),
    ).toBe(true);

    // Si existe un feed con estado NO USAR en DB (p.ej. importado manualmente), también bloquea programas
    const [legacyBlocked] = await db
      .insert(feedInventory)
      .values({
        name: "Soya cruda bloqueada test",
        category: "Preparados",
        feedType: "Otro",
        unit: "kg",
        standardCatalogId: "IG-027",
        sanitaryStatus: "NO USAR",
      })
      .returning();
    createdFeedIds.push(legacyBlocked.id);

    const blockedProgRes = await programaPost(
      new NextRequest(`http://localhost:3000/api/produccion/etapas/${createdStage.id}/programa`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entries: [{ feedId: legacyBlocked.id, dailyAmountPerHen: "100" }] }),
      }),
      { params: Promise.resolve({ id: createdStage.id }) },
    );
    expect(blockedProgRes.status).toBe(400);

    const blockedConfigProg = await configProgramPost(
      new NextRequest("http://localhost:3000/api/configuracion/programas-alimentacion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stageCatalogoId: createdStage.id,
          feedId: legacyBlocked.id,
          percentage: "100",
          dailyAmountPerHen: "100",
        }),
      }),
    );
    expect(blockedConfigProg.status).toBe(400);

    // ── Andamio del refactor a `program-apply`. Fija el rechazo por alimento repetido y, sobre todo, la
    // invariant que hace seguro mover el código: un 400 NO toca el programa que ya estaba. Si validación y
    // escritura llegaran a fundirse dentro de una transacción, este es el caso que se cae.
    const antesDelRechazo = await db
      .select({ id: feedPrograms.id })
      .from(feedPrograms)
      .where(eq(feedPrograms.stageCatalogoId, createdStage.id));
    expect(antesDelRechazo.length, "el POST legítimo de Maíz 115 g dejó programa").toBeGreaterThan(0);

    const repetidoRes = await programaPost(
      new NextRequest(`http://localhost:3000/api/produccion/etapas/${createdStage.id}/programa`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entries: [
            { feedId: createdMaize.id, dailyAmountPerHen: "50" },
            { feedId: createdMaize.id, dailyAmountPerHen: "30" },
          ],
        }),
      }),
      { params: Promise.resolve({ id: createdStage.id }) },
    );
    expect(repetidoRes.status).toBe(400);
    expect((await repetidoRes.json()).error).toContain("No repitas un alimento");

    const despuesDelRechazo = await db
      .select({ id: feedPrograms.id })
      .from(feedPrograms)
      .where(eq(feedPrograms.stageCatalogoId, createdStage.id));
    expect(despuesDelRechazo.map((r) => r.id).sort()).toEqual(antesDelRechazo.map((r) => r.id).sort());
  });

  it("evalúa dietas de conejos/cuyes por fibra mínima y reporta el campo que un perfil típico no publica", async () => {
    const { items: catalog } = await getFeedMasterSnapshot();
    const stdConc = (await findStandardFeedByIdAsync("IG-001"))!;
    const resolvedIncomplete = resolveEffectiveFeedProfile({ standardCatalogId: stdConc.id }, catalog);
    const incompleteValidation = validateFeedingProgram({
      species: "gallina",
      stageName: "Postura",
      minWeeks: 20,
      catalog,
      lines: [
        {
          grams: 115,
          dryMatterPct: resolvedIncomplete.dryMatterPct,
          crudeProteinPct: resolvedIncomplete.crudeProteinAsFedPct,
          category: "Concentrado",
          energyKcalKgDm: resolvedIncomplete.energyKcalKgDm,
          calciumDmPct: resolvedIncomplete.calciumDmPct,
          availablePhosphorusDmPct: resolvedIncomplete.availablePhosphorusDmPct,
          sanitaryStatus: resolvedIncomplete.sanitaryStatus,
          standardCatalogId: resolvedIncomplete.standardCatalogId,
          feedName: stdConc.name,
        },
      ],
    });
    expect(incompleteValidation.status).toBe("advertencia");
    // El hueco que queda es el que la fila NO declara: la guía aviar no publica fibra de un concentrado, así
    // que el validador la sigue reportando ausente aunque los otros cinco números ya estén. Antes eran cuatro
    // porque IG-001 venía vacía; medir uno solo es la prueba de que el perfil típico entró al validador sin
    // borrar el aviso del campo que falta.
    expect(incompleteValidation.missingNutrients).toEqual(["Fibra % MS"]);
    // Conejo con fibra demasiado baja (2.6% MS) dispara advertencia de fibra mínima
    const lowFiberRabbit = validateFeedingProgram({
      species: "conejo",
      stageName: "Conejo Engorde",
      minWeeks: 10,
      catalog,
      lines: [
        {
          grams: 140,
          dryMatterPct: 86.3,
          crudeProteinPct: 14.5,
          category: "Preparados",
          energyKcalKgDm: 2700,
          calciumDmPct: 0.9,
          availablePhosphorusDmPct: 0.45,
          crudeFiberDmPct: 4.0,
          sanitaryStatus: "CONDICIONAL",
          feedName: "Mezcla sin forraje",
        },
      ],
    });
    expect(lowFiberRabbit.status).toBe("advertencia");
    expect(lowFiberRabbit.checks.find((c) => c.metric === "fiber_dm")?.status).toBe("warning");
    expect(lowFiberRabbit.recommendations.some((r) => r.id === "adjust-fiber" && r.candidates.length > 0)).toBe(true);

    // Sustitutos seguros cuando se selecciona ingrediente NO USAR (ej: soya cruda o aguacate)
    const soySubs = suggestSafeSubstitutesForStandardId("IG-027", catalog);
    expect(soySubs.some((s) => s.standardCatalogId === "IG-025")).toBe(true);
    const avocadoSubs = suggestSafeSubstitutesForStandardId("IG-106", catalog);
    expect(avocadoSubs.some((s) => s.standardCatalogId === "IG-082")).toBe(true);

    // Condición obligatoria al formular con ingrediente RESTRINGIDO (ej: IG-067 Leucaena)
    const restrictedDiet = validateFeedingProgram({
      species: "conejo",
      stageName: "Conejo Engorde",
      minWeeks: 10,
      catalog,
      lines: [
        {
          grams: 140,
          dryMatterPct: 29.9,
          crudeProteinPct: 6.97,
          category: "En Fresco",
          energyKcalKgDm: 2600,
          calciumDmPct: 1.0,
          availablePhosphorusDmPct: 0.45,
          crudeFiberDmPct: 15.0,
          sanitaryStatus: "RESTRINGIDO",
          standardCatalogId: "IG-067",
          feedName: "Leucaena follaje fresco",
        },
      ],
    });
    expect(
      restrictedDiet.recommendations.some(
        (r) => r.category === "condition" && r.detail.toLowerCase().includes("mimosina"),
      ),
    ).toBe(true);
  });

  it("valida que todas las dietas base multi-especie (STARTER_STAGE_PROGRAMS) cumplen sus metas", async () => {
    const { items: starterCatalog } = await getFeedMasterSnapshot();
    const defsByKey = new Map(STARTER_FEED_DEFINITIONS.map((d) => [d.key, d]));
    const availableFeeds = STARTER_FEED_DEFINITIONS.map((d) => ({
      id: d.key,
      name: d.name,
      category: d.category,
      feedType: d.feedType,
      standardCatalogId: d.standardCatalogId ?? null,
      sanitaryStatus: d.sanitaryStatus ?? "CONDICIONAL",
      dryMatterPct: d.dryMatterPct,
      crudeProteinPct: d.crudeProteinPct,
      energyKcalKgDm: d.energyKcalKgDm ?? null,
      calciumDmPct: d.calciumDmPct ?? null,
      availablePhosphorusDmPct: d.availablePhosphorusDmPct ?? null,
      crudeFiberDmPct: d.crudeFiberDmPct ?? null,
      stockKg: 100,
    }));

    expect(STARTER_STAGE_PROGRAMS.length).toBeGreaterThanOrEqual(14);
    for (const program of STARTER_STAGE_PROGRAMS) {
      const result = validateFeedingProgram({
        species: program.species,
        stageName: program.value,
        minWeeks: program.minWeeks,
        maxWeeks: program.maxWeeks,
        availableFeeds,
        catalog: starterCatalog,
        lines: program.items.map((item) => {
          const def = defsByKey.get(item.feedKey)!;
          return {
            feedName: def.name,
            category: def.category,
            grams: item.gramsPerDay,
            standardCatalogId: def.standardCatalogId ?? null,
            sanitaryStatus: def.sanitaryStatus ?? "CONDICIONAL",
            dryMatterPct: Number(def.dryMatterPct),
            crudeProteinPct: Number(def.crudeProteinPct),
            energyKcalKgDm: def.energyKcalKgDm ? Number(def.energyKcalKgDm) : null,
            calciumDmPct: def.calciumDmPct ? Number(def.calciumDmPct) : null,
            availablePhosphorusDmPct: def.availablePhosphorusDmPct ? Number(def.availablePhosphorusDmPct) : null,
            crudeFiberDmPct: def.crudeFiberDmPct ? Number(def.crudeFiberDmPct) : null,
          };
        }),
      });
      expect(result.status, `Etapa fallida: ${program.species} / ${program.value}`).toBe("cumple");
    }
  });

  it("infiere y alinea alimentos legados sin sobrescribir existencias, costos ni datos manuales", async () => {
    expect(inferLegacyFeedAlignment("Bore", "bore_raices")?.standardCatalogId).toBe("IG-042");
    expect(inferLegacyFeedAlignment("Mosca Soldado Larva", "mosca_soldado")?.standardCatalogId).toBe("IG-007");
    expect(inferLegacyFeedAlignment("Carbonato de calcio finca", "Otro")?.standardCatalogId).toBe("IG-115");

    const beforeInvRes = await feedGet(new NextRequest("http://localhost:3000/api/produccion/alimentacion"));
    const beforeIds = new Set<string>((await beforeInvRes.json()).map((r: { id: string }) => r.id));

    const [legacyRow] = await db
      .insert(feedInventory)
      .values({
        name: "Maíz Amarillo Legado Finca Test",
        category: "suplementario",
        feedType: "maiz_comprado",
        unit: "kg",
        currentStock: "82.50",
        minStock: "10.00",
        costPerUnit: "2450.00",
        supplier: "Proveedor Histórico",
        crudeProteinPct: "8.10",
      })
      .returning();
    createdFeedIds.push(legacyRow.id);

    const alignRes = await alinearCatalogoPost(
      new NextRequest("http://localhost:3000/api/produccion/alimentacion/alinear-catalogo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seedStarterCalciumAndRoot: true }),
      }),
    );
    expect(alignRes.status).toBe(200);
    const alignBody = await alignRes.json();
    expect(alignBody.ok).toBe(true);
    expect(alignBody.updatedFeeds).toBeGreaterThanOrEqual(1);
    expect(alignBody.alignedStandardIds).toContain("IG-015");

    // Registrar cualquier alimento sembrado nuevo para limpieza en afterAll
    const afterInvRes = await feedGet(new NextRequest("http://localhost:3000/api/produccion/alimentacion"));
    const afterRows: Array<{ id: string }> = await afterInvRes.json();
    for (const r of afterRows) {
      if (!beforeIds.has(r.id) && !createdFeedIds.includes(r.id)) {
        createdFeedIds.push(r.id);
      }
    }

    const [reloaded] = await db
      .select()
      .from(feedInventory)
      .where(eq(feedInventory.id, legacyRow.id));

    expect(reloaded.standardCatalogId).toBe("IG-015");
    // Alinear VINCULA, y un saco vinculado no guarda copia de la clase (`drizzle/0080`): las dos columnas quedan
    // vacías y `IG-015` las llena al leer. Con copia, curar la ficha no habría llegado a este saco.
    expect(reloaded.category, "alinear no copia la categoría del maestro").toBeNull();
    expect(reloaded.feedType, "alinear no copia el tipo del maestro").toBeNull();
    expect(reloaded.allowedSpecies, "alinear no copia las especies del maestro").toBeNull();
    // La clase que ve la despensa es la de la ficha, no la que el saco creía tener: `IG-015` es «Preparados»
    // (grano seco en saco), y normalizar el `suplementario` histórico a «Concentrado» solo sirve en un saco sin
    // ficha base. Copiar la clase al vincular era justamente el defecto que corta `drizzle/0080`.
    const { items: maestroAlineado } = await getFeedMasterSnapshot();
    const ficha15 = maestroAlineado.find((i) => i.id === "IG-015")!;
    const claseAlineada = await sacoEnDespensa(legacyRow.id);
    expect(claseAlineada?.category).toBe(ficha15.defaultCategory);
    expect(claseAlineada?.feedType).toBe(ficha15.defaultFeedType);
    expect(claseAlineada?.sanitaryStatus).toBe("CONDICIONAL");
    // Alinear = vincular, y un saco vinculado no guarda copia: la energía la pone el maestro al calcular.
    // Era `"3660.00"` hasta que una sola fuente dejó de admitir dos dueños del mismo número.
    expect(reloaded.energyKcalKgDm, "alinear no copia la energía del maestro en la fila de la finca").toBeNull();
    // No altera existencias, costo, proveedor ni proteína personalizada
    expect(Number(reloaded.currentStock)).toBe(82.5);
    expect(reloaded.costPerUnit).toBe("2450.00");
    expect(reloaded.supplier).toBe("Proveedor Histórico");
    expect(reloaded.crudeProteinPct).toBe("8.10");

    // Segunda ejecución debe ser idempotente (sin duplicados ni cambios sobre fila ya alineada)
    const secondRes = await alinearCatalogoPost(
      new NextRequest("http://localhost:3000/api/produccion/alimentacion/alinear-catalogo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seedStarterCalciumAndRoot: true }),
      }),
    );
    expect(secondRes.status).toBe(200);
    const secondBody = await secondRes.json();
    expect(secondBody.seededMissingStandards).toBe(0);
  });

  it("persiste especies objetivo, imagen, descripción y nombres regionales y alerta incompatibilidad por especie", async () => {
    const postRes = await feedPost(
      new NextRequest("http://localhost:3000/api/produccion/alimentacion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Concentrado Peletizado Mixto Prueba",
          category: "Concentrado",
          feedType: "Concentrado Multiespecie",
          standardCatalogId: "IG-126",
          allowedSpecies: ["conejo", "cuy"],
          regionalNames: ["Conejina", "Cuyina", "Pellet curí"],
          description: "Pellet fibroso compatible con conejos y cuyes en producción mixta.",
          imageUrl: "/images/alimentos/concentrado-multiespecie.svg",
          dryMatterPct: "88.5",
          crudeProteinPct: "17.5",
          energyKcalKgDm: "2680",
          calciumDmPct: "0.95",
          availablePhosphorusDmPct: "0.55",
          crudeFiberDmPct: "14.5",
          currentStock: "12",
          unit: "kg",
        }),
      }),
    );
    expect(postRes.status).toBe(201);
    const created = await postRes.json();
    createdFeedIds.push(created.id);

    /**
     * Un saco vinculado a una ficha no almacena clase (`drizzle/0080`), así que los sinónimos que envió el
     * cliente se descartan y mandan los de IG-126 curados en el maestro —un solo lugar donde administering los
     * alias de un alimento. La nota y la foto sí son de la granja: el maestro no sabe qué saco llegó.
     */
    const { items: maestroVivo } = await getFeedMasterSnapshot();
    const ficha126 = maestroVivo.find((i) => i.id === "IG-126")!;
    const saco126 = await sacoEnDespensa(created.id);
    expect(saco126?.regionalNames).toEqual(ficha126.regionalNames);
    expect(saco126?.regionalNames).not.toEqual(["Conejina", "Cuyina", "Pellet curí"]);
    expect(saco126?.allowedSpecies).toEqual(ficha126.targetSpecies);
    expect(saco126?.imageUrl).toBe("/images/alimentos/concentrado-multiespecie.svg");
    expect(saco126?.description).toContain("conejos y cuyes");

    // Búsqueda por alias regionales y filtro por especie
    const { items: searchCatalog } = await getFeedMasterSnapshot();
    expect(searchStandardFeedItems("zapallo", {}, searchCatalog).some((item) => item.id === "IG-082")).toBe(true);
    expect(searchStandardFeedItems("chonque", {}, searchCatalog).some((item) => item.id === "IG-042")).toBe(true);
    expect(searchStandardFeedItems("cuyina", {}, searchCatalog).some((item) => item.id === "IG-125")).toBe(true);
    const cuyOnly = searchStandardFeedItems("", { species: "cuy" }, searchCatalog);
    expect(cuyOnly.some((item) => item.id === "IG-125")).toBe(true);
    expect(cuyOnly.some((item) => item.id === "IG-007")).toBe(false); // BSF no aplica a cuyes
    expect(cuyOnly.some((item) => item.id === "IG-001")).toBe(false); // Ponedoras no aplica a cuyes

    // Si asignamos Larvas BSF (aves) a una dieta de Cuy, genera speciesAlerts
    const mismatchValidation = validateFeedingProgram({
      species: "cuy",
      stageName: "Cuy Engorde",
      minWeeks: 8,
      catalog: searchCatalog,
      lines: [
        {
          feedName: "Larvas BSF",
          standardCatalogId: "IG-007",
          allowedSpecies: ["gallina", "pollo", "codorniz", "pato"],
          category: "Preparados",
          grams: 30,
          dryMatterPct: 91.7,
          crudeProteinPct: 37.69,
          energyKcalKgDm: 3967,
          calciumDmPct: 3.3,
          availablePhosphorusDmPct: 0.55,
          crudeFiberDmPct: 7.0,
        },
        {
          feedName: "Concentrado Conejos y Cuyes",
          standardCatalogId: "IG-126",
          allowedSpecies: ["conejo", "cuy"],
          category: "Concentrado",
          grams: 120,
          dryMatterPct: 88.5,
          crudeProteinPct: 17.5,
          energyKcalKgDm: 2680,
          calciumDmPct: 0.95,
          availablePhosphorusDmPct: 0.55,
          crudeFiberDmPct: 14.5,
        },
      ],
    });
    expect(mismatchValidation.speciesAlerts?.length).toBe(1);
    expect(mismatchValidation.speciesAlerts?.[0].feedName).toBe("Larvas BSF");
  });

  /**
   * UNA sola tabla de alimentos y UN solo sistema de administración (`drizzle/0080`).
   *
   * Antes de este corte, reclasificar una ficha del maestro no llegaba a los sacos comprados: cada despensa
   * guardaba su copia de categoría, tipo, grupo, tope, sinónimos y perfil, y 0 de 37 filas declaraban ser copia.
   * `drizzle/0079` tuvo que mover IG-041 e IG-044 de «En Fresco» a «Preparados» sabiendo que los sacos afectados
   * seguirían creyéndose forraje —agua fantasma en el tope de fresco del plato.
   *
   * Esta prueba fija el contrato nuevo por los tres lados del problema: (1) el alta no escribe copia, (2) la
   * despensa reporta la clase del maestro, (3) curar la ficha mueve al saco sin tocar el saco. Si alguien
   * reintroduce una columna espejo, o un `UPDATE` que la rellene, acá se cae.
   */
  it("la clase de un alimento se administra una sola vez: curar el maestro mueve al saco", async () => {
    const { items: maestro } = await getFeedMasterSnapshot();
    const ficha = maestro.find((i) => i.id === "IG-082")!; // Ahuyama/calabaza: «En Fresco» · Otro

    const postRes = await feedPost(
      new NextRequest("http://localhost:3000/api/produccion/alimentacion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Zapallo de la finca (saco de prueba)",
          standardCatalogId: "IG-082",
          // Copias que el cliente todavía puede enviar por viejo caché: no deben quedar en la fila.
          category: "Preparados",
          feedType: "Otro",
          allowedSpecies: ["gallina"],
          regionalNames: ["Zapallo de la prueba"],
          currentStock: "3",
          minStock: "0",
          unit: "kg",
        }),
      }),
    );
    expect(postRes.status).toBe(201);
    const creado = await postRes.json();
    createdFeedIds.push(creado.id);

    const columnaCruda = () =>
      pool.query<{ category: string | null; feed_type: string | null; allowed_species: unknown }>(
        `SELECT category, feed_type, allowed_species FROM "public"."feed_inventory" WHERE id = $1`,
        [creado.id],
      ).then((r) => r.rows[0]);

    // 1. La fila del saco no guardó clasificación propia: es una ficha del maestro, no un alimento de la finca.
    expect(await columnaCruda()).toEqual({ category: null, feed_type: null, allowed_species: null });

    // 2. Y la despensa reporta la clase del maestro (no la que envió el cliente).
    const sacoVinculado = await sacoEnDespensa(creado.id);
    expect(sacoVinculado?.category).toBe(ficha.defaultCategory);
    expect(sacoVinculado?.feedType).toBe(ficha.defaultFeedType);
    expect(sacoVinculado?.allowedSpecies).toEqual(ficha.targetSpecies);
    expect(sacoVinculado?.regionalNames).toEqual(ficha.regionalNames);

    try {
      // 3. Cura en el único sitio administrable. Cero escrituras en `feed_inventory`.
      await pool.query(
        `UPDATE "public"."feed_master_items" SET "default_category" = 'Preparados', default_feed_type = 'Otro'
          WHERE id = 'IG-082'`,
      );
      invalidateFeedMasterCache();

      const saco = await sacoEnDespensa(creado.id);
      expect(saco?.category).toBe("Preparados");
      expect(saco?.allowedSpecies).toEqual(
        (await getFeedMasterSnapshot()).items.find((i) => i.id === "IG-082")!.targetSpecies,
      );
      // El saco sigue sin copia: la pantalla muestra la clase, no la guarda.
      expect(await columnaCruda()).toEqual({ category: null, feed_type: null, allowed_species: null });
    } finally {
      await pool.query(
        `UPDATE "public"."feed_master_items" SET "default_category" = $1, default_feed_type = $2 WHERE id = 'IG-082'`,
        [ficha.defaultCategory, ficha.defaultFeedType],
      );
      invalidateFeedMasterCache();
    }
  });

  // La lista crítica es una sola desde que `scripts/exportar-huecos-maestro.ts` la importa: la ficha, las columnas
  // «informados/faltantes» del libro y la hoja de brechas leen del mismo arreglo. Se pincha el orden del CSV y que
  // cada `columna` exista en `feed_master_items` —si una migración la renombra, el exportador tiene que romperse
  // acá y no devolver una columna vacía que se lea como «no falta nada»—.
  it("los siete campos críticos son una sola lista y apuntan a columnas reales del maestro", () => {
    expect(CAMPOS_CRITICOS.map((c) => c.etiqueta)).toEqual([
      "MS %",
      "PB % MS",
      "EM kcal/kg MS",
      "Ca % MS",
      "Lis dig % MS",
      "Met+Cys dig % MS",
      "P disp % MS",
    ]);
    const declaradas = new Set(
      Object.values(feedMasterItems).map((c) => (c as { name?: string }).name).filter((n): n is string => !!n),
    );
    for (const c of CAMPOS_CRITICOS) {
      expect(declaradas.has(c.columna), `falta la columna ${c.columna}`).toBe(true);
      expect(c.fuente).toMatch(/^[a-z_]+$/);
    }
  });
});
