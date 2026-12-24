import type { Metadata } from "next";
import { EnlaceArchivoRepo } from "@/components/FuenteRepo";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ExternalLink } from "lucide-react";
import { PublicPageShell } from "@/components/LegalPage";
import {
  NORMATIVA_ADVERTENCIA,
  NORMATIVA_GRUPOS,
  NORMATIVA_IMAGEN,
  NORMATIVA_ITEMS,
  NORMATIVA_PANEL,
  NORMATIVA_RESUMEN,
  type NormativaItem,
} from "@/lib/normativa";
import { buildPageMetadata } from "@/lib/seo";

const TITLE = "Normativa aplicada a la granja";
const DESCRIPTION =
  "Las 12 referencias que BioCorral carga para tu granja: resoluciones ICA, INVIMA y DIAN, la NTC 1240 y las guías de manejo, con su estado real de verificación y lo que el código hace con cada una.";

export const metadata: Metadata = buildPageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/normativa",
  ogImage: NORMATIVA_IMAGEN.src,
  ogImageAlt: NORMATIVA_IMAGEN.alt,
});

const ESTADO: Record<string, { etiqueta: string; clase: string }> = {
  pendiente: {
    etiqueta: "Pendiente de verificación",
    clase: "border-[var(--iw-semantic-status-warning)]/40 text-[var(--iw-semantic-status-warning)]",
  },
  verificado: {
    etiqueta: "Verificada",
    clase: "border-[var(--iw-semantic-status-success)]/40 text-[var(--iw-semantic-status-success)]",
  },
  reemplazado: {
    etiqueta: "Antecedente reemplazado",
    clase: "border-[var(--iw-semantic-border-default)] text-[var(--iw-semantic-text-secondary)]",
  },
  derogado: {
    etiqueta: "Derogada",
    clase: "border-[var(--iw-semantic-border-default)] text-[var(--iw-semantic-text-secondary)]",
  },
};

const chip = "inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium";

function FichaNorma({ item }: { item: NormativaItem }) {
  const estado = ESTADO[item.estado] ?? ESTADO.pendiente;
  return (
    <article className="rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-mono text-sm font-bold text-[var(--iw-semantic-text-primary)]">{item.codigo}</h3>
        <span className={`${chip} border-[var(--iw-semantic-border-default)] text-[var(--iw-semantic-text-secondary)]`}>{item.etiquetaTipo}</span>
        <span className={`${chip} ${estado.clase}`}>{estado.etiqueta}</span>
      </div>

      <p className="mt-2 font-display text-lg font-bold leading-snug text-[var(--iw-semantic-text-primary)]">{item.titulo}</p>
      <p className="mt-1 text-xs text-[var(--iw-semantic-text-secondary)]">
        {item.autoridad} · {item.jurisdiccion}
      </p>

      <dl className="mt-4 space-y-3 text-sm leading-relaxed">
        <div>
          <dt className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--iw-semantic-action-primary)]">Qué regula</dt>
          <dd className="mt-1 text-[var(--iw-semantic-text-secondary)]">{item.alcance}</dd>
        </div>

        {item.implementa.length > 0 && (
          <div>
            <dt className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--iw-semantic-action-primary)]">Qué hace la app hoy</dt>
            <dd>
              <ul className="mt-1 space-y-1.5">
                {item.implementa.map((ancla) => (
                  <li key={`${ancla.archivo}-${ancla.token}`} className="text-[var(--iw-semantic-text-secondary)]">
                    {ancla.que}
                    <span className="mt-0.5 block font-mono text-[11px] text-[var(--iw-semantic-text-primary)]">
                      <EnlaceArchivoRepo archivo={ancla.archivo} /> · {ancla.token}
                    </span>
                  </li>
                ))}
              </ul>
            </dd>
          </div>
        )}

        <div>
          <dt className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--iw-semantic-accent-terracotta)]">Qué no hace</dt>
          <dd className="mt-1 text-[var(--iw-semantic-text-secondary)]">{item.limite}</dd>
        </div>

        <div>
          <dt className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--iw-semantic-text-secondary)]">Verificación documental</dt>
          <dd className="mt-1 text-[var(--iw-semantic-text-secondary)]">
            {item.notaVerificacion}
            <span className="mt-1 block text-xs">{item.fuenteEtiqueta}</span>
          </dd>
        </div>
      </dl>

      <Link
        href={item.rutaApp}
        className="mt-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-2"
      >
        {item.moduloEtiqueta}
        <ArrowRight size={15} aria-hidden="true" />
      </Link>
    </article>
  );
}

export default function NormativaPage() {
  return (
    <PublicPageShell
      title="Normativa que la app conoce"
      intro="BioCorral carga un catálogo curado de referencias sanitarias, técnicas y de manejo: resoluciones del ICA, requisitos de INVIMA y DIAN, la NTC 1240 de ICONTEC y los manuales de las casas genéticas. Esta es esa lista, con el estado de verificación real de cada ítem y lo que el código hace —o no— con cada norma."
      path="/normativa"
      description={DESCRIPTION}
      headerAction={{ href: "/registro", label: "Crear granja gratis" }}
    >
      <div className="space-y-10">
        <section aria-labelledby="norm-panel" className="rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-feature)] p-5">
          <h2 id="norm-panel" className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--iw-semantic-action-primary)]">
            Qué hay en el catálogo
          </h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {NORMATIVA_PANEL.etiquetas.map((etiqueta) => (
              <li key={etiqueta} className={`${chip} border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] font-mono text-[var(--iw-semantic-text-primary)]`}>
                {etiqueta}
              </li>
            ))}
          </ul>
          <p className="mt-3 max-w-prose text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
            Ninguna de las {NORMATIVA_RESUMEN.total} referencias está verificada por un especialista contra el texto oficial vigente. Eso es lo que declara la propia app,
            ítem por ítem, y es la razón por la que esta página no te dice «cumple»: te dice qué pide cada norma, dónde se registra en la granja y qué falta confirmar.
          </p>
        </section>

        <section aria-labelledby="norm-captura">
          <div className="relative overflow-hidden rounded-xl border border-[var(--iw-semantic-border-default)]">
            <Image src={NORMATIVA_IMAGEN.src} alt={NORMATIVA_IMAGEN.alt} width={1200} height={820} className="h-auto w-full object-cover" priority />
          </div>
          <h2 id="norm-captura" className="sr-only">
            El catálogo dentro de la app
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-[var(--iw-semantic-text-secondary)]">{NORMATIVA_IMAGEN.pie}</p>
        </section>

        {NORMATIVA_GRUPOS.map((grupo) => {
          const items = NORMATIVA_ITEMS.filter((item) => item.tipo === grupo.id);
          return (
            <section key={grupo.id} aria-labelledby={`norm-${grupo.id}`}>
              <div className="flex items-center gap-2">
                <h2 id={`norm-${grupo.id}`} className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--iw-semantic-action-primary)]">
                  {grupo.titulo}
                </h2>
                <span className="font-mono text-xs text-[var(--iw-semantic-text-secondary)]">{items.length}</span>
              </div>
              <p className="mt-2 max-w-prose text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">{grupo.resumen}</p>
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                {items.map((item) => (
                  <FichaNorma key={item.id} item={item} />
                ))}
              </div>
            </section>
          );
        })}

        <section aria-labelledby="norm-aviso" className="rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-5">
          <h2 id="norm-aviso" className="font-display text-lg font-bold text-[var(--iw-semantic-text-primary)]">
            Antes de usar esta página
          </h2>
          <p className="mt-2 max-w-prose text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">{NORMATIVA_ADVERTENCIA.texto}</p>
          <p className="mt-3 flex flex-wrap items-center gap-4 text-sm">
            {NORMATIVA_ADVERTENCIA.enlaces.map((enlace) => (
              <Link key={enlace.href} href={enlace.href} className="font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-2">
                {enlace.label} →
              </Link>
            ))}
            <a
              href="https://www.ica.gov.co"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-[var(--iw-semantic-text-primary)] underline underline-offset-2"
            >
              Portal oficial del ICA
              <ExternalLink size={14} aria-hidden="true" />
            </a>
          </p>
        </section>

        <section aria-labelledby="norm-seguir" className="space-y-3">
          <h2 id="norm-seguir" className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--iw-semantic-action-primary)]">
            Dónde se ve cada cálculo
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Link href="/metodologia" className="group rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-4">
              <span className="block text-sm font-semibold text-[var(--iw-semantic-text-primary)]">Cómo calcula BioCorral</span>
              <span className="mt-1 block text-xs leading-relaxed text-[var(--iw-semantic-text-secondary)]">
                Las fichas de cálculo que ejecutan estos requisitos: fórmula, convenciones y límites.
              </span>
            </Link>
            <Link href="/glosario" className="group rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-4">
              <span className="block text-sm font-semibold text-[var(--iw-semantic-text-primary)]">Glosario técnico</span>
              <span className="mt-1 block text-xs leading-relaxed text-[var(--iw-semantic-text-secondary)]">
                NTC 1240, PEPS, retiro farmacológico y el resto del vocabulario, con su código de ficha.
              </span>
            </Link>
          </div>
        </section>
      </div>
    </PublicPageShell>
  );
}
