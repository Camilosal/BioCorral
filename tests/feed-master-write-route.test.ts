// tests/feed-master-write-route.test.ts
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { sql } from "drizzle-orm";
import { controlDb } from "@/db/control";
import { runPendingMigrations } from "@/db/migrate-prod";
import { pool } from "@/db";
import { getSessionUser } from "@/lib/auth";
import { DEFAULT_FARM_ID } from "@/db/tenant-context";
import { getApiPermission, hasApiPermission } from "@/lib/api-rbac";
import { CAMPOS_EDITABLES, LIMITE_TEXTO, OBLIGATORIAS, VOCABULARIOS, guardarMaestro,
  validarEnvioMaestro } from "@/lib/feeding/feed-master-editable";
import { invalidateFeedMasterCache } from "@/lib/feeding/feed-master-repository";
import { GET as maestroGet, POST as maestroPost } from "@/app/api/superadmin/maestro-alimentos/route";

const IG_TEST = "IG-950";
const igNumeros = async () =>
  (await controlDb.execute(sql.raw(
    `SELECT max(substr(id, 4)::int) AS n FROM feed_master_items WHERE id ~ '^IG-[0-9]{3}$'`,
  ))) as unknown as { rows: Array<{ n: number }> };

async function post(body: unknown) {
  const res = await maestroPost(new NextRequest("http://localhost:3000/api/superadmin/maestro-alimentos", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }));
  return { status: res.status, json: await res.json() };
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

beforeAll(async () => {
  await runPendingMigrations(pool);
  await controlDb.execute(sql.raw(`DELETE FROM feed_master_edits WHERE master_id = '${IG_TEST}'`));
  await controlDb.execute(sql.raw(`DELETE FROM feed_master_items WHERE id = '${IG_TEST}'`));
  invalidateFeedMasterCache();
});

afterAll(async () => {
  await controlDb.execute(sql.raw(`DELETE FROM feed_master_edits WHERE master_id = '${IG_TEST}'`));
  await controlDb.execute(sql.raw(`DELETE FROM feed_master_items WHERE id = '${IG_TEST}'`));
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
    const antes = await conteoMaestro();
    const saturada = await post({ name: "Prueba", group: "Pruebas" });
    registrarAlta(saturada.json);
    expect(saturada.status).toBe(409);
    expect(saturada.json.error).toContain("IG-999");
    expect(await conteoMaestro(), "la alta agotada no escribe").toBe(antes);
    await controlDb.execute(sql.raw(`DELETE FROM feed_master_items WHERE id = 'IG-999'`));
  });

  it("las columnas que la interfaz enlaza rechazan esquemas imposibles", async () => {
    // `image_url`/`source_url` son texto sin límite y hoy solo llegan a un `<img src>`, donde un
    // `javascript:` no se ejecuta; se acotan igualmente porque el maestro se comparte con todas las granjas
    // y cualquier `<a href>` futuro sí lo ejecutaría.
    const antes = await conteoMaestro();
    const script = await post({ name: "Prueba", group: "Pruebas", imageUrl: "javascript:alert(1)" });
    registrarAlta(script.json);
    expect(script.status).toBe(400);
    expect(script.json.errores.imageUrl).toContain("https://");
    const datos = await post({ name: "Prueba", group: "Pruebas", sourceUrl: "data:text/html,<script>" });
    registrarAlta(datos.json);
    expect(datos.status).toBe(400);
    expect(await conteoMaestro(), "una URL rechazada no escribe").toBe(antes);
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
