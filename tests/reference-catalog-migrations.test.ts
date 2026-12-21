import { afterAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { controlDb } from "@/db/control";
import { icaVademecumItems, epidemiologicalAlerts, normativeCatalogItems } from "@/db/schema";

const normativeRow = {
  id: "mig-test-norm-1",
  code: "NTC TEST",
  kind: "norma",
  kindLabel: "Requisito legal obligatorio",
  legalBinding: "obligatoria_legal",
  authority: "ICA",
  jurisdiction: "Colombia",
  title: "Norma de prueba",
  version: "2026",
  applicableScope: "Prueba",
  publishedAt: null,
  effectiveFrom: null,
  lastVerifiedAt: null,
  verifiedBy: null,
  verificationStatus: "pendiente",
  verificationNote: null,
  sourceKind: "portal_oficial",
  updateFrequencyLabel: "Semanal",
  speciesJson: ["gallina"],
  module: "sanidad",
  moduleLabel: "Sanidad",
  appRoute: "/sanidad",
  appRouteLabel: "Ir a Sanidad",
  sourceUrl: "https://www.ica.gov.co",
  sourceLabel: "ICA",
  summary: "Resumen de prueba",
  keyReferencesJson: [],
  complianceChecklistJson: [],
  ginaPromptsJson: [],
  isMaster: true,
  status: "published",
  syncedAt: null,
};

describe("Migraciones de catálogos de referencia (controlDb)", () => {
  afterAll(async () => {
    await controlDb.delete(normativeCatalogItems).where(eq(normativeCatalogItems.id, normativeRow.id));
  });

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

  it("expone la tabla normative_catalog_items con round-trip básico", async () => {
    await controlDb.insert(normativeCatalogItems).values(normativeRow);

    const [found] = await controlDb
      .select()
      .from(normativeCatalogItems)
      .where(eq(normativeCatalogItems.id, normativeRow.id));
    expect(found?.code).toBe("NTC TEST");
    expect(found?.title).toBe("Norma de prueba");
    expect(found?.speciesJson).toEqual(["gallina"]);
    expect(found?.keyReferencesJson).toEqual([]);
    expect(found?.isMaster).toBe(true);
    expect(found?.status).toBe("published");
  });
});
