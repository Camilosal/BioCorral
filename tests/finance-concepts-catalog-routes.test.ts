import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import crypto from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { db, pool } from "@/db";
import { financeCapexItems, financeConcepts, transactions } from "@/db/schema";
import { runWithFarmContext } from "@/db/tenant-context";
import { runPendingMigrations } from "@/db/migrate-prod";
import * as authMod from "@/lib/auth";
import { POST as registerFarm } from "@/app/api/auth/register/route";
import { GET as catalogoEgresosGET } from "@/app/api/finanzas/catalogo-egresos/route";
import { GET as catalogoCapexGET } from "@/app/api/operaciones/activos/catalogo-capex/route";
import { GET as finanzasGET } from "@/app/api/finanzas/finanzas/route";
import { POST as prorrateoPOST } from "@/app/api/finanzas/prorrateo/route";
import { POST as presupuestosPOST } from "@/app/api/presupuestos/route";
import { createLocalConcept, updateLocalConcept } from "@/lib/finance/concepts-db";
import { purgeTestFarm } from "./helpers";

const LOC_FAMILY = "99 Familia Prueba LOC";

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

function getRequest(url: string): NextRequest {
  return new NextRequest(`http://localhost${url}`);
}

function jsonRequest(method: string, url: string, body?: unknown): NextRequest {
  return new NextRequest(`http://localhost${url}`, {
    method,
    headers: { "Content-Type": "application/json" },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

describe("Rutas de catálogo/conceptos leen de BD con forma ampliada (Task 8)", () => {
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
      farmName: `Finca Rutas Conceptos ${suffix}`,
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

  it("GET catalogo-egresos retorna forma ampliada DB-backed: total, families y items con origin", async () => {
    const farmId = await registerTestFarm();
    const locCode = await runWithFarmContext(farmId, () =>
      createLocalConcept(farmId, "egresos", {
        name: "Mangueras de riego propias",
        family: LOC_FAMILY,
        treatment: "VARIABLE",
        driver: "EVENTO",
      }),
    );
    expect(locCode).toBe("LOC-001");
    vi.mocked(authMod.getSessionUser).mockResolvedValue(ownerSession(farmId));

    const res = await catalogoEgresosGET(getRequest("/api/finanzas/catalogo-egresos"));
    expect(res.status).toBe(200);
    const body = await res.json();

    expect(typeof body.total).toBe("number");
    expect(body.total).toBe(body.items.length);
    expect(Array.isArray(body.families)).toBe(true);
    // Cada item lleva origin maestro|propio
    expect(body.items.length).toBeGreaterThan(0);
    for (const item of body.items) {
      expect(["maestro", "propio"]).toContain(item.origin);
    }
    // El maestro global sigue presente con códigos CST
    const maestroItems = body.items.filter((i: { origin: string }) => i.origin === "maestro");
    expect(maestroItems.some((i: { id: string }) => i.id.startsWith("CST-"))).toBe(true);
    // El LOC propio de la granja aparece en su universo
    const loc = body.items.find((i: { id: string }) => i.id === locCode);
    expect(loc).toBeDefined();
    expect(loc.origin).toBe("propio");
    expect(loc.family).toBe(LOC_FAMILY);
    expect(loc.concept).toBe("Mangueras de riego propias");
    // Las familias se construyen desde los items DB (incluye la familia del LOC)
    expect(body.families.some((f: { name: string }) => f.name === LOC_FAMILY)).toBe(true);
    // Aislamiento cross-tenant: el LOC de otra granja no contamina
    const otherFarm = await registerTestFarm();
    vi.mocked(authMod.getSessionUser).mockResolvedValue(ownerSession(otherFarm));
    const otherRes = await catalogoEgresosGET(getRequest("/api/finanzas/catalogo-egresos"));
    const otherBody = await otherRes.json();
    expect(otherBody.items.some((i: { id: string }) => i.id === locCode)).toBe(false);
  });

  it("GET catalogo-capex retorna forma ampliada DB-backed con subfamilies y origin", async () => {
    const farmId = await registerTestFarm();
    const locCode = await runWithFarmContext(farmId, () =>
      createLocalConcept(farmId, "capex", {
        name: "Enfriador propio artesanal",
        family: "22 Equipos y maquinaria",
        classification: "CAPEX_DEPRECIABLE",
      }),
    );
    expect(locCode).toBe("LOC-001");
    vi.mocked(authMod.getSessionUser).mockResolvedValue(ownerSession(farmId));

    const res = await catalogoCapexGET(getRequest("/api/operaciones/activos/catalogo-capex"));
    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.total).toBe(body.items.length);
    expect(Array.isArray(body.families)).toBe(true);
    expect(Array.isArray(body.subfamilies)).toBe(true);
    expect(Array.isArray(body.destinations)).toBe(true);
    for (const item of body.items) {
      expect(["maestro", "propio"]).toContain(item.origin);
    }
    const loc = body.items.find((i: { id: string }) => i.id === locCode);
    expect(loc).toBeDefined();
    expect(loc.origin).toBe("propio");
    expect(loc.concept).toBe("Enfriador propio artesanal");
  });

  it("un LOC inactivo desaparece del picker (universo activo) pero la ruta sigue 200", async () => {
    const farmId = await registerTestFarm();
    await runWithFarmContext(farmId, () =>
      createLocalConcept(farmId, "egresos", {
        name: "Concepto que se desactiva",
        family: LOC_FAMILY,
        treatment: "VARIABLE",
        driver: "EVENTO",
      }),
    );
    await runWithFarmContext(farmId, () =>
      updateLocalConcept(farmId, "egresos", "LOC-001", { isActive: false }),
    );
    vi.mocked(authMod.getSessionUser).mockResolvedValue(ownerSession(farmId));

    const res = await catalogoEgresosGET(getRequest("/api/finanzas/catalogo-egresos"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.items.some((i: { id: string }) => i.id === "LOC-001")).toBe(false);
    expect(body.total).toBe(body.items.length);
  });

  it("Ruling 11: includeInactive=true en catalogo-egresos muestra LOC inactivos pero nunca maestros inactivos", async () => {
    const farmId = await registerTestFarm();
    await runWithFarmContext(farmId, () =>
      createLocalConcept(farmId, "egresos", {
        name: "Concepto propio desactivado",
        family: LOC_FAMILY,
        treatment: "VARIABLE",
        driver: "EVENTO",
      }),
    );
    await runWithFarmContext(farmId, () =>
      updateLocalConcept(farmId, "egresos", "LOC-001", { isActive: false }),
    );
    // Desactiva un maestro global (CST-001) para verificar que NUNCA se filtra.
    await db
      .update(financeConcepts)
      .set({ isActive: false })
      .where(and(isNull(financeConcepts.farmId), eq(financeConcepts.code, "CST-001")));
    try {
      vi.mocked(authMod.getSessionUser).mockResolvedValue(ownerSession(farmId));

      // Sin flag: comportamiento active-only intacto (LOC inactivo y maestro inactivo ausentes).
      const activeOnly = await catalogoEgresosGET(getRequest("/api/finanzas/catalogo-egresos"));
      const activeBody = await activeOnly.json();
      expect(activeBody.items.some((i: { id: string }) => i.id === "LOC-001")).toBe(false);
      expect(activeBody.items.some((i: { id: string }) => i.id === "CST-001")).toBe(false);

      // Con flag: el LOC inactivosigue visible (con isActive false) y el maestro inactivo NO aparece.
      const withFlag = await catalogoEgresosGET(getRequest("/api/finanzas/catalogo-egresos?includeInactive=true"));
      expect(withFlag.status).toBe(200);
      const body = await withFlag.json();
      const loc = body.items.find((i: { id: string }) => i.id === "LOC-001");
      expect(loc).toBeDefined();
      expect(loc.origin).toBe("propio");
      expect(loc.isActive).toBe(false);
      expect(body.items.some((i: { id: string }) => i.id === "CST-001")).toBe(false);
      // Los maestros activos siguen presentes.
      expect(body.items.some((i: { id: string; origin: string }) => i.origin === "maestro" && i.id !== "CST-001")).toBe(true);

      // Sin fuga cross-tenant: el LOC inactivos de otra granja no aparece con el flag.
      const otherFarm = await registerTestFarm();
      vi.mocked(authMod.getSessionUser).mockResolvedValue(ownerSession(otherFarm));
      const otherRes = await catalogoEgresosGET(getRequest("/api/finanzas/catalogo-egresos?includeInactive=true"));
      const otherBody = await otherRes.json();
      expect(otherBody.items.some((i: { id: string }) => i.id === "LOC-001")).toBe(false);
    } finally {
      await db
        .update(financeConcepts)
        .set({ isActive: true })
        .where(and(isNull(financeConcepts.farmId), eq(financeConcepts.code, "CST-001")));
    }
  });

  it("Ruling 11: includeInactive=true en catalogo-capex muestra LOC inactivos pero nunca maestros inactivos", async () => {
    const farmId = await registerTestFarm();
    await runWithFarmContext(farmId, () =>
      createLocalConcept(farmId, "capex", {
        name: "Activo propio desactivado",
        family: "22 Equipos y maquinaria",
        classification: "CAPEX_DEPRECIABLE",
      }),
    );
    await runWithFarmContext(farmId, () =>
      updateLocalConcept(farmId, "capex", "LOC-001", { isActive: false }),
    );
    await db
      .update(financeCapexItems)
      .set({ isActive: false })
      .where(and(isNull(financeCapexItems.farmId), eq(financeCapexItems.code, "CAP-001")));
    try {
      vi.mocked(authMod.getSessionUser).mockResolvedValue(ownerSession(farmId));

      const activeOnly = await catalogoCapexGET(getRequest("/api/operaciones/activos/catalogo-capex"));
      const activeBody = await activeOnly.json();
      expect(activeBody.items.some((i: { id: string }) => i.id === "LOC-001")).toBe(false);
      expect(activeBody.items.some((i: { id: string }) => i.id === "CAP-001")).toBe(false);

      const withFlag = await catalogoCapexGET(getRequest("/api/operaciones/activos/catalogo-capex?includeInactive=true"));
      expect(withFlag.status).toBe(200);
      const body = await withFlag.json();
      const loc = body.items.find((i: { id: string }) => i.id === "LOC-001");
      expect(loc).toBeDefined();
      expect(loc.origin).toBe("propio");
      expect(loc.isActive).toBe(false);
      expect(body.items.some((i: { id: string }) => i.id === "CAP-001")).toBe(false);
      expect(body.items.some((i: { id: string; origin: string }) => i.origin === "maestro" && i.id !== "CAP-001")).toBe(true);
    } finally {
      await db
        .update(financeCapexItems)
        .set({ isActive: true })
        .where(and(isNull(financeCapexItems.farmId), eq(financeCapexItems.code, "CAP-001")));
    }
  });

  it("POST prorrateo resuelve la familia del LOC desde BD (no heurística estática)", async () => {
    const farmId = await registerTestFarm();
    await runWithFarmContext(farmId, () =>
      createLocalConcept(farmId, "egresos", {
        name: "Gasto propio prorrateable",
        family: LOC_FAMILY,
        treatment: "VARIABLE",
        driver: "EVENTO",
      }),
    );
    vi.mocked(authMod.getSessionUser).mockResolvedValue(ownerSession(farmId));

    const res = await prorrateoPOST(jsonRequest("POST", "/api/finanzas/prorrateo", {
      basis: "manual",
      title: "Prorrateo con concepto propio",
      totalAmount: "100000",
      expenseCatalogId: "LOC-001",
      allocations: [{ percentage: 100 }],
    }));
    expect(res.status).toBe(201);
    const created = await res.json();
    expect(created.expenseCatalogId).toBe("LOC-001");
    expect(created.expenseFamily).toBe(LOC_FAMILY);
  });

  it("POST presupuestos persiste partidas LOC (constraint ampliado + familia resuelta desde BD)", async () => {
    const farmId = await registerTestFarm();
    await runWithFarmContext(farmId, () =>
      createLocalConcept(farmId, "egresos", {
        name: "Insumo propio presupuestado",
        family: LOC_FAMILY,
        treatment: "VARIABLE",
        driver: "EVENTO",
      }),
    );
    vi.mocked(authMod.getSessionUser).mockResolvedValue(ownerSession(farmId));

    const res = await presupuestosPOST(jsonRequest("POST", "/api/presupuestos", {
      name: "Presupuesto con concepto propio",
      periodStart: "2027-01-01",
      periodEnd: "2027-01-31",
      type: "egreso",
      items: [{ category: LOC_FAMILY, expenseCatalogId: "LOC-001", monthlyTarget: "50000" }],
    }));
    expect(res.status).toBe(201);
    const budgetId = String((await res.json()).id);

    const comparativo = await import("@/app/api/presupuestos/comparativo/route").then((m) =>
      m.GET(getRequest(`/api/presupuestos/comparativo?budgetId=${budgetId}`)),
    );
    expect(comparativo.status).toBe(200);
    const compBody = await comparativo.json();
    const item = compBody.items.find((i: { expenseCatalogId: string | null }) => i.expenseCatalogId === "LOC-001");
    expect(item).toBeDefined();
    expect(item.expenseFamily).toBe(LOC_FAMILY);
  });

  it("GET finanzas enriquece historia con familia/concepto del LOC desde BD", async () => {
    const farmId = await registerTestFarm();
    await runWithFarmContext(farmId, () =>
      createLocalConcept(farmId, "egresos", {
        name: "Repuestos propios",
        family: LOC_FAMILY,
        treatment: "VARIABLE",
        driver: "EVENTO",
      }),
    );
    const today = new Date().toISOString().split("T")[0];
    await runWithFarmContext(farmId, () =>
      db.insert(transactions).values({
        farmId,
        date: today,
        type: "egreso",
        category: "otros",
        description: "Compra histórica con concepto propio",
        amount: "50000",
        expenseCatalogId: "LOC-001",
      }),
    );
    vi.mocked(authMod.getSessionUser).mockResolvedValue(ownerSession(farmId));

    const res = await finanzasGET(getRequest("/api/finanzas/finanzas?period=30"));
    expect(res.status).toBe(200);
    const body = await res.json();
    const tx = body.transactions.find((t: { expenseCatalogId: string | null }) => t.expenseCatalogId === "LOC-001");
    expect(tx).toBeDefined();
    expect(tx.expenseFamily).toBe(LOC_FAMILY);
    expect(tx.expenseConcept).toBe("Repuestos propios");
  });
});