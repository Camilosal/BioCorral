import { timingSafeEqual } from "node:crypto";
import { sql } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { controlDb as db } from "@/db/control";
import { db as tenantDb } from "@/db";
import { farms } from "@/db/schema";
import { DEFAULT_FARM_ID, runWithFarmContext } from "@/db/tenant-context";
import { withErrorHandler } from "@/lib/api-handler";

export const dynamic = "force-dynamic";
export const maxDuration = 600;

function isAuthorized(req: NextRequest): boolean {
  const expected = process.env.CRON_SECRET || "";
  const actual = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || "";
  if (!expected || !actual) return false;
  const expectedBytes = Buffer.from(expected);
  const actualBytes = Buffer.from(actual);
  return expectedBytes.length === actualBytes.length && timingSafeEqual(expectedBytes, actualBytes);
}

function rowCount(value: unknown): number {
  const count = Number(value ?? 0);
  return Number.isSafeInteger(count) && count >= 0 ? count : 0;
}

export const POST = withErrorHandler(async (req: NextRequest) => {
  if (!process.env.CRON_SECRET) {
    return NextResponse.json({ error: "La retención programada no está configurada" }, { status: 503 });
  }
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const modeHeader = req.headers.get("x-iwagranja-retention-mode");
  if (modeHeader && modeHeader !== "dry-run" && modeHeader !== "execute") {
    return NextResponse.json({ error: "Modo de retención inválido" }, { status: 400 });
  }
  const dryRun = modeHeader !== "execute";
  const farmRows = await db.select({ id: farms.id, lifecycleState: farms.lifecycleState }).from(farms);
  const farmIds = farmRows
    .filter((row) => row.lifecycleState !== "purging" && row.lifecycleState !== "purged")
    .map((row) => row.id);
  if (!farmRows.some((row) => row.id === DEFAULT_FARM_ID)) farmIds.push(DEFAULT_FARM_ID);
  const startedAt = new Date().toISOString();
  const results: Array<{
    farmId: string;
    expiredRows: number;
    prunedRows: number;
    prunedThroughRevision: string | null;
    error?: string;
  }> = [];

  for (const farmId of farmIds) {
    try {
      const result = await runWithFarmContext(farmId, async () => {
        const expiredResult = await tenantDb.execute(sql`
          SELECT count(*)::text AS expired_rows
          FROM public.farm_integration_changes
          WHERE farm_id = ${farmId}::uuid
            AND changed_at < clock_timestamp() - interval '90 days'
        `);
        const expiredRows = rowCount(expiredResult.rows[0]?.expired_rows);
        if (dryRun || expiredRows === 0) {
          return { expiredRows, prunedRows: 0, prunedThroughRevision: null };
        }

        const pruneResult = await tenantDb.execute(sql`
          SELECT public.prune_farm_integration_changes(${farmId}::uuid)::text AS pruned_through_revision
        `);
        const remainingResult = await tenantDb.execute(sql`
          SELECT count(*)::text AS expired_rows
          FROM public.farm_integration_changes
          WHERE farm_id = ${farmId}::uuid
            AND changed_at < clock_timestamp() - interval '90 days'
        `);
        const remainingRows = rowCount(remainingResult.rows[0]?.expired_rows);
        return {
          expiredRows,
          prunedRows: Math.max(0, expiredRows - remainingRows),
          prunedThroughRevision: String(pruneResult.rows[0]?.pruned_through_revision ?? "0"),
        };
      });
      results.push({ farmId, ...result });
    } catch (error) {
      const message = error instanceof Error ? error.message.slice(0, 240) : "Error de retención desconocido";
      console.error("[cron/integration-feed-retention] Falló una granja:", farmId, message);
      results.push({ farmId, expiredRows: 0, prunedRows: 0, prunedThroughRevision: null, error: message });
    }
  }

  const failures = results.filter((result) => result.error).length;
  const responseBody = {
    ok: failures === 0,
    dryRun,
    startedAt,
    retentionDays: 90,
    farmsProcessed: results.length,
    farmsFailed: failures,
    rowsWouldPrune: results.reduce((sum, result) => sum + result.expiredRows, 0),
    rowsPruned: results.reduce((sum, result) => sum + result.prunedRows, 0),
    results,
  };
  return NextResponse.json(responseBody, {
    status: failures === 0 ? 200 : 207,
    headers: { "Cache-Control": "no-store" },
  });
});
