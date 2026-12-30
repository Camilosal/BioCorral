// tests/lote-etapa.test.ts
/**
 * La edad del lote convertida en la etapa que entiende la calculadora. Se prueba solo el resolver puro: la
 * lectura de lotes es un `SELECT` con la regla de siempre (`status` vivo) y la misma ventana que ya usa
 * `/produccion`. Lo que puede romperse —y lo que el productor nota— es que la etapa no sea la de su lote, así
 * que acá se confronta contra las ventanas publicadas del maestro, no contra números copiados.
 */
import { describe, expect, it } from "vitest";
import { NUTRITION_STAGES } from "@/lib/configuration/nutrition-master";
import { etapaDeEdad } from "@/lib/feeding/lote-etapa";

describe("etapaDeEdad", () => {
  it("cae en la ventana publicada de la especie, no en la tabla genérica", () => {
    expect(etapaDeEdad("gallina", 3)?.stageKey).toBe("gallina_cria");
    expect(etapaDeEdad("gallina", 10)?.stageKey).toBe("gallina_levante");
    expect(etapaDeEdad("gallina", 19)?.stageKey).toBe("gallina_prepostura");
    expect(etapaDeEdad("gallina", 45)?.stageKey).toBe("gallina_postura");
    expect(etapaDeEdad("pollo", 2)?.stageKey).toBe("pollo_inicio");
    expect(etapaDeEdad("pollo", 9)?.stageKey).toBe("pollo_engorde");
    expect(etapaDeEdad("codorniz", 9)?.stageKey).toBe("codorniz_postura");
  });

  /** El borde es el de `stageForAge`: entra `weeks >= min` y sale `weeks < max`, así que el 6 ya es levante. */
  it("respeta el borde inferior de cada ventana", () => {
    expect(etapaDeEdad("gallina", 6)?.stageKey).toBe("gallina_levante");
    expect(etapaDeEdad("gallina", 18)?.stageKey).toBe("gallina_prepostura");
    expect(etapaDeEdad("gallina", 20)?.stageKey).toBe("gallina_postura");
  });

  it("la etapa que devuelve la sirve la calculadora: es el stageKey del maestro, con su etiqueta", () => {
    for (const especie of ["gallina", "pollo", "codorniz", "pato", "conejo", "cuy"] as const) {
      const ultima = NUTRITION_STAGES.filter((s) => s.species === especie).at(-1)!;
      const resuelta = etapaDeEdad(especie, (ultima.maxWeeks ?? ultima.minWeeks + 10) + 1);
      expect(resuelta?.stageKey, `${especie} no resuelve su etapa final`).toBe(ultima.stageKey);
      expect(resuelta?.stageLabel).toBe(ultima.stageLabel);
    }
  });

  it("sin edad no hay etapa que afirmar: el lote deja elegirla en pantalla", () => {
    // `ageInWeeks(null)` devuelve NaN (lote sin fecha de inicio) y una fecha futura da negativos: en los dos la
    // pantalla debe quedar en «elige la etapa», no heredar la última que cupo.
    expect(etapaDeEdad("gallina", Number.NaN)).toBeNull();
    expect(etapaDeEdad("gallina", -3)).toBeNull();
    expect(etapaDeEdad("gallina", Number.POSITIVE_INFINITY)).toBeNull();
  });
});
