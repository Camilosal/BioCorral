/**
 * Lo que la pantalla tiene que decir de la mezcla (28-dic-2026).
 *
 * El productor pidió ver la mezcla «con todos los datos necesarios»: si un número salió de la ficha que él
 * digitó y no del catálogo curado, la fila lo dice; si la proteína se convirtió, la fila dice con qué %MS se
 * convirtió, porque ese divisor cambia la mezcla y el costo (medido: 44 % en el caso BSF). La copia vive en
 * `ficha-perfil.ts` —módulo puro, importable desde cliente— y no en cada pantalla, para que la calculadora
 * pública y la de la cuenta no se separen en cómo se nombra un origen.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  CAMPOS_DE_FICHA, describirOrigenDeFicha, describirProcedenciaDeFila, type ProcedenciaLegible,
} from "@/lib/feeding/ficha-perfil";

function origen(parte: Partial<Parameters<typeof describirOrigenDeFicha>[0] & object> = {}) {
  return {
    nombreFicha: "Concentrado Postura (20+ sem)", escala: "ms" as const, proteinaConvertida: false,
    deFicha: ["crudeProteinDmPct"] as (typeof CAMPOS_DE_FICHA)[number][], materiaSecaPct: 89,
    precioDeBodega: true, ...parte,
  };
}

describe("describirOrigenDeFicha", () => {
  it("sin ficha no hay etiqueta: el catálogo curado no se anuncia a sí mismo", () => {
    expect(describirOrigenDeFicha(null)).toBeNull();
    expect(describirOrigenDeFicha(origen({ deFicha: [] }))).toBeNull();
  });

  it("nombra en español los campos que aporta la ficha, no la clave de la columna", () => {
    const d = describirOrigenDeFicha(origen({ deFicha: ["crudeProteinDmPct", "crudeFiberDmPct", "availablePhosphorusDmPct"] }));
    expect(d?.etiqueta).toBe("tu ficha");
    expect(d?.campos).toEqual(["proteína", "fibra", "fósforo disponible"]);
    for (const clave of ["crudeProteinDmPct", "DmPct"]) expect(d!.detalle).not.toContain(clave);
    expect(d!.detalle).toContain("Concentrado Postura (20+ sem)");
  });

  it("declara el divisor cuando convirtió la proteína, para que se pueda revisar", () => {
    const d = describirOrigenDeFicha(origen({
      escala: "fresco", proteinaConvertida: true, materiaSecaPct: 26,
      deFicha: ["dryMatterPct", "crudeProteinDmPct", "crudeFiberDmPct"],
    }));
    expect(d?.detalle).toContain("26 % de materia seca");
    expect(d?.detalle).toContain("materia seca");      // la base en la que se compara
    expect(d?.campos).toContain("materia seca");
  });

  it("no promete un divisor cuando la ficha venía seca", () => {
    const d = describirOrigenDeFicha(origen({ proteinaConvertida: false, materiaSecaPct: 89 }));
    expect(d!.detalle).not.toContain("89 % de materia seca");
  });
});

/**
 * `origenes.procedencia` llega del API con el dueño de cada número; la copia de cómo se nombra ese dueño vive
 * acá, en el módulo puro, por la misma razón de arriba: la calculadora de la cuenta y cualquier otra pantalla
 * que lo muestre tienen que decir «tu ficha» y «rango publicado» con las mismas palabras.
 */
const filaProcedencia = (p: Partial<ProcedenciaLegible> & { nombre: string }): ProcedenciaLegible => ({
  campos: {}, citas: {}, rangoPublicado: null, ...p,
});

describe("describirProcedenciaDeFila", () => {
  it("sin procedencia no hay frase: la pantalla no le inventa dueño a un número", () => {
    expect(describirProcedenciaDeFila(null)).toBeNull();
    expect(describirProcedenciaDeFila(undefined)).toBeNull();
    expect(describirProcedenciaDeFila(filaProcedencia({ nombre: "Maíz" }))).toBeNull();
  });

  it("agrupa por dueño, en español, en el orden ficha, catálogo y publicado", () => {
    const d = describirProcedenciaDeFila(filaProcedencia({
      nombre: "Maíz en grano",
      campos: {
        crudeProteinDmPct: "ficha", dryMatterPct: "ficha", energyKcalKgDm: "catalogo", calciumDmPct: "publicado",
      },
      citas: { calciumDmPct: "https://feedipedia.org/node/559" },
    }));
    expect(d?.texto).toBe("proteína y materia seca: tu ficha · energía: catálogo curado · calcio: rango publicado");
  });

  it("un dueño con un solo campo se lee en singular", () => {
    const d = describirProcedenciaDeFila(filaProcedencia({ nombre: "X", campos: { energyKcalKgDm: "catalogo" } }));
    expect(d?.texto).toBe("energía: catálogo curado");
  });

  it("cada número sale con su documento, y el que no lo tiene queda sin cita", () => {
    const d = describirProcedenciaDeFila(filaProcedencia({
      nombre: "Harina", campos: { energyKcalKgDm: "catalogo", calciumDmPct: "publicado" },
      citas: { calciumDmPct: "https://feedtables.com/1861" },
    }));
    expect(d?.numeros).toEqual([
      { campo: "energía", dueno: "catálogo curado", cita: null },
      { campo: "calcio", dueno: "rango publicado", cita: "https://feedtables.com/1861" },
    ]);
  });

  it("lo que salió de la ficha no se adjudica a un documento ajeno", () => {
    const d = describirProcedenciaDeFila(filaProcedencia({
      nombre: "Batata", campos: { crudeProteinDmPct: "ficha" },
      citas: { crudeProteinDmPct: "https://ica.gov.co/no-corresponde" },
    }));
    expect(d?.numeros[0].cita).toBeNull();
  });

  it("los números que comparten documento se dicen una sola vez", () => {
    const d = describirProcedenciaDeFila(filaProcedencia({
      nombre: "Gusano",
      campos: {
        dryMatterPct: "catalogo", crudeProteinDmPct: "catalogo", energyKcalKgDm: "catalogo", calciumDmPct: "publicado",
      },
      citas: {
        dryMatterPct: "https://www.feedipedia.org/node/17071",
        crudeProteinDmPct: "https://www.feedipedia.org/node/17071",
      },
    }));
    expect(d?.documentos).toEqual([
      { campos: "materia seca y proteína", cita: "https://www.feedipedia.org/node/17071" },
      // El dueño distinto se dice aparte aunque ambos estén sin documento: «típico curado sin cita» no es lo
      // mismo que «rango publicado sin cita» y el productor revisa cosas distintas en cada caso.
      { campos: "energía", cita: null },
      { campos: "calcio", cita: null },
    ]);
  });

  it("lo que salió de la ficha no reclama documento: no hay cita que mostrar", () => {
    const d = describirProcedenciaDeFila(filaProcedencia({
      nombre: "Maíz", campos: { dryMatterPct: "ficha", energyKcalKgDm: "catalogo" },
    }));
    expect(d?.documentos).toEqual([{ campos: "energía", cita: null }]);
  });

  it("la cláusula del rango viaja con la fila: «rango publicado» sin texto no se puede ir a revisar", () => {
    const con = describirProcedenciaDeFila(filaProcedencia({
      nombre: "Maíz", campos: { calciumDmPct: "publicado" }, rangoPublicado: "  Ca 8-10 % en MS (ICA 2019)  ",
    }));
    expect(con?.rangoPublicado).toBe("Ca 8-10 % en MS (ICA 2019)");
    const sin = describirProcedenciaDeFila(filaProcedencia({
      nombre: "Cal", campos: { calciumDmPct: "publicado" }, rangoPublicado: "   ",
    }));
    expect(sin?.rangoPublicado).toBeNull();
  });
});

describe("la mezcla de la calculadora autenticada muestra el origen", () => {
  const fuente = readFileSync("src/app/(app)/formulador/_components/FormuladorRacionClient.tsx", "utf8");

  it("cada fila lleva su etiqueta de ficha y la leyenda explica la base de la proteína", () => {
    expect(fuente).toContain("describirOrigenDeFicha");
    expect(fuente).toContain("origenes.porIngrediente");
    // La leyenda va escrita en la pantalla, no solo en los supuestos: en el celular no hay hover.
    expect(fuente).toContain("base materia seca");
    expect(fuente).toContain("corrige el número en la ficha");
  });

  it("dice quién afirmó cada número de la mezcla y con qué documento", () => {
    expect(fuente).toContain("describirProcedenciaDeFila");
    expect(fuente).toContain("origenes.procedencia");
    // Un número del catálogo sin documento escrito también se dice: «típico multi-fuente» sin fuente es una
    // promesa vacía y el productor tiene derecho a saber que no hay de dónde revisar.
    expect(fuente).toContain("sin documento");
    expect(fuente).toContain("cláusula del rango publicado");
  });

  it("el import del resolutor sigue siendo de tipos o del módulo puro, nunca del que toca la BD", () => {
    expect(fuente).not.toMatch(/import \{[^}]*\} from "@\/lib\/feeding\/diet-calculator"/);
    expect(fuente).toContain('from "@/lib/feeding/ficha-perfil"');
  });
});
