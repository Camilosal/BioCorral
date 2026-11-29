import { createHash, randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { and, eq, ne, sql } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { controlDb } from "@/db/control";
import { exportTokens, farmLifecycleEvents, farmLifecycleTombstones, farms, sessions, users } from "@/db/schema";
import { getSessionUser, sessionCookieName, verifyPassword } from "@/lib/auth";
import { ApiHttpError, safeParseJson, withApiHandler } from "@/lib/api-handler";

export const dynamic = "force-dynamic";
const GRACE_DAYS = 30;

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

async function verifyFarmOwnerReauthentication(password: string) {
  const actor = await getSessionUser();
  if (!actor || actor.role !== "propietario") {
    throw new ApiHttpError(403, "Solo el propietario de esta granja puede cambiar su ciclo de vida.", { code: "FARM_LIFECYCLE_OWNER_REQUIRED" });
  }
  const [farm] = await controlDb.select({ ownerUserId: farms.ownerUserId })
    .from(farms).where(eq(farms.id, actor.farmId)).limit(1);
  if (!farm || farm.ownerUserId !== actor.id) {
    throw new ApiHttpError(403, "La sesión no pertenece al propietario actual de la granja.", { code: "FARM_LIFECYCLE_OWNER_REQUIRED" });
  }
  const [owner] = await controlDb.select({ passwordHash: users.passwordHash })
    .from(users).where(and(eq(users.id, actor.id), eq(users.farmId, actor.farmId))).limit(1);
  if (!owner || !password.trim() || !(await verifyPassword(password, owner.passwordHash))) {
    throw new ApiHttpError(401, "Confirma la contraseña del propietario para continuar.", { code: "FARM_LIFECYCLE_REAUTH_REQUIRED" });
  }
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(sessionCookieName)?.value;
  if (!sessionToken) throw new ApiHttpError(401, "La sesión de propietario no está disponible.");
  return { actor, sessionTokenHash: sha256(sessionToken) };
}

export const GET = withApiHandler(async () => {
  const actor = await getSessionUser();
  if (!actor || actor.role !== "propietario") {
    return NextResponse.json(
      { code: "FARM_LIFECYCLE_OWNER_REQUIRED", error: "Solo el propietario de esta granja puede consultar su ciclo de vida." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const [farm] = await controlDb.select({
    ownerUserId: farms.ownerUserId,
    lifecycleState: farms.lifecycleState,
    deletionRequestedAt: farms.deletionRequestedAt,
    purgeAfter: farms.purgeAfter,
    purgeStartedAt: farms.purgeStartedAt,
    purgedAt: farms.purgedAt,
  }).from(farms).where(eq(farms.id, actor.farmId)).limit(1);

  if (!farm || farm.ownerUserId !== actor.id) {
    return NextResponse.json(
      { code: "FARM_LIFECYCLE_OWNER_REQUIRED", error: "La sesión no pertenece al propietario actual de la granja." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json({
    state: farm.lifecycleState,
    deletionRequestedAt: farm.deletionRequestedAt,
    purgeAfter: farm.purgeAfter,
    purgeStartedAt: farm.purgeStartedAt,
    purgedAt: farm.purgedAt,
    graceDays: GRACE_DAYS,
  }, { headers: { "Cache-Control": "no-store" } });
});

export const POST = withApiHandler(async (req: NextRequest) => {
  const body = await safeParseJson(req);
  const action = body?.action;
  const password = typeof body?.password === "string" ? body.password : "";
  if (action !== "request_deletion" && action !== "restore") {
    return NextResponse.json({ code: "FARM_LIFECYCLE_ACTION_INVALID", error: "La acción de ciclo de vida no es válida." }, { status: 400 });
  }

  const { actor, sessionTokenHash } = await verifyFarmOwnerReauthentication(password);
  const now = new Date();

  const result = await controlDb.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${"farm-lifecycle:" + actor.farmId}, 0))`);
    const [farm] = await tx.select({
      id: farms.id,
      ownerUserId: farms.ownerUserId,
      lifecycleState: farms.lifecycleState,
      deletionRequestedAt: farms.deletionRequestedAt,
      purgeAfter: farms.purgeAfter,
    }).from(farms).where(eq(farms.id, actor.farmId)).for("update").limit(1);
    if (!farm || farm.ownerUserId !== actor.id) {
      throw new ApiHttpError(403, "La granja ya no pertenece a este propietario.", { code: "FARM_LIFECYCLE_OWNER_REQUIRED" });
    }

    if (action === "request_deletion") {
      if (farm.lifecycleState === "deletion_pending") {
        return { state: farm.lifecycleState, purgeAfter: farm.purgeAfter, alreadyApplied: true };
      }
      if (farm.lifecycleState !== "active") {
        throw new ApiHttpError(410, "Esta granja ya no admite una solicitud de baja.", { code: "FARM_LIFECYCLE_BLOCKED" });
      }
      const purgeAfter = new Date(now.getTime() + GRACE_DAYS * 24 * 60 * 60 * 1000);
      await tx.update(exportTokens).set({ revokedAt: now }).where(and(eq(exportTokens.farmId, actor.farmId), sql`${exportTokens.revokedAt} IS NULL`));
      await tx.execute(sql`SELECT public.revoke_farm_integration_secrets(${actor.farmId}::uuid)`);
      await tx.delete(sessions).where(and(eq(sessions.farmId, actor.farmId), ne(sessions.tokenHash, sessionTokenHash)));
      await tx.update(farms).set({
        lifecycleState: "deletion_pending",
        lifecycleEpoch: randomUUID(),
        lifecycleGeneration: sql`${farms.lifecycleGeneration} + 1`,
        deletionRequestedAt: now,
        purgeAfter,
        purgeStartedAt: null,
        purgedAt: null,
        sensorTokenHash: null,
        sensorTokenPrefix: null,
        updatedAt: now,
      }).where(eq(farms.id, actor.farmId));
      await tx.insert(farmLifecycleTombstones).values({
        farmId: actor.farmId,
        deletionRequestedAt: now,
        purgeAfter,
        updatedAt: now,
      });
      await tx.insert(farmLifecycleEvents).values({
        farmId: actor.farmId,
        actorUserId: actor.id,
        eventType: "deletion_requested",
        occurredAt: now,
        details: { graceDays: GRACE_DAYS, purgeAfter: purgeAfter.toISOString(), secretsRevoked: true },
      });
      return { state: "deletion_pending", purgeAfter, alreadyApplied: false };
    }

    if (farm.lifecycleState !== "deletion_pending" || !farm.purgeAfter || farm.purgeAfter.getTime() <= now.getTime()) {
      throw new ApiHttpError(410, "El plazo para restaurar esta granja terminó o la purga ya comenzó.", { code: "FARM_LIFECYCLE_RESTORE_EXPIRED" });
    }
    await tx.update(farms).set({
      lifecycleState: "active",
      lifecycleEpoch: randomUUID(),
      lifecycleGeneration: sql`${farms.lifecycleGeneration} + 1`,
      deletionRequestedAt: null,
      purgeAfter: null,
      purgeStartedAt: null,
      purgedAt: null,
      updatedAt: now,
    }).where(eq(farms.id, actor.farmId));
    await tx.delete(farmLifecycleTombstones).where(eq(farmLifecycleTombstones.farmId, actor.farmId));
    await tx.insert(farmLifecycleEvents).values({
      farmId: actor.farmId,
      actorUserId: actor.id,
      eventType: "deletion_cancelled",
      occurredAt: now,
      details: { farmIdPreserved: true, secretsRequireReconnection: true, oldOfflineQueueRequiresReview: true },
    });
    return { state: "active", purgeAfter: null, alreadyApplied: false };
  });

  return NextResponse.json({ ok: true, ...result, farmId: actor.farmId, graceDays: GRACE_DAYS });
});
