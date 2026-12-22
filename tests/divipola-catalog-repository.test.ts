import { afterAll, describe, expect, it, vi } from "vitest";
import { eq, sql } from "drizzle-orm";
import { NextRequest } from "next/server";
import * as authMod from "@/lib/auth";
import * as superadminMod from "@/lib/superadmin-tenants";
import { controlDb } from "@/db/control";
import { divipolaMunicipalities } from "@/db/schema";
import {
  getDivipolaSnapshot,
  invalidateDivipolaCache,
  resolveZoneWithFallbackAsync,
  syncDivipolaFromPayload,
} from "@/lib/divipola-catalog-repository";
import { EmptyDivipolaCatalogError, resolveZoneWithFallback } from "@/lib/divipola-catalog";
import { POST as syncPOST } from "@/app/api/superadmin/divipola/sync/route";

// Conteo canónico del dump db/seed/divipola-municipalities-canonical.sql.
const CANONICAL_MUNICIPALITIES = 95;

describe("Repositorio DIVIPOLA", () => {
  afterAll(async () => {
    await controlDb.delete(divipolaMunicipalities).where(eq(divipolaMunicipalities.daneCode, "73001"));
    invalidateDivipolaCache();
  });

  it("tabla vacía → database_empty explícito", async () => {
    await controlDb.execute(sql.raw("DELETE FROM divipola_municipalities"));
    invalidateDivipolaCache();

    const snapshot = await getDivipolaSnapshot({ bypassCache: true });
    expect(snapshot.source).toBe("database_empty");
    expect(snapshot.municipalities).toHaveLength(0);
    expect(snapshot.departments).toHaveLength(0);
    expect(snapshot.syncedAt).toBeNull();
  });

  it("usa la BD y resuelve zona local con valores numéricos correctos", async () => {
    await syncDivipolaFromPayload({
      municipalities: [
        {
          daneCode: "73001",
          departmentCode: "73",
          department: "Tolima",
          municipality: "Ibagué",
          region: "Andina",
          latitude: 4.4389,
          longitude: -75.2322,
          altitudeMeters: 1285,
          thermalFloor: "Templado",
          avgTempC: 23.0,
          avgHumidityPct: 72,
          nearestMarketHub: "Plaza La 21 Ibagué",
        },
      ],
    });
    invalidateDivipolaCache();

    const snapshot = await getDivipolaSnapshot({ bypassCache: true });
    expect(snapshot.source).toBe("database");

    const zone = await resolveZoneWithFallbackAsync({ daneCode: "73001" });
    expect(zone.coverageScope).toBe("local");
    expect(zone.municipality.latitude).toBe(4.4389);
    expect(typeof zone.municipality.latitude).toBe("number");
  });

  it("catálogo vacío → EmptyDivipolaCatalogError explícito (no TypeError)", () => {
    // Regression: catálogo vacío debe lanzar error descriptivo en vez de TypeError opaco
    expect(() => resolveZoneWithFallback({}, [])).toThrow(EmptyDivipolaCatalogError);
    expect(() => resolveZoneWithFallback({}, [])).toThrow(/Catálogo DIVIPOLA vacío/);
    expect(() => resolveZoneWithFallback({ city: "Bogotá" }, [])).toThrow(EmptyDivipolaCatalogError);
    expect(() => resolveZoneWithFallback({ department: "Tolima" }, [])).toThrow(EmptyDivipolaCatalogError);
  });

  it("catálogo vacío vía async → propaga EmptyDivipolaCatalogError", async () => {
    await controlDb.execute(sql.raw("DELETE FROM divipola_municipalities"));
    invalidateDivipolaCache();

    await expect(resolveZoneWithFallbackAsync({ daneCode: "73001" })).rejects.toThrow(EmptyDivipolaCatalogError);
  });
});

describe("POST /api/superadmin/divipola/sync", () => {
  const TEST_FARM_ID = "00000000-0000-0000-0000-000000000001";

  afterAll(async () => {
    await controlDb.delete(divipolaMunicipalities);
    invalidateDivipolaCache();
  });

  it("siembra desde el dump canónico con mode=seed_local y responde el conteo", async () => {
    await controlDb.execute(sql.raw("DELETE FROM divipola_municipalities"));
    invalidateDivipolaCache();

    const authSpy = vi.spyOn(authMod, "getSessionUser").mockResolvedValue({
      id: "super-1",
      role: "superadmin",
      farmId: TEST_FARM_ID,
    } as any);
    const permSpy = vi.spyOn(superadminMod, "canManagePlatformTenants").mockReturnValue(true);

    const res = await syncPOST(
      new NextRequest("http://localhost/api/superadmin/divipola/sync", {
        method: "POST",
        body: JSON.stringify({ mode: "seed_local" }),
        headers: { "Content-Type": "application/json" },
      }),
    );
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.ok).toBe(true);
    expect(json.mode).toBe("seed_local");
    expect(json.municipalitiesCount).toBe(CANONICAL_MUNICIPALITIES);

    invalidateDivipolaCache();
    const snapshot = await getDivipolaSnapshot({ bypassCache: true });
    expect(snapshot.source).toBe("database");
    expect(snapshot.municipalities).toHaveLength(CANONICAL_MUNICIPALITIES);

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
      new NextRequest("http://localhost/api/superadmin/divipola/sync", {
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