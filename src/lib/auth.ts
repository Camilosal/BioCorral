import { OFFLINE_LOGOUT_COOKIE } from "@/lib/offline/origin";
import { scrypt, randomBytes, createHash, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { getIdentityDb } from "@/db/identity";
import { farms, sessions, users } from "@/db/schema";
import { eq, and, gt, desc } from "drizzle-orm";
import { isFarmId } from "@/db/tenant-context";
import { canManagePlatformTenants } from "@/lib/superadmin-tenants";

const scryptAsync = promisify(scrypt) as (
  password: string,
  salt: string,
  keylen: number
) => Promise<Buffer>;

const SESSION_COOKIE = "galli_session";
const SESSION_DAYS = 7;
const MAX_SESSIONS_PER_USER = 5;

// ─── Password hashing (scrypt) ───
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const derived = await scryptAsync(password, salt, 64);
  return `${salt}:${derived.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const derived = await scryptAsync(password, salt, 64);
  const expected = Buffer.from(hash, "hex");
  return derived.length === expected.length && timingSafeEqual(derived, expected);
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

// ─── Sessions ───
export async function createSession(userId: string, farmId?: string | null): Promise<string> {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);

  let resolvedFarmId = farmId || null;
  if (!resolvedFarmId) {
    const [u] = await getIdentityDb().select({ farmId: users.farmId }).from(users).where(eq(users.id, userId)).limit(1);
    resolvedFarmId = u?.farmId || null;
  }

  if (!isFarmId(resolvedFarmId)) throw new Error("No hay una granja válida para la sesión");

  // Limit active sessions per user (rotate oldest)
  const active = await getIdentityDb().select().from(sessions).where(eq(sessions.userId, userId)).orderBy(desc(sessions.createdAt));
  if (active.length >= MAX_SESSIONS_PER_USER) {
    const toDelete = active.slice(MAX_SESSIONS_PER_USER - 1).map((s) => s.id);
    for (const sid of toDelete) {
      await getIdentityDb().delete(sessions).where(eq(sessions.id, sid));
    }
  }

  await getIdentityDb().insert(sessions).values({
    userId,
    farmId: resolvedFarmId,
    tokenHash: sha256(token),
    expiresAt,
  });

  return token;
}

export async function getSessionUser(): Promise<{
  id: string;
  username: string;
  name: string;
  role: string;
  farmId: string;
  homeFarmId?: string;
} | null> {
  const cookieStore = await cookies();
  if (cookieStore.get(OFFLINE_LOGOUT_COOKIE)?.value === "1") return null;
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const [session] = await getIdentityDb()
    .select({
      id: sessions.id,
      expiresAt: sessions.expiresAt,
      sessionFarmId: sessions.farmId,
      user: {
        id: users.id,
        username: users.username,
        name: users.name,
        role: users.role,
        farmId: users.farmId,
      },
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .innerJoin(farms, eq(farms.id, sessions.farmId))
    .where(and(eq(sessions.tokenHash, sha256(token)), gt(sessions.expiresAt, new Date())))
    .limit(1);

  if (!session?.user.farmId || !session.sessionFarmId) return null;

  if (
    session.sessionFarmId !== session.user.farmId &&
    !canManagePlatformTenants({ role: session.user.role, homeFarmId: session.user.farmId })
  ) {
    return null;
  }

  return {
    ...session.user,
    farmId: session.sessionFarmId,
    homeFarmId: session.user.farmId,
  };
}

export async function switchUserSessionFarm(userId: string, targetFarmId: string): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const actor = await getSessionUser();
  if (!token || actor?.id !== userId || !canManagePlatformTenants(actor)) {
    throw new Error("No tienes permiso para cambiar el contexto de esta sesión");
  }

  const [updated] = await getIdentityDb()
    .update(sessions)
    .set({ farmId: targetFarmId })
    .where(and(
      eq(sessions.userId, userId),
      eq(sessions.tokenHash, sha256(token)),
      gt(sessions.expiresAt, new Date()),
    ))
    .returning({ id: sessions.id });

  if (!updated) throw new Error("La sesión ya no está disponible");
}

export async function destroySession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (token) {
    await getIdentityDb().delete(sessions).where(eq(sessions.tokenHash, sha256(token)));
  }
}

export const sessionCookieName = SESSION_COOKIE;
