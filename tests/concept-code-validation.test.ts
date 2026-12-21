import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import crypto from "node:crypto";
import { and } from "drizzle-orm";
import { db, pool } from "@/db";
import { appSettings, transactions, farmAssets } from "@/db/schema";
import { runWithFarmContext } from "@/db/tenant-context";
import { runPendingMigrations } from "@/db/migrate-prod";
import * as authMod from "@/lib/auth";
import { invalidateSettingsCache } from "@/lib/settings";
import { todayColombiaIso } from "@/lib/date-validation";
import { eq } from "drizzle-orm";
import { POST as registerFarm } from "@/app/api/auth/register/route";
import { POST as finanzasPOST } from "@/app/api/finanzas/finanzas/route";
import { POST as activosPOST } from "@/app/api/operaciones/activos/route";
import { POST as createOwnConcept, PUT as updateOwnConcept } from "@/app/api/configuracion/conceptos-propios/route";
import { purgeTestFarm } from "./helpers";

function ownerSession(farmId: string) {
  return {
    id: "test-user",
    username: "test",
    name: "Test",
    role: "propietario",
    farmId,
    homeFarmId: farmId,
  };
}

function jsonRequest(method: string, url: string, body?: unknown): NextRequest {
  return new NextRequest(`http://localhost${url}`, {
    method,
    headers: { "Content-Type": "application/json" },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

describe("Validación de códigos de concepto en escrituras (Task 6)", () => {
  const createdFarmIds: string[] = [];

  beforeAll(async () => {
    await runPendingMigrations(pool);
  });

  afterEach(async () => {
    vi.mocked(authMod.getSessionUser).mockResolvedValue({
      id: "test-user",
      username: "test",
      name: "Test User",
      role: "admin",
      farmId: "00000000-0000-0000-0000-000000000001",
    });
    for (const farmId of createdFarmIds) {
      await purgeTestFarm(farmId);
    }
    createdFarmIds.length = 0;
  });

  afterAll(async () => {
    await pool.end();
  });

  async function registerTestFarm(): Promise<string> {
    const suffix = crypto.randomBytes(4).toString("hex");
    const res = await registerFarm(jsonRequest("POST", "/api/auth/register", {
      farmName: `Finca Validación ${suffix}`,
      ownerName: "Dueño de Prueba",
      username: `owner_${suffix}`,
      password: "ClaveSegura123",
      acceptLegal: true,
    }));
    expect(res.status).toBe(201);
    const body = await res.json();
    const farmId = String(body.farmId);
    createdFarmIds.push(farmId);
    // Las escrituras de finanzas exigen parámetros maestros confirmados (428 si faltan).
    await runWithFarmContext(farmId, async () => {
      await db.update(appSettings).set({ confirmedAt: new Date() }).where(eq(appSettings.farmId, farmId));
    });
    invalidateSettingsCache();
    return farmId;
  }

  async function createEgresosLoc(farmId: string, name: string): Promise<string> {
    vi.mocked(authMod.getSessionUser).mockResolvedValue(ownerSession(farmId));
    const res = await createOwnConcept(jsonRequest("POST", "/api/configuracion/conceptos-propios", {
      kind: "egresos",
      name,
      family: "26 Otros",
      treatment: "VARIABLE",
      driver: "EVENTO",
    }));
    expect(res.status).toBe(201);
    return String((await res.json()).code);
  }

  it("(a) transacción con expenseCatalogId LOC propio → 2xx y persiste el código", async () => {
    const farmId = await registerTestFarm();
    const locCode = await createEgresosLoc(farmId, "Mangueras de riego propias");
    expect(locCode).toBe("LOC-001");
    vi.mocked(authMod.getSessionUser).mockResolvedValue(ownerSession(farmId));

    const res = await finanzasPOST(jsonRequest("POST", "/api/finanzas/finanzas", {
      date: todayColombiaIso(),
      type: "egreso",
      category: "Otro egreso",
      description: "Registro con concepto propio",
      amount: "50000",
      expenseCatalogId: locCode,
    }));
    expect(res.status).toBe(201);
    const created = await res.json();
    expect(created.expenseCatalogId).toBe("LOC-001");

    const [stored] = await db
      .select()
      .from(transactions)
      .where(and(eq(transactions.farmId, farmId), eq(transactions.id, created.id)));
    expect(stored.expenseCatalogId).toBe("LOC-001");
  });

  it("(b) LOC de OTRA granja → 400 (aislamiento cross-tenant)", async () => {
    const farmWithLoc = await registerTestFarm();
    await createEgresosLoc(farmWithLoc, "Concepto que no le pertenece a nadie más");
    const farmWithoutLoc = await registerTestFarm();
    vi.mocked(authMod.getSessionUser).mockResolvedValue(ownerSession(farmWithoutLoc));

    const res = await finanzasPOST(jsonRequest("POST", "/api/finanzas/finanzas", {
      date: todayColombiaIso(),
      type: "egreso",
      category: "Otro egreso",
      description: "Intento de usar LOC ajeno",
      amount: "50000",
      expenseCatalogId: "LOC-001",
    }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain("LOC-001");
  });

  it("(c) código CST inexistente (CST-999) → 400", async () => {
    const farmId = await registerTestFarm();
    vi.mocked(authMod.getSessionUser).mockResolvedValue(ownerSession(farmId));

    const res = await finanzasPOST(jsonRequest("POST", "/api/finanzas/finanzas", {
      date: todayColombiaIso(),
      type: "egreso",
      category: "Otro egreso",
      description: "Código fantasma",
      amount: "50000",
      expenseCatalogId: "CST-999",
    }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain("CST-999");
  });

  it("(d) código maestro (CST-001) → 2xx", async () => {
    const farmId = await registerTestFarm();
    vi.mocked(authMod.getSessionUser).mockResolvedValue(ownerSession(farmId));

    const res = await finanzasPOST(jsonRequest("POST", "/api/finanzas/finanzas", {
      date: todayColombiaIso(),
      type: "egreso",
      category: "01 Sanidad preventiva",
      description: "Vacunas adquiridas",
      amount: "80000",
      expenseCatalogId: "CST-001",
    }));
    expect(res.status).toBe(201);
    const created = await res.json();
    expect(created.expenseCatalogId).toBe("CST-001");
  });

  it("(e) activo CAPEX con capexCatalogId LOC propio → 2xx y la transacción vinculada persiste LOC", async () => {
    const farmId = await registerTestFarm();
    vi.mocked(authMod.getSessionUser).mockResolvedValue(ownerSession(farmId));
    const capex = await createOwnConcept(jsonRequest("POST", "/api/configuracion/conceptos-propios", {
      kind: "capex",
      name: "Bebedero automático propio",
      family: "01 Infraestructura avícola",
      classification: "CAPEX_DEPRECIABLE",
      destination: "Compartido",
    }));
    expect(capex.status).toBe(201);
    expect((await capex.json()).code).toBe("LOC-001");
    vi.mocked(authMod.getSessionUser).mockResolvedValue(ownerSession(farmId));

    const res = await activosPOST(jsonRequest("POST", "/api/operaciones/activos", {
      name: "Galpón propio con concepto LOC",
      capexCatalogId: "LOC-001",
      acquisitionDate: todayColombiaIso(),
      acquisitionCost: 5_000_000,
      recordCashPurchase: true,
    }));
    expect(res.status).toBe(201);
    const created = await res.json();
    expect(created.capexCatalogId).toBe("LOC-001");

    const [linkedTx] = await db
      .select()
      .from(transactions)
      .where(and(eq(transactions.farmId, farmId), eq(transactions.sourceId, created.id)));
    expect(linkedTx).toBeDefined();
    expect(linkedTx.capexCatalogId).toBe("LOC-001");

    const [asset] = await db
      .select()
      .from(farmAssets)
      .where(eq(farmAssets.id, created.id));
    expect(asset.capexCatalogId).toBe("LOC-001");
  });

  it("un LOC inactivo sigue siendo historia válida: transacción con LOC desactivado → 2xx", async () => {
    const farmId = await registerTestFarm();
    const locCode = await createEgresosLoc(farmId, "Concepto que se desactivará");
    vi.mocked(authMod.getSessionUser).mockResolvedValue(ownerSession(farmId));
    const deactivated = await updateOwnConcept(jsonRequest("PUT", "/api/configuracion/conceptos-propios", {
      kind: "egresos",
      code: locCode,
      isActive: false,
    }));
    expect(deactivated.status).toBe(200);

    const res = await finanzasPOST(jsonRequest("POST", "/api/finanzas/finanzas", {
      date: todayColombiaIso(),
      type: "egreso",
      category: "Otro egreso",
      description: "Gasto con concepto propio desactivado",
      amount: "30000",
      expenseCatalogId: locCode,
    }));
    expect(res.status).toBe(201);
  });

  it("activo CAPEX con código CAP inexistente → 400", async () => {
    const farmId = await registerTestFarm();
    vi.mocked(authMod.getSessionUser).mockResolvedValue(ownerSession(farmId));

    const res = await activosPOST(jsonRequest("POST", "/api/operaciones/activos", {
      name: "Equipo con código fantasma",
      capexCatalogId: "CAP-999",
      acquisitionCost: 100000,
    }));
    expect(res.status).toBe(400);
  });
});