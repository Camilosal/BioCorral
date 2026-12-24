import type { Metadata } from "next";
import { EnlaceArchivoRepo } from "@/components/FuenteRepo";
import Link from "next/link";
import { ArrowRight, Code2, FileText, Megaphone } from "lucide-react";
import { PublicPageShell } from "@/components/LegalPage";
import {
  NOVEDADES_CAMBIO_TIPOS,
  NOVEDADES_ENLACES,
  NOVEDADES_ESTADOS,
  NOVEDADES_NOTA_VERSION,
  NOVEDADES_PIEZAS,
  NOVEDADES_VERSIONES,
  type NovedadTipo,
} from "@/lib/novedades";
import { buildPageMetadata } from "@/lib/seo";

const TITLE = "Novedades por versión de BioCorral";
const DESCRIPTION =
  "Qué cambió en BioCorral, cuándo y para quién: versiones del changelog del repositorio y piezas publicadas en el sitio, cada una con dónde se comprueba.";

const REPO_CHANGELOG_URL = "https://github.com/Camilosal/BioCorral/blob/main/CHANGELOG.md";

export const metadata: Metadata = buildPageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/recursos/novedades",
  ogImage: "/images/guia/analisis-kpis.webp",
  ogImageAlt: "Tablero de análisis de BioCorral",
});

const TIPO_CHIP: Record<NovedadTipo, string> = {
  agregado:
    "border-[var(--iw-semantic-status-success)]/40 text-[var(--iw-semantic-status-success)]",
  cambiado:
    "border-[var(--iw-semantic-accent-terracotta)]/45 text-[var(--iw-semantic-accent-terracotta)]",
  corregido:
    "border-[var(--iw-semantic-status-warning)]/45 text-[var(--iw-semantic-status-warning)]",
};

const CHIP = "rounded border px-2 py-0.5 text-[11px] font-medium";

function VersionCard({ version }: { version: (typeof NOVEDADES_VERSIONES)[number] }) {
  const pendiente = version.estado === "en_preparacion";
  return (
    <article
      className="rounded-2xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-5 sm:p-6"
      aria-labelledby={`nov-${version.version.replace(/\./g, "-")}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`rounded-md px-2 py-1 font-mono text-xs font-bold ${
            pendiente
              ? "bg-[var(--iw-semantic-bg-feature)] text-[var(--iw-semantic-text-secondary)]"
              : "bg-[var(--iw-semantic-action-primary)] text-[var(--iw-color-paper)]"
          }`}
        >
          {version.version}
        </span>
        <span className="font-mono text-xs text-[var(--iw-semantic-text-secondary)]">{version.fecha}</span>
        <span className={`${CHIP} ${pendiente ? TIPO_CHIP.cambiado : TIPO_CHIP.agregado}`}>
          {NOVEDADES_ESTADOS[version.estado]}
        </span>
      </div>

      <h2
        id={`nov-${version.version.replace(/\./g, "-")}`}
        className="mt-3 font-display text-xl font-bold text-[var(--iw-semantic-text-primary)] sm:text-2xl"
      >
        {version.titular}
      </h2>
      <p className="mt-2 max-w-3xl leading-relaxed text-[var(--iw-semantic-text-secondary)]">{version.resumen}</p>

      <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-[var(--iw-semantic-text-secondary)]">
        <span className="font-mono font-bold uppercase tracking-[0.12em]">Para quién</span>
        {version.paraQuien.map((quien) => (
          <span key={quien} className={`${CHIP} border-[var(--iw-semantic-border-default)]`}>
            {quien}
          </span>
        ))}
      </p>

      <ul className="mt-4 space-y-3 border-t border-[var(--iw-semantic-border-default)] pt-4">
        {version.cambios.map((cambio) => (
          <li key={cambio.titulo}>
            <div className="flex flex-wrap items-baseline gap-2">
              <span className={`${CHIP} ${TIPO_CHIP[cambio.tipo]}`}>{NOVEDADES_CAMBIO_TIPOS[cambio.tipo]}</span>
              <h3 className="font-semibold text-[var(--iw-semantic-text-primary)]">{cambio.titulo}</h3>
            </div>
            <p className="mt-1 max-w-3xl text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
              {cambio.detalle}
            </p>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-[var(--iw-semantic-text-secondary)]">
              <span className="inline-flex items-center gap-1">
                <FileText className="h-3 w-3" aria-hidden="true" />
                verificado en <EnlaceArchivoRepo archivo={cambio.evidencia.archivo} />
              </span>
              {cambio.ruta && (
                <Link href={cambio.ruta} className="inline-flex items-center gap-1 underline underline-offset-2">
                  verlo en el sitio <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </Link>
              )}
            </p>
          </li>
        ))}
      </ul>
    </article>
  );
}

export default function NovedadesPage() {
  return (
    <PublicPageShell
      title="Novedades por versión"
      intro="Qué cambió en BioCorral, cuándo y para quién. Sin números de versión inventados: esto es el changelog del repositorio, traducido a lo que significa para tu granja."
      path="/recursos/novedades"
      description={DESCRIPTION}
      pageType="CollectionPage"
      breadcrumbs={[
        { name: "Recursos", path: "/recursos" },
        { name: "Noticias y novedades", path: "/recursos/novedades" },
      ]}
    >
      <p className="mb-6 flex items-start gap-2 rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-feature)] p-4 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
        <Megaphone className="mt-0.5 h-4 w-4 shrink-0 text-[var(--iw-semantic-action-primary)]" aria-hidden="true" />
        <span>
          {NOVEDADES_NOTA_VERSION}{" "}
          <a
            href={REPO_CHANGELOG_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-2"
          >
            Leer el changelog completo <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </span>
      </p>

      <div className="space-y-6">
        {NOVEDADES_VERSIONES.map((version) => (
          <VersionCard key={version.version} version={version} />
        ))}
      </div>

      <section className="mt-8" aria-labelledby="piezas-publicadas">
        <h2 id="piezas-publicadas" className="font-display text-xl font-bold text-[var(--iw-semantic-text-primary)]">
          Piezas publicadas en el sitio
        </h2>
        <p className="mt-1 text-sm text-[var(--iw-semantic-text-secondary)]">
          Además del código, en diciembre de 2026 se publicó la capa de contenido: páginas que muestran la app real y declaran sus límites.
        </p>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {NOVEDADES_PIEZAS.map((pieza) => (
            <li
              key={pieza.ruta}
              className="rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-4"
            >
              <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--iw-semantic-text-secondary)]">
                {pieza.fecha}
              </p>
              <Link
                href={pieza.ruta}
                className="mt-1 inline-flex items-center gap-1.5 font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-2"
              >
                {pieza.titulo} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              <p className="mt-1 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">{pieza.descripcion}</p>
            </li>
          ))}
        </ul>
      </section>

      <p className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
        {NOVEDADES_ENLACES.map((enlace) => (
          <Link
            key={enlace.href}
            href={enlace.href}
            className="font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-2"
          >
            {enlace.label} →
          </Link>
        ))}
      </p>
    </PublicPageShell>
  );
}
