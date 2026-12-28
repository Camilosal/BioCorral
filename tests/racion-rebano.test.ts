// tests/racion-rebano.test.ts
/**
 * Dinero del rebaño (spec §7.6): aritmética de pantalla sobre el DTO recortado. El número de aves nunca se
 * envía al servidor; por eso este módulo es puro y cliente-safe.
 */
import { describe, expect, it } from "vitest";
import { KILOS_POR_BULTO, resumenRebano } from "@/lib/feeding/racion-rebano";

describe("resumenRebano", () => {
  it("dinero por día y por mes (30 días) escalado por las aves", () => {
    const r = resumenRebano({ costoAnimalDia: 251, gramosCompradosAnimalDia: 118, animales: 30 });
    expect(r.costoDia).toBe(251 * 30);
    expect(r.costoMes).toBe(251 * 30 * 30);
  });

  it("bultos al mes y días por bulto sobre el total del rebaño", () => {
    const r = resumenRebano({ costoAnimalDia: 251, gramosCompradosAnimalDia: 118, animales: 30 });
    // 30 aves × 118 g × 30 días ÷ 40 kg = bultos que hay que comprar al mes.
    expect(r.bultosAlMes).toBeCloseTo((118 * 30 * 30) / (KILOS_POR_BULTO * 1000), 9);
    expect(r.diasPorBulto).toBeCloseTo((KILOS_POR_BULTO * 1000) / (118 * 30), 9);
  });

  it("el borde «todo de la finca»: nada que comprar, sin días por bulto", () => {
    const r = resumenRebano({ costoAnimalDia: 251, gramosCompradosAnimalDia: 0, animales: 30 });
    expect(r.bultosAlMes).toBe(0);
    expect(r.diasPorBulto).toBeNull();
  });

  it("animales se trata como entero ≥ 1 (el cero no multiplica el rebaño a la nada)", () => {
    const r = resumenRebano({ costoAnimalDia: 100, gramosCompradosAnimalDia: 50, animales: 0.6 });
    expect(r.costoDia).toBe(100);
  });
});
