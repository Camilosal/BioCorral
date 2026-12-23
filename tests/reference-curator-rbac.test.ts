// tests/reference-curator-rbac.test.ts
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { pool } from "@/db";
import { controlDb } from "@/db/control";
import { breedWeightStandards, vaccinationTemplates } from "@/db/schema";
import { runPendingMigrations } from "@/db/migrate-prod";
import * as authMod from "@/lib/auth";
import {
  GET as listWeights,
  POST as createWeight,
  PUT as updateWeight,
  DELETE as deleteWeight,
} from "@/app/api/configuracion/estandares-peso/route";
import { POST as seedWeights } from "@/app/api/produccion/peso/seed/route";
import {
  POST as createTemplate,
  PUT as updateTemplate,
  DELETE as deleteTemplate,
} from "@/app/api/configuracion/vacunas/route";
import { POST as seedTemplates } from "@/app/api/configuracion/vacunas/seed/route";

// La otra granja es clave: canManagePlatformTenants exige admin/superadmin CON home en la granja base,
// así que un propietario de granja —el rol que tiene catalogs:write— es justo el caso que se cierra.
const OTHER_FARM = "00000000-0000-0000-0000-000000000099";
const BREED_PRUEBA = "PRUEBA-CURADOR-0058";

const farmAdmin = {
  id: "farm-admin",
  username: "farm-admin",
  name: "Admin de granja",
  role: "admin",
  farmId: OTHER_FARM,
  homeFarmId: OTHER_FARM,
};

const platformCurator = {
  id: "platform-curator",
  username: "platform",
  name: "Curador plataforma",
  role: "admin",
  farmId: "00000000-0000-0000-0000-000000000001",
  homeFarmId: "00000000-0000-0000-0000-000000000001",
};

function json(method: string, body: unknown) {
  return new NextRequest("http://localhost/api/configuracion", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

const peso = { species: "gallina", breed: BREED_PRUEBA, gender: "mixto", weekNumber: 1, targetWeightG: "1234" };
const plantilla = { species: "gallina", breed: BREED_PRUEBA, weekNumber: 1, name: "Evento de prueba 0058" };

beforeAll(async () => {
  await runPendingMigrations(pool);
  // Mock persistente, no Once: withApiHandler consume getSessionUser antes que el guard de la ruta.
  vi.mocked(authMod.getSessionUser).mockResolvedValue(farmAdmin);
});

afterAll(async () => {
  vi.mocked(authMod.getSessionUser).mockReset();
  // Limpia también si un gate mutado dejó filas: la prueba de corrida debe poder fallar sin ensuciar.
  await controlDb.delete(breedWeightStandards).where(eq(breedWeightStandards.breed, BREED_PRUEBA));
  await controlDb.delete(vaccinationTemplates).where(eq(vaccinationTemplates.breed, BREED_PRUEBA));
});

describe("curaduría de la referencia de peso y vacunación", () => {
  it("una granja lee la referencia pero no la escribe", async () => {
    const lectura = await listWeights(new NextRequest("http://localhost/api/configuracion/estandares-peso"));
    expect(lectura.status).toBe(200);
    expect(Array.isArray(await lectura.json())).toBe(true);

    const escritura = [
      await createWeight(json("POST", peso)),
      await updateWeight(json("PUT", { id: "00000000-0000-0000-0000-000000000000", ...peso })),
      await deleteWeight(new NextRequest(`http://localhost/api/configuracion/estandares-peso?id=${"0".repeat(32)}`)),
      await seedWeights(new NextRequest("http://localhost/api/produccion/peso/seed", { method: "POST" })),
      await createTemplate(json("POST", plantilla)),
      await updateTemplate(json("PUT", { id: "00000000-0000-0000-0000-000000000000", ...plantilla })),
      await deleteTemplate(new NextRequest(`http://localhost/api/configuracion/vacunas?id=${"0".repeat(32)}`)),
      await seedTemplates(new NextRequest("http://localhost/api/configuracion/vacunas/seed", { method: "POST" })),
    ];
    expect(escritura.map((res) => res.status)).toEqual(escritura.map(() => 403));
    // El mensaje importa: sin él la granja no distingue "no puedes" de "no hay datos".
    const body = await escritura[0].json();
    expect(body.error).toMatch(/plataforma/);
  });

  // Round-trip por el pool de control: prueba el orden de 0058 (GRANT a control antes del REVOKE al
  // tenant). Bajo el fixture el control entra como dueño de la BD, así que este es el único camino
  // donde la ruta de escritura del curador se ejecuta de verdad.
  it("la plataforma cura la referencia y la granja la ve", async () => {
    vi.mocked(authMod.getSessionUser).mockResolvedValue(platformCurator);

    const created = await createWeight(json("POST", peso));
    expect(created.status).toBe(201);
    const row = await created.json();
    expect(row.breed).toBe(BREED_PRUEBA);

    const updated = await updateWeight(json("PUT", { ...row, targetWeightG: "1500" }));
    expect(updated.status).toBe(200);
    // numeric(7,2): postgres devuelve el texto canónico "1500.0".
    expect(Number((await updated.json()).targetWeightG)).toBe(1500);

    // Lectura por el pool tenant: el GET de la ruta sigue usando `db`, y así comprueba que la granja
    // sí ve lo que cura la plataforma.
    const filtered = await listWeights(
      new NextRequest(`http://localhost/api/configuracion/estandares-peso?breed=${BREED_PRUEBA}`),
    );
    expect(filtered.status).toBe(200);
    const visibles = await filtered.json();
    expect(visibles.map((r: { targetWeightG: string }) => Number(r.targetWeightG))).toEqual([1500]);

    const removed = await deleteWeight(
      new NextRequest(`http://localhost/api/configuracion/estandares-peso?id=${row.id}`),
    );
    expect(removed.status).toBe(200);
    const restantes = await controlDb
      .select({ id: breedWeightStandards.id })
      .from(breedWeightStandards)
      .where(eq(breedWeightStandards.breed, BREED_PRUEBA));
    expect(restantes).toHaveLength(0);
  });

  it("sin sesión la escritura se rechaza antes que la curaduría", async () => {
    vi.mocked(authMod.getSessionUser).mockResolvedValue(null);
    const res = await createWeight(json("POST", peso));
    expect(res.status).toBe(401);
  });
});

// Patrón del repo para UI sin jsdom (tests/finance-concepts-ui.test.ts): se fija el enlace entre la
// bandera que expone la sesión y el renderizado de las acciones, no el píxel.
describe("pestañas de granja muestran la referencia como solo lectura", () => {
  const read = (relPath: string) => readFileSync(path.join(process.cwd(), relPath), "utf8");

  it("el hook consume el mismo predicado que expone /api/auth/me", () => {
    expect(read("src/app/api/auth/me/route.ts")).toContain("isPlatformCurator: canManagePlatformTenants(user)");
    const hook = read("src/lib/usePlatformCurator.ts");
    expect(hook).toContain("user?.isPlatformCurator === true");
    // Fail-closed: sin respuesta no se ofrecen acciones que la API va a rechazar.
    expect(hook).toContain("useState(false)");
  });

  it.each([
    ["src/app/(app)/configuracion/catalogos/_components/PesosTab.tsx", "handleSeedAll", "+ Nuevo punto", "openEdit(r)"],
    ["src/app/(app)/configuracion/catalogos/_components/VacunasTab.tsx", "onClick={seed}", "+ Agregar evento", "openEdit(item)"],
  ])("%s oculta siembra, alta y edición fuera de la curaduría", (relPath, ...acciones) => {
    const tab = read(relPath);
    expect(tab).toContain("usePlatformCurator()");
    for (const accion of acciones) {
      // La acción debe aparecer dentro del bloque protegido, no en el raíz del componente.
      const bloque = tab.slice(tab.indexOf("{canCurate && ("));
      expect(bloque.includes(accion), `${relPath} renderiza ${accion} sin gate`).toBe(true);
    }
  });
});
