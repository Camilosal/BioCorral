import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import crypto from "node:crypto";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db, pool } from "@/db";
import { financeCapexItems, financeConcepts, transactions } from "@/db/schema";
import { runWithFarmContext } from "@/db/tenant-context";
import { runPendingMigrations } from "@/db/migrate-prod";
import * as authMod from "@/lib/auth";
import { POST as registerFarm } from "@/app/api/auth/register/route";
import { purgeTestFarm } from "./helpers";
import { seedFinanceMasters } from "../scripts/seed-finance-masters";
import {
  GET as listMasters,
  POST as createMaster,
  PUT as updateMaster,
  DELETE as deleteMaster,
} from "@/app/api/superadmin/conceptos-maestros/route";
import { POST as reseeds } from "@/app/api/superadmin/conceptos-maestros/seed/route";

const DEFAULT_FARM = "00000000-0000-0000-0000-000000000001";
const OTHER_FARM = "00000000-0000-0000-0000-000000000099";

const adminSession = {
  id: "test-user",
  username: "test",
  name: "Test",
  role: "admin",
  farmId: DEFAULT_FARM,
  homeFarmId: DEFAULT_FARM,
};

// Filas maestro creadas por estos tests: { kind, code }. Se borran en afterAll.
const createdMasters: Array<{ kind: "egresos" | "capex"; code: string }> = [];
// CST-001 es dato del maestro seed: su prioridad original se restaura en afterAll.
let originalCst001Priority = "P1";

async function maxMasterCode(
  table: typeof financeConcepts | typeof financeCapexItems,
  prefix: string,
): Promise<number> {
  const pattern = `${prefix}-%`;
  // Inicio literal de SUBSTRING: con parámetro sin tipar PostgreSQL resuelve mal la forma.
  const start = sql.raw(String(prefix.length + 2));
  const rows = await db
    .select({
      n: sql<number>`coalesce(max(CAST(SUBSTRING(${table.code} FROM ${start}) AS INTEGER)), 0)::int`,
    })
    .from(table)
    .where(and(isNull(table.farmId), sql`${table.code} LIKE ${pattern}`));
  return Number(rows[0]?.n ?? 0);
}

beforeAll(async () => {
  await runPendingMigrations(pool);
  await seedFinanceMasters();
  const [row] = await db
    .select({ priority: financeConcepts.priority })
    .from(financeConcepts)
    .where(and(isNull(financeConcepts.farmId), eq(financeConcepts.code, "CST-001")))
    .limit(1);
  originalCst001Priority = row?.priority ?? "P1";
  vi.mocked(authMod.getSessionUser).mockResolvedValue(adminSession);
});

afterAll(async () => {
  for (const { kind, code } of createdMasters) {
    if (kind === "egresos") {
      await db.execute(sql`DELETE FROM finance_concepts WHERE farm_id IS NULL AND code = ${code}`);
    } else {
      await db.execute(sql`DELETE FROM finance_capex_items WHERE farm_id IS NULL AND code = ${code}`);
    }
  }
  await db
    .update(financeConcepts)
    .set({ priority: originalCst001Priority })
    .where(and(isNull(financeConcepts.farmId), eq(financeConcepts.code, "CST-001")));
  await pool.end();
});

describe("CRUD maestro super-admin de conceptos financieros", () => {
  it("rechaza no-admin (403) en lectura y escritura", async () => {
    // Admin local de otra granja: pasa el gate de sesión pero no canManagePlatformTenants.
    // Mock persistente (no Once): withApiHandler consume getSessionUser antes que el guard.
    const localAdmin = {
      id: "local-admin",
      username: "local",
      name: "Local",
      role: "admin",
      farmId: OTHER_FARM,
      homeFarmId: OTHER_FARM,
    };
    vi.mocked(authMod.getSessionUser).mockResolvedValue(localAdmin);
    const res = await listMasters(
      new NextRequest("http://localhost/api/superadmin/conceptos-maestros?kind=egresos"),
    );
    expect(res.status).toBe(403);

    const write = await createMaster(
      new NextRequest("http://localhost/api/superadmin/conceptos-maestros", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "egresos", name: "No debe crearse", family: "26 Otros" }),
      }),
    );
    expect(write.status).toBe(403);

    vi.mocked(authMod.getSessionUser).mockResolvedValue(adminSession);
  });

  it("GET lista maestros (incluye inactivos) con usos y familias", async () => {
    const res = await listMasters(
      new NextRequest("http://localhost/api/superadmin/conceptos-maestros?kind=egresos"),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.items.length).toBeGreaterThanOrEqual(289);
    const cst001 = body.items.find((item: { code: string }) => item.code === "CST-001");
    expect(cst001).toBeDefined();
    expect(typeof cst001.usos).toBe("number");
    expect(cst001.isActive).toBe(true);

    const families = await listMasters(
      new NextRequest("http://localhost/api/superadmin/conceptos-maestros?kind=families"),
    );
    expect(families.status).toBe(200);
    const famBody = await families.json();
    expect(famBody.families.length).toBeGreaterThan(0);
  });

  it("POST egresos crea con código auto CST-### y valida vocabulario", async () => {
    const expectedSeq = await maxMasterCode(financeConcepts, "CST") + 1;
    const expectedCode = `CST-${String(expectedSeq).padStart(3, "0")}`;
    const res = await createMaster(
      new NextRequest("http://localhost/api/superadmin/conceptos-maestros", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "egresos",
          name: "Prueba maestro",
          family: "26 Otros",
          treatment: "VARIABLE",
          driver: "EVENTO",
          priority: "P2",
        }),
      }),
    );
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.code).toMatch(/^CST-\d{3}$/);
    expect(body.code).toBe(expectedCode);
    createdMasters.push({ kind: "egresos", code: body.code });

    const bad = await createMaster(
      new NextRequest("http://localhost/api/superadmin/conceptos-maestros", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "egresos",
          name: "Malo",
          family: "26 Otros",
          treatment: "INVENTADO",
          driver: "EVENTO",
        }),
      }),
    );
    expect(bad.status).toBe(400);

    const badDriver = await createMaster(
      new NextRequest("http://localhost/api/superadmin/conceptos-maestros", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "egresos",
          name: "Malo",
          family: "26 Otros",
          treatment: "VARIABLE",
          driver: "OTRO",
        }),
      }),
    );
    expect(badDriver.status).toBe(400);
  });

  it("POST capex crea con código auto CAP-### y valida clasificación/destino", async () => {
    const expectedSeq = await maxMasterCode(financeCapexItems, "CAP") + 1;
    const expectedCode = `CAP-${String(expectedSeq).padStart(3, "0")}`;
    const res = await createMaster(
      new NextRequest("http://localhost/api/superadmin/conceptos-maestros", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "capex",
          name: "Prueba capex maestro",
          family: "01 Infraestructura avícola",
          classification: "CAPEX_DEPRECIABLE",
          destination: "Compartido",
          priority: "P2",
        }),
      }),
    );
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.code).toMatch(/^CAP-\d{3}$/);
    expect(body.code).toBe(expectedCode);
    createdMasters.push({ kind: "capex", code: body.code });

    const bad = await createMaster(
      new NextRequest("http://localhost/api/superadmin/conceptos-maestros", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "capex",
          name: "Malo",
          family: "01 Infraestructura avícola",
          classification: "CLONADO",
        }),
      }),
    );
    expect(bad.status).toBe(400);

    const badDest = await createMaster(
      new NextRequest("http://localhost/api/superadmin/conceptos-maestros", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "capex",
          name: "Malo",
          family: "01 Infraestructura avícola",
          classification: "CAPEX_DEPRECIABLE",
          destination: "Narnia",
        }),
      }),
    );
    expect(badDest.status).toBe(400);
  });

  it("PUT edita metadatos del maestro y responde 404 si no existe", async () => {
    const res = await updateMaster(
      new NextRequest("http://localhost/api/superadmin/conceptos-maestros", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "egresos", code: "CST-001", priority: "P2" }),
      }),
    );
    expect(res.status).toBe(200);
    const [row] = await db
      .select({ priority: financeConcepts.priority })
      .from(financeConcepts)
      .where(and(isNull(financeConcepts.farmId), eq(financeConcepts.code, "CST-001")))
      .limit(1);
    expect(row?.priority).toBe("P2");

    const missing = await updateMaster(
      new NextRequest("http://localhost/api/superadmin/conceptos-maestros", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "egresos", code: "CST-999", priority: "P1" }),
      }),
    );
    expect(missing.status).toBe(404);
    // La prioridad original de CST-001 se restaura en afterAll.
  });

  it("DELETE bloquea con historia (409) y permite sin historia", async () => {
    // CST-001 tiene historia real en el maestro compartido (verificados en la BD de test).
    const res = await deleteMaster(
      new NextRequest(
        "http://localhost/api/superadmin/conceptos-maestros?kind=egresos&code=CST-001",
        { method: "DELETE" },
      ),
    );
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error).toContain("historia registrada");
    expect(body.usos).toBeGreaterThan(0);

    const stillThere = await db
      .select({ code: financeConcepts.code })
      .from(financeConcepts)
      .where(and(isNull(financeConcepts.farmId), eq(financeConcepts.code, "CST-001")))
      .limit(1);
    expect(stillThere.length).toBe(1);

    const freeCode = createdMasters.find((m) => m.kind === "egresos")!.code;
    const resFree = await deleteMaster(
      new NextRequest(
        `http://localhost/api/superadmin/conceptos-maestros?kind=egresos&code=${freeCode}`,
        { method: "DELETE" },
      ),
    );
    expect(resFree.status).toBe(200);

    const gone = await db
      .select({ code: financeConcepts.code })
      .from(financeConcepts)
      .where(and(isNull(financeConcepts.farmId), eq(financeConcepts.code, freeCode)))
      .limit(1);
    expect(gone.length).toBe(0);
  });

  it("DELETE de maestro CAP bloquea 409 con uso SOLO en transactions.capex_catalog_id", async () => {
    // Granja temporal para escribir la transacción con capex_catalog_id (FK a farms).
    const suffix = crypto.randomBytes(4).toString("hex");
    const reg = await registerFarm(new NextRequest("http://localhost/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        farmName: `Finca CAP guard ${suffix}`,
        ownerName: "Dueño de Prueba",
        username: `owner_${suffix}`,
        password: "ClaveSegura123",
        acceptLegal: true,
      }),
    }));
    expect(reg.status).toBe(201);
    const farmId = String((await reg.json()).farmId);

    // Maestro CAP nuevo (sin historia) → debe bloquearse tras write en transactions.capex.
    const created = await createMaster(
      new NextRequest("http://localhost/api/superadmin/conceptos-maestros", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "capex",
          name: "Capex maestro con compra cash",
          family: "01 Infraestructura avícola",
          classification: "CAPEX_DEPRECIABLE",
        }),
      }),
    );
    expect(created.status).toBe(201);
    const { code } = await created.json();
    createdMasters.push({ kind: "capex", code });

    await runWithFarmContext(farmId, async () => {
      await db.insert(transactions).values({
        farmId,
        date: "2026-12-21",
        type: "egreso",
        category: "otros",
        description: "Compra cash de activo con capex maestro",
        amount: "1000",
        capexCatalogId: code,
      });
    });

    // GET capex refleja el uso cross-farm en transactions.capex_catalog_id.
    const list = await listMasters(
      new NextRequest("http://localhost/api/superadmin/conceptos-maestros?kind=capex"),
    );
    expect(list.status).toBe(200);
    const listBody = await list.json();
    const item = listBody.items.find((i: { code: string }) => i.code === code);
    expect(item).toBeDefined();
    expect(item.usos).toBeGreaterThan(0);

    const blocked = await deleteMaster(
      new NextRequest(
        `http://localhost/api/superadmin/conceptos-maestros?kind=capex&code=${code}`,
        { method: "DELETE" },
      ),
    );
    expect(blocked.status).toBe(409);
    const blockedBody = await blocked.json();
    expect(blockedBody.error).toContain("historia registrada");
    expect(blockedBody.usos).toBeGreaterThan(0);

    // Limpieza: la transacción y la granja; el maestro se borra en afterAll.
    await runWithFarmContext(farmId, async () => {
      await db.delete(transactions).where(and(
        eq(transactions.farmId, farmId),
        eq(transactions.capexCatalogId, code),
      ));
    });
    await purgeTestFarm(farmId);
  });

  it("el seed es siembra única: maestro vacío siembra; maestro sembrado rechaza con 409", async () => {
    // Ruling 15: el re-seed desde la app ya no existe (resucita conceptos desactivados
    // y produce siembras parciales). El endpoint solo siembra una instalación fresca.
    // La instalación fresca exige que BOTH master tables estén vacías: el guard cuenta
    // egresos Y capex con farm_id NULL, así que se respaldan y vacían ambas.
    // Primero se retiran los maestros creados por tests anteriores (se borran en
    // afterAll, pero este test corre antes): si no, el backup incluiría filas no
    // canónicas y el seed fresco (que siembra el catálogo canónico) no las reproduciría.
    for (const { kind, code } of createdMasters) {
      if (kind === "egresos") {
        await db.execute(sql`DELETE FROM finance_concepts WHERE farm_id IS NULL AND code = ${code}`);
      } else {
        await db.execute(sql`DELETE FROM finance_capex_items WHERE farm_id IS NULL AND code = ${code}`);
      }
    }
    const backupExpenses = await db.execute(sql`
      SELECT * FROM finance_concepts WHERE farm_id IS NULL
    `);
    const backupCapex = await db.execute(sql`
      SELECT * FROM finance_capex_items WHERE farm_id IS NULL
    `);
    expect(backupExpenses.rows.length).toBeGreaterThan(0);
    expect(backupCapex.rows.length).toBeGreaterThan(0);
    await db.execute(sql`DELETE FROM finance_concepts WHERE farm_id IS NULL`);
    await db.execute(sql`DELETE FROM finance_capex_items WHERE farm_id IS NULL`);

    try {
      const fresh = await reseeds(
        new NextRequest("http://localhost/api/superadmin/conceptos-maestros/seed", { method: "POST" }),
      );
      expect(fresh.status).toBe(200);
      const freshBody = await fresh.json();
      expect(freshBody.ok).toBe(true);
      expect(freshBody.expenses).toBe(backupExpenses.rows.length);
      expect(freshBody.capex).toBe(backupCapex.rows.length);

      // Segundo seed sobre maestro YA sembrado → 409 con mensaje de curaduría en BD.
      const second = await reseeds(
        new NextRequest("http://localhost/api/superadmin/conceptos-maestros/seed", { method: "POST" }),
      );
      expect(second.status).toBe(409);
      const secondBody = await second.json();
      expect(secondBody.error).toContain("El maestro ya está sembrado");
      expect(secondBody.error).toContain("base de datos");
    } finally {
      // Restaura el maestro tal cual estaba (códigos, nombres y estado original).
      await db.execute(sql`DELETE FROM finance_concepts WHERE farm_id IS NULL`);
      await db.execute(sql`DELETE FROM finance_capex_items WHERE farm_id IS NULL`);
      for (const row of backupExpenses.rows) {
        await db.insert(financeConcepts).values({
          farmId: null,
          code: String(row.code),
          name: String(row.name),
          family: String(row.family),
          familyCode: String(row.family_code ?? ""),
          familyLabel: String(row.family_label ?? ""),
          treatment: String(row.treatment),
          driver: String(row.driver),
          costUnit: String(row.cost_unit ?? ""),
          measurementEvidence: String(row.measurement_evidence ?? ""),
          csvState: String(row.csv_state ?? "PENDIENTE"),
          poultryAllocationPct: String(row.poultry_allocation_pct ?? "100"),
          controlNote: String(row.control_note ?? ""),
          noDuplicateWith: String(row.no_duplicate_with ?? ""),
          sourceUrl: String(row.source_url ?? ""),
          priority: String(row.priority ?? "P2"),
          isActive: Boolean(row.is_active ?? true),
          sortOrder: Number(row.sort_order ?? 0),
        });
      }
      for (const row of backupCapex.rows) {
        await db.insert(financeCapexItems).values({
          farmId: null,
          code: String(row.code),
          name: String(row.name),
          family: String(row.family),
          familyCode: String(row.family_code ?? ""),
          familyLabel: String(row.family_label ?? ""),
          subfamily: String(row.subfamily ?? ""),
          classification: String(row.classification),
          destination: String(row.destination ?? ""),
          unit: String(row.unit ?? ""),
          suggestedLifeMonths: Number(row.suggested_life_months ?? 0),
          suggestedResidualRate: String(row.suggested_residual_rate ?? "0"),
          driver: String(row.driver ?? ""),
          priority: String(row.priority ?? "P2"),
          csvState: String(row.csv_state ?? "CANDIDATO"),
          classificationNote: String(row.classification_note ?? ""),
          sourceUrl: String(row.source_url ?? ""),
          noDuplicateWith: String(row.no_duplicate_with ?? ""),
          evidence: String(row.evidence ?? ""),
          priceHint: String(row.price_hint ?? ""),
          isActive: Boolean(row.is_active ?? true),
          sortOrder: Number(row.sort_order ?? 0),
        });
      }
    }
  });
});