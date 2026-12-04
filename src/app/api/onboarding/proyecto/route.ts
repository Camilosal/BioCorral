import { createHash, createHmac } from "node:crypto";
import { and, desc, eq, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { offlineMutationReceipts } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { safeParseJson, withApiHandler } from "@/lib/api-handler";
import { ADOPTION_ACTIONS } from "@/lib/adoption-progress";

const CONTRACT = "/api/integrations/ecosistema/iwagranja-commitment";
type RequestAction = "status" | "accept" | "preview" | "share" | "revoke";

const id = (value: unknown): value is string =>
  typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(value);

export const POST = withApiHandler(async (request) => {
  const session = await getSessionUser();
  if (!session?.id || !session.farmId) return NextResponse.json({ error: "Sesión requerida." }, { status: 401 });

  const base = process.env.FORMACION_API_URL;
  const secret = process.env.IWAGRANJA_PROJECT_HMAC_SECRET;
  const enabledFarms = (process.env.IWAGRANJA_PROJECT_PILOT_FARMS ?? "").split(",").map((value) => value.trim());
  if (!base || !secret || !enabledFarms.includes(session.farmId)) {
    return NextResponse.json({ code: "PROJECT_CONSENT_SOURCE_UNAVAILABLE" }, { status: 503 });
  }
  const body = await safeParseJson(request);
  const action: RequestAction = body?.action;
  if (!["status", "accept", "preview", "share", "revoke"].includes(action)) {
    return NextResponse.json({ error: "Acción de proyecto inválida." }, { status: 400 });
  }

  const message: Record<string, unknown> = { action, userId: session.id, farmId: session.farmId };
  if (action !== "status") {
    if (!id(body.projectId) || !id(body.commitmentId) || !id(body.version)) {
      return NextResponse.json({ error: "Selecciona un compromiso vigente." }, { status: 400 });
    }
    Object.assign(message, { projectId: body.projectId, commitmentId: body.commitmentId, version: body.version });
    if ((action === "accept" || action === "revoke") && body.confirmed !== true) {
      return NextResponse.json({ error: "Confirma tu participación en este compromiso." }, { status: 400 });
    }
  }

  if (action === "preview" || action === "share") {
    if (!id(body.receiptId)) return NextResponse.json({ error: "Selecciona un registro confirmado." }, { status: 400 });
    const [receipt] = await db.select().from(offlineMutationReceipts).where(and(
      eq(offlineMutationReceipts.actorId, session.id),
      eq(offlineMutationReceipts.farmId, session.farmId),
      eq(offlineMutationReceipts.mutationId, body.receiptId),
      eq(offlineMutationReceipts.statusCode, 201),
      eq(offlineMutationReceipts.method, "POST"),
    )).limit(1);
    if (!receipt || !Object.hasOwn(ADOPTION_ACTIONS, receipt.path)) {
      return NextResponse.json({ error: "No hay un registro confirmado para compartir." }, { status: 404 });
    }
    const evidence = {
      id: createHash("sha256").update(JSON.stringify([session.farmId, session.id, body.projectId, body.commitmentId, body.version, receipt.mutationId])).digest("hex"),
      activity: receipt.path,
      confirmedAt: receipt.createdAt.toISOString(),
    };
    if (action === "share" && body.confirmationId !== evidence.id) {
      return NextResponse.json({ error: "Revisa y confirma qué información deseas compartir." }, { status: 409 });
    }
    message.evidence = evidence;
  }

  const payload = JSON.stringify(message);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const payloadHash = createHash("sha256").update(payload).digest("hex");
  const signature = createHmac("sha256", secret).update(`${timestamp}.POST.${CONTRACT}.${payloadHash}`).digest("hex");
  try {
    const upstream = await fetch(new URL(CONTRACT, base), {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Formacion-Timestamp": timestamp, "X-Formacion-Signature": signature },
      body: payload, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(5000),
    });
    if (!upstream.ok) return NextResponse.json({
      code: upstream.status === 409 ? "PROJECT_COMMITMENT_CHANGED" : "PROJECT_CONSENT_SOURCE_UNAVAILABLE",
    }, { status: upstream.status === 409 ? 409 : 503 });
    const result = await upstream.json();
    if (action === "status" && Array.isArray(result.commitments) && result.commitments.length) {
      const rows = await db.select({ id: offlineMutationReceipts.mutationId,
        activity: offlineMutationReceipts.path, confirmedAt: offlineMutationReceipts.createdAt,
      }).from(offlineMutationReceipts).where(and(eq(offlineMutationReceipts.farmId, session.farmId),
        eq(offlineMutationReceipts.actorId, session.id), eq(offlineMutationReceipts.statusCode, 201),
        eq(offlineMutationReceipts.method, "POST"), inArray(offlineMutationReceipts.path, Object.keys(ADOPTION_ACTIONS))))
        .orderBy(desc(offlineMutationReceipts.createdAt)).limit(30);
      result.records = rows;
    }
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ code: "PROJECT_CONSENT_SOURCE_UNAVAILABLE" }, { status: 503 });
  }
});
