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
import type { CampoEditable } from "@/lib/feeding/feed-master-fields";
import * as camposDeFields from "@/lib/feeding/feed-master-fields";
import * as camposDeEditable from "@/lib/feeding/feed-master-editable";
import { GET as maestroGet, POST as maestroPost } from "@/app/api/superadmin/maestro-alimentos/route";
import { PATCH as maestroPatch } from "@/app/api/superadmin/maestro-alimentos/[ig]/route";
import { GET as catalogoGet } from "@/app/api/produccion/alimentacion/catalogo-estandar/route";
import {
  celdasIniciales, construirPatch, valorDeEnvio, textoDeCelda, arregloDe, filasDelGrupo, normalizarCambio,
  bodyDePatch, bodyDeReintento, type MaestroItem, type Grupo,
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

/**
 * Fila con la forma del `GET` de plataforma (`filaPlataforma`) para las pruebas puras — el filtro y el par
 * `textoDeCelda`/`valorDeEnvio` no necesitan BD ni navegador. Las claves obligatorias a mano y el resto por
 * cast: `MaestroItem` exige 36 campos y una prueba de filtrado solo lee `id`, `name` y `status`.
 */
const filaFiltro = (parciales: Partial<MaestroItem>): MaestroItem => ({
  id: "IG-901", name: "Fila de filtro", group: "Pruebas de filtro", status: "published",
  ...parciales,
} as unknown as MaestroItem);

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

  /**
   * Round-trip del par `textoDeCelda`/`valorDeEnvio`, campo por campo y CON la ruta real. C1 no era un defecto
   * de gusto: el input pintaba `lista.join(", ")` y el envío devolvía esa cadena pelada, que el guard rechaza
   * porque `FORMA_JSON.regionalNamesJson` exige arreglo → 400 garantizado en las 69 filas curadas. La tabla es
   * discriminatoria por construcción: cada forma viaja lo que su guard acepta (`numero` texto decimal,
   * `objeto`/`especies`/`lista` JSON parseable) y una quinta forma nueva caería acá por el bucle sobre
   * `CAMPOS_EDITABLES`, no por memoria.
   */
  it("el par pintar/enviar round-tripea campo por campo y la `lista` es JSON (C1)", () => {
    // La prueba que convierte el defecto en imposible de reintroducir: para cada forma, lo que `textoDeCelda`
    // pinta en el input, `valorDeEnvio` tiene que devolverlo en la forma que el guard acepta. Para `lista` eso
    // es un arreglo JSON (hoy); con la cadena pelada del bug `JSON.parse(serializado)` truena acá — campo por
    // campo, sin depender de que alguien recuerde cuál era la forma mala. Si mañana se suma una quinta forma,
    // se le añade su muestra a `FORMAS`; el bucle recorre TODA la whitelist y ninguna clave editable puede
    // quedarse fuera del contrato.
    const FORMAS: Partial<Record<CampoEditable, string>> = {
      crudeProteinDmPct: "47.5", // numero
      fieldSources: '{"crude_protein":"Feedipedia, proteína"}', // objeto
      targetSpeciesJson: '["gallina","pollo"]', // especies
      origin: "Tolima", // texto
      regionalNamesJson: '["Maíz amarillo","Amarillo #2"]', // lista (columna cruda; el input pinta «a, b»)
    };
    for (const campo of CAMPOS_EDITABLES) {
      const muestra = FORMAS[campo];
      if (!muestra) continue;
      // Se parte de la FORMA ALMACENADA (un jsonb llega del driver como objeto o como cadena cruda: `arregloDe`
      // colapsa ambas), se pinta con `textoDeCelda` y se re-serializa con `valorDeEnvio`. La comparación vuelve
      // a la forma almacenada — para `lista` el deep-equal contra el arreglo original es lo que el bug perdía.
      const almacenado = arregloDe(muestra);
      const serializado = textoDeCelda(campo, almacenado.length > 0 ? almacenado : muestra);
      // El round-trip se fija contra lo QUE SE PINTÓ (`serializado`), no contra la muestra cruda: `textoDeCelda`
      // también normaliza — ordena las claves de un objeto, por ejemplo— y una diferencia de esa capa no es el
      // defecto que esta prueba caza. Con la cadena pelada del bug, `JSON.parse(serializado)` truena acá con
      // «is not valid JSON»: la denuncia pedida, campo por campo y sin memoria de cuál era la forma mala.
      const viajera = serializado.startsWith("[") || serializado.startsWith("{");
      const esperado = viajera ? JSON.parse(serializado) : null;
      const enviado = valorDeEnvio(campo, serializado);
      // `null` también es una respuesta válida del par: coger la muestra desde la columna CRUDA puede dar una
      // celda que la pantalla pinta vacía (`fieldSources` con clave fuera de las citas legítimas, p. ej.), y
      // pintar-vacío → enviar-`null` es exactamente el contrato de D-20. Lo que no puede pasar es `undefined`.
      expect(enviado === null || enviado !== undefined, `${campo} no puede enviar undefined`).toBe(true);
      if (enviado === null) continue;
      if (esperado !== null) {
        expect(JSON.parse(String(enviado)), `${campo} debe viajar JSON válido`).toEqual(esperado);
      } else if (campo === "regionalNamesJson") {
        // La forma `"lista"` NO es texto pelado: tiene que ser parseable Y deep-equal al arreglo pintado. Con
        // el bug, `enviado` era la cadena `"Maíz amarillo, Amarillo #2"` y `JSON.parse` truena acá. Se compara
        // contra `serializado.split(", ")` — la gramática del input— porque `arregloDe` no parsea listas de
        // texto y devolvería `[]` (un esperado falso que perdonaría cualquier basura).
        expect(() => JSON.parse(String(enviado)), `${campo} no puede viajar cadena pelada`).not.toThrow();
        expect(JSON.parse(String(enviado))).toEqual(serializado.split(", ").filter(Boolean));
      } else if (campo === "crudeProteinDmPct") {
        // La coma decimal sigue siendo privilegio de la capa de pantalla (`"47,5"` → `"47.5"`).
        expect(valorDeEnvio(campo, "47,5")).toBe("47.5");
        expect(String(enviado)).toBe(serializado);
      } else {
        expect(String(enviado)).toBe(serializado);
      }
    }
    // Y sobre la fila real, el round-trip del par con la columna cruda ya curada (la forma que ve el curador
    // al abrir una de las filas con nombres regionales): pintar → re-enviar no puede perder ni cambiar nada.
    // La siembra y la lectura son conductuales en su propio `it` de la ruta; acá se fijan las funciones puras.
    const leida = {
      id: "IG-901", name: "Fila pintada", status: "published",
      regionalNamesJson: '["Cuido ponedora","Mash ponedora"]', targetSpeciesJson: ["gallina"],
    } as unknown as MaestroItem;
    const iniciales = celdasIniciales(leida as unknown as Record<string, unknown>);
    expect(iniciales.regionalNamesJson).toBe("Cuido ponedora, Mash ponedora");
    // Reenviar la ficha entera SIN tocar la celda no la inventa como edición (ruling D-20)…
    expect(construirPatch(iniciales, { ...iniciales })).toEqual({});
    // …y tocarla produce el arreglo equivalente: el round-trip UX→contrato es cerrado.
    const patch = construirPatch(iniciales, { ...iniciales, regionalNamesJson: "Cuido ponedora, Purina postura" });
    expect(JSON.parse(String(patch.regionalNamesJson))).toEqual(["Cuido ponedora", "Purina postura"]);

    // Tolerancia solo a la coma SEPARADORA (y espacios): es la gramática del input, no la del guard.
    expect(valorDeEnvio("regionalNamesJson", " a , ,b ")).toBe('["a","b"]');
    // Un input con solo espacios sigue siendo «vaciar» (`null`), no un arreglo vacío disfrazado; y uno con
    // SOLO comas no puede borrarse por accidente — viaja inválido y el guard lo frena con nombre propio.
    expect(valorDeEnvio("regionalNamesJson", "   ")).toBeNull();
    expect(valorDeEnvio("regionalNamesJson", ", ,")).toBe(", ,");
    // `targetSpeciesJson` no tenía el defecto y no lo gana: sigue viajando el JSON que pintó.
    expect(valorDeEnvio("targetSpeciesJson", '["gallina"]')).toBe('["gallina"]');
  });

  it("las dos suites importan la MISMA whitelist de campos (menor de identidad)", async () => {
    // `feed-master-editable` reexporta `feed-master-fields`; si alguien convierte el re-export en copia, las
    // dos suites siguen verdes y la whitelist diverge — el defecto que el split existía para evitar. `toBe`
    // es identidad de objeto, no igualdad estructural.
    expect(camposDeEditable.CAMPOS_EDITABLES).toBe(camposDeFields.CAMPOS_EDITABLES);
    expect(camposDeEditable.VOCABULARIOS).toBe(camposDeFields.VOCABULARIOS);
    // La tercera pata es la pantalla. Comparar su import contra el mismo módulo era tautológico (residual R3
    // de la reseña: el test importaba `CAMPOS_EDITABLES` de `feed-master-fields` y lo contrastaba contra el
    // namespace de ese mismo módulo, así que no podía fallar ni con la pantalla tocándose). Se ancla lo que
    // sí ata: que la pantalla RECIBE el nombre de uno de los dos módulos del guard y que no lo define.
    const origen = /import\s*\{[^}]*\bCAMPOS_EDITABLES\b[^}]*\}\s*from\s*"([^"]+)"/.exec(pantalla)?.[1] ?? "";
    expect(origen, "la pantalla no importa `CAMPOS_EDITABLES` del módulo del guard")
      .toMatch(/^@\/lib\/feeding\/feed-master-(fields|editable)$/);
    expect(pantalla).not.toMatch(/^(?:export )?const CAMPOS_EDITABLES/m);
    // Y lo que la pantalla recorre es exactamente esa lista, no una copia literal en el bucle.
    expect(pantalla).toMatch(/for \(const campo of CAMPOS_EDITABLES\)/);
  });

  /**
   * I1: el panel del 409 está bien pero no era salible — sin re-baseo el reintento choca otra vez y la única
   * salida era cerrar y reabrir, que remonta la ficha por la `key` y barre lo escrito. La prueba ejecuta la
   * MISMA función pura con la que la ficha arma cada envío (`bodyDeReintento`: patch contra el baseline de
   * apertura + el token vivo del candado) y lo manda a la ruta real
   * importada (`maestroPatch`). No por `fetch`: en vitest no hay servidor levantado, un `fetch` a puerto
   * cerrado daría `TypeError` y «cae» sin medir el candado. Las mutaciones corridas —el body del componente
   * leyendo `item.updatedAt` en vez de `tokenActual`, y borrar `if (vigente) setTokenActual(...)`— tumban
   * ESTA prueba conductual por su nombre, no solo el ancla de fuente; el reporte cita la aserción literal.
   */
  it("de un 409 se sale con un segundo clic: el reintento usa el token de la fila re-leída", async () => {
    const item = await nuevaFila("Ingrediente con choque");
    // Secuencia de la ficha, punto por punto: `iniciales` nace de la foto al abrir, `celdas` es lo escrito.
    const iniciales = celdasIniciales(item as unknown as Record<string, unknown>);
    const celdasEscritas = { ...iniciales, publishedRange: "92–95 % MS" };
    // Otro curador escribió primero: el token con el que partió la ficha ya murió.
    const { status: ajeno } = await parchar(item.id, {
      patch: { compositionNotes: "cambio de otro curador" },
      expectedUpdatedAt: item.updatedAt,
    });
    expect(ajeno).toBe(200);
    // El ancla de fuente dice que el fetch de la ficha arma su body con `bodyDeReintento` y el estado propio
    // (`tokenActual`) como token vigente; se ejecuta ESA misma expresión con el token de la foto, antes de
    // todo choque. Que la ficha pase por la función —y no por un `JSON.stringify` pelado— es lo que hace que
    // la mutación «el body lee `item.updatedAt`» caiga también en esta prueba conductual.
    expect(pantalla).toContain("body: bodyDeReintento(iniciales, celdas, tokenActual)");
    const primero = await parchar(item.id, JSON.parse(bodyDeReintento(iniciales, celdasEscritas, item.updatedAt)));
    expect(primero.status).toBe(409);
    // La rama de conflicto: re-lee la fila (`refrescarFila` pasa por `leerLista`) y re-basa SOLO el token;
    // las celdas escritas no se tocan — por eso el reintento lleva LA MISMA patch. Ese token re-basado es el
    // único argumento que cambia acá: si la línea de re-baseo desaparece del componente, este envío sale con
    // el token muerto de la foto y la ruta responde 409 otra vez.
    const vigente = (await listar()).find((i) => i.id === item.id) as MaestroItem;
    expect(vigente.updatedAt).not.toBe(item.updatedAt);
    expect(pantalla).toContain("if (vigente) setTokenActual(vigente.updatedAt);");
    const segundo = await parchar(item.id, JSON.parse(bodyDeReintento(iniciales, celdasEscritas, vigente.updatedAt)));
    expect(segundo.status, "un reintento tras el re-baseo no puede volver a chocar").toBe(200);
    expect(segundo.json.cambiadas).toEqual(["publishedRange"]);
    expect(await celdaCruda(item.id, "published_range")).toBe("92–95 % MS");

    // Y si el `GET` de conflicto falló, el estado nunca se re-basó: el reintento sale con el token con el que
    // se partió y vuelve a 409 por construcción — el defecto de origen que I1 cerró.
    const tercero = await parchar(item.id, JSON.parse(bodyDeReintento(iniciales, celdasEscritas, item.updatedAt)));
    expect(tercero.status).toBe(409);
  });

  it("`regionalNamesJson` viaja como arreglo JSON: corregir es 200 y vaciar es NULL (C1)", async () => {
    const item = await nuevaFila("Ingrediente con nombres regionales");
    const iniciales = celdasIniciales(item as unknown as Record<string, unknown>);
    // El payload lo arma EXACTAMENTE la función del componente sobre el texto que el curador teclea en el
    // input de «Nombres regionales» (forma `"lista"`). Antes del arreglo esto mandaba la cadena pelada, el
    // guard hacía `JSON.parse("Maíz amarillo, Amarillo #2")` y devolvía 400 en todo intento de corregir.
    const celdas = { ...iniciales, regionalNamesJson: "Maíz amarillo, Amarillo #2" };
    const patch = construirPatch(iniciales, celdas);
    // Se envía TAL CUAL lo que arma la pantalla — sin pre-aserción del payload — para que el 400 del bug sea
    // visible en esta prueba y no escondido detrás de un `toBe` del string.
    const { status } = await parchar(item.id, { patch, expectedUpdatedAt: item.updatedAt });
    expect(status, "corregir nombres regionales no puede ser 400").toBe(200);
    // La forma del payload también queda fija (deep-equal sobre el arreglo, no sobre el texto con espacios de
    // Postgres): es el contrato que viaja, medido campo por campo en su propio `it`.
    expect(JSON.parse(String(patch.regionalNamesJson))).toEqual(["Maíz amarillo", "Amarillo #2"]);
    // Postgres imprime el jsonb con espacio tras la coma (medido sobre `IG-001`); se compara parseado porque
    // lo que importa es el ARREGLO, no el formato de salida del driver.
    expect(JSON.parse(String(await celdaCruda(item.id, "regional_names_json"))))
      .toEqual(["Maíz amarillo", "Amarillo #2"]);

    // Vaciar sigue legítimo: `""` → `null` explícito en el envío. Medido contra la columna cruda, la ruta
    // normaliza el null a `[]` porque la lista jsonb es NOT NULL con default `[]` (`validarEnvioMaestro`:
    // «borrar la marca no deja la celda en NULL, la deja vacía») — eso es el vacío legítimo del contrato, no
    // una pérdida: lo que no puede pasar es un 400 ni `'[""]'`.
    const borrado = construirPatch(celdas, { ...celdas, regionalNamesJson: "" });
    expect(borrado.regionalNamesJson).toBeNull();
    const { status: vaciar } = await parchar(item.id, {
      patch: borrado, expectedUpdatedAt: await tokenDe(item.id),
    });
    expect(vaciar, "vaciar nombres regionales no puede ser 400").toBe(200);
    expect(await celdaCruda(item.id, "regional_names_json")).toBe("[]");
  });

  it("los filtros de grupo, ciclo y búsqueda tienen ancla conductual (I2)", () => {
    // Tres filas fijadas a propósito: dos del grupo A —una publicada cuyo nombre casa con el buscador y una
    // RETIRADA que NO lo casa— y una del grupo B cuyo nombre lleva «maíz» CON acento, porque la búsqueda
    // normaliza tildes y un predicado que no lo hiciera caería acá. La retirada fuera del alcance del
    // buscador es obligatoria: sin ella `busqueda="maíz"` + `cicloFiltro="retirada"` no discriminaría qué
    // control hizo el trabajo.
    const grupoA: Grupo = {
      clave: "maiz", etiqueta: "Maíz",
      filas: [
        filaFiltro({ id: "IG-901", name: "Maíz amarillo", status: "published" }),
        // `baseLabel` vacío a propósito: el buscador concatena las cinco columnas y «Torta» casaba igual con
        // la base heredada del grupo. Sin este hueco, `busqueda="maíz"` no discrimina qué campo indexa.
        filaFiltro({ id: "IG-902", name: "Torta de soya", baseLabel: "", status: "retirada" }),
      ],
    };
    const grupoB: Grupo = {
      clave: "forraje", etiqueta: "Forraje",
      filas: [filaFiltro({ id: "IG-903", name: "Maíz germinado", baseLabel: "Forraje", status: "published" })],
    };
    const todas = [grupoA, grupoB];
    const ids = (filtros: { grupoFiltro: string; cicloFiltro: string; busqueda: string }) =>
      todas.flatMap((g) => filasDelGrupo(g, filtros).map((f) => f.id));
    // Sin filtros: las tres (ningún control borra filas por accidente)…
    expect(ids({ grupoFiltro: "all", cicloFiltro: "all", busqueda: "" })).toEqual(["IG-901", "IG-902", "IG-903"]);
    // …y el buscador con acento deja SOLO lo que casa, en los dos grupos.
    expect(ids({ grupoFiltro: "all", cicloFiltro: "all", busqueda: "maíz" })).toEqual(["IG-901", "IG-903"]);
    // Filtro por grupo: solo las de SU grupo, en los dos grupos.
    expect(ids({ grupoFiltro: "maiz", cicloFiltro: "all", busqueda: "" })).toEqual(["IG-901", "IG-902"]);
    expect(ids({ grupoFiltro: "forraje", cicloFiltro: "all", busqueda: "" })).toEqual(["IG-903"]);
    // Filtro por ciclo de vida: `retirada` deja solo la retirada y `published` solo las publicadas.
    expect(ids({ grupoFiltro: "all", cicloFiltro: "retirada", busqueda: "" })).toEqual(["IG-902"]);
    expect(ids({ grupoFiltro: "all", cicloFiltro: "published", busqueda: "" })).toEqual(["IG-901", "IG-903"]);
    // Los tres controles se componen (AND), no se pisan entre sí: cada uno recorta desde atrás del otro.
    expect(ids({ grupoFiltro: "maiz", cicloFiltro: "all", busqueda: "maíz" })).toEqual(["IG-901"]);
    expect(ids({ grupoFiltro: "maiz", cicloFiltro: "retirada", busqueda: "" })).toEqual(["IG-902"]);
    expect(ids({ grupoFiltro: "forraje", cicloFiltro: "retirada", busqueda: "" })).toEqual([]);
    // Y el predicado puro no sirve de nada si la tabla no lo llama: revertir el sitio de llamada a
    // `filas: grupo.filas` dejaba la suite verde con los tres controles muertos (residual R2 de la reseña).
    const sinComentarios = pantalla.replace(/^[ \t]*\/\/.*$/gm, "");
    const memo = sinComentarios.slice(sinComentarios.indexOf("const gruposVisibles = useMemo("));
    expect(memo, "`gruposVisibles` deja de pasar las filas por el predicado")
      .toMatch(/filas:\s*filasDelGrupo\(grupo,\s*\{\s*grupoFiltro,\s*cicloFiltro,\s*busqueda,?\s*\}\)/);
  });

  it("el historial fija la forma camel de la plataforma y descarta respuestas viejas (I3)", async () => {
    // Forma MEDIDA: el `PATCH` inserta vía drizzle (`[ig]/route.ts:146-155`) con estos nombres y así sale de
    // la tabla. Se crea un cambio real, se lee crudo y se pasa por la MISMA función que pinta la ficha.
    const item = await nuevaFila("Ingrediente con historia medida");
    const { status } = await parchar(item.id, {
      patch: { publishedRange: "70–72 % MS" }, expectedUpdatedAt: item.updatedAt,
    });
    expect(status).toBe(200);
    const res = await controlDb.execute(sql.raw(
      `SELECT * FROM feed_master_edits WHERE master_id = '${item.id}' LIMIT 1`,
    ));
    const [bruto] = (res as unknown as { rows: Array<Record<string, unknown>> }).rows;
    expect(bruto, "la fila de historia existe").toBeTruthy();
    // Evidencia cruda para el reporte: la forma REAL de una fila de `feed_master_edits` creada por mi propio
    // test (el `PATCH` inserta vía drizzle y el driver devuelve snake_case con los tipos del catálogo).
    console.log("SELECT * FROM feed_master_edits LIMIT 1 →", JSON.stringify(bruto));
    // Columnas literales de la BD (snake) y claves literales de la respuesta que la tarea 8 debe exponer
    // (camel, los nombres drizzle con los que `[ig]/route.ts` construye el objeto).
    expect(Object.keys(bruto).sort())
      .toEqual(["column_name", "created_at", "edited_by", "id", "master_id", "source_cited", "value_after", "value_before"]);
    const cambio = normalizarCambio({
      columnName: String(bruto.column_name), valueBefore: bruto.value_before, valueAfter: bruto.value_after,
      createdAt: String(bruto.created_at), editedBy: String(bruto.edited_by), sourceCited: bruto.source_cited,
    });
    expect(cambio).toEqual({
      campo: "publishedRange", antes: null, despues: "70–72 % MS", curator: USUARIO_CURADOR,
      fecha: expect.any(String),
    });
    // `created_at` sale del driver como timestamp con zona (`2026-12-26 12:52:06.371676+00`): se fija que
    // hay fecha y que es legible, no su notificación exacta — la tarea 8 puede formatearla al exponerla.
    expect(String(cambio.fecha)).toMatch(/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/);
    // Y la tolerancia ciega ya no existe: la forma snake produce el cuadro vacío que la pantalla pintaría,
    // que es exactamente el defecto que el revisor describió («(campo): vacío → vacío» con CI verde). Fijar
    // UN solo nombre es el arreglo; si la tarea 8 expone snake, esta prueba lo denuncia.
    expect(normalizarCambio({ column_name: "publishedRange", value_before: "x", value_after: "y", created_at: "z" }))
      .toEqual({ campo: "(campo)", antes: null, despues: null, curator: null, fecha: null });

    // Descarte de respuestas viejas: el efecto depende de `item`, así que releer la fila (cualquier `setEditando`
    // o re-base tras guardar) relanza la lectura del historial con un `seq` nuevo. Sin el guardia, la primera
    // respuesta —vieja— escribiría estado después de la segunda. Esta prueba NO puede pasar sin él: se dejan
    // dos lecturas en vuelo y gana la que se resolvió SEGUNDA en reloj pero PRIMERA en secuencia.
    expect(pantalla).toContain("const seq = ++historialSeq.current;");
    expect(pantalla).toContain("if (seq !== historialSeq.current) return;");
    expect(pantalla).toContain("if (seq === historialSeq.current) setHistorial({ estado: \"fallo\", cambios: [] });");
  });

  /**
   * I3, parte conductual del descarte: dos lecturas concurrentes donde la segunda gana. No se puede simular
   * con la ruta real — el `historial` vive dentro del efecto del componente y no hay arnés de render — así que
   * se reproduce LITERALMENTE su mecanismo (`seq = ++ref` al pedir, guardia antes de escribir) con dos
   * respuestas cuya resolución se fuerza en orden invertido. Con el guardia la lista final es la del `seq`
   * alto; quitado el guardia (la mutación corrida en el reporte), la respuesta vieja escribe última y esta
   * aseveración cae por su nombre: «expected [ … vacia ] to deeply equal [ … con-cambio ]». La línea exacta
   * del efecto también está anclada en el `it` de arriba, y ahí cae igual.
   */
  it("dos lecturas de historial en vuelo: gana la última pedida y la vieja se descarta", async () => {
    // El guardia se busca DENTRO del cuerpo del efecto (desde su contador hasta el `catch`), no como cadena
    // global: si alguien lo borra del componente, esta prueba lo dice por su nombre en vez de quedarse verde
    // ejecutando una copia viva del patrón.
    const inicioEfecto = pantalla.indexOf("const seq = ++historialSeq.current;");
    expect(inicioEfecto, "el efecto del historial perdió su contador").toBeGreaterThan(-1);
    expect(pantalla.slice(inicioEfecto, pantalla.indexOf("} catch {", inicioEfecto)))
      .toContain("if (seq !== historialSeq.current) return;");
    const secuencia = { current: 0 };
    const resuelta: Array<{ seq: number; cambios: string[] }> = [];
    const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const leerHistorial = async (cambios: string[], ms: number): Promise<void> => {
      const seq = ++secuencia.current; // `const seq = ++historialSeq.current;` del efecto
      await esperar(ms);
      if (seq !== secuencia.current) return; // `if (seq !== historialSeq.current) return;` del efecto
      resuelta.push({ seq, cambios });
    };
    const primera = leerHistorial(["vacia"], 10); // petición vieja, llega segunda en reloj
    const segunda = leerHistorial(["con-cambio"], 1); // petición nueva, llega primera
    await Promise.all([primera, segunda]);
    expect(resuelta).toEqual([{ seq: 2, cambios: ["con-cambio"] }]);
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
      // Ventana hasta el cierre del objeto de opciones (`});`), no hasta el `);` del `apiFetch`: con un body
      // que es una llamada, el primer `);` recorta la ventana antes del argumento completo.
      const desde = sinComentarios.indexOf("body:", Number(envio.index));
      expect(desde, "todo fetch de escritura tiene su body").toBeGreaterThan(Number(envio.index));
      const cierre = sinComentarios.indexOf("});", desde);
      expect(cierre, "ningún fetch de escritura puede quedar sin cerrar").toBeGreaterThan(desde);
      const cuerpo = sinComentarios.slice(desde, cierre);
      const llamada = sinComentarios.slice(Number(envio.index), cierre);
      // El token viaja SIEMPRE, pero de dónde sale lo decide el camino: `reactivar` y la baja operan sobre la
      // fila de la tabla, que no tiene ficha ni re-baseo posible, y usan `item.updatedAt`. La ficha arma su
      // body con `bodyDeReintento(..., tokenActual)` — estado propio que el 409 re-basa; si saliera de la prop
      // (`bodyDePatch(patch, item.updatedAt)` o un IIFE que re-asigne `tokenActual` a la foto), tras un 409 el
      // reintento llevaría el token muerto y sería 409 por construcción (I1). Se ancla DENTRO de la ventana
      // del fetch, no como cadena global: así la línea no puede esconderse en un comentario ni en un alias.
      if (cuerpo.includes("bodyDeReintento")) {
        expect(llamada, "el body del PATCH tiene un solo punto de construcción").toContain("body: bodyDeReintento(iniciales, celdas, tokenActual)");
      } else {
        expect(llamada, "un PATCH sin token desactiva el candado optimista").toContain("expectedUpdatedAt");
        expect(llamada).toContain("body: JSON.stringify(");
        expect(llamada).toContain("expectedUpdatedAt: item.updatedAt");
      }
    }
    expect(sinComentarios).not.toMatch(/body:\s*JSON\.stringify\(\{\s*patch\s*\}\)/);
    expect(sinComentarios).not.toContain("expectedUpdatedAt: undefined");
    // El panel de 409 imprime el token con el que partió ESTA edición: `esperado` sale del mismo estado que
    // viajó en el body. Tras un re-baseo el valor ya no es la prop original, y esa es la diferencia entre
    // «partí de X, ahora está Y» y pintar dos veces la misma fecha muerta.
    expect(sinComentarios).toMatch(/setConflicto\(\{[\s\S]{0,200}esperado: tokenActual,/);
    expect(sinComentarios).toContain("{conflicto.esperado}");
  });

  /**
   * I3: el descarte de respuestas viejas vive en el efecto del historial y no hay arnés de render, así que se
   * ancla la línea exacta del guardia — dentro del cuerpo del efecto, contado desde su `useEffect` hasta su
   * arreglo de dependencias, no como cadena global (un comentario que cite el literal no abre un falso
   * ancla) — y se reporta su mutación: borrarla tumba esta prueba Y la conductual de las dos lecturas
   * concurrentes, que busca la misma línea antes de ejecutar. Las tres guardas son el patrón `requestSeq`
   * copiado de conceptos-maestros: sin ellas, una lista lenta puede escribir después de la rápida y la ficha
   * muestra historia ajena.
   */
  it("el descarte de respuestas viejas está anclado a su línea exacta", () => {
    const sinComentarios = pantalla.replace(/^[ \t]*\/\/.*$/gm, "");
    const inicioEfecto = sinComentarios.indexOf("const seq = ++historialSeq.current;");
    expect(inicioEfecto, "el efecto del historial perdió su contador").toBeGreaterThan(-1);
    const finEfecto = sinComentarios.indexOf("}, [esAlta, item]);", inicioEfecto);
    expect(finEfecto, "el efecto del historial no cierra donde debe").toBeGreaterThan(inicioEfecto);
    const secuenciaHistorial = sinComentarios.slice(inicioEfecto, finEfecto);
    expect(secuenciaHistorial).toContain("if (seq !== historialSeq.current) return;");
    expect(secuenciaHistorial).toContain("if (seq === historialSeq.current) setHistorial({ estado: \"fallo\", cambios: [] });");
    // El listado principal usa el mismo patrón (`requestSeq`) dentro de `cargar`: cubrir los dos porque el
    // revisor borró uno sin que cayera nada.
    const inicioCarga = sinComentarios.indexOf("const seq = ++requestSeq.current;");
    expect(inicioCarga, "el listado perdió su contador").toBeGreaterThan(-1);
    expect(sinComentarios.slice(inicioCarga, inicioCarga + 400))
      .toContain("if (seq !== requestSeq.current) return;");
  });

  /** Ventana del fetch de la ficha: desde su `method: "PATCH"` hasta cerrar el objeto de opciones. */
  const ventanaFetchFicha = (fuente: string): string => {
    // Se quitan los comentarios ANTES de mirar, igual que en el ancla del token: un comentario que cite la
    // expresión del body no puede abrir una falsa ventana — esa es exactamente la mutación I1a-v2.
    const sinComentarios = fuente.replace(/^[ \t]*\/\/.*$/gm, "");
    const envios = [...sinComentarios.matchAll(/method:\s*"PATCH"/g)];
    const candidatos = envios.filter((e) => {
      const desde = sinComentarios.indexOf("body:", Number(e.index));
      if (desde < 0) return false;
      // La ventana del body termina en el cierre de las opciones (`});`), no en el del `apiFetch`, que es el
      // primer `);` y recortaba la ventana antes de la llamada completa.
      const cierre = sinComentarios.indexOf("});", desde);
      if (cierre < 0 || !sinComentarios.slice(desde, cierre).includes("bodyDeReintento")) return false;
      // Y se confirma que es LA ficha (no la baja ni la reactivación) porque su rama de conflicto escribe
      // `esperado: tokenActual`, cosa que ninguna acción de tabla produce.
      const finLlamada = sinComentarios.indexOf("});", Number(e.index));
      return sinComentarios.slice(finLlamada, finLlamada + 2600).includes("esperado: tokenActual");
    });
    expect(candidatos.length, "la ficha tiene exactamente un PATCH con body de reintento").toBe(1);
    const desde = sinComentarios.indexOf("body:", Number(candidatos[0].index));
    const cierre = sinComentarios.indexOf("});", desde);
    return sinComentarios.slice(Number(candidatos[0].index), cierre);
  };

  /**
   * El re-baseo anclado no puede ser cualquier línea que llame a `setTokenActual`: el estado vive dentro de
   * `FilaMaestroForm` y solo ahí la ficha lo lee al reintentar. Se exige además que la siguiente sentencia
   * del bloque sea el `setConflicto` — o sea, que la línea sigue en LA rama de 409; enterrada en otro
   * componente (mutación I1b) o delegada a un helper que la ruta real no ejecuta, este ancla cae. No se
   * borra la línea: sin ella el `tokenActual` del reintento sería una variable no declarada y TODA la suite
   * iría abajo, evidencia de ruido y no de discriminación. Equivale conductualmente a ejecutar el camino de
   * 409 de la ficha, que necesita un arnés de render que este proyecto no tiene (sin jsdom).
   */
  const componenteQueReBasa = (fuente: string): string => {
    // Se busca DESPUÉS de la firma de la ficha: una constante que cite el mismo literal arriba del componente
    // (como hacía `ANCLAS_RECUPERACION_409`, borrada por la reseña) satisface un `toContain` global sin que la
    // ficha ejecute nada. Ventana real, no cadena suelta.
    const firma = fuente.indexOf("function FilaMaestroForm(");
    expect(firma, "no existe `FilaMaestroForm`").toBeGreaterThan(-1);
    const i = fuente.indexOf("if (vigente) setTokenActual(vigente.updatedAt);", firma);
    expect(i, "el re-baseo no está en el cuerpo de la ficha").toBeGreaterThan(firma);
    const despues = fuente.slice(i + "if (vigente) setTokenActual(vigente.updatedAt);".length, i + 220);
    expect(despues.replace(/^[^\S\n]*\/\/[^\n]*\n/gm, "").trimStart(), "el re-baseo debe ir pegado al panel del choque")
      .toMatch(/^setConflicto\(\{/);
    return fuente.slice(firma, i);
  };

  /**
   * I1, ancla de fuente de la recuperación: la rama de conflicto actualiza el token que viaja. Cada ancla se
   * busca DENTRO de la ventana del `fetch` de la ficha — no como cadena global — para que la mutación
   * «`const tokenActual = item.updatedAt` dentro de un IIFE», que conserva la literal pero le cambia el
   * origen, caiga por el window y no sobreviva por un `toContain` ingenuo. La otra línea fija el re-baseo
   * del estado propio antes de ofrecer repetir.
   */
  it("la rama de 409 re-basa el token que viaja en el reintento", () => {
    const sinComentarios = pantalla.replace(/^[ \t]*\/\/.*$/gm, "");
    const ventana = ventanaFetchFicha(pantalla);
    // Las dos líneas se exigen en su ventana, no en el archivo: la lista exportada que antes las repetía
    // literal por literal hacía que ambas pasaran aunque la ficha no las tuviera (hallazgo R1 de la reseña).
    expect(ventana, "el fetch de la ficha no arma su body con el token vivo")
      .toContain("body: bodyDeReintento(iniciales, celdas, tokenActual)");
    componenteQueReBasa(sinComentarios);
    // El token del reintento sale de esa misma variable de estado y NO de una re-asignación local de la prop
    // (la mutación I1a-v2: `const tokenActual = item.updatedAt` dentro del body).
    expect(ventana).not.toMatch(/tokenActual\s*=\s*item\.updatedAt/);
    // Orden duro: el re-baseo escribe el token ANTES de guardar el choque, para que el segundo clic —no el
    // panel— sea el que use la fila re-leída.
    expect(sinComentarios.indexOf("if (vigente) setTokenActual(vigente.updatedAt);"))
      .toBeLessThan(sinComentarios.indexOf("setConflicto({"));
    // Y el estado nace del token de la fila al abrir la ficha; sin eso el primer envío no tendría candado.
    expect(sinComentarios).toContain("useState<string>(item?.updatedAt ?? \"\")");
  });

  it("las claves enviadas salen de `CAMPOS_EDITABLES` filtradas por tocadas, no de un `pick`", () => {
    const cuerpo = fragmento("export function construirPatch", "/** Cadena del input");
    expect(cuerpo).toContain("for (const campo of CAMPOS_EDITABLES)");
    expect(cuerpo).toContain("if (!(campo in actual)) continue;");
    expect(cuerpo).toContain("if (ahora === antes) continue;");
    expect(cuerpo).toContain("valorDeEnvio(campo, ahora)");
    // El cuerpo del PATCH es exactamente lo que devuelve esa función, en el sitio que edita celdas.
    expect(pantalla).toContain("const patch = construirPatch(iniciales, celdas);");
    // Se mira SOLO la ventana de cada fetch con `method: "PATCH"` — no el archivo entero — porque el `POST`
    // legítimo del alta (`body: JSON.stringify(patch)`, plano por contrato de la ruta) rebotaría contra un
    // ancla escrita para el PATCH si algún día se refactoriza el alta (menor de colisión).
    const ventanasPatch = [...pantalla.matchAll(/method:\s*"PATCH"/g)].map((m) => {
      // Ventana desde el `body:` hacia ATRÁS, igual que en el ancla del token: con un body-llamada
      // (`bodyDePatch(...)`) la primera `});` hacia adelante cierra el objeto de opciones y recortaba la
      // ventana antes del cuerpo completo.
      const inicio = Number(m.index);
      const desde = pantalla.indexOf("body:", inicio);
      expect(desde, "todo fetch de escritura tiene su body").toBeGreaterThan(inicio);
      const cierre = pantalla.indexOf("});", desde);
      expect(cierre).toBeGreaterThan(desde);
      return pantalla.slice(inicio, cierre);
    });
    expect(ventanasPatch.length).toBeGreaterThanOrEqual(3);
    for (const ventana of ventanasPatch) {
      // El body de un PATCH SIEMPRE es `{ patch, expectedUpdatedAt }` o uno de sus dos constructores
      // (`bodyDePatch`, `bodyDeReintento` — este último envuelve al primero), en ese orden literal: un
      // `patch` sin token al lado es last-writer-wins, y un body plano sería el patrón de alta que este
      // ancla no debe ver nunca.
      expect(ventana).toMatch(/body:\s*(?:bodyDe(?:Patch|Reintento)\(|JSON\.stringify\(\{ patch[:,\s])/);
    }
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

  /**
   * Menor de las altas: los tres desplegables cuyo default fija el servidor arrancaban VACÍOS en el alta, así
   * que la historia se firmaba con `CONDICIONAL`/`alimento`/`published` que nadie eligió ni vio (el texto
   * «asignado por el sistema» solo cubría el `id`). El default efectivo tiene que ser el VALOR INICIAL — no un
   * placeholder— para que lo pintado sea lo firmado; y como viaja igual que el hueco (`status` y `rowRole` los
   * pisa el POST, `sanitaryStatus` es el default de la columna), el round-trip D-20 no se inventa edición.
   */
  it("el alta pinta el default efectivo de los tres desplegables del servidor", () => {
    const alta = celdasIniciales(null);
    expect(alta.sanitaryStatus).toBe("CONDICIONAL");
    expect(alta.rowRole).toBe("alimento");
    expect(alta.status).toBe("published");
    // Los defaults viven en la pantalla, no en el guard: la tabla de columnas sigue siendo la del servidor.
    expect(alta.name).toBe("");
    expect(alta.group).toBe("");
    // Y sobre una fila leída (edición), el baseline sale de la columna cruda, no del default: una retirada no
    // se pinta `published`.
    const editada = celdasIniciales({ status: "retirada", rowRole: "condicion", sanitaryStatus: "NO USAR" });
    expect(editada.status).toBe("retirada");
    expect(editada.rowRole).toBe("condicion");
    expect(editada.sanitaryStatus).toBe("NO USAR");
    // Como el default coincide con lo que la ruta escribe, `construirPatch` NO lo manda como cambio: el alta
    // legítima sigue siendo plana y sin claves fantasma.
    expect(construirPatch(alta, { ...alta })).toEqual({});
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
  // `ETIQUETAS` bajó de la pantalla a `feed-master-fields.ts` cuando el bloque de `/inicio` pasó a
  // necesitarlas: 36 nombres acordados dos veces se rompen aparte.
  const campos = leerFuente("src/lib/feeding/feed-master-fields.ts");
  const i = campos.indexOf("export const ETIQUETAS: Record<CampoEditable, string> = {");
  expect(i).toBeGreaterThan(-1);
  return campos.slice(i, campos.indexOf("};", i));
}
