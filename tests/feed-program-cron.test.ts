import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST as cronPOST } from "@/app/api/cron/feed-program-catchup/route";

function req(authHeader?: string) {
  return new NextRequest("http://localhost/api/cron/feed-program-catchup", {
    method: "POST",
    headers: authHeader ? { Authorization: authHeader } : {},
  });
}

describe("cron/feed-program-catchup — autenticación", () => {
  it("503 cuando CRON_SECRET no está configurado", async () => {
    vi.stubEnv("CRON_SECRET", "");
    const res = await cronPOST(req("Bearer algo"));
    expect(res.status).toBe(503);
    vi.unstubAllEnvs();
  });

  it("401 sin token", async () => {
    vi.stubEnv("CRON_SECRET", "secret-de-test");
    const res = await cronPOST(req());
    expect(res.status).toBe(401);
    vi.unstubAllEnvs();
  });

  it("401 con token incorrecto", async () => {
    vi.stubEnv("CRON_SECRET", "secret-de-test");
    const res = await cronPOST(req("Bearer equivocado"));
    expect(res.status).toBe(401);
    vi.unstubAllEnvs();
  });
});