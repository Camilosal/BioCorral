/**
 * Contrato del vehículo de tandas de PERFIL (`TANDAS.concentrados`, oleada 28-dic-2026).
 *
 * Por qué es un vehículo aparte y no más filas de `energia`: la tanda de energía escribe UNA celda por fila y
 * por eso su `FilaCurada` tenía un solo `fuente`, una sola cláusula y un solo rango. Un perfil comercial
 * escribe cinco celdas que salen de documentos distintos, cada una con su cita y su calidad. Si se forzara en
 * la forma vieja, la última celda pisaría la fuente de la primera — y `fuenteCubre` exige que la fuente nombre
 * ESA columna, así que el daño sería invisible en la pantalla y visible en la auditoría.
 *
 * Dos capas, como en la prueba de energía:
 * - La generalización de `fusionarVeredicto` y `armarPatch`: si fusionar solo sabe de `EM:`, escribir `PB:`
 *   duplica la cláusula en vez de reemplazar el `no_generalizable`, que es exactamente el texto que la ficha
 *   pinta como razón del hueco.
 * - `validarFilaPerfil`: la regla de confianza (tier → cantidad de citas) vive en código, no en la buena
 *   voluntad de quien escribe la tanda. Un `TÍPICO MULTI-FUENTE` con una sola cita es la afirmación que este
 *   incremento promete no volver a hacer.
 */
import { describe, expect, it } from "vitest";
import { CAMPOS_EDITABLES, CELDA_NUTRICIONAL, CLAVE_DE_FUENTE } from "@/lib/feeding/feed-master-fields";
import { validarEnvioMaestro } from "@/lib/feeding/feed-master-editable";
import {
  armarPatch, CALIDADES_PERFIL, fusionarVeredicto, PREFIJO_DE_CLAUSULA, validarFilaPerfil,
  type CampoCelda, type FilaParaPatch, type FilaPerfil,
} from "@/lib/feeding/feed-master-curation-batches";

const SESION = "2026-12-28";
const CITA_HYLINE = "hyline.com/resources/hyline-brown-ps.pdf: tabla 4 'Nutrient, As fed, galls. 18-79 sem.'";
const CITA_NRC = "nrc.nationalacademies.org/4756 (NRC 1994, table 6, Gallinas ponedoras)";

/** Los diez campos con el `no_generalizable` que hace la fila inutilizable (forma real medida en CI). */
const VEREDICTO_INICIAL = [
  "MS: no_generalizable (composición de fabricante, confirmar etiqueta del lote)",
  "PB: no_generalizable", "EM: no_generalizable", "Ca: no_generalizable", "P total: no_generalizable",
  "P disp: no_generalizable", "Lis: no_generalizable", "Met+Cys: no_generalizable",
  "Grasa: no_generalizable", "Fibra: no_generalizable",
].join("; ");

/** Fila con la forma que `armarPatch` lee y que el guard acepta como `filaActual`. */
interface FilaBase extends FilaParaPatch {
  id: string;
  name: string;
  sourceUrl: string | null;
  evidenceQuality: string;
  compositionReviewedAt: string | null;
}

function filaVirginial(extra: Partial<FilaBase> = {}): FilaBase {
  return { id: "IG-001", name: "Concentrado comercial de ponedoras", fieldVerdict: VEREDICTO_INICIAL,
    publishedRange: "", sourceUrl: null, fieldSources: null, evidenceQuality: "ETIQUETA PENDIENTE",
    compositionReviewedAt: null, ...extra };
}

/** Perfil legítimo: cuatro celdas, dos de ellas corroboradas por dos documentos. */
function perfilLegitimo(): FilaPerfil {
  return {
    ig: "IG-001", nombre: "Concentrado comercial de ponedoras",
    url: "https://hyline.com/resources/hyline-brown-ps.pdf",
    calidad: "TÍPICO MULTI-FUENTE", sesion: SESION,
    celdas: {
      dryMatterPct: { valor: 88.5, fuente: `${CITA_HYLINE} + ${CITA_NRC}`,
        clause: "MS: típico multi-fuente (88,5 % tal cual, extremo medio de 86-90 %; es el promedio de la "
          + "categoría, no el análisis del saco)", rango: "MS 86-90 % (dos guías de manejo)" },
      crudeProteinDmPct: { valor: 16.5, fuente: `${CITA_HYLINE} + ${CITA_NRC}`,
        clause: "PB: típico multi-fuente (16,5 % MS; intervalo publicado 15,0-18,0)", rango: "PB 15,0-18,0 % MS" },
      energyKcalKgDm: { valor: 2750, fuente: "hyline.com/resources/hyline-brown-ps.pdf: 'ME 2750 kcal/kg' (AMEn aviar)",
        clause: "EM: etiqueta de fabricante (2750 kcal/kg MS, base AMEn declarada por la guía)" },
      calciumDmPct: { valor: 3.6, fuente: "hyline.com/resources/hyline-brown-ps.pdf: 'Calcium 3,60 %'",
        clause: "Ca: etiqueta de fabricante (3,6 % MS, extremo bajo del rango 3,6-4,2 declarado)" },
    },
  };
}

describe("fusionarVeredicto nombra cualquier campo, no solo la energía", () => {
  it("reemplaza la cláusula del campo que llega y deja las otras nueve en su orden", () => {
    const fusionado = fusionarVeredicto(VEREDICTO_INICIAL, "PB: típico multi-fuente (16,5 % MS)");
    expect(fusionado).toBe(
      VEREDICTO_INICIAL.replace("PB: no_generalizable", "PB: típico multi-fuente (16,5 % MS)"),
    );
  });

  it("reemplaza los diez prefijos que usa el maestro, con espacios y signos dentro", () => {
    for (const prefijo of ["MS", "PB", "EM", "Ca", "P total", "P disp", "Lis", "Met+Cys", "Grasa", "Fibra"]) {
      const nuevo = `${prefijo}: tabla (22,0)`;
      const fusionado = fusionarVeredicto(VEREDICTO_INICIAL, nuevo);
      expect(fusionado, `el prefijo ${prefijo} no se reemplaza, se duplica`).toContain(nuevo);
      expect(fusionado.match(new RegExp(`${prefijo.replace("+", "\\+")}: no_generalizable`, "g")) ?? []).toHaveLength(0);
      expect(dividir(fusionado)).toHaveLength(10);
    }
  });

  it("tolera la forma vieja del prefijo (espacios, minúsculas) sin duplicar la cláusula", () => {
    expect(fusionarVeredicto("MS: tabla; ca : viejo", "Ca: nuevo")).toBe("MS: tabla; Ca: nuevo");
  });

  it("ancla fuera del paréntesis: un `:` dentro de la explicación no parte el prefijo", () => {
    // El prefijo es lo que va antes del PRIMERO: «P disp: no_generalizable (ratio Ca:P 1,2:1)» tiene dos más.
    const real = "Ca: 3,6; P disp: no_generalizable (ratio Ca:P 1,2:1)";
    expect(fusionarVeredicto(real, "P disp: tabla (0,55)")).toBe("Ca: 3,6; P disp: tabla (0,55)");
  });

  it("conserva entera una cláusula sin dos puntos y deja el texto sin prefijo donde estaba", () => {
    expect(fusionarVeredicto("Uso: hasta 5 %; MS: tabla", "MS: típico")).toBe("Uso: hasta 5 %; MS: típico");
  });

  it("es idempotente para un campo que no es energía", () => {
    const una = fusionarVeredicto(VEREDICTO_INICIAL, "Ca: típico multi-fuente (3,6; rango 3,6-4,2)");
    expect(fusionarVeredicto(una, "Ca: típico multi-fuente (3,6; rango 3,6-4,2)")).toBe(una);
  });

  function dividir(texto: string): string[] {
    const partes: string[] = [];
    let actual = "";
    let profundidad = 0;
    for (const c of texto) {
      if (c === "(") profundidad++;
      else if (c === ")") profundidad = Math.max(0, profundidad - 1);
      if (c === ";" && profundidad === 0) {
        partes.push(actual);
        actual = "";
        continue;
      }
      actual += c;
    }
    partes.push(actual);
    return partes.map((p) => p.trim()).filter(Boolean);
  }
});

describe("PREFIJO_DE_CLAUSULA", () => {
  it("cubre las diez celdas nutricionales y usa los nombres que ya usa el maestro", () => {
    expect(Object.keys(PREFIJO_DE_CLAUSULA).sort()).toEqual([...CELDA_NUTRICIONAL].sort());
    expect(Object.values(PREFIJO_DE_CLAUSULA)).toEqual(
      ["MS", "PB", "EM", "Ca", "P disp", "P total", "Lis", "Met+Cys", "Grasa", "Fibra"],
    );
  });

  it("cada prefijo es único y no puede romper una cláusula", () => {
    const prefijos = Object.values(PREFIJO_DE_CLAUSULA);
    expect(new Set(prefijos.map((p) => p.toLowerCase())).size).toBe(prefijos.length);
    for (const p of prefijos) {
      expect(p, `el prefijo ${p} no puede ir antes de un ':')`).not.toMatch(/[:;]/);
      expect(p.trim()).toBe(p);
    }
  });
});

describe("armarPatch de una fila de perfil", () => {
  it("escribe cada celda en su columna y su fuente en la clave de ESA columna", () => {
    const patch = armarPatch(perfilLegitimo(), filaVirginial());
    expect(patch.dryMatterPct).toBe("88.5");
    expect(patch.crudeProteinDmPct).toBe("16.5");
    expect(patch.energyKcalKgDm).toBe("2750");
    expect(patch.calciumDmPct).toBe("3.6");
    const fuentes = patch.fieldSources as Record<string, string>;
    for (const campo of Object.keys(perfilLegitimo().celdas) as CampoCelda[]) {
      const clave = CLAVE_DE_FUENTE[campo];
      expect(fuentes[clave], `${campo} nació sin fuente que lo nombre`).toBe(perfilLegitimo().celdas[campo]!.fuente);
    }
    expect(Object.keys(fuentes)).toHaveLength(4);
    expect(patch.sourceUrl).toBe(perfilLegitimo().url);
    expect(patch.compositionReviewedAt).toBe(SESION);
    expect(patch.evidenceQuality).toBe("TÍPICO MULTI-FUENTE");
  });

  it("reemplaza los cuatro no_generalizable escritos y deja los seis que no se tocan", () => {
    const patch = armarPatch(perfilLegitimo(), filaVirginial());
    const veredicto = String(patch.fieldVerdict);
    for (const campo of Object.keys(perfilLegitimo().celdas) as CampoCelda[]) {
      expect(veredicto).toContain(perfilLegitimo().celdas[campo]!.clause);
    }
    for (const [campo, esperado] of [["P total", "P total: no_generalizable"], ["Lis", "Lis: no_generalizable"],
      ["Met+Cys", "Met+Cys: no_generalizable"], ["Grasa", "Grasa: no_generalizable"],
      ["Fibra", "Fibra: no_generalizable"], ["P disp", "P disp: no_generalizable"]] as const) {
      expect(veredicto, `la tanda borró la auditoría de ${campo}`).toContain(esperado);
    }
  });

  it("acumula los rangos de cada celda, en orden de columna, sin duplicar lo ya publicado", () => {
    const patch = armarPatch(perfilLegitimo(), filaVirginial());
    expect(patch.publishedRange).toBe("MS 86-90 % (dos guías de manejo); PB 15,0-18,0 % MS");
    // Relanzar la tanda sobre la fila ya curada no puede agregar la misma frase dos veces.
    const curada = filaVirginial({
      publishedRange: String(patch.publishedRange), fieldVerdict: String(patch.fieldVerdict),
      fieldSources: patch.fieldSources as Record<string, string>, sourceUrl: String(patch.sourceUrl),
      compositionReviewedAt: SESION, evidenceQuality: "TÍPICO MULTI-FUENTE",
    });
    const segundo = armarPatch(perfilLegitimo(), curada);
    expect(segundo.publishedRange).toBe(String(patch.publishedRange));
    expect(segundo.fieldVerdict).toBe(String(patch.fieldVerdict));
    expect(segundo.fieldSources).toEqual(patch.fieldSources);
  });

  it("no pisa las fuentes de los campos que la tanda no escribió", () => {
    const conFuera = filaVirginial({ fieldSources: { lysine: "cita de lisina de la tanda D3" } });
    const fuentes = armarPatch(perfilLegitimo(), conFuera).fieldSources as Record<string, string>;
    expect(fuentes.lysine).toBe("cita de lisina de la tanda D3");
    expect(fuentes.crude_protein).toBe(perfilLegitimo().celdas.crudeProteinDmPct!.fuente);
  });

  /**
   * La ficha pinta `composition_notes` como la explicación larga de la fila. Un valor típico tiene que decir en
   * la cara del productor que no es el análisis de su saco; si la tanda no pudiera escribir esa nota, la
   * salvedad dependería de que alguien la tipee a mano en la pantalla — y las doce filas del pin de honestidad
   * muestran que eso no pasa. Sin `notas`, la clave no viaja: borrar un campo del maestro sería un efecto
   * lateral no pedido.
   */
  it("escribe la nota de la fila y no toca compositionNotes cuando la fila no trae nota", () => {
    const conNota = perfilLegitimo();
    conNota.notas = "valor típico de la categoría, no es la garantía de tu saco";
    expect(armarPatch(conNota, filaVirginial()).compositionNotes).toBe(conNota.notas);
    expect(armarPatch(perfilLegitimo(), filaVirginial())).not.toHaveProperty("compositionNotes");
  });

  /**
   * El guard exige fuente cuando la celda NACE. Una fila de perfil puede nacer cuatro celdas sobre una fila
   * que no tenía `source_url` (medido: las 12 del pin de honestidad no la tienen útil), así que el patch tiene
   * que llevar la suya propia. Si alguien quita `sourceUrl` de `armarPatch`, esta prueba es la que lo ve.
   */
  it("el guard acepta las cuatro celdas que nacen sobre una fila sin fuente previa", () => {
    const { errores } = validarEnvioMaestro(armarPatch(perfilLegitimo(), filaVirginial()), filaVirginial());
    expect(errores).toEqual({});
  });

  it("toda columna que toca un perfil es curable por el guard", () => {
    const editables = new Set<string>(CAMPOS_EDITABLES);
    for (const campo of Object.keys(armarPatch(perfilLegitimo(), filaVirginial()))) {
      expect([...editables], `el guard ignora ${campo}`).toContain(campo);
    }
  });

  it("la forma vieja de una sola celda de energía sigue armando el mismo patch", () => {
    const patch = armarPatch({
      ig: "IG-058", nombre: "Alfalfa parte aérea fresca", kcalKgDm: 908,
      fuente: "feedipedia.org/node/275: AMEn cockerel 3,8", emClause: "EM: proxy (3,8 x 238,846 = 908)",
      rango: "AMEn cockerel 3,8 MJ/kg MS", calidad: "PROXY", sesion: "2026-12-27",
    }, filaVirginial());
    expect(patch.energyKcalKgDm).toBe("908");
    expect(patch.publishedRange).toBe("AMEn cockerel 3,8 MJ/kg MS");
    expect(patch.fieldVerdict).toContain("EM: proxy (3,8 x 238,846 = 908)");
    expect(patch.sourceUrl).toBeUndefined();
    expect((patch.fieldSources as Record<string, string>).energy).toContain("feedipedia.org/node/275");
  });
});

describe("validarFilaPerfil", () => {
  it("acepta un perfil bien citado", () => {
    expect(validarFilaPerfil(perfilLegitimo())).toEqual([]);
  });

  it("rechaza un TÍPICO MULTI-FUENTE respaldado por un solo documento", () => {
    const flojo = perfilLegitimo();
    flojo.celdas.crudeProteinDmPct!.fuente = CITA_HYLINE;
    const errores = validarFilaPerfil(flojo);
    expect(errores.join(" ")).toContain("crudeProteinDmPct");
    expect(errores.join(" ")).toContain("dos");
  });

  it("una fila entera de etiqueta no necesita dos documentos por celda", () => {
    // El tier de la fila es el más débil de sus celdas, no el que conviene: si todas abren con
    // «etiqueta de fabricante», una cita por celda es suficiente y la fila entera es de etiqueta.
    const etiqueta = perfilLegitimo();
    etiqueta.calidad = "GARANTÍA DE ETIQUETA";
    for (const campo of ["dryMatterPct", "crudeProteinDmPct"] as CampoCelda[]) {
      const celda = etiqueta.celdas[campo]!;
      celda.fuente = CITA_HYLINE;
      celda.clause = celda.clause.replace("típico multi-fuente", "etiqueta de fabricante");
    }
    expect(validarFilaPerfil(etiqueta)).toEqual([]);
  });

  it("una celda proxy rebaja la fila entera, porque el producto se juzga por su eslabón flojo", () => {
    const rebajada = perfilLegitimo();
    rebajada.celdas.energyKcalKgDm!.clause = rebajada.celdas.energyKcalKgDm!.clause
      .replace("etiqueta de fabricante", "proxy");
    const errores = validarFilaPerfil(rebajada);
    expect(errores.join(" ")).toContain("PROXY");
    // Y la corrección es bajar la calidad, no subir la cláusula: el número sigue sin ensayo propio.
    rebajada.calidad = "PROXY";
    expect(validarFilaPerfil(rebajada)).toEqual([]);
  });

  it("rechaza una cláusula que no empieza por el prefijo de su columna", () => {
    const torcido = perfilLegitimo();
    torcido.celdas.calciumDmPct!.clause = "P disp: típico (3,6)";
    expect(validarFilaPerfil(torcido).join(" ")).toContain("calciumDmPct");
  });

  it("rechaza un paréntesis sin cerrar y un valor fuera de la unidad de la columna", () => {
    const roto = perfilLegitimo();
    roto.celdas.dryMatterPct!.clause = "MS: típico (88,5 % tal cual";
    roto.celdas.calciumDmPct!.valor = 360; // % sobre MS: el techo del guard es 100
    expect(validarFilaPerfil(roto).length).toBeGreaterThanOrEqual(2);
  });

  it("rechaza una fila sin celdas, sin fecha de sesión o sin url de cita", () => {
    const vacia = perfilLegitimo();
    vacia.celdas = {};
    vacia.sesion = "28-12-2026";
    vacia.url = "hyline.com";
    expect(validarFilaPerfil(vacia).length).toBe(3);
  });

  it("rechaza una columna que no es una celda nutricional del maestro", () => {
    const extrana = perfilLegitimo();
    (extrana.celdas as Record<string, unknown>).sodiumDmPct = { valor: 12, fuente: CITA_NRC, clause: "Na: tabla" };
    expect(validarFilaPerfil(extrana).join(" ")).toContain("sodiumDmPct");
  });

  it("solo admite los tres tiers de confianza del diseño", () => {
    expect([...CALIDADES_PERFIL]).toEqual(["GARANTÍA DE ETIQUETA", "TÍPICO MULTI-FUENTE", "PROXY"]);
    const inventada = perfilLegitimo();
    inventada.calidad = "MEZCLA SIN PERFIL";
    expect(validarFilaPerfil(inventada).join(" ")).toContain("calidad");
  });
});
