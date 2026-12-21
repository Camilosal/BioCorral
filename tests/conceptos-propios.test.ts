import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db, pool } from "@/db";
import { costAllocations, financeConceptFamilies, purchaseProducts, transactions } from "@/db/schema";
import { runWithFarmContext } from "@/db/tenant-context";
import { runPendingMigrations } from "@/db/migrate-prod";
import * as authMod from "@/lib/auth";
import { POST as registerFarm } from "@/app/api/auth/register/route";
import { purgeTestFarm } from "./helpers";
import {
  GET as listOwnConcepts,
  POST as createOwnConcept,
  PUT as updateOwnConcept,
  DELETE as deleteOwnConcept,
} from "@/app/api/configuracion/conceptos-propios/route";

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

describe("API tenant de conceptos propios (LOC-###)", () => {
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
      farmName: `Finca LOC ${suffix}`,
      ownerName: "Dueño de Prueba",
      username: `owner_${suffix}`,
      password: "ClaveSegura123",
      acceptLegal: true,
    }));
    expect(res.status).toBe(201);
    const body = await res.json();
    const farmId = String(body.farmId);
    createdFarmIds.push(farmId);
    return farmId;
  }

  it("POST crea LOC-001 y LOC-002 con numeración por granja; GET solo lista LOC propios", async () => {
    const farmId = await registerTestFarm();
    vi.mocked(authMod.getSessionUser).mockResolvedValue(ownerSession(farmId));

    const first = await createOwnConcept(jsonRequest("POST", "/api/configuracion/conceptos-propios", {
      kind: "egresos",
      name: "Compra de mangueras de riego",
      family: "07 Equipos e infraestructura",
      treatment: "VARIABLE",
      driver: "EVENTO",
      priority: "P2",
      costUnit: "unidad",
      note: "Reemplazo anual de líneas de riego",
    }));
    expect(first.status).toBe(201);
    expect((await first.json()).code).toBe("LOC-001");

    const second = await createOwnConcept(jsonRequest("POST", "/api/configuracion/conceptos-propios", {
      kind: "egresos",
      name: "Certificado ICA",
      family: "16 Administración y TIC",
      treatment: "FIJO",
      driver: "UNIDAD_MENSUAL",
    }));
    expect(second.status).toBe(201);
    expect((await second.json()).code).toBe("LOC-002");

    const list = await listOwnConcepts(
      new NextRequest(`http://localhost/api/configuracion/conceptos-propios?kind=egresos`),
    );
    expect(list.status).toBe(200);
    const body = await list.json();
    expect(body.concepts.map((c: { code: string }) => c.code)).toEqual(["LOC-001", "LOC-002"]);
    const firstRow = body.concepts[0];
    expect(firstRow.name).toBe("Compra de mangueras de riego");
    expect(firstRow.family).toBe("07 Equipos e infraestructura");
    expect(firstRow.treatment).toBe("VARIABLE");
    expect(firstRow.driver).toBe("EVENTO");
    expect(firstRow.priority).toBe("P2");
    expect(firstRow.isActive).toBe(true);
    expect(typeof firstRow.usos).toBe("number");
    expect(firstRow.usos).toBe(0);

    // Un LOC capex de la misma granja no contamina la lista de egresos.
    const capex = await createOwnConcept(jsonRequest("POST", "/api/configuracion/conceptos-propios", {
      kind: "capex",
      name: "Bebedero automático propio",
      family: "01 Infraestructura avícola",
      classification: "CAPEX_DEPRECIABLE",
      destination: "Compartido",
    }));
    expect(capex.status).toBe(201);
    expect((await capex.json()).code).toBe("LOC-001"); // numeración capex independiente

    const egresosList = await listOwnConcepts(
      new NextRequest("http://localhost/api/configuracion/conceptos-propios?kind=egresos"),
    );
    const egresosBody = await egresosList.json();
    expect(egresosBody.concepts.map((c: { code: string }) => c.code)).toEqual(["LOC-001", "LOC-002"]);
  });

  it("PUT y DELETE de un LOC ajeno responden 404 (aislamiento cross-tenant)", async () => {
    const farmA = await registerTestFarm();
    const farmB = await registerTestFarm();

    vi.mocked(authMod.getSessionUser).mockResolvedValue(ownerSession(farmA));
    const created = await createOwnConcept(jsonRequest("POST", "/api/configuracion/conceptos-propios", {
      kind: "egresos",
      name: "Concepto de la granja A",
      family: "26 Otros",
      treatment: "VARIABLE",
      driver: "EVENTO",
    }));
    expect(created.status).toBe(201);

    vi.mocked(authMod.getSessionUser).mockResolvedValue(ownerSession(farmB));
    const put = await updateOwnConcept(jsonRequest("PUT", "/api/configuracion/conceptos-propios", {
      kind: "egresos",
      code: "LOC-001",
      name: "Intento de secuestro",
    }));
    expect(put.status).toBe(404);

    const del = await deleteOwnConcept(jsonRequest("DELETE", "/api/configuracion/conceptos-propios", {
      kind: "egresos",
      code: "LOC-001",
    }));
    expect(del.status).toBe(404);

    // El LOC de la granja A sigue intacto.
    vi.mocked(authMod.getSessionUser).mockResolvedValue(ownerSession(farmA));
    const list = await listOwnConcepts(
      new NextRequest("http://localhost/api/configuracion/conceptos-propios?kind=egresos"),
    );
    const body = await list.json();
    expect(body.concepts).toHaveLength(1);
    expect(body.concepts[0].name).toBe("Concepto de la granja A");
  });

  it("valida vocabularios y nombre: treatment inventado, driver y nombre inválidos → 400", async () => {
    const farmId = await registerTestFarm();
    vi.mocked(authMod.getSessionUser).mockResolvedValue(ownerSession(farmId));

    const badTreatment = await createOwnConcept(jsonRequest("POST", "/api/configuracion/conceptos-propios", {
      kind: "egresos",
      name: "Concepto inventado",
      family: "26 Otros",
      treatment: "INVENTADO",
      driver: "EVENTO",
    }));
    expect(badTreatment.status).toBe(400);

    const badDriver = await createOwnConcept(jsonRequest("POST", "/api/configuracion/conceptos-propios", {
      kind: "egresos",
      name: "Concepto inventado",
      family: "26 Otros",
      treatment: "VARIABLE",
      driver: "TELEPATIA",
    }));
    expect(badDriver.status).toBe(400);

    const emptyName = await createOwnConcept(jsonRequest("POST", "/api/configuracion/conceptos-propios", {
      kind: "egresos",
      name: "   ",
      family: "26 Otros",
      treatment: "VARIABLE",
      driver: "EVENTO",
    }));
    expect(emptyName.status).toBe(400);

    const longName = await createOwnConcept(jsonRequest("POST", "/api/configuracion/conceptos-propios", {
      kind: "egresos",
      name: "x".repeat(151),
      family: "26 Otros",
      treatment: "VARIABLE",
      driver: "EVENTO",
    }));
    expect(longName.status).toBe(400);

    const badKind = await createOwnConcept(jsonRequest("POST", "/api/configuracion/conceptos-propios", {
      kind: "ingresos",
      name: "Concepto",
      family: "26 Otros",
      treatment: "VARIABLE",
      driver: "EVENTO",
    }));
    expect(badKind.status).toBe(400);
  });

  it("RBAC: sesión operario recibe 403 en mutaciones", async () => {
    const farmId = await registerTestFarm();
    const operarioSession = {
      id: "oper-1",
      username: "oper",
      name: "Operario",
      role: "operario",
      farmId,
      homeFarmId: farmId,
    };
    vi.mocked(authMod.getSessionUser).mockResolvedValue(operarioSession);

    const post = await createOwnConcept(jsonRequest("POST", "/api/configuracion/conceptos-propios", {
      kind: "egresos",
      name: "No debe crearse",
      family: "26 Otros",
      treatment: "VARIABLE",
      driver: "EVENTO",
    }));
    expect(post.status).toBe(403);

    const put = await updateOwnConcept(jsonRequest("PUT", "/api/configuracion/conceptos-propios", {
      kind: "egresos",
      code: "LOC-001",
      name: "No debe editarse",
    }));
    expect(put.status).toBe(403);

    const del = await deleteOwnConcept(jsonRequest("DELETE", "/api/configuracion/conceptos-propios", {
      kind: "egresos",
      code: "LOC-001",
    }));
    expect(del.status).toBe(403);

    // Ningún LOC quedó creado por el operario.
    vi.mocked(authMod.getSessionUser).mockResolvedValue(ownerSession(farmId));
    const list = await listOwnConcepts(
      new NextRequest("http://localhost/api/configuracion/conceptos-propios?kind=egresos"),
    );
    const body = await list.json();
    expect(body.concepts).toHaveLength(0);
  });

  it("PUT edita un LOC propio (200) y responde 404 si el código no existe", async () => {
    const farmId = await registerTestFarm();
    vi.mocked(authMod.getSessionUser).mockResolvedValue(ownerSession(farmId));

    const created = await createOwnConcept(jsonRequest("POST", "/api/configuracion/conceptos-propios", {
      kind: "egresos",
      name: "Nombre original",
      family: "26 Otros",
      treatment: "VARIABLE",
      driver: "EVENTO",
    }));
    expect(created.status).toBe(201);
    const { code } = await created.json();

    const updated = await updateOwnConcept(jsonRequest("PUT", "/api/configuracion/conceptos-propios", {
      kind: "egresos",
      code,
      name: "Nombre corregido",
      priority: "P1",
      isActive: false,
    }));
    expect(updated.status).toBe(200);

    const list = await listOwnConcepts(
      new NextRequest("http://localhost/api/configuracion/conceptos-propios?kind=egresos"),
    );
    const body = await list.json();
    expect(body.concepts[0].name).toBe("Nombre corregido");
    expect(body.concepts[0].priority).toBe("P1");
    expect(body.concepts[0].isActive).toBe(false);

    const missing = await updateOwnConcept(jsonRequest("PUT", "/api/configuracion/conceptos-propios", {
      kind: "egresos",
      code: "LOC-999",
      name: "Fantasma",
    }));
    expect(missing.status).toBe(404);
  });

  it("DELETE bloquea con historia (409) y permite sin historia (200)", async () => {
    const farmId = await registerTestFarm();
    vi.mocked(authMod.getSessionUser).mockResolvedValue(ownerSession(farmId));

    const created = await createOwnConcept(jsonRequest("POST", "/api/configuracion/conceptos-propios", {
      kind: "egresos",
      name: "Concepto con historia",
      family: "26 Otros",
      treatment: "VARIABLE",
      driver: "EVENTO",
    }));
    expect(created.status).toBe(201);
    const { code } = await created.json();

    await runWithFarmContext(farmId, async () => {
      await db.insert(transactions).values({
        farmId,
        date: "2026-12-21",
        type: "egreso",
        category: "otros",
        description: "Transacción dummy para probar el guard de borrado",
        amount: "1000",
        expenseCatalogId: code,
      });
    });

    const blocked = await deleteOwnConcept(jsonRequest("DELETE", "/api/configuracion/conceptos-propios", {
      kind: "egresos",
      code,
    }));
    expect(blocked.status).toBe(409);
    const blockedBody = await blocked.json();
    expect(blockedBody.usos).toBeGreaterThan(0);

    // Sin historia se borra.
    await runWithFarmContext(farmId, async () => {
      await db.delete(transactions).where(eq(transactions.farmId, farmId));
    });
    const removed = await deleteOwnConcept(jsonRequest("DELETE", "/api/configuracion/conceptos-propios", {
      kind: "egresos",
      code,
    }));
    expect(removed.status).toBe(200);

    const missing = await deleteOwnConcept(jsonRequest("DELETE", "/api/configuracion/conceptos-propios", {
      kind: "egresos",
      code,
    }));
    expect(missing.status).toBe(404);
  });

  it("DELETE bloquea 409 con usos SOLO en cost_allocations, purchase_products y transactions.capex_catalog_id", async () => {
    const farmId = await registerTestFarm();
    vi.mocked(authMod.getSessionUser).mockResolvedValue(ownerSession(farmId));

    const created = await createOwnConcept(jsonRequest("POST", "/api/configuracion/conceptos-propios", {
      kind: "egresos",
      name: "Gasto con usos indirectos",
      family: "26 Otros",
      treatment: "VARIABLE",
      driver: "EVENTO",
    }));
    expect(created.status).toBe(201);
    const { code } = await created.json();

    // Uso exclusivo en cost_allocations (prorrateos): debe bloquear el borrado.
    await runWithFarmContext(farmId, async () => {
      await db.insert(costAllocations).values({
        farmId,
        date: "2026-12-21",
        title: "Prorrateo de prueba del guard 409",
        totalAmount: "1000",
        expenseCatalogId: code,
      });
    });
    const blockedAlloc = await deleteOwnConcept(jsonRequest("DELETE", "/api/configuracion/conceptos-propios", {
      kind: "egresos",
      code,
    }));
    expect(blockedAlloc.status).toBe(409);
    expect((await blockedAlloc.json()).usos).toBeGreaterThan(0);
    await runWithFarmContext(farmId, async () => {
      await db.delete(costAllocations).where(and(
        eq(costAllocations.farmId, farmId),
        eq(costAllocations.expenseCatalogId, code),
      ));
    });

    // Uso exclusivo en purchase_products (productos frecuentes de compra).
    await runWithFarmContext(farmId, async () => {
      await db.insert(purchaseProducts).values({
        farmId,
        name: "Producto con concepto propio",
        expenseCategory: "otros",
        expenseCatalogId: code,
      });
    });
    const blockedPurchase = await deleteOwnConcept(jsonRequest("DELETE", "/api/configuracion/conceptos-propios", {
      kind: "egresos",
      code,
    }));
    expect(blockedPurchase.status).toBe(409);
    expect((await blockedPurchase.json()).usos).toBeGreaterThan(0);
    await runWithFarmContext(farmId, async () => {
      await db.delete(purchaseProducts).where(and(
        eq(purchaseProducts.farmId, farmId),
        eq(purchaseProducts.expenseCatalogId, code),
      ));
    });

    // Sin usos restantes el LOC se borra.
    const removed = await deleteOwnConcept(jsonRequest("DELETE", "/api/configuracion/conceptos-propios", {
      kind: "egresos",
      code,
    }));
    expect(removed.status).toBe(200);

    // Capex: uso exclusivo en transactions.capex_catalog_id (compras cash de activos).
    const capexCreated = await createOwnConcept(jsonRequest("POST", "/api/configuracion/conceptos-propios", {
      kind: "capex",
      name: "Capex con compra cash",
      family: "01 Infraestructura avícola",
      classification: "CAPEX_DEPRECIABLE",
    }));
    expect(capexCreated.status).toBe(201);
    const capexCode = (await capexCreated.json()).code;

    await runWithFarmContext(farmId, async () => {
      await db.insert(transactions).values({
        farmId,
        date: "2026-12-21",
        type: "egreso",
        category: "otros",
        description: "Compra cash de activo con capex_catalog_id",
        amount: "1000",
        capexCatalogId: capexCode,
      });
    });
    const blockedCapex = await deleteOwnConcept(jsonRequest("DELETE", "/api/configuracion/conceptos-propios", {
      kind: "capex",
      code: capexCode,
    }));
    expect(blockedCapex.status).toBe(409);
    expect((await blockedCapex.json()).usos).toBeGreaterThan(0);

    await runWithFarmContext(farmId, async () => {
      await db.delete(transactions).where(and(
        eq(transactions.farmId, farmId),
        eq(transactions.capexCatalogId, capexCode),
      ));
    });
    const removedCapex = await deleteOwnConcept(jsonRequest("DELETE", "/api/configuracion/conceptos-propios", {
      kind: "capex",
      code: capexCode,
    }));
    expect(removedCapex.status).toBe(200);
  });

  it("POST con newFamily crea familia propia T<nn> en la granja", async () => {
    const farmId = await registerTestFarm();
    vi.mocked(authMod.getSessionUser).mockResolvedValue(ownerSession(farmId));

    const first = await createOwnConcept(jsonRequest("POST", "/api/configuracion/conceptos-propios", {
      kind: "egresos",
      name: "Concepto de familia nueva",
      family: "Familia Propia Uno",
      treatment: "VARIABLE",
      driver: "EVENTO",
      newFamily: "Familia Propia Uno",
    }));
    expect(first.status).toBe(201);

    const second = await createOwnConcept(jsonRequest("POST", "/api/configuracion/conceptos-propios", {
      kind: "egresos",
      name: "Otro concepto de familia nueva",
      family: "Familia Propia Dos",
      treatment: "FIJO",
      driver: "MES",
      newFamily: "Familia Propia Dos",
    }));
    expect(second.status).toBe(201);

    const families = await runWithFarmContext(farmId, async () =>
      db
        .select({ code: financeConceptFamilies.code, name: financeConceptFamilies.name })
        .from(financeConceptFamilies)
        .where(eq(financeConceptFamilies.farmId, farmId)),
    );
    expect(families.map((f) => f.code).sort()).toEqual(["T01", "T02"]);
    expect(families.map((f) => f.name).sort()).toEqual(["Familia Propia Dos", "Familia Propia Uno"]);
  });
});