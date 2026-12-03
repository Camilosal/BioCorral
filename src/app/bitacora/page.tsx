import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { PublicPageShell } from "@/components/LegalPage";
import { ResourceVisualCard } from "@/components/ResourceVisualCard";
import {
  BITACORA_ARTICLES,
  countArticleWords,
} from "@/lib/bitacora-content";
import { buildPageMetadata } from "@/lib/seo";

const TITLE = "Bitácora de campo · BioCorral";
const DESCRIPTION =
  "Guías prácticas de avicultura y granjas mixtas: costo por huevo, tiempos de retiro, NTC 1240, operación sin señal y compostaje de gallinaza.";

export const metadata: Metadata = buildPageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/bitacora",
  ogImage: "/images/guia/finanzas-balance.webp",
  ogImageAlt: "Bitácora técnica de campo de BioCorral",
});

const articleImages: Record<string, string> = {
  "cuanto-cuesta-producir-un-huevo": "costos",
  "tiempos-de-retiro-medicamentos-veterinarios": "sanidad",
  "clasificacion-de-huevo-ntc-1240": "huevos",
  "registrar-en-la-finca-sin-senal": "offline",
  "compostaje-de-gallinaza": "compost",
  "normas-y-guias-granja-mixta": "normas",
};

export default function BitacoraPage() {
  return (
    <PublicPageShell
      title="Bitácora de campo"
      intro="Guías prácticas nacidas en el gallinero piloto de Ambalá (Ibagué) para llevar costos reales, sanidad verificable e inventario sin depender de la señal."
      path="/bitacora"
      description={DESCRIPTION}
      pageType="CollectionPage"
      breadcrumbs={[
        { name: "Recursos", path: "/recursos" },
        { name: "Artículos y bitácoras", path: "/bitacora" },
      ]}
      headerAction={{ href: "/recursos", label: "Todos los recursos" }}
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-5">
        {BITACORA_ARTICLES.map((article) => {
          const words = countArticleWords(article);
          return (
            <article
              key={article.slug}
              className="flex flex-col overflow-hidden rounded-2xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] shadow-xs transition hover:border-[var(--iw-semantic-border-strong)]"
            >
              <Link href={`/bitacora/${article.slug}`} className="block bg-[var(--iw-semantic-bg-page)]">
                <div className="relative aspect-[16/10] w-full overflow-hidden">
                  <Image
                    src={articleImages[article.slug] ? `/media/bitacora/${articleImages[article.slug]}.webp` : article.image.src}
                    alt=""
                    fill
                    sizes="(max-width: 1023px) 46vw, 280px"
                    className="object-cover"
                  />
                </div>
              </Link>

              <div className="flex flex-1 flex-col p-3 sm:p-4">
                <div className="mb-2 flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--iw-semantic-text-secondary)]">
                  <span className="rounded-full bg-[var(--iw-semantic-bg-page)] px-2.5 py-0.5 text-[var(--iw-semantic-text-primary)]">
                    {article.category}
                  </span>
                  <span>{article.publishedAt}</span>
                  <span>·</span>
                  <span>{article.readingMinutes} min ({words} palabras)</span>
                </div>

                <h2 className="text-base font-bold leading-snug text-[var(--iw-semantic-text-primary)]">
                  <Link href={`/bitacora/${article.slug}`} className="hover:text-[var(--iw-semantic-action-primary-hover)]">
                    {article.title}
                  </Link>
                </h2>

                <p className="mt-2 flex-1 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
                  {article.summary}
                </p>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--iw-semantic-border-default)] pt-4">
                  <Link
                    href={`/bitacora/${article.slug}`}
                    className="inline-flex min-h-[40px] items-center text-sm font-bold text-[var(--iw-semantic-action-primary)] underline underline-offset-4 hover:text-[var(--iw-semantic-action-primary-hover)]"
                  >
                    Leer artículo completo
                  </Link>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <section aria-labelledby="bitacora-materiales" className="mt-10">
        <div className="mb-4 border-b border-[var(--iw-semantic-border-default)] pb-3">
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--iw-semantic-action-primary)]">Material relacionado</p>
          <h2 id="bitacora-materiales" className="mt-1 text-xl font-bold text-[var(--iw-semantic-text-primary)]">Guías y documentación disponibles</h2>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">Otros materiales existentes en el sitio para conocer el uso de la aplicación, el contexto de campo y el proyecto abierto.</p>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-5">
          <ResourceVisualCard
            href="/guia"
            category="Manual de uso"
            title="Guía paso a paso de BioCorral"
            summary="Recorre los módulos con instrucciones y capturas de referencia disponibles."
            image="/images/guia/inicio-dashboard.webp"
            imageAlt="Captura real del panel de inicio incluida en el manual de uso"
            actionLabel="Abrir la guía"
          />
          <ResourceVisualCard
            href="/realidad-campo"
            category="Contexto de campo"
            title="La realidad del campo y cómo se aborda"
            summary="Consulta los problemas operativos descritos y las respuestas que se pueden explorar en la aplicación."
            image="/images/heroes/guia-1x.webp"
            imageAlt="Imagen de portada usada en las páginas de guía de BioCorral"
            actionLabel="Leer la página"
          />
          <ResourceVisualCard
            href="/open-source"
            category="Documentación del proyecto"
            title="Código abierto y participación"
            summary="Conoce el repositorio, las formas de participar y las opciones documentadas para desplegar el proyecto."
            image="/images/guia/configuracion-modulos.webp"
            imageAlt="Captura real de la configuración de módulos de BioCorral incluida como referencia del proyecto"
            actionLabel="Conocer el proyecto"
          />
        </div>
      </section>
    </PublicPageShell>
  );
}
