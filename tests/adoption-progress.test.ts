import { describe, expect, it } from "vitest";
import { summarizeAdoption } from "@/lib/adoption-progress";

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
});
