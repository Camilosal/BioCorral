import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { controlDb } from "@/db/control";
import { icaVademecumItems, epidemiologicalAlerts } from "@/db/schema";

describe("Migraciones de catálogos de referencia (controlDb)", () => {
  it("expone las tablas ica_vademecum_items y epidemiological_alerts con round-trip básico", async () => {
    const row = {
      id: "mig-test-ica-1",
      commercialName: "Producto de prueba",
      activeIngredient: "Principio",
      icaRegistration: "Reg. ICA 0000-TEST",
      laboratory: "Lab",
      category: "antibiotico",
      speciesJson: ["gallina"],
      route: "agua_bebida",
      withdrawalDaysMeat: 1,
      withdrawalDaysEggs: 1,
      contraindicatedInLayingHens: false,
      notes: "",
      status: "published",
      syncedAt: null,
    };
    await controlDb.insert(icaVademecumItems).values(row);
    const alert = {
      id: "mig-test-epi-1",
      department: "Cundinamarca",
      disease: "Prueba",
      speciesAffectedJson: ["gallina"],
      riskLevel: "medio",
      authority: "ICA",
      resolutionRef: "Res. test",
      recommendation: "Recomendación de prueba",
      active: true,
      status: "published",
      syncedAt: null,
    };
    await controlDb.insert(epidemiologicalAlerts).values(alert);

    const [foundItem] = await controlDb
      .select()
      .from(icaVademecumItems)
      .where(eq(icaVademecumItems.id, row.id));
    const [foundAlert] = await controlDb
      .select()
      .from(epidemiologicalAlerts)
      .where(eq(epidemiologicalAlerts.id, alert.id));
    expect(foundItem?.commercialName).toBe("Producto de prueba");
    expect(foundAlert?.department).toBe("Cundinamarca");

    await controlDb.delete(icaVademecumItems).where(eq(icaVademecumItems.id, row.id));
    await controlDb.delete(epidemiologicalAlerts).where(eq(epidemiologicalAlerts.id, alert.id));
  });
});