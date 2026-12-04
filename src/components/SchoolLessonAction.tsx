"use client";

import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Button, Modal } from "@/components/ui";
import { SchoolLessonContent } from "@/components/SchoolLessonContent";
import { apiFetch } from "@/lib/fetch";
import type { SchoolLessonDetail } from "@/lib/school-lesson-detail";

export function SchoolLessonAction({ href, children, className, label, onPractice }: {
  href: string;
  children: ReactNode;
  className: string;
  label?: string;
  onPractice?: () => void;
}) {
  const [request, setRequest] = useState<{ href: string } | null>(null);
  const [result, setResult] = useState<{ request: { href: string }; detail: SchoolLessonDetail | null } | null>(null);

  useEffect(() => {
    if (!request) return;
    const [, , routeId, lessonId] = request.href.split("/");
    const params = new URLSearchParams({ ruta: routeId, leccion: lessonId });
    const controller = new AbortController();
    void apiFetch(`/api/escuela/leccion?${params}`, { signal: controller.signal })
      .then((res) => res.ok ? res.json() as Promise<SchoolLessonDetail> : null)
      .catch(() => null)
      .then((detail) => {
        if (!controller.signal.aborted) setResult({ request, detail });
      });
    return () => controller.abort();
  }, [request]);

  if (!/^\/escuela\/[^/]+\/[^/]+$/.test(href)) {
    return <Link href={href} className={className} aria-label={label} onClick={onPractice}>{children}</Link>;
  }

  const current = result?.request === request ? result : null;
  const detail = current?.detail;
  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-label={label} className={className} onClick={() => setRequest({ href })}>
        {children}
      </button>
      <Modal open={request !== null} onClose={() => setRequest(null)} size="lg" title={detail?.lesson.title ?? "Microlección"}
        subtitle={detail ? `${detail.routeTitle} · ${detail.lesson.durationMinutes} min` : undefined}>
        {detail ? <SchoolLessonContent data={detail}
          onSelectLesson={(next) => setRequest({ href: next })}
          onPractice={() => { setRequest(null); onPractice?.(); }} />
          : current && request ? <div className="space-y-2">
            <p role="alert">No pudimos cargar la microlección.</p>
            <Button type="button" variant="secondary" onClick={() => setRequest({ href: request.href })}>Reintentar</Button>
          </div>
          : <p role="status">Cargando microlección…</p>}
      </Modal>
    </>
  );
}
