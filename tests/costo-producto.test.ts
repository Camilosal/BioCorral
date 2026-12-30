import { describe, expect, it } from "vitest";
import { NUTRITION_STAGES } from "@/lib/configuration/nutrition-master";
import { costoPorKgDeProducto, rendimientoCanalPct } from "@/lib/feeding/costo-producto";
import type { FeedingSpecies } from "@/lib/species";

const etapa = (stageKey: string) => NUTRITION_STAGES.find((s) => s.stageKey === stageKey)!;

/** El punto medio de la ventana de ingesta de la etapa: lo que la calculadora sirve cuando nadie escribe gramos. */
const racion = (stageKey: string) => {
  const e = etapa(stageKey);
  return Math.round((e.dailyIntakeMinG + e.dailyIntakeMaxG) / 2);
};

describe("costoPorKgDeProducto", () => {
  it("cuesta el kilo de huevo contra la masa de huevo del ciclo, no contra el pico", () => {
    const gramos = racion("gallina_postura");
    const { producto, motivo } = costoPorKgDeProducto({
      especie: "gallina",
      etapa: etapa("gallina_postura"),
      gramosAlimentoDia: gramos,
      costoKgAlimento: 3600,
    });
    expect(motivo).toBeNull();
    expect(producto?.tipo).toBe("huevo");
    // Una ponedora a escala familiar anda entre 2 y 3,2 kg de alimento por kg de huevo. Fuera de ese rango la
    // curva se está leyendo en otra unidad (porcentaje vs ave-día) o el promedio se cayó en el pico.
    expect(producto?.conversionKgKg).toBeGreaterThan(2);
    expect(producto?.conversionKgKg).toBeLessThan(3.2);
    expect(producto?.costoKg).toBeCloseTo((gramos / (producto?.gramosProductoDia ?? 1)) * 3600, 0);
    expect(producto?.fuente).toContain("Hy-Line");
  });

  it("divide por el rendimiento de faena, no lo multiplica", () => {
    const pollo = costoPorKgDeProducto({
      especie: "pollo",
      etapa: etapa("pollo_engorde"),
      gramosAlimentoDia: racion("pollo_engorde"),
      costoKgAlimento: 3600,
    });
    expect(pollo.producto?.tipo).toBe("canal");
    const faena = rendimientoCanalPct("pollo")!;
    expect(faena).toBeGreaterThan(50);
    expect(faena).toBeLessThan(85);
    // Devuelta a peso vivo, la conversión tiene que caer en el orden del Ross 308 publicado (1,6–2,2 kg/kg) con
    // margen: la ventana de la etapa y la ingesta del punto medio dan un promedio algo peor que el industrial.
    const vivoKgKg = pollo.producto!.conversionKgKg * (faena / 100);
    expect(vivoKgKg).toBeGreaterThan(1.2);
    expect(vivoKgKg).toBeLessThan(3);
    expect(pollo.producto!.costoKg).toBeCloseTo(pollo.producto!.conversionKgKg * 3600, 0);
  });

  it("cada especie con su producto: huevo quien pone, canal quien engorda", () => {
    const codorniz = costoPorKgDeProducto({
      especie: "codorniz",
      etapa: etapa("codorniz_postura"),
      gramosAlimentoDia: racion("codorniz_postura"),
      costoKgAlimento: 3600,
    });
    // Codorniz no tiene curva de postura publicada: cae en la puesta del maestro, con huevo de 10 g.
    expect(codorniz.producto?.tipo).toBe("huevo");
    expect(codorniz.producto?.gramosProductoDia).toBeLessThan(10);

    const cuy = costoPorKgDeProducto({
      especie: "cuy",
      etapa: etapa("cuy_engorde"),
      gramosAlimentoDia: racion("cuy_engorde"),
      costoKgAlimento: 3600,
    });
    expect(cuy.producto?.tipo).toBe("canal");
    expect(cuy.producto?.etiqueta).toBe("kg de carne en canal");
  });

  it("dice por qué no hay cifra en vez de rellenar un cero", () => {
    expect(costoPorKgDeProducto({
      especie: "pollo", etapa: null, gramosAlimentoDia: 120, costoKgAlimento: 3600,
    })).toEqual({ producto: null, motivo: expect.stringContaining("Falta elegir una etapa") });

    expect(costoPorKgDeProducto({
      especie: "pollo", etapa: etapa("pollo_engorde"), gramosAlimentoDia: 120, costoKgAlimento: 0,
    }).motivo).toContain("Sin mezcla calculada");

    // `gallo` no tiene curva de peso publicada: la barra muestra «Sin dato» con el motivo, no un precio inventado.
    const sinCurva = costoPorKgDeProducto({
      especie: "gallo" as FeedingSpecies,
      etapa: etapa("gallo_reproductor"),
      gramosAlimentoDia: racion("gallo_reproductor"),
      costoKgAlimento: 3600,
    });
    expect(sinCurva.producto).toBeNull();
    expect(sinCurva.motivo).toContain("No hay curva de peso vivo publicada");
  });

  it("lleva la aritmética escrita, en español y con la fuente al lado", () => {
    const { producto } = costoPorKgDeProducto({
      especie: "pollo",
      etapa: etapa("pollo_engorde"),
      gramosAlimentoDia: racion("pollo_engorde"),
      costoKgAlimento: 3600,
    });
    // `moneda` separa el símbolo con la fina de `es-CO`, así que el precio se comprueba por partes.
    expect(producto?.formula).toContain("kg de alimento por kg ganado ×");
    expect(producto?.formula).toContain("3.600");
    expect(producto?.formula).toMatch(/÷ 71 % de faena$/);
    expect(producto?.fuente).toContain("Aviagen Ross 308");
    expect(producto?.fuente).toContain("semanas 3–7");
    expect(producto?.fuente).toContain("faena");
  });
});
