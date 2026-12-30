// tests/diet-query.test.ts
/**
 * Contrato del validador compartido de consulta de ración: la despensa viaja como códigos del maestro y se
 * rechaza en la frontera de entrada, no como fila fantasma dentro del motor (spec §2.4 y §7.1).
 */
import { describe, expect, it } from "vitest";
import { leerConsultaRacion, levantarExclusiones, type ConsultaRacion } from "@/lib/feeding/diet-query";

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
    expect(c.precios).toBeUndefined();
    expect(c.excluidos).toBeUndefined();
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

/**
 * `precios` es el mapa de precio por alimento que el visitante escribe en «Mis alimentos». Viaja como texto
 * `IG-###:$` y se convierte en mapa acá, en la frontera, porque si un id mal formado llegara al motor la fila
 * simplemente no cambiaría de precio y la pantalla afirmaría un costo calculado con un número que nadie aplicó.
 */
describe("leerConsultaRacion con precios por alimento", () => {
  it("convierte la lista en mapa, normaliza el id y la primera entrada gana", () => {
    const c = consulta(`${BASE}&precios=ig-013:1900,IG-045:3500,IG-013:9999`);
    expect([...c.precios!.entries()]).toEqual([["IG-013", 1900], ["IG-045", 3500]]);
  });

  it("rechaza un token sin su precio y nombra el culpable", () => {
    expect(rechazo(`${BASE}&precios=IG-013,IG-045:3500`)).toContain("IG-013");
    expect(rechazo(`${BASE}&precios=maiz:1900`)).toContain("maiz:1900");
  });

  it("rechaza un precio fuera de rango y explica el piso de $1", () => {
    // El piso es el mismo de `finca`: $0 significa «sin precio registrado» para el motor, no «gratis».
    expect(rechazo(`${BASE}&precios=IG-013:0`)).toContain("IG-013:0");
    expect(rechazo(`${BASE}&precios=IG-013:100001`)).toContain("100.000");
  });

  it("rechaza más de 40 precios, igual que las marcadas", () => {
    const muchas = Array.from({ length: 41 }, (_, i) => `IG-${String(i + 1).padStart(3, "0")}:1000`).join(",");
    expect(rechazo(`${BASE}&precios=${muchas}`)).toContain("40");
  });

  it("rechaza un id que no está en el maestro", () => {
    const ids = new Set(["IG-001"]);
    expect(rechazo(`${BASE}&precios=IG-001:1900,IG-999:1900`, ids)).toContain("IG-999");
    expect(consulta(`${BASE}&precios=IG-001:1900`, ids).precios!.get("IG-001")).toBe(1900);
  });
});

/**
 * `excluidos` es la fila que el productor saca del pool («Quitar» en la mezcla). Acepta el código del maestro y,
 * solo dentro de la cuenta, la id del saco (`feed_inventory.id`), que es como el motor nombra a un ingrediente
 * de la finca que no está vinculado al catálogo. No exige que venga en `disponibles`: lo que se excluye suele
 * ser justo una fila que el catálogo escogió por su cuenta.
 */
describe("leerConsultaRacion con alimentos excluidos", () => {
  const UUID = "6f1a2b3c-4d5e-4f60-8a71-8293a4b5c6d7";

  it("acepta códigos del maestro y la id de un saco", () => {
    const ids = new Set(["IG-013", "IG-045"]);
    expect(consulta(`${BASE}&excluidos=ig-013,IG-045,IG-013`, ids).excluidos).toEqual(["IG-013", "IG-045"]);
    expect(consulta(`${BASE}&excluidos=${UUID}`).excluidos).toEqual([UUID]);
  });

  it("rechaza un nombre suelto y dice la forma esperada", () => {
    const malo = rechazo(`${BASE}&excluidos=maiz`);
    expect(malo).toContain("maiz");
    expect(malo).toContain("IG-###");
  });

  it("rechaza un código que no está en el maestro, pero deja pasar un saco", () => {
    const ids = new Set(["IG-013"]);
    expect(rechazo(`${BASE}&excluidos=IG-013,IG-999`, ids)).toContain("IG-999");
    expect(rechazo(`${BASE}&excluidos=IG-999`, ids)).toContain("IG-999");
    expect(consulta(`${BASE}&excluidos=IG-013`, ids).excluidos).toEqual(["IG-013"]);
  });

  it("rechaza más de 40 exclusiones", () => {
    const muchas = Array.from({ length: 41 }, (_, i) => `IG-${String(i + 1).padStart(3, "0")}`).join(",");
    expect(rechazo(`${BASE}&excluidos=${muchas}`)).toContain("40");
  });
});

/**
 * «Quitar» de la mezcla escribe la clave real de la fila en `excluidos`, y en la app esa clave es el `id` de un
 * saco de la bodega. Cuando el productor vuelve a marcar el alimento en «Mis alimentos», la pantalla tiene que
 * traducir esa clave a su clase para saber que ya lo quiere de nuevo —y la traducción solo existe en las tres
 * listas que el motor devuelve: la mezcla, los descartes y las filas que el LP no pudo usar—. Cruzarla solo con
 * `lineas` convierte la exclusión en perpetua: casilla marcada, alimento afuera, sin forma de revertirlo.
 */
describe("levantarExclusiones al cambiar la despensa", () => {
  const SACO = "6f1a2b3c-4d5e-4f60-8a71-8293a4b5c6d7";
  const SACO_MAIZ = "1a2b3c4d-5e6f-4071-8293-a4b5c6d7e8f9";

  it("levanta la exclusión escrita con el código del maestro cuando se vuelve a marcar", () => {
    expect(levantarExclusiones({ excluidos: ["IG-013", "IG-045"], marcados: ["IG-013"] })).toEqual(["IG-045"]);
  });

  it("levanta la fila de bodega aunque ya no esté en la mezcla: vive en `descartes`", () => {
    // Así llega la respuesta después de un «Quitar»: la fila salió de `lineas` y quedó nombrada en `descartes`.
    const r = levantarExclusiones({
      excluidos: [SACO],
      marcados: ["IG-057"],
      lineas: [{ ig: "IG-013", clase: "IG-013" }],
      descartes: [{ ig: SACO, clase: "IG-057" }],
    });
    expect(r).toEqual([]);
  });

  it("también levanta la fila que el LP dejó fuera, nombrada solo en `excluidas`", () => {
    const r = levantarExclusiones({
      excluidos: [SACO],
      marcados: ["IG-057"],
      lineas: [],
      excluidas: [{ ig: SACO, clase: "IG-057" }],
    });
    expect(r).toEqual([]);
  });

  it("deja las exclusiones de lo que sigue desmarcado, saco por saco", () => {
    // Dos sacos de la misma clase: quitar uno no puede levantar el otro, y desmarcar la clase no levanta nada.
    const r = levantarExclusiones({
      excluidos: [SACO, SACO_MAIZ],
      marcados: ["IG-013"],
      descartes: [{ ig: SACO, clase: "IG-057" }, { ig: SACO_MAIZ, clase: "IG-057" }],
    });
    expect(r).toEqual([SACO, SACO_MAIZ]);
  });

  it("una fila sin clase no se levanta sola: no hay código que el productor haya podido marcar", () => {
    const r = levantarExclusiones({
      excluidos: [SACO],
      marcados: ["IG-057"],
      descartes: [{ ig: SACO, clase: null }],
    });
    expect(r).toEqual([SACO]);
  });

  it("sin rastro en la respuesta, la exclusión se queda donde está", () => {
    // Conservador por diseño: inventar una clase para un saco desconocido sería meter un alimento que nadie pidió.
    expect(levantarExclusiones({ excluidos: [SACO], marcados: ["IG-057"], descartes: [] })).toEqual([SACO]);
  });

  it("no levanta una exclusión de clase sin la clase en `marcados`, aunque el saco esté nombrado", () => {
    const r = levantarExclusiones({ excluidos: [SACO], marcados: [], descartes: [{ ig: SACO, clase: "IG-057" }] });
    expect(r).toEqual([SACO]);
  });
});
