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
import { askGinaWithContext } from "@/lib/assistant-events";
import { useAppRole } from "@/lib/useAppRole";

const toolStyle = "flex min-h-12 w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium hover:bg-[var(--iw-semantic-bg-subtle)]";

export default function FarmToolbox({ sidebarCollapsed }: { sidebarCollapsed: boolean }) {
  const [open, setOpen] = useState(false);
  const [scanner, setScanner] = useState(false);
  const pathname = usePathname();
  const tab = useSearchParams().get("tab") ?? "";
  const role = useAppRole();
  const family = (pathname.includes("alimentacion") || tab === "alimentacion" || pathname === "/almacen") ? "alimentacion"
    : pathname.includes("mortalidad") || pathname.startsWith("/sanidad") ? "sanidad"
      : (pathname.includes("huevos") || tab === "huevos") ? "huevos"
        : pathname.includes("ventas") ? "venta"
          : pathname.includes("egresos") || pathname.startsWith("/finanzas") ? "gasto"
            : pathname.includes("reproduccion") || tab === "reproduccion" ? "reproduccion"
              : pathname.includes("incubacion") || tab === "incubacion" ? "incubacion"
                : pathname.includes("compostaje") ? "compostaje"
                  : pathname.startsWith("/animales") || pathname.startsWith("/ubicaciones") || tab === "animales" ? "mortalidad"
                    : pathname.startsWith("/operaciones") ? "registro"
                      : pathname.startsWith("/inventarios") || pathname.startsWith("/analisis") || pathname.startsWith("/planeacion") ? "registro" : null;
  const lesson = family ? resolveSchoolLearningBridge({ insightFamily: family }) : null;
  const context = family === "alimentacion" ? { label: "Alimentación", prompt: "¿Cuántos días de alimento quedan y qué debo revisar antes del próximo pedido?", href: "/produccion?tab=alimentacion", report: "Ver alimentación" }
    : pathname.startsWith("/animales") || pathname.startsWith("/ubicaciones") || tab === "animales" ? { label: "Animales y lugares", prompt: "¿Qué debo revisar hoy sobre mis animales y lugares de manejo?", href: "/produccion/mortalidad", report: "Ver mortalidad" }
      : pathname.startsWith("/operaciones") && family !== "compostaje" ? { label: "Operaciones", prompt: "¿Qué actividades de operación y mantenimiento debo revisar?", href: "/operaciones/mantenimiento", report: "Ver mantenimiento" }
    : family === "huevos" ? { label: "Huevos", prompt: "¿Cómo va la producción de huevos y qué debo revisar?", href: "/inventarios/huevos", report: "Ver inventario de huevos" }
      : family === "sanidad" || family === "mortalidad" ? { label: "Sanidad", prompt: "¿Qué alertas sanitarias y actividades pendientes debo revisar?", href: "/sanidad/alertas", report: "Ver alertas sanitarias" }
        : family === "venta" || family === "gasto" ? { label: "Finanzas", prompt: "¿Cómo van mis ingresos, gastos y resultados?", href: "/analisis/reportes?tab=analitica", report: "Ver costos y resultados" }
          : family === "reproduccion" || family === "incubacion" ? { label: "Reproducción", prompt: "¿Qué actividades reproductivas y de incubación debo revisar?", href: "/produccion?tab=reproduccion", report: "Ver reproducción" }
            : family === "compostaje" ? { label: "Compostaje", prompt: "¿Qué debo revisar en mis actividades de compostaje?", href: "/operaciones/compostaje", report: "Ver compostaje" }
              : pathname.startsWith("/inventarios") ? { label: "Inventarios", prompt: "¿Qué existencias debo revisar?", href: "/inventarios/balance", report: "Ver balance de inventario" }
                : pathname.startsWith("/planeacion") ? { label: "Planeación", prompt: "¿Qué tareas y metas tengo pendientes?", href: "/planeacion/calendario", report: "Ver calendario de tareas" }
                  : pathname.startsWith("/analisis") ? { label: "Análisis", prompt: "¿Qué indicadores de mi granja requieren atención?", href: "/analisis/reportes", report: "Ver reportes" }
                    : { label: "Mi granja", prompt: "¿Qué debería revisar hoy en mi granja?", href: "/inicio", report: "Ver mi plan de granja" };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label="Abrir caja de herramientas"
        className={`fixed bottom-20 left-4 z-40 flex min-h-12 items-center gap-2 rounded-full bg-[var(--iw-semantic-action-primary)] px-4 text-sm font-semibold text-[var(--iw-semantic-action-primary-text)] shadow-lg md:bottom-5 ${sidebarCollapsed ? "md:left-20" : "md:left-[17rem]"}`}>
        <Wrench className="h-4 w-4" aria-hidden="true" /><span className="hidden md:inline">Herramientas</span>
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={`Herramientas · ${context.label}`} size="md">
        <div className="space-y-1">
          {canAccessAppRoute(role, "/escanear") && (pathname === "/escanear" ? (
            <button type="button" className={toolStyle} onClick={() => setOpen(false)}><QrCode className="h-5 w-5" /> Volver al escáner</button>
          ) : (
            <button type="button" className={toolStyle} onClick={() => { setOpen(false); setScanner(true); }}><QrCode className="h-5 w-5" /> Escanear QR</button>
          ))}
          <button type="button" className={toolStyle} onClick={() => { setOpen(false); window.dispatchEvent(new Event("biocorral-open-assistant")); }}>
            <MessageCircle className="h-5 w-5" /> Hablar con Gina
          </button>
          <button type="button" className={toolStyle} onClick={() => { setOpen(false); askGinaWithContext({ prompt: context.prompt }); }}>
            <Lightbulb className="h-5 w-5" /> Preguntar qué revisar en {context.label.toLowerCase()}
          </button>
          {lesson ? (
            <SchoolLessonAction href={lesson.targetHref} className={toolStyle} onPractice={() => setOpen(false)}>
              <BookOpen className="h-5 w-5" /> Microlección para esta tarea
            </SchoolLessonAction>
          ) : (
            <Link href="/escuela" onClick={() => setOpen(false)} className={toolStyle}><BookOpen className="h-5 w-5" /> Microlecciones y mi ruta</Link>
          )}
          {canAccessAppRoute(role, context.href) && <Link href={context.href} onClick={() => setOpen(false)} className={toolStyle}><BarChart3 className="h-5 w-5" /> {context.report}</Link>}
        </div>
      </Modal>
      <Modal open={scanner} onClose={() => setScanner(false)} title="Escanear QR" size="xl">
        {scanner && <FarmScanner compact key={pathname} />}
      </Modal>
    </>
  );
}
