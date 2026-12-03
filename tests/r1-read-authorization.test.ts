import { NextRequest, NextResponse } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { GET as getExport } from "@/app/api/export/route";
import { withApiHandler } from "@/lib/api-handler";
import { getSessionUser } from "@/lib/auth";
import { withIntegrationContext } from "@/lib/integrations/auth-guard";
import { resolveExportToken } from "@/lib/export/auth";
import { canManagePlatformTenants } from "@/lib/superadmin-tenants";
import { getBackupExportTableCatalog } from "@/lib/export/datasets";
import { DEFAULT_FARM_ID, getCurrentFarmId } from "@/db/tenant-context";

vi.mock("@/lib/integrations/profiles", () => ({
  loadErpMapping: async () => ({ defaultProfile: "generic" }),
}));
vi.mock("@/lib/export/auth", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/export/auth")>(),
  resolveExportToken: vi.fn(),
}));

const farmId = "00000000-0000-0000-0000-000000000123";

function useRole(role: string) {
  vi.mocked(getSessionUser).mockResolvedValue({ id: "user", username: "test", name: "Test", role, farmId });
}

describe("R1 · autorización de lectura por canal", () => {
  it.each(["directivo", "operario", "veterinario", "comercial"])(
    "impide a %s descargar finanzas, respaldo y costos de inventario",
    async (role) => {
      useRole(role);
      const callback = vi.fn();
      const request = new NextRequest("http://localhost/api/v1/integrations/transactions");

      const finance = await withIntegrationContext(request, ["read:finance"], callback);
      const inventory = await withIntegrationContext(request, ["read:inventory"], callback);
      const backup = await getExport(
        new NextRequest("http://localhost/api/export?dataset=respaldo-completo&format=json"),
      );

      expect([finance.status, inventory.status, backup.status]).toEqual([403, 403, 403]);
      expect(callback).not.toHaveBeenCalled();
    },
  );

  it("conserva finanzas y catálogos autorizados del financiero sin conceder respaldo", async () => {
    useRole("financiero");
    const request = new NextRequest("http://localhost/api/v1/integrations/transactions");
    const finance = await withIntegrationContext(request, ["read:finance"], async () =>
      NextResponse.json({ farmId: getCurrentFarmId() }),
    );
    expect(finance.status).toBe(200);
    expect(await finance.json()).toEqual({ farmId });

    const catalog = await getExport(new NextRequest("http://localhost/api/export"));
    const payload = await catalog.json();
    expect(catalog.status).toBe(200);
    expect(payload.backup).toMatchObject({ available: false, tables: [] });
    expect(payload.datasets.some((dataset: { category: string }) => dataset.category === "finanzas")).toBe(true);

    const backup = await getExport(
      new NextRequest("http://localhost/api/export?dataset=respaldo-completo&format=json"),
    );
    expect(backup.status).toBe(403);
  });

  it("no aumenta los alcances de un token limitado aunque también haya sesión propietaria", async () => {
    useRole("propietario");
    vi.mocked(resolveExportToken).mockResolvedValue({
      farmId, tokenId: "connector", scopes: ["read:contacts"], profile: "generic", expiresAt: null, userId: null,
    });
    const headers = { "x-export-token": "synthetic-token" };
    const request = new NextRequest("http://localhost/api/v1/integrations/transactions", { headers });
    const callback = vi.fn(async () => NextResponse.json({ farmId: getCurrentFarmId() }));

    expect((await withIntegrationContext(request, ["read:finance"], callback)).status).toBe(403);
    expect(callback).not.toHaveBeenCalled();
    const contacts = await withIntegrationContext(request, ["read:contacts"], callback);
    expect(contacts.status).toBe(200);
    expect(await contacts.json()).toEqual({ farmId });

    const backup = await getExport(
      new NextRequest("http://localhost/api/export?dataset=respaldo-completo&format=json", { headers }),
    );
    expect(backup.status).toBe(403);
  });

  it("deniega permisos sin política y mantiene la ruta explícita de tablero", async () => {
    useRole("propietario");
    const handler = vi.fn(async () => NextResponse.json({ farmId: getCurrentFarmId() }));
    const request = (path: string) => new NextRequest(`http://localhost${path}`);
    const wrapped = withApiHandler(handler);

    expect((await wrapped(request("/api/unknown-r1-handler"))).status).toBe(403);
    expect(handler).not.toHaveBeenCalled();
    useRole("directivo");
    const dashboard = await wrapped(request("/api/dashboard"));
    expect(dashboard.status).toBe(200);
    expect(await dashboard.json()).toEqual({ farmId });
  });

  it("deniega una sesión sin identificador de granja válido", async () => {
    vi.mocked(getSessionUser).mockResolvedValue({
      id: "user", username: "test", name: "Test", role: "propietario", farmId: "",
    });
    const handler = vi.fn(async () => NextResponse.json({ ok: true }));
    const response = await withApiHandler(handler)(new NextRequest("http://localhost/api/dashboard"));

    expect(response.status).toBe(401);
    expect(handler).not.toHaveBeenCalled();
  });

  it("exige rol de plataforma explícito en la granja base", () => {
    expect(canManagePlatformTenants({ role: "propietario", username: "admin", homeFarmId: DEFAULT_FARM_ID })).toBe(false);
    expect(canManagePlatformTenants({ role: "admin", homeFarmId: farmId })).toBe(false);
    expect(canManagePlatformTenants({ role: "admin", homeFarmId: DEFAULT_FARM_ID })).toBe(true);
  });
  it("excluye recibos técnicos de autenticación y registro del respaldo de granja", () => {
    const names = getBackupExportTableCatalog().map((table) => table.name);
    for (const technicalTable of ["auth_session_receipts", "registration_receipts", "registration_seed_receipts"]) {
      expect(names).not.toContain(technicalTable);
    }
  });

});
