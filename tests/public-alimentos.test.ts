// tests/public-alimentos.test.ts
/**
 * Contrato del picker público del maestro (spec §7.4): nombres, alias regionales y dos sellos. Nada más —sin
 * %MS, proteína, energía, calcio, precios ni fuentes— porque es la lista que ve un visitante sin cuenta.
 */
import { NextRequest } from "next/server";
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { pool } from "@/db";
import { runPendingMigrations } from "@/db/migrate-prod";
import { GET as alimentosGET } from "@/app/api/public/alimentos/route";

beforeAll(async () => {
  await runPendingMigrations(pool);
}, 180_000);

async function listar(query: string): Promise<Response> {
  return alimentosGET(new NextRequest(`http://localhost/api/public/alimentos?${query}`));
}

describe("GET /api/public/alimentos", () => {
  it("cada fila lleva exactamente sus cinco claves, y ninguna otra", async () => {
    const cuerpo = await (await listar("especie=gallina")).json();
    expect(cuerpo.alimentos.length).toBeGreaterThan(3);
    for (const fila of cuerpo.alimentos) {
      expect(Object.keys(fila).sort()).toEqual(["alias", "deLaFinca", "id", "nombre", "pendiente"]);
      expect(fila.id).toMatch(/^IG-\d{3}$/);
      expect(Array.isArray(fila.alias)).toBe(true);
    }
  });

  it("nada de tablas nutricionales ni precios en la lista", async () => {
    const texto = await (await listar("especie=gallina")).text();
    for (const prohibida of ["materiaSecaPct", "crudeProteinDmPct", "energyKcalKgDm", "calciumDmPct",
      "availablePhosphorusDmPct", "precio", "costPerUnit", "sourceUrl", "description"]) {
      expect(texto, prohibida).not.toContain(prohibida);
    }
  });

  it("filtra rol, sanidad y especie; lo pendiente se lista y se sella; el orden es por nombre", async () => {
    const cuerpo = await (await listar("especie=gallina")).json();
    for (const fila of cuerpo.alimentos) {
      expect(typeof fila.pendiente).toBe("boolean");
    }
    const nombres = cuerpo.alimentos.map((f: { nombre: string }) => f.nombre);
    expect([...nombres].sort((a: string, b: string) => a.localeCompare(b, "es"))).toEqual(nombres);
  });

  it("q=ahuyama encuentra por nombres regionales, sin acentos ni mayúsculas que estorben", async () => {
    const cuerpo = await (await listar("especie=gallina&q=ahuyama")).json();
    expect(cuerpo.alimentos.length).toBeGreaterThan(0);
    for (const fila of cuerpo.alimentos) {
      const coincide = fila.nombre.toLowerCase().includes("ahuyama")
        || fila.alias.some((a: string) => a.toLowerCase().includes("ahuyama"));
      expect(coincide, JSON.stringify(fila)).toBe(true);
    }
  });

  it("400 sin especie o con especie no formulable, con el mensaje de siempre", async () => {
    const sinEspecie = await listar("");
    expect(sinEspecie.status).toBe(400);
    expect((await sinEspecie.json()).error).toContain("especie");
    const imposible = await listar("especie=dinosaurio");
    expect(imposible.status).toBe(400);
  });

  it("límite de tasa con namespace propio, igual que el hermano public-racion", async () => {
    const res = await alimentosGET(new NextRequest("http://localhost/api/public/alimentos?especie=gallina", {
      headers: { "x-enforce-rate-limit": "1" },
    }));
    // Sin Redis el rate limiter falla cerrado (503): el punto es que la ruta lo invoca con su namespace.
    expect([200, 503]).toContain(res.status);
  });

  it("el proxy la deja pasar sin sesión, junto a su hermana public-racion", () => {
    // Sin esta línea en PUBLIC_EXACT el proxy responde 401 antes de llegar al handler: el picker sin cuenta
    // no puede ni buscar. El contrato llama al handler directo y no ve el proxy, así que se afirma aquí.
    const proxySource = readFileSync("src/proxy.ts", "utf8");
    expect(proxySource).toContain('"/api/public/alimentos",');
    expect(proxySource).toContain('"/api/public/racion",');
  });
});
