import { isNull, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { withApiHandler } from "@/lib/api-handler";
import { canManagePlatformTenants } from "@/lib/superadmin-tenants";
import { getSessionUser } from "@/lib/auth";
import { controlDb } from "@/db/control";
import { financeCapexItems, financeConcepts } from "@/db/schema";
import { seedFinanceMasters } from "@/lib/finance/concepts-db";
import { invalidateFinanceCatalogCache } from "@/lib/finance/finance-catalog-snapshot";

export const dynamic = "force-dynamic";

/**
 * POST /api/superadmin/conceptos-maestros/seed
 * SIEMBRA ÚNICA de arranque del maestro financiero desde el dump canónico
 * (db/seed/finance-master-canonical.sql, filas farm_id NULL). Si el maestro ya
 * tiene filas (egresos o CAPEX con farm_id NULL) rechaza con 409: la curaduría
 * vive en la base de datos y re-sembrar desde el código resucitaría conceptos
 * desactivados/eliminados y dejaría siembras parciales. Para resembrar, se
 * restaura una copia de la base de datos o se regenera el dump desde la BD
 * curada (Rulings 15-18). Corre en el pool de control (controlDb /
 * gallinero_control_role): el pool de tenant exige contexto de granja y sus
 * policies RLS (mig 0048) no permiten escribir filas del maestro.
 */
export const POST = withApiHandler(async () => {
  const user = await getSessionUser();
  if (!canManagePlatformTenants(user)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const [expenses, capex] = await Promise.all([
    controlDb
      .select({ n: sql<number>`count(*)::int` })
      .from(financeConcepts)
      .where(isNull(financeConcepts.farmId)),
    controlDb
      .select({ n: sql<number>`count(*)::int` })
      .from(financeCapexItems)
      .where(isNull(financeCapexItems.farmId)),
  ]);
  if (Number(expenses[0]?.n ?? 0) + Number(capex[0]?.n ?? 0) > 0) {
    return NextResponse.json(
      {
        error:
          "El maestro ya está sembrado; la curaduría vive en la base de datos. " +
          "Para resembrar, restaura una copia de la base de datos.",
      },
      { status: 409 },
    );
  }

  const summary = await seedFinanceMasters(controlDb);
  // Maestro global escrito: cae el caché de todas las granjas (sin `farmId`) para que la
  // siembra de arranque se vea al instante en vez de esperar la TTL de 60 s.
  invalidateFinanceCatalogCache();
  return NextResponse.json({ ok: true, ...summary });
});