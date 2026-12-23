import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowDown, ArrowRight, Ban, Quote } from "lucide-react";
import { PublicPageShell } from "@/components/LegalPage";
import {
  PRENSA_CAPTURAS,
  PRENSA_CIFRAS,
  PRENSA_COMO_CITAR,
  PRENSA_CONTACTO,
  PRENSA_ENLACES,
  PRENSA_GRAFICOS,
  PRENSA_LICENCIA_CODIGO,
  PRENSA_LIMITES,
  PRENSA_LOGOS,
  PRENSA_PALETA,
  PRENSA_REPO,
  PRENSA_SITIO,
  PRENSA_TEXTOS,
  PRENSA_TIPOGRAFIAS,
  PRENSA_VERIFICADO,
  type PrensaActivo,
} from "@/lib/prensa";
import { buildPageMetadata } from "@/lib/seo";

const TITLE = "Kit de prensa de BioCorral";
const DESCRIPTION =
  "Logos, paleta, capturas reales, cifras con su fuente y contacto para quien escriba sobre BioCorral. Incluye lo que preferimos que no se publique.";

export const metadata: Metadata = buildPageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/prensa",
  ogImage: "/hero-illustration.webp",
  ogImageAlt: "Ilustración institucional de BioCorral",
});

const CHIP = "rounded border px-2 py-0.5 text-[11px] font-medium";

function Seccion({ id, numero, titulo, intro, children }: {
  id: string;
  numero: string;
  titulo: string;
  intro?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-10" aria-labelledby={id}>
      <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--iw-semantic-action-primary)]">
        {numero} · {titulo}
      </p>
      <h2 id={id} className="mt-1 font-display text-2xl font-bold text-[var(--iw-semantic-text-primary)]">
        {titulo}
      </h2>
      {intro && <p className="mt-2 max-w-3xl leading-relaxed text-[var(--iw-semantic-text-secondary)]">{intro}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Descarga({ activo, nota }: { activo: PrensaActivo; nota?: string }) {
  return (
    <li className="flex items-start gap-4 rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-4">
      <div className="relative h-16 w-28 shrink-0 overflow-hidden rounded-lg border border-[var(--iw-semantic-border-default)] bg-[var(--iw-color-paper-light)]">
        <Image src={activo.ruta} alt="" fill sizes="112px" className="object-contain p-1" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-[var(--iw-semantic-text-primary)]">{activo.nombre}</p>
        <p className="mt-0.5 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">{activo.uso}</p>
        <p className="mt-1 font-mono text-[11px] text-[var(--iw-semantic-text-secondary)]">
          {activo.ancho}×{activo.alto} · {activo.formato}
          {nota ? ` · ${nota}` : ""}
        </p>
      </div>
      <a
        href={activo.ruta}
        download
        aria-label={`Descargar ${activo.nombre}`}
        className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-default)] px-3 text-sm font-semibold text-[var(--iw-semantic-action-primary)] hover:bg-[var(--iw-semantic-bg-feature)]"
      >
        <ArrowDown className="h-4 w-4" aria-hidden="true" />
        Descargar
      </a>
    </li>
  );
}

export default function PrensaPage() {
  const ficha = [
    { clave: "Producto", valor: PRENSA_CONTACTO.marca },
    { clave: "Marca registrada como", valor: `${PRENSA_CONTACTO.marca} · por Iwagé` },
    { clave: "Desarrollado por", valor: PRENSA_CONTACTO.desarrollador.nombre },
    { clave: "Operado por", valor: `${PRENSA_CONTACTO.operado} (${PRENSA_CONTACTO.persona})` },
    { clave: "Desde", valor: PRENSA_CONTACTO.ciudad },
    { clave: "Primera versión", valor: "1.0.0 · 8 de agosto de 2026" },
    { clave: "Licencia del núcleo", valor: PRENSA_LICENCIA_CODIGO },
    { clave: "Repositorio", valor: PRENSA_REPO.replace("https://", ""), url: PRENSA_REPO },
    { clave: "Sitio", valor: PRENSA_SITIO.replace("https://", ""), url: PRENSA_SITIO },
    { clave: "Contacto de prensa", valor: PRENSA_CONTACTO.email, url: `mailto:${PRENSA_CONTACTO.email}` },
  ];

  return (
    <PublicPageShell
      title="Kit de prensa"
      intro="Material y datos para quien escriba sobre BioCorral. Todo lo que aparece aquí se puede comprobar en el repositorio, y al final está lo que preferimos que no publiquen."
      path="/prensa"
      description={DESCRIPTION}
      pageType="CollectionPage"
      breadcrumbs={[{ name: "Kit de prensa", path: "/prensa" }]}
    >
      <Seccion id="ficha" numero="01" titulo="Ficha rápida">
        <dl className="grid gap-px overflow-hidden rounded-2xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-border-default)] sm:grid-cols-2">
          {ficha.map((item) => (
            <div key={item.clave} className="bg-[var(--iw-semantic-bg-surface)] p-4">
              <dt className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--iw-semantic-text-secondary)]">
                {item.clave}
              </dt>
              <dd className="mt-1 text-sm font-semibold text-[var(--iw-semantic-text-primary)]">
                {item.url ? (
                  <a
                    href={item.url}
                    target={item.url.startsWith("mailto:") ? undefined : "_blank"}
                    rel="noopener noreferrer"
                    className="underline underline-offset-2"
                  >
                    {item.valor}
                  </a>
                ) : (
                  item.valor
                )}
              </dd>
            </div>
          ))}
        </dl>
      </Seccion>

      <Seccion
        id="textos"
        numero="02"
        titulo="Textos listos para usar"
        intro="Puede copiarlos, acortarlos y reescribirlos. Le pedimos solo que no sume cifras que no estén en la sección siguiente."
      >
        <div className="space-y-4">
          {[
            { etiqueta: `Descripción corta · ${PRENSA_TEXTOS.corta.length} caracteres`, texto: PRENSA_TEXTOS.corta },
            { etiqueta: "Descripción media", texto: PRENSA_TEXTOS.media },
            { etiqueta: "Párrafo institucional", texto: PRENSA_TEXTOS.larga },
          ].map((bloque) => (
            <figure
              key={bloque.etiqueta}
              className="rounded-2xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-feature)] p-5"
            >
              <figcaption className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--iw-semantic-action-primary)]">
                <Quote className="h-3.5 w-3.5" aria-hidden="true" />
                {bloque.etiqueta}
              </figcaption>
              <blockquote className="mt-2 leading-relaxed text-[var(--iw-semantic-text-primary)]">{bloque.texto}</blockquote>
            </figure>
          ))}
        </div>
      </Seccion>

      <Seccion
        id="cifras"
        numero="03"
        titulo="Cifras verificables"
        intro={`Cada número sale de un archivo del repositorio y está verificado el ${PRENSA_VERIFICADO}. Si cita una cifra, cite también la fecha: el producto cambia.`}
      >
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {PRENSA_CIFRAS.map((cifra) => (
            <li key={cifra.etiqueta} className="rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-4">
              <p className="font-display text-3xl font-bold text-[var(--iw-semantic-action-primary)]">{cifra.valor}</p>
              <p className="mt-1 text-sm leading-snug text-[var(--iw-semantic-text-primary)]">{cifra.etiqueta}</p>
              <p className="mt-2 font-mono text-[11px] break-all text-[var(--iw-semantic-text-secondary)]">{cifra.fuente}</p>
            </li>
          ))}
        </ul>
      </Seccion>

      <Seccion id="logos" numero="04" titulo="Logos e iconos" intro="Los archivos se descargan directo desde el sitio. No los recorte, no le cambie los colores y no los vuelva a trazar.">
        <ul className="space-y-3">
          {PRENSA_LOGOS.map((activo) => (
            <Descarga key={activo.ruta} activo={activo} />
          ))}
        </ul>
      </Seccion>

      <Seccion id="graficos" numero="05" titulo="Ilustración y diagramas">
        <ul className="space-y-3">
          {PRENSA_GRAFICOS.map((activo) => (
            <Descarga key={activo.ruta} activo={activo} nota="PNG disponible bajo pedido" />
          ))}
        </ul>
      </Seccion>

      <Seccion
        id="capturas"
        numero="06"
        titulo="Capturas de la app"
        intro="Pantallas reales del producto con datos de la granja de ejemplo, no maquetas. Están tomadas sobre la versión en uso antes del cambio de nombre, así que la barra lateral todavía dice «El Gallinero»: si va a publicar una y necesita el logotipo actual, pídanosla y se la reemplazamos. Puede usarlas con el pie que sugerimos o con uno propio."
      >
        <ul className="grid gap-4 sm:grid-cols-2">
          {PRENSA_CAPTURAS.map((captura) => (
            <li key={captura.ruta} className="overflow-hidden rounded-2xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)]">
              <Image
                src={captura.ruta}
                alt={`${captura.pantalla}: ${captura.que_muestra}`}
                width={captura.ancho}
                height={captura.alto}
                sizes="(max-width: 768px) 100vw, 560px"
                className="h-auto w-full border-b border-[var(--iw-semantic-border-default)] object-cover"
              />
              <div className="p-4">
                <p className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--iw-semantic-action-primary)]">
                  {captura.pantalla}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">{captura.que_muestra}</p>
                <p className="mt-2 flex flex-wrap items-center gap-2 font-mono text-[11px] text-[var(--iw-semantic-text-secondary)]">
                  {captura.ancho}×{captura.alto}
                  <a
                    href={captura.ruta}
                    download
                    className="inline-flex min-h-9 items-center gap-1 rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-default)] px-2 font-semibold text-[var(--iw-semantic-action-primary)] hover:bg-[var(--iw-semantic-bg-feature)]"
                  >
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                    Descargar
                  </a>
                </p>
              </div>
            </li>
          ))}
        </ul>
      </Seccion>

      <Seccion id="marca" numero="07" titulo="Paleta y tipografía" intro="Los valores salen de los tokens de diseño del producto. Si necesita un color exacto sobre una imagen, pídanoslo.">
        <ul className="grid gap-3 sm:grid-cols-3">
          {PRENSA_PALETA.map((color) => (
            <li key={color.token} className="overflow-hidden rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)]">
              <div className="h-14" style={{ backgroundColor: color.hex }} role="img" aria-label={`${color.nombre} ${color.hex}`} />
              <div className="p-3">
                <p className="text-sm font-semibold text-[var(--iw-semantic-text-primary)]">{color.nombre}</p>
                <p className="font-mono text-[11px] uppercase text-[var(--iw-semantic-text-secondary)]">{color.hex} · {color.token}</p>
                <p className="mt-1 text-xs leading-snug text-[var(--iw-semantic-text-secondary)]">{color.uso}</p>
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {PRENSA_TIPOGRAFIAS.map((tipo) => (
            <div key={tipo.familia} className="rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-4">
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--iw-semantic-action-primary)]">{tipo.rol}</p>
              <p className="mt-1 text-lg font-semibold text-[var(--iw-semantic-text-primary)]">{tipo.familia}</p>
              <p className="font-mono text-[11px] text-[var(--iw-semantic-text-secondary)]">respaldo: {tipo.respaldo}</p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
          Así se cita el uso de la marca:
        </p>
        <ul className="mt-2 space-y-1 text-sm text-[var(--iw-semantic-text-primary)]">
          {PRENSA_COMO_CITAR.map((regla) => (
            <li key={regla} className="flex gap-2">
              <span aria-hidden="true" className="text-[var(--iw-semantic-action-primary)]">—</span>
              {regla}
            </li>
          ))}
        </ul>
      </Seccion>

      <Seccion
        id="limites"
        numero="08"
        titulo="Lo que preferimos que no publique"
        intro="No es una lista de prohibiciones legales: son los temas sobre los que todavía no tenemos un dato que podamos defender."
      >
        <ul className="grid gap-3 sm:grid-cols-2">
          {PRENSA_LIMITES.map((limite) => (
            <li key={limite.titulo} className="rounded-xl border border-[var(--iw-semantic-status-warning)]/35 bg-[var(--iw-semantic-bg-surface)] p-4">
              <p className="flex items-center gap-2 font-semibold text-[var(--iw-semantic-text-primary)]">
                <Ban className="h-4 w-4 shrink-0 text-[var(--iw-semantic-status-warning)]" aria-hidden="true" />
                {limite.titulo}
              </p>
              <p className="mt-1 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">{limite.texto}</p>
            </li>
          ))}
        </ul>
      </Seccion>

      <Seccion id="contacto" numero="09" titulo="Contacto y seguimiento">
        <p className="max-w-3xl leading-relaxed text-[var(--iw-semantic-text-secondary)]">
          Para entrevistas, material adicional o datos que no estén aquí, escriba a{" "}
          <a href={`mailto:${PRENSA_CONTACTO.email}`} className="font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-2">
            {PRENSA_CONTACTO.email}
          </a>
          . Respondemos en {PRENSA_CONTACTO.tiempoRespuesta}. Si lo que necesita es probar el producto, hay un{" "}
          <Link href="/demo" className="font-semibold underline underline-offset-2">demo público sin cuenta</Link>.
        </p>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {PRENSA_ENLACES.map((enlace) => (
            <li key={enlace.href}>
              <Link
                href={enlace.href}
                className="flex h-full items-start gap-2 rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-4 hover:bg-[var(--iw-semantic-bg-feature)]"
              >
                <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-[var(--iw-semantic-action-primary)]" aria-hidden="true" />
                <span>
                  <span className="block font-semibold text-[var(--iw-semantic-text-primary)]">{enlace.label}</span>
                  <span className="mt-0.5 block text-sm leading-snug text-[var(--iw-semantic-text-secondary)]">{enlace.descripcion}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-4 flex flex-wrap items-center gap-2 text-xs text-[var(--iw-semantic-text-secondary)]">
          <span className={`${CHIP} border-[var(--iw-semantic-border-default)]`}>Verificado el {PRENSA_VERIFICADO}</span>
          <span className={`${CHIP} border-[var(--iw-semantic-border-default)]`}>Licencia del código: {PRENSA_LICENCIA_CODIGO}</span>
        </p>
      </Seccion>
    </PublicPageShell>
  );
}
