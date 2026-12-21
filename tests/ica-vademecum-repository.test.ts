import { afterAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { controlDb } from "@/db/control";
import { icaVademecumItems, epidemiologicalAlerts } from "@/db/schema";
import {
  getIcaVademecumSnapshot,
  invalidateIcaVademecumCache,
  syncIcaVademecumFromPayload,
  findIcaDrugByProductAsync,
  getEpidemiologicalAlertsAsync,
} from "@/lib/ica-vademecum-repository";
import { ICA_VETERINARY_VADEMECUM } from "@/lib/external-sources/wave2-standards-sanitary-ica";

describe("Repositorio vademécum ICA + alertas epidemiológicas", () => {
  afterAll(async () => {
    await controlDb.delete(icaVademecumItems).where(eq(icaVademecumItems.id, "ica-tylosina-20"));
    await controlDb.delete(epidemiologicalAlerts).where(eq(epidemiologicalAlerts.id, "epi-newcastle-zona-centro"));
    invalidateIcaVademecumCache();
  });

  it("cae a seed_fallback con las constantes TS cuando no hay filas publicadas", async () => {
    await controlDb.delete(icaVademecumItems);
    await controlDb.delete(epidemiologicalAlerts);
    invalidateIcaVademecumCache();

    const snapshot = await getIcaVademecumSnapshot({ bypassCache: true });
    expect(snapshot.source).toBe("seed_fallback");
    expect(snapshot.items).toHaveLength(ICA_VETERINARY_VADEMECUM.length);
    expect(snapshot.alerts.length).toBeGreaterThan(0);
    expect(snapshot.syncedAt).toBeNull();
  });

  it("usa la BD como fuente de verdad cuando hay filas publicadas", async () => {
    await syncIcaVademecumFromPayload({
      items: [
        {
          id: "ica-tylosina-20",
          commercialName: "Tylosina Tartrato Soluble 20% (editado)",
          activeIngredient: "Tilosina Tartrato",
          icaRegistration: "Reg. ICA 4398-MV",
          laboratory: "Elanco / Genfar",
          category: "antibiotico",
          species: ["gallina", "pollo"],
          route: "agua_bebida",
          withdrawalDaysMeat: 9,
          withdrawalDaysEggs: 0,
          contraindicatedInLayingHens: false,
          notes: "Editado sin deploy.",
        },
      ],
      alerts: [
        {
          id: "epi-newcastle-zona-centro",
          department: "Cundinamarca",
          disease: "Newcastle (editada)",
          speciesAffected: ["gallina"],
          riskLevel: "alto",
          authority: "ICA",
          resolutionRef: "Res. test",
          recommendation: "Reforzar esquema vacunal.",
          active: true,
        },
      ],
    });
    invalidateIcaVademecumCache();

    const snapshot = await getIcaVademecumSnapshot({ bypassCache: true });
    expect(snapshot.source).toBe("database");
    expect(snapshot.items).toHaveLength(1);
    expect(snapshot.items[0].withdrawalDaysMeat).toBe(9);

    const drug = await findIcaDrugByProductAsync("Tylosina");
    expect(drug?.withdrawalDaysMeat).toBe(9);

    const alerts = await getEpidemiologicalAlertsAsync("Cundinamarca");
    expect(alerts.some((a) => a.riskLevel === "alto")).toBe(true);
  });
});