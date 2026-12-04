import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { notFound } from "next/navigation";
import { SchoolLessonContent } from "@/components/SchoolLessonContent";
import { getSchoolLessonDetail } from "@/lib/school-lesson-detail";

export const dynamic = "force-dynamic";

export default async function EscuelaLeccionPage({ params }: {
  params: Promise<{ routeId: string; lessonId: string }>;
}) {
  const { routeId, lessonId } = await params;
  const data = await getSchoolLessonDetail(routeId, lessonId);
  if (!data) notFound();
  const { lesson, routeTitle } = data;
  return (
    <div className="max-w-3xl space-y-5">
      <Link href="/escuela" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold underline underline-offset-4">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Volver a Escuela BioCorral
      </Link>
      <header className="space-y-1">
        <p className="text-sm text-[var(--iw-semantic-text-secondary)]">{routeTitle} · {lesson.durationMinutes} min</p>
        <h1 className="font-display text-2xl font-semibold">{lesson.title}</h1>
      </header>
      <SchoolLessonContent data={data} />
    </div>
  );
}
