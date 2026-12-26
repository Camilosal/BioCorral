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
import { guardarMaestro } from "@/lib/feeding/feed-master-editable";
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

// La alta escribe una fila real en el maestro y `tests/feed-composition-provenance.test.ts` cuenta 126:
// sin recoger el id asignado, el afterAll dejaría una fila huérfana que rompe la suite completa.
let idCreado: string | null = null;

beforeAll(async () => {
  await runPendingMigrations(pool);
  await controlDb.execute(sql.raw(`DELETE FROM feed_master_edits WHERE master_id = '${IG_TEST}'`));
  await controlDb.execute(sql.raw(`DELETE FROM feed_master_items WHERE id = '${IG_TEST}'`));
  invalidateFeedMasterCache();
});

afterAll(async () => {
  await controlDb.execute(sql.raw(`DELETE FROM feed_master_edits WHERE master_id = '${IG_TEST}'`));
  await controlDb.execute(sql.raw(`DELETE FROM feed_master_items WHERE id = '${IG_TEST}'`));
  if (idCreado) {
    await controlDb.execute(sql.raw(`DELETE FROM feed_master_edits WHERE master_id = '${idCreado}'`));
    await controlDb.execute(sql.raw(`DELETE FROM feed_master_items WHERE id = '${idCreado}'`));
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
    // Se anota antes de aseverar: si la aserción cae, la fila creada igual debe desaparecer del maestro.
    if (json?.item?.id) idCreado = String(json.item.id);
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
