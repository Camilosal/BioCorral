import { describe, expect, it } from "vitest";
import { getMasterReferenceValues, isVisibleSetting, SETTING_DEFS } from "@/lib/settings";

describe("Valores maestros oficiales con vigencia y referencia", () => {
  it("usa los valores oficiales 2026 como referencia y permite revisar sus fuentes desde Catálogos", async () => {
    const reference = await getMasterReferenceValues();
    const uvt = SETTING_DEFS.find((setting) => setting.key === "external.tax_uvt_cop");
    const minimumWage = SETTING_DEFS.find((setting) => setting.key === "payroll.smlmv_cop");
    const transport = SETTING_DEFS.find((setting) => setting.key === "payroll.transport_allowance_cop");
    const transportLimit = SETTING_DEFS.find((setting) => setting.key === "payroll.transport_allowance_max_smlmv");

    expect(reference).toMatchObject({
      "external.tax_uvt_cop": "52374",
      "payroll.smlmv_cop": "1750905",
      "payroll.transport_allowance_cop": "249095",
      "payroll.transport_allowance_max_smlmv": "2",
    });
    expect(uvt).toMatchObject({ group: "Impuestos y retenciones", effectiveFrom: "2026-01-01", reviewRequired: true });
    expect(uvt?.sourceUrl).toContain("dian.gov.co");
    expect(minimumWage).toMatchObject({ group: "Costos laborales y nómina", effectiveFrom: "2026-01-01", reviewRequired: true });
    expect(minimumWage?.sourceUrl).toContain("funcionpublica.gov.co");
    expect(transport).toMatchObject({ group: "Costos laborales y nómina", effectiveFrom: "2026-01-01", reviewRequired: true });
    expect(transportLimit).toMatchObject({ group: "Costos laborales y nómina", effectiveFrom: "2026-01-01", reviewRequired: true });
  });

  it("mantiene las 33 defs de widget KPI visibles y las 381 claves sembrables", async () => {
    const reference = await getMasterReferenceValues();
    // Se usa el predicado de producción (`isVisibleSetting`), no una copia local: si el filtro
    // cambia en `getSettingsForApi`, este conteo tiene que moverse con él. Un filtro re-escrito
    // aquí quedaría verde para siempre y no detectaría nada.
    const visibles = SETTING_DEFS.filter((def) => isVisibleSetting(def, reference));
    expect(visibles.filter((def) => def.key.startsWith("kpi.widget."))).toHaveLength(33);
    expect(Object.keys(reference)).toHaveLength(381);
  });
});
