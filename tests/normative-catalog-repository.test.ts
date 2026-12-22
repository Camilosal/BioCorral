import { afterAll, describe, expect, it, vi } from "vitest";
import { eq, sql } from "drizzle-orm";
import { NextRequest } from "next/server";
import * as authMod from "@/lib/auth";
import * as superadminMod from "@/lib/superadmin-tenants";
import { controlDb } from "@/db/control";
import { normativeCatalogItems } from "@/db/schema";
import {
  getNormativeCatalogSnapshot,
  getNormativeCatalogMetaAsync,
  invalidateNormativeCatalogCache,
  seedNormativeCatalogIfEmpty,
  syncNormativeCatalogFromPayload,
} from "@/lib/normative-catalog-repository";
import type { NormativeCatalogItem } from "@/lib/normative-catalog";
import { getKnowledgeCorpus } from "@/lib/agent/knowledge";
import { POST as syncPOST } from "@/app/api/superadmin/normativa/sync/route";

// Conteo canónico del dump db/seed/normative-catalog-canonical.sql.
const CANONICAL_ITEMS = 12;

// Ítem base literal (sin importar la constante TS: el dump es la fuente del seed).
function makeTestItem(overrides: Partial<NormativeCatalogItem> = {}): NormativeCatalogItem {
  return {
    id: "norm-test-base",
    code: "Res. test",
    kind: "norma",
    kindLabel: "Norma",
    legalBinding: "obligatoria_legal",
    authority: "ICA",
    jurisdiction: "Colombia",
    title: "Ítem de prueba",
    version: "2026.12",
    applicableScope: "Solo pruebas automatizadas.",
    publishedAt: null,
    effectiveFrom: null,
    lastVerifiedAt: null,
    verifiedBy: null,
    verificationStatus: "pendiente",
    sourceKind: "documento_especifico",
    updateFrequencyLabel: "Puntual",
    species: ["gallina"],
    module: "produccion",
    moduleLabel: "Producción",
    appRoute: "/produccion",
    appRouteLabel: "Producción",
    sourceUrl: "https://example.gov.co/",
    sourceLabel: "Ejemplo",
    summary: "Resumen de prueba.",
    keyReferences: ["Ref 1"],
    complianceChecklist: ["Check 1"],
    ginaPrompts: ["Prompt 1"],
    ...overrides,
  };
}

describe("Repositorio catálogo normativo", () => {
  afterAll(async () => {
    await controlDb.delete(normativeCatalogItems).where(eq(normativeCatalogItems.id, "norm-ntc-1240"));
    invalidateNormativeCatalogCache();
  });

  it("tabla vacía → database_empty explícito", async () => {
    await controlDb.execute(sql.raw("DELETE FROM normative_catalog_items"));
    invalidateNormativeCatalogCache();

    const snapshot = await getNormativeCatalogSnapshot({ bypassCache: true });
    expect(snapshot.source).toBe("database_empty");
    expect(snapshot.items).toHaveLength(0);
    expect(snapshot.syncedAt).toBeNull();
  });

  it("usa la BD cuando hay filas publicadas y preserva la merge de ítems custom", async () => {
    await syncNormativeCatalogFromPayload({
      items: [makeTestItem({ title: "Título editado sin deploy", version: "2026.12-EDIT" })],
    });
    invalidateNormativeCatalogCache();

    const snapshot = await getNormativeCatalogSnapshot({ bypassCache: true });
    expect(snapshot.source).toBe("database");
    expect(snapshot.items[0].title).toBe("Título editado sin deploy");

    const custom = [makeTestItem({ id: "custom-test", code: "Protocolo propio" })];
    const meta = await getNormativeCatalogMetaAsync("2026-12-20", custom, "2026-12-20");
    expect(meta.items[0].isCustom).toBe(true);
    expect(meta.totalItems).toBe(2);
    expect(meta.version).toBeTruthy();
  });
});

describe("POST /api/superadmin/normativa/sync", () => {
  const TEST_FARM_ID = "00000000-0000-0000-0000-000000000001";

  afterAll(async () => {
    await controlDb.delete(normativeCatalogItems);
    invalidateNormativeCatalogCache();
  });

  it("siembra desde el dump canónico con mode=seed_local y responde el conteo", async () => {
    await controlDb.execute(sql.raw("DELETE FROM normative_catalog_items"));
    invalidateNormativeCatalogCache();

    const authSpy = vi.spyOn(authMod, "getSessionUser").mockResolvedValue({
      id: "super-1",
      role: "superadmin",
      farmId: TEST_FARM_ID,
    } as any);
    const permSpy = vi.spyOn(superadminMod, "canManagePlatformTenants").mockReturnValue(true);

    const res = await syncPOST(
      new NextRequest("http://localhost/api/superadmin/normativa/sync", {
        method: "POST",
        body: JSON.stringify({ mode: "seed_local" }),
        headers: { "Content-Type": "application/json" },
      }),
    );
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.ok).toBe(true);
    expect(json.mode).toBe("seed_local");
    expect(json.itemsCount).toBe(CANONICAL_ITEMS);

    authSpy.mockRestore();
    permSpy.mockRestore();
  });

  it("rechaza no-superadmin con 403", async () => {
    const authSpy = vi.spyOn(authMod, "getSessionUser").mockResolvedValue({
      id: "user-1",
      role: "admin",
      farmId: TEST_FARM_ID,
    } as any);
    const permSpy = vi.spyOn(superadminMod, "canManagePlatformTenants").mockReturnValue(false);

    const res = await syncPOST(
      new NextRequest("http://localhost/api/superadmin/normativa/sync", {
        method: "POST",
        body: JSON.stringify({ mode: "seed_local" }),
        headers: { "Content-Type": "application/json" },
      }),
    );
    expect(res.status).toBe(403);

    authSpy.mockRestore();
    permSpy.mockRestore();
  });
});

describe("Corpus de conocimiento del agente", () => {
  afterAll(async () => {
    await controlDb.delete(normativeCatalogItems);
    invalidateNormativeCatalogCache();
  });

  it("el corpus de Gina refleja el catálogo sembrado/sincronizado en BD sin reiniciar el proceso", async () => {
    await controlDb.execute(sql.raw("DELETE FROM normative_catalog_items"));
    invalidateNormativeCatalogCache();

    const seeded = await seedNormativeCatalogIfEmpty();
    expect(seeded.seeded).toBe(true);
    expect(seeded.itemsCount).toBe(CANONICAL_ITEMS);
    invalidateNormativeCatalogCache();

    const fromDb = await getKnowledgeCorpus();
    expect(fromDb.some((d) => d.id === "catalogo:norm-ntc-1240")).toBe(true);

    await syncNormativeCatalogFromPayload({
      items: [
        makeTestItem({ id: "norm-ntc-1240", title: "Título sincronizado sin deploy" }),
      ],
    });
    invalidateNormativeCatalogCache();

    const afterSync = await getKnowledgeCorpus();
    expect(afterSync.some((d) => d.title.includes("Título sincronizado sin deploy"))).toBe(true);
  });
});