import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookOpen, Calculator, CircleSlash2, ListChecks, Monitor } from "lucide-react";
import { PublicPageShell } from "@/components/LegalPage";
import { getGuide } from "@/lib/guide-data";
import { MODULE_PAGES, getModulePage } from "@/lib/module-pages";
import { buildPageMetadata, fitSeoDescription, fitSeoTitle } from "@/lib/seo";

export function generateStaticParams() {
  return MODULE_PAGES.map((m) => ({ modulo: m.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ modulo: string }>;
}): Promise<Metadata> {
  const { modulo } = await params;
  const module = getModulePage(modulo);
  if (!module) {
    return { title: "Módulo no encontrado · BioCorral" };
  }
  return buildPageMetadata({
    title: fitSeoTitle(module.title),
    description: fitSeoDescription(module.summary),
    path: `/funcionalidades/${module.slug}`,
    ogImage: module.captura.src,
    ogImageAlt: module.captura.alt,
  });
}

export default async function ModuloPage({ params }: { params: Promise<{ modulo: string }> }) {
  const { modulo } = await params;
  const module = getModulePage(modulo);
  if (!module) {
    notFound();
  }
  const guide = getGuide(module.guiaSlug);

  return (
    <PublicPageShell
      title={module.title}
      intro={module.summary}
      path={`/funcionalidades/${module.slug}`}
      description={module.summary}
      headerAction={{ href: "/registro", label: "Crear cuenta gratis" }}
    >
      <div className="space-y-10">
        <section aria-labelledby={`${module.slug}-resuelve`}>
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--iw-semantic-action-primary)]">01 · Qué resuelve</p>
          <h2 id={`${module.slug}-resuelve`} className="mt-1 font-display text-2xl font-bold text-[var(--iw-semantic-text-primary)]">El trabajo que cubre este módulo</h2>
          <p className="mt-3 max-w-prose leading-relaxed text-[var(--iw-semantic-text-secondary)]">{module.queResuelve}</p>
        </section>

        <section aria-labelledby={`${module.slug}-captura`}>
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--iw-semantic-action-primary)]">02 · Captura real</p>
          <h2 id={`${module.slug}-captura`} className="mt-1 font-display text-2xl font-bold text-[var(--iw-semantic-text-primary)]">Así se ve en BioCorral</h2>
          <figure className="mt-3 overflow-hidden rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)]">
            <Image
              src={module.captura.src}
              alt={module.captura.alt}
              width={module.captura.dims.width}
              height={module.captura.dims.height}
              sizes="(max-width: 767px) 100vw, 1160px"
              className="w-full"
            />
          </figure>
        </section>

        <section aria-labelledby={`${module.slug}-flujo`}>
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--iw-semantic-action-primary)]">03 · Flujo en 3 pasos</p>
          <h2 id={`${module.slug}-flujo`} className="mt-1 font-display text-2xl font-bold text-[var(--iw-semantic-text-primary)]">Del registro a la decisión</h2>
          <ol className="mt-3 grid gap-3 md:grid-cols-3">
            {module.flujo.map((paso, index) => (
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

        <section aria-labelledby={`${module.slug}-recursos`}>
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--iw-semantic-action-primary)]">04 · Guía y calculadora</p>
          <h2 id={`${module.slug}-recursos`} className="mt-1 font-display text-2xl font-bold text-[var(--iw-semantic-text-primary)]">Para aprenderlo y para calcular</h2>
          <div className="mt-3 flex flex-wrap gap-3">
            {guide ? (
              <Link href={`/guia/${guide.slug}`} className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] px-4 text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4">
                <BookOpen size={16} aria-hidden="true" /> {guide.title}
              </Link>
            ) : null}
            {module.herramienta ? (
              <Link href={module.herramienta.href} className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] px-4 text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4">
                <Calculator size={16} aria-hidden="true" /> {module.herramienta.label}
              </Link>
            ) : null}
            <Link href="/recursos/herramientas" className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] px-4 text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4">
              <Monitor size={16} aria-hidden="true" /> Todas las herramientas públicas
            </Link>
          </div>
        </section>

        <section aria-labelledby={`${module.slug}-limites`} className="rounded-2xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-feature)] p-5 sm:p-7">
          <div className="flex items-start gap-3">
            <CircleSlash2 className="mt-1 h-5 w-5 shrink-0 text-[var(--iw-semantic-action-primary)]" aria-hidden="true" />
            <div>
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--iw-semantic-action-primary)]">05 · Qué no hace</p>
              <h2 id={`${module.slug}-limites`} className="mt-1 font-display text-2xl font-bold text-[var(--iw-semantic-text-primary)]">Los límites, dichos de frente</h2>
              <ul className="mt-3 grid gap-2">
                {module.queNoHace.map((limite) => (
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
    </PublicPageShell>
  );
}
