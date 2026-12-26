/**
 * Avisos del maestro en `/inicio`, acuse, historial curado y medición de baja (tarea 8, spec B0 §6).
 *
 * Dos cosas hacen este archivo distinto de las pruebas de rutas anteriores:
 *
 * 1. **La medición se prueba con fixture propia y en tres granjas.** El plan proponía anclar `?medir` contra
 *    IG-001 restando los `farm_id` huérfanos de `feed_inventory` (medido: 70 de 132). Eso solo prueba que la
 *    ruta no devuelve 0, y pasa igual aunque el recorrido de granjas esté roto. La siembra en tres granjas
 *    reales sí discrimina: el brief listaba `farms` con `db`, y `farms` tiene RLS forzado con política
 *    `id = app.current_farm_id` (medido con `SET ROLE gallinero_tenant_role`: 0 filas sin contexto, 1 con
 *    contexto) — con ese código la ruta habría reportado «2 bodegas en 1 granja» aquí, y en producción, donde
 *    sí hay dos granjas, el curador leería «sin impacto» y daría de baja igual.
 * 2. **El historial se prueba escribiendo un cambio de verdad**, no con un `INSERT` a `feed_master_edits`: lo
 *    que exige el spec es que la historia que lee la pantalla sea la que el `PATCH` escribió, con su curator y
 *    su cita. Las claves son camel porque `normalizarCambio` (`MaestroAlimentosTable.tsx:667`) solo lee camel;
 *    si la ruta devolviera snake_case, la ficha pintaría `(campo): vacío → vacío`.
 *
 * `IG-953` y no `IG-951`/`IG-952`: las dos ya son fixtures vivas de `feed-master-write-route.test.ts` y
 * `feed-master-propagation.test.ts`, y la suite completa corre los archivos sobre la misma base.
 */
import fs from "node:fs";
import path from "node:path";
import { count, eq, sql } from "drizzle-orm";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { db, pool } from "@/db";
import { controlDb } from "@/db/control";
import { feedInventory, feedMasterEdits, feedMasterItems, feedMasterNotices, users } from "@/db/schema";
import { DEFAULT_FARM_ID, runWithFarmContext } from "@/db/tenant-context";
import { runPendingMigrations } from "@/db/migrate-prod";
import { getSessionUser } from "@/lib/auth";
import { getApiPermission, hasApiPermission } from "@/lib/api-rbac";
import { invalidateFeedMasterCache } from "@/lib/feeding/feed-master-repository";
import { GET as avisosGet, POST as avisosPost } from "@/app/api/superadmin/maestro-alimentos/avisos/route";
import { GET as historialGet } from "@/app/api/superadmin/maestro-alimentos/[ig]/historial/route";
import { PATCH as patchItem } from "@/app/api/superadmin/maestro-alimentos/[ig]/route";

const IG = "IG-953";
const USUARIO_CURADOR = "00000000-0000-0000-0000-0000000000f4";
const USUARIO_NOMBRE = "curadora_maestro_t8";
const BASE = "http://localhost:3000/api/superadmin/maestro-alimentos";

/** Baseline con cita en las dos celdas que se van a parchar: sin cita el guard devuelve 400, no historia. */
const FUENTES_BASE = {
  dry_matter: "fao.org/t8: Dry matter | % as fed | 88.0",
  crude_protein: "fao.org/t8: Crude protein | % DM | 20.0",
};

/** Granja real distinta de la de la sesión global; se resuelve en `beforeAll` leyendo `farms`. */
let granjaRealId = "";

/** Granjas donde este archivo sembró bodega; el borrado tiene que hacerse en el contexto de cada una. */
const granjasSembradas = new Set<string>();

const leerFuente = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), "utf-8");

/** `controlDb.execute` devuelve el wrapper de node-postgres; se centraliza para no repetir el cast cinco veces. */
async function filasPorControl(query: string): Promise<Array<Record<string, unknown>>> {
  const res = await controlDb.execute(sql.raw(query));
  return (res as unknown as { rows: Array<Record<string, unknown>> }).rows;
}

async function sembrarMaestro(): Promise<void> {
  await controlDb.execute(sql.raw(
    `INSERT INTO feed_master_items (id, "group", name, status, row_role, sanitary_status, dry_matter_pct,
        crude_protein_dm_pct, source_url, composition_reviewed_at, field_sources)
     VALUES ('${IG}', 'Pruebas', 'Ingrediente de avisos', 'published', 'alimento', 'CONDICIONAL',
        88.00, 20.00, 'https://fao.org/t8', '2026-12-01', '${JSON.stringify(FUENTES_BASE)}')
     ON CONFLICT (id) DO UPDATE SET dry_matter_pct = 88.00, crude_protein_dm_pct = 20.00,
        status = 'published', source_url = 'https://fao.org/t8', composition_reviewed_at = '2026-12-01',
        field_sources = '${JSON.stringify(FUENTES_BASE)}'`,
  ));
  invalidateFeedMasterCache();
}

/** Bodega de medición: `nutritionProfile` vacío a propósito, para que la propagación de la tarea 7 no la toque. */
async function sembrarBodegaEn(farmId: string): Promise<void> {
  await runWithFarmContext(farmId, async () => {
    await db.insert(feedInventory).values({
      name: "Bodega de medición", category: "Concentrado", feedType: "Otro", unit: "kg",
      standardCatalogId: IG, dryMatterPct: "88.00", nutritionProfile: {},
    });
  });
  granjasSembradas.add(farmId);
}

async function insertarAviso(farmId = DEFAULT_FARM_ID) {
  const [fila] = await controlDb.insert(feedMasterNotices).values({
    farmId,
    masterId: IG,
    columnName: "dryMatterPct",
    valueBefore: "88.00",
    valueAfter: "90.50",
    bodegasAfectadas: 1,
  }).returning({ id: feedMasterNotices.id });
  return fila;
}

async function pedirAvisos() {
  const res = await avisosGet(new NextRequest(`${BASE}/avisos`, { method: "GET" }));
  return { status: res.status, json: await res.json() as { avisos?: Array<Record<string, unknown>>; error?: string } };
}

async function medir(query: string, sesion?: Awaited<ReturnType<typeof getSessionUser>>) {
  const llamar = () => avisosGet(new NextRequest(`${BASE}/avisos?medir=${query}`, { method: "GET" }));
  const res = sesion ? await conSesion(sesion, llamar) : await llamar();
  return { status: res.status, json: await res.json() as { medicion?: { bodegas: number; granjas: number }; error?: string } };
}

async function acusar(id: string) {
  return avisosPost(new NextRequest(`${BASE}/avisos`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }),
  }));
}

/** `ack_at` leído por control: la ruta de acuse corre como granja y este test necesita ver la fila real. */
async function estadoAviso(id: string): Promise<{ existe: boolean; ackAt: string | null }> {
  const [fila] = await filasPorControl(
    `SELECT ack_at::text AS ack_at FROM feed_master_notices WHERE id = '${id}'`,
  );
  return { existe: Boolean(fila), ackAt: (fila?.ack_at as string | null) ?? null };
}

/** Mismo patrón de `tests/feed-master-write-route.test.ts:607`: helper local, no módulo compartido de prueba. */
async function conSesion<T>(usuario: Awaited<ReturnType<typeof getSessionUser>>, prueba: () => Promise<T>): Promise<T> {
  const sesion = vi.mocked(getSessionUser);
  const previa = sesion.getMockImplementation();
  sesion.mockResolvedValue(usuario);
  try {
    return await prueba();
  } finally {
    if (previa) sesion.mockImplementation(previa);
    else sesion.mockResolvedValue(null);
  }
}

/**
 * Sesión de granja para las ramas que no llevan guard de plataforma.
 *
 * El `farmId` tiene que ser una fila **real** de `farms`. El brief proponía un id inventado (`…0009`) y medido
 * salió caro: el trigger `guard_farm_lifecycle_write()` rechaza con `FARM_LIFECYCLE_FARM_MISSING` hasta el
 * `INSERT` por `controlDb` de un aviso cuya granja no existe, así que el caso de acuse nunca llegaría a correr.
 */
function sesionGranjera() {
  return { id: "otro", username: "dueno", name: "Dueño", role: "propietario" as const, farmId: granjaRealId };
}

beforeAll(async () => {
  await runPendingMigrations(pool);
  const [primera] = await filasPorControl(
    `SELECT id FROM farms WHERE id <> '${DEFAULT_FARM_ID}' ORDER BY created_at LIMIT 1`,
  );
  granjaRealId = String(primera?.id ?? "");
  expect(granjaRealId, "gallinero_ci sin una segunda granja registrada: el caso de acuse no es evaluable").toMatch(
    /^[0-9a-f-]{36}$/,
  );
  await db.insert(users).values({
    id: USUARIO_CURADOR, username: USUARIO_NOMBRE, passwordHash: "hash-not-used",
    name: "Curadora de Avisos", role: "admin", farmId: DEFAULT_FARM_ID,
  }).onConflictDoNothing();
  // Sesión de plataforma con `id` uuid: `feed_master_edits.edited_by` es uuid y la sesión global dice "test-user".
  vi.mocked(getSessionUser).mockResolvedValue({
    id: USUARIO_CURADOR, username: USUARIO_NOMBRE, name: "Curadora de Avisos",
    role: "admin", farmId: DEFAULT_FARM_ID, homeFarmId: DEFAULT_FARM_ID,
  });
  await sembrarMaestro();
}, 120_000);

afterAll(async () => {
  // Por granja y por clave del maestro, no por lista de ids: un fallo a mitad de un caso no puede dejar bodegas
  // huérfanas que la suite siguiente lea como inventario real.
  for (const farmId of granjasSembradas) {
    await runWithFarmContext(farmId, async () => {
      await db.delete(feedInventory).where(eq(feedInventory.standardCatalogId, IG));
    });
  }
  await controlDb.delete(feedMasterNotices).where(eq(feedMasterNotices.masterId, IG));
  await controlDb.delete(feedMasterEdits).where(eq(feedMasterEdits.masterId, IG));
  await controlDb.execute(sql.raw(`DELETE FROM feed_master_items WHERE id IN ('${IG}', 'IG-954')`));
  await controlDb.execute(sql.raw(`DELETE FROM users WHERE id = '${USUARIO_CURADOR}'`));
  invalidateFeedMasterCache();
});

describe("anclas de interfaz (sin estas, la pantalla puede mentir sin que nadie lo note)", () => {
  it("el bloque de avisos existe en /inicio, dice qué cambió y acusa recibo", () => {
    const inicio = leerFuente("src/app/(app)/inicio/page.tsx");
    expect(inicio).toMatch("El maestro de alimentos cambió");
    // El candado del plan decía `'"Entendido"'`, entre comillas. Medido: la pantalla renderiza la etiqueta como
    // texto JSX dentro del `<button>` (`inicio/page.tsx:912-918`), no como cadena. Se ancla la forma real y más
    // fuerte: que `Entendido` es el nombre accesible del botón y no un texto perdido en un párrafo.
    expect(inicio).toMatch(/>\s*Entendido\s*<\/button/);
    expect(inicio).toMatch("/api/superadmin/maestro-alimentos/avisos");
    expect(inicio).toMatch(/ackAt|ack_at/);
    // `role="status"`: un bloque que aparece solo cuando hay novedad tiene que anunciarse, no solo pintarse.
    expect(inicio).toMatch('role="status"');
  });

  it("la pantalla de curación dice el costo real antes de confirmar la baja", () => {
    const pantalla = leerFuente(
      "src/app/(app)/configuracion/maestro-alimentos/_components/MaestroAlimentosTable.tsx");
    expect(pantalla).toMatch("Baja lógica");
    expect(pantalla).toMatch("bodegas ligadas");
    expect(pantalla).toMatch("granjas");
    expect(pantalla, "el id no puede ser un campo editable en el alta").not.toMatch(/<Input[^>]*placeholder="IG-/);
  });

  it("el error de validación es estado de campo, no un toast", () => {
    const pantalla = leerFuente(
      "src/app/(app)/configuracion/maestro-alimentos/_components/MaestroAlimentosTable.tsx");
    expect(pantalla).toMatch(/role="alert"/);
    expect(pantalla).toMatch("Sin fuente no se guarda");
    expect(pantalla, "el repo no tiene primitiva de toast").not.toMatch(/\btoast\(/);
  });
});

describe("acuse del aviso", () => {
  it("acusar dos veces no borra ni reescribe el aviso", async () => {
    const fila = await insertarAviso();
    expect((await acusar(fila.id)).status).toBe(200);
    expect((await acusar(fila.id)).status).toBe(404);
    const estado = await estadoAviso(fila.id);
    expect(estado.existe).toBe(true);       // no se borra: cuándo se enteró la granja es parte de la auditoría
    expect(estado.ackAt).not.toBeNull();    // y conserva el primer acuse, no el del reintento
  });

  it("la lista solo trae pendientes y un id basura es 400, no 500", async () => {
    const pendiente = await insertarAviso();
    const acusado = await insertarAviso();
    await acusar(acusado.id);
    const { status, json } = await pedirAvisos();
    expect(status).toBe(200);
    const vistos = (json.avisos ?? []).map((a) => a.id);
    expect(vistos).toContain(pendiente.id);
    expect(vistos).not.toContain(acusado.id);
    // Forma de la fila que consume `/inicio` (`inicio/page.tsx:139-147`). Sin este candado, una ruta que dejara
    // de proyectar las columnas pintaría «IG-953 · undefined pasó de sin dato a sin dato · 0 bodegas».
    const filaVista = (json.avisos ?? []).find((a) => a.id === pendiente.id);
    expect(filaVista).toMatchObject({
      masterId: IG, columnName: "dryMatterPct", valueBefore: "88.00", valueAfter: "90.50", bodegasAfectadas: 1,
    });
    expect(filaVista?.ackAt, "la lista solo puede traer pendientes").toBeNull();
    // `id` va a una columna uuid: sin validación, Postgres responde 22P02 y `withApiHandler` lo pinta 500.
    const basura = await acusar("hola");
    expect(basura.status).toBe(400);
    expect((await basura.json()).error).toMatch(/no es válido/);
  });
});

describe("?medir: el número del diálogo de baja tiene que ser una medición", () => {
  it("cuenta las bodegas de cada granja, no solo las de la granja de la sesión", async () => {
    const otras = await filasPorControl(
      `SELECT id FROM farms WHERE id <> '${DEFAULT_FARM_ID}' ORDER BY created_at LIMIT 2`,
    );
    expect(otras.length, "esta ancla necesita al menos dos granjas registradas").toBe(2);
    await sembrarBodegaEn(DEFAULT_FARM_ID);
    await sembrarBodegaEn(DEFAULT_FARM_ID);
    for (const fila of otras) await sembrarBodegaEn(String(fila.id));

    const res = await medir(IG);
    expect(res.status, JSON.stringify(res.json)).toBe(200);
    // 4 bodegas en 3 granjas. Con el `db.select().from(farms)` del brief salía `{ bodegas: 2, granjas: 1 }`.
    expect(res.json.medicion).toEqual({ bodegas: 4, granjas: 3 });
  });

  it("sobre las bodegas vivas del catálogo el número no es cero y no cuenta granjas fantasma", async () => {
    // Oracle independiente, medido acá y no quemado: `feed_inventory` acumula 132 filas de IG-001 sembradas por
    // suites antiguas y varias tienen `farm_id` que nunca fue granja. La ruta recorre `farms`, así que su
    // número correcto es la resta; si mañana se limpian los fixtures, la igualdad sigue siendo verdad.
    const [total] = await db.select({ n: count() }).from(feedInventory)
      .where(eq(feedInventory.standardCatalogId, "IG-001"));
    const [huerfanas] = await filasPorControl(
      `SELECT count(*)::int AS n FROM feed_inventory i WHERE i.standard_catalog_id = 'IG-001'
         AND NOT EXISTS (SELECT 1 FROM farms a WHERE a.id = i.farm_id)`,
    );
    const esperado = Number((total as { n: number }).n) - Number(huerfanas?.n ?? 0);
    expect(esperado, "IG-001 se quedó sin bodegas registradas: esta ancla ya no discrimina").toBeGreaterThan(0);

    const res = await medir("IG-001");
    expect(res.status).toBe(200);
    expect(res.json.medicion?.bodegas).toBe(esperado);
    expect(res.json.medicion?.granjas).toBeGreaterThan(0);
    expect(res.json.medicion!.granjas).toBeLessThanOrEqual(esperado);
  });

  it("una clave sin bodegas dice 0 y una forma inválida dice 400", async () => {
    const cero = await medir("IG-005");   // medido: IG-005 no aparece en feed_inventory
    expect(cero.status).toBe(200);
    expect(cero.json.medicion).toEqual({ bodegas: 0, granjas: 0 });
    const malo = await medir("hola");
    expect(malo.status).toBe(400);
    expect(malo.json.error).toMatch(/IG-###/);
  });
});

describe("guard de plataforma en las ramas que atraviesan todas las granjas", () => {
  it("el prefijo de `api-rbac.ts` cubre las rutas nuevas sin editar el archivo", () => {
    // `getApiPermission` recibe **pathname**, no URL completa: pasarle `http://localhost:3000/...` cae al final
    // de la función y devuelve `null`, que `hasApiPermission` lee como «sin permiso» — el falso negativo que esta
    // prueba tenía encima hasta medirlo.
    for (const ruta of [`/api/superadmin/maestro-alimentos/avisos`,
      `/api/superadmin/maestro-alimentos/${IG}/historial`]) {
      expect(getApiPermission(ruta, "GET"), "la ruta nueva quedó fuera del prefijo curado").toBe("settings:manage");
      expect(hasApiPermission("operario", getApiPermission(ruta, "GET")),
        "un operario no tiene que leer ni la historia ni el inventario de las demás").toBe(false);
    }
  });

  it("el propietario pasa el RBAC y aun así no puede medir ni leer historia", async () => {
    // Se aseveran las dos mitades: si alguien borra `guardarMaestro()` confiando en la entrada de prefijo de
    // `api-rbac.ts`, lo que cae es esta prueba y no un 403 huérfano. `propietario` tiene **todas** las
    // permisiones (`OWNER_PERMISSIONS`, `src/lib/rbac.ts:83-88`), así que el 403 solo puede venir del guard.
    expect(hasApiPermission("propietario", getApiPermission("/api/superadmin/maestro-alimentos/avisos", "GET")))
      .toBe(true);
    expect(hasApiPermission("propietario", getApiPermission(`/api/superadmin/maestro-alimentos/${IG}/historial`, "GET")))
      .toBe(true);
    const res = await medir("IG-001", sesionGranjera());
    expect(res.status).toBe(403);
    const historial = await conSesion(sesionGranjera(), () => historialGet(
      new NextRequest(`${BASE}/${IG}/historial`, { method: "GET" }),
      { params: Promise.resolve({ ig: IG }) },
    ));
    expect(historial.status).toBe(403);
    expect((await historial.json())?.error).toContain("plataforma");
  });

  it("la lista y el acuse NO llevan guard: si se los pone, el granjero no puede cerrar el aviso", async () => {
    const granjera = sesionGranjera();
    const fila = await insertarAviso(granjera.farmId);
    await conSesion(granjera, async () => {
      const lista = await pedirAvisos();
      expect(lista.status, "el acuse muere si `/avisos` hereda el guard de plataforma").toBe(200);
      expect((lista.json.avisos ?? []).map((a) => a.id)).toContain(fila.id);
      expect((await acusar(fila.id)).status).toBe(200);
    });
  });
});

describe("historial curado de una fila", () => {
  it("lo que pinta la ficha es lo que el PATCH escribió, con curator y con cita", async () => {
    const leido = await controlDb.select().from(feedMasterItems).where(eq(feedMasterItems.id, IG));
    const token = new Date((leido[0] as unknown as { updatedAt: Date }).updatedAt).toISOString();
    const res = await patchItem(
      new NextRequest(`${BASE}/${IG}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          expectedUpdatedAt: token,
          patch: {
            dryMatterPct: "90.5",
            crudeProteinDmPct: "21.5",
            fieldSources: {
              dry_matter: "fao.org/t8: Dry matter | % as fed | 90.5",
              crude_protein: "fao.org/t8: Crude protein | % DM | 21.5",
            },
            sourceUrl: "https://fao.org/t8",
            compositionReviewedAt: "2026-12-26",
          },
        }),
      }),
      { params: Promise.resolve({ ig: IG }) },
    );
    const editado = await res.json() as { cambiadas?: string[]; error?: string };
    expect(res.status, JSON.stringify(editado)).toBe(200);
    expect(new Set(editado.cambiadas)).toEqual(
      new Set(["dryMatterPct", "crudeProteinDmPct", "fieldSources", "compositionReviewedAt"]));

    const historial = await historialGet(
      new NextRequest(`${BASE}/${IG}/historial`, { method: "GET" }),
      { params: Promise.resolve({ ig: IG }) },
    );
    expect(historial.status).toBe(200);
    const json = await historial.json() as { cambios: Array<Record<string, unknown>> };
    expect(Array.isArray(json.cambios)).toBe(true);
    // El contrato no es «dos cambios»: es **los mismos que el PATCH declaró**. La pantalla pinta la historia que
    // escribió el `PATCH`, así que si el diff y la historia se desalinean, la ficha cuenta otra cosa. Quemar 2 era
    // además falso: el patch mueve las dos celdas numéricas, la fecha de consulta y las fuentes por campo, porque
    // la regla «Sin fuente no se guarda» obliga a que la cita nueva viaje en el mismo guardado.
    expect(json.cambios.length).toBe(editado.cambiadas!.length);
    expect(new Set(json.cambios.map((c) => c.columnName))).toEqual(new Set(editado.cambiadas));
    for (const cambio of json.cambios) {
      // Claves camel: `normalizarCambio` no lee snake_case y la ficha pintaría `(campo): vacío → vacío`.
      expect(cambio, "la ruta cambió de forma y la pantalla dejaría de leerla").toHaveProperty("columnName");
      expect(cambio).toHaveProperty("valueBefore");
      expect(cambio).toHaveProperty("valueAfter");
      expect(String(cambio.createdAt ?? "").trim(), "un cambio sin fecha no es auditable").not.toBe("");
      expect(cambio.curator, "un cambio sin curator no dice quién lo curó").toBe("Curadora de Avisos");
      expect(cambio.sourceCited, "un cambio sin cita no se puede volver a verificar").toBe("https://fao.org/t8");
    }
  });

  it("fila inexistente o id mal escrito es 404, y fila sin cambios es arreglo vacío", async () => {
    const sinFila = await historialGet(
      new NextRequest(`${BASE}/IG-999/historial`, { method: "GET" }),
      { params: Promise.resolve({ ig: "IG-999" }) },
    );
    expect(sinFila.status).toBe(404);
    const malo = await historialGet(
      new NextRequest(`${BASE}/gallinas/historial`, { method: "GET" }),
      { params: Promise.resolve({ ig: "gallinas" }) },
    );
    expect(malo.status).toBe(404);
    // `IG-954` se siembra sin una sola edición: es el estado vacío legítimo de la ficha, que no es un 404.
    await controlDb.execute(sql.raw(
      `INSERT INTO feed_master_items (id, "group", name, status, row_role)
       VALUES ('IG-954', 'Pruebas', 'Fila sin historia', 'published', 'alimento')
       ON CONFLICT (id) DO NOTHING`,
    ));
    await controlDb.delete(feedMasterEdits).where(eq(feedMasterEdits.masterId, "IG-954"));
    const vacio = await historialGet(
      new NextRequest(`${BASE}/IG-954/historial`, { method: "GET" }),
      { params: Promise.resolve({ ig: "IG-954" }) },
    );
    expect(vacio.status).toBe(200);
    expect((await vacio.json()).cambios).toEqual([]);
  });
});
