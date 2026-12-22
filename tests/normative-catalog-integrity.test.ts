import { beforeAll, describe, expect, it } from "vitest";
import {
  getNormativeCatalogMetaAsync,
  getNormativeCatalogSnapshot,
  invalidateNormativeCatalogCache,
  seedNormativeCatalogIfEmpty,
} from "@/lib/normative-catalog-repository";
import type { NormativeCatalogItem } from "@/lib/normative-catalog";

// DB-only: el contenido se verifica contra el snapshot de la BD sembrada
// (dump canónico db/seed/normative-catalog-canonical.sql), no contra constantes TS.
describe("NORM-01, NORM-02 & NORM-03 · Catálogo normativo verificable", () => {
  let items: NormativeCatalogItem[] = [];

  beforeAll(async () => {
    await seedNormativeCatalogIfEmpty(); // idempotente (guard IfEmpty / ON CONFLICT del dump)
    invalidateNormativeCatalogCache();
    const snapshot = await getNormativeCatalogSnapshot({ bypassCache: true });
    expect(snapshot.source).toBe("database");
    items = snapshot.items;
    expect(items.length).toBeGreaterThan(0);
  });

  it("NTC 1240 figura como norma técnica voluntaria y acotada únicamente a huevo de gallina", () => {
    const ntc = items.find((item) => item.id === "norm-ntc-1240");
    expect(ntc).toBeDefined();
    expect(ntc!.legalBinding).toBe("norma_tecnica_voluntaria");
    expect(ntc!.kindLabel.toLowerCase()).toContain("voluntaria");
    expect(ntc!.kindLabel.toLowerCase()).not.toContain("obligatoria");
    expect(ntc!.species).toEqual(["gallina"]);
    expect(ntc!.species).not.toContain("codorniz");
    expect(ntc!.species).not.toContain("pato");
  });

  it("Res. ICA 12486/2023 está acotada a cuyes y conejos, y Res. 30292/2017 se marca como antecedente reemplazado", () => {
    const res12486 = items.find((item) => item.id === "norm-ica-12486");
    expect(res12486).toBeDefined();
    expect(res12486!.species).toEqual(["conejo", "cuy"]);

    const compost = items.find((item) => item.id === "norm-ica-30292-agrosavia");
    expect(compost).toBeDefined();
    expect(compost!.verificationStatus).toBe("reemplazado");
    expect(compost!.legalBinding).not.toBe("obligatoria_legal");
  });

  it("getNormativeCatalogMetaAsync separa última sincronización técnica de lastVerifiedAt y verificationStatus", async () => {
    const baseline = items.map((item) => ({
      id: item.id,
      lastVerifiedAt: item.lastVerifiedAt,
      verificationStatus: item.verificationStatus,
      verifiedBy: item.verifiedBy,
    }));

    const syncA = await getNormativeCatalogMetaAsync("2026-11-15", [], "2026-11-15");
    const syncB = await getNormativeCatalogMetaAsync("2027-02-01", [], "2027-02-01");

    expect(syncA.lastSyncAt).toBe("2026-11-15");
    expect(syncB.lastSyncAt).toBe("2027-02-01");
    expect(syncB.lastSourceCheckedAt).toBe("2027-02-01");

    for (const orig of baseline) {
      const a = syncA.items.find((i) => i.id === orig.id)!;
      const b = syncB.items.find((i) => i.id === orig.id)!;
      expect(a.lastVerifiedAt).toBe(orig.lastVerifiedAt);
      expect(b.lastVerifiedAt).toBe(orig.lastVerifiedAt);
      expect(b.verificationStatus).toBe(orig.verificationStatus);
      expect(b.verifiedBy).toBe(orig.verifiedBy);
      if (b.verificationStatus === "pendiente") {
        expect(b.lastVerifiedAt).toBeNull();
      }
    }
  });

  it("todos los ítems incluyen jurisdicción, alcance explícito y fuente válida HTTPS", () => {
    for (const item of items) {
      expect(item.jurisdiction.trim().length).toBeGreaterThan(2);
      expect(item.applicableScope.trim().length).toBeGreaterThan(15);
      expect(item.sourceUrl.startsWith("https://")).toBe(true);
    }
  });
});
