import { createHash, createHmac } from "node:crypto";
import { resolveFormacionStudentEmail } from "@/lib/formacion-sso";
import {
  getSchoolMicroLessonById,
  resolveFormacionRouteSlug,
  type SchoolCurriculumRoute,
  type SchoolMicroLesson,
} from "@/lib/school-curriculum";

export interface BuildIwagranjaPracticeWebhookInput {
  eventId: string;
  externalPracticeRef: string;
  user: {
    id: string;
    username: string;
    name?: string | null;
  };
  lessonId?: string | null;
  programaSlug?: string | null;
  recursoSlug?: string | null;
  proyectoCodigo?: string | null;
  hitoCodigo?: string | null;
  evidenciaTexto: string;
  errorObservadoEmt?: string | null;
  reflexionMetacognitiva?: string | null;
  occurredAt?: string;
  metadata?: Record<string, unknown>;
  catalogRoutes?: readonly SchoolCurriculumRoute[];
  catalogLessons?: readonly SchoolMicroLesson[];
}

export function sha256Hex(rawBody: string): string {
  return createHash("sha256").update(rawBody || "", "utf8").digest("hex");
}

export function signFormacionCanonicalRequest(input: {
  secret: string;
  method: string;
  pathAndQuery: string;
  rawBody: string;
  timestamp?: string | number;
}): { timestamp: string; signature: string } {
  const ts = String(input.timestamp ?? Math.floor(Date.now() / 1000));
  const msg = `${ts}.${String(input.method || "POST").toUpperCase()}.${input.pathAndQuery}.${sha256Hex(input.rawBody)}`;
  const signature = createHmac("sha256", input.secret).update(msg).digest("hex");
  return { timestamp: ts, signature };
}

export function resolveFormacionStationQrUrl(input: {
  recursoSlug: string;
  estacion?: string | null;
  modulo?: string | null;
  leccion?: string | null;
  publicBaseUrl?: string;
}): string {
  const baseUrl = (
    input.publicBaseUrl ??
    process.env.FORMACION_PUBLIC_URL ??
    "https://formacion.iwage.co"
  ).replace(/\/+$/, "");
  const cleanSlug = String(input.recursoSlug || "").trim();
  const qs = new URLSearchParams({
    ctx: "qr",
    ...(input.estacion ? { estacion: String(input.estacion).trim() } : {}),
    ...(input.modulo ? { modulo: String(input.modulo).trim() } : {}),
    ...(input.leccion ? { leccion: String(input.leccion).trim() } : {}),
  }).toString();
  return `${baseUrl}/r/${encodeURIComponent(cleanSlug)}?${qs}`;
}

export function buildIwagranjaPracticeWebhookPayload(
  input: BuildIwagranjaPracticeWebhookInput,
): Record<string, unknown> {
  const lesson = input.lessonId
    ? getSchoolMicroLessonById(input.lessonId, input.catalogLessons)
    : undefined;
  const email = resolveFormacionStudentEmail({
    id: input.user.id,
    username: input.user.username,
  });
  const derivedProgramaSlug = input.programaSlug || lesson?.formacionProgramSlug || null;
  const derivedRecursoSlug =
    input.recursoSlug ||
    (lesson ? resolveFormacionRouteSlug(lesson.routeId, input.catalogRoutes) : null);

  return {
    eventId: input.eventId,
    origen: "iwagranja_app",
    occurredAt: input.occurredAt || new Date().toISOString(),
    externalPracticeRef: input.externalPracticeRef,
    ...(input.proyectoCodigo ? { proyectoCodigo: input.proyectoCodigo } : {}),
    ...(input.hitoCodigo ? { hitoCodigo: input.hitoCodigo } : {}),
    ...(derivedProgramaSlug ? { programaSlug: derivedProgramaSlug } : {}),
    ...(input.lessonId ? { leccionSlug: input.lessonId } : {}),
    ...(derivedRecursoSlug ? { recursoSlug: derivedRecursoSlug } : {}),
    evidenciaTexto: input.evidenciaTexto,
    ...(input.errorObservadoEmt ? { errorObservadoEmt: input.errorObservadoEmt } : {}),
    ...(input.reflexionMetacognitiva ? { reflexionMetacognitiva: input.reflexionMetacognitiva } : {}),
    cliente: {
      email,
      nombre: (input.user.name || "").trim() || input.user.username,
      iwagranjaUserId: input.user.id,
    },
    ...(input.metadata ? { metadata: input.metadata } : {}),
  };
}

export async function dispatchIwagranjaPracticeToFormacion(
  input: BuildIwagranjaPracticeWebhookInput & {
    apiBaseUrl?: string;
    secret?: string;
    fetchImpl?: typeof fetch;
  },
): Promise<{
  dispatched: boolean;
  skipped?: boolean;
  status?: number;
  reason?: string;
  body?: Record<string, unknown> | null;
}> {
  const secret = (
    input.secret ??
    process.env.FORMACION_IWAGRANJA_SSO_SECRET ??
    ""
  ).trim();
  const baseUrl = (
    input.apiBaseUrl ??
    process.env.FORMACION_API_URL ??
    "http://formacion_app:80"
  ).replace(/\/+$/, "");

  if (!secret || !baseUrl) {
    return { dispatched: false, skipped: true, reason: "missing_secret_or_url" };
  }

  const pathAndQuery = "/api/integrations/ecosistema/practice-event";
  const payload = buildIwagranjaPracticeWebhookPayload(input);
  const rawBody = JSON.stringify(payload);
  const { timestamp, signature } = signFormacionCanonicalRequest({
    secret,
    method: "POST",
    pathAndQuery,
    rawBody,
  });

  const doFetch = input.fetchImpl ?? fetch;
  const res = await doFetch(`${baseUrl}${pathAndQuery}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-formacion-timestamp": timestamp,
      "x-formacion-signature": signature,
    },
    body: rawBody,
    signal: AbortSignal.timeout(8000),
  });

  const parsed = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok) {
    return {
      dispatched: false,
      status: res.status,
      reason: String(parsed?.error || `HTTP ${res.status}`),
      body: parsed,
    };
  }

  return {
    dispatched: true,
    status: res.status,
    body: parsed,
  };
}
