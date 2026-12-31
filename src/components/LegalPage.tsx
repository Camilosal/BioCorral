import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { PublicNavigation } from "@/components/PublicNavigation";
import { LegalFooter } from "@/components/LegalFooter";
import { JsonLd } from "@/components/JsonLd";
import type { LegalDocument } from "@/lib/legal-content";
import { legalIsDraft } from "@/lib/legal";
import { buildJsonLd, type BreadcrumbItem, type WebPageKind } from "@/lib/seo";

export function PublicPageShell({
  title,
  intro,
  path,
  description,
  pageType = "WebPage",
  breadcrumbs,
  extraJsonLdNodes,
  headerAction,
  headerAside,
  children,
}: {
  title: string;
  /**
   * Debajo del `<h1>`. Una cadena sigue siendo el caso común y se comporta como párrafo; una página que necesite
   * presentar la herramienta en varios párrafos y una lista pasa un bloque ya armado y el shell deja de pelearse
   * con él por el ancho. El JSON-LD, que sí exige texto, solo toma la cadena.
   */
  intro?: React.ReactNode;
  path?: string;
  description?: string;
  pageType?: WebPageKind;
  breadcrumbs?: BreadcrumbItem[];
  extraJsonLdNodes?: Record<string, unknown>[];
  headerAction?: { href: string; label: string } | null;
  /**
   * Lo que acompaña a la introducción en pantalla ancha. La intro es una columna de lectura y el contenedor tiene
   * el doble de ancho: sin este hueco se rellenaba con una franja vacía que solo sumaba scroll.
   */
  headerAside?: React.ReactNode;
  children: React.ReactNode;
}) {
  const resolvedHeaderAction = headerAction === undefined
    ? { href: "/registro", label: "Crear granja gratis" }
    : headerAction;
  const resolvedBreadcrumbs: BreadcrumbItem[] | undefined = breadcrumbs
    ? breadcrumbs
    : path
      ? [{ name: title, path }]
      : undefined;

  const jsonLd = path
    ? buildJsonLd({
      path,
      title,
      description: description ?? (typeof intro === "string" ? intro : undefined),
      pageType,
      breadcrumbs: resolvedBreadcrumbs,
      extraNodes: extraJsonLdNodes,
    })
    : null;

  return (
    <div className="min-h-screen bg-[var(--iw-semantic-bg-page)] text-[var(--iw-semantic-text-primary)] flex flex-col">
      {jsonLd && <JsonLd data={jsonLd} />}
      <PublicNavigation action={resolvedHeaderAction} />
      <main className="flex-1 max-w-[var(--iw-size-container,1400px)] w-full mx-auto px-4 sm:px-7 py-8 sm:py-12">
        {resolvedBreadcrumbs && resolvedBreadcrumbs.length > 0 && (
          <nav
            aria-label="Migas de pan"
            className="mb-3 flex flex-wrap items-center gap-1.5 text-xs text-[var(--iw-semantic-text-secondary)]"
          >
            <Link
              href="/"
              className="hover:text-[var(--iw-semantic-action-primary)] underline underline-offset-2"
            >
              Inicio
            </Link>
            {resolvedBreadcrumbs.map((crumb, idx) => {
              const isLast = idx === resolvedBreadcrumbs.length - 1;
              return (
                <span key={crumb.path} className="inline-flex items-center gap-1.5">
                  <ChevronRight className="w-3.5 h-3.5 opacity-60" aria-hidden="true" />
                  {isLast ? (
                    <span className="font-semibold text-[var(--iw-semantic-text-primary)]" aria-current="page">
                      {crumb.name}
                    </span>
                  ) : (
                    <Link
                      href={crumb.path}
                      className="hover:text-[var(--iw-semantic-action-primary)] underline underline-offset-2"
                    >
                      {crumb.name}
                    </Link>
                  )}
                </span>
              );
            })}
          </nav>
        )}
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-[var(--iw-semantic-text-primary)] tracking-tight">
          {title}
        </h1>
        {intro || headerAside ? (
          // La columna ancha es de lectura (44 rem) y la angosta se toma el resto del contenedor: toparla dejaba
          // una franja muerta a la derecha, y con `items-start` la tarjeta del lado quedaba a media altura del
          // texto, así que el encabezado se leía desalineado.
          <div className="mt-2 grid items-stretch gap-5 xl:grid-cols-[minmax(0,44rem)_minmax(0,1fr)]">
            {intro && (
              <div className="max-w-[var(--iw-size-reading,720px)] text-[var(--iw-semantic-text-secondary)] leading-relaxed">
                {typeof intro === "string" ? <p>{intro}</p> : intro}
              </div>
            )}
            {headerAside}
          </div>
        ) : null}
        <div className="mt-8">{children}</div>
      </main>
      <LegalFooter />
    </div>
  );
}

export function LegalDocPage({
  doc,
  path,
  description,
}: {
  doc: LegalDocument;
  path?: string;
  description?: string;
}) {
  return (
    <PublicPageShell
      title={doc.title}
      intro={doc.intro}
      path={path}
      description={description ?? doc.intro}
    >
      {legalIsDraft() && (
        <div
          role="note"
          className="mb-6 rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-status-warning)]/40 bg-[var(--iw-semantic-bg-subtle)] px-4 py-3 text-sm text-[var(--iw-semantic-status-warning)]"
        >
          <strong>Borrador pendiente de revisión legal.</strong> Los datos marcados
          como «[por confirmar]» se completan con la información real del operador
          antes del primer pago.
        </div>
      )}
      <div className="rounded-2xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-6 sm:p-8 shadow-[var(--iw-shadow-card)] space-y-6">
        {doc.sections.map((s) => (
          <section
            key={s.title}
            className="border-b border-[var(--iw-semantic-border-default)]/60 pb-5 last:border-b-0 last:pb-0"
          >
            <h2 className="font-display text-lg font-semibold text-[var(--iw-semantic-text-primary)]">
              {s.title}
            </h2>
            {s.paragraphs.map((p, i) => (
              <p key={i} className="mt-2 text-[var(--iw-semantic-text-primary)] leading-relaxed">
                {p}
              </p>
            ))}
          </section>
        ))}
      </div>
    </PublicPageShell>
  );
}
