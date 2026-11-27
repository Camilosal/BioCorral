import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Client } from "pg";
import { expect, it, vi } from "vitest";
import { farms, users } from "@/db/schema";
import { DEFAULT_FARM_ID } from "@/db/tenant-context";
import { createSession, getSessionUser, switchUserSessionFarm } from "@/lib/auth";

const authFixture = vi.hoisted(() => ({
  cookie: undefined as string | undefined,
  database: undefined as NodePgDatabase | undefined,
}));

vi.unmock("@/lib/auth");
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "galli_session" && authFixture.cookie ? { value: authFixture.cookie } : undefined,
  }),
}));
vi.mock("@/db/identity", () => ({
  getIdentityDb: () => authFixture.database,
}));

it.runIf(process.env.IWAGRANJA_AUDIT_LAB === "1")("revoca acceso de soporte al retirar el rol y limita el cambio a la sesión que lo solicitó", async () => {
  // One connection keeps migrations and synthetic fixtures inside the rollback.
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();

  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL lock_timeout = '3s'");
    await client.query(readFileSync("drizzle/0024_identity_role.sql", "utf8"));
    const database = drizzle(client);
    authFixture.database = database;

    const supportFarm = randomUUID();
    const userId = randomUUID();
    const username = `soporte-r1-${userId}`;
    await database.insert(farms).values({ id: supportFarm, slug: username, name: "Granja sintética R1" });
    await database.insert(users).values({
      id: userId,
      username,
      name: "Soporte sintético R1",
      passwordHash: "synthetic-fixture",
      role: "admin",
      farmId: DEFAULT_FARM_ID,
    });

    await client.query("SET LOCAL ROLE gallinero_identity_role");
    const first = await createSession(userId, DEFAULT_FARM_ID);
    const second = await createSession(userId, DEFAULT_FARM_ID);

    authFixture.cookie = first;
    await switchUserSessionFarm(userId, supportFarm);
    expect(await getSessionUser()).toMatchObject({ id: userId, farmId: supportFarm, homeFarmId: DEFAULT_FARM_ID });

    authFixture.cookie = second;
    expect(await getSessionUser()).toMatchObject({ id: userId, farmId: DEFAULT_FARM_ID });

    await client.query("RESET ROLE");
    await database.update(users).set({ role: "propietario" }).where(eq(users.id, userId));
    await client.query("SET LOCAL ROLE gallinero_identity_role");

    authFixture.cookie = first;
    expect(await getSessionUser()).toBeNull();
    authFixture.cookie = second;
    expect(await getSessionUser()).toMatchObject({ id: userId, farmId: DEFAULT_FARM_ID, role: "propietario" });
    await expect(switchUserSessionFarm(userId, supportFarm)).rejects.toThrow("No tienes permiso");
  } finally {
    authFixture.cookie = undefined;
    authFixture.database = undefined;
    await client.query("ROLLBACK");
    await client.end();
  }
});
