import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { db } from "@/db";
import { farms, hens, users } from "@/db/schema";
import { runWithFarmContext } from "@/db/tenant-context";
import { POST as start, GET as onboarding, PATCH as updatePurpose } from "@/app/api/onboarding/route";
import { GET as adoption } from "@/app/api/analisis/kpis-adopcion/route";
import { POST as collect, PUT as editCollection } from "@/app/api/produccion/huevos/route";
import * as auth from "@/lib/auth";
import { addDaysIso, todayColombiaIso } from "@/lib/date-validation";

describe.skipIf(process.env.IWAGRANJA_RUN_ONBOARDING_PILOT_TESTS !== "1" || !process.env.DATABASE_URL)("arranque confirmado y adopción con datos persistidos", () => {
  const farmId = randomUUID();
  const userId = randomUUID();
  const username = "evolucion_" + userId.slice(0, 8);
  const base = "http://localhost";

  function post(path: string, body: object, mutationId = randomUUID()) {
    return new Request(base + path, { method: "POST", body: JSON.stringify(body),
      headers: { "Content-Type": "application/json", "X-Client-Mutation-Id": mutationId } }) as NextRequest;
  }

  async function read<T>(handler: typeof adoption | typeof onboarding, path: string): Promise<T> {
    const response = await handler(new Request(base + path) as NextRequest);
    expect(response.status).toBe(200);
    return await response.json();
  }

  beforeAll(async () => {
    vi.stubEnv("IWAGRANJA_ONBOARDING_PILOT_FARMS", farmId);
    await db.insert(farms).values({ id: farmId, name: "Evolución demo", slug: username, planCode: "FREEMIUM_SEMILLA" });
    await runWithFarmContext(farmId, async () => {
      await db.insert(users).values({ id: userId, farmId, username, name: "Operadora demo", passwordHash: "test", role: "propietario" });
    });
    vi.mocked(auth.getSessionUser).mockResolvedValue({ id: userId, farmId, username, name: "Operadora demo", role: "propietario" });
  });

  afterAll(() => vi.unstubAllEnvs());

  it("conserva edad desconocida, excluye el saldo inicial y activa tras dos jornadas confirmadas", async () => {
    const state = await read<{ purposeVersion: number; journeyEnabled: boolean }>(onboarding, "/api/onboarding");
    expect(state.journeyEnabled).toBe(true);
    const setup = await start(post("/api/onboarding", {
      nombrePredio: "Evolución demo", administrador: "Operadora demo", ciudad: "Ibagué", especies: ["gallina"],
      purposes: ["hogar"], primaryPurpose: "hogar", expectedPurposeVersion: state.purposeVersion,
      unidades: [{ nombreInstalacion: "Galpón 1", tipoInstalacion: "galpon", especie: "gallina", cantidadVivaHoy: 2, edadActualDias: null }],
      feedMeasured: true, bultosConcentrado40kg: 1,
    }));
    expect(setup.status, JSON.stringify(await setup.clone().json())).toBe(201);
    expect(setup.headers.get("x-mutation-receipt")).toBe("1");
    const result = await setup.json();
    expect(result.created).toMatchObject({ animalsCreated: 2, totalFeedKg: 40, sanitaryEventsCreated: 0 });
    const logged = await runWithFarmContext(farmId, async () =>
      db.select({ birthDate: hens.birthDate }).from(hens).where(and(eq(hens.farmId, farmId), eq(hens.locationId, result.created.firstLocationId))));
    expect(logged).toEqual([{ birthDate: null }, { birthDate: null }]);

    expect(await read(adoption, "/api/analisis/kpis-adopcion")).toMatchObject({
      firstValueAchieved: false, adoptionProgress: [{ purpose: "hogar", status: "waiting" }],
    });
    const today = todayColombiaIso();
    const capture = (date: string) => ({
      date, species: "gallina", locationId: result.created.firstLocationId, totalCollected: 1,
      sizes: [{ size: "A", quantity: 1 }],
      quantityAutoconsumo: 1, quantityExcedente: 0,
    });
    const firstDay = addDaysIso(today, -1);
    const first = await collect(post("/api/produccion/huevos", { ...capture(firstDay), quantityAutoconsumo: 0 }));
    expect(first.status, JSON.stringify(await first.clone().json())).toBe(201);
    const { id } = await first.json();
    expect(await read(adoption, "/api/analisis/kpis-adopcion")).toMatchObject({
      adoptionProgress: [{ purpose: "hogar", status: "waiting", pendingEggs: 1 }],
    });
    const edited = await editCollection(new Request(base + "/api/produccion/huevos", {
      method: "PUT", body: JSON.stringify({ ...capture(firstDay), id }),
      headers: { "Content-Type": "application/json", "X-Client-Mutation-Id": randomUUID() },
    }) as NextRequest);
    expect(edited.status).toBe(200);
    expect(await read(adoption, "/api/analisis/kpis-adopcion")).toMatchObject({
      firstValueAchieved: true, adoptionProgress: [{ purpose: "hogar", status: "first_value", pendingEggs: 0 }],
    });
    const operationId = randomUUID();
    const second = await collect(post("/api/produccion/huevos", capture(today), operationId));
    expect(second.status, JSON.stringify(await second.clone().json())).toBe(201);
    const replay = await collect(post("/api/produccion/huevos", capture(today), operationId));
    expect(replay.headers.get("x-idempotent-replay")).toBe("1");
    expect(await read(adoption, "/api/analisis/kpis-adopcion")).toMatchObject({
      firstValueAchieved: true, adoptionProgress: [{ purpose: "hogar", status: "activated", confirmedPeriods: 2 }],
    });
    const current = await read<{ purposeVersion: number }>(onboarding, "/api/onboarding");
    const updated = await updatePurpose(new Request(base + "/api/onboarding", {
      method: "PATCH", body: JSON.stringify({
        purposes: ["hogar", "ingresos"], primaryPurpose: "ingresos", expectedPurposeVersion: current.purposeVersion,
      }),
      headers: { "Content-Type": "application/json", "X-Client-Mutation-Id": randomUUID() },
    }) as NextRequest);
    expect(updated.status).toBe(200);
    expect(await read(adoption, "/api/analisis/kpis-adopcion")).toMatchObject({
      adoptionProgress: [
        { purpose: "hogar", status: "activated", confirmedPeriods: 2 },
        { purpose: "ingresos", status: "waiting" },
      ],
    });
  });
});
