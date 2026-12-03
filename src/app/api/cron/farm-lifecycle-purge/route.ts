import { createHash, timingSafeEqual } from "node:crypto";
import { and, asc, eq, inArray, lte, sql } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { controlDb } from "@/db/control";
import { farmLifecycleEvents, farmLifecyclePurgeItems, farms } from "@/db/schema";

export const dynamic = "force-dynamic";
export const maxDuration = 600;
const MAX_FARMS_PER_RUN = 20;

type PurgePlanItem = { table: string; plannedRows?: number; deletedRows?: number; status?: string; rows?: number };

function safeSecretMatch(supplied: string, expected: string): boolean {
  const suppliedBytes = Buffer.from(supplied);
  const expectedBytes = Buffer.from(expected);
  return suppliedBytes.length === expectedBytes.length && timingSafeEqual(suppliedBytes, expectedBytes);
}

function sqlResult<T>(result: unknown): T | undefined {
  const rows = (result as { rows?: Array<{ result?: T }> })?.rows;
  return rows?.[0]?.result;
}

function safeErrorCode(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  const code = (error as { code?: unknown } | null)?.code;
  if (message.startsWith("FARM_LIFECYCLE_")) return message.slice(0, 64);
  if (typeof code === "string" && /^[A-Z0-9_]{1,48}$/.test(code)) return code;
  return "PURGE_FAILED";
}

async function recordFailure(farmId: string, code: string) {
  const [farm] = await controlDb.select({ state: farms.lifecycleState }).from(farms).where(eq(farms.id, farmId)).limit(1);
  if (farm?.state === "purging") {
    await controlDb.update(farmLifecyclePurgeItems).set({ lastErrorCode: code, updatedAt: new Date() })
      .where(and(eq(farmLifecyclePurgeItems.farmId, farmId), eq(farmLifecyclePurgeItems.status, "pending")));
  }
  await controlDb.insert(farmLifecycleEvents).values({
    farmId,
    eventType: "purge_failed",
    details: { code },
  });
}

export async function POST(req: NextRequest) {
  const expected = process.env.CRON_SECRET || "";
  if (!expected) return NextResponse.json({ error: "Cron no configurado" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  const supplied = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() || "";
  if (!supplied || !safeSecretMatch(supplied, expected)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }

  const requestedMode = req.headers.get("X-BioCorral-Farm-Purge-Mode") || req.headers.get("X-IwaGranja-Farm-Purge-Mode");
  if (requestedMode && requestedMode !== "execute") {
    return NextResponse.json({ error: "Modo de purga no válido" }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const executeEnabled = process.env.FARM_LIFECYCLE_PURGE_DRY_RUN === "false";
  const execute = requestedMode === "execute" && executeEnabled;
  if (requestedMode === "execute" && !executeEnabled) {
    return NextResponse.json({ error: "La ejecución real está deshabilitada por configuración" }, { status: 409, headers: { "Cache-Control": "no-store" } });
  }

  const now = new Date();
  const pending = await controlDb.select({ id: farms.id, lifecycleState: farms.lifecycleState, purgeAfter: farms.purgeAfter })
    .from(farms)
    .where(and(
      inArray(farms.lifecycleState, ["deletion_pending", "purging"]),
      lte(farms.purgeAfter, now),
    ))
    .orderBy(asc(farms.purgeAfter), asc(farms.id))
    .limit(MAX_FARMS_PER_RUN);

  const results: Array<Record<string, unknown>> = [];
  for (const farm of pending) {
    try {
      if (!execute) {
        const preview = sqlResult<Record<string, unknown>>(await controlDb.execute(sql`SELECT public.preview_farm_lifecycle_purge(${farm.id}::uuid) AS result`));
        results.push({ ...(preview || {}), mode: "dry_run" });
        continue;
      }
      const prepared = sqlResult<{ state: string; manifest: PurgePlanItem[]; alreadyPurged?: boolean }>(
        await controlDb.execute(sql`SELECT public.prepare_farm_lifecycle_purge(${farm.id}::uuid) AS result`),
      );
      if (prepared?.alreadyPurged) {
        results.push({ farmId: farm.id, state: "purged", alreadyPurged: true });
        continue;
      }
      const checkpoints = await controlDb.select({
        tableName: farmLifecyclePurgeItems.tableName,
        status: farmLifecyclePurgeItems.status,
      }).from(farmLifecyclePurgeItems)
        .where(eq(farmLifecyclePurgeItems.farmId, farm.id))
        .orderBy(asc(farmLifecyclePurgeItems.ordinal), asc(farmLifecyclePurgeItems.tableName));
      let completed = 0;
      for (const item of checkpoints) {
        if (item.status === "completed") continue;
        let status = item.status;
        while (status !== "completed") {
          const batch = sqlResult<{ status: string }>(await controlDb.execute(
            sql`SELECT public.purge_farm_lifecycle_item(${farm.id}::uuid, ${item.tableName}::text) AS result`,
          ));
          status = batch?.status || "pending";
        }
        completed++;
      }
      const finalized = sqlResult<Record<string, unknown>>(
        await controlDb.execute(sql`SELECT public.finalize_farm_lifecycle_purge(${farm.id}::uuid) AS result`),
      );
      results.push({ ...(finalized || {}), mode: "execute", checkpointsCompleted: completed });
    } catch (error) {
      const code = safeErrorCode(error);
      await recordFailure(farm.id, code).catch(() => undefined);
      results.push({ farmId: farm.id, state: farm.lifecycleState, error: code });
    }
  }
  const hasErrors = results.some((item) => typeof item.error === "string");
  const status = hasErrors ? 207 : 200;
  return NextResponse.json({ ok: !hasErrors, mode: execute ? "execute" : "dry_run", processed: results.length, results }, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}
