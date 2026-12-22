import { afterAll, describe, expect, it, vi } from "vitest";
import { eq, sql } from "drizzle-orm";
import { NextRequest } from "next/server";
import * as authMod from "@/lib/auth";
import * as superadminMod from "@/lib/superadmin-tenants";
import { controlDb } from "@/db/control";
import { icaVademecumItems, epidemiologicalAlerts } from "@/db/schema";
import {
  getIcaVademecumSnapshot,
  invalidateIcaVademecumCache,
  syncIcaVademecumFromPayload,
  findIcaDrugByProductAsync,
  getEpidemiologicalAlertsAsync,
} from "@/lib/ica-vademecum-repository";
import { POST as syncPOST } from "@/app/api/superadmin/ica-vademecum/sync/route";

// Conteos canónicos del dump db/seed/ica-vademecum-canonical.sql (vademécum + boletines).
const CANONICAL_ITEMS = 17;
const CANONICAL_ALERTS = 6;

describe("Repositorio vademécum ICA + alertas epidemiológicas", () => {
  afterAll(async () => {
    await controlDb.delete(icaVademecumItems).where(eq(icaVademecumItems.id, "ica-tylosina-20"));
    await controlDb.delete(epidemiologicalAlerts).where(eq(epidemiologicalAlerts.id, "epi-newcastle-zona-centro"));
    invalidateIcaVademecumCache();
  });

  it("tabla vacía → database_empty explícito", async () => {
    await controlDb.execute(sql.raw("DELETE FROM ica_vademecum_items"));
    await controlDb.execute(sql.raw("DELETE FROM epidemiological_alerts"));
    invalidateIcaVademecumCache();

    const snapshot = await getIcaVademecumSnapshot({ bypassCache: true });
    expect(snapshot.source).toBe("database_empty");
    expect(snapshot.items).toHaveLength(0);
    expect(snapshot.alerts).toHaveLength(0);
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

describe("POST /api/superadmin/ica-vademecum/sync", () => {
  const TEST_FARM_ID = "00000000-0000-0000-0000-000000000001";

  afterAll(async () => {
    await controlDb.delete(icaVademecumItems);
    await controlDb.delete(epidemiologicalAlerts);
    invalidateIcaVademecumCache();
  });

  it("siembra desde el dump canónico con mode=seed_local y responde los conteos", async () => {
    await controlDb.execute(sql.raw("DELETE FROM ica_vademecum_items"));
    await controlDb.execute(sql.raw("DELETE FROM epidemiological_alerts"));
    invalidateIcaVademecumCache();

    const authSpy = vi.spyOn(authMod, "getSessionUser").mockResolvedValue({
      id: "super-1",
      role: "superadmin",
      farmId: TEST_FARM_ID,
    } as any);
    const permSpy = vi.spyOn(superadminMod, "canManagePlatformTenants").mockReturnValue(true);

    const res = await syncPOST(
      new NextRequest("http://localhost/api/superadmin/ica-vademecum/sync", {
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
    expect(json.alertsCount).toBe(CANONICAL_ALERTS);

    invalidateIcaVademecumCache();
    const snapshot = await getIcaVademecumSnapshot({ bypassCache: true });
    expect(snapshot.source).toBe("database");
    expect(snapshot.items).toHaveLength(CANONICAL_ITEMS);
    expect(snapshot.alerts).toHaveLength(CANONICAL_ALERTS);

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
      new NextRequest("http://localhost/api/superadmin/ica-vademecum/sync", {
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