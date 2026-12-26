// tests/diet-conversion.test.ts
import { describe, expect, it } from "vitest";
import {
  costoPorKiloDeProducto, escalarConversion, gramosDiaParaLaMismaEnergia, kcalPorKilogramoTalCual, revisarIngesta,
} from "@/lib/feeding/diet-conversion";

/**
 * Todos los números esperados están escritos acá como literales resueltos a mano, no como la misma fórmula
 * que se prueba. Un aserto calculado con el código bajo prueba no puede fallar, así que no prueba nada.
 */
describe("la densidad energética en tal cual", () => {
  it("convierte kcal/kg de materia seca a kcal/kg comprado", () => {
    // 3000 kcal/kg MS con 88 % de materia seca: 3000 × 0.88 = 2640.
    expect(kcalPorKilogramoTalCual({ energiaKcalKgDm: 3000, materiaSecaPct: 88 })).toBeCloseTo(2640, 6);
    // El forraje húmedo engaña: 2800 kcal/kg MS suenan bien, pero al 20 % de MS entrega 560 kcal por kilo echado.
    expect(kcalPorKilogramoTalCual({ energiaKcalKgDm: 2800, materiaSecaPct: 20 })).toBeCloseTo(560, 6);
  });
});

describe("escalar una conversión medida a la ración propuesta", () => {
  const referencia = { energiaKcalKgDm: 3000, materiaSecaPct: 88 };

  it("es isocalórica: ración menos densa cuesta más alimento por kilo de producto", () => {
    const r = escalarConversion({
      fcrReferencia: 2.35, referencia, racion: { energiaKcalKgDm: 2900, materiaSecaPct: 85 },
    });
    expect(r).not.toBeNull();
    // 2900 × 0.85 = 2465 kcal/kg tal cual; factor = 2640 ÷ 2465 = 1.0709939148…
    expect(r!.densidadReferencia).toBeCloseTo(2640, 6);
    expect(r!.densidadRacion).toBeCloseTo(2465, 6);
    expect(r!.factor).toBeCloseTo(1.0709939148, 9);
    // 2.35 × 1.0709939148 = 2.5168357…
    expect(r!.fcrEstimada).toBeCloseTo(2.5168357, 6);
    expect(r!.fcrEstimada).toBeGreaterThan(2.35);
    // La fórmula que ve el usuario tiene que ser verificable con calculadora: los cuatro números, ya sustituidos.
    expect(r!.formula).toBe("2.35 × (2640 ÷ 2465) = 2.5168");
  });

  it("ración más densa baja la conversión, y la misma densidad deja el valor intacto", () => {
    const densa = escalarConversion({
      fcrReferencia: 2.35, referencia, racion: { energiaKcalKgDm: 3100, materiaSecaPct: 88 },
    });
    // 3100 × 0.88 = 2728 → factor 2640 ÷ 2728 = 330/341 = 0.9677419355 → 2.35 × 330/341 = 775.5/341 = 2.2741935…
    expect(densa!.factor).toBeCloseTo(0.9677419355, 9);
    expect(densa!.fcrEstimada).toBeCloseTo(2.2741935, 6);
    expect(densa!.fcrEstimada).toBeLessThan(2.35);

    const igual = escalarConversion({
      fcrReferencia: 2.35, referencia, racion: { energiaKcalKgDm: 3000, materiaSecaPct: 88 },
    });
    expect(igual!.factor).toBeCloseTo(1, 12);
    expect(igual!.fcrEstimada).toBeCloseTo(2.35, 12);
  });

  it("sin dieta de referencia conocida NO hay estimación: devuelve null, no la meta de raza", () => {
    // Este es el caso `params_especie.feed_conversion_ratio`: es una meta de raza y se desconoce la ración con
    // la que se midió, así que escalarla sería inventar el denominador. La pantalla debe mostrar «—».
    expect(escalarConversion({ fcrReferencia: 1.85, referencia: null, racion: { energiaKcalKgDm: 3000, materiaSecaPct: 88 } }))
      .toBeNull();
  });

  it("rechaza entradas imposibles en vez de producir una cifra al azar", () => {
    const racion = { energiaKcalKgDm: 2900, materiaSecaPct: 85 };
    expect(escalarConversion({ fcrReferencia: 0, referencia, racion })).toBeNull();
    expect(escalarConversion({ fcrReferencia: -2, referencia, racion })).toBeNull();
    expect(escalarConversion({ fcrReferencia: NaN, referencia, racion })).toBeNull();
    // Perfil sin energía (el LP reporta null cuando falta el dato): no se convierte en una división por cero.
    expect(escalarConversion({ fcrReferencia: 2.35, referencia, racion: { energiaKcalKgDm: 0, materiaSecaPct: 85 } }))
      .toBeNull();
    expect(escalarConversion({ fcrReferencia: 2.35, referencia: { energiaKcalKgDm: 3000, materiaSecaPct: 0 }, racion }))
      .toBeNull();
  });
});

describe("lo que cuesta un kilo de producto", () => {
  it("es FCR × precio del alimento", () => {
    // 2.5 kg de alimento por kg ganado, a $4000 el kilo: $10000 por kilo de peso vivo.
    expect(costoPorKiloDeProducto(2.5, 4000)).toBeCloseTo(10000, 6);
    // Mismo producto, otro sentido: en huevo la conversión ya es kg alimento / kg huevo.
    expect(costoPorKiloDeProducto(2.2, 1361.1111)).toBeCloseTo(2994.44442, 5);
  });

  it("no afirma un costo sobre un insumo que falta", () => {
    expect(costoPorKiloDeProducto(0, 4000)).toBeNull();
    expect(costoPorKiloDeProducto(2.5, 0)).toBeNull();
    expect(costoPorKiloDeProducto(2.5, NaN)).toBeNull();
    expect(costoPorKiloDeProducto(NaN, 4000)).toBeNull();
  });
});

describe("la ingesta calculada se confronta con la ventana de la etapa", () => {
  it("acepta lo que cae en la ventana y nombra la ventana", () => {
    const r = revisarIngesta({ gramosDia: 125, minG: 100, maxG: 135 });
    expect(r.dentro).toBe(true);
    expect(r.texto).toContain("125 g/día");
    expect(r.texto).toContain("100–135");
  });

  it("marca la ración «óptima» que exigiría comer una cantidad imposible", () => {
    const r = revisarIngesta({ gramosDia: 400, minG: 100, maxG: 135 });
    expect(r.dentro).toBe(false);
    expect(r.texto).toContain("fuera de la ventana");
    // Los extremos son parte de la ventana declarada, no un rango abierto silencioso.
    expect(revisarIngesta({ gramosDia: 100, minG: 100, maxG: 135 }).dentro).toBe(true);
    expect(revisarIngesta({ gramosDia: 135, minG: 100, maxG: 135 }).dentro).toBe(true);
    expect(revisarIngesta({ gramosDia: 99, minG: 100, maxG: 135 }).dentro).toBe(false);
  });
});

describe("gramos de la nueva ración para la misma energía", () => {
  it("sube la cantidad cuando la ración tiene menos energía por kilo", () => {
    const gramos = gramosDiaParaLaMismaEnergia({
      gramosDiaReferencia: 120, referencia: { energiaKcalKgDm: 3000, materiaSecaPct: 88 },
      racion: { energiaKcalKgDm: 2900, materiaSecaPct: 85 },
    });
    // 120 × (2640 ÷ 2465) = 128.5192698 g. Mismo cociente que la conversión: la energía diaria no cambia.
    expect(gramos).toBeCloseTo(128.5192698, 6);
    expect(gramos).toBeGreaterThan(120);
  });

  it("una ración sin energía no produce un reparto absurdo", () => {
    expect(gramosDiaParaLaMismaEnergia({
      gramosDiaReferencia: 120, referencia: { energiaKcalKgDm: 3000, materiaSecaPct: 88 },
      racion: { energiaKcalKgDm: 0, materiaSecaPct: 85 },
    })).toBe(0);
  });
});
