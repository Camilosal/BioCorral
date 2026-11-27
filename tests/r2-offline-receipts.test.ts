import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { expect, it } from "vitest";
import { db, runInBusinessTransaction } from "@/db";
import { appSettings, offlineMutationReceipts } from "@/db/schema";
import { DEFAULT_FARM_ID, runWithFarmContext } from "@/db/tenant-context";
import { commitOfflineMutation, OfflineReceiptConflict } from "@/lib/offline/receipts";

it.runIf(process.env.IWAGRANJA_AUDIT_LAB === "1")(
  "confirma efecto y recibo una vez, y revierte el efecto cuando falla el recibo",
  async () => {
    const rollback = new Error("rollback aislado de R2");
    const mutationId = randomUUID();
    const failedMutationId = randomUUID();
    const marker = "audit-r2-receipt-" + mutationId;
    const failedMarker = "audit-r2-receipt-" + failedMutationId;
    const intent = {
      actorId: randomUUID(),
      farmId: DEFAULT_FARM_ID,
      mutationId,
      method: "POST",
      path: "/api/produccion/huevos",
      payload: { id: mutationId, quantity: 3 },
    };

    await expect(runWithFarmContext(DEFAULT_FARM_ID, () => runInBusinessTransaction(async () => {
      await db.execute(sql.raw("RESET ROLE"));
      await db.execute(sql.raw(readFileSync("drizzle/0026_atomic_offline_receipts.sql", "utf8")));
      await db.execute(sql.raw("SET LOCAL ROLE gallinero_tenant_role"));

      let executions = 0;
      const write = async () => {
        executions++;
        await db.transaction(async (tx) => {
          await tx.insert(appSettings).values({ key: marker, value: "done" });
        });
        return { statusCode: 201, responseBody: { id: mutationId } };
      };

      const initial = await commitOfflineMutation(intent, write);
      expect(initial.replayed).toBe(false);
      const replay = await commitOfflineMutation({
        ...intent,
        payload: { quantity: 3, clientTimestamp: "offline", id: mutationId },
      }, write);
      expect(replay.replayed).toBe(true);
      expect(replay.receipt.responseBody).toEqual({ id: mutationId });
      expect(executions).toBe(1);
      await expect(commitOfflineMutation({ ...intent, payload: { ...intent.payload, quantity: 4 } }, write))
        .rejects.toBeInstanceOf(OfflineReceiptConflict);
      await expect(commitOfflineMutation({ ...intent, actorId: randomUUID() }, write))
        .rejects.toBeInstanceOf(OfflineReceiptConflict);

      await expect(commitOfflineMutation({ ...intent, mutationId: failedMutationId }, async () => {
        await db.insert(appSettings).values({ key: failedMarker, value: "must-rollback" });
        return { statusCode: null as unknown as number, responseBody: null };
      })).rejects.toThrow();

      expect(await db.select().from(appSettings).where(eq(appSettings.key, marker))).toHaveLength(1);
      expect(await db.select().from(appSettings).where(eq(appSettings.key, failedMarker))).toHaveLength(0);
      expect(await db.select().from(offlineMutationReceipts).where(eq(offlineMutationReceipts.mutationId, failedMutationId)))
        .toHaveLength(0);
      throw rollback;
    }))).rejects.toBe(rollback);
  },
);
