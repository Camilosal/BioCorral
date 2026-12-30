// tests/racion-rebano.test.ts
/**
 * Dinero del rebaño (spec §7.6): aritmética de pantalla sobre el DTO recortado. El número de aves nunca se
 * envía al servidor; por eso este módulo es puro y cliente-safe. Todo en kilos: no todo se compra en saco.
 */
import { describe, expect, it } from "vitest";
import { resumenRebano } from "@/lib/feeding/racion-rebano";

describe("resumenRebano", () => {
  it("dinero por día y por mes (30 días) escalado por las aves", () => {
    const r = resumenRebano({ costoAnimalDia: 251, gramos: { compra: 118, finca: 40 }, cuotaFrescaCosto: 0.2, animales: 30 });
    expect(r.costoDia).toBe(251 * 30);
    expect(r.costoMes).toBe(251 * 30 * 30);
  });

  it("kilos al mes sobre el total del rebaño", () => {
    const r = resumenRebano({ costoAnimalDia: 251, gramos: { compra: 118, finca: 40 }, cuotaFrescaCosto: 0.2, animales: 30 });
    // 30 aves × 118 g × 30 días ÷ 1000 = kilos que hay que comprar al mes.
    expect(r.kilosAlMes).toBeCloseTo((118 * 30 * 30) / 1000, 9);
  });

  it("el kilo que crías se cuenta aparte: no se mezcla con lo que hay que comprar", () => {
    const r = resumenRebano({ costoAnimalDia: 251, gramos: { compra: 118, finca: 40 }, cuotaFrescaCosto: 0.2, animales: 30 });
    expect(r.kilosFincaAlMes).toBeCloseTo((40 * 30 * 30) / 1000, 9);
    expect(r.kilosAlMes).not.toBeCloseTo(r.kilosFincaAlMes, 9);
  });

  it("el borde «todo de la finca»: nada que comprar ni que pagar afuera", () => {
    const r = resumenRebano({ costoAnimalDia: 251, gramos: { compra: 0, finca: 158 }, cuotaFrescaCosto: 1, animales: 30 });
    expect(r.kilosAlMes).toBe(0);
    expect(r.plataCompraMes).toBe(0);
    expect(r.plataFincaMes).toBe(Math.round(251 * 30 * 30));
  });

  it("las dos mitades de la plata suman el total que muestra la tarjeta", () => {
    const r = resumenRebano({ costoAnimalDia: 251, gramos: { compra: 118, finca: 40 }, cuotaFrescaCosto: 0.6617, animales: 30 });
    expect(r.plataFincaMes! + r.plataCompraMes!).toBe(Math.round(r.costoMes!));
    // Cuota afirmada abajo en la tarjeta: la plata de finca es la fracción del costo, no la del peso.
    expect(r.plataFincaMes).toBe(Math.round(251 * 30 * 30 * 0.6617));
  });

  /** El veterinario y el operario leen la mezcla sin precios (`FINANCE_ONLY_FIELDS`): el peso del lote sí les sirve. */
  it("sin dinero a la vista, los kilos se escalan igual y la plata queda nula, no en cero", () => {
    const r = resumenRebano({ costoAnimalDia: null, gramos: { compra: 118, finca: 40 }, cuotaFrescaCosto: 0.2, animales: 30 });
    expect(r.costoDia).toBeNull();
    expect(r.costoMes).toBeNull();
    expect(r.plataFincaMes).toBeNull();
    expect(r.plataCompraMes).toBeNull();
    expect(r.kilosAlMes).toBeCloseTo((118 * 30 * 30) / 1000, 9);
    expect(r.kilosFincaAlMes).toBeCloseTo((40 * 30 * 30) / 1000, 9);
  });

  it("sin cuota de finca no hay reparto que afirmar: todo se le carga a la compra", () => {
    const r = resumenRebano({ costoAnimalDia: 251, gramos: { compra: 118, finca: 0 }, cuotaFrescaCosto: 0, animales: 30 });
    expect(r.plataFincaMes).toBe(0);
    expect(r.plataCompraMes).toBe(Math.round(251 * 30 * 30));
  });

  it("animales se trata como entero ≥ 1 (el cero no multiplica el rebaño a la nada)", () => {
    const r = resumenRebano({ costoAnimalDia: 100, gramos: { compra: 50, finca: 0 }, cuotaFrescaCosto: 0, animales: 0.6 });
    expect(r.costoDia).toBe(100);
  });
});
