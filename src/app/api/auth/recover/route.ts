import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getIdentityDb } from "@/db/identity";
import { farms, sessions, users } from "@/db/schema";
import { hashPassword, sessionCookieName } from "@/lib/auth";
import { safeParseJson, withErrorHandler } from "@/lib/api-handler";
import { describeFarmCodeError, isValidFarmCode, normalizeFarmCode } from "@/lib/farm-code";
import { rateLimitResponse } from "@/lib/rate-limit";
import { isValidEmail, notifyAccountRecoveryCode } from "@/lib/notifications";

export const dynamic = "force-dynamic";

const RECOVERY_CODE_TTL_MS = 15 * 60 * 1000;
const REQUEST_CODE_MESSAGE =
  "Si la cuenta usa un correo válido, enviaremos un código temporal. Las cuentas sin correo deben solicitar un código temporal a soporte.";

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

async function isLimited(req: NextRequest, action: "request" | "reset", farmCode: string, username: string) {
  const config = action === "request"
    ? { windowMs: 15 * 60 * 1000, maxAttempts: 5 }
    : { windowMs: 15 * 60 * 1000, maxAttempts: 8 };
  const message = action === "request"
    ? "Demasiadas solicitudes. Espera 15 minutos y vuelve a intentarlo."
    : "Demasiados intentos. Espera 15 minutos y vuelve a intentarlo.";
  const ipLimit = await rateLimitResponse(req, {
    namespace: `recover-${action}-ip`,
    ...config,
    message,
  });
  if (ipLimit) return ipLimit;
  return rateLimitResponse(req, {
    namespace: `recover-${action}-user`,
    key: `user:${farmCode || "global"}:${username}`,
    ...config,
    message,
  });
}

export const POST = withErrorHandler(async (req: NextRequest) => {
  const body = await safeParseJson(req);
  const username = typeof body?.username === "string" ? body.username.trim().toLowerCase() : "";
  const rawFarmCode = typeof body?.farmCode === "string" ? body.farmCode.trim() : "";
  const normalizedFarmCode = rawFarmCode ? normalizeFarmCode(rawFarmCode) : "";
  const action = body?.action === "request_code" ? "request_code" : "reset";

  if (!username || username.length > 100) {
    return NextResponse.json({ error: "Ingresa tu usuario, celular o correo." }, { status: 400 });
  }
  if (rawFarmCode && !isValidFarmCode(normalizedFarmCode)) {
    return NextResponse.json(
      { code: "INVALID_FARM_CODE", error: describeFarmCodeError(rawFarmCode) || "Código de granja inválido." },
      { status: 400 },
    );
  }

  if (action === "request_code") {
    const rateLimited = await isLimited(req, "request", normalizedFarmCode, username);
    if (rateLimited) return rateLimited;

    const requested = await getIdentityDb().transaction(async (tx) => {
      let farmIdFilter: string | null = null;
      if (normalizedFarmCode) {
        const [farm] = await tx.select({ id: farms.id }).from(farms)
          .where(eq(farms.code, normalizedFarmCode)).limit(1);
        if (!farm) return { kind: "not_found" as const };
        farmIdFilter = farm.id;
      }

      const matches = await tx.select({
        id: users.id,
        username: users.username,
      }).from(users).where(
        farmIdFilter
          ? and(eq(users.farmId, farmIdFilter), sql`lower(${users.username}) = ${username}`)
          : sql`lower(${users.username}) = ${username}`,
      ).limit(2).for("update");

      if (!farmIdFilter && matches.length > 1) return { kind: "farm_code_required" as const };
      const [user] = matches;
      if (!user || !isValidEmail(user.username)) return { kind: "not_deliverable" as const };

      const recoveryCode = `IWG-${randomBytes(16).toString("hex").toUpperCase()}`;
      const recoveryCodeHash = sha256(recoveryCode);
      const issuedAt = new Date();
      const expiresAt = new Date(issuedAt.getTime() + RECOVERY_CODE_TTL_MS);
      await tx.update(users).set({
        recoveryCodeHash,
        recoveryCodeIssuedAt: issuedAt,
        recoveryCodeExpiresAt: expiresAt,
      }).where(eq(users.id, user.id));
      return { kind: "issued" as const, userId: user.id, username: user.username, recoveryCode, recoveryCodeHash, expiresAt };
    });

    if (requested.kind === "farm_code_required") {
      return NextResponse.json({
        code: "FARM_CODE_REQUIRED",
        error: "Hay más de una cuenta con este usuario. Ingresa el Código de Granja para identificar tu finca.",
      }, { status: 409 });
    }

    if (requested.kind === "issued") {
      try {
        await notifyAccountRecoveryCode({
          username: requested.username,
          recoveryCode: requested.recoveryCode,
          expiresAt: requested.expiresAt,
        });
      } catch {
        await getIdentityDb().update(users).set({
          recoveryCodeHash: null,
          recoveryCodeIssuedAt: null,
          recoveryCodeExpiresAt: null,
        }).where(and(eq(users.id, requested.userId), eq(users.recoveryCodeHash, requested.recoveryCodeHash)));
      }
    }

    return NextResponse.json({ ok: true, message: REQUEST_CODE_MESSAGE }, { status: 200 });
  }

  const recoveryCode = typeof body?.recoveryCode === "string" ? body.recoveryCode.trim() : "";
  const newPassword = typeof body?.newPassword === "string" ? body.newPassword : "";
  if (!recoveryCode || newPassword.length < 8) {
    return NextResponse.json({
      error: "No se pudo restablecer el acceso. Revisa los datos y usa una contraseña de al menos 8 caracteres.",
    }, { status: 400 });
  }
  const rateLimited = await isLimited(req, "reset", normalizedFarmCode, username);
  if (rateLimited) return rateLimited;

  const outcome = await getIdentityDb().transaction(async (tx) => {
    let farmIdFilter: string | null = null;
    if (normalizedFarmCode) {
      const [farm] = await tx.select({ id: farms.id }).from(farms)
        .where(eq(farms.code, normalizedFarmCode)).limit(1);
      if (!farm) return "failed" as const;
      farmIdFilter = farm.id;
    }

    const matches = await tx.select({
      id: users.id,
      role: users.role,
      recoveryCodeHash: users.recoveryCodeHash,
      recoveryCodeIssuedAt: users.recoveryCodeIssuedAt,
      recoveryCodeExpiresAt: users.recoveryCodeExpiresAt,
    }).from(users).where(
      farmIdFilter
        ? and(eq(users.farmId, farmIdFilter), sql`lower(${users.username}) = ${username}`)
        : sql`lower(${users.username}) = ${username}`,
    ).limit(2).for("update");

    if (!farmIdFilter && matches.length > 1) return "farm_code_required" as const;
    const [user] = matches;
    const supplied = Buffer.from(sha256(recoveryCode), "hex");
    const expected = Buffer.from(user?.recoveryCodeHash || sha256("missing-recovery-code"), "hex");
    const now = Date.now();
    const issuedAt = user?.recoveryCodeIssuedAt?.getTime() ?? Number.POSITIVE_INFINITY;
    const expiresAt = user?.recoveryCodeExpiresAt?.getTime() ?? Number.NEGATIVE_INFINITY;
    const currentCode = issuedAt <= now && expiresAt > now &&
      expiresAt <= issuedAt + RECOVERY_CODE_TTL_MS + 60_000;
    const valid = timingSafeEqual(supplied, expected) &&
      Boolean(user?.recoveryCodeHash) && currentCode;

    if (!user || !valid) return "failed" as const;
    await tx.update(users).set({
      passwordHash: await hashPassword(newPassword),
      recoveryCodeHash: null,
      recoveryCodeIssuedAt: null,
      recoveryCodeExpiresAt: null,
    }).where(eq(users.id, user.id));
    await tx.delete(sessions).where(eq(sessions.userId, user.id));
    return "ok" as const;
  });

  if (outcome === "farm_code_required") {
    return NextResponse.json({
      code: "FARM_CODE_REQUIRED",
      error: "Hay más de una cuenta con este usuario. Ingresa el Código de Granja (6 caracteres, ej. 7K4M2P) para identificar tu finca.",
    }, { status: 409 });
  }
  if (outcome !== "ok") {
    return NextResponse.json({
      error: "No se pudo restablecer el acceso. Revisa el usuario, código de granja y código de recuperación.",
    }, { status: 400 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.delete(sessionCookieName);
  return res;
});
