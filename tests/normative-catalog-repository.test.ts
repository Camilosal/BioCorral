import { afterAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import * as authMod from "@/lib/auth";
import * as superadminMod from "@/lib/superadmin-tenants";
import { controlDb } from "@/db/control";
import { normativeCatalogItems } from "@/db/schema";
import {
  getNormativeCatalogSnapshot,
  getNormativeCatalogMetaAsync,
  invalidateNormativeCatalogCache,
  syncNormativeCatalogFromPayload,
} from "@/lib/normative-catalog-repository";
import { NORMATIVE_CATALOG, NORMATIVE_CATALOG_VERSION } from "@/lib/normative-catalog";
import { getKnowledgeCorpus } from "@/lib/agent/knowledge";
import { POST as syncPOST } from "@/app/api/superadmin/normativa/sync/route";

describe("Repositorio catálogo normativo", () => {
  afterAll(async () => {
    await controlDb.delete(normativeCatalogItems).where(eq(normativeCatalogItems.id, "norm-ntc-1240"));
    invalidateNormativeCatalogCache();
  });

  it("cae a seed_fallback con NORMATIVE_CATALOG cuando no hay filas", async () => {
    await controlDb.delete(normativeCatalogItems);
    invalidateNormativeCatalogCache();

    const snapshot = await getNormativeCatalogSnapshot({ bypassCache: true });
    expect(snapshot.source).toBe("seed_fallback");
    expect(snapshot.items).toHaveLength(NORMATIVE_CATALOG.length);
  });

  it("usa la BD cuando hay filas publicadas y preserva la merge de ítems custom", async () => {
    await syncNormativeCatalogFromPayload({
      items: [
        { ...NORMATIVE_CATALOG[0], title: "Título editado sin deploy", version: "2026.12-EDIT" },
      ],
    });
    invalidateNormativeCatalogCache();

    const snapshot = await getNormativeCatalogSnapshot({ bypassCache: true });
    expect(snapshot.source).toBe("database");
    expect(snapshot.items[0].title).toBe("Título editado sin deploy");

    const custom = [{ ...NORMATIVE_CATALOG[1], id: "custom-test", code: "Protocolo propio" }];
    const meta = await getNormativeCatalogMetaAsync("2026-12-20", custom as never[], "2026-12-20");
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

  it("siembra desde las constantes TS con mode=seed_local y responde ok", async () => {
    await controlDb.delete(normativeCatalogItems);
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
    expect(json.itemsCount).toBe(NORMATIVE_CATALOG.length);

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

  it("el corpus de Gina refleja el catálogo sincronizado en BD sin reiniciar el proceso", async () => {
    await controlDb.delete(normativeCatalogItems);
    invalidateNormativeCatalogCache();

    const fromSeed = await getKnowledgeCorpus();
    expect(fromSeed.some((d) => d.id === `catalogo:${NORMATIVE_CATALOG[0].id}`)).toBe(true);

    await syncNormativeCatalogFromPayload({
      items: [{ ...NORMATIVE_CATALOG[0], title: "Título sincronizado sin deploy" }],
    });
    invalidateNormativeCatalogCache();

    const fromDb = await getKnowledgeCorpus();
    expect(fromDb.some((d) => d.title.includes("Título sincronizado sin deploy"))).toBe(true);
  });
});
