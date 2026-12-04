import Link from "next/link";
import { ArrowRight, ExternalLink } from "lucide-react";
import type { SchoolLessonDetail } from "@/lib/school-lesson-detail";

export function SchoolLessonContent({ data, onSelectLesson, onPractice }: {
  data: SchoolLessonDetail;
  onSelectLesson?: (href: string) => void;
  onPractice?: () => void;
}) {
  const { lesson, siblings, qrHref } = data;

  return (
    <div className="space-y-5 text-sm leading-relaxed">
      <section className="space-y-1" aria-labelledby="school-field-question">
        <h2 id="school-field-question" className="font-display text-lg font-semibold">{lesson.block1FieldQuestion}</h2>
        <p className="text-[var(--iw-semantic-text-secondary)]">{lesson.block2LearningBenefit}</p>
      </section>

      <section className="space-y-2 rounded-xl bg-[var(--iw-semantic-bg-feature)] p-4" aria-label="Práctica en tu granja">
        <h3 className="font-semibold">Prueba en tu granja</h3>
        <p>{lesson.block6PracticeTask}</p>
        <Link href={lesson.block7PracticeModuleHref} onClick={onPractice}
          className="inline-flex min-h-11 items-center gap-2 rounded-[var(--iw-radius-control)] bg-[var(--iw-semantic-action-primary)] px-3 font-semibold text-[var(--iw-semantic-action-primary-text)] hover:bg-[var(--iw-semantic-action-primary-hover)]">
          Practicar en BioCorral <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </section>

      <section className="space-y-2" aria-label="Cómo aplicar la práctica">
        <h3 className="font-semibold">Cómo hacerlo</h3>
        <p>{lesson.block3PlainExplanation}</p>
        <p><strong>Ejemplo en campo.</strong> {lesson.block4SpeciesStageExample}</p>
        <ul className="list-disc space-y-1 pl-5">
          {lesson.block5Checklist.map((item) => <li key={item}>{item}</li>)}
        </ul>
      </section>

      <details className="rounded-xl border border-[var(--iw-semantic-border-default)] px-3 py-2">
        <summary className="cursor-pointer font-semibold">Material de consulta</summary>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
          <Link className="underline underline-offset-4" onClick={onPractice} href={`/guia/${lesson.block10EditorialMeta.appGuideSlug}`}>Guía de uso</Link>
          {lesson.block10EditorialMeta.normCode && <Link href="/analisis/normas" onClick={onPractice} className="underline underline-offset-4">
            {lesson.block10EditorialMeta.normCode}
          </Link>}
          <a href={qrHref} className="underline underline-offset-4" target="_blank" rel="noopener noreferrer">Ficha QR de estación</a>
          <a href={`/api/escuela/sso?lessonKey=${encodeURIComponent(lesson.canonicalKey)}`} target="_blank" rel="noopener noreferrer"
            className="inline-flex items-center gap-1 underline underline-offset-4">
            Ampliar en Formación <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      </details>

      {siblings.length > 0 && <nav aria-label="Otras microlecciones de este módulo" className="space-y-2">
        <h3 className="font-semibold">Más prácticas de este paso</h3>
        <ul className="space-y-2">
          {siblings.map((item) => (
            <li key={item.href}>
              {onSelectLesson ? (
                <button type="button" className="min-h-11 text-left underline underline-offset-4" onClick={() => onSelectLesson(item.href)}>
                  {item.title}
                </button>
              ) : (
                <Link href={item.href} className="underline underline-offset-4">{item.title}</Link>
              )}
            </li>
          ))}
        </ul>
      </nav>}
    </div>
  );
}
