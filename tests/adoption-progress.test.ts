import { describe, expect, it } from "vitest";
import { summarizeAdoption } from "@/lib/adoption-progress";
import { resolveFarmJourneyNextStep } from "@/lib/farm-journey-next-step";

const egg = (recordId: string, date: string, quantityAutoconsumo: number) => ({
  path: "/api/produccion/huevos", recordId, date, response: { quantityAutoconsumo },
});

describe("seguimiento por propósito", () => {
  it("distingue recolección de destino al hogar y espera otra jornada", () => {
    const actions = [egg("1", "2026-12-01", 0), egg("2", "2026-12-02", 2), egg("3", "2026-12-02", 3)];
    expect(summarizeAdoption(actions, ["hogar"])[0].status).toBe("first_value");
    expect(summarizeAdoption([...actions, egg("4", "2026-12-03", 1)], ["hogar"])[0].status).toBe("activated");
  });

  it("ignora ajustes de stock y reenvíos de una misma operación", () => {
    const balance = { path: "/api/produccion/alimentacion/movimientos", recordId: "1", date: "2026-12-02",
      response: { isEntry: true, movementType: "ajuste" } };
    expect(summarizeAdoption([balance], ["sostenibilidad"])[0].status).toBe("waiting");
    expect(summarizeAdoption([egg("1", "2026-12-01", 1), egg("1", "2026-12-02", 1)], ["hogar"])[0].confirmedPeriods).toBe(1);
  });

  it("cambia de registrar a resolver el destino, revisar el primer resultado y avanzar al otro propósito", () => {
    const purposes = ["hogar", "ingresos"] as const;
    const date = "2026-12-02";
    const next = (records: Parameters<typeof summarizeAdoption>[0], today = date) =>
      resolveFarmJourneyNextStep({
        purposes, primaryPurpose: "hogar", species: ["gallina"],
        entries: summarizeAdoption(records, [...purposes]), today,
      });
    const pending = { ...egg("1", date, 0), response: { totalCollected: 2, quantityAutoconsumo: 0 } };
    const corrected = { ...pending, response: { totalCollected: 2, quantityAutoconsumo: 2 } };
    expect(next([])?.label).toBe("Registrar huevos y su destino");
    expect(next([pending])?.label).toBe("Revisar la recolección");
    expect(next([corrected, pending])?.label).toBe("Ver el aporte al hogar");
    expect(next([corrected], "2026-12-03")?.label).toBe("Registrar la recolección de hoy");
    expect(next([egg("2", "2026-12-03", 1), corrected], "2026-12-03")).toMatchObject({
      purpose: "ingresos", label: "Registrar una venta",
    });
  });

  it("orienta el propósito de hogar hacia consumo si la granja no tiene aves de postura", () => {
    expect(resolveFarmJourneyNextStep({
      purposes: ["hogar"], species: ["conejo"], entries: summarizeAdoption([], ["hogar"]), today: "2026-12-02",
    })?.href).toBe("/soberania?nuevo=consumo");
  });
});
