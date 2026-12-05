"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { BarChart3, BookOpen, Lightbulb, MessageCircle, QrCode, Wrench } from "lucide-react";
import { Modal } from "@/components/ui";
import FarmScanner from "@/components/FarmScanner";
import { SchoolLessonAction } from "@/components/SchoolLessonAction";
import { resolveSchoolLearningBridge } from "@/lib/school-curriculum";
import { canAccessAppRoute } from "@/lib/rbac";
import { useAppRole } from "@/lib/useAppRole";

const toolStyle = "flex min-h-12 w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium hover:bg-[var(--iw-semantic-bg-subtle)]";

export default function FarmToolbox({ sidebarCollapsed }: { sidebarCollapsed: boolean }) {
  const [open, setOpen] = useState(false);
  const [scanner, setScanner] = useState(false);
  const pathname = usePathname();
  const tab = useSearchParams().get("tab") ?? "";
  const role = useAppRole();
  const family = (pathname.includes("alimentacion") || tab === "alimentacion") ? "alimentacion"
    : pathname.includes("mortalidad") || pathname.startsWith("/sanidad") ? "sanidad"
      : (pathname.includes("huevos") || tab === "huevos") ? "huevos"
        : pathname.includes("ventas") ? "venta"
          : pathname.includes("egresos") ? "gasto" : null;
  const lesson = family ? resolveSchoolLearningBridge({ insightFamily: family }) : null;

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label="Abrir caja de herramientas"
        className={`fixed bottom-20 left-4 z-40 flex min-h-12 items-center gap-2 rounded-full bg-[var(--iw-semantic-action-primary)] px-4 text-sm font-semibold text-[var(--iw-semantic-action-primary-text)] shadow-lg md:bottom-5 ${sidebarCollapsed ? "md:left-20" : "md:left-[17rem]"}`}>
        <Wrench className="h-4 w-4" aria-hidden="true" /><span>Herramientas</span>
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="Caja de herramientas" size="md">
        <div className="space-y-1">
          {canAccessAppRoute(role, "/escanear") && (pathname === "/escanear" ? (
            <button type="button" className={toolStyle} onClick={() => setOpen(false)}><QrCode className="h-5 w-5" /> Volver al escáner</button>
          ) : (
            <button type="button" className={toolStyle} onClick={() => { setOpen(false); setScanner(true); }}><QrCode className="h-5 w-5" /> Escanear QR</button>
          ))}
          <button type="button" className={toolStyle} onClick={() => { setOpen(false); window.dispatchEvent(new Event("biocorral-open-assistant")); }}>
            <MessageCircle className="h-5 w-5" /> Hablar con Gina
          </button>
          {lesson ? (
            <SchoolLessonAction href={lesson.targetHref} className={toolStyle} onPractice={() => setOpen(false)}>
              <BookOpen className="h-5 w-5" /> Microlección para esta tarea
            </SchoolLessonAction>
          ) : (
            <Link href="/escuela" onClick={() => setOpen(false)} className={toolStyle}><BookOpen className="h-5 w-5" /> Microlecciones y mi ruta</Link>
          )}
          <Link href="/inicio" onClick={() => setOpen(false)} className={toolStyle}><Lightbulb className="h-5 w-5" /> Sugerencias y mi plan</Link>
          {canAccessAppRoute(role, "/analisis/reportes") && <Link href="/analisis/reportes" onClick={() => setOpen(false)} className={toolStyle}><BarChart3 className="h-5 w-5" /> Reportes</Link>}
        </div>
      </Modal>
      <Modal open={scanner} onClose={() => setScanner(false)} title="Escanear QR" size="xl">
        {scanner && <FarmScanner compact key={pathname} />}
      </Modal>
    </>
  );
}
