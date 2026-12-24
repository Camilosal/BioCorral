import type { Metadata } from "next";
import { EnlaceArchivoRepo, TextoConRutas } from "@/components/FuenteRepo";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PublicPageShell } from "@/components/LegalPage";
import {
  METODOLOGIA_ANCLAS,
  METODOLOGIA_DOC,
  METODOLOGIA_ENLACES,
  METODOLOGIA_LIMITES,
  METODOLOGIA_MANTENIMIENTO,
  METODOLOGIA_PARAMETROS,
  METODOLOGIA_PREFIJOS,
} from "@/lib/metodologia";
import { buildPageMetadata } from "@/lib/seo";

const TITLE = "Cómo calcula BioCorral";
const DESCRIPTION =
  "Las 77 fichas de cálculo del producto: sus convenciones, de dónde salen los 216 parámetros de referencia, qué pasa cuando falta un dato y qué se niega a hacer la app.";

export const metadata: Metadata = buildPageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/metodologia",
});

const CIFRAS = [
  { valor: String(METODOLOGIA_DOC.fichas), etiqueta: "fichas de cálculo" },
  { valor: String(METODOLOGIA_DOC.secciones), etiqueta: "secciones por dominio" },
  { valor: String(METODOLOGIA_PREFIJOS.length), etiqueta: "prefijos de código estable" },
  { valor: String(METODOLOGIA_DOC.camposFicha.length), etiqueta: "campos por ficha" },
];

const CADENA = [
  "animales presentes: quién cuenta y quién ya salió de la parvada",
  "edad, etapa y ciclo de vida de cada lote",
  "inventarios: huevo (lo primero que entra es lo primero que sale), carne, gallinaza, animales y alimento",
  "alimentación: programa → consumo → bodega → días de alimento restantes",
  "gallinaza: estimación → acopio → compostaje",
  "zootecnia: consumo de alimento por kilo ganado (FCR), uniformidad, ganancia de peso y EPEF",
  "contabilidad analítica: reparto de los costos comunes → costo por huevo y por kilo de carne",
  "indicadores: mortalidad, postura, costo, retorno y autonomía de alimento",
  "plan de parvada y avisos automáticos",
  "exportación: el cierre diario agregado que sale al libro de Excel",
];

const CONVENCIONES = [
  METODOLOGIA_DOC.citas.moneda,
  METODOLOGIA_DOC.citas.sinMezcla,
  METODOLOGIA_DOC.citas.ventana,
  METODOLOGIA_DOC.citas.presente,
  METODOLOGIA_DOC.citas.configurable,
];

/** Las citas son literales del documento; en pantalla se muestran sin el markdown. */
const plain = (texto: string) => texto.replace(/`/g, "").replace(/\*\*/g, "");

function Seccion({ indice, titulo, intro, children }: { indice: number; titulo: string; intro?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section aria-labelledby={`met-${indice}`} className="space-y-4">
      <div className="flex items-center gap-2">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--iw-semantic-bg-feature)] font-mono text-xs font-bold text-[var(--iw-semantic-text-primary)]">
          {String(indice).padStart(2, "0")}
        </span>
        <h2 id={`met-${indice}`} className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--iw-semantic-action-primary)]">
          {titulo}
        </h2>
      </div>
      {intro && <p className="max-w-prose text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">{intro}</p>}
      {children}
    </section>
  );
}

export default function MetodologiaPage() {
  return (
    <PublicPageShell
      title={TITLE}
      intro="Todo lo que BioCorral calcula está descrito en un documento de fórmulas que viaja con el código. Esta página resume ese contrato: qué se calcula, con qué convenciones, de dónde salen los parámetros y qué pasa cuando un dato no existe."
      path="/metodologia"
      description={DESCRIPTION}
      headerAction={{ href: "/registro", label: "Crear granja gratis" }}
    >
      <div className="space-y-10">
        <Seccion
          indice={1}
          titulo="El documento de fórmulas"
          intro={
            <>
              El cálculo del producto está escrito en{" "}
              <EnlaceArchivoRepo archivo={METODOLOGIA_DOC.ruta} />, el documento que la app usa como referencia interna. Su regla es la misma que pide a
              quien programa:{" "}
            </>
          }
        >
          <blockquote className="max-w-prose rounded-xl border-l-4 border-[var(--iw-semantic-action-primary)] bg-[var(--iw-semantic-bg-surface)] p-4 text-sm italic leading-relaxed">
            «{plain(METODOLOGIA_DOC.citas.noInventa)}»
          </blockquote>
          <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {CIFRAS.map((cifra) => (
              <div key={cifra.etiqueta} className="rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-4">
                <p className="font-mono text-2xl font-bold text-[var(--iw-semantic-text-primary)]">{cifra.valor}</p>
                <p className="mt-1 text-xs leading-snug text-[var(--iw-semantic-text-secondary)]">{cifra.etiqueta}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 max-w-prose text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
            Cada ficha tiene seis campos —{METODOLOGIA_DOC.camposFicha.join(", ").toLowerCase()}— y un código estable por dominio. El documento está
            verificado contra el código de <EnlaceArchivoRepo archivo="src/lib" /> y <EnlaceArchivoRepo archivo="src/app/api" /> el{" "}
            <strong className="font-semibold text-[var(--iw-semantic-text-primary)]">{METODOLOGIA_DOC.fechaVerificacion}</strong>.
          </p>
          <ul className="mt-4 flex flex-wrap gap-2">
            {METODOLOGIA_PREFIJOS.map((prefijo) => (
              <li
                key={prefijo.codigo}
                title={prefijo.nombre}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] px-3 py-1.5 text-xs"
              >
                <span className="font-mono font-bold text-[var(--iw-semantic-action-primary)]">{prefijo.codigo}</span>
                <span className="text-[var(--iw-semantic-text-secondary)]">{prefijo.nombre}</span>
                <span className="font-mono text-[var(--iw-semantic-text-primary)]">{prefijo.fichas}</span>
              </li>
            ))}
          </ul>
        </Seccion>

        <Seccion
          indice={2}
          titulo="Convenciones que aplican a todo"
          intro="Antes de cualquier fórmula, el documento fija cinco reglas de lectura. Sin ellas, el mismo número puede escribirse de tres maneras distintas."
        >
          <ul className="grid gap-3">
            {CONVENCIONES.map((convencion) => (
              <li key={convencion} className="rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-4 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
                {plain(convencion)}
              </li>
            ))}
          </ul>
        </Seccion>

        <Seccion indice={3} titulo="De dónde salen los números">
          <div className="space-y-3 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
            <p className="max-w-prose">
              Las fórmulas no traen valores escondidos. Dos capas las alimentan: <EnlaceArchivoRepo archivo={METODOLOGIA_PARAMETROS.dump} /> guarda{" "}
              {METODOLOGIA_PARAMETROS.claves} parámetros de referencia curados (topes UVT, días de retiro del vademécum, curvas objetivo, umbrales de alerta), y{" "}
              <span className="font-mono text-xs text-[var(--iw-semantic-text-primary)]">app_settings</span> guarda el valor que cada granja confirmó. Lo que consume un cálculo es el valor de la granja.
            </p>
            <p className="max-w-prose">
              El documento traza la línea: {plain(METODOLOGIA_DOC.citas.referenciaNoApp)} La propagación a las granjas es un paso aparte y explícito —
              <span className="font-mono text-xs text-[var(--iw-semantic-text-primary)]">npm run {METODOLOGIA_PARAMETROS.scriptPropagacion}</span>— que por
              defecto solo simula sin tocar la base: mueve las granjas cuyo valor sigue siendo el anterior y respeta las que se desviaron a mano.
            </p>
            <div className="max-w-prose rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-feature)] p-4">
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--iw-semantic-action-primary)]">Sin dato confirmado, no hay cálculo</p>
              <p className="mt-2 leading-relaxed text-[var(--iw-semantic-text-secondary)]">
                El documento lo fija así: {plain(METODOLOGIA_DOC.citas.sinDefaults)}. La pantalla muestra que falta el parámetro en vez de estimar uno
                plausible. Es incómodo y es deliberado.
              </p>
            </div>
          </div>
        </Seccion>

        <Seccion
          indice={4}
          titulo="Dónde vive cada cálculo"
          intro="Una muestra del vínculo ficha ↔ código: el archivo existe, la función citada está ahí dentro y el documento describe la misma operación. En el teléfono, deslice la tabla hacia la izquierda para leer el archivo de cada ficha."
        >
          <div
            role="region"
            aria-label="Tabla de fichas enlazadas al código: se desplaza hacia los lados"
            tabIndex={0}
            className="overflow-x-auto rounded-xl border border-[var(--iw-semantic-border-default)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--iw-semantic-focus-ring)]"
          >
            <table className="w-full text-left text-sm">
              <thead className="bg-[var(--iw-semantic-bg-surface)] font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--iw-semantic-text-secondary)]">
                <tr>
                  <th scope="col" className="px-3 py-2">Ficha</th>
                  <th scope="col" className="px-3 py-2">Qué calcula</th>
                  <th scope="col" className="px-3 py-2">Dónde se ejecuta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--iw-semantic-border-default)]">
                {METODOLOGIA_ANCLAS.map((ancla) => (
                  <tr key={`${ancla.codigo}-${ancla.archivo}`}>
                    <td className="px-3 py-2 align-top font-mono text-xs font-bold text-[var(--iw-semantic-action-primary)]">{ancla.codigo}</td>
                    <td className="px-3 py-2 align-top text-[var(--iw-semantic-text-secondary)]">{ancla.que}</td>
                    <td className="px-3 py-2 align-top font-mono text-xs text-[var(--iw-semantic-text-primary)]">
                      <EnlaceArchivoRepo archivo={ancla.archivo} />
                      <span className="block text-[var(--iw-semantic-text-secondary)]">{ancla.token}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Seccion>

        <Seccion indice={5} titulo="No hay un motor único de cálculo">
          <blockquote className="max-w-prose rounded-xl border-l-4 border-[var(--iw-semantic-action-primary)] bg-[var(--iw-semantic-bg-surface)] p-4 text-sm italic leading-relaxed">
            «{plain(METODOLOGIA_DOC.citas.sinMotor)}».
          </blockquote>
          <p className="mt-3 max-w-prose text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
            {plain(METODOLOGIA_DOC.citas.ordenLogico)}
          </p>
          <ol className="mt-3 max-w-prose space-y-1.5">
            {CADENA.map((paso, i) => (
              <li key={paso} className="flex gap-2.5 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
                <span className="font-mono text-xs font-bold text-[var(--iw-semantic-action-primary)]">{String(i + 1).padStart(2, "0")}</span>
                <span>{paso}</span>
              </li>
            ))}
          </ol>
          <p className="mt-4 max-w-prose rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-4 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
            Por eso un cambio de referencia mueve varias fichas a la vez. El propio documento lo ilustra: «{plain(METODOLOGIA_DOC.citas.dependenciaEjemplo)}»
          </p>
        </Seccion>

        <Seccion indice={6} titulo="Cómo se mantiene el documento" intro={METODOLOGIA_MANTENIMIENTO.intro}>
          <ol className="grid gap-3">
            {METODOLOGIA_MANTENIMIENTO.pasos.map((paso, i) => (
              <li key={paso} className="flex gap-3 rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-4">
                <span className="font-mono text-xs font-bold text-[var(--iw-semantic-action-primary)]">{String(i + 1).padStart(2, "0")}</span>
                <span className="text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
                  <TextoConRutas texto={plain(paso)} base="docs" />
                </span>
              </li>
            ))}
          </ol>
        </Seccion>

        <Seccion indice={7} titulo="Qué no hace" intro="La parte del contrato que suele omitirse en las páginas de producto.">
          <div className="grid gap-4 sm:grid-cols-2">
            {METODOLOGIA_LIMITES.map((limite) => (
              <article key={limite.titulo} className="rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-5">
                <h3 className="font-display text-base font-bold text-[var(--iw-semantic-text-primary)]">{limite.titulo}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">{limite.texto}</p>
              </article>
            ))}
          </div>
        </Seccion>

        <Seccion indice={8} titulo="Para seguir">
          <div className="grid gap-4 sm:grid-cols-2">
            {METODOLOGIA_ENLACES.map((enlace) => (
              <Link
                key={enlace.href}
                href={enlace.href}
                className="group flex items-start justify-between gap-3 rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-4 transition hover:border-[var(--iw-semantic-action-primary)]"
              >
                <span>
                  <span className="block text-sm font-semibold text-[var(--iw-semantic-text-primary)]">{enlace.label}</span>
                  <span className="mt-1 block text-xs leading-relaxed text-[var(--iw-semantic-text-secondary)]">{enlace.descripcion}</span>
                </span>
                <ArrowRight size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-[var(--iw-semantic-action-primary)] motion-safe:transition-transform group-hover:translate-x-0.5" />
              </Link>
            ))}
          </div>
          <p className="max-w-prose text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
            El documento de fórmulas completo está en el repositorio del producto, que es AGPLv3: puedes abrir la ficha y la función el mismo día.
          </p>
        </Seccion>
      </div>
    </PublicPageShell>
  );
}
