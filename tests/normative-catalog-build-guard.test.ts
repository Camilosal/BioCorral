import { describe, expect, it, vi } from "vitest";
import { controlDb } from "@/db/control";
import {
  getNormativeCatalogMetaAsync,
  getNormativeCatalogSnapshot,
  invalidateNormativeCatalogCache,
} from "@/lib/normative-catalog-repository";

// El prerender estático de /bitacora/[slug] (generateStaticParams) ejecuta
// getNormativeCatalogSnapshot durante `next build`, donde el contenedor de
// build NO recibe CONTROL_DATABASE_URL (el Dockerfile solo pasa un
// DATABASE_URL dummy) y la tabla normative_catalog_items aún no existe en
// prod (nace con la migración 0049, aplicada post-build). Sin guard, el
// runtimePool lanza "CONTROL_DATABASE_URL es obligatorio" y el build muere.
// El guard devuelve database_empty explícito (sin fallback stale, coherente
// con el ruling DB-only) SOLO en fase de build; el runtime no cambia.

const BUILD_PHASE = "phase-production-build";

async function withBuildPhase(fn: () => Promise<void>): Promise<void> {
  const originalPhase = process.env.NEXT_PHASE;
  process.env.NEXT_PHASE = BUILD_PHASE;
  invalidateNormativeCatalogCache();
  try {
    await fn();
  } finally {
    if (originalPhase === undefined) delete process.env.NEXT_PHASE;
    else process.env.NEXT_PHASE = originalPhase;
    invalidateNormativeCatalogCache();
  }
}

describe("normative catalog — guard de fase de build (prerender sin credenciales de control)", () => {
  it("en fase de build devuelve database_empty sin consultar la BD", async () => {
    const selectSpy = vi.spyOn(controlDb, "select");
    await withBuildPhase(async () => {
      const snapshot = await getNormativeCatalogSnapshot({ bypassCache: true });
      expect(snapshot.source).toBe("database_empty");
      expect(snapshot.items).toEqual([]);
      expect(snapshot.syncedAt).toBeNull();
      expect(selectSpy).not.toHaveBeenCalled();
    });
    selectSpy.mockRestore();
  });

  it("getNormativeCatalogMetaAsync tampoco toca la BD en fase de build", async () => {
    const selectSpy = vi.spyOn(controlDb, "select");
    await withBuildPhase(async () => {
      const meta = await getNormativeCatalogMetaAsync();
      expect(meta).toBeDefined();
      expect(selectSpy).not.toHaveBeenCalled();
    });
    selectSpy.mockRestore();
  });
});