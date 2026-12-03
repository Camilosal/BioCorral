import { describe, expect, it } from "vitest";
import {
  discardLegacyOnboardingDraft,
  inspectLegacyOnboardingDraft,
  legacyOnboardingDraftKey,
  type LegacyDraftStorage,
} from "@/lib/onboarding-legacy-draft";

function memoryStorage(entries: Record<string, string> = {}): LegacyDraftStorage {
  const values = new Map(Object.entries(entries));
  return {
    getItem: (key) => values.get(key) ?? null,
    removeItem: (key) => { values.delete(key); },
  };
}

const farmA = "farm-a";
const farmB = "farm-b";
const unit = {
  id: "unit-1",
  nombreInstalacion: "Galpón ponedoras",
  tipoInstalacion: "galpon",
  especie: "gallina",
  codigoLote: "LOTE-1",
  lineaGenetica: "Criolla",
  edadValor: "20",
  edadUnidad: "semanas",
  edadActualDias: "140",
  cantidadVivaHoy: "30",
  saldoConcentradoBultos40kg: "2",
  proposito: "postura_huevo",
};
const legacyJson = JSON.stringify({
  step: 2,
  nombrePredio: "Finca sintética",
  purposes: ["hogar"],
  primaryPurpose: "hogar",
  escala: "PEQUENO",
  selectedSpecies: ["gallina"],
  solicitaReporteFormal: false,
  unidades: [unit],
  nombreAlimento: "Concentrado inicial",
  bultos40kg: "2",
  kgAdicional: "0",
  costoPorBulto40kg: "78000",
});

describe("recuperación del borrador local v1", () => {
  it("solo inspecciona la clave de la granja activa y conserva los datos originales", () => {
    const storage = memoryStorage({
      [legacyOnboardingDraftKey(farmA)]: legacyJson,
      [legacyOnboardingDraftKey(farmB)]: JSON.stringify({ nombrePredio: "Otra granja" }),
    });

    const result = inspectLegacyOnboardingDraft(farmA, storage);

    expect(result.kind).toBe("available");
    if (result.kind !== "available") throw new Error("expected available legacy draft");
    expect(result.draft.nombrePredio).toBe("Finca sintética");
    expect(result.draft.unidades?.[0]?.cantidadVivaHoy).toBe("30");
    expect(storage.getItem(legacyOnboardingDraftKey(farmA))).toBe(legacyJson);
    expect(storage.getItem(legacyOnboardingDraftKey(farmB))).not.toBeNull();
  });

  it("marca datos malformados o con campos desconocidos sin borrarlos", () => {
    const key = legacyOnboardingDraftKey(farmA);
    const storage = memoryStorage({ [key]: JSON.stringify({ nombrePredio: "Finca", sharedUserId: "actor-ajeno" }) });

    expect(inspectLegacyOnboardingDraft(farmA, storage)).toEqual({ kind: "invalid", key });
    expect(storage.getItem(key)).not.toBeNull();
  });

  it("solo elimina la clave cuando se invoca explícitamente", () => {
    const key = legacyOnboardingDraftKey(farmA);
    const storage = memoryStorage({ [key]: legacyJson });

    expect(inspectLegacyOnboardingDraft(farmA, storage).kind).toBe("available");
    expect(storage.getItem(key)).toBe(legacyJson);
    expect(discardLegacyOnboardingDraft(key, storage)).toBe(true);
    expect(storage.getItem(key)).toBeNull();
  });

  it("no confunde una clave de otra granja con un legado de la activa", () => {
    const storage = memoryStorage({ [legacyOnboardingDraftKey(farmB)]: legacyJson });
    expect(inspectLegacyOnboardingDraft(farmA, storage)).toEqual({ kind: "absent" });
  });
});
