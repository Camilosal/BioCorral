import { AuthIntentConflict, hashAuthIntent, readAuthIntent } from "@/lib/auth-intent";
import { OFFLINE_LOGOUT_COOKIE } from "@/lib/offline/origin";
import { getIdentityDb } from "@/db/identity";
import { farms, users } from "@/db/schema";
import { and, eq, sql } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { verifyPassword, createSession, sessionCookieName } from "@/lib/auth";
import { withErrorHandler, safeParseJson } from "@/lib/api-handler";
import { describeFarmCodeError, isValidFarmCode, normalizeFarmCode } from "@/lib/farm-code";

export const dynamic = "force-dynamic";

const MAX_AGE = 7 * 24 * 60 * 60; // seconds

export const POST = withErrorHandler(async (req: NextRequest) => {
  const body = await safeParseJson(req);
  const rawUsername = typeof body?.username === "string" ? body.username.trim() : "";
  const normalizedUsername = rawUsername.toLowerCase();
  const password = typeof body?.password === "string" ? body.password : "";
  const rawFarmCode = typeof body?.farmCode === "string" ? body.farmCode.trim() : "";

  if (!normalizedUsername || !password) {
    return NextResponse.json({ error: "Usuario y contraseña requeridos" }, { status: 400 });
  }

  let authenticatedUser: typeof users.$inferSelect | null = null;
  let activeFarm: { id: string; code: string; name: string; ownerUserId: string | null; lifecycleState: string; lifecycleEpoch: string; lifecycleGeneration: number } | null = null;

  if (rawFarmCode) {
    const normalizedCode = normalizeFarmCode(rawFarmCode);
    if (!isValidFarmCode(normalizedCode)) {
      return NextResponse.json(
        {
          code: "INVALID_FARM_CODE",
          error: describeFarmCodeError(rawFarmCode) || "Código de granja inválido.",
        },
        { status: 400 },
      );
    }

    const [farm] = await getIdentityDb()
      .select({ id: farms.id, code: farms.code, name: farms.name, ownerUserId: farms.ownerUserId, lifecycleState: farms.lifecycleState, lifecycleEpoch: farms.lifecycleEpoch, lifecycleGeneration: farms.lifecycleGeneration })
      .from(farms)
      .where(eq(farms.code, normalizedCode))
      .limit(1);

    if (farm) {
      const [user] = await getIdentityDb()
        .select()
        .from(users)
        .where(and(eq(users.farmId, farm.id), sql`lower(${users.username}) = ${normalizedUsername}`))
        .limit(1);
      if (user && (await verifyPassword(password, user.passwordHash))) {
        authenticatedUser = user;
        activeFarm = farm;
      }
    }

    if (!authenticatedUser || !activeFarm) {
      return NextResponse.json(
        { error: "Usuario, código de granja o contraseña incorrectos" },
        { status: 401 },
      );
    }
  } else {
    const matches = await getIdentityDb()
      .select()
      .from(users)
      .where(sql`lower(${users.username}) = ${normalizedUsername}`)
      .limit(2);

    if (matches.length > 1) {
      return NextResponse.json(
        {
          code: "FARM_CODE_REQUIRED",
          error:
            "Hay más de una cuenta con este usuario. Ingresa el Código de Granja (6 caracteres, ej. 7K4M2P).",
        },
        { status: 409 },
      );
    }

    const [user] = matches;
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      return NextResponse.json({ error: "Usuario o contraseña incorrectos" }, { status: 401 });
    }

    authenticatedUser = user;
    const [farm] = await getIdentityDb()
      .select({ id: farms.id, code: farms.code, name: farms.name, ownerUserId: farms.ownerUserId, lifecycleState: farms.lifecycleState, lifecycleEpoch: farms.lifecycleEpoch, lifecycleGeneration: farms.lifecycleGeneration })
      .from(farms)
      .where(eq(farms.id, user.farmId))
      .limit(1);
    activeFarm = farm || null;
  }

  if (!activeFarm) {
    return NextResponse.json({ error: "Usuario o contraseña incorrectos" }, { status: 401 });
  }
  if (activeFarm.lifecycleState === "purged" || activeFarm.lifecycleState === "purging") {
    return NextResponse.json({ code: "FARM_LIFECYCLE_BLOCKED", error: "Esta granja ya no está disponible." }, { status: 410 });
  }
  if (activeFarm.lifecycleState === "deletion_pending" && activeFarm.ownerUserId !== authenticatedUser?.id) {
    return NextResponse.json({ code: "FARM_LIFECYCLE_BLOCKED", error: "La granja está en proceso de baja. Solo su propietario puede cancelarla durante el plazo de restauración." }, { status: 410 });
  }

  let token: string;
  try {
    const key = readAuthIntent(req.headers);
    token = await createSession(authenticatedUser.id, authenticatedUser.farmId, key ? {
      key,
      namespace: "login",
      fingerprint: hashAuthIntent("login:v1", [normalizedUsername, normalizeFarmCode(rawFarmCode)]),
      passwordHash: authenticatedUser.passwordHash,
    } : undefined);
  } catch (error) {
    if (error instanceof AuthIntentConflict) {
      return NextResponse.json({ code: "AUTH_INTENT_CONFLICT", error: error.message }, { status: 409 });
    }
    throw error;
  }
  const response = NextResponse.json({
    id: authenticatedUser.id,
    username: authenticatedUser.username,
    name: authenticatedUser.name,
    role: authenticatedUser.role,
    farmId: authenticatedUser.farmId,
    farmCode: activeFarm?.code || null,
    farmName: activeFarm?.name || null,
    lifecycleState: activeFarm?.lifecycleState || "active",
    lifecycleEpoch: activeFarm.lifecycleEpoch,
    lifecycleGeneration: activeFarm.lifecycleGeneration,
  });
  response.cookies.set(sessionCookieName, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });

  response.cookies.set(OFFLINE_LOGOUT_COOKIE, "", { sameSite: "lax", path: "/", maxAge: 0 });
  return response;
});
