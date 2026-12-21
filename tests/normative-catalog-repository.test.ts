import { afterAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { controlDb } from "@/db/control";
import { normativeCatalogItems } from "@/db/schema";
import {
  getNormativeCatalogSnapshot,
  getNormativeCatalogMetaAsync,
  invalidateNormativeCatalogCache,
  syncNormativeCatalogFromPayload,
} from "@/lib/normative-catalog-repository";
import { NORMATIVE_CATALOG, NORMATIVE_CATALOG_VERSION } from "@/lib/normative-catalog";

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