import { buildDailySnapshot, closeOperationalDay, reopenOperationalDay } from "@/lib/daily-closure";
import { isFarmId } from "@/db/tenant-context";
import { db } from "@/db";
import { dailyClosures } from "@/db/schema";
import { desc } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { withApiHandler, safeParseJson } from "@/lib/api-handler";
import { isDateOnly, todayColombiaIso } from "@/lib/date-validation";
import { requirePermission } from "@/lib/rbac-server";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(async (req: NextRequest) => {
  const { searchParams } = new URL(req.url);
  const dateParam = searchParams.get("date");
  const targetDate = isDateOnly(dateParam) ? String(dateParam) : todayColombiaIso();

  const [closures, preview] = await Promise.all([
    db.select().from(dailyClosures).orderBy(desc(dailyClosures.closureDate)).limit(60),
    buildDailySnapshot(targetDate),
  ]);

  return NextResponse.json({
    targetDate,
    preview,
    closures,
  });
});

export const POST = withApiHandler(async (req: NextRequest) => {
  const denied = await requirePermission("closure:close", "Solo gerencia o administración puede ejecutar el cierre diario");
  if (denied) return denied;

  const user = await getSessionUser();
  const body = await safeParseJson(req);
  const closureDate = isDateOnly(body?.closureDate) ? String(body.closureDate) : todayColombiaIso();

  const actorId = isFarmId(user?.id) ? user.id : null;
  const result = await closeOperationalDay({
    date: closureDate,
    actorId,
    id: isFarmId(body?.id) ? body.id : undefined,
    notes: typeof body?.notes === "string" ? body.notes.trim() : undefined,
  });
  return NextResponse.json(result.row, { status: result.status });
});

export const PUT = withApiHandler(async (req: NextRequest) => {
  const body = await safeParseJson(req);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Cuerpo inválido" }, { status: 400 });
  }

  const action = String(body.action || "reopen");
  const closureDate = isDateOnly(body.closureDate) ? String(body.closureDate) : null;
  if (!body.id && !closureDate) {
    return NextResponse.json({ error: "Indica el ID o la fecha de cierre" }, { status: 400 });
  }

  const user = await getSessionUser();
  const validUserId = user?.id && user.id !== "test-user" ? user.id : null;

  if (action === "reopen") {
    const denied = await requirePermission(
      "closure:reopen",
      "Solo propietario o administrador puede reabrir un cierre diario",
    );
    if (denied) return denied;

    const reason = typeof body.reopenReason === "string" ? body.reopenReason.trim() : "";
    if (reason.length < 5) {
      return NextResponse.json({ error: "Indica el motivo de reapertura (mínimo 5 caracteres)" }, { status: 400 });
    }

    const updated = await reopenOperationalDay({
      id: body.id ? String(body.id) : undefined,
      date: closureDate,
      actorId: validUserId,
      reason,
    });
    return NextResponse.json(updated);
  }

  const deniedClose = await requirePermission("closure:close");
  if (deniedClose) return deniedClose;
  if (!closureDate) {
    return NextResponse.json({ error: "Fecha inválida" }, { status: 400 });
  }
  const result = await closeOperationalDay({
    date: closureDate, actorId: validUserId,
    existingId: body.id ? String(body.id) : undefined, requireExisting: true,
  });
  return NextResponse.json(result.row);
});
