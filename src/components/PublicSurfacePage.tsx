import Image from "next/image";
import Link from "next/link";
import { BookOpen, Calculator, CircleSlash2, LayoutGrid, ListChecks, Monitor } from "lucide-react";
import type { Guide } from "@/lib/guide-data";
import type { ModulePage } from "@/lib/module-pages";

/**
 * Cuerpo compartido de la superficie A: los cinco bloques (qué resuelve, captura
 * real, flujo en 3 pasos, guía y calculadora, qué no hace) que usan las páginas
 * de módulo y las páginas por especie.
 */
export function SurfacePageBody({
  page,
  guide,
  resuelveTitle,
  modulo,
}: {
  page: ModulePage;
  guide?: Guide;
  resuelveTitle: string;
  /** Enlace a la página del módulo documentado; lo usan los perfiles de comprador. */
  modulo?: { href: string; label: string };
}) {
  return (
    <div className="space-y-10">
      <section aria-labelledby={`${page.slug}-resuelve`}>
        <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--iw-semantic-action-primary)]">01 · Qué resuelve</p>
        <h2 id={`${page.slug}-resuelve`} className="mt-1 font-display text-2xl font-bold text-[var(--iw-semantic-text-primary)]">{resuelveTitle}</h2>
        <p className="mt-3 max-w-prose leading-relaxed text-[var(--iw-semantic-text-secondary)]">{page.queResuelve}</p>
      </section>

      <section aria-labelledby={`${page.slug}-captura`}>
        <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--iw-semantic-action-primary)]">02 · Captura real</p>
        <h2 id={`${page.slug}-captura`} className="mt-1 font-display text-2xl font-bold text-[var(--iw-semantic-text-primary)]">Así se ve en BioCorral</h2>
        <figure className="mt-3 overflow-hidden rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)]">
          <Image
            src={page.captura.src}
            alt={page.captura.alt}
            width={page.captura.dims.width}
            height={page.captura.dims.height}
            sizes="(max-width: 767px) 100vw, 1160px"
            className="w-full"
          />
        </figure>
      </section>

      <section aria-labelledby={`${page.slug}-flujo`}>
        <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--iw-semantic-action-primary)]">03 · Flujo en 3 pasos</p>
        <h2 id={`${page.slug}-flujo`} className="mt-1 font-display text-2xl font-bold text-[var(--iw-semantic-text-primary)]">Del registro a la decisión</h2>
        <ol className="mt-3 grid gap-3 md:grid-cols-3">
          {page.flujo.map((paso, index) => (
            <li key={paso.paso} className="rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-4">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--iw-semantic-bg-feature)] font-mono text-xs font-bold text-[var(--iw-semantic-text-primary)]">{String(index + 1).padStart(2, "0")}</span>
                <h3 className="font-bold text-[var(--iw-semantic-text-primary)]">{paso.paso}</h3>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">{paso.detalle}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby={`${page.slug}-recursos`}>
        <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--iw-semantic-action-primary)]">04 · Guía y calculadora</p>
        <h2 id={`${page.slug}-recursos`} className="mt-1 font-display text-2xl font-bold text-[var(--iw-semantic-text-primary)]">Para aprenderlo y para calcular</h2>
        <div className="mt-3 flex flex-wrap gap-3">
          {guide ? (
            <Link href={`/guia/${guide.slug}`} className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] px-4 text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4">
              <BookOpen size={16} aria-hidden="true" /> {guide.title}
            </Link>
          ) : null}
          {page.herramienta ? (
            <Link href={page.herramienta.href} className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] px-4 text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4">
              <Calculator size={16} aria-hidden="true" /> {page.herramienta.label}
            </Link>
          ) : null}
          {modulo ? (
            <Link href={modulo.href} className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] px-4 text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4">
              <LayoutGrid size={16} aria-hidden="true" /> {modulo.label}
            </Link>
          ) : null}
          <Link href="/recursos/herramientas" className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] px-4 text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4">
            <Monitor size={16} aria-hidden="true" /> Todas las herramientas públicas
          </Link>
        </div>
      </section>

      <section aria-labelledby={`${page.slug}-limites`} className="rounded-2xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-feature)] p-5 sm:p-7">
        <div className="flex items-start gap-3">
          <CircleSlash2 className="mt-1 h-5 w-5 shrink-0 text-[var(--iw-semantic-action-primary)]" aria-hidden="true" />
          <div>
            <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--iw-semantic-action-primary)]">05 · Qué no hace</p>
            <h2 id={`${page.slug}-limites`} className="mt-1 font-display text-2xl font-bold text-[var(--iw-semantic-text-primary)]">Los límites, dichos de frente</h2>
            <ul className="mt-3 grid gap-2">
              {page.queNoHace.map((limite) => (
                <li key={limite} className="flex items-start gap-2 leading-relaxed text-[var(--iw-semantic-text-secondary)]">
                  <ListChecks className="mt-1 h-4 w-4 shrink-0 text-[var(--iw-semantic-action-primary)]" aria-hidden="true" />
                  {limite}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
