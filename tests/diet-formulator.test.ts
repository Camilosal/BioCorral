// tests/diet-formulator.test.ts
/**
 * Piso de inclusión forzada del LP (rediseño «lo que tengo»): lo que el productor agrega entra a la mezcla con
 * una porción chica visible —mínimo 5 % tal cual, o el tope de la fila si es menor— y el optimador completa el
 * resto al mínimo costo. Y la cuota del costo que sale de la finca, con la que las pantallas reparten la plata.
 * Fixtures sintéticas: las dos son propiedades del simplex, no del maestro.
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
/** Forraje de la finca: mucha agua y barato por kilo tal cual, así que pesa en el plato pero poco en la plata. */
const FRESCA: IngredienteFormulable = {
  ig: "F", nombre: "Pasto", categoria: "En Fresco", materiaSecaPct: 20,
  deLaFinca: true,
  proteinaDmPct: 22, energiaKcalKgDm: 2600, calcioDmPct: 1.2,
  fosforoDisponibleDmPct: 0.3, fibraDmPct: 8, lisinaDmPct: 1.0, metCistinaDmPct: 0.4,
  precioKgTalCual: 400,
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

describe("la cuota de costo que sale de la finca", () => {
  it("con puro comprado no hay reparto que afirmar: 0", () => {
    const r = formularDieta({ ingredientes: [MAIZ, PASTA, CARA], rangos: RANGOS });
    expect(r.perfil?.cuotaFincaCosto).toBe(0);
  });

  it("es la parte del costo que aportan las filas de finca, no su peso", () => {
    const r = formularDieta({ ingredientes: [MAIZ, PASTA, FRESCA], rangos: RANGOS, forzados: new Set(["F"]) });
    expect(r.estado, `motivo: ${r.motivo ?? "—"}`).toBe("optimada");
    const perfil = r.perfil!;
    // La definición que usan las dos pantallas: lo que las filas de finca ya aportan al costo, sobre el costo
    // total. Se filtra por ORIGEN y no por categoría: un grano criado acá también entra en esta cuenta.
    const deFinca = r.lineas
      .filter((l) => l.deLaFinca)
      .reduce((s, l) => s + l.costoPorKilogramoMateriaSeca, 0);
    expect(perfil.cuotaFincaCosto).toBeCloseTo(deFinca / perfil.costoKgMateriaSeca, 12);
    expect(perfil.cuotaFincaCosto).toBeGreaterThan(0);
    expect(perfil.cuotaFincaCosto).toBeLessThan(1);
    // El forraje pesa en la báscula y pesa en la plata en proporciones distintas (aquí 85 % del peso contra 66 %
    // del costo): por eso la tarjeta usa esta cuota y no puede reutilizar el porcentaje tal cual.
    expect(perfil.cuotaFincaCosto).not.toBeCloseTo(perfil.frescoPctTalCual / 100, 3);
  });
});

// Con `drizzle/0072` cada fila alimento del maestro trae tope, así que la lista de restricciones dejaría de
// ser una lectura de la etapa para convertirse en un inventario. El corte es el tope vacuo, no el no activo.
describe("el reporte de topes con un maestro que ya los trae todos", () => {
  it("el tope de 100 no se anuncia: es redundante con Σx = 1, y el de 99,5 sí", () => {
    const llena = formularDieta({
      ingredientes: [MAIZ, PASTA, { ...CARA, maximoInclusionPct: 100 }], rangos: RANGOS,
    });
    expect(llena.estado, `motivo: ${llena.motivo ?? "—"}`).toBe("optimada");
    expect(llena.restricciones.some((x) => x.metrica === "tope de Mezcla cara")).toBe(false);

    const casi = formularDieta({
      ingredientes: [MAIZ, PASTA, { ...CARA, maximoInclusionPct: 99.5 }], rangos: RANGOS,
    });
    expect(casi.restricciones.find((x) => x.metrica === "tope de Mezcla cara")?.max).toBe(99.5);
  });

  it("la fila sin tope curado se nombra en los supuestos", () => {
    const r = formularDieta({
      ingredientes: [{ ...MAIZ, maximoInclusionPct: 60 }, { ...PASTA, maximoInclusionPct: 60 }, CARA],
      rangos: RANGOS,
    });
    const dicho = r.supuestos.join(" ");
    expect(dicho).toContain("Mezcla cara");
    expect(dicho).toContain("sin tope de uso curado");
  });
});
