import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { dispatchIwagranjaPracticeToFormacion } from "@/lib/formacion-practice-bridge";
import { getSchoolCatalog } from "@/lib/school-catalog-repository";
import { getSchoolMicroLessonById } from "@/lib/school-curriculum";

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "Debes iniciar sesión para registrar una práctica verificada." },
      { status: 401 },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "JSON inválido" }, { status: 400 });
  }

  const externalPracticeRef = String(body.externalPracticeRef || "").trim();
  const evidenciaTexto = String(body.evidenciaTexto || "").trim();
  const lessonId = typeof body.lessonId === "string" ? body.lessonId.trim() : null;
  const programaSlug = typeof body.programaSlug === "string" ? body.programaSlug.trim() : null;
  const recursoSlug = typeof body.recursoSlug === "string" ? body.recursoSlug.trim() : null;
  const proyectoCodigo = typeof body.proyectoCodigo === "string" ? body.proyectoCodigo.trim() : null;
  const hitoCodigo = typeof body.hitoCodigo === "string" ? body.hitoCodigo.trim() : null;
  const errorObservadoEmt = typeof body.errorObservadoEmt === "string" ? body.errorObservadoEmt.trim() : null;
  const reflexionMetacognitiva =
    typeof body.reflexionMetacognitiva === "string" ? body.reflexionMetacognitiva.trim() : null;

  if (externalPracticeRef.length < 3 || evidenciaTexto.length < 5) {
    return NextResponse.json(
      { ok: false, error: "externalPracticeRef y evidenciaTexto válidos son requeridos." },
      { status: 400 },
    );
  }

  let catalog: Awaited<ReturnType<typeof getSchoolCatalog>> | null = null;
  if (lessonId) {
    catalog = await getSchoolCatalog();
    if (!getSchoolMicroLessonById(lessonId, catalog.lessons)) {
      return NextResponse.json({ ok: false, error: "Lección no encontrada en el catálogo." }, { status: 400 });
    }
  }

  const eventId =
    (typeof body.eventId === "string" && body.eventId.trim()) ||
    `iwg_prac_${crypto.createHash("sha256").update(`${user.id}|${externalPracticeRef}`).digest("hex").slice(0, 16)}`;

  try {
    const dispatched = await dispatchIwagranjaPracticeToFormacion({
      eventId,
      externalPracticeRef,
      user: { id: user.id, username: user.username, name: user.name },
      lessonId,
      programaSlug,
      recursoSlug,
      proyectoCodigo,
      hitoCodigo,
      evidenciaTexto,
      errorObservadoEmt,
      reflexionMetacognitiva,
      catalogRoutes: catalog?.routes,
      catalogLessons: catalog?.lessons,
      metadata: {
        farmId: user.farmId,
        channel: "iwagranja_escuela_api",
      },
    });

    if (!dispatched.dispatched && !dispatched.skipped) {
      return NextResponse.json(
        { ok: false, error: dispatched.reason || "No se pudo sincronizar con Formación Hub." },
        { status: dispatched.status && dispatched.status >= 400 ? dispatched.status : 502 },
      );
    }

    return NextResponse.json({
      ok: true,
      eventId,
      ...dispatched,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Error enviando práctica al Hub" },
      { status: 500 },
    );
  }
}
