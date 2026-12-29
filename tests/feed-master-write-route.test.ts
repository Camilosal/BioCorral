// tests/feed-master-write-route.test.ts
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq, sql } from "drizzle-orm";
import { controlDb } from "@/db/control";
import { feedMasterItems, users } from "@/db/schema";
import { runPendingMigrations } from "@/db/migrate-prod";
import { db, pool } from "@/db";
import { controlPool } from "@/db/control";
import { getSessionUser } from "@/lib/auth";
import { DEFAULT_FARM_ID } from "@/db/tenant-context";
import { getApiPermission, hasApiPermission } from "@/lib/api-rbac";
import { CAMPOS_EDITABLES, CELDA_NUTRICIONAL, CLAVE_DE_FUENTE, LIMITE_TEXTO, OBLIGATORIAS, VOCABULARIOS,
  diffDeCeldas, guardarMaestro, normalizarFuentesPorCampo, validarEnvioMaestro,
  type FilaMaestro } from "@/lib/feeding/feed-master-editable";
import { filaPlataforma, getFeedMasterSnapshot, invalidateFeedMasterCache } from "@/lib/feeding/feed-master-repository";
import { findByIdInCatalog } from "@/lib/feeding/standard-feed-catalog";
import { GET as maestroGet, POST as maestroPost } from "@/app/api/superadmin/maestro-alimentos/route";
import { PATCH as maestroPatch } from "@/app/api/superadmin/maestro-alimentos/[ig]/route";

const IG_TEST = "IG-950";
/** Fila sembrada con `now()` del servidor: `updated_at` quedó en `.172349+00`, microsegundos reales. Sirve de
 * centinela al candado, que compara en milisegundos porque el token que expone el `GET` es `toISOString()`. */
const IG_CENTINELA = "IG-951";
const igNumeros = async () =>
  (await controlDb.execute(sql.raw(
    `SELECT max(substr(id, 4)::int) AS n FROM feed_master_items WHERE id ~ '^IG-[0-9]{3}$'`,
  ))) as unknown as { rows: Array<{ n: number }> };

/**
 * La sesión de prueba global (`tests/setup.ts`) trae `id: "test-user"`, y `feed_master_edits.edited_by` es
 * `uuid`: firmar el historial con esa sesión devuelve `invalid input syntax for type uuid` (22P02) y la ruta
 * entera cae en 500. Medido aquí, no en producción — el login real genera uuid (`users.id` es
 * `defaultRandom()`), así que el defecto es del arreglo de pruebas, no del guard ni de la ruta. Este describe
 * reemplaza la sesión por un curador de plataforma con id uuid y siembra su fila en `users` para poder
 * aseverar también el `LEFT JOIN users` que pone el nombre (restricción 5).
 */
const USUARIO_CURADOR = "00000000-0000-0000-0000-0000000000f1";

async function post(body: unknown) {
  const res = await maestroPost(new NextRequest("http://localhost:3000/api/superadmin/maestro-alimentos", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }));
  return { status: res.status, json: await res.json() };
}

/**
 * Fila cruda del maestro con los nombres que usa la ruta (camelCase), no snake_case: `SELECT *` devolvería
 * `dry_matter_pct` y cualquier comparación con el patch del test sería `undefined`. Se lee por drizzle para
 * conservar los tipos reales (`updatedAt` es `Date`, no texto) — el candado se prueba precisamente sobre eso.
 */
async function leer(ig: string): Promise<Record<string, unknown>> {
  const [fila] = await controlDb.select().from(feedMasterItems).where(eq(feedMasterItems.id, ig));
  return fila as unknown as Record<string, unknown>;
}

async function parchar(ig: string, body: unknown) {
  const res = await maestroPatch(
    new NextRequest(`http://localhost:3000/api/superadmin/maestro-alimentos/${ig}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ ig }) },
  );
  return { status: res.status, json: await res.json() };
}

/** Estado de una celda de la fila cruda, para aseverar sin depender del orden de `created_at` del historial. */
async function celdaCruda(ig: string, columna: string): Promise<string | null> {
  const res = await controlDb.execute(sql.raw(
    `SELECT ${columna}::text AS v FROM feed_master_items WHERE id = '${ig}'`,
  ));
  const [fila] = (res as unknown as { rows: Array<{ v: string | null }> }).rows;
  return fila?.v ?? null;
}

async function historialDe(ig: string) {
  const res = await controlDb.execute(sql`
    SELECT column_name, value_before, value_after, edited_by, source_cited
      FROM feed_master_edits WHERE master_id = ${ig} ORDER BY created_at, column_name`);
  return (res as unknown as {
    rows: Array<{ column_name: string; value_before: string | null; value_after: string | null;
      edited_by: string | null; source_cited: string | null }>;
  }).rows;
}

/** Nombre de la columna cruda a partir del nombre editable que usa el guard (`defaultCategory` → `default_category`). */
const columnaDe = (campo: string) => campo.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

/** Filas de historia de UNA IG, contadas en la tabla: el `cambiadas` de la respuesta no es evidencia. */
async function filasDeHistoria(ig: string): Promise<number> {
  const res = await controlDb.execute(sql`SELECT count(*)::int AS n FROM feed_master_edits WHERE master_id = ${ig}`);
  return Number((res as unknown as { rows: Array<{ n: number }> }).rows[0].n);
}

/**
 * Siembra una celda vocabular en crudo (un `PATCH` para esto dejaría justo la historia que las anclas de la
 * ronda 4 niegan). El valor entra como parámetro, no interpolado.
 */
async function sembrarCelda(campo: string, valor: string): Promise<void> {
  await controlDb.execute(sql`
    UPDATE feed_master_items SET ${sql.raw(columnaDe(campo))} = ${valor} WHERE id = ${IG_TEST}`);
}

// La alta escribe filas reales en el maestro y `tests/feed-composition-provenance.test.ts` cuenta 126:
// sin recoger los ids asignados, el afterAll dejaría huérfanas que rompen la suite completa. Se anotan antes
// de aseverar, para que un fallo en la aserción no deje la fila viva.
const idsCreados: string[] = [];
const registrarAlta = (json: unknown) => {
  const id = (json as { item?: { id?: unknown } })?.item?.id;
  if (typeof id === "string") idsCreados.push(id);
};

async function conteoMaestro(): Promise<number> {
  const res = await controlDb.execute(sql`SELECT count(*)::int AS n FROM feed_master_items`);
  return Number((res as unknown as { rows: Array<{ n: number }> }).rows[0].n);
}

async function conteoEdits(): Promise<number> {
  const res = await controlDb.execute(sql`SELECT count(*)::int AS n FROM feed_master_edits`);
  return Number((res as unknown as { rows: Array<{ n: number }> }).rows[0].n);
}

/**
 * Así arma el envío la pantalla (tarea 5): toma el payload de plataforma y manda **todas** las editables, con
 * `null` en las que el item no trae — no las omite. Vive una sola vez porque el contrato es ese reenvío
 * entero: un `pick` que dejara de mandar una clave, en vez de mandarla vacía, taparía el hueco que las anclas
 * del payload intentan cerrar.
 */
function envioPintado(item: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(CAMPOS_EDITABLES.map((c) => [c, item[c] ?? null]));
}

beforeAll(async () => {
  await runPendingMigrations(pool);
  await controlDb.execute(sql.raw(`DELETE FROM feed_master_edits WHERE master_id = '${IG_TEST}'`));
  await controlDb.execute(sql.raw(`DELETE FROM feed_master_items WHERE id = '${IG_TEST}'`));
  await controlDb.execute(sql.raw(`DELETE FROM feed_master_edits WHERE master_id = '${IG_CENTINELA}'`));
  await controlDb.execute(sql.raw(`DELETE FROM feed_master_items WHERE id = '${IG_CENTINELA}'`));
  // Fija `updated_at` en crudo con `now()`: el default de la tabla hace lo mismo al sembrar, así que la
  // centinela reproduce la única forma real de que la columna tenga dígitos sub-milisegundos. Insertarla por
  // la ruta no servía — el `PATCH` escribe `new Date()` y eso siempre casa con `toISOString()`.
  await controlDb.execute(sql.raw(
    `INSERT INTO feed_master_items (id, "group", name, sanitary_status, dry_matter_pct, source_url,
        composition_reviewed_at, field_verdict, row_role, status, updated_at)
     VALUES ('${IG_CENTINELA}', 'Pruebas', 'Centinela de microsegundos', 'CONDICIONAL', 86.30,
        'https://www.fao.org/es/', '2026-12-25', 'no_generalizable', 'alimento', 'published', now())`,
  ));
  invalidateFeedMasterCache();
});

afterAll(async () => {
  await controlDb.execute(sql.raw(`DELETE FROM feed_master_edits WHERE master_id = '${IG_TEST}'`));
  await controlDb.execute(sql.raw(`DELETE FROM feed_master_items WHERE id = '${IG_TEST}'`));
  await controlDb.execute(sql.raw(`DELETE FROM feed_master_edits WHERE master_id = '${IG_CENTINELA}'`));
  await controlDb.execute(sql.raw(`DELETE FROM feed_master_items WHERE id = '${IG_CENTINELA}'`));
  // El curador sembrado se borra acá y no en el `afterAll` del describe: si un caso falla antes de llegar
  // allá, el anidado igual corre, pero un fallo del proceso (timeout, `--bail`, caídas del pool) no — y la
  // fila en `users` quedaba huérfana para toda la suite. El `describe` de edición la recrea con
  // `onConflictDoNothing`, así que borrarla dos veces es inocuo.
  await db.delete(users).where(eq(users.id, USUARIO_CURADOR));
  for (const id of idsCreados) {
    await controlDb.execute(sql`DELETE FROM feed_master_edits WHERE master_id = ${id}`);
    await controlDb.execute(sql`DELETE FROM feed_master_items WHERE id = ${id}`);
  }
  invalidateFeedMasterCache();
});

describe("alta del maestro desde la ruta de plataforma", () => {
  it("el GET devuelve también las filas retiradas, que el catálogo de granja no ve", async () => {
    const res = await maestroGet(new NextRequest("http://localhost:3000/api/superadmin/maestro-alimentos"));
    const { items } = await res.json();
    expect(res.status).toBe(200);
    expect(Array.isArray(items)).toBe(true);
    expect(items.every((i: { status: string }) => ["published", "retirada"].includes(i.status))).toBe(true);
  });

  it("rechaza el `id` enviado por el cliente: la numeración la asigna el servidor", async () => {
    const { status, json } = await post({ id: IG_TEST, name: "Ingrediente de prueba" });
    expect(status).toBe(400);
    expect(json.error).toContain("id");
  });

  it("asigna el siguiente IG-### y nace publicada y como alimento", async () => {
    const antes = (await igNumeros()).rows[0].n;
    const { status, json } = await post({ name: "Ingrediente de prueba", group: "Pruebas" });
    registrarAlta(json);
    expect(status).toBe(201);
    expect(json.item.id).toBe(`IG-${String(antes + 1).padStart(3, "0")}`);
    expect(json.item.status).toBe("published");
    expect(json.item.rowRole).toBe("alimento");
  });

  it("un vocabulario desconocido es 400 que lista los permitidos", async () => {
    const { status, json } = await post({ name: "Prueba", fraction: "mineral" });
    expect(status).toBe(400);
    expect(json.errores.fraction).toContain("grano");
  });

  it("rechaza lo que la columna no puede almacenar, en vez de dejar que el INSERT reviente con 500", async () => {
    // Medido antes de la validación: `name` de 250 caracteres devolvía 500 con `22001 value too long` y
    // `sanitaryStatus` vacío 500 con `23502`. Un 500 no le dice al curador qué campo tocar.
    const antes = await conteoMaestro();
    const largo = await post({ name: "x".repeat(LIMITE_TEXTO.name + 50), group: "Pruebas" });
    registrarAlta(largo.json); // si el guard se cae, la fila que escape tiene que tener quién la borre
    expect(largo.status).toBe(400);
    expect(largo.json.errores.name).toContain(String(LIMITE_TEXTO.name));
    const obligatoria = await post({ name: "Prueba", group: "Pruebas", sanitaryStatus: "" });
    registrarAlta(obligatoria.json);
    expect(obligatoria.status).toBe(400);
    expect(obligatoria.json.errores.sanitaryStatus).toContain("obligatoria");
    expect(await conteoMaestro(), "ningún rechazo puede dejar fila").toBe(antes);
  });

  it("las columnas jsonb exigen su forma y aceptan la cadena JSON", async () => {
    // `field_sources` es un objeto clave→cita y las dos listas son arreglos: una cadena sin comas ni llaves
    // no es jsonb, y Postgres lo cobra con `22P02` dentro de la transacción (500).
    const antes = await conteoMaestro();
    const noParseable = await post({ name: "Prueba", group: "Pruebas", targetSpeciesJson: "gallinas" });
    registrarAlta(noParseable.json);
    expect(noParseable.status).toBe(400);
    expect(noParseable.json.errores.targetSpeciesJson).toContain("No es JSON válido");
    const formaEquivocada = await post({ name: "Prueba", group: "Pruebas", fieldSources: ["cita"] });
    registrarAlta(formaEquivocada.json);
    expect(formaEquivocada.status).toBe(400);
    expect(formaEquivocada.json.errores.fieldSources).toContain("objeto");
    expect(await conteoMaestro(), "un jsonb rechazado no escribe").toBe(antes);

    const enviadaComoTexto = await post({
      name: "Ingrediente de prueba json", group: "Pruebas",
      targetSpeciesJson: '["Gallina"]', fieldSources: '{"crude_protein":"FAO"}',
    });
    registrarAlta(enviadaComoTexto.json);
    expect(enviadaComoTexto.status).toBe(201);
    const id = String(enviadaComoTexto.json.item.id);
    const cruda = await controlDb.execute(sql`
      SELECT target_species_json AS especies, field_sources AS fuentes,
             jsonb_typeof(target_species_json) AS tipo_especies
        FROM feed_master_items WHERE id = ${id}`);
    const fila = (cruda as unknown as { rows: Array<Record<string, unknown>> }).rows[0];
    expect(fila.tipo_especies).toBe("array");
    expect(fila.especies).toEqual(["Gallina"]);
    expect(fila.fuentes).toEqual({ crude_protein: "FAO" });
  });

  it("las cuatro rutas que devolvían 500 nombran ahora el campo", async () => {
    // Medido sobre la tabla real antes de este cambio: `sanitaryStatus: "Bueno"` reventaba contra el CHECK
    // `feed_master_items_sanitary_check` (23514), `compositionReviewedAt: "2026-02-31"` contra el tipo `date`
    // (22007), un cuerpo `[]` con propiedades se colaba por el `typeof body === "object"` y con la IG-999 viva
    // el alta pedía `IG-1000`, que el CHECK `^IG-[0-9]{3}$` también rechaza (23514). Los cuatro eran 500 sin
    // decirle al curador qué tocar.
    const antes = await conteoMaestro();
    const sanitario = await post({ name: "Prueba", group: "Pruebas", sanitaryStatus: "Bueno" });
    registrarAlta(sanitario.json);
    expect(sanitario.status).toBe(400);
    expect(sanitario.json.errores.sanitaryStatus).toContain("RESTRINGIDO");

    const impossible = await post({ name: "Prueba", group: "Pruebas", compositionReviewedAt: "2026-02-31" });
    registrarAlta(impossible.json);
    expect(impossible.status).toBe(400);
    expect(impossible.json.errores.compositionReviewedAt).toContain("no existe en el calendario");
    const doce = await post({ name: "Prueba", group: "Pruebas", compositionReviewedAt: "2026-13-01" });
    registrarAlta(doce.json);
    expect(doce.json.errores.compositionReviewedAt).toContain("no existe en el calendario");

    const arreglo = await post([{ name: "Prueba", group: "Pruebas" }]);
    expect(arreglo.status).toBe(400);
    expect(arreglo.json.error).toContain("Solicitud inválida");

    // Una fecha con calendario real sigue entrando: el rechazo no puede ser un `400` para todo.
    const legitima = await post({ name: "Ingrediente fechado", group: "Pruebas", compositionReviewedAt: "2026-02-28" });
    registrarAlta(legitima.json);
    expect(legitima.status).toBe(201);
    expect(await conteoMaestro(), "los rechazos no escriben; la fecha legítima sí").toBe(antes + 1);
  });

  it("el maestro saturado devuelve 409 con causa, no un 500 de CHECK", async () => {
    // La numeración cabe en tres dígitos por contrato del CHECK. Agotar no es un error del curador, es una
    // decisión de esquema: se anuncia con la salida que le toca (409) y sin dejar fila.
    await controlDb.execute(sql.raw(`DELETE FROM feed_master_items WHERE id = 'IG-999'`));
    await controlDb.execute(sql.raw(
      `INSERT INTO feed_master_items (id, "group", name, sanitary_status) VALUES ('IG-999','Pruebas','centinela','CONDICIONAL')`,
    ));
    // `registrarAlta` no puede anotar la centinela (el 409 no trae `item`), así que se registra a mano: sin
    // esto, una aserción que falle a mitad del test deja la IG-999 viva, el `afterAll` no la toca, y toda
    // alta posterior de cualquier archivo devuelve 409 con el maestro en 127 filas.
    idsCreados.push("IG-999");
    const antes = await conteoMaestro();
    const saturada = await post({ name: "Prueba", group: "Pruebas" });
    registrarAlta(saturada.json);
    expect(saturada.status).toBe(409);
    expect(saturada.json.error).toContain("IG-999");
    expect(await conteoMaestro(), "la alta agotada no escribe").toBe(antes);
    await controlDb.execute(sql.raw(`DELETE FROM feed_master_items WHERE id = 'IG-999'`));
  });

  it("las columnas que la interfaz enlaza aceptan las formas sembradas y rechazan esquemas imposibles", async () => {
    // `imageUrl` delega en `normalizeFeedImageUrl`, que es la puerta que ya usa la lectura del catálogo
    // (`standard-feed-catalog.ts:231`) y la escritura de bodega: preset `/images/…`, adjunto
    // `/api/adjuntos?id=…`, `http(s)` y data URI acotado. Medido: las 126 filas del maestro guardan ruta
    // relativa, así que un regex propio más estrecho las volvía ineditables a todas y dejaba a la plataforma
    // con menos capacidad de curación que la bodega. `sourceUrl` sí queda acotado a http(s): la pantalla lo
    // pinta como `<a href>`, y un `javascript:` ahí sí se ejecuta.
    const antes = await conteoMaestro();
    const script = await post({ name: "Prueba", group: "Pruebas", imageUrl: "javascript:alert(1)" });
    registrarAlta(script.json);
    expect(script.status).toBe(400);
    expect(script.json.errores.imageUrl).toContain("https://");
    const citaRelativa = await post({ name: "Prueba", group: "Pruebas", sourceUrl: "/documentos/fao.pdf" });
    registrarAlta(citaRelativa.json);
    expect(citaRelativa.status).toBe(400);
    expect(citaRelativa.json.errores.sourceUrl).toContain("http");
    const datos = await post({ name: "Prueba", group: "Pruebas", sourceUrl: "data:text/html,<script>" });
    registrarAlta(datos.json);
    expect(datos.status).toBe(400);
    expect(await conteoMaestro(), "una URL rechazada no escribe").toBe(antes);

    const preset = await post({ name: "Ingrediente con preset", group: "Pruebas",
      imageUrl: "/images/alimentos/concentrado-aves.svg" });
    registrarAlta(preset.json);
    expect(preset.status, "la forma que usan las 126 filas debe seguir siendo almacenable").toBe(201);
    const adjunto = await post({ name: "Ingrediente con adjunto", group: "Pruebas",
      imageUrl: `/api/adjuntos?id=${DEFAULT_FARM_ID}` });
    registrarAlta(adjunto.json);
    expect(adjunto.status, "la bodega sube fotos por adjuntos; el maestro no puede admitir menos").toBe(201);
  });

  it("vaciar `fieldSources` guarda NULL, no `{}`: la edición no puede inventar un cambio", async () => {
    // Con `{}`, una edición que no tocó las fuentes produce `NULL → {}` y el diff del PATCH (tarea 4) lo lee
    // como celda modificada: nacería historia de un cambio que nadie hizo y, en la propagación, un aviso a las
    // bodegas por nada. La columna es nullable y su tipo declarado es `Record<string, string> | null`.
    expect(validarEnvioMaestro({ name: "X", group: "G", fieldSources: "" } as never, null).patch.fieldSources)
      .toBeNull();
    expect(validarEnvioMaestro({ name: "X", group: "G", fieldSources: {} } as never, null).patch.fieldSources)
      .toBeNull();
    expect(validarEnvioMaestro({ name: "X", group: "G", fieldSources: '{"lysine":"ICB"}' } as never, null)
      .patch.fieldSources).toEqual({ lysine: "ICB" });
  });

  it("el body no decide qué columnas se escriben: las de fuera de la whitelist se ignoran", async () => {
    // El bucle del guard recorre `CAMPOS_EDITABLES`, no las claves del body: por eso «ignoradas, no
    // rechazadas» es cierto. Se fija por prueba porque `route.ts` castiga el patch
    // (`patch as Partial<$inferInsert>`), lo que desactiva al compilador como segunda puerta, y porque
    // reordenar el bucle hacia `Object.keys(body)` es justamente como se «arregla» un 400 molesto bajo
    // presión: las columnas no curables (`presentation`, `priority`, `syncedAt`) y `updatedAt` volverían a
    // lo que mande el cliente sin que ningún test se quejara.
    const antes = await conteoMaestro();
    const sucio = JSON.parse('{"name":"Ingrediente blindado","group":"Pruebas","presentation":"pellet",'
      + '"priority":"P1","syncedAt":"2020-01-01T00:00:00.000Z","updatedAt":"2000-01-01T00:00:00.000Z",'
      + '"__proto__":{"contaminado":true}}');
    const { status, json } = await post(sucio);
    registrarAlta(json);
    expect(status).toBe(201);
    const cruda = await controlDb.execute(sql`
      SELECT presentation AS presentacion, priority AS prioridad, synced_at AS sincronizado,
             extract(year FROM updated_at)::int AS anio
        FROM feed_master_items WHERE id = ${String(json.item.id)}`);
    const fila = (cruda as unknown as { rows: Array<Record<string, unknown>> }).rows[0];
    expect(fila.presentacion, "`presentation` no es curable por la ruta").toBeNull();
    expect(fila.prioridad, "`priority` no es curable por la ruta").toBeNull();
    expect(fila.sincronizado, "`synced_at` no es curable por la ruta").toBeNull();
    expect(fila.anio, "el `updatedAt` forzado por el servidor no lo fija el cliente").toBe(
      new Date().getUTCFullYear());
    // El `__proto__` del JSON llega como propiedad propia; si el guard copiara claves del body en un objeto
    // nuevo, la contaminación sería de proceso, no de fila.
    expect(({} as Record<string, unknown>).contaminado, "prototype pollution").toBeUndefined();
    expect(await conteoMaestro()).toBe(antes + 1);
  });

  it("el alta ignora `status` y `rowRole` en vez de rebotar por un campo que el servidor pisa", async () => {
    // Los selects del formulario de alta pueden llegar vacíos. La ruta fuerza `status: "published"` y
    // `rowRole: "alimento"` tres líneas más abajo, así que rechazar el `""` por estar en `OBLIGATORIAS` era
    // un 400 por un valor que no se iba a usar: ruido de contrato para la pantalla de la tarea 5. En el
    // `PATCH` no se recorta nada — ahí `status` sí es editable, porque retirar y reactivar es curación.
    const antes = await conteoMaestro();
    const { status, json } = await post({ name: "Ingrediente de alta vacía", group: "Pruebas",
      status: "", rowRole: "" });
    registrarAlta(json);
    expect(status).toBe(201);
    expect(json.item.status).toBe("published");
    expect(json.item.rowRole).toBe("alimento");
    expect(await conteoMaestro()).toBe(antes + 1);
  });

  it("una celda nutricional en blanco no se almacena como cero", () => {
    // `Number("  ")` y `Number([])` valen 0 y `Number(true)` vale 1, y los helpers de la casa solo consideran
    // vacío el `""` sin recortar. Un cero en `crude_protein_dm_pct` significa «analizado, sin proteína» para
    // el cálculo de ración (`ration.ts` condiciona `proteínaComplete` a que la celda exista); en la tarea 4
    // además genera historia `86.30 → 0.00` y aviso a bodegas por un campo que el curador dejó vacío.
    const blanco = validarEnvioMaestro({ name: "X", group: "G", crudeProteinDmPct: " " } as never, null);
    expect(blanco.errores).toEqual({});
    expect(blanco.patch.crudeProteinDmPct).toBeNull();
    expect(validarEnvioMaestro({ name: "X", group: "G", crudeProteinDmPct: [] } as never, null)
      .errores.crudeProteinDmPct).toContain("número");
    expect(validarEnvioMaestro({ name: "X", group: "G", lysineDigDmPct: true } as never, null)
      .errores.lysineDigDmPct).toContain("número");
    // Con `filaActual` sin la celda, el `86.3` nuevo cae en la regla de fuente (una proteína que nace acá
    // necesita su cita) y el envío vuelve con `patch: {}`; se prueba sobre una fila que ya la tenía.
    expect(validarEnvioMaestro({ name: "X", group: "G", crudeProteinDmPct: " 86.3 " } as never,
      { crudeProteinDmPct: "80.00" } as never).patch.crudeProteinDmPct).toBe("86.30");
  });

  it("las listas jsonb exigen elementos de texto, no cualquier arreglo", () => {
    // `["Gallina", 5, {}]` es un arreglo y se almacenaba tal cual: la lectura lo contiene
    // (`normalizeFeedSpeciesList`), así que el costo no es un 500 sino un maestro compartido con tipos
    // mezclados que cada consumidor tendría que defenderse de leer.
    expect(validarEnvioMaestro({ name: "X", group: "G", targetSpeciesJson: ["Gallina", 5] } as never, null)
      .errores.targetSpeciesJson).toContain("texto");
    expect(validarEnvioMaestro({ name: "X", group: "G", fieldSources: { lysine: 5 } } as never, null)
      .errores.fieldSources).toContain("texto");
    expect(validarEnvioMaestro({ name: "X", group: "G", targetSpeciesJson: ["Gallina"] } as never, null)
      .patch.targetSpeciesJson).toEqual(["Gallina"]);
  });

  it("`{}` sembrado y NULL son el mismo estado: la normalización sirve a los dos lados del diff", () => {
    // Medido en `gallinero_ci`: 37 filas tienen `field_sources = '{}'::jsonb` y 38 NULL. La regla del guard
    // llegaba solo al valor entrante, así que el `PATCH` de la tarea 4 contaba `{} → NULL` como cambio en
    // esas 37 filas: historia que nadie escribió y aviso a bodegas. `normalizarFuentesPorCampo` es ahora la
    // función que el diff de la tarea 4 usa también sobre el lado previo.
    expect(normalizarFuentesPorCampo({})).toBeNull();
    expect(normalizarFuentesPorCampo(null)).toBeNull();
    expect(normalizarFuentesPorCampo("")).toBeNull();
    expect(normalizarFuentesPorCampo("no es json")).toBeNull();
    expect(normalizarFuentesPorCampo([])).toBeNull();
    expect(normalizarFuentesPorCampo({ lysine: "ICB" })).toEqual({ lysine: "ICB" });
    expect(normalizarFuentesPorCampo('{"lysine":"ICB"}')).toEqual({ lysine: "ICB" });
    expect(normalizarFuentesPorCampo({})).toBe(normalizarFuentesPorCampo(null));
  });

  it("el candado del alta es EXCLUSIVE: SHARE MODE muere en deadlock medido", async () => {
    // Dos sesiones con `LOCK TABLE ... IN SHARE MODE` toman el candado a la vez (SHARE es compatible con
    // SHARE) y luego cada INSERT pide ROW EXCLUSIVE, que choca con el SHARE de la otra: `deadlock detected`
    // con una de las dos transacciones rebotadas. EXCLUSIVE hace que la segunda espere en el LOCK. La prueba
    // es de fuente porque el deadlock es de concurrencia entre conexiones, no algo que un test secuencial
    // pueda reproducir sin un segundo pool.
    const src = fs.readFileSync(
      path.join(process.cwd(), "src/app/api/superadmin/maestro-alimentos/route.ts"), "utf-8",
    );
    expect(src).toContain("LOCK TABLE feed_master_items IN EXCLUSIVE MODE");
    expect(src).not.toContain("IN SHARE MODE");
  });

  it("la ruta está registrada en RBAC, sin lo cual el guard la apaga con 403", async () => {
    const src = fs.readFileSync(path.join(process.cwd(), "src/lib/api-rbac.ts"), "utf-8");
    const lecturas = src.match(/startsWithPath\(pathname, "\/api\/superadmin\/maestro-alimentos"\)/g) ?? [];
    expect(lecturas.length, "falta la rama de lectura o la de escritura").toBeGreaterThanOrEqual(2);
    expect(getApiPermission("/api/superadmin/maestro-alimentos", "POST")).toBe("settings:manage");
    expect(getApiPermission("/api/superadmin/maestro-alimentos", "GET")).toBe("settings:manage");
    expect(hasApiPermission("admin", getApiPermission("/api/superadmin/maestro-alimentos", "POST"))).toBe(true);
    expect(hasApiPermission("granjero", getApiPermission("/api/superadmin/maestro-alimentos", "POST"))).toBe(false);
  });
});

/**
 * `LIMITE_TEXTO` y `OBLIGATORIAS` son una copia del esquema, y una copia sin contraste se pudre: si una
 * migración mueve un `varchar(N)` o le quita el NOT NULL a una columna, el guard seguiría aceptando lo que la
 * tabla rechaza y el curador volvería a ver 500. Esta prueba lee `information_schema` y obliga a que las dos
 * listas digan lo mismo que la BD.
 */
describe("los límites del guard coinciden con el catálogo de la BD", () => {
  const camel = (snake: string) => snake.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());
  // Hueco cerrado en la ronda 4 (tarea 6): desde que `defaultCategory`/`defaultFeedType` entraron a
  // `VOCABULARIOS` el bucle salta los campos vocabulares, así que su `varchar(40)` dejó de contrastarse con la
  // columna. Se anota aquí cada vocabulario con su columna real y la prueba siguiente lo enfrenta a los CHECK.
  const vocabularesVistos = new Map<string, readonly string[]>();

  it("toda varchar editable tiene su longitud declarada y toda NOT NULL está listada", async () => {
    const res = await controlDb.execute(sql`
      SELECT column_name, data_type, character_maximum_length AS largo, is_nullable
        FROM information_schema.columns WHERE table_name = 'feed_master_items'`);
    const columnas = (res as unknown as {
      rows: Array<{ column_name: string; data_type: string; largo: number | null; is_nullable: string }>;
    }).rows;
    const editables = new Set<string>(CAMPOS_EDITABLES);
    const vistas = columnas.filter((c) => editables.has(camel(c.column_name)));
    expect(vistas.length, "la whitelist no pinta nada sobre el esquema").toBeGreaterThan(20);
    for (const col of vistas) {
      const campo = camel(col.column_name);
      if (VOCABULARIOS[campo as keyof typeof VOCABULARIOS]) {
        // El vocabulario acota la longitud, pero no el vacío: `""` no está en la lista y una columna NOT NULL
        // vaciada a NULL es `23502`. La lista `OBLIGATORIAS` es lo que impide que el guard devuelva null.
        if (col.is_nullable === "NO") {
          expect(OBLIGATORIAS.has(campo), `${campo} es NOT NULL y su vocabulario permitiría vaciarla`).toBe(true);
        }
        const lista = VOCABULARIOS[campo as keyof typeof VOCABULARIOS] ?? [];
        const masLargo = Math.max(0, ...lista.map((v) => v.length));
        // Un `varchar(N)` rebasa con 22001 y eso sale como 500, no como 400. Para las columnas sin CHECK el
        // vocabulario es la única puerta de longitud, así que su valor más ancho tiene que caber.
        expect(masLargo, `${campo}: su valor más largo mide ${masLargo} y la columna es varchar(${col.largo})`)
          .toBeLessThanOrEqual(col.largo ?? 0);
        vocabularesVistos.set(campo, lista);
        continue;
      }
      if (col.data_type === "character varying") {
        expect(LIMITE_TEXTO[campo], `${campo} es varchar(${col.largo}) en la BD y el guard no lo sabe`)
          .toBe(col.largo);
      }
      // Las jsonb escapan de la regla porque «vaciar» no es NULL: `target_species_json` y
      // `regional_names_json` son NOT NULL con default `[]`, y el guard escribe el arreglo vacío al quitar
      // la marca. Pedirlas en OBLIGATORIAS prohibiría borrar una especie objetivo.
      if (col.is_nullable === "NO" && col.data_type !== "jsonb") {
        expect(OBLIGATORIAS.has(campo), `${campo} es NOT NULL en la BD y el guard permitiría vaciarla`).toBe(true);
      }
    }
    for (const campo of Object.keys(LIMITE_TEXTO)) {
      expect(vistas.map((c) => camel(c.column_name)), `${campo} declarado sin columna`).toContain(campo);
    }
    for (const campo of OBLIGATORIAS) {
      const col = vistas.find((c) => camel(c.column_name) === campo);
      expect(col?.is_nullable, `${campo} listada como obligatoria y la BD dice otra cosa`).toBe("NO");
    }
  });

  it("toda celda nutricional se valida por la rama numérica, no por la textil", () => {
    // Las dos direcciones del contrato, columna por columna, para que un fallo nombre la culpable:
    // (a) texto que no es número debe rechazarse —un textil lo aceptaría tal cual—, y (b) un valor con tres
    // decimales no puede guardarse con tres decimales (ruling D-15: la pantalla pinta con dos).
    for (const campo of CELDA_NUTRICIONAL) {
      const ruido = validarEnvioMaestro({ [campo]: "ocho por ciento" }, null);
      expect(ruido.errores[campo], `${campo} acepta texto: cae en la rama textil del guard`).toBeDefined();
      const decimales = validarEnvioMaestro({
        [campo]: "88.567",
        fieldSources: { [CLAVE_DE_FUENTE[campo]]: "https://ejemplo.org/x" },
        sourceUrl: "https://ejemplo.org/x",
        compositionReviewedAt: "2026-12-26",
      }, null);
      expect(String(decimales.patch[campo]), `${campo}: se guardó con más de dos decimales`).toBe("88.57");
    }
  });

  it("donde la tabla tiene un CHECK de lista, el vocabulario del guard es exactamente esa lista", async () => {
    // El CHECK es la puerta de la base: si el guard admite un valor que el CHECK rechaza, el curador recibe
    // 23514 convertido en 500. Si el guard rechaza uno que el CHECK admite, la pantalla pierde capacidad de
    // curación. Las dos direcciones se miden aquí, y se miden contra la base, no contra otra copia.
    // El `def` literal de Postgres (medido en `gallinero_ci`) es
    //   CHECK (((row_role)::text = ANY ((ARRAY['alimento'::character varying, …])::text[])))
    // o sea TRES paréntesis de apertura antes del nombre de columna y `= ANY ((ARRAY[` después; el regex de la
    // tarea contaba dos y no casaba con ninguno de los cuatro CHECK de la tabla. Se corrigió la forma del
    // regex a la real (instrucción del brief), no la aserción: sigue siendo igualdad celda por celda.
    const res = await controlDb.execute(sql`
      SELECT conrelid::regclass AS tabla, conname, pg_get_constraintdef(oid) AS def
        FROM pg_constraint
       WHERE contype = 'c' AND conrelid = 'feed_master_items'::regclass AND
             pg_get_constraintdef(oid) ~* '^\\s*CHECK\\s*\\(\\(\\(([a-z_]+)\\)::text\\s*=\\s*ANY\\s*\\(\\(ARRAY\\['`);
    const checks = (res as unknown as { rows: Array<{ tabla: string; conname: string; def: string }> }).rows;
    expect(checks.length, "la tabla perdió sus CHECK de vocabulario").toBeGreaterThan(0);
    for (const row of checks) {
      const columna = /^\s*CHECK\s*\(\(\(([a-z_]+)\)::text\s*=\s*ANY/.exec(row.def)?.[1];
      const campo = camel(String(columna));
      const lista = vocabularesVistos.get(campo);
      expect(lista, `${row.conname}: la columna ${columna} tiene CHECK y el guard no la lista como vocabulario`)
        .toBeDefined();
      const permitidos = [...row.def.matchAll(/'([^']*)'/g)].map((m) => m[1]);
      expect([...(lista ?? [])].sort(), `${row.conname} ≠ VOCABULARIOS.${campo}`).toEqual(permitidos.sort());
    }
  });
});

/**
 * El guard se escribió y se ancló contra valores inventados (`"x".repeat(250)`, `"gallinas"`,
 * `javascript:`), pero el maestro se cura sobre dato real. Esta prueba toma cada fila de la tabla, la pinta
 * con `filaPlataforma` —la forma exacta en que la pantalla la reenvía, no la cruda de la columna— y exige
 * cero errores y cero diff. Cayó de inmediato sobre los dos defectos que las anclas sintéticas no veían: las
 * 126 `image_url` relativas que un regex propio de URL rechazaba —toda edición de la tarea 4 devolvería 400
 * en un campo que el curador no tocó— y los 37 `field_sources = '{}'::jsonb`. Sin esta ancla un guard puede
 * ser localmente correcto e inaplicable sobre el catálogo entero, que es lo mismo que no servir.
 *
 * Se pinta y no se lee la columna cruda porque el contrato público es el payload: si `filaPlataforma`
 * introduce una forma que el guard no deja re-guardar (o que `diffDeCeldas` cuenta como cambio), el defecto
 * aparece acá sobre todas las filas vivas, no en la pantalla de un curador. Las filas que el describe de
 * alta dejó sin curar son las que discriminan: para ellas columna e inferencia no coinciden.
 */
describe("reenviar lo que el maestro ya contiene no produce errores", () => {
  it("el payload pintado de cada fila del maestro reenvía su propio valor", async () => {
    const filas = await controlDb.select().from(feedMasterItems);
    // 126 del dump más las altas vivas del describe anterior y la centinela: el bucle recorre la tabla
    // completa, y son justamente esas filas sin curar las que discriminan el payload pintado.
    expect(filas.length, "el maestro sembrado no puede estar vacío ante esta prueba").toBeGreaterThan(100);
    const malas: string[] = [];
    for (const fila of filas) {
      const envio = envioPintado(filaPlataforma(fila as never) as Record<string, unknown>);
      const { errores, patch } = validarEnvioMaestro(envio, fila);
      if (Object.keys(errores).length > 0) malas.push(`${fila.id}: errores ${JSON.stringify(errores)}`);
      const cambiadas = Object.keys(diffDeCeldas(fila as never, patch));
      if (cambiadas.length > 0) malas.push(`${fila.id}: diff ${cambiadas.join(", ")}`);
    }
    expect(malas, `filas cuyo reenvío pintado el propio guard no deja re-guardar:\n${malas.join("\n")}`)
      .toEqual([]);
  });
});

/**
 * El RBAC de granja no alcanza para esta tabla: `settings:manage` lo tiene el propietario de CUALQUIER
 * granja y `feed_master_items` es global sin `farm_id`. El guard es la única puerta que deja curar a la
 * plataforma, así que se prueba sustraído del handler, para que un fallo señale el predicado y no el
 * envoltorio de `withApiHandler`. Que un propietario sí pasa el RBAC se asevera en el mismo caso: si alguien
 * borra el guard confiando en la entrada de `api-rbac.ts`, esta prueba es la que lo denuncia.
 */
describe("guardarMaestro: cura la plataforma, no la granja", () => {
  const sesion = vi.mocked(getSessionUser);

  async function conSesion<T>(usuario: Awaited<ReturnType<typeof getSessionUser>>, prueba: () => Promise<T>): Promise<T> {
    const previa = sesion.getMockImplementation();
    sesion.mockResolvedValue(usuario);
    try {
      return await prueba();
    } finally {
      if (previa) sesion.mockImplementation(previa);
      else sesion.mockResolvedValue(null);
    }
  }

  const admin = { id: "test-user", username: "test", name: "Test User", role: "admin", farmId: DEFAULT_FARM_ID };
  const granja = { id: "otro", username: "dueno", name: "Dueño", role: "propietario",
    farmId: "00000000-0000-0000-0000-000000000009" };

  it("rechaza al propietario de una granja que sí pasa el RBAC", async () => {
    expect(hasApiPermission("propietario", getApiPermission("/api/superadmin/maestro-alimentos", "POST"))).toBe(true);
    await conSesion(granja, async () => {
      const { denied, user } = await guardarMaestro();
      expect(denied?.status).toBe(403);
      expect(user).toBeNull();
      expect((await denied?.json())?.error).toContain("plataforma");
    });
  });

  it("sin sesión es 401, y con sesión de plataforma entrega el usuario para firmar el historial", async () => {
    await conSesion(null, async () => {
      const { denied, user } = await guardarMaestro();
      expect(denied?.status).toBe(401);
      expect(user).toBeNull();
    });
    await conSesion(admin, async () => {
      const { denied, user } = await guardarMaestro();
      expect(denied).toBeNull();
      expect(user?.id).toBe("test-user");
    });
  });
});

/**
 * El diff es lógica pura y es el contrato que consume la tarea 7 para decidir qué columnas propagar a las
 * bodegas, así que se prueba importándolo, sin `NextRequest`. Dos defectos caen aquí y no en la ruta: un
 * `numeric` de node-postgres llega como texto (`"86.3"` contra `"86.30"` diría que cambió) y `field_sources`
 * convive en dos representaciones del mismo vacío (medido: 37 filas `'{}'::jsonb`, 38 NULL). Sin la forma
 * canónica en **los dos lados**, cada `PATCH` sobre esas 37 escribiría una fila de historia `{} → NULL` que
 * nadie provocó, y la tarea 7 avisaría a las bodegas por nada.
 */
describe("diffDeCeldas: solo lo que realmente cambió", () => {
  // Fila parcial deliberada: `diffDeCeldas` solo mira las claves que le llegan, y esa es la razón de que
  // `FilaMaestro` sea `Partial` — la pantalla tampoco tiene el registro entero en memoria campo a campo.
  const fila: FilaMaestro = {
    id: IG_TEST, group: "Pruebas", name: "Ingrediente de prueba", sanitaryStatus: "CONDICIONAL",
    rowRole: "alimento", status: "published", dryMatterPct: "86.30", crudeProteinDmPct: null,
    energyKcalKgDm: "2500.00", sourceUrl: "https://www.feedipedia.org/node/1",
    compositionReviewedAt: "2026-12-25", targetSpeciesJson: ["Gallina"], regionalNamesJson: [],
    fieldSources: null, imageUrl: "/images/alimentos/maiz.svg",
  };

  it("un numeric igual en otra notación no es un cambio", () => {
    expect(diffDeCeldas(fila, { dryMatterPct: "86.3" })).toEqual({});
    expect(diffDeCeldas(fila, { dryMatterPct: "86.30" })).toEqual({});
    // Y sí lo es cuando el número cambia: el diff no puede ser sordo.
    expect(diffDeCeldas(fila, { dryMatterPct: "88.5" })).toEqual({ dryMatterPct: ["86.30", "88.50"] });
  });

  it("`{}` sembrado y NULL son el mismo estado en los dos lados", () => {
    // Las 37 filas con `'{}'::jsonb`: reenviarlas sin tocarlas no debe producir diff.
    expect(diffDeCeldas({ ...fila, fieldSources: {} }, { fieldSources: "{}" })).toEqual({});
    expect(diffDeCeldas({ ...fila, fieldSources: null }, { fieldSources: {} })).toEqual({});
    expect(diffDeCeldas({ ...fila, fieldSources: "{}" }, { fieldSources: "" })).toEqual({});
    // Con contenido real sí se ve el cambio, y se ve entero.
    expect(diffDeCeldas({ ...fila, fieldSources: {} }, { fieldSources: { lysine: "ICB" } }))
      .toEqual({ fieldSources: [null, JSON.stringify({ lysine: "ICB" })] });
  });

  it("el orden de claves de un jsonb no inventa un cambio", () => {
    const antes = { crude_protein: "FAO", lysine: "ICB" };
    const despues = { lysine: "ICB", crude_protein: "FAO" };
    expect(diffDeCeldas({ ...fila, fieldSources: antes }, { fieldSources: despues })).toEqual({});
    // El arreglo vacío NO es NULL en la columna (es NOT NULL con default `[]`), pero el diff lo representa
    // como `null` porque `valorComparable` colapsa todo vacío a ausencia: lo que fija la escritura correcta
    // es el patch (`validarEnvioMaestro` manda `[]`, no `null`), no la forma legible de la historia.
    expect(diffDeCeldas(fila, { targetSpeciesJson: ["Gallina"] })).toEqual({});
    expect(diffDeCeldas(fila, { targetSpeciesJson: [] })).toEqual({ targetSpeciesJson: ['["Gallina"]', null] });
  });

  it("una celda que pasa de valor a vacía sale como `x → null`, no como `x → \"\"`", () => {
    // Restricción 7 de la tarea 3: «sin dato» y cero no son lo mismo. Un `0.00` en `ration.ts` se lee como
    // «analizado, sin proteína»; vaciar debe grabarse como ausencia.
    expect(diffDeCeldas(fila, { dryMatterPct: "" })).toEqual({ dryMatterPct: ["86.30", null] });
    expect(diffDeCeldas(fila, { dryMatterPct: "0" })).toEqual({ dryMatterPct: ["86.30", "0.00"] });
    expect(diffDeCeldas({ ...fila, dryMatterPct: null }, { dryMatterPct: null })).toEqual({});
  });

  it("los textos se comparan recortados y la fecha viaja como texto ISO", () => {
    expect(diffDeCeldas(fila, { name: "  Ingrediente de prueba  " })).toEqual({});
    expect(diffDeCeldas(fila, { compositionReviewedAt: "2026-12-24" }))
      .toEqual({ compositionReviewedAt: ["2026-12-25", "2026-12-24"] });
  });

  it("lo que no está en el patch no entra al diff", () => {
    // El formulario manda campo por campo. Un `undefined` EXPLÍCITO sí es una clave presente en
    // `Object.entries`, y `validarEnvioMaestro` lo normaliza a `null` (vaciar): el diff lo reporta como
    // celda vaciada, no la ignora. Se ancla porque confundir los dos casos es escribir historia de más.
    expect(diffDeCeldas(fila, {})).toEqual({});
    expect(diffDeCeldas(fila, { name: undefined })).toEqual({ name: ["Ingrediente de prueba", null] });
    expect(Object.keys(diffDeCeldas(fila, { name: "Otro", status: "retirada" })).sort())
      .toEqual(["name", "status"]);
  });
});

/**
 * El `PATCH` es la única puerta que escribe el maestro compartido, así que sus tres contratos van anclados:
 * la historia por celda (quién curó qué número), el candado optimista (dos curadores no se pisan en silencio)
 * y la regla de fuente sobre la fila existente (un número nuevo necesita su cita igual que en el alta).
 */
describe("edición con historia y candado", () => {
  /** Copia en memoria del maestro sembrado: el round-trip no escribe, así que no contamina nada. */
  const filasSembradas: Array<Record<string, unknown>> = [];
  /** Orden estable sobre esa copia: las muestras por forma no pueden depender del orden de `SELECT *`. */
  const porId = (a: Record<string, unknown>, b: Record<string, unknown>) => String(a.id).localeCompare(String(b.id));
  let idsSemilla: { rows: Array<{ id: string }> } = { rows: [] };

  /**
   * La fixture se crea con `INSERT ... ON CONFLICT DO NOTHING` y su id fijo. Crearla por `post()` no
   * servía: la ruta numera por máximo de la tabla, así que el id dependía del orden de los `describe` y el
   * renombrado posterior dejaría historia huérfana. El `updated_at` se fija explícito para que el candado
   * arranque conocido. Se borra la historia antes de aseverar porque el `beforeEach` no es la única puerta:
   * si un caso previo dejó cambios, este conteo sería mentira.
   */
  beforeAll(async () => {
    // Ids del dump canónico: la definición de «sembrado», no un conteo. Medido: `feed-master-canonical.sql`
    // trae exactamente IG-001…IG-126. Filtrar por este conjunto hace la prueba independiente del orden de los
    // describes — el alta de este mismo archivo deja vivas hasta 8 filas IG-### hasta su `afterAll`, y contar
    // «todo lo que hay» daría 134 contra un piso real de 126.
    idsSemilla = (await controlDb.execute(sql.raw(
      `SELECT id FROM feed_master_items WHERE id ~ '^IG-[0-9]{3}$' AND substr(id, 4)::int <= 126`,
    ))) as unknown as { rows: Array<{ id: string }> };
    filasSembradas.push(...(await controlDb.select().from(feedMasterItems)).filter(
      (f) => idsSemilla.rows.some((r) => r.id === f.id),
    ) as unknown as Array<Record<string, unknown>>);
    // Sesión con id uuid y usuario sembrado: ver la nota de `USUARIO_CURADOR`. Se restaura al salir del
    // describe para no cambiarle la sesión al resto del archivo (las anclas de `guardarMaestro` abajo
    // sustituyen la suya propia y dependen de la global mientras no estén corriendo).
    await db.insert(users).values({
      id: USUARIO_CURADOR, username: "curador_maestro_t4", passwordHash: "hash-not-used",
      name: "Curador del Maestro", role: "admin", farmId: DEFAULT_FARM_ID,
    }).onConflictDoNothing();
    vi.mocked(getSessionUser).mockResolvedValue({
      id: USUARIO_CURADOR, username: "curador_maestro_t4", name: "Curador del Maestro",
      role: "admin", farmId: DEFAULT_FARM_ID, homeFarmId: DEFAULT_FARM_ID,
    });
    await controlDb.execute(sql.raw(`DELETE FROM feed_master_edits WHERE master_id = '${IG_TEST}'`));
    await controlDb.execute(sql.raw(`DELETE FROM feed_master_items WHERE id = '${IG_TEST}'`));
    await controlDb.execute(sql.raw(
      `INSERT INTO feed_master_items (id, "group", name, sanitary_status, row_role, status, dry_matter_pct,
          source_url, composition_reviewed_at, field_verdict, base_label, image_url, updated_at)
       VALUES ('${IG_TEST}', 'Pruebas', 'Ingrediente de edición', 'CONDICIONAL', 'alimento', 'published',
          86.30, 'https://www.feedipedia.org/node/1', '2026-12-25', 'generalizable', 'Pruebas',
          '/images/alimentos/maiz.svg', '2026-12-25 12:00:00.000+00')
       ON CONFLICT (id) DO NOTHING`,
    ));
    idsCreados.push(IG_TEST);
    invalidateFeedMasterCache();
  });

  beforeEach(async () => {
    // Cada caso empieza con la fila y su historia intactas: los `PATCH` de un test mueven `updated_at` y
    // dejarían al siguiente con un token viejo, o con historia acumulada que falsea sus conteos. Las dos
    // columnas de clasificación entran en el reset por la misma razón: los anclas del vocabulario las escriben
    // en `IG_TEST`, y un `cambiadas` contado sobre el valor que dejó el caso anterior sería orden-dependiente.
    // Con la ronda 4 el reset cubre **todas** las columnas de `VOCABULARIOS` (también `fraction`, `state`,
    // `row_role` y `sanitary_status`), porque el bucle nuevo las siembra y su aserción de «la columna no se
    // movió» tiene que partir de un estado conocido, no del que dejó el caso que corrió antes.
    await controlDb.execute(sql.raw(`DELETE FROM feed_master_edits WHERE master_id = '${IG_TEST}'`));
    await controlDb.execute(sql.raw(`
      UPDATE feed_master_items SET dry_matter_pct = 86.30, crude_protein_dm_pct = NULL,
        available_phosphorus_dm_pct = NULL, status = 'published', name = 'Ingrediente de edición',
        image_url = '/images/alimentos/maiz.svg', source_url = 'https://www.feedipedia.org/node/1',
        composition_reviewed_at = '2026-12-25', field_verdict = 'generalizable', field_sources = NULL,
        default_category = NULL, default_feed_type = NULL,
        fraction = NULL, state = NULL, row_role = 'alimento', sanitary_status = 'CONDICIONAL',
        updated_at = '2026-12-25 12:00:00.000+00'
       WHERE id = '${IG_TEST}'`));
    invalidateFeedMasterCache();
  });

  it("deja una fila de historial por celda cambiada, con antes y después", async () => {
    const fila = await leer(IG_TEST);
    const res = await parchar(IG_TEST, { patch: { dryMatterPct: "88.5" }, expectedUpdatedAt: fila.updatedAt });
    expect(res.status).toBe(200);
    expect(res.json.cambiadas).toEqual(["dryMatterPct"]);
    expect(res.json.historial).toBe(1);
    const hist = await controlDb.execute(sql.raw(
      `SELECT column_name, value_before, value_after FROM feed_master_edits
        WHERE master_id = '${IG_TEST}' ORDER BY created_at DESC LIMIT 1`,
    ));
    const [ultimo] = (hist as unknown as { rows: Array<Record<string, string>> }).rows;
    expect(ultimo.column_name).toBe("dryMatterPct");
    expect(Number(ultimo.value_before)).toBeCloseTo(86.3, 2);
    expect(Number(ultimo.value_after)).toBeCloseTo(88.5, 2);
  });

  it("el historial firma al curador y cita la fuente con la que se escribió", async () => {
    // `edited_by` no tiene FK (decisión D-5 del ledger: con FK, el guard de `drizzle/0036:293-317` bloquearía
    // para siempre la baja de la granja del curador). La firma sale de la misma sesión del guard, sin segunda
    // consulta y sin `!`: si `denied` es `null`, `user` existe.
    const { status } = await parchar(IG_TEST, { patch: { dryMatterPct: "88.50" } });
    expect(status).toBe(200);
    const [cambio] = await historialDe(IG_TEST);
    expect(cambio.edited_by).toBe(USUARIO_CURADOR);
    expect(cambio.source_cited).toBe("https://www.feedipedia.org/node/1");
    // El nombre del curador se resuelve al leer, con `LEFT JOIN`: sin FK, una baja de usuario deja la
    // historia viva y la lista tiene que decir quién era sin tener a quién preguntar.
    const conNombre = await controlDb.execute(sql`
      SELECT COALESCE(u.name, 'usuario eliminado') AS curator
        FROM feed_master_edits e LEFT JOIN users u ON u.id = e.edited_by
       WHERE e.master_id = ${IG_TEST} LIMIT 1`);
    expect((conNombre as unknown as { rows: Array<{ curator: string }> }).rows[0].curator)
      .toBe("Curador del Maestro");
  });

  it("la coma decimal se rechaza nombrando el campo, no se guarda como cero", async () => {
    // El brief escribía `"88,5"` y `"0,35"`. Medido: `parseOptionalPercent` (`ration.ts:137`) delega en
    // `Number()`, que devuelve `NaN` para la coma, así que el envío vuelve 400 con el campo marcado — nunca
    // un `0.00` silencioso, que sería lo grave (una proteína de 0 % leída como «analizado»). Se ancla la
    // forma que la casa acepta: punto decimal, y el mensaje dice cuál.
    const res = await parchar(IG_TEST, { patch: { dryMatterPct: "88,5" } });
    expect(res.status).toBe(400);
    expect(res.json.errores.dryMatterPct).toContain("mayor que 0 y hasta 100");
    expect(await celdaCruda(IG_TEST, "dry_matter_pct")).toBe("86.30");
    expect(await historialDe(IG_TEST)).toEqual([]);
  });

  it("varias celdas cambiadas dejan una fila por celda, no una por envío", async () => {
    const { status, json } = await parchar(IG_TEST, { patch: { dryMatterPct: "90.00", name: "Otro nombre" } });
    expect(status).toBe(200);
    expect(json.cambiadas.sort()).toEqual(["dryMatterPct", "name"]);
    expect(json.historial).toBe(2);
    const hist = await historialDe(IG_TEST);
    expect(hist.map((h) => h.column_name).sort()).toEqual(["dryMatterPct", "name"]);
    expect(hist.find((h) => h.column_name === "name")?.value_before).toBe("Ingrediente de edición");
  });

  /**
   * La invalidación va DESPUÉS del commit. Medido: moverla dentro de la transacción deja verde las 46 anclas
   * — el repositorio vuelve a leer la tabla y, en esta BD (mismo rol dueño), su lectura ve los datos sin
   * commitear, así que el snapshot sale igual de nuevo. El daño real es de producción, donde `CONTROL_DATABASE_URL`
   * usa `gallinero_control_role` (`src/db/control.ts:3`) sobre una tabla sin RLS (`relrowsecurity = false`,
   * medido): ese rol lee la fila vieja mientras la transacción sigue abierta y el catálogo cacheado 60 s se
   * queda desalineado con lo que la ruta ya reportó como guardado. Por eso el ancla es de fuente, no de
   * comportamiento: es lo único que un test secuencial contra una sola BD puede fijar.
   */
  it("la caché se invalida después del commit, no dentro de la transacción", () => {
    const src = fs.readFileSync(
      path.join(process.cwd(), "src/app/api/superadmin/maestro-alimentos/[ig]/route.ts"), "utf-8",
    );
    // La marca de cierre es el primer `if` después del `try` de la transacción: el 409 se arma en el `catch`
    // y el `return` de errores sigue siendo el borde entre «dentro de la tx» y «después del commit».
    const cierre = src.indexOf("if (resultado.errores)");
    const tx = src.slice(src.indexOf("controlDb.transaction"), cierre);
    expect(tx, "invalidar dentro de la tx publica el snapshot sin commitear").not.toContain("invalidateFeedMasterCache");
    const despues = src.slice(cierre);
    expect(despues).toContain("invalidateFeedMasterCache();");
    // La tarea 7 convirtió el `return` de éxito de literal a objeto (`cuerpo`), porque ahora anida
    // `propagacion` solo cuando hay diff. El ancla sigue probando lo mismo: invalidar antes de devolver. Se
    // localiza el retorno por su forma nueva y se exige que exista, para que un cambio de forma no deje la
    // comparación jugando contra un `-1`.
    const retorno = despues.indexOf("return NextResponse.json(cuerpo)");
    expect(retorno, "no se encontró el return de éxito de la ruta").toBeGreaterThan(-1);
    expect(despues.indexOf("invalidateFeedMasterCache();") < retorno).toBe(true);
  });

  it("un envío que no cambia ninguna celda no escribe historia ni mueve `updated_at`", async () => {
    // Es la ancla real de la restricción 1: sin `normalizarFuentesPorCampo` en el lado previo, este envío
    // sobre una fila con `field_sources = '{}'::jsonb` contaría un diff y dejaría historia falsa. Se siembra
    // el `{}` explícito para que el caso no sea teórico.
    await controlDb.execute(sql.raw(
      `UPDATE feed_master_items SET field_sources = '{}'::jsonb WHERE id = '${IG_TEST}'`));
    const antes = await leer(IG_TEST);
    const { status, json } = await parchar(IG_TEST, {
      patch: { dryMatterPct: "86.3", fieldSources: {}, name: "Ingrediente de edición" },
    });
    expect(status).toBe(200);
    expect(json.cambiadas).toEqual([]);
    expect(json.historial).toBe(0);
    expect(await historialDe(IG_TEST)).toEqual([]);
    const despues = await leer(IG_TEST);
    expect(new Date(despues.updatedAt as unknown as Date).getTime()).toBe(
      new Date(antes.updatedAt as unknown as Date).getTime());
    // La columna no se tocó: sigue en su `{}` sembrado, la ruta no normaliza lo que no le pidieron cambiar.
    expect(despues.fieldSources).toEqual({});
  });

  it("`expectedUpdatedAt` viejo es 409 y devuelve el valor actual", async () => {
    const fila = await leer(IG_TEST);
    await parchar(IG_TEST, { patch: { dryMatterPct: "89.00" } }); // cambio ajeno: mueve updatedAt
    const res = await parchar(IG_TEST, {
      // `crudeProteinDmPct` está NULL en la fixture, así que nacería un número sin cita → 400 por la regla de
      // fuente ANTES de mirar el candado. Se edita `dryMatterPct`, que ya tiene valor (restricción 7): el 409
      // solo se alcanza por la vía del candado, que es lo que este caso prueba.
      patch: { dryMatterPct: "84.00" },
      expectedUpdatedAt: new Date(fila.updatedAt as unknown as Date).toISOString(), // el token leído antes
    });
    expect(res.status).toBe(409);
    expect(res.json.actualizadoEn).toBeDefined();
    expect(new Date(res.json.actualizadoEn).getTime()).toBeGreaterThan(
      new Date(fila.updatedAt as unknown as Date).getTime());
    // Y el rechazo no escribe: la celda sigue en lo que puso el cambio AJENO y hay UNA fila de historia, no
    // dos. Sin el `date_trunc` del WHERE esto sería 200 con la celda en 84.00 (la escritura fantasma pasa por
    // encima del otro curador); sin el candado en el WHERE, la historia quedaría insertada y revocada a medias.
    expect(await celdaCruda(IG_TEST, "dry_matter_pct")).toBe("89.00");
    expect(await historialDe(IG_TEST)).toHaveLength(1);
  });

  it("el candado aguanta los microsegundos que `toISOString()` trunca", async () => {
    // Medido al sembrar: `now()` del servidor deja `updated_at` con dígitos sub-milisegundos y el token que
    // expone el `GET` es `toISOString()`, que los corta. Un `WHERE updated_at = $1` pelado nunca casaría y
    // toda edición legítima devolvería 409. Aquí el centinela lleva su token exacto: si el `WHERE` deja de
    // truncar con `date_trunc('milliseconds', …)`, este `PATCH` vuelve 409.
    // `updatedAt` llega como `Date` de drizzle, que ya truncó a milisegundos en JS: lo que hay que medir es
    // lo que está almacenado, y eso se lee en crudo. Medido con `psql`: la fila sembrada con `now()` guarda
    // seis dígitos (`08:35:32.131363+00`) y `toISOString()` del mismo instante devuelve `.131Z`.
    const cruda = await controlDb.execute(sql.raw(
      `SELECT updated_at::text AS t, date_trunc('milliseconds', updated_at) <> updated_at AS submili
        FROM feed_master_items WHERE id = '${IG_CENTINELA}'`,
    ));
    const [medida] = (cruda as unknown as { rows: Array<{ t: string; submili: boolean }> }).rows;
    expect(medida.t, "la centinela debe tener dígitos sub-milisegundo").toMatch(/\.\d{4,}\+00$/);
    expect(medida.submili, "Postgres no puede truncar lo que se le pide").toBe(true);
    const fila = await leer(IG_CENTINELA);
    const token = new Date(fila.updatedAt as unknown as Date).toISOString();
    const { status, json } = await parchar(IG_CENTINELA, {
      patch: { dryMatterPct: "87.00" }, expectedUpdatedAt: token,
    });
    expect(status, `token ${token} contra ${medida.t}`).toBe(200);
    expect(json.cambiadas).toEqual(["dryMatterPct"]);
    // El mismo token ya servido: segunda edición con el token viejo debe ser 409, no 200 otra vez. Esta es la
    // ancla que distingue `date_trunc(...)` de `eq` pelado — con `FOR UPDATE` la primera comprobación (en JS)
    // siempre casa, así que si el WHERE dejara de truncar el daño solo se ve aquí, donde el valor almacenado
    // tiene microsegundos y el token no.
    const repetido = await parchar(IG_CENTINELA, {
      patch: { dryMatterPct: "88.00" }, expectedUpdatedAt: token,
    });
    expect(repetido.status).toBe(409);
  });

  /**
   * El candado de base de datos NO es observable desde un test secuencial, y hay que decirlo en vez de fingir
   * que sí: con dos conexiones del mismo pool, `FOR UPDATE` hace que la escritura ajena ESPERE al commit (no
   * que gane), y sin `FOR UPDATE` el `SELECT` inicial lee antes del cambio ajeno — el `getTime()` de la ruta
   * casa contra su propia lectura y el envío vuelve 200 por la ventana estrecha, no por falta de candado. La
   * prueba de fuente es lo que fija aquí ese contrato, porque la concurrencia real entre conexiones no es
   * reproducible en una corrida secuencial (mismo criterio que la ancla del `LOCK` EXCLUSIVE de la tarea 3).
   */
  it("el UPDATE compara `updatedAt` truncado a milisegundos en el WHERE", () => {
    // Desde que la curación en masa llama al mismo `aplicarEdicionMaestro`, el candado vive en el módulo
    // compartido y no en la ruta: fijar la ruta aquí habría pasado a probar una copia inexistente.
    const src = fs.readFileSync(
      path.join(process.cwd(), "src/lib/feeding/feed-master-editable.ts"), "utf-8",
    );
    expect(src).toContain("date_trunc('milliseconds',");
    // Y la comparación está dentro del WHERE del UPDATE, no solo en la comprobación en JS: si alguien la mueve
    // fuera, el 409 depende de un `getTime()` que otra transacción puede invalidar entre lectura y escritura.
    const where = src.slice(src.indexOf(".where(and("), src.indexOf(".returning()"));
    expect(where, "el WHERE del UPDATE perdió su comparación de updatedAt").toContain("date_trunc");
    expect(where).toContain("esperado");
  });

  it("la ruta no conserva una segunda copia del candado", () => {
    // El motivo de mover la transacción al lib fue no duplicar el candado ni la historia. Si alguien vuelve a
    // escribir el `UPDATE` dentro de la ruta, hay dos caminos de escritura y solo uno de ellos deja de estar
    // fijado por las pruebas de arriba.
    const ruta = fs.readFileSync(
      path.join(process.cwd(), "src/app/api/superadmin/maestro-alimentos/[ig]/route.ts"), "utf-8",
    );
    expect(ruta).not.toContain("date_trunc");
    expect(ruta).not.toContain("feedMasterEdits");
    expect(ruta).toContain("aplicarEdicionMaestro");
  });

  it("otro curador que escribe después de la lectura deja el envío en 409", async () => {
    // Este caso sí es observable: reproduce la ventana con un cambio ya cometido ANTES del `PATCH`, que es lo
    // que la pantalla ve cuando dos personas tienen la misma fila abierta. Sin el candado (`esperado` fuera
    // del `WHERE` o `getTime()` eliminado) esto escribiría encima del ajeno y devolvería 200.
    const fila = await leer(IG_TEST);
    const token = new Date(fila.updatedAt as unknown as Date).toISOString();
    await controlDb.execute(sql.raw(
      `UPDATE feed_master_items SET dry_matter_pct = 91.00, updated_at = now() WHERE id = '${IG_TEST}'`,
    ));
    const { status, json } = await parchar(IG_TEST, { patch: { dryMatterPct: "84.00" }, expectedUpdatedAt: token });
    expect(status).toBe(409);
    expect(new Date(json.actualizadoEn).getTime()).toBeGreaterThan(new Date(token).getTime());
    // La escritura fantasma no ocurrió ni dejó historia: gana el ajeno.
    expect(await celdaCruda(IG_TEST, "dry_matter_pct")).toBe("91.00");
    expect(await historialDe(IG_TEST)).toEqual([]);
  });

  it("un `patch` que no es un objeto de celdas es 400, no un 500 con texto del runtime", async () => {
    // Ronda de arreglo 1 / I-2. Medido contra `gallinero_ci` sobre `37cd48d`: `{patch:"dryMatterPct=1"}`
    // devolvía `500 {"error":"Cannot use 'in' operator to search for 'dryMatterPct' in dryMatterPct=1"}` — un
    // error del cliente contaba cómo funciona el motor, y `{patch:["a"]}` devolvía 200 con `cambiadas: []`.
    // La regla unificada: lo no-objeto (incluido el arreglo) es 400 con el mismo literal del cuerpo; lo vacío
    // sigue siendo no-op.
    for (const patch of ["dryMatterPct=1", 5, ["a"], true]) {
      const { status, json } = await parchar(IG_TEST, { patch });
      const cuerpo = JSON.stringify(json);
      expect(status, `patch ${cuerpo} no es un envío de celdas`).toBe(400);
      expect(json.error).toContain("Solicitud inválida");
      expect(cuerpo).not.toContain("Cannot use");
      expect(cuerpo).not.toContain("operator");
    }
    expect(await celdaCruda(IG_TEST, "dry_matter_pct"), "ningún rechazo puede escribir").toBe("86.30");
    expect(await historialDe(IG_TEST)).toEqual([]);
  });

  it("`patch: {}` con token vigente es un no-op 200, y `patch: null` no es 5xx", async () => {
    // Ronda de arreglo 1 / ancla 2 y hueco M-7: el archivo no tenía ningún caso con `patch` vacío. `{}` y
    // `null` son «no mandó celdas»: entran por el camino del no-op (200, `cambiadas: []`) sin tocar la fila
    // ni la historia, no por el de la escritura.
    const fila = await leer(IG_TEST);
    const token = new Date(fila.updatedAt as unknown as Date).toISOString();
    const vacio = await parchar(IG_TEST, { patch: {}, expectedUpdatedAt: token });
    expect(vacio.status).toBe(200);
    expect(vacio.json.cambiadas).toEqual([]);
    expect(vacio.json.historial).toBe(0);
    expect(await historialDe(IG_TEST), "un envío sin celdas no puede dejar historia").toEqual([]);
    const nulo = await parchar(IG_TEST, { patch: null, expectedUpdatedAt: token });
    expect(nulo.status).toBeLessThan(500);
    expect(nulo.json.cambiadas).toEqual([]);
    expect(await historialDe(IG_TEST)).toEqual([]);
  });

  it("un 409 por token no deja historia huérfana", async () => {
    // Ronda de arreglo 1 / ancla 3 de I-1: la rama del token es alcanzable sin carrera, así que es la forma
    // barata de fijar que un conflicto no escribe. `2000-01-01` no casa con ninguna fila real.
    const antes = (await historialDe(IG_TEST)).length;
    const { status, json } = await parchar(IG_TEST, {
      patch: { dryMatterPct: "84.00" }, expectedUpdatedAt: "2000-01-01T00:00:00.000Z",
    });
    expect(status).toBe(409);
    expect(json.actualizadoEn).toBeDefined();
    expect(await historialDe(IG_TEST)).toHaveLength(antes);
    expect(await celdaCruda(IG_TEST, "dry_matter_pct")).toBe("86.30");
  });

  it("el no-op tampoco se salta el candado: token viejo con `patch: {}` es 409", async () => {
    // La comprobación del token corre ANTES del diff, así que un envío sin cambios pero con token viejo sigue
    // siendo conflicto. Si la comprobación en JS se mueve después del diff (o se elimina), este envío vuelve
    // 200 y el camino no-op se convierte en la puerta trasera del candado optimista.
    const { status } = await parchar(IG_TEST, { patch: {}, expectedUpdatedAt: "2000-01-01T00:00:00.000Z" });
    expect(status).toBe(409);
    expect(await historialDe(IG_TEST)).toEqual([]);
  });

  it("la rama del `WHERE` responde 409 sin invocar el `insert` de la historia", async () => {
    // Ronda de arreglo 1 / ancla 4: el conflicto por `WHERE` no es reproducible contra una sola BD sin
    // carrera, pero sí se puede observar el ORDEN de escritura sustituyendo el ejecutor. Se espía
    // `controlDb.transaction` (la ruta la llama como propiedad del objeto importado, así que el espía la
    // intercepta sin tocar el módulo) y se le entrega un `tx` falso cuya `UPDATE` no devuelve filas.
    // Se eligió el espía y no `vi.mock("@/db/control")` porque el mock del módulo obligaría a recargar la
    // ruta con `vi.resetModules()` y a reinstalar la sesión del describe sobre el módulo nuevo.
    const fila = await leer(IG_TEST);
    // El token tiene que ser exactamente el que la ruta compara: `updated_at` leído como `Date` real.
    const token = new Date(fila.updatedAt as unknown as Date).toISOString();
    const insertos: unknown[] = [];
    // `await` sobre un arreglo devuelve el arreglo, y cadenar los métodos sobre él imita a
    // `select().from().where().for()` sin tocar la base de datos.
    const cadenas = (filas: unknown[]) => Object.assign(filas, {
      from: () => cadenas(filas),
      where: () => cadenas(filas),
      for: () => cadenas(filas),
    });
    const txFalsa = {
      select: () => cadenas([fila]),
      update: () => ({ set: () => ({ where: () => ({ returning: async () => [] }) }) }),
      insert: () => ({ values: async (valores: unknown) => { insertos.push(valores); } }),
    };
    const espia = vi.spyOn(controlDb, "transaction")
      .mockImplementation((async (fn: unknown) => (fn as (tx: unknown) => unknown)(txFalsa)) as never);
    try {
      const { status } = await parchar(IG_TEST, { patch: { dryMatterPct: "84.00" }, expectedUpdatedAt: token });
      expect(status).toBe(409);
      // Con la historia escrita antes del UPDATE (el orden de `37cd48d`), el `insert` ya se había invocado y
      // —peor— el `return` de la rama de conflicto lo commiteaba: `/historial` contaría un cambio que no
      // ocurrió (medido por el revisor: `feed_master_edits` pasó de 0 a 1). Ahora el `insert` es inalcanzable
      // si el UPDATE no confirmó la fila. No se asevera la tabla en este caso porque el ejecutor es falso y no
      // escribe, así que ninguna variante podría dejar filas: que un 409 real no deja historia la fijan el
      // caso de token y el de «otro curador», que sí corren contra la base de datos.
      expect(insertos, "la historia solo se escribe después de confirmar que el UPDATE tocó la fila").toEqual([]);
    } finally {
      espia.mockRestore();
    }
  });

  it("el `GET` expone las dos listas jsonb y reenviar la fila no borra las especies", async () => {
    // Ronda de arreglo 1 / I-3. `StandardFeedItem` llama a estas columnas `targetSpecies`/`regionalNames`
    // (el contrato de granja, ya filtradas por vocabulario), pero el guard acepta los nombres de columna.
    // Sin `targetSpeciesJson`/`regionalNamesJson` en el cuerpo del `GET`, la pantalla que hace
    // `pick(item, CAMPOS_EDITABLES)` manda `null` en esas dos claves y el guard lo traduce a `[]`: editar la
    // proteína de una fila borraba sus especies objetivo con 200 y con historia «honesta».
    //
    // Fila con las dos listas pobladas y una celda nutricional ya curada (para que editarla no dependa de la
    // regla de fuente). Se siembra sobre IG_TEST, no sobre una fila del seed: un `PATCH` sobre IG-001…IG-126
    // tocaría la tabla que `tests/feed-composition-provenance.test.ts` exige exacta.
    await controlDb.execute(sql.raw(
      `UPDATE feed_master_items SET target_species_json = '["Gallina"]'::jsonb,
          regional_names_json = '["Maíz"]'::jsonb, crude_protein_dm_pct = 22.00,
          updated_at = '2026-12-25 12:00:00.000+00'
        WHERE id = '${IG_TEST}'`,
    ));
    const lista = await maestroGet(new NextRequest("http://localhost:3000/api/superadmin/maestro-alimentos"));
    const { items } = await lista.json();
    expect(items.every((i: Record<string, unknown>) => Array.isArray(i.targetSpeciesJson)
      && Array.isArray(i.regionalNamesJson)), "el cuerpo del GET no trae las listas con el nombre que acepta el guard")
      .toBe(true);

    const item = items.find((i: { id: string }) => i.id === IG_TEST) as Record<string, unknown>;
    expect(item.targetSpeciesJson).toEqual(["Gallina"]);
    expect(item.regionalNamesJson).toEqual(["Maíz"]);
    const envio = envioPintado(item);
    const { status, json } = await parchar(IG_TEST, {
      patch: { ...envio, crudeProteinDmPct: "23.50" },
      expectedUpdatedAt: item.updatedAt,
    });
    expect(status).toBe(200);
    expect(json.cambiadas, "el reenvío de la propia fila no puede contar las listas como cambio")
      .not.toContain("targetSpeciesJson");
    expect(json.cambiadas).toContain("crudeProteinDmPct");
    expect(await celdaCruda(IG_TEST, "target_species_json")).toBe('["Gallina"]');
    expect(await celdaCruda(IG_TEST, "regional_names_json")).toBe('["Maíz"]');
  });

  /**
   * Ronda de arreglo 2 / S2, por la vía de lectura. `buildStandardFeedItem` cae al builder de enriquecimiento
   * cuando la columna curada está vacía (`standard-feed-catalog.ts:239-251`), y el `POST` del alta solo
   * escribe lo que el curador mandó (`maestro-alimentos/route.ts:66-74`): o sea que el `item` de una fila
   * recién creada mostraba `Preparados`, `Otro`, una descripción y una imagen que la fila nunca tuvo. La
   * pantalla pinta ese payload y lo reenvía entero, así que sin la sobrecarga en `filaPlataforma` la primera
   * edición de un alta nueva materializa enriquecimiento como dato curado.
   */
  it("el payload de una alta sin curar no inventa celdas al reenviarse", async () => {
    const { status, json } = await post({ name: "Ingrediente sin curar", group: "Pruebas" });
    registrarAlta(json);
    expect(status).toBe(201);
    const fila = await leer(String(json.item.id));
    const envio = envioPintado(json.item);
    // No basta con que el diff salga vacío: las cuatro claves tienen que traer lo que guarda la fila. Una
    // pantalla que pintara el valor inferido mostraría al curador una curación que nadie hizo, aunque el
    // reenvío terminara siendo inocuo.
    for (const campo of ["defaultCategory", "defaultFeedType", "description", "imageUrl"] as const) {
      expect(envio[campo], `${campo} sale del payload con el valor inferido, no con la columna`).toBeNull();
    }
    const { errores, patch } = validarEnvioMaestro(envio, fila as never);
    expect(errores).toEqual({});
    expect(diffDeCeldas(fila as never, patch)).toEqual({});
  });

  /**
   * Ronda de arreglo 2 / S2 por la vía de escritura: el mismo payload devuelto por el `POST`, reenviado por
   * `PATCH` con una sola celda cambiada. Antes de la sobrecarga, `cambiadas` arrastraba las cuatro claves de
   * enriquecimiento y cada una dejaba su fila en `feed_master_edits` firmada por un curador que no las tocó
   * — y la tarea 7 propagaría y avisaría a bodegas por ellas.
   */
  it("editar una celda de un alta recién creada no escribe las cuatro de enriquecimiento", async () => {
    // `dryMatterPct` se cura en el alta y con su fuente: la regla de fuente exige cita para una celda
    // nutricional que nace sin valor, y este caso tiene que llegar al `UPDATE`, no a un 400 ajeno al arreglo.
    const { status, json } = await post({
      name: "Ingrediente de reenvío", group: "Pruebas", dryMatterPct: "86.30",
      fieldSources: { dry_matter: "FAO" }, sourceUrl: "https://www.fao.org/es/",
      compositionReviewedAt: "2026-12-20",
    });
    registrarAlta(json);
    expect(status).toBe(201);
    const id = String(json.item.id);
    const envio = envioPintado(json.item);
    const editado = await parchar(id, {
      patch: { ...envio, dryMatterPct: "88.00" }, expectedUpdatedAt: json.item.updatedAt,
    });
    expect(editado.status).toBe(200);
    expect(editado.json.cambiadas).toEqual(["dryMatterPct"]);
    expect(editado.json.historial).toBe(1);
    // La tabla, no el conteo que devuelve la propia ruta: la ancla tiene que ver las filas que hay.
    const historia = await historialDe(id);
    expect(historia.map((h) => h.column_name).sort()).toEqual(["dryMatterPct"]);
    expect(await celdaCruda(id, "default_category")).toBeNull();
    expect(await celdaCruda(id, "description")).toBeNull();
  });

  it("el `id` no se toca por `PATCH`: la ruta escribe la fila de la URL, no la del cuerpo", async () => {
    // Ronda de arreglo 1 / ancla 6 (hueco M-7). El guard recorre `CAMPOS_EDITABLES`, e `id` no está, así que
    // la clave se ignora; se ancla porque el `.set({ ...patch })` de la ruta castiga el patch y deja de
    // existir el compilador como segunda puerta: una `id` en el body reasignaría la clave primaria del
    // maestro compartido y su historia quedaría apuntando a otra IG.
    const { status, json } = await parchar(IG_TEST, { patch: { id: "IG-001", dryMatterPct: "88.5" } });
    expect(status).toBe(200);
    expect(json.cambiadas).toEqual(["dryMatterPct"]);
    expect(await celdaCruda(IG_TEST, "id")).toBe(IG_TEST);
  });

  it("borrar la cita deja la historia sin fuente, no con la URL eliminada", async () => {
    // Ronda de arreglo 1 / M-1. `patch.sourceUrl ?? fila.sourceUrl` salta al valor viejo cuando el curador
    // borra la cita (el guard normaliza `""` a `null`), así que cada fila de historia del envío citaba la URL
    // que se acaba de eliminar. Se decide por presencia de clave, no por coalescencia.
    const { status } = await parchar(IG_TEST, { patch: { sourceUrl: "", dryMatterPct: "90.00" } });
    expect(status).toBe(200);
    const hist = await historialDe(IG_TEST);
    expect(hist.map((h) => h.column_name).sort()).toEqual(["dryMatterPct", "sourceUrl"]);
    expect(hist.every((h) => h.source_cited === null),
      `la historia cita lo que se borró: ${JSON.stringify(hist.map((h) => h.source_cited))}`).toBe(true);
    expect(await celdaCruda(IG_TEST, "source_url")).toBeNull();
  });

  it("omitir `expectedUpdatedAt` desactiva el candado, no la edición", async () => {
    // La pantalla (tarea 5) siempre lo manda; quien no lo tenga a mano no puede quedar fuera de curatoría.
    const { status, json } = await parchar(IG_TEST, { patch: { dryMatterPct: "85.00" } });
    expect(status).toBe(200);
    expect(json.item.dryMatterPct).toBe(85);
  });

  it("una celda que pasa de vacía a valor sin fuente es 400 con el campo marcado", async () => {
    const res = await parchar(IG_TEST, { patch: { availablePhosphorusDmPct: "0.35" } });
    expect(res.status).toBe(400);
    expect(res.json.errores.availablePhosphorusDmPct).toContain("available_phosphorus");
    expect(await celdaCruda(IG_TEST, "available_phosphorus_dm_pct")).toBeNull();
    expect(await historialDe(IG_TEST)).toEqual([]);
  });

  it("vaciar una celda no exige fuente", async () => {
    const res = await parchar(IG_TEST, { patch: { dryMatterPct: "" } });
    expect(res.status).toBe(200);
    expect(res.json.item.dryMatterPct).toBeNull();
    expect(await celdaCruda(IG_TEST, "dry_matter_pct")).toBeNull();
  });

  it("`status='retirada'` saca la fila del catálogo sin borrarla", async () => {
    const res = await parchar(IG_TEST, { patch: { status: "retirada" } });
    expect(res.status).toBe(200);
    const viva = await controlDb.execute(sql.raw(
      `SELECT count(*)::int AS n FROM feed_master_items WHERE id = '${IG_TEST}'`));
    expect((viva as unknown as { rows: Array<{ n: number }> }).rows[0].n).toBe(1);
    const catalogo = await getFeedMasterSnapshot({ bypassCache: true });
    expect(catalogo.items.some((i) => i.id === IG_TEST)).toBe(false);
    // Y el `GET` de plataforma sí la sigue mostrando: es la única forma de re-activarla.
    const lista = await maestroGet(new NextRequest("http://localhost:3000/api/superadmin/maestro-alimentos"));
    const { items } = await lista.json();
    expect(items.find((i: { id: string }) => i.id === IG_TEST)?.status).toBe("retirada");
  });

  it("re-activar una retirada es curación, no hace falta un alta nueva", async () => {
    await parchar(IG_TEST, { patch: { status: "retirada" } });
    const { status, json } = await parchar(IG_TEST, { patch: { status: "published" } });
    expect(status).toBe(200);
    expect(json.item.status).toBe("published");
    expect(findByIdInCatalog((await getFeedMasterSnapshot({ bypassCache: true })).items, IG_TEST)).not.toBeNull();
  });

  it("rechaza un vocabulario imposible sin tocar la fila", async () => {
    // Mismo predicado del alta: `sanitaryStatus: "Bueno"` reventaba contra el CHECK con 23514 → 500.
    const { status, json } = await parchar(IG_TEST, { patch: { sanitaryStatus: "Bueno" } });
    expect(status).toBe(400);
    expect(json.errores.sanitaryStatus).toContain("RESTRINGIDO");
    expect(await celdaCruda(IG_TEST, "sanitary_status")).toBe("CONDICIONAL");
    expect(await historialDe(IG_TEST)).toEqual([]);
  });

  /**
   * Ronda de arreglo 3 / preocupación 4 de la ronda 2. `granja_procesado` es uno de los valores legacy que
   * todavía circulan por `currentFeedCategory`: `buildStandardFeedItem` lo compara **exacto** contra
   * `FEED_CURRENT_TYPES` (`curatedEnumOrNull`, `standard-feed-catalog.ts:186-194`) y, si no casa, lo tira a
   * la inferencia. Con el payload devolviendo la columna cruda, antes de este guard el curador lo guardaba,
   * recibía 200 con su fila de historia firmada y la granja mostraba otra cosa: curación fantasma. La columna
   * no tiene CHECK (medido: las 126 del dump caen dentro de los dos vocabularios), así que el guard es la
   * única puerta. El mensaje lo produce la maquinaria que ya existía para `fraction`/`state`.
   */
  it("un `defaultFeedType` legacy es 400 que nombra el campo, sin historia y sin tocar la fila", async () => {
    // `defaultCategory` viaja con un valor legítimo en el mismo envío: si el diff o el guard empezaran a
    // fallar en bloque, el `not.toHaveProperty` de abajo denuncia que el rechazo no es del campo nombrado.
    const antes = await conteoEdits();
    const { status, json } = await parchar(IG_TEST, {
      patch: { defaultFeedType: "granja_procesado", defaultCategory: "En Fresco" },
    });
    expect(status).toBe(400);
    expect(json.errores.defaultFeedType).toContain("granja_procesado");
    expect(json.errores.defaultFeedType).toContain("Purinas");
    expect(json.errores).not.toHaveProperty("defaultCategory");
    expect(await celdaCruda(IG_TEST, "default_feed_type")).toBeNull();
    expect(await historialDe(IG_TEST)).toEqual([]);
    expect(await conteoEdits(), "un rechazo no puede dejar historia huérfana").toBe(antes);
  });

  it("un `defaultCategory` legacy es 400 y el otro vocabulario sigue validando aparte", async () => {
    // Las dos claves se anclan por separado porque la mutación del guard se hace por entrada de
    // `VOCABULARIOS`: si una de las dos volviera a colarse, tiene que caer el nombre de ESTA prueba.
    const antes = await conteoEdits();
    const { status, json } = await parchar(IG_TEST, {
      patch: { defaultCategory: "granja_fresco", defaultFeedType: "Forraje Verde" },
    });
    expect(status).toBe(400);
    expect(json.errores.defaultCategory).toContain("granja_fresco");
    expect(json.errores.defaultCategory).toContain("En Fresco");
    expect(json.errores).not.toHaveProperty("defaultFeedType");
    expect(await celdaCruda(IG_TEST, "default_category")).toBeNull();
    expect(await historialDe(IG_TEST)).toEqual([]);
    expect(await conteoEdits(), "un rechazo no puede dejar historia huérfana").toBe(antes);
  });

  it("vaciar la clasificación sigue siendo legítimo: `\"\"` y `null` guardan NULL, no un 400", async () => {
    // «Sin curar» es un estado real —el alta nace así y la ronda 2 pinta la celda vacía a propósito—, así que
    // el vocabulario tiene que cerrar el valor imposible y no el vacío. Se cura y se vacía en el mismo caso
    // para que el 200 no pueda ser el no-op de una fila que ya estaba vacía.
    const curada = await parchar(IG_TEST, {
      patch: { defaultCategory: "En Fresco", defaultFeedType: "Forraje Verde" },
    });
    expect(curada.status).toBe(200);
    expect(curada.json.item.defaultCategory).toBe("En Fresco");
    const vacia = await parchar(IG_TEST, { patch: { defaultCategory: "", defaultFeedType: null } });
    expect(vacia.status).toBe(200);
    expect(vacia.json.item.defaultCategory).toBeNull();
    expect(vacia.json.item.defaultFeedType).toBeNull();
    expect(await celdaCruda(IG_TEST, "default_category")).toBeNull();
    expect(await celdaCruda(IG_TEST, "default_feed_type")).toBeNull();
    expect((await historialDe(IG_TEST)).map((h) => h.column_name).sort())
      .toEqual(["defaultCategory", "defaultCategory", "defaultFeedType", "defaultFeedType"]);
  });

  /**
   * Ronda de arreglo 4 / §1, medido por el controlador sobre `IG-950` antes del arreglo: un
   * `{ defaultCategory: 42 }` devolvía **200**, dejaba `default_category` en `NULL` y firmaba en
   * `feed_master_edits` la fila `"Concentrado" → null`. Igual con `true`, con un arreglo y con un objeto, y
   * en los cuatro nullable (`fraction`, `state`, `defaultCategory`, `defaultFeedType`). La causa es que la
   * rama vocabular colapsaba cualquier no-cadena a `""`
   * (`typeof valor === "string" ? valor.trim() : ""`) y, como esas columnas son nullable y no están en
   * `OBLIGATORIAS`, ese `""` se leía como «limpiar». Un tipo equivocado es un envío corrupto, no una orden de
   * borrar dato curado.
   *
   * El bucle deriva los campos de `Object.keys(VOCABULARIOS)` — la misma lista que valida el guard — y no de
   * cuatro casos escritos a mano: si mañana se suma un octavo vocabular queda cubierto sin tocar el archivo.
   * Cada caso siembra la celda con `VOCABULARIOS[campo][0]` para que «la columna no cambió» signifique algo
   * (los tres obligatorios nacen con su valor de siembra, que también es un miembro de su lista).
   */
  it.each(Object.keys(VOCABULARIOS))(
    "un envío de tipo equivocado en el vocabulario %s es 400, no una celda vacía", async (campo) => {
      const vocabulario = VOCABULARIOS[campo as keyof typeof VOCABULARIOS] ?? [];
      expect(vocabulario.length, `${campo} está en VOCABULARIOS sin lista: el bucle no ancla nada`)
        .toBeGreaterThan(0);
      const valido = vocabulario[0];
      const columna = columnaDe(campo);
      await sembrarCelda(campo, valido);
      expect(await celdaCruda(IG_TEST, columna), "la siembra no tomó; «no cambió» sería vacío").toBe(valido);
      const antes = await filasDeHistoria(IG_TEST);
      for (const valor of [42, true, [valido], { v: 1 }]) {
        const { status, json } = await parchar(IG_TEST, { patch: { [campo]: valor } });
        expect(status, `${campo}=${JSON.stringify(valor)} se coló`).toBe(400);
        expect(json.errores?.[campo], `el 400 no nombra el campo: ${JSON.stringify(json)}`).toBeDefined();
        // El mensaje dice «vocabulario», no «No puede quedar vacío»: con `42` el curador no mandó un vacío,
        // y mentirle con ese mensaje era parte del defecto (los tres obligatorios lo devolvían).
        expect(json.errores[campo]).toContain("vocabulario");
        expect(await celdaCruda(IG_TEST, columna), `${campo} escribió a pesar del 400`).toBe(valido);
        expect(await filasDeHistoria(IG_TEST), `${campo} dejó historia a pesar del 400`).toBe(antes);
      }
    });

  /**
   * Ronda de arreglo 4 / ancla 2: el rechazo nuevo no puede cerrarle al curador la puerta de «sin curar», que
   * es un estado legítimo del alta (la ronda 3 ya ancló `defaultCategory: ""`; acá se extiende a los cuatro
   * nullable, derivados de las mismas listas). `null` y `""` **sí limpian**; la clave ausente no manda nada,
   * así que no toca la columna. `""` y un tipo equivocado no son el mismo caso: el primero es la orden que
   * produce el modal al vaciar, el segundo es un envío que el guard no puede interpretar.
   */
  it.each(Object.keys(VOCABULARIOS).filter((c) => !OBLIGATORIAS.has(c)))(
    "los tres modos legítimos de dejar %s sin curar siguen siendo 200", async (campo) => {
      const columna = columnaDe(campo);
      const valido = (VOCABULARIOS[campo as keyof typeof VOCABULARIOS] ?? [])[0];

      for (const [modo, valor] of [["null", null], ["cadena vacía", ""]] as const) {
        await controlDb.execute(sql.raw(`DELETE FROM feed_master_edits WHERE master_id = '${IG_TEST}'`));
        await sembrarCelda(campo, valido);
        const { status, json } = await parchar(IG_TEST, { patch: { [campo]: valor } });
        expect(status, `limpiar ${campo} por ${modo} no puede ser 400: ${JSON.stringify(json)}`).toBe(200);
        expect(json.cambiadas, `${campo} vaciado por ${modo} debe reportarse como cambio`).toContain(campo);
        expect(await celdaCruda(IG_TEST, columna), `${campo} no se vació por ${modo}`).toBeNull();
        // Y «no estaba curado» no es un cambio: el segundo envío del mismo vacío es no-op.
        const repetido = await parchar(IG_TEST, { patch: { [campo]: valor } });
        expect(repetido.status).toBe(200);
        expect(repetido.json.cambiadas, `${campo} ya estaba vacío: no puede contar cambio`).not.toContain(campo);
      }

      // Clave ausente: `JSON.stringify` se come un `undefined` explícito, así que mandar la clave sin valor y
      // no mandarla son el mismo envío. Es el modo que NO limpia, y por eso la celda curada sobrevive.
      await controlDb.execute(sql.raw(`DELETE FROM feed_master_edits WHERE master_id = '${IG_TEST}'`));
      await sembrarCelda(campo, valido);
      const { status, json } = await parchar(IG_TEST, { patch: { name: "Sin tocar el vocabulario" } });
      expect(status).toBe(200);
      expect(json.cambiadas, `${campo} no se envió: no puede aparecer como cambio`).not.toContain(campo);
      expect(await celdaCruda(IG_TEST, columna), `${campo} se borró sin que nadie lo mandara`).toBe(valido);
      expect((await historialDe(IG_TEST)).map((h) => h.column_name), "la historia solo puede ser la de `name`")
        .toEqual(["name"]);
    });

  /**
   * Ronda de arreglo 4 / ancla 3: la aserción que discrimina el arreglo, porque el 200 que se corregía
   * también «dejaba» historia. Se cuenta contra la tabla (y contra el total de `feed_master_edits`), no
   * contra el `cambiadas` que la propia respuesta inventa: lo que se corrompió fue el historial firmado por
   * el curador.
   */
  it("un `PATCH { defaultCategory: 42 }` no deja ni una fila de historia", async () => {
    await sembrarCelda("defaultCategory", "Concentrado");
    await sembrarCelda("defaultFeedType", "Maiz en Grano");
    await sembrarCelda("fraction", "grano");
    await sembrarCelda("state", "seco");
    const antesIg = await filasDeHistoria(IG_TEST);
    const antesTotal = await conteoEdits();
    const { status, json } = await parchar(IG_TEST, { patch: { defaultCategory: 42 } });
    expect(status).toBe(400);
    expect(json.cambiadas, "un 400 no reporta celdas cambiadas").toBeUndefined();
    expect(await celdaCruda(IG_TEST, "default_category")).toBe("Concentrado");
    expect(await historialDe(IG_TEST)).toEqual([]);
    expect(await filasDeHistoria(IG_TEST), "la IG no ganó ni una fila de historia").toBe(antesIg);
    expect(await conteoEdits(), "la tabla entera no ganó ni una fila de historia").toBe(antesTotal);
  });

  it("reenviar la clasificación propia de una fila sembrada es 200 y no escribe nada", async () => {
    // Regresión que hay que excluir del guard nuevo: las 126 filas del dump pasan los dos vocabularios, y
    // ninguna de ellas puede quedarse sin editar por una validación que llegó después. Va por la ruta y no
    // solo por el bucle de lógica pura porque lo que se ancla es la respuesta: 200 con `cambiadas: []`, sin
    // historia y sin mover `updated_at`. Si alguna fila sembrada empezara a fallar acá, la regla es reportar
    // cuál, no relajar el guard.
    const sembrada = [...filasSembradas].sort(porId)
      .find((f) => f.defaultCategory && f.defaultFeedType) as Record<string, unknown>;
    expect(sembrada, "la muestra necesita una fila sembrada con clasificación curada").toBeDefined();
    const id = String(sembrada.id);
    const antes = await conteoEdits();
    // Instantánea, no `[]`: desde que `TANDAS.concentrados` curó los doce balanceados, la fila sembrada más
    // antigua ya tiene historia legítima. Lo que este ancla protege es que el reenvío no AÑADA una fila.
    const antesIg = await historialDe(id);
    const { status, json } = await parchar(id, {
      patch: { defaultCategory: sembrada.defaultCategory, defaultFeedType: sembrada.defaultFeedType },
    });
    expect(status, `rechazo a una fila sembrada: ${JSON.stringify(json?.errores ?? json)}`).toBe(200);
    expect(json.cambiadas).toEqual([]);
    expect(json.item.defaultCategory).toBe(sembrada.defaultCategory);
    expect(await historialDe(id), "el reenvío de una sembrada escribió historia").toEqual(antesIg);
    expect(await conteoEdits(), "el reenvío de una sembrada no puede escribir historia").toBe(antes);
    expect(await celdaCruda(id, "default_category")).toBe(String(sembrada.defaultCategory));
    // El candado sin tocar: si el no-op hubiera hecho `UPDATE`, esta comparación es la que lo denuncia.
    expect((await leer(id)).updatedAt).toEqual(sembrada.updatedAt);
  });

  it("no borra lo que no mandó: el patch parcial deja el resto de la fila intacto", async () => {
    const antes = await leer(IG_TEST);
    const { status } = await parchar(IG_TEST, { patch: { name: "Renombrado" } });
    expect(status).toBe(200);
    const despues = await leer(IG_TEST);
    for (const campo of ["group", "sanitary_status", "row_role", "status", "source_url",
      "composition_reviewed_at", "image_url", "dry_matter_pct"]) {
      const clave = campo.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());
      expect(despues[clave], `${campo} no estaba en el patch`).toEqual(antes[clave]);
    }
  });

  it("`[ig]` queda cubierta por el RBAC existente, sin regla nueva", async () => {
    // Verificación pedida por el plan: `api-rbac.ts` usa `startsWithPath`, que casa subrutadas, así que la
    // ruta de edición ya exige `settings:manage`. Si alguien cambiara la entrada a igualdad exacta, el PATCH
    // volvería `null` y `hasApiPermission` cerraría con 403 toda curatoría — esta ancla lo denuncia.
    expect(getApiPermission("/api/superadmin/maestro-alimentos/IG-001", "PATCH")).toBe("settings:manage");
    expect(hasApiPermission("granjero", getApiPermission("/api/superadmin/maestro-alimentos/IG-001", "PATCH")))
      .toBe(false);
    expect(hasApiPermission("propietario", getApiPermission("/api/superadmin/maestro-alimentos/IG-001", "PATCH")))
      .toBe(true);
    // Y el guard sigue siendo necesario: el propietario pasa el RBAC y lo frena `guardarMaestro`.
    const previa = vi.mocked(getSessionUser).getMockImplementation();
    vi.mocked(getSessionUser).mockResolvedValue({
      id: USUARIO_CURADOR, username: "dueno", name: "Dueño", role: "propietario", farmId: DEFAULT_FARM_ID,
    });
    try {
      const { status } = await parchar(IG_TEST, { patch: { dryMatterPct: "88.00" } });
      expect(status).toBe(403);
      expect(await historialDe(IG_TEST)).toEqual([]);
    } finally {
      if (previa) vi.mocked(getSessionUser).mockImplementation(previa);
    }
  });

  it("una fila inexistente es 404 y un cuerpo inválido 400, sin escribir nada", async () => {
    const antes = await conteoMaestro();
    const noExiste = await parchar("IG-998", { patch: { dryMatterPct: "88.50" } });
    expect(noExiste.status).toBe(404);
    expect(noExiste.json.error).toContain("IG-998");
    // Restricción 3: un arreglo pasaba el `typeof body === "object"` del alta. El PATCH revalida igual.
    const arreglo = await parchar(IG_TEST, [{ dryMatterPct: "88.50" }]);
    expect(arreglo.status).toBe(400);
    expect(arreglo.json.error).toContain("Solicitud inválida");
    expect(await conteoMaestro(), "ninguno de los dos rechazos puede crear fila").toBe(antes);
  });

  /**
   * Ronda de arreglo 3 / §1.2. El round-trip pintado sobre ocho filas sembradas escogidas por FORMA y no por
   * id: descripción corta y larga (el extremo llega a 431 caracteres), `field_sources` sembrado como `'{}'`
   * en vez de NULL, y lista jsonb vacía. Medido: ninguna de las 126 carece de `image_url`, así que la forma
   * «sin imagen» solo existe en un alta sin curar y la ancla de arriba es la que la cubre.
   *
   * Es ancla de **regresión del contrato**, no prueba del arreglo: sobre el dump actual este lazo pasaría
   * igual con las sobrecargas de `filaPlataforma` quitadas, porque la siembra
   * (`scripts/load-feed-master-csv.ts`) copió en la columna exactamente lo que `buildStandardFeedItem`
   * inferiría. Lo que fija es el día en que un dump deje de casar con la inferencia: nombra la fila, la
   * columna y las dos formas. La discriminación del arreglo vive en el alta sin curar y en el bucle pintado
   * del describe de reenvío, que sí corre sobre filas con la columna en NULL.
   */
  it("ocho filas sembradas con formas distintas reenvían su payload pintado sin diff ni errores", () => {
    expect(filasSembradas.length, "el maestro sembrado no puede estar vacío ante esta prueba").toBe(126);
    const escogidos = new Set<string>();
    // Dos filas FRESCAS por forma: una siembra puede encajar en dos formas a la vez (medido: IG-002 es
    // descripción corta y `field_sources` ilegible), y tomar por id sin excluir dejaba el round-trip en siete.
    const cubrir = (forma: (f: Record<string, unknown>) => boolean) => {
      const nuevas = filasSembradas
        .filter((f) => !escogidos.has(String(f.id)) && forma(f))
        .sort(porId)
        .slice(0, 2);
      nuevas.forEach((f) => escogidos.add(String(f.id)));
      return nuevas;
    };
    const ocho = [
      ...cubrir((f) => String(f.description).length < 140),
      ...cubrir((f) => String(f.description).length > 370),
      ...cubrir((f) => f.fieldSources !== null && normalizarFuentesPorCampo(f.fieldSources) === null),
      ...cubrir((f) => Array.isArray(f.targetSpeciesJson) && f.targetSpeciesJson.length === 0),
    ].sort(porId);
    expect(ocho.map((f) => f.id), "las cuatro formas del seed tienen que dar ocho filas distintas")
      .toHaveLength(8);

    const malas: string[] = [];
    for (const fila of ocho) {
      const item = filaPlataforma(fila as never) as Record<string, unknown>;
      // El contrato público: el payload pinta la COLUMNA, no lo que el builder derivaría de ella.
      for (const campo of ["defaultCategory", "defaultFeedType", "description", "imageUrl"] as const) {
        if (item[campo] !== fila[campo]) {
          malas.push(`${fila.id}.${campo}: ${JSON.stringify(fila[campo])} → ${JSON.stringify(item[campo])}`);
        }
      }
      const { errores, patch } = validarEnvioMaestro(envioPintado(item), fila as never);
      if (Object.keys(errores).length > 0) malas.push(`${fila.id}: errores ${JSON.stringify(errores)}`);
      const cambiadas = Object.keys(diffDeCeldas(fila as never, patch));
      if (cambiadas.length > 0) malas.push(`${fila.id}: diff ${cambiadas.join(", ")}`);
    }
    expect(malas, `el reenvío pintado de las filas sembradas inventa algo:\n${malas.join("\n")}`).toEqual([]);
  });

  afterAll(async () => {
    vi.mocked(getSessionUser).mockResolvedValue({
      id: "test-user", username: "test", name: "Test User", role: "admin", farmId: DEFAULT_FARM_ID,
    });
    await controlDb.execute(sql.raw(`DELETE FROM feed_master_edits WHERE master_id = '${IG_TEST}'`));
    // El usuario de prueba se borra en el `afterAll` raíz (ver la nota de allá): dejarlo acá era el único
    // camino que podía quedar sin limpiar si el proceso caía antes.
  });

  it("el `PATCH` no reparte el maestro: las 126 del seed siguen siendo 126", async () => {
    // No es redundante: `beforeEach` no borra, y un `PATCH` que insertara en vez de actualizar inflaría el
    // maestro y rompería `tests/feed-composition-provenance.test.ts:393` para toda la suite. Se compara contra
    // el conjunto de ids del dump capturado al entrar, no contra un número fijo: si otro describe dejara filas
    // vivas, un `toBe(126)` absoluto culparía a esta tarea por algo que no hizo.
    const despues = await controlDb.execute(sql.raw(
      `SELECT id FROM feed_master_items WHERE id ~ '^IG-[0-9]{3}$' AND substr(id, 4)::int <= 126 ORDER BY id`,
    ));
    const idsAhora = (despues as unknown as { rows: Array<{ id: string }> }).rows.map((r) => r.id);
    expect(idsAhora.length).toBe(126);
    expect(idsAhora.sort()).toEqual(idsSemilla.rows.map((r) => r.id).sort());
  });
});
