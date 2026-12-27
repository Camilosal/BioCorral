// tests/public-racion-tool.test.ts
/**
 * Contrato de la calculadora de raciones pública (el gancho sin sesión).
 *
 * Lo que tiene que quedar probado no es que la mezcla salga —eso lo fija `tests/diet-calculator.test.ts`— sino
 * qué viaja y desde dónde: que el núcleo público no lee bodega ni `app_settings` (por eso el costo es
 * proporcional al precio declarado, no una cifra mixta), que el DTO no trae ni una concentración nutricional,
 * y que `src/proxy.ts` deja pasar la ruta sin cookie de sesión mientras la de la app sigue bloqueada.
 */
import { NextRequest } from "next/server";
import { beforeAll, describe, expect, it } from "vitest";
import { pool } from "@/db";
import { runPendingMigrations } from "@/db/migrate-prod";
import { proxy } from "@/proxy";
import { calcularRacionPublica } from "@/lib/feeding/public-ration";
import { calcularRacion } from "@/lib/feeding/diet-calculator";
import { GET as racionPublicaGET } from "@/app/api/public/racion/route";

const Q_BASE = "especie=gallina&etapa=gallina_postura";

beforeAll(async () => {
  await runPendingMigrations(pool);
}, 180_000);

async function consultar(query: string): Promise<Response> {
  return racionPublicaGET(new NextRequest(`http://localhost/api/public/racion?${query}`));
}

describe("el núcleo público formula sin tocar la granja", () => {
  it("llega a «optimada» con el maestro curado y el precio del visitante", async () => {
    const r = await calcularRacionPublica({ especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800 });
    expect(r.estado, `motivo: ${r.motivo ?? "—"}`).toBe("optimada");
    expect(r.mezcla.length).toBeGreaterThan(1);
    expect(r.mezcla.reduce((s, l) => s + l.participacionTalCualPct, 0)).toBeCloseTo(100, 4);
    expect(r.mezcla.reduce((s, l) => s + l.gramosPorAnimalDia, 0)).toBeCloseTo(r.consumoDiarioGTalCual, 3);
    expect(r.costo!.bulto40).toBeGreaterThan(0);
    expect(r.costo!.animalDia).toBeGreaterThan(0);
    // Las dos cifras salen del mismo precio por kilo: 40 kg de bulto ÷ la ración diaria expresada en gramos.
    expect(r.costo!.bulto40 / r.costo!.animalDia).toBeCloseTo((40 * 1000) / r.consumoDiarioGTalCual, 6);
  });

  it("el costo escala exactamente con el precio declarado: ninguna mezcla salió de una bodega", async () => {
    // Con `feed_inventory` en el camino, dos filas de CI tienen precio real y la razón ya no sería 2.
    const barato = await calcularRacionPublica({ especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 1000 });
    const caro = await calcularRacionPublica({ especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2000 });
    expect(caro.mezcla).toEqual(barato.mezcla);
    expect(caro.costo!.bulto40 / barato.costo!.bulto40).toBeCloseTo(2, 9);
    expect(caro.costo!.animalDia / barato.costo!.animalDia).toBeCloseTo(2, 9);
  });

  it("declara el supuesto del precio único, para que la mezcla no se lea como precio de tu región", async () => {
    const r = await calcularRacionPublica({ especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800 });
    const supuestos = r.supuestos.join(" ");
    expect(supuestos).toContain("precio único");
    expect(supuestos).toContain("2800");
    expect(supuestos).toContain("no una cifra de compra");
  });

  it("con `fuentes` inyectadas la bodega no participa y la etapa sigue siendo la del libro", async () => {
    const inyectada = await calcularRacion({
      especie: "gallina", stageKey: "gallina_postura", sinReferencia: true, precioReferenciaKg: 2800,
      fuentes: { precios: {}, valoresConfirmados: {} },
    });
    // En CI dos filas candidatas sí tienen precio de bodega; si la inyección no llegara, este número sería 2.
    expect(inyectada.filasConPrecioDeBodega).toBe(0);
    expect(inyectada.etapa?.source).not.toBe("Configuración de la granja");
    const leida = await calcularRacion({ especie: "gallina", stageKey: "gallina_postura", sinReferencia: true });
    expect(leida.filasConPrecioDeBodega).toBeGreaterThan(0);
  });
});

describe("qué viaja en el resultado público", () => {
  it("cada fila de la mezcla tiene nombre, porcentaje y gramos: ni ig ni nutrientes", async () => {
    const r = await calcularRacionPublica({ especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800 });
    expect(Object.keys(r.mezcla[0]).sort()).toEqual(["gramosPorAnimalDia", "nombre", "participacionTalCualPct"]);
    const payload = JSON.stringify(r);
    // La tabla nutricional es lo que se queda del lado de la cuenta: ninguna de estas claves puede aparecer.
    for (const prohibida of [
      '"ig":', "IG-", '"perfil":', '"restricciones":', '"descartes":', '"excluidas":',
      '"proteinaDmPct":', '"energiaKcalKgDm":', '"calcioDmPct":', '"fosforoDisponibleDmPct":',
      '"lisinaDmPct":', '"metCistinaDmPct":', '"fibraDmPct":', '"materiaSecaPct":',
      '"costoKgMateriaSeca":', '"filasConPrecioDeBodega":', '"conversion":', '"kiloRacion":',
    ]) {
      expect(payload, `el payload público expone ${prohibida}`).not.toContain(prohibida);
    }
  });

  it("solo afirma un costo si la mezcla existe", async () => {
    const r = await calcularRacionPublica({ especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800 });
    // Invariante del mapeo: `costo` se deriva de `perfil`, así que ausencia de mezcla nunca puede dejar un precio.
    expect(r.costo === null).toBe(r.estado !== "optimada");
    expect(["optimada", "infeasible", "sin_candidatos"]).toContain(r.estado);
  });
});

describe("GET /api/public/racion", () => {
  it("responde sin cookie de sesión y sin guardar nada", async () => {
    const res = await consultar(`${Q_BASE}&gramos=125&precio=2800`);
    expect(res.status, await res.clone().text()).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const cuerpo = await res.json();
    expect(cuerpo.costo.bulto40).toBeGreaterThan(0);
    expect(cuerpo.mezcla.length).toBeGreaterThan(1);
  });

  it("rechaza una especie que no es formulable", async () => {
    const res = await consultar("especie=iguana&precio=2800");
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain("iguana");
  });

  it("nombre las etapas válidas cuando la etapa no existe para la especie", async () => {
    const res = await consultar("especie=gallina&etapa=pollo_engorde&precio=2800");
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain("gallina_postura");
  });

  it("exige el precio declarado: sin él no hay costo que afirmar", async () => {
    const res = await consultar(Q_BASE);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain("precio");
  });

  it("rechaza un precio fuera de rango y unos gramos que no son número", async () => {
    expect((await consultar(`${Q_BASE}&precio=9999999`)).status).toBe(400);
    expect((await consultar(`${Q_BASE}&precio=2800&gramos=abc`)).status).toBe(400);
  });
});

describe("el proxy deja pasar la calculadora pública", () => {
  it("sin sesión: la ruta pública continúa y la de la app responde 401", async () => {
    const publica = await proxy(new NextRequest("http://localhost/api/public/racion?especie=gallina&precio=2800"));
    expect(publica.headers.get("x-middleware-next")).toBe("1");

    const privada = await proxy(new NextRequest("http://localhost/api/formulador/dieta?especie=gallina"));
    expect(privada.status).toBe(401);
  });
});
