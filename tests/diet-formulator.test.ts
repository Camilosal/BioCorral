// tests/diet-formulator.test.ts
/**
 * Piso de inclusión forzada del LP (rediseño «lo que tengo»): lo que el productor agrega entra a la mezcla con
 * una porción chica visible —mínimo 5 % tal cual, o el tope de la fila si es menor— y el optimador completa el
 * resto al mínimo costo. Fixtures sintéticas: el piso es una propiedad del simplex, no del maestro.
 */
import { describe, expect, it } from "vitest";
import { formularDieta, type IngredienteFormulable, type RangoEtapa } from "@/lib/feeding/diet-formulator";

const RANGOS: RangoEtapa = {
  proteinaDmPctMin: 16, proteinaDmPctMax: 20,
  energiaKcalKgDmMin: 0, calcioDmPctMin: 0,
};

/** Maíz: barato y pobre en proteína. Pasta sojera: la proteína que cierra el rango. */
const MAIZ: IngredienteFormulable = {
  ig: "A", nombre: "Maíz", categoria: "Concentrado", materiaSecaPct: 88,
  proteinaDmPct: 8, energiaKcalKgDm: 3300, calcioDmPct: 0.02,
  fosforoDisponibleDmPct: 0.25, fibraDmPct: 2.2, lisinaDmPct: 0.25, metCistinaDmPct: 0.35,
  precioKgTalCual: 1200,
};
const PASTA: IngredienteFormulable = {
  ig: "B", nombre: "Pasta sojera", categoria: "Concentrado", materiaSecaPct: 89,
  proteinaDmPct: 47, energiaKcalKgDm: 2400, calcioDmPct: 0.3,
  fosforoDisponibleDmPct: 0.65, fibraDmPct: 3.5, lisinaDmPct: 2.7, metCistinaDmPct: 1.4,
  precioKgTalCual: 3800,
};
/** Cara y dominada por la pasta: el optimador jamás la elegiría si no se la fuerza. */
const CARA: IngredienteFormulable = {
  ig: "X", nombre: "Mezcla cara", categoria: "Concentrado", materiaSecaPct: 90,
  proteinaDmPct: 20, energiaKcalKgDm: 3000, calcioDmPct: 0.1,
  fosforoDisponibleDmPct: 0.4, fibraDmPct: 5, lisinaDmPct: 0.8, metCistinaDmPct: 0.6,
  precioKgTalCual: 9000,
};

describe("el piso de inclusión forzada", () => {
  it("lo forzado entra con una porción chica (≥5 % tal cual) que el optimador no elegiría solo", () => {
    const libre = formularDieta({ ingredientes: [MAIZ, PASTA, CARA], rangos: RANGOS });
    expect(libre.estado).toBe("optimada");
    expect(libre.lineas.some((l) => l.ig === "X"), "dominada en costo: sin forzar no entra").toBe(false);

    const forzada = formularDieta({ ingredientes: [MAIZ, PASTA, CARA], rangos: RANGOS, forzados: new Set(["X"]) });
    expect(forzada.estado, `motivo: ${forzada.motivo ?? "—"}`).toBe("optimada");
    const x = forzada.lineas.find((l) => l.ig === "X");
    expect(x, "forzada y fuera de la mezcla").toBeDefined();
    expect(x!.participacionTalCualPct).toBeGreaterThanOrEqual(4.9);
    // Porción chica, no media ración: el costo mínimo la deja justo en el piso.
    expect(x!.participacionTalCualPct).toBeLessThan(8);
  });

  it("un tope de fila más chico que el piso manda: la porción baja con él", () => {
    const conTope: IngredienteFormulable = { ...CARA, maximoInclusionPct: 3 };
    const r = formularDieta({ ingredientes: [MAIZ, PASTA, conTope], rangos: RANGOS, forzados: new Set(["X"]) });
    expect(r.estado, `motivo: ${r.motivo ?? "—"}`).toBe("optimada");
    const x = r.lineas.find((l) => l.ig === "X");
    expect(x, "forzada con tope y fuera de la mezcla").toBeDefined();
    expect(x!.participacionTalCualPct).toBeGreaterThanOrEqual(2.6);
    expect(x!.participacionTalCualPct).toBeLessThan(5);
  });
});
