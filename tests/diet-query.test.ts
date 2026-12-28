// tests/diet-query.test.ts
/**
 * Contrato del validador compartido de consulta de ración: la despensa viaja como códigos del maestro y se
 * rechaza en la frontera de entrada, no como fila fantasma dentro del motor (spec §2.4 y §7.1).
 */
import { describe, expect, it } from "vitest";
import { leerConsultaRacion, type ConsultaRacion } from "@/lib/feeding/diet-query";

const BASE = "especie=gallina&etapa=gallina_postura&precio=2800";
const params = (qs: string) => new URLSearchParams(qs);

function consulta(qs: string, idsDelMaestro?: ReadonlySet<string>): ConsultaRacion {
  const lectura = leerConsultaRacion(params(qs), { precioObligatorio: true, idsDelMaestro });
  if (!lectura.ok) throw new Error(`esperaba consulta válida: ${lectura.mensaje}`);
  return lectura.consulta;
}

function rechazo(qs: string, idsDelMaestro?: ReadonlySet<string>): string {
  const lectura = leerConsultaRacion(params(qs), { precioObligatorio: true, idsDelMaestro });
  if (lectura.ok) throw new Error("esperaba rechazo y llegó una consulta válida");
  return lectura.mensaje;
}

describe("leerConsultaRacion con despensa", () => {
  it("sin disponibles la consulta es la de siempre", () => {
    const c = consulta(BASE);
    expect(c.disponibles).toBeUndefined();
    expect(c.estacionales).toBeUndefined();
    expect(c.opciones ?? false).toBe(false);
  });

  it("normaliza la lista a mayúsculas y sin duplicados", () => {
    expect(consulta(`${BASE}&disponibles=ig-001,IG-002,ig-001`).disponibles).toEqual(["IG-001", "IG-002"]);
  });

  it("rechaza un token que no es un id del maestro, y lo nombra", () => {
    expect(rechazo(`${BASE}&disponibles=maiz,IG-002`)).toContain("maiz");
    expect(rechazo(`${BASE}&disponibles=maiz,IG-002`)).toContain("IG-###");
  });

  it("rechaza más de 40 marcadas", () => {
    const muchas = Array.from({ length: 41 }, (_, i) => `IG-${String(i + 1).padStart(3, "0")}`).join(",");
    expect(rechazo(`${BASE}&disponibles=${muchas}`)).toContain("40");
  });

  it("rechaza una id que no está en el conjunto del maestro, y la nombra", () => {
    const ids = new Set(["IG-001"]);
    expect(rechazo(`${BASE}&disponibles=IG-001,IG-999`, ids)).toContain("IG-999");
    expect(consulta(`${BASE}&disponibles=IG-001`, ids).disponibles).toEqual(["IG-001"]);
  });

  it("estacionales solo puede nombrar lo que ya está en la lista", () => {
    expect(rechazo(`${BASE}&disponibles=IG-001&estacionales=IG-002`)).toContain("IG-002");
    expect(rechazo(`${BASE}&estacionales=IG-002`)).toContain("IG-002");
    expect(consulta(`${BASE}&disponibles=IG-001,IG-002&estacionales=ig-002`).estacionales).toEqual(["IG-002"]);
  });

  it("opciones es el flag de siempre: solo «1» lo enciende", () => {
    expect(consulta(`${BASE}&opciones=1`).opciones).toBe(true);
    expect(consulta(`${BASE}&opciones=si`).opciones ?? false).toBe(false);
    expect(consulta(BASE).opciones ?? false).toBe(false);
  });
});
