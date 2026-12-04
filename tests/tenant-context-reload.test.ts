import { expect, it, vi } from "vitest";

it("conserva el contexto de granja al recargar un módulo de desarrollo", async () => {
  vi.stubEnv("NODE_ENV", "development");
  try {
    const beforeReload = await import("@/db/tenant-context");
    vi.resetModules();
    const afterReload = await import("@/db/tenant-context");
    expect(afterReload).not.toBe(beforeReload);

    const farmId = "10f28fd1-9c98-4e08-b7f0-8f288881fcfa";
    await afterReload.runWithFarmContext(farmId, async () => {
      expect(beforeReload.hasActiveFarmContext()).toBe(true);
      expect(beforeReload.getCurrentFarmId()).toBe(farmId);
    });
    expect(beforeReload.hasActiveFarmContext()).toBe(false);
  } finally {
    vi.unstubAllEnvs();
    vi.resetModules();
  }
});
