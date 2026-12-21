import { timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { controlDb as db } from "@/db/control";
import { farms } from "@/db/schema";
import { withErrorHandler } from "@/lib/api-handler";
import { runWithFarmContext } from "@/db/tenant-context";
import { runFeedProgramCatchup } from "@/lib/feeding/runProgram";
import { todayColombiaIso } from "@/lib/date-validation";

export const dynamic = "force-dynamic";
export const maxDuration = 600;
const MAX_FARMS_PER_RUN = 20;

function isAuthorized(request: NextRequest): boolean {
  const expected = process.env.CRON_SECRET || "";
  const actual = /^Bearer\s+(\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1] ?? "";
  if (!expected || !actual) return false;
  const expectedBytes = Buffer.from(expected);
  const actualBytes = Buffer.from(actual);
  return expectedBytes.length === actualBytes.length && timingSafeEqual(expectedBytes, actualBytes);
}

/**
 * Cron diario: materializa el consumo del programa de alimentación de todas las
 * granjas activas. Idempotente por checkpoint (puede re-ejecutarse sin duplicar).
 * Auth: Bearer CRON_SECRET (mismo patrón que /api/cron/suscripciones-vencidas).
 */
export const POST = withErrorHandler(async (request: NextRequest) => {
  if (!process.env.CRON_SECRET) {
    return NextResponse.json({ error: "El catchup diario del programa de alimentación no está configurado." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }

  const activeFarms = await db
    .select({ id: farms.id })
    .from(farms)
    .where(eq(farms.lifecycleState, "active"))
    .orderBy(farms.id)
    .limit(MAX_FARMS_PER_RUN);

  const asOf = todayColombiaIso();
  const results: Array<{ farmId: string; throughDate?: string | null; movementsCreated?: number; error?: string }> = [];
  let failures = 0;
  for (const farm of activeFarms) {
    try {
      const result = await runWithFarmContext(farm.id, () => runFeedProgramCatchup(asOf));
      results.push({
        farmId: farm.id,
        throughDate: result?.throughDate ?? null,
        movementsCreated: result?.movementsCreated ?? 0,
      });
    } catch (error) {
      failures += 1;
      console.error("[cron/feed-program-catchup] fallo en granja:", error);
      results.push({ farmId: farm.id, error: "CATCHUP_FAILED" });
    }
  }

  return NextResponse.json(
    { ok: failures === 0, scanned: activeFarms.length, failures, results },
    { status: failures === 0 ? 200 : 207, headers: { "Cache-Control": "no-store" } },
  );
});