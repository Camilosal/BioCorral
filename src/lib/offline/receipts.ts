import { createHash } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { db, runInBusinessTransaction } from "@/db";
import { offlineMutationReceipts } from "@/db/schema";

type Intent = {
  actorId: string;
  farmId: string;
  mutationId: string;
  method: string;
  path: string;
  payload: unknown;
};

type Receipt = {
  statusCode: number;
  responseBody: unknown;
};

export class OfflineReceiptConflict extends Error {
  readonly statusCode = 409;
}

function normalizeJson(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalizeJson);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
      .map(([key, item]) => [key, normalizeJson(item)]),
  );
}

function fingerprint(intent: Intent): string {
  let payload = intent.payload;
  if (payload && typeof payload === "object" && !Array.isArray(payload)) {
    const { clientTimestamp: _transportTimestamp, ...body } = payload as Record<string, unknown>;
    payload = body;
  }
  return createHash("sha256").update(
    JSON.stringify(normalizeJson([intent.method, intent.path, payload])),
  ).digest("hex");
}

export async function commitOfflineMutation<T extends Receipt>(
  intent: Intent,
  apply: () => Promise<T>,
): Promise<{ receipt: Receipt; replayed: boolean; outcome?: T }> {
  return runInBusinessTransaction(async () => {
    const lockKey = JSON.stringify([intent.farmId, intent.mutationId]);
    await db.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`);

    const intentHash = fingerprint(intent);
    const [stored] = await db.select().from(offlineMutationReceipts).where(and(
      eq(offlineMutationReceipts.farmId, intent.farmId),
      eq(offlineMutationReceipts.mutationId, intent.mutationId),
    )).limit(1);

    if (stored) {
      if (stored.actorId !== intent.actorId || stored.intentHash !== intentHash) {
        throw new OfflineReceiptConflict("El identificador ya corresponde a otra operación o su origen anterior no es verificable.");
      }
      return { receipt: stored, replayed: true };
    }

    const outcome = await apply();
    await db.insert(offlineMutationReceipts).values({
      farmId: intent.farmId,
      actorId: intent.actorId,
      mutationId: intent.mutationId,
      method: intent.method,
      path: intent.path.slice(0, 255),
      intentHash,
      statusCode: outcome.statusCode,
      responseBody: outcome.responseBody,
    });
    return { receipt: outcome, replayed: false, outcome };
  });
}
