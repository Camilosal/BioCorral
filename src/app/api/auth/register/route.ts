import { OFFLINE_LOGOUT_COOKIE } from "@/lib/offline/origin";
import { NextRequest, NextResponse } from "next/server";
import { and, eq, isNull, sql } from "drizzle-orm";
import crypto from "node:crypto";
import { db } from "@/db";
import { AuthIntentConflict, authIntentSecret, hashAuthIntent, readAuthIntent } from "@/lib/auth-intent";
import { controlDb } from "@/db/control";
import { appSettings, farmSubscriptions, farms, registrationReceipts, registrationSeedReceipts, users } from "@/db/schema";
import { runWithFarmContext } from "@/db/tenant-context";
import { safeParseJson, withApiHandler } from "@/lib/api-handler";
import { createSession, hashPassword, sessionCookieName, verifyPassword } from "@/lib/auth";
import { generateUniqueFarmCode } from "@/lib/farm-code.server";
import { createDefaultProgressiveConfig, PROGRESSIVE_CONFIG_SETTING_KEY } from "@/lib/onboarding";
import { seedStarterFeedsAndPrograms } from "@/lib/feeding/default-tenant-seed";
import { LEGAL_CONSENT_SETTING_KEY, LEGAL_DOCS_VERSION } from "@/lib/legal";
import { notifyNewFarmRegistration } from "@/lib/notifications";
import { isRequestRateLimited } from "@/lib/rate-limit";
import { invalidateSettingsCache } from "@/lib/settings";

export const dynamic = "force-dynamic";

function registrationRecoveryCode(key: string, passwordHash: string): string {
  const suffix = authIntentSecret("registration:recovery-code", key, passwordHash).slice(0, 12);
  return `IWG-${suffix.toUpperCase()}`;
}

async function seedRegisteredFarm(farmId: string): Promise<void> {
  await runWithFarmContext(farmId, () => db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${"registration-seed:" + farmId}, 0))`);
    const [done] = await tx.select().from(registrationSeedReceipts)
      .where(eq(registrationSeedReceipts.farmId, farmId)).limit(1);
    if (done) return;
    await seedStarterFeedsAndPrograms(farmId, tx);
    await tx.insert(registrationSeedReceipts).values({ farmId });
  }));
}

function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function toFarmSlug(farmName: string): string {
  const base = farmName
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  const suffix = crypto.randomBytes(3).toString("hex");
  return `${base || "granja"}-${suffix}`;
}

async function register(req: NextRequest) {
  if (
    isRequestRateLimited(req, {
      namespace: "register",
      windowMs: 15 * 60 * 1000,
      maxAttempts: 12,
    })
  ) {
    return NextResponse.json(
      { error: "Demasiados registros recientes desde esta conexión. Espera 15 minutos antes de crear otra granja." },
      { status: 429 },
    );
  }

  const body = await safeParseJson(req);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Solicitud inválida" }, { status: 400 });
  }

  const farmName = typeof body.farmName === "string" ? body.farmName.trim() : "";
  const ownerName = typeof body.ownerName === "string" ? body.ownerName.trim() : "";
  const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const qrSource = typeof body.qrSource === "string" && body.qrSource.trim() ? body.qrSource.trim().slice(0, 120) : null;
  const allyCode = typeof body.allyCode === "string" && body.allyCode.trim() ? body.allyCode.trim().slice(0, 120) : null;

  if (body.acceptLegal !== true) {
    return NextResponse.json(
      {
        error:
          "Debes aceptar los términos, la política de retracto y la autorización de tratamiento de datos para crear tu granja",
      },
      { status: 400 },
    );
  }

  if (farmName.length < 2) {
    return NextResponse.json({ error: "Ingresa el nombre de tu finca o granja" }, { status: 400 });
  }
  if (ownerName.length < 2) {
    return NextResponse.json({ error: "Ingresa tu nombre completo" }, { status: 400 });
  }
  if (username.length < 3) {
    return NextResponse.json(
      { error: "Ingresa un usuario, celular o correo (mínimo 3 caracteres)" },
      { status: 400 },
    );
  }
  if (password.length < 8) {
    return NextResponse.json(
      { error: "La contraseña debe tener al menos 8 caracteres" },
      { status: 400 },
    );
  }

  const key = readAuthIntent(req.headers) ?? crypto.randomUUID();
  const intentKeyHash = hashAuthIntent("registration:key", [key]);
  const fingerprint = (passwordHash: string) => hashAuthIntent("registration:v1", [
    farmName, ownerName, username, qrSource ?? "", allyCode ?? "",
    authIntentSecret("registration:credentials", key, passwordHash),
  ]);

  const created = await controlDb.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${"registration:" + intentKeyHash}, 0))`);
    const [receipt] = await tx.select().from(registrationReceipts)
      .where(eq(registrationReceipts.intentKeyHash, intentKeyHash)).limit(1);
    if (receipt) {
      const [farm] = await tx.select().from(farms).where(eq(farms.id, receipt.farmId)).limit(1);
      const [account] = await tx.select().from(users).where(eq(users.id, receipt.ownerId)).limit(1);
      if (!farm || !account || account.farmId !== farm.id || farm.ownerUserId !== account.id ||
          receipt.intentHash !== fingerprint(account.passwordHash) ||
          !(await verifyPassword(password, account.passwordHash))) {
        throw new AuthIntentConflict("La clave de registro ya se usó con otros datos");
      }
      const { id, farmId, username, name, role } = account;
      const candidateCode = registrationRecoveryCode(key, account.passwordHash);
      return {
        farm,
        owner: { id, farmId, username, name, role },
        passwordHash: account.passwordHash,
        intentHash: receipt.intentHash,
        recoveryCode: account.recoveryCodeHash === sha256(candidateCode) ? candidateCode : null,
      };
    }

    const now = new Date();
    const passwordHash = await hashPassword(password);
    const intentHash = fingerprint(passwordHash);
    const recoveryCode = registrationRecoveryCode(key, passwordHash);
    const recoveryCodeHash = sha256(recoveryCode);
    const slug = toFarmSlug(farmName);
    const code = await generateUniqueFarmCode(tx);
    const [farm] = await tx
      .insert(farms)
      .values({
        code,
        slug,
        name: farmName,
        deploymentMode: "saas",
        qrSource,
        allyCode,
        planCode: "FREEMIUM_SEMILLA",
        trialEndsAt: null,
      })
      .returning();

    const [owner] = await tx
      .insert(users)
      .values({
        farmId: farm.id,
        username,
        passwordHash,
        recoveryCodeHash,
        recoveryCodeIssuedAt: now,
        name: ownerName,
        role: "propietario",
      })
      .returning({
        id: users.id,
        farmId: users.farmId,
        username: users.username,
        name: users.name,
        role: users.role,
      });

    await tx
      .update(farms)
      .set({ ownerUserId: owner.id, updatedAt: new Date() })
      .where(eq(farms.id, farm.id));

    await tx.insert(farmSubscriptions).values({
      farmId: farm.id,
      planCode: "FREEMIUM_SEMILLA",
      status: "freemium",
      maxActiveBatches: 1,
      maxUsers: 1,
      currentPeriodStart: now,
      currentPeriodEnd: null,
    });

    const initialConfig = {
      ...createDefaultProgressiveConfig("PEQUENO"),
      onboardingCompleted: false,
    };

    const initialSettings = [
      {
        farmId: farm.id,
        key: PROGRESSIVE_CONFIG_SETTING_KEY,
        value: JSON.stringify(initialConfig),
      },
      {
        farmId: farm.id,
        key: "farm.name",
        value: farmName,
      },
      {
        farmId: farm.id,
        key: "farm.admin_name",
        value: ownerName,
      },
      {
        farmId: farm.id,
        key: LEGAL_CONSENT_SETTING_KEY,
        value: JSON.stringify({
          acceptedAt: now.toISOString(),
          version: LEGAL_DOCS_VERSION,
          documents: ["terminos", "retracto", "privacidad"],
          userId: owner.id,
        }),
      },
    ];

    await tx.execute(sql`select set_config('app.current_farm_id', ${farm.id}, true)`);

    for (const entry of initialSettings) {
      await tx
        .insert(appSettings)
        .values(entry)
        .onConflictDoUpdate({
          target: [appSettings.farmId, appSettings.key],
          set: { value: entry.value, updatedAt: new Date() },
        });
    }

    await tx.insert(registrationReceipts).values({ intentKeyHash, intentHash, farmId: farm.id, ownerId: owner.id });
    return { farm, owner, passwordHash, intentHash, recoveryCode };
  });

  await seedRegisteredFarm(created.farm.id);
  invalidateSettingsCache();

  const rawToken = await createSession(created.owner.id, created.farm.id, {
    key, namespace: "registration", fingerprint: created.intentHash, passwordHash: created.passwordHash,
  });

  const [completed] = await controlDb.update(registrationReceipts).set({ completedAt: new Date() })
    .where(and(eq(registrationReceipts.intentKeyHash, intentKeyHash), isNull(registrationReceipts.completedAt)))
    .returning({ farmId: registrationReceipts.farmId });
  if (completed && created.recoveryCode) {
    void notifyNewFarmRegistration({
      farmName: created.farm.name,
      ownerName: created.owner.name,
      username: created.owner.username,
      recoveryCode: created.recoveryCode,
    });
  }

  const response = NextResponse.json(
    {
      ok: true,
      farmId: created.farm.id,
      farmCode: created.farm.code,
      farm: {
        id: created.farm.id,
        code: created.farm.code,
        slug: created.farm.slug,
        name: created.farm.name,
        planCode: created.farm.planCode,
        trialEndsAt: created.farm.trialEndsAt,
      },
      user: created.owner,
      recoveryCode: created.recoveryCode,
      redirectTo: "/inicio?wizard=1",
    },
    { status: 201 },
  );

  response.cookies.set(sessionCookieName, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: req.nextUrl.protocol === "https:",
    maxAge: 30 * 24 * 60 * 60,
  });

  response.cookies.set(OFFLINE_LOGOUT_COOKIE, "", { sameSite: "lax", path: "/", maxAge: 0 });
  return response;
}

export const POST = withApiHandler(async (req: NextRequest) => {
  try {
    return await register(req);
  } catch (error) {
    if (error instanceof AuthIntentConflict) {
      return NextResponse.json({ code: "AUTH_INTENT_CONFLICT", error: error.message }, { status: 409 });
    }
    throw error;
  }
});
