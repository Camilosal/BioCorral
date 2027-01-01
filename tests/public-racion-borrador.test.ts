// tests/public-racion-borrador.test.ts
/**
 * Contrato del borrador anónimo: el visitante sin cuenta guarda su mezcla y se lleva un enlace.
 *
 * Lo que se prueba acá es lo que no se puede ver desde la pantalla: que el enlace no puede mentir —el servidor
 * recalcula y guarda su propio resultado, no el JSON que llegó en el cuerpo—, que de la visita no queda la IP
 * cruda sino su hash, que el límite es por IP y no global (una oficina entera no puede quedar bloqueada por el
 * que guardó cinco), y que `src/proxy.ts` efectivamente deja pasar las dos rutas: el contrato llama a los
 * handlers a mano y no vería un 401 del proxy, así que ese alta se afirma aparte.
 */
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq, gte, sql } from "drizzle-orm";
import { NextRequest } from "next/server";
import { db, pool } from "@/db";
import { runPendingMigrations } from "@/db/migrate-prod";
import { publicRationDrafts } from "@/db/schema";
import { proxy } from "@/proxy";
import { resetRateLimits } from "@/lib/rate-limit";
import { hashExportToken } from "@/lib/export/auth";
import { POST } from "@/app/api/public/racion/guardar/route";
import { GET as GET_TOKEN } from "@/app/api/public/racion/guardar/[token]/route";

/** `IG-015` es maíz amarillo seco (publicado, `TABLA`): entra en cualquier plato de postura, así que el precio
 *  declarado por fila tiene dónde verse. La cadena va URL-encoded porque el separador de pares es `:`. */
const CONSULTA = "especie=gallina&etapa=gallina_postura&gramos=118&precio=2500&precios=IG-015%3A400";

/** Desde que corre esta tanda: es la llave con la que se limpia lo que se sembró, sin tocar filas ajenas. */
let desde = new Date();

async function crear(o: {
  consulta?: string; ip?: string; enforce?: boolean; cuerpo?: Record<string, unknown>;
} = {}) {
  const res = await POST(new NextRequest("http://localhost/api/public/racion/guardar", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      // En test `getClientIp` lee `x-test-client-ip`; `x-forwarded-for` solo vale fuera de test y acá colapsaría
      // todas las IPs en 127.0.0.1, con lo que el límite por IP quedaría sin probar.
      "x-test-client-ip": o.ip ?? "1.2.3.4",
      ...(o.enforce ? { "x-enforce-rate-limit": "1" } : {}),
    },
    body: JSON.stringify({ consulta: o.consulta ?? CONSULTA, nombre: "Mi mezcla", ...o.cuerpo }),
  }));
  return { status: res.status, json: await res.json().catch(() => null) };
}

/** Lectura por prefijo: es la columna indexada que la pantalla de soporte usaría, no el hash. */
async function filaDe(token: string) {
  const filas = await db.select().from(publicRationDrafts).where(eq(publicRationDrafts.tokenPrefix, token.slice(0, 12)));
  return filas[0];
}

async function leer(token: string) {
  const res = await GET_TOKEN(new NextRequest(`http://localhost/api/public/racion/guardar/${token || "noexiste"}`),
    { params: Promise.resolve({ token }) });
  return { status: res.status, json: await res.json().catch(() => null) };
}

beforeAll(async () => {
  desde = new Date();
  await runPendingMigrations(pool);
}, 240_000);

beforeEach(() => resetRateLimits("public-racion-draft"));

afterAll(async () => {
  await db.delete(publicRationDrafts).where(gte(publicRationDrafts.createdAt, desde));
});

describe("borrador anónimo", () => {
  it("crea un enlace de 32 caracteres y no guarda el token: guarda su hash", async () => {
    const { status, json } = await crear();
    expect(status, JSON.stringify(json)).toBe(200);
    expect(json.token).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(json.enlace).toBe(`/formulador?borrador=${json.token}`);
    expect(json.expiraEn).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    const fila = await filaDe(json.token);
    expect(fila, "el prefijo de 12 no encuentra la fila").toBeTruthy();
    expect(fila.tokenHash).toHaveLength(64);
    expect(fila.tokenHash).toBe(hashExportToken(json.token));
    expect(fila.tokenHash).not.toBe(json.token);
    expect(fila.consulta).toBe(CONSULTA);                    // la cadena, no un objeto aplanado
    expect(fila.claimedFarmId).toBeNull();
    expect(fila.expiresAt.getTime()).toBeGreaterThan(Date.now() + 89 * 86_400_000);
  });

  it("de la visita queda el hash de la IP, nunca la IP cruda", async () => {
    const { json } = await crear({ ip: "203.0.113.7" });
    const fila = await filaDe(json.token);
    expect(fila.ipHash).toHaveLength(64);
    expect(fila.ipHash).not.toContain("203.0.113.7");
    expect(fila.ipHash).toBe(hashExportToken("203.0.113.7"));
  });

  it("ignora el resultado que manda el cliente y persiste el suyo, con el precio declarado por fila", async () => {
    const { status, json } = await crear({ cuerpo: { resultado: { costo: { kilo: 1e9, animalDia: 1e9 } }, consulta: CONSULTA } });
    expect(status).toBe(200);
    const fila = await filaDe(json.token);
    expect(JSON.stringify(fila.resultado)).not.toContain("1000000000");
    // El precio por fila sobrevive la cadena: es la razón de guardar texto y no un objeto serializado.
    const maiz = (fila.resultado as { mezcla?: { id: string; precioKgAplicado: number }[] }).mezcla
      ?.find((m) => m.id === "IG-015");
    expect(maiz?.precioKgAplicado).toBe(400);
  });

  it("el GET devuelve la misma cadena y el mapa de precios reconstruye", async () => {
    const { json } = await crear();
    const r = await leer(json.token);
    expect(r.status).toBe(200);
    expect(r.json.consulta).toBe(CONSULTA);
    expect(new URLSearchParams(r.json.consulta).get("precios")).toBe("IG-015:400");
    expect(r.json.nombre).toBe("Mi mezcla");
    expect(r.json.reclamada).toBe(false);

    // Reclamada: el enlace ya sirvió para crear la cuenta y su dieta; la pantalla lo dice, no lo esconde.
    await db.update(publicRationDrafts).set({ claimedFarmId: sql`gen_random_uuid()` })
      .where(eq(publicRationDrafts.tokenHash, hashExportToken(json.token)));
    expect((await leer(json.token)).json.reclamada).toBe(true);
  });

  it("quinta creación por IP pasa y sexta no; otra IP sigue libre", async () => {
    for (let i = 0; i < 5; i++) {
      const r = await crear({ ip: "9.9.9.9", enforce: true });
      expect(r.status, `creación ${i + 1}`).toBe(200);
    }
    const sexta = await crear({ ip: "9.9.9.9", enforce: true });
    expect(sexta.status).toBe(429);
    expect(sexta.json.code).toBe("RATE_LIMITED");
    expect((await crear({ ip: "9.9.9.8", enforce: true })).status).toBe(200);   // el límite es por IP, no global
  });

  it("token caducado: 410; inexistente o malformado: 404 con el mismo cuerpo", async () => {
    const { json } = await crear({ ip: "1.2.3.7" });
    await db.update(publicRationDrafts).set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(publicRationDrafts.tokenPrefix, json.token.slice(0, 12)));

    const viejo = await leer(json.token);
    const fantasma = await leer("noexiste");
    expect(viejo.status).toBe(410);
    expect(fantasma.status).toBe(404);
    expect(fantasma.json).toEqual(viejo.json);        // cuerpo igual: uno distinto sería un oráculo de enumeración
  });

  it("token de formato válido pero jamás creado: 404 con el mismo cuerpo que uno malformado", async () => {
    // El filtro de formato vive antes de tocar la tabla. Si un token imposible respondiera distinto de uno
    // verosímil pero inexistente, la diferencia serviría para enumerar enlaces vivos sin credencial.
    const fantasma = randomBytes(24).toString("base64url");
    expect(fantasma).toMatch(/^[A-Za-z0-9_-]{32}$/);
    const vivo = await leer(fantasma);
    const roto = await leer("noexiste");
    expect(vivo.status).toBe(404);
    expect(vivo.json).toEqual(roto.json);
  });

  it("rechaza la consulta sin precio, la ilegible y la larga; recorta el nombre", async () => {
    const sinPrecio = await crear({ consulta: "especie=gallina&etapa=gallina_postura&gramos=118" });
    expect(sinPrecio.status).toBe(400);
    expect(sinPrecio.json.error).toContain("precio");

    const ilegible = await crear({ consulta: "especie=dinosaurio" });
    expect(ilegible.status).toBe(400);

    expect((await crear({ consulta: "" })).status).toBe(400);
    expect((await crear({ consulta: "x=1".repeat(1500) })).status).toBe(400);
    expect((await crear({ cuerpo: { nombre: null } })).status).toBe(200);

    const largo = await crear({ ip: "1.2.3.9", cuerpo: { nombre: "M".repeat(300) } });
    expect(largo.status).toBe(200);
    expect((await filaDe(largo.json.token)).nombre).toHaveLength(120);   // el check de la tabla no debe tronar
  });

  it("el proxy deja pasar las dos rutas del borrador y sigue cortando la app", async () => {
    const creado = await proxy(new NextRequest("http://localhost/api/public/racion/guardar", { method: "POST" }));
    expect(creado.headers.get("x-middleware-next"), "falta el alta en PUBLIC_EXACT").toBe("1");

    const leido = await proxy(new NextRequest("http://localhost/api/public/racion/guardar/abcdef"));
    expect(leido.headers.get("x-middleware-next"), "falta el alta en PUBLIC_PREFIXES").toBe("1");

    // Y no se abrió de más: la hermana de la app sigue pidiendo sesión.
    expect((await proxy(new NextRequest("http://localhost/api/formulador/dietas"))).status).toBe(401);
  });
});
