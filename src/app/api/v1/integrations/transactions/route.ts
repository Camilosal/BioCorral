import { createHash } from "node:crypto";
import { and, asc, eq, gt, gte, lte, sql, type SQL } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import {
  farmIntegrationChanges,
  farmIntegrationCursors,
  farmLocations,
  transactions,
} from "@/db/schema";
import { parseIntegrationPagination, withIntegrationContext } from "@/lib/integrations/auth-guard";
import { formatTransactionForProfile } from "@/lib/integrations/profiles";

export const dynamic = "force-dynamic";

const MAX_PG_BIGINT = BigInt("9223372036854775807");
type SyncCursor =
  | { kind: "snapshot"; revision: bigint; lastId: string; contextKey: string }
  | { kind: "revision"; revision: bigint; contextKey: string }
  | { kind: "legacy"; offset: bigint }
  | null;

function parseRevision(raw: string): bigint | null {
  if (!/^\d{1,19}$/.test(raw)) return null;
  const value = BigInt(raw);
  return value <= MAX_PG_BIGINT ? value : null;
}

function parseSyncCursor(raw: string | null): SyncCursor | "invalid" {
  if (!raw || raw.trim() === "" || raw === "0") return null;
  const snapshot = raw.match(/^s:(\d{1,19}):([0-9a-f-]{36}):([0-9a-f]{16})$/i);
  if (snapshot) {
    const revision = parseRevision(snapshot[1]);
    if (revision === null || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(snapshot[2])) return "invalid";
    return { kind: "snapshot", revision, lastId: snapshot[2], contextKey: snapshot[3].toLowerCase() };
  }
  const revisionCursor = raw.match(/^r:(\d{1,19}):([0-9a-f]{16})$/i);
  if (revisionCursor) {
    const revision = parseRevision(revisionCursor[1]);
    return revision === null
      ? "invalid"
      : { kind: "revision", revision, contextKey: revisionCursor[2].toLowerCase() };
  }
  if (/^\d{1,19}$/.test(raw)) {
    const offset = parseRevision(raw);
    return offset === null ? "invalid" : { kind: "legacy", offset };
  }
  return "invalid";
}

function value(row: Record<string, unknown>, camel: string, snake: string): unknown {
  return row[camel] !== undefined ? row[camel] : row[snake];
}

function transactionDate(row: Record<string, unknown>): string {
  const date = value(row, "date", "date");
  return date instanceof Date ? date.toISOString().slice(0, 10) : String(date ?? "");
}

function matchesProjection(
  row: Record<string, unknown>,
  filters: { from: string | null; to: string | null; type: string },
): boolean {
  const date = transactionDate(row);
  const type = String(value(row, "type", "type") ?? "");
  return (!filters.from || date >= filters.from) &&
    (!filters.to || date <= filters.to) &&
    (!filters.type || type === filters.type);
}

function canonicalTransaction(row: Record<string, unknown>, id: string) {
  const createdAt = value(row, "createdAt", "created_at");
  const createdAtIso = createdAt instanceof Date
    ? createdAt.toISOString()
    : new Date(String(createdAt ?? "")).toISOString();
  const nullableNumber = (camel: string, snake: string) => {
    const raw = value(row, camel, snake);
    return raw === null || raw === undefined ? null : Number(raw);
  };
  return {
    id,
    date: transactionDate(row),
    type: (() => {
      const type = String(value(row, "type", "type") ?? "");
      if (type !== "ingreso" && type !== "egreso") throw new Error("Invalid stored transaction type");
      return type as "ingreso" | "egreso";
    })(),
    category: String(value(row, "category", "category") ?? ""),
    description: String(value(row, "description", "description") ?? ""),
    counterparty: (value(row, "counterparty", "counterparty") as string | null) ?? null,
    amount: Number(value(row, "amount", "amount") ?? 0),
    quantity: nullableNumber("quantity", "quantity"),
    unitPrice: nullableNumber("unitPrice", "unit_price"),
    unit: (value(row, "unit", "unit") as string | null) ?? null,
    presentation: (value(row, "presentation", "presentation") as string | null) ?? null,
    species: (value(row, "species", "species") as string | null) ?? null,
    locationId: (value(row, "locationId", "location_id") as string | null) ?? null,
    locationCode: (value(row, "locationCode", "location_code") as string | null) ?? null,
    locationName: (value(row, "locationName", "location_name") as string | null) ?? null,
    batchId: (value(row, "batchId", "batch_id") as string | null) ?? null,
    isCredit: Boolean(value(row, "isCredit", "is_credit")),
    sourceType: (value(row, "sourceType", "source_type") as string | null) ?? null,
    sourceId: (value(row, "sourceId", "source_id") as string | null) ?? null,
    expenseCatalogId: (value(row, "expenseCatalogId", "expense_catalog_id") as string | null) ?? null,
    expenseFamily: (value(row, "expenseFamily", "expense_family") as string | null) ?? null,
    expenseConcept: (value(row, "expenseConcept", "expense_concept") as string | null) ?? null,
    expenseTreatment: (value(row, "expenseTreatment", "expense_treatment") as string | null) ?? null,
    capexCatalogId: (value(row, "capexCatalogId", "capex_catalog_id") as string | null) ?? null,
    capexFamily: (value(row, "capexFamily", "capex_family") as string | null) ?? null,
    notes: (value(row, "notes", "notes") as string | null) ?? null,
    createdAt: createdAtIso,
  };
}

function formatRecord(
  row: Record<string, unknown>,
  id: string,
  operation: "upsert" | "delete",
  revision: bigint,
  ctx: { profile: Parameters<typeof formatTransactionForProfile>[1]; mapping: Parameters<typeof formatTransactionForProfile>[2] },
) {
  const canonical = canonicalTransaction(row, id);
  return {
    id,
    transactionId: id,
    operation,
    revision: revision.toString(),
    ...formatTransactionForProfile(canonical, ctx.profile, ctx.mapping),
  };
}

function currentFilters(searchParams: URLSearchParams) {
  const rawType = (searchParams.get("type") || "").trim().toLowerCase();
  return {
    from: (searchParams.get("from") || "").trim() || null,
    to: (searchParams.get("to") || "").trim() || null,
    type: rawType === "gasto" ? "egreso" : rawType,
  };
}

function rowConditions(farmId: string, filters: ReturnType<typeof currentFilters>): SQL[] {
  const conditions: SQL[] = [eq(transactions.farmId, farmId)];
  if (filters.from) conditions.push(gte(transactions.date, filters.from));
  if (filters.to) conditions.push(lte(transactions.date, filters.to));
  if (filters.type) conditions.push(eq(transactions.type, filters.type as "ingreso" | "egreso"));
  return conditions;
}

async function currentCount(tx: Pick<typeof db, "select">, farmId: string, filters: ReturnType<typeof currentFilters>) {
  const [row] = await tx.select({ total: sql<number>`count(*)::int` })
    .from(transactions)
    .where(and(...rowConditions(farmId, filters)));
  return row?.total ?? 0;
}

export async function GET(req: NextRequest) {
  try {
    return await withIntegrationContext(req, ["read:finance"], async (ctx) => {
      const { searchParams } = new URL(req.url);
      const pagingResult = parseIntegrationPagination(searchParams, { allowOpaqueCursor: true });
      if (!pagingResult.ok) return NextResponse.json({ error: pagingResult.error }, { status: 400 });
      const { limit, updatedSince } = pagingResult.value;
      const cursorRaw = searchParams.get("cursor");
      const cursor = parseSyncCursor(cursorRaw);
      if (cursor === "invalid") {
        return NextResponse.json({ error: "Parámetro cursor inválido." }, { status: 400 });
      }
      if (cursor?.kind === "legacy" && cursor.offset > BigInt(0)) {
        return NextResponse.json({
          code: "CURSOR_RESET_REQUIRED",
          error: "El cursor anterior usaba desplazamiento. Inicia una sincronización completa sin cursor y guarda el nuevo nextCursor.",
        }, { status: 409 });
      }

      const filters = currentFilters(searchParams);
      if (filters.type && filters.type !== "ingreso" && filters.type !== "egreso") {
        return NextResponse.json({ error: "Parámetro type inválido. Usa 'ingreso' o 'egreso'." }, { status: 400 });
      }
      const filterActive = Boolean(filters.from || filters.to || filters.type);
      const updatedSinceDate = updatedSince ? new Date(updatedSince) : null;
      const contextKey = createHash("sha256").update(JSON.stringify({
        farmId: ctx.farmId,
        profile: ctx.profile,
        mapping: ctx.mapping,
        filters,
        updatedSince: updatedSinceDate?.toISOString() ?? null,
      })).digest("hex").slice(0, 16);

      if (
        cursor &&
        (cursor.kind === "snapshot" || cursor.kind === "revision") &&
        cursor.contextKey !== contextKey
      ) {
        return NextResponse.json({
          code: "CURSOR_CONTEXT_MISMATCH",
          fullSyncRequired: true,
          error: "El cursor pertenece a otro perfil, mapeo o conjunto de filtros. Inicia una sincronizacion completa sin cursor.",
        }, { status: 409 });
      }

      if (
        (cursor === null || cursor.kind === "snapshot" ||
          (cursor.kind === "legacy" && cursor.offset === BigInt(0))) &&
        !updatedSinceDate
      ) {
        const snapshot = await db.transaction(async (tx) => {
          await tx.execute(sql`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ`);
          await tx.execute(sql`SELECT public.prune_farm_integration_changes(${ctx.farmId}::uuid)`);
          const [watermarkRow] = await tx.select({
            revision: farmIntegrationCursors.revision,
            prunedThroughRevision: farmIntegrationCursors.prunedThroughRevision,
          })
            .from(farmIntegrationCursors)
            .where(eq(farmIntegrationCursors.farmId, ctx.farmId))
            .limit(1);
          const currentRevision = watermarkRow?.revision ?? BigInt(0);
          const watermark = cursor?.kind === "snapshot" ? cursor.revision : currentRevision;
          const prunedThrough = watermarkRow?.prunedThroughRevision ?? BigInt(0);
          if (cursor?.kind === "snapshot" && cursor.revision > currentRevision) {
            return { ahead: true as const };
          }
          if (cursor?.kind === "snapshot" && cursor.revision < prunedThrough) {
            return { expired: true as const };
          }
          const total = await currentCount(tx, ctx.farmId, filters);
          const conditions: SQL[] = rowConditions(ctx.farmId, filters);
          let lastId: string | null = null;
          if (cursor?.kind === "snapshot") {
            conditions.push(gt(transactions.id, cursor.lastId));
            lastId = cursor.lastId;
          }
          const rows = await tx.select({
            id: transactions.id,
            date: transactions.date,
            type: transactions.type,
            category: transactions.category,
            description: transactions.description,
            counterparty: transactions.counterparty,
            amount: transactions.amount,
            quantity: transactions.quantity,
            unitPrice: transactions.unitPrice,
            unit: transactions.unit,
            presentation: transactions.presentation,
            species: transactions.species,
            locationId: transactions.locationId,
            locationCode: farmLocations.code,
            locationName: farmLocations.name,
            batchId: transactions.batchId,
            isCredit: transactions.isCredit,
            sourceType: transactions.sourceType,
            sourceId: transactions.sourceId,
            expenseCatalogId: transactions.expenseCatalogId,
            expenseFamily: transactions.expenseFamily,
            expenseConcept: transactions.expenseConcept,
            expenseTreatment: transactions.expenseTreatment,
            capexCatalogId: transactions.capexCatalogId,
            capexFamily: transactions.capexFamily,
            notes: transactions.notes,
            createdAt: transactions.createdAt,
          })
            .from(transactions)
            .leftJoin(farmLocations, and(
              eq(transactions.locationId, farmLocations.id),
              eq(farmLocations.farmId, ctx.farmId),
            ))
            .where(and(...conditions))
            .orderBy(asc(transactions.id))
            .limit(limit + 1);

          const hasMore = rows.length > limit;
          const page = rows.slice(0, limit);
          const finalId = page.length ? page[page.length - 1].id : lastId;
          const nextCursor = hasMore && finalId
            ? `s:${watermark.toString()}:${finalId}:${contextKey}`
            : `r:${watermark.toString()}:${contextKey}`;
          return {
            expired: false as const,
            total,
            watermark,
            hasMore,
            nextCursor,
            items: page.map((row) => ({
              ...formatRecord(row as unknown as Record<string, unknown>, row.id, "upsert", watermark, ctx),
            })),
          };
        });
        if ("ahead" in snapshot) {
          return NextResponse.json({
            code: "CURSOR_AHEAD",
            fullSyncRequired: true,
            error: "La revision del cursor es posterior a la granja. Inicia una sincronizacion completa.",
          }, { status: 409 });
        }
        if (snapshot.expired) {
          return NextResponse.json({
            code: "CURSOR_EXPIRED",
            fullSyncRequired: true,
            error: "El cursor de respaldo venció; inicia una sincronización completa sin cursor.",
          }, { status: 410 });
        }
        return NextResponse.json({
          object: "integration_list",
          resource: "transactions",
          cursorVersion: 2,
          mode: "snapshot",
          profile: ctx.profile,
          farmId: ctx.farmId,
          authVia: ctx.via,
          count: snapshot.items.length,
          total: snapshot.total,
          limit,
          cursor: cursorRaw,
          nextCursor: snapshot.nextCursor,
          hasMore: snapshot.hasMore,
          syncedAt: new Date().toISOString(),
          items: snapshot.items,
        }, { status: 200, headers: { "Cache-Control": "no-store" } });
      }

      const requestedRevision = cursor?.kind === "snapshot" || cursor?.kind === "revision"
        ? cursor.revision
        : BigInt(0);
      const changes = await db.transaction(async (tx) => {
        await tx.execute(sql`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ`);
        await tx.execute(sql`SELECT public.prune_farm_integration_changes(${ctx.farmId}::uuid)`);
        const [watermarkRow] = await tx.select({
          revision: farmIntegrationCursors.revision,
          prunedThroughRevision: farmIntegrationCursors.prunedThroughRevision,
        }).from(farmIntegrationCursors)
          .where(eq(farmIntegrationCursors.farmId, ctx.farmId))
          .limit(1);
        const watermark = watermarkRow?.revision ?? BigInt(0);
        const prunedThrough = watermarkRow?.prunedThroughRevision ?? BigInt(0);
        if (requestedRevision > watermark) return { ahead: true as const };
        if (requestedRevision < prunedThrough) return { expired: true as const };

        const total = await currentCount(tx, ctx.farmId, filters);
        const changeConditions: SQL[] = [
          eq(farmIntegrationChanges.farmId, ctx.farmId),
          gt(farmIntegrationChanges.revision, requestedRevision),
          lte(farmIntegrationChanges.revision, watermark),
        ];
        if (updatedSinceDate) changeConditions.push(gte(farmIntegrationChanges.changedAt, updatedSinceDate));
        const rows = await tx.select({
          revision: farmIntegrationChanges.revision,
          transactionId: farmIntegrationChanges.transactionId,
          operation: farmIntegrationChanges.operation,
          beforePayload: farmIntegrationChanges.beforePayload,
          afterPayload: farmIntegrationChanges.afterPayload,
          changedAt: farmIntegrationChanges.changedAt,
        }).from(farmIntegrationChanges)
          .where(and(...changeConditions))
          .orderBy(asc(farmIntegrationChanges.revision))
          .limit(limit + 1);

        const page = rows.slice(0, limit);
        const hasMore = rows.length > limit;
        const nextCursor = hasMore && page.length
          ? `r:${page[page.length - 1].revision.toString()}:${contextKey}`
          : `r:${watermark.toString()}:${contextKey}`;

        const items = page.flatMap((row) => {
          const before = row.beforePayload as Record<string, unknown> | null;
          const after = row.afterPayload as Record<string, unknown> | null;
          const beforeMatches = Boolean(before && matchesProjection(before, filters));
          const afterMatches = Boolean(after && matchesProjection(after, filters));
          const useAfter = after !== null && (!filterActive || afterMatches);
          if (useAfter) {
            return [formatRecord(after, row.transactionId, "upsert", row.revision, ctx)];
          }
          if ((filterActive && beforeMatches) || (!filterActive && row.operation === "delete" && before)) {
            return [formatRecord(before as Record<string, unknown>, row.transactionId, "delete", row.revision, ctx)];
          }
          return [];
        });

        return { expired: false as const, total, watermark, hasMore, nextCursor, items };
      });

      if (changes.ahead) {
        return NextResponse.json({
          code: "CURSOR_AHEAD",
          fullSyncRequired: true,
          error: "La revision del cursor es posterior a la granja. Inicia una sincronizacion completa.",
        }, { status: 409 });
      }
      if (changes.expired) {
        return NextResponse.json({
          code: "CURSOR_EXPIRED",
          fullSyncRequired: true,
          error: "El cursor superó la retención de 180 días. Inicia una sincronización completa sin cursor.",
        }, { status: 410 });
      }

      return NextResponse.json({
        object: "integration_list",
        resource: "transactions",
        cursorVersion: 2,
        mode: "changes",
        profile: ctx.profile,
        farmId: ctx.farmId,
        authVia: ctx.via,
        count: changes.items.length,
        total: changes.total,
        limit,
        cursor: cursorRaw,
        nextCursor: changes.nextCursor,
        hasMore: changes.hasMore,
        syncedAt: new Date().toISOString(),
        items: changes.items,
      }, { status: 200, headers: { "Cache-Control": "no-store" } });
    });
  } catch (error) {
    console.error("Integrations transactions error:", error);
    return NextResponse.json({ error: "No se pudieron consultar las transacciones" }, { status: 500 });
  }
}
