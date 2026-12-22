import { GET as readConceptCustomizations, PUT as saveConceptCustomization } from "@/app/api/configuracion/conceptos/route";
import { GET as listCatalog, PUT as editCatalogValue } from "@/app/api/configuracion/catalogos/route";
import { seedTenantMasterCatalog } from "@/lib/configuration/seed-tenant-master-catalog";
import { getMasterReferenceValues, getSettings } from "@/lib/settings";
import { SPECIES_PARAMS } from "@/lib/species-params";
import { PUT as saveMasterParameters } from "@/app/api/configuracion/parametros/route";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import crypto from "node:crypto";
import { db } from "@/db";
import { appSettings, catalogos, farms, farmSubscriptions, feedInventory, feedPrograms, sessions, users } from "@/db/schema";
import { runWithFarmContext } from "@/db/tenant-context";
import { getPlanEntitlements, resolveCommercialPlan } from "@/lib/pricing/entitlements";
import * as authMod from "@/lib/auth";
import { proxy } from "@/proxy";
import { POST as registerFarm } from "@/app/api/auth/register/route";
import { purgeTestFarm } from "./helpers";
import {
  GET as listUsers,
  PATCH as patchUser,
  POST as createUser,
} from "@/app/api/configuracion/usuarios/route";

describe("Day 0 Registration (/registro) & Farm User/Role Management", () => {
  const createdFarmIds: string[] = [];

  afterEach(async () => {
    vi.mocked(authMod.getSessionUser).mockResolvedValue({
      id: "test-user",
      username: "test",
      name: "Test User",
      role: "admin",
      farmId: "00000000-0000-0000-0000-000000000001",
    });

    for (const farmId of createdFarmIds) {
      await runWithFarmContext(farmId, async () => {
        await db.delete(feedPrograms).where(eq(feedPrograms.farmId, farmId));
        await db.delete(feedInventory).where(eq(feedInventory.farmId, farmId));
        await db.delete(catalogos).where(eq(catalogos.farmId, farmId));
        await db.delete(appSettings).where(eq(appSettings.farmId, farmId));
      });
      await db.delete(sessions).where(eq(sessions.farmId, farmId));
      await db.delete(users).where(eq(users.farmId, farmId));
      await db.delete(farmSubscriptions).where(eq(farmSubscriptions.farmId, farmId));
      // El registro crea recibos de semilla protegidos por el guard de ciclo de vida:
      // la baja debe ir por el purge oficial, no por un DELETE directo de farms.
      await purgeTestFarm(farmId);
    }
    createdFarmIds.length = 0;
  });

  it("permite acceso público a /registro y /api/auth/register en proxy", async () => {
    const reqPage = new NextRequest("http://localhost:3000/registro", {
      headers: { accept: "text/html" },
    });
    const resPage = await proxy(reqPage);
    expect(resPage.headers.get("location")).toBeNull();

    const reqApi = new NextRequest("http://localhost:3000/api/auth/register", {
      method: "POST",
    });
    const resApi = await proxy(reqApi);
    expect(resApi.status).toBe(200);
  });

  it("POST /api/auth/register crea farm + propietario + suscripción Gratis de un usuario", async () => {
    const uniqueSuffix = crypto.randomBytes(4).toString("hex");
    const ownerUsername = `owner_${uniqueSuffix}`;

    const regReq = new NextRequest("http://localhost:3000/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        farmName: `Finca Semilla ${uniqueSuffix}`,
        ownerName: "Rosa Elena Rojas",
        username: ownerUsername,
        password: "ClaveSegura123",
        acceptLegal: true,
        qrSource: "afiche-tienda-agro",
        allyCode: "AGRO-BOYACA-01",
      }),
    });

    const regRes = await registerFarm(regReq);
    expect(regRes.status).toBe(201);
    const regBody = await regRes.json();
    expect(regBody.ok).toBe(true);
    expect(regBody.redirectTo).toBe("/inicio?wizard=1");
    expect(regBody.farm.planCode).toBe("FREEMIUM_SEMILLA");
    expect(regBody.user.role).toBe("propietario");
    expect(regRes.cookies.get(authMod.sessionCookieName)?.value).toBeTruthy();

    const farmId = String(regBody.farmId);
    createdFarmIds.push(farmId);

    const [farmRow] = await db.select().from(farms).where(eq(farms.id, farmId));
    expect(farmRow?.qrSource).toBe("afiche-tienda-agro");
    expect(farmRow?.allyCode).toBe("AGRO-BOYACA-01");

    await runWithFarmContext(farmId, async () => {
      const settings = await db.select().from(appSettings).where(eq(appSettings.farmId, farmId));
      const reference = await getMasterReferenceValues();
      expect(Object.fromEntries(settings.filter((row) => Object.hasOwn(reference, row.key))
        .map((row) => [row.key, row.value]))).toEqual(reference);
      expect(settings.filter((row) => Object.hasOwn(reference, row.key))
        .every((row) => row.updatedBy === null && row.confirmedAt === null)).toBe(true);
      expect((await getSettings())["feeding.stock_critical_days"]).toBeUndefined();
      const species = (await db.select().from(catalogos).where(eq(catalogos.farmId, farmId)))
        .filter((row) => row.category === "params_especie");
      expect(species.map((row) => row.value).sort()).toEqual(SPECIES_PARAMS.map((row) => row.label).sort());
      expect(species.every((row) => row.confirmedAt === null && row.feedCostPerKg === null)).toBe(true);
      const feed = await db.select().from(feedInventory).where(eq(feedInventory.farmId, farmId));
      expect(feed.every((row) => Number(row.currentStock) === 0)).toBe(true);
    });

    // Cambiar sesión simulada al nuevo propietario para probar CRUD de usuarios con RLS
    vi.mocked(authMod.getSessionUser).mockResolvedValue({
      id: regBody.user.id,
      username: ownerUsername,
      name: "Rosa Elena Rojas",
      role: "propietario",
      farmId,
    });

    const catalogResponse = await listCatalog(new NextRequest("http://localhost/api/configuracion/catalogos?manage=1&category=tamano_huevo"));
    const eggSizes = await catalogResponse.json();
    expect(eggSizes).toHaveLength(5);
    expect(eggSizes.every((row: { farmId: string; price: string | null }) => row.farmId === farmId && row.price === null)).toBe(true);
    const editableSize = eggSizes[0];
    const editedSize = await editCatalogValue(new NextRequest("http://localhost/api/configuracion/catalogos", {
      method: "PUT", body: JSON.stringify({ id: editableSize.id, value: editableSize.value, price: 321 }),
    }));
    expect(editedSize.status).toBe(200);
    expect((await editedSize.json()).price).toBe("321.00");

    const causesResponse = await listCatalog(new NextRequest("http://localhost/api/configuracion/catalogos?manage=1&category=causa_mortalidad"));
    const [cause] = await causesResponse.json();
    const editedCause = await editCatalogValue(new NextRequest("http://localhost/api/configuracion/catalogos", {
      method: "PUT", body: JSON.stringify({ id: cause.id, value: cause.value, customLabel: "Enfermedad observada" }),
    }));
    expect(editedCause.status).toBe(200);
    expect(await editedCause.json()).toMatchObject({ value: "enfermedad", customLabel: "Enfermedad observada" });
    const invalidCause = await editCatalogValue(new NextRequest("http://localhost/api/configuracion/catalogos", {
      method: "PUT", body: JSON.stringify({ id: cause.id, value: "codigo_inventado" }),
    }));
    expect(invalidCause.status).toBe(400);

    const conceptUrl = "http://localhost/api/configuracion/conceptos?catalog=egresos";
    const customResponse = await saveConceptCustomization(new NextRequest(conceptUrl, {
      method: "PUT", body: JSON.stringify({ catalog: "egresos", id: "CST-001", name: "Sanidad sede norte", note: "Anotar el galpón" }),
    }));
    expect(customResponse.status).toBe(200);
    const saved = await readConceptCustomizations(new NextRequest(conceptUrl));
    expect(await saved.json()).toEqual({ "CST-001": { name: "Sanidad sede norte", note: "Anotar el galpón" } });

    const saveParameters = (key: string, confirmReferences: boolean) =>
      saveMasterParameters(new NextRequest("http://localhost:3000/api/configuracion/parametros", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ updates: [{ key, value: "4" }], confirmReferences }),
      }));
    expect((await saveParameters("feeding.stock_critical_days", false)).status).toBe(400);
    expect((await saveParameters("feeding.stock_critical_days", true)).status).toBe(200);
    expect((await saveParameters("feeding.unknown_test_parameter", true)).status).toBe(400);
    await runWithFarmContext(farmId, async () => {
      expect(await seedTenantMasterCatalog(farmId)).toEqual({ settingsCreated: 0, speciesParamsAdded: 0 });
      expect((await getSettings())["feeding.stock_critical_days"]).toBe("4");
    });

    // El propietario ocupa la única plaza Gratis; el segundo usuario queda sujeto a un plan con más plazas.
    const addOpReq = new NextRequest("http://localhost:3000/api/configuracion/usuarios", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Pedro Galponero",
        username: `op_${uniqueSuffix}`,
        password: "OperarioClave99",
        role: "operario",
      }),
    });
    const addOpRes = await runWithFarmContext(farmId, () => createUser(addOpReq));
    expect(addOpRes.status).toBe(403);
    const addOpBody = await addOpRes.json();
    expect(addOpBody.code).toBe("USER_LIMIT_REACHED");

    const listRes = await runWithFarmContext(farmId, () =>
      listUsers(new NextRequest("http://localhost:3000/api/configuracion/usuarios")),
    );
    expect(listRes.status).toBe(200);
    const listBody = await listRes.json();
    expect(listBody.users).toHaveLength(1);
    expect(listBody.maxUsers).toBe(1);
  });

  it("rechaza emitir el rol admin desde la gestión de usuarios de una granja", async () => {
    const req = new NextRequest("http://localhost:3000/api/configuracion/usuarios", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Intento Admin",
        username: `intento_admin_${crypto.randomBytes(4).toString("hex")}`,
        password: "ClaveSegura123",
        role: "admin",
      }),
    });

    const res = await createUser(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/Rol inválido/);
  });

  it("mapea suscripciones históricas activas a Productor, limita plazas y actualiza nombre/rol/clave via PATCH", async () => {
    expect(getPlanEntitlements(resolveCommercialPlan("CICLO_60D", true), 3).maxUserSeats).toBe(3);
    expect(getPlanEntitlements(resolveCommercialPlan("SEMESTRAL_PONEDORA", true), 3).maxUserSeats).toBe(3);
    expect(getPlanEntitlements(resolveCommercialPlan("ANUAL_20", true), 5).maxUserSeats).toBe(5);
    expect(getPlanEntitlements(resolveCommercialPlan("MEDIANO_MENSUAL", true), 15).maxUserSeats).toBe(15);
    expect(getPlanEntitlements(resolveCommercialPlan("COMERCIAL_MEDIANO", true), 15).maxUserSeats).toBe(15);
    expect(getPlanEntitlements(resolveCommercialPlan("FREEMIUM_SEMILLA", false)).maxUserSeats).toBe(1);

    const uniqueSuffix = `${Date.now()}_${crypto.randomBytes(2).toString("hex")}`;
    const ownerUsername = `mediano_${uniqueSuffix}`;
    const regReq = new NextRequest("http://localhost:3000/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        farmName: `Avícola Mediana ${uniqueSuffix}`,
        municipality: "Tunja",
        ownerName: "Carlos Alberto Pérez",
        username: ownerUsername,
        password: "ClaveMediana2026!",
        acceptLegal: true,
      }),
    });
    const regRes = await registerFarm(regReq);
    expect(regRes.status).toBe(201);
    const regBody = await regRes.json();
    const farmId = String(regBody.farmId);
    createdFarmIds.push(farmId);

    // Simular una suscripción histórica pagada y activa con 15 plazas de equipo.
    await db
      .update(farmSubscriptions)
      .set({ planCode: "MEDIANO_MENSUAL", status: "active", maxUsers: 15 })
      .where(eq(farmSubscriptions.farmId, farmId));

    vi.mocked(authMod.getSessionUser).mockResolvedValue({
      id: regBody.user.id,
      username: ownerUsername,
      name: "Carlos Alberto Pérez",
      role: "propietario",
      farmId,
    });

    // Crear usuario 2 (operario) y usuario 3 (veterinario) -> permitidos por MEDIANO_MENSUAL
    const u2Res = await runWithFarmContext(farmId, () =>
      createUser(
        new NextRequest("http://localhost:3000/api/configuracion/usuarios", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: "Operario Galpón 1",
            username: `op1_${uniqueSuffix}`,
            password: "ClaveOp1_2026",
            role: "operario",
          }),
        }),
      ),
    );
    expect(u2Res.status).toBe(201);
    const u2Body = await u2Res.json();

    const u3Res = await runWithFarmContext(farmId, () =>
      createUser(
        new NextRequest("http://localhost:3000/api/configuracion/usuarios", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: "Dra. Lucía Vet",
            username: `vet_${uniqueSuffix}`,
            password: "ClaveVet_2026",
            role: "veterinario",
          }),
        }),
      ),
    );
    expect(u3Res.status).toBe(201);

    // Rechazar contraseña corta en PATCH
    const badPatchRes = await runWithFarmContext(farmId, () =>
      patchUser(
        new NextRequest("http://localhost:3000/api/configuracion/usuarios", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: u2Body.user.id,
            name: "Operario Actualizado",
            password: "123",
          }),
        }),
      ),
    );
    expect(badPatchRes.status).toBe(400);

    // Actualizar nombre, rol y contraseña válida en PATCH
    const okPatchRes = await runWithFarmContext(farmId, () =>
      patchUser(
        new NextRequest("http://localhost:3000/api/configuracion/usuarios", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: u2Body.user.id,
            name: "Operario Líder Galpón 1",
            role: "gerente",
            password: "NuevaClaveSegura99",
          }),
        }),
      ),
    );
    expect(okPatchRes.status).toBe(200);
    const okPatchBody = await okPatchRes.json();
    expect(okPatchBody.user.name).toBe("Operario Líder Galpón 1");
    expect(okPatchBody.user.role).toBe("gerente");

    const listRes = await runWithFarmContext(farmId, () =>
      listUsers(new NextRequest("http://localhost:3000/api/configuracion/usuarios")),
    );
    expect(listRes.status).toBe(200);
    const listBody = await listRes.json();
    expect(listBody.users).toHaveLength(3);
    expect(listBody.maxUsers).toBe(15);
  });
});

