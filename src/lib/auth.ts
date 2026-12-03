import { OFFLINE_LOGOUT_COOKIE } from "@/lib/offline/origin";
import { scrypt, randomBytes, createHash, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { getIdentityDb } from "@/db/identity";
import { authSessionReceipts, farms, sessions, users } from "@/db/schema";
import { AuthIntentConflict, authIntentSecret, hashAuthIntent } from "@/lib/auth-intent";
import { eq, and, gt, desc, inArray, sql } from "drizzle-orm";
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
type SessionIntent = {
  key: string;
  namespace: "login" | "registration";
  fingerprint: string;
  passwordHash: string;
};

export async function createSession(
  userId: string,
  farmId?: string | null,
  intent?: SessionIntent,
): Promise<string> {
  const token = intent
    ? authIntentSecret(intent.namespace + ":session-token", intent.key, intent.passwordHash)
    : randomBytes(32).toString("hex");
  const tokenHash = sha256(token);
  const intentKeyHash = intent && hashAuthIntent(intent.namespace + ":session-key", [intent.key]);

  await getIdentityDb().transaction(async (tx) => {
    if (intentKeyHash) {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${"auth-intent:" + intentKeyHash}, 0))`);
    }
    // Every login for this user shares the quota, including sessions in another farm.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${"auth-session:" + userId}, 0))`);
    const [user] = await tx.select({ farmId: users.farmId, passwordHash: users.passwordHash })
      .from(users).where(eq(users.id, userId)).for("update").limit(1);
    const resolvedFarmId = farmId || user?.farmId;
    if (!user || !isFarmId(resolvedFarmId)) throw new Error("No hay una granja válida para la sesión");
    if (intent && user.passwordHash !== intent.passwordHash) {
      throw new AuthIntentConflict("Las credenciales cambiaron. Vuelve a iniciar sesión");
    }

    const now = new Date();
    if (intent && intentKeyHash) {
      const [prior] = await tx.select().from(authSessionReceipts)
        .where(eq(authSessionReceipts.intentKeyHash, intentKeyHash)).limit(1);
      if (prior) {
        if (prior.userId !== userId || prior.farmId !== resolvedFarmId || prior.intentHash !== intent.fingerprint) {
          throw new AuthIntentConflict("La clave ya se usó con otros datos");
        }
        const [activeSession] = await tx.select({ id: sessions.id }).from(sessions)
          .where(and(
            eq(sessions.userId, userId), eq(sessions.farmId, resolvedFarmId),
            eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, now),
          )).limit(1);
        if (!activeSession || prior.expiresAt <= now) {
          throw new AuthIntentConflict("La sesión anterior ya no está disponible. Inicia sesión nuevamente");
        }
        return;
      }
    }

    const toDelete = await tx
      .select({ id: sessions.id })
      .from(sessions)
      .where(and(eq(sessions.userId, userId), eq(sessions.ephemeral, false)))
      .orderBy(desc(sessions.createdAt), desc(sessions.id))
      .offset(MAX_SESSIONS_PER_USER - 1);
    if (toDelete.length) {
      await tx.delete(sessions).where(inArray(sessions.id, toDelete.map(({ id }) => id)));
    }

    const expiresAt = new Date(now.getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000);
    await tx.insert(sessions).values({ userId, farmId: resolvedFarmId, tokenHash, expiresAt, createdAt: now });
    if (intent && intentKeyHash) {
      await tx.insert(authSessionReceipts).values({
        intentKeyHash, intentHash: intent.fingerprint, userId, farmId: resolvedFarmId, expiresAt,
      });
    }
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
  lifecycleState?: "active" | "deletion_pending" | "purging" | "purged";
  lifecycleEpoch?: string;
  lifecycleGeneration?: number;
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
      lifecycleState: farms.lifecycleState,
      lifecycleEpoch: farms.lifecycleEpoch,
      lifecycleGeneration: farms.lifecycleGeneration,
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
    lifecycleState: session.lifecycleState as "active" | "deletion_pending" | "purging" | "purged",
    lifecycleEpoch: session.lifecycleEpoch,
    lifecycleGeneration: session.lifecycleGeneration,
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
