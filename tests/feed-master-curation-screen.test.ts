// tests/feed-master-curation-screen.test.ts
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { sql } from "drizzle-orm";
import { controlDb } from "@/db/control";
import { users } from "@/db/schema";
import { runPendingMigrations } from "@/db/migrate-prod";
import { db, pool } from "@/db";
import { DEFAULT_FARM_ID } from "@/db/tenant-context";
import { getSessionUser } from "@/lib/auth";
import { invalidateFeedMasterCache } from "@/lib/feeding/feed-master-repository";
import { CAMPOS_EDITABLES, CELDA_NUTRICIONAL } from "@/lib/feeding/feed-master-fields";
import { GET as maestroGet, POST as maestroPost } from "@/app/api/superadmin/maestro-alimentos/route";
import { PATCH as maestroPatch } from "@/app/api/superadmin/maestro-alimentos/[ig]/route";
import { GET as catalogoGet } from "@/app/api/produccion/alimentacion/catalogo-estandar/route";
import {
  celdasIniciales, construirPatch, type MaestroItem,
} from "@/app/(app)/configuracion/maestro-alimentos/_components/MaestroAlimentosTable";
import { searchEntries, searchNavigation } from "@/lib/navigation";

const leerFuente = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), "utf8");
const pantalla = leerFuente(
  "src/app/(app)/configuracion/maestro-alimentos/_components/MaestroAlimentosTable.tsx");
const pagina = leerFuente("src/app/(app)/configuracion/maestro-alimentos/page.tsx");

/**
 * Curador propio de este archivo. El id uuid no es un detalle: `feed_master_edits.edited_by` es `uuid`, y la
 * sesión global de `tests/setup.ts` trae `id: "test-user"`, que revienta contra la columna. No se reusa el
 * `...f1` de la tarea 4 para que el `afterAll` de un archivo no le borre al otro su fila de `users`.
 */
const USUARIO_CURADOR = "00000000-0000-0000-0000-0000000000f2";
const idsCreados: string[] = [];

const post = async (body: unknown) => {
  const res = await maestroPost(new NextRequest("http://localhost:3000/api/superadmin/maestro-alimentos", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }));
  const json = await res.json();
  const id = (json?.item as { id?: string } | undefined)?.id;
  // Se anota ANTES de aseverar: si la aserción falla, el `afterAll` igual limpia la fila.
  if (typeof id === "string") idsCreados.push(id);
  return { status: res.status, json };
};

const parchar = async (ig: string, body: unknown) => {
  const res = await maestroPatch(
    new NextRequest(`http://localhost:3000/api/superadmin/maestro-alimentos/${ig}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ ig }) },
  );
  return { status: res.status, json: await res.json() };
};

/** `file://` del `GET` de plataforma leído con la sesión simulada. */
const listar = async (): Promise<MaestroItem[]> => {
  const res = await maestroGet(new NextRequest("http://localhost:3000/api/superadmin/maestro-alimentos"));
  const { items } = await res.json();
  return items as MaestroItem[];
};

/** El token vivo de la fila, leído por la misma ruta que usa la pantalla tras un guardado. */
const tokenDe = async (ig: string): Promise<string> =>
  ((await listar()).find((i) => i.id === ig) as MaestroItem).updatedAt;

async function celdaCruda(ig: string, columna: string): Promise<string | null> {
  const res = await controlDb.execute(sql.raw(
    `SELECT ${columna}::text AS v FROM feed_master_items WHERE id = '${ig}'`,
  ));
  const [fila] = (res as unknown as { rows: Array<{ v: string | null }> }).rows;
  return fila?.v ?? null;
}

async function filasDeHistoria(ig: string): Promise<number> {
  const res = await controlDb.execute(sql`SELECT count(*)::int AS n FROM feed_master_edits WHERE master_id = ${ig}`);
  return Number((res as unknown as { rows: Array<{ n: number }> }).rows[0].n);
}

/**
 * El catálogo de granja, leído POR LA RUTA que consume la pantalla de la granja (no por el repositorio
 * directo): es lo que el plan quiso decir con «se ve en el catálogo en menos de 60 s», medido sin navegador.
 * No se invalida la caché a mano: la invalidación la hace el `PATCH`, y si no la hiciera este test lo vería.
 */
async function catalogoDeGranja(): Promise<Array<{ id: string; [k: string]: unknown }>> {
  const res = await catalogoGet(new NextRequest("http://localhost:3000/api/produccion/alimentacion/catalogo-estandar"));
  const json = await res.json();
  expect(res.status, JSON.stringify(json)).toBe(200);
  return json.items as Array<{ id: string; [k: string]: unknown }>;
}

/**
 * Alta legítima de una fila de prueba: `dryMatterPct` nace con su cita por columna, su URL y su fecha, que es
 * lo que exige la regla de fuente en el alta. Se crea por la RUTA y no por SQL para que la fila del test sea
 * exactamente la forma que la pantalla va a leer en el `GET`.
 */
async function nuevaFila(nombre: string): Promise<MaestroItem> {
  const { status, json } = await post({
    name: nombre,
    group: "Pruebas pantalla",
    baseLabel: nombre,
    dryMatterPct: "86.30",
    sourceUrl: "https://www.feedipedia.org/node/prueba",
    compositionReviewedAt: "2026-12-25",
    fieldSources: { dry_matter: "Feedipedia, tabla de prueba" },
  });
  expect(status).toBe(201);
  // El alta no manda `id`: la numeración la asigna la ruta dentro de un LOCK de tabla.
  expect(json.item.id).toMatch(/^IG-\d{3}$/);
  const enLista = (await listar()).find((i) => i.id === json.item.id);
  expect(enLista, "la fila creada tiene que aparecer en el GET de plataforma").toBeTruthy();
  return enLista as MaestroItem;
}

beforeAll(async () => {
  await runPendingMigrations(pool);
  await db.insert(users).values({
    id: USUARIO_CURADOR, username: "curador_maestro_t5", passwordHash: "hash-not-used",
    name: "Curador de la Pantalla", role: "admin", farmId: DEFAULT_FARM_ID,
  }).onConflictDoNothing();
  vi.mocked(getSessionUser).mockResolvedValue({
    id: USUARIO_CURADOR, username: "curador_maestro_t5", name: "Curador de la Pantalla",
    role: "admin", farmId: DEFAULT_FARM_ID, homeFarmId: DEFAULT_FARM_ID,
  });
  invalidateFeedMasterCache();
});

afterAll(async () => {
  vi.mocked(getSessionUser).mockResolvedValue({
    id: "test-user", username: "test", name: "Test User", role: "admin", farmId: DEFAULT_FARM_ID,
  });
  for (const id of idsCreados) {
    await controlDb.execute(sql`DELETE FROM feed_master_edits WHERE master_id = ${id}`);
    await controlDb.execute(sql`DELETE FROM feed_master_items WHERE id = ${id}`);
  }
  await db.delete(users).where(sql`${users.id} = ${USUARIO_CURADOR}`);
  invalidateFeedMasterCache();
});

/**
 * Lo que la pantalla construye contra lo que la ruta acepta. No es un test de la ruta (eso lo hace
 * `feed-master-write-route.test.ts`): es el contrato ENTRE los dos, con el payload armado por las mismas
 * funciones puras que usa el componente.
 */
describe("el envío que arma la pantalla es el que acepta la ruta", () => {
  it("manda solo la celda tocada y el catálogo de granja refleja el valor nuevo", async () => {
    const item = await nuevaFila("Ingrediente curado en pantalla");
    const iniciales = celdasIniciales(item as unknown as Record<string, unknown>);
    // `iniciales` tiene las 36 claves curables pintadas (`CAMPOS_EDITABLES`); el curador toca UNA celda y su cita.
    const celdas = {
      ...iniciales,
      crudeProteinDmPct: "46.00",
      fieldSources: JSON.stringify({
        dry_matter: "Feedipedia, tabla de prueba",
        crude_protein: "Feedipedia, proteína de prueba",
      }),
    };
    const patch = construirPatch(iniciales, celdas);
    // El ancla dura del ruling D-14: no es un `pick` del payload. Con las 36 claves del formulario viajan 2.
    expect(Object.keys(patch).sort()).toEqual(["crudeProteinDmPct", "fieldSources"]);

    const { status, json } = await parchar(item.id, { patch, expectedUpdatedAt: item.updatedAt });
    expect(status).toBe(200);
    expect((json.cambiadas as string[]).sort()).toEqual(["crudeProteinDmPct", "fieldSources"]);
    expect(json.item.crudeProteinDmPct).toBe(46);
    expect(await celdaCruda(item.id, "crude_protein_dm_pct")).toBe("46.00");
    expect(await filasDeHistoria(item.id)).toBe(2);

    // Y se ve en la granja sin tocar la caché a mano: el `PATCH` ya la invalidó.
    const catalogo = await catalogoDeGranja();
    const fila = catalogo.find((i) => i.id === item.id);
    expect(fila, "la fila publicada debe estar en el catálogo de granja").toBeTruthy();
    expect(fila?.crudeProteinDmPct).toBe(46);
  });

  it("lo que el curador no tocó no viaja y sobrevive intacto", async () => {
    const item = await nuevaFila("Ingrediente con celdas vecinas");
    const iniciales = celdasIniciales(item as unknown as Record<string, unknown>);
    // Se pinta la fila entera y se vuelve a enviar SIN tocar nada: `construirPatch` no debe inventar claves.
    expect(construirPatch(iniciales, { ...iniciales })).toEqual({});
    const { status, json } = await parchar(item.id, {
      patch: { name: "Renombrado en pantalla" },
      expectedUpdatedAt: item.updatedAt,
    });
    expect(status).toBe(200);
    expect(json.cambiadas).toEqual(["name"]);
    expect(await celdaCruda(item.id, "dry_matter_pct")).toBe("86.30");
    expect(await celdaCruda(item.id, "source_url")).toBe("https://www.feedipedia.org/node/prueba");
    expect(await filasDeHistoria(item.id)).toBe(1);
  });

  it("vaciar una celda curada exige `null` explícito: la clave ausente no borra (ruling D-20)", async () => {
    const item = await nuevaFila("Ingrediente para vaciar");
    expect(await celdaCruda(item.id, "dry_matter_pct")).toBe("86.30");
    const iniciales = celdasIniciales(item as unknown as Record<string, unknown>);
    const celdas = { ...iniciales, dryMatterPct: "" };
    const patch = construirPatch(iniciales, celdas);
    // El formulario limpió el input: la clave TIENE que viajar con `null`, no desaparecer del body.
    expect(Object.keys(patch)).toEqual(["dryMatterPct"]);
    expect(patch.dryMatterPct).toBeNull();

    const { status } = await parchar(item.id, { patch, expectedUpdatedAt: item.updatedAt });
    expect(status).toBe(200);
    expect(await celdaCruda(item.id, "dry_matter_pct")).toBeNull();
    expect(await celdaCruda(item.id, "source_url")).toBe("https://www.feedipedia.org/node/prueba");

    // Y el defecto que la pantalla evita: una edición posterior que OMITA la clave de una celda curada no la
    // toca. Se renombra la fila con `name` y `sourceUrl` y `dry_matter_pct` tiene que seguir NULL — si el
    // envío mandara las 36 claves pintadas, `dryMatterPct: null` viajaría igual pero el diff reportaría 3.
    const { status: renombrado, json: trasNombre } = await parchar(item.id, {
      patch: { name: "Segundo nombre", sourceUrl: "https://www.fao.org/es/" },
      expectedUpdatedAt: await tokenDe(item.id),
    });
    expect(renombrado).toBe(200);
    expect((trasNombre.cambiadas as string[]).sort()).toEqual(["name", "sourceUrl"]);
    expect(await celdaCruda(item.id, "name")).toBe("Segundo nombre");
    expect(await celdaCruda(item.id, "dry_matter_pct")).toBeNull();
    expect(await filasDeHistoria(item.id)).toBe(3);
  });

  it("la coma decimal se corrige en la capa de pantalla y no llega vacía al guard", async () => {
    const item = await nuevaFila("Ingrediente con coma");
    const iniciales = celdasIniciales(item as unknown as Record<string, unknown>);
    // Un navegador cuyo separador no acepta la coma entrega `value === ""`; uno que la acepta entrega el
    // texto crudo. Lo segundo es lo que la pantalla normaliza ANTES de enviar. Se toca también la cita,
    // porque la regla de fuente exige `energy` documentada y el 400 taparía lo que se quiere medir acá.
    const patch = construirPatch(iniciales, {
      ...iniciales,
      energyKcalKgDm: "3200,75",
      fieldSources: JSON.stringify({
        dry_matter: "Feedipedia, tabla de prueba",
        energy: "Feedipedia, energía de prueba",
      }),
    });
    expect(patch.energyKcalKgDm).toBe("3200.75");
    const { status } = await parchar(item.id, { patch, expectedUpdatedAt: item.updatedAt });
    expect(status).toBe(200);
    expect(await celdaCruda(item.id, "energy_kcal_kg_dm")).toBe("3200.75");
  });

  it("el candado viaja: con el token de la fila es 200 y con uno viejo es 409 que dice cuándo cambió", async () => {
    const item = await nuevaFila("Ingrediente con candado");
    const iniciales = celdasIniciales(item as unknown as Record<string, unknown>);
    const patch = construirPatch(iniciales, { ...iniciales, publishedRange: "86–90 % MS" });
    const { status } = await parchar(item.id, { patch, expectedUpdatedAt: "2001-01-01T00:00:00.000Z" });
    expect(status).toBe(409);
    const { status: bueno, json } = await parchar(item.id, { patch, expectedUpdatedAt: item.updatedAt });
    expect(bueno).toBe(200);
    expect(json.item.updatedAt).not.toBe(item.updatedAt);

    // Un 409 tiene que poder explicarse con lo que la ruta devuelve: la pantalla pinta `actualizadoEn`.
    const { status: viejo, json: conflicto } = await parchar(item.id, {
      patch: { fieldVerdict: "no_generalizable" },
      expectedUpdatedAt: item.updatedAt,
    });
    expect(viejo).toBe(409);
    expect(typeof conflicto.actualizadoEn).toBe("string");
  });

  it("la baja lógica también manda token y saca la fila del catálogo sin borrarla", async () => {
    const item = await nuevaFila("Ingrediente por retirar");
    const { status } = await parchar(item.id, {
      patch: { status: "retirada" },
      expectedUpdatedAt: item.updatedAt,
    });
    expect(status).toBe(200);
    const catalogo = await catalogoDeGranja();
    expect(catalogo.some((i) => i.id === item.id), "retirada no puede seguir en el catálogo").toBe(false);
    expect(await celdaCruda(item.id, "name")).toBe("Ingrediente por retirar");

    // Y el token ya no sirve para retirar dos veces: la pantalla re-carga la fila tras el éxito.
    const { status: repetida } = await parchar(item.id, {
      patch: { status: "retirada" },
      expectedUpdatedAt: item.updatedAt,
    });
    expect(repetida).toBe(409);
  });

  it("un 400 del guard nombra la celda y deja la fila intacta", async () => {
    const item = await nuevaFila("Ingrediente rechazado");
    const iniciales = celdasIniciales(item as unknown as Record<string, unknown>);
    // `availablePhosphorusDmPct` nueva sin su cita: la regla de fuente la frena con el nombre del campo.
    const patch = construirPatch(iniciales, {
      ...iniciales,
      availablePhosphorusDmPct: "0.35",
    });
    const { status, json } = await parchar(item.id, { patch, expectedUpdatedAt: item.updatedAt });
    expect(status).toBe(400);
    expect(json.errores.availablePhosphorusDmPct).toContain("available_phosphorus");
    expect(await celdaCruda(item.id, "available_phosphorus_dm_pct")).toBeNull();
    expect(await filasDeHistoria(item.id)).toBe(0);
  });
});

/**
 * Anclas de contrato de fuente sobre el cliente (ruling D-14): el requisito se ANCLA, no se afirma. Se lee el
 * `.tsx` y se asevera la forma del body, porque el renderizado en navegador no ocurrió y no puede afirmarse.
 */
describe("anclas de contrato sobre el código de la pantalla", () => {
  /** Fragmento entre dos marcadores literales del archivo. */
  const fragmento = (desde: string, hasta: string) => {
    const i = pantalla.indexOf(desde);
    expect(i, `no existe el fragmento «${desde}»`).toBeGreaterThan(-1);
    const j = pantalla.indexOf(hasta, i);
    expect(j, `no existe el cierre «${hasta}»`).toBeGreaterThan(i);
    return pantalla.slice(i, j);
  };

  it("`expectedUpdatedAt` viaja en TODOS los PATCH, incluida la baja y la reactivación", () => {
    // Se quitan los comentarios de línea ANTES de mirar: la primera versión de este ancla leía una ventana de
    // 420 caracteres y pasaba con un `body` sin token porque justo debajo había un comentario que nombra
    // `expectedUpdatedAt`. Un ancla que pasa con el defecto adentro no es un ancla.
    const sinComentarios = pantalla.replace(/^[ \t]*\/\/.*$/gm, "");
    const envios = [...sinComentarios.matchAll(/method:\s*"PATCH"/g)];
    expect(envios.length, "la pantalla tiene que editar, retirar y reactivar por PATCH")
      .toBeGreaterThanOrEqual(3);
    for (const envio of envios) {
      const cierre = sinComentarios.indexOf("});", envio.index);
      expect(cierre, "ningún fetch de escritura puede quedar sin cerrar").toBeGreaterThan(envio.index);
      const llamada = sinComentarios.slice(envio.index, cierre);
      expect(llamada, "un PATCH sin token desactiva el candado optimista").toContain("expectedUpdatedAt");
      expect(llamada).toContain("body: JSON.stringify(");
      // Y el token tiene que salir del `updatedAt` de la fila que se está editando, no de un estado global.
      expect(llamada).toContain("expectedUpdatedAt: item.updatedAt");
    }
    expect(sinComentarios).not.toMatch(/body:\s*JSON\.stringify\(\{\s*patch\s*\}\)/);
    expect(sinComentarios).not.toContain("expectedUpdatedAt: undefined");
    // El panel de 409 imprime el token con el que partió la edición, no el `updatedAt` vivo de la prop: tras
    // un re-base del padre (guardar con éxito y volver a chocar) las dos fechas ya no son la misma.
    expect(sinComentarios).toMatch(/setConflicto\(\{[\s\S]{0,200}esperado: item\.updatedAt,/);
    expect(sinComentarios).toContain("{conflicto.esperado}");
  });

  it("las claves enviadas salen de `CAMPOS_EDITABLES` filtradas por tocadas, no de un `pick`", () => {
    const cuerpo = fragmento("export function construirPatch", "/** Cadena del input");
    expect(cuerpo).toContain("for (const campo of CAMPOS_EDITABLES)");
    expect(cuerpo).toContain("if (!(campo in actual)) continue;");
    expect(cuerpo).toContain("if (ahora === antes) continue;");
    expect(cuerpo).toContain("valorDeEnvio(campo, ahora)");
    // El cuerpo del PATCH es exactamente lo que devuelve esa función, en los tres sitios que escriben.
    expect(pantalla).toContain("const patch = construirPatch(iniciales, celdas);");
    expect(pantalla).toContain("JSON.stringify({ patch, expectedUpdatedAt: item.updatedAt })");
    // Y no existe el patrón que la re-revisión de la tarea 4 señaló: reenviar el item entero.
    expect(pantalla).not.toMatch(/patch:\s*\{\s*\.\.\.(item|celdas|payload)/);
    expect(pantalla).not.toContain("Object.fromEntries(CAMPOS_EDITABLES.map");
  });

  it("vaciar se escribe `null` en el envío, no se omite la clave", () => {
    const cuerpo = fragmento("function valorDeEnvio", "/** Agrupación por `base_label`");
    expect(cuerpo).toContain('if (recortado === "") return null;');
    expect(cuerpo).toContain('recortado.replace(/,/g, ".")');
  });

  it("la cabecera es un <h1> con el título curado y el conteo MEDIDO de la lista", () => {
    // El `<h1>` lo produce `HeroFrame` con el `title` del banner: anclar las dos mitades, no solo una.
    expect(pagina).toContain("<MaestroAlimentosTable");
    expect(pantalla).toContain('title="Curaduría del maestro de alimentos"');
    const hero = leerFuente("src/components/HeroFrame.tsx");
    expect(hero).toMatch(/<h1[\s\S]{0,400}?>\s*\{title\}\s*<\/h1>/);
    expect(pantalla).toContain("${items.length} filas · ${grupos.length} grupos");
    // Ningún número de catálogo escrito en el componente (el defecto que A dejó atrás).
    expect(pantalla).not.toMatch(/filas · \d+/);
    expect(pantalla).not.toContain("126 filas");
  });

  it("agrupa por `base_label` con `normalizeSearch` y no con las helpers de bodega", () => {
    const agrupar = fragmento("function agruparPorBase", "/** Cuántas de las diez celdas");
    expect(agrupar).toContain("new Map<string, Grupo>()");
    expect(agrupar).toContain("item.baseLabel");
    expect(agrupar).toContain("normalizeSearch(cruda)");
    // Las helpers de bodega se nombran en el comentario que explica por qué NO se usan; lo que se ancla es
    // que ninguna entra en el grafo ni se llama.
    expect(pantalla).not.toMatch(/import[^;]*\bgroupFeedsByBase\b/);
    expect(pantalla).not.toMatch(/import[^;]*\bderiveFeedGroups\b/);
    expect(pantalla).not.toMatch(/\bgroupFeedsByBase\(/);
    expect(pantalla).not.toMatch(/\bderiveFeedGroups\(/);
    // Las filas `condicion` y `referencia` se muestran para poder editarlas: no hay filtro de seleccionables.
    expect(pantalla).not.toContain("if (!base.selectable)");
    expect(pantalla).toContain("<details");
  });

  it("las diez celdas nutricionales salen con su cita, dos decimales y la regla de fuente a la vista", () => {
    expect(pantalla).toContain("{CELDA_NUTRICIONAL.map((campo) => (");
    expect(pantalla).toContain("Sin fuente no se guarda");
    expect(pantalla).toContain("CLAVE_DE_FUENTE[campo]");
    expect(pantalla).toContain('step="0.01"');
    expect(pantalla).toContain('type="number"');
    expect(CELDA_NUTRICIONAL).toHaveLength(10);
    // Un input `type="number"` inválido devuelve "" y el guard lo lee como «vaciar»: hay que bloquear el envío.
    expect(pantalla).toContain("badInput");
    expect(pantalla).toContain("disabled={guardando || hayInvalido}");
  });

  it("el id es texto del sistema, la baja se llama «Baja lógica» y el error es estado de campo", () => {
    expect(pantalla, "el identificador IG lo asigna la ruta").not.toMatch(/<Input[\s\S]{0,400}placeholder="IG-/);
    expect(pantalla).toContain("Baja lógica");
    expect(pantalla).not.toMatch(/>\s*Eliminar\s*</);
    expect(pantalla).toContain("bodegas ligadas en");
    expect(pantalla).toContain("No se pudo medir el impacto en las bodegas");
    expect(pantalla).toContain("disabled={!medicion || ejecutando}");
    expect(pantalla).toContain('role="alert"');
    expect(pantalla).toContain('role="status"');
    expect(pantalla, "el repo no tiene primitiva de toast").not.toMatch(/\btoast\(/);
    // El 400 del guard se pinta BAJO el campo (estado de campo), no en una banda genérica.
    expect(pantalla).toContain("setErrores(json.errores)");
    expect(pantalla).toContain("error={errores[campo]}");
  });

  it("`status` no es un campo editable de la ficha: retirar pasa por la medición", () => {
    const control = fragmento("function CampoMaestro", "/**\n * Baja lógica con la medición");
    expect(control).toContain('if (campo === "status") {');
    // El early-return de `status` no puede tener un control dentro: si lo tuviera, la ficha podría retirar
    // sin medir. Se ancla el bloque completo, no la función entera (ahí sí hay `<Select>`, para el resto de
    // los vocabularios).
    const bloque = control.slice(control.indexOf('if (campo === "status") {'), control.indexOf("  }", control.indexOf('if (campo === "status") {') + 10));
    expect(bloque).not.toMatch(/<(Input|Select|Textarea|Checkbox)\b/);
    expect(bloque).not.toContain("onChange");
    // Y el `<Select>` vocabulario está puerta ADENTRA del early-return: el orden es el contrato.
    expect(control.indexOf('if (campo === "status") {')).toBeLessThan(control.indexOf("<Select"));
    // Los únicos envíos de `status` salen de los dos diálogos dedicados.
    expect(pantalla).toContain('patch: { status: "retirada" }');
    expect(pantalla).toContain('patch: { status: "published" }');
  });

  it("el 409 pinta el valor vigente al lado del intentado, re-leyendo la fila", () => {
    // El body del 409 de la ruta es `{ error, actualizadoEn }` (medido en `feed-master-editable.ts`): el
    // valor vigente NO viene en la respuesta, así que la pantalla tiene que pedirlo. Sin esta lectura el
    // panel diría «algo cambió» sin decir qué celda.
    expect(pantalla).toContain("const vigente = await onConflicto(item.id);");
    expect(pantalla).toContain("tocadas: Object.keys(patch) as CampoEditable[]");
    expect(pantalla).toContain("usted puso");
    expect(pantalla).toContain("textoDeCelda(campo, vigenteCurada[campo])");
    // Y la re-lectura pasa por la MISMA llamada que alimenta la tabla, no por una segunda implementación.
    expect(pantalla).toContain("const listado = await leerLista();");
    expect((pantalla.match(/apiFetch\(MAESTRO_API, \{ cache: "no-store" \}\)/g) ?? [])).toHaveLength(1);
  });

  it("la ficha lee especies desde la columna curada y re-carga la fila tras guardar", () => {
    expect(pantalla).toContain("target_species_json");
    expect(pantalla).toContain("celdas.targetSpeciesJson");
    // `onSaved` re-basa la ficha en la fila devuelta por la ruta (mismo `updatedAt`) y re-carga la lista.
    expect(pantalla).toContain("await onSaved(");
    expect(pantalla).toContain("setEditando((previo) => (previo && previo.id === item.id ? item : previo))");
    expect(pantalla).toContain("key={editando ? `${editando.id}@${editando.updatedAt}` : \"alta\"}");
    expect(pantalla).toContain("Sin cambios registrados.");
    expect(pantalla).toContain("/historial");
    expect(pantalla).toContain("?medir=");
  });

  it("la página solo gatea y delega: no baja datos desde el servidor", () => {
    expect(pagina).toContain('export const dynamic = "force-dynamic"');
    expect(pagina).toContain("await getSessionUser()");
    expect(pagina).toContain("canManagePlatformTenants(user)");
    expect(pagina).toContain('redirect("/inicio")');
    expect(pagina).not.toMatch(/import .* from "@\/db/);
    expect(pagina).not.toContain("controlDb");
    expect(pagina).not.toContain("apiFetch");
    // El `GET` de plataforma es la única fuente de la lista, y se pide sin caché.
    expect(pantalla).toContain('apiFetch(MAESTRO_API, { cache: "no-store" })');
    expect(pantalla).toContain("MAESTRO_API = \"/api/superadmin/maestro-alimentos\"");
    expect(pantalla).toContain("Acceso Restringido");
  });

  it("la pantalla no importa módulos de servidor", () => {
    // `"use client"` con `next/server` o `@/db` en el grafo rompe el build: la declaración de columnas vive
    // por eso en `feed-master-fields.ts`.
    expect(pantalla).toContain('from "@/lib/feeding/feed-master-fields"');
    expect(pantalla).not.toContain("feed-master-editable");
    expect(pantalla).not.toMatch(/from "(next\/server|@\/db|@\/lib\/auth)"/);
    expect(leerFuente("src/lib/feeding/feed-master-fields.ts"))
      .not.toMatch(/^\s*import[^;]*from "(next\/|@\/db|@\/lib\/auth)/m);
    // `navigation.ts` aporta `normalizeSearch` a la pantalla: si algún día importa servidor, el grafo client
    // se rompe en el build y no en un test de render.
    expect(leerFuente("src/lib/navigation.ts"))
      .not.toMatch(/^\s*import[^;]*from "(next\/|@\/db|@\/lib\/auth)/m);
  });
});

describe("la ruta nueva es descubrible", () => {
  it("tiene entrada de navegación y palabras clave", () => {
    const navegacion = leerFuente("src/lib/navigation.ts");
    expect(navegacion).toContain('{ href: "/configuracion/maestro-alimentos", label: "Maestro de Alimentos", icon: "folder" }');
    const halladas = searchNavigation("maestro de alimentos").map((e) => e.href);
    expect(halladas).toContain("/configuracion/maestro-alimentos");
    expect(searchNavigation("tabla de composicion").map((e) => e.href))
      .toContain("/configuracion/maestro-alimentos");
    // `searchEntries` es la tabla plana que alimenta el buscador: la entrada tiene que estar ahí, con sus
    // palabras clave, no solo en el árbol del menú.
    expect(searchEntries.some((e) => e.href === "/configuracion/maestro-alimentos" && e.keywords.length > 0))
      .toBe(true);
  });

  it("toda la whitelist curable tiene etiqueta en la ficha", () => {
    // Si `CAMPOS_EDITABLES` crece, `ETIQUETAS` (tipada `Record<CampoEditable, string>`) no compila; esta
    // aseveración fija además que ninguna celda nutricional se quedó sin nombre visible.
    const etiquetas = fragmentoDeEtiquetas();
    for (const campo of CAMPOS_EDITABLES) {
      expect(etiquetas, `falta la etiqueta de ${campo}`).toContain(`${campo}:`);
    }
  });
});

function fragmentoDeEtiquetas(): string {
  const i = pantalla.indexOf("const ETIQUETAS: Record<CampoEditable, string> = {");
  expect(i).toBeGreaterThan(-1);
  return pantalla.slice(i, pantalla.indexOf("};", i));
}
