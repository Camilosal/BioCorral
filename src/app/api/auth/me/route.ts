import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getIdentityDb } from "@/db/identity";
import { farms } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { withErrorHandler } from "@/lib/api-handler";
import { getPermissionsForRole } from "@/lib/rbac";
import { canManagePlatformTenants } from "@/lib/superadmin-tenants";

export const dynamic = "force-dynamic";

export const GET = withErrorHandler(async () => {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  let farmName: string | null = null;
  let farmSlug: string | null = null;
  let farmCode: string | null = null;
  let lifecycleState: string = user.lifecycleState || "active";
  let lifecycleEpoch: string = user.lifecycleEpoch || "";
  let lifecycleGeneration: number = user.lifecycleGeneration || 0;
  try {
    const [farm] = await getIdentityDb()
      .select({ name: farms.name, slug: farms.slug, code: farms.code, lifecycleState: farms.lifecycleState, lifecycleEpoch: farms.lifecycleEpoch, lifecycleGeneration: farms.lifecycleGeneration })
      .from(farms)
      .where(eq(farms.id, user.farmId))
      .limit(1);
    if (farm) {
      farmName = farm.name;
      farmSlug = farm.slug;
      farmCode = farm.code;
      lifecycleState = farm.lifecycleState;
      lifecycleEpoch = farm.lifecycleEpoch;
      lifecycleGeneration = farm.lifecycleGeneration;
    }
  } catch {
    // Non-fatal: still return session user even if farm metadata lookup fails
  }

  return NextResponse.json({
    ...user,
    farmName,
    farmSlug,
    farmCode,
    lifecycleState,
    lifecycleEpoch,
    lifecycleGeneration,
    permissions: getPermissionsForRole(user.role),
    // Curaduría de referencia global: se expone el mismo predicado que exige la API (no un rol)
    // para que el UI de granja no pueda contradecir al servidor.
    isPlatformCurator: canManagePlatformTenants(user),
  });
});
