import fs from "node:fs";
import path from "node:path";
import type { Metadata } from "next";
import { EnlaceArchivoRepo } from "@/components/FuenteRepo";
import Link from "next/link";
import { PublicPageShell } from "@/components/LegalPage";
import { buildPageMetadata } from "@/lib/seo";
import {
  CHECKLIST_BIOSEGURIDAD,
  DESCARGABLES,
  PLANILLA_COLUMNAS,
  PLANILLA_NOTAS,
  VERIFICADO_DESCARGABLES,
  type FilaChecklist,
  type FichaDescargable,
} from "@/lib/recursos/descargables";

const TITLE = "Planilla de registro diario y checklist de bioseguridad para descargar · BioCorral";
const DESCRIPTION =
  "Planilla de registro diario de granja y checklist de bioseguridad (los POE que pide el ICA) en Excel y CSV, con la misma estructura que usa BioCorral. Gratis, sin registro.";

export const metadata: Metadata = buildPageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/recursos/descargables",
  ogImage: "/images/guia/captura-rapida-modal.webp",
  ogImageAlt: "Ventana de Captura rápida de BioCorral con el formulario corto de recolección de huevos",
});

/** El peso real del archivo en disco, no un número escrito a mano. */
function pesoDe(archivo: string): string {
  const bytes = fs.statSync(path.join(process.cwd(), "public", "descargables", archivo)).size;
  return bytes >= 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${bytes} B`;
}

function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] px-3 py-1 font-mono text-[11px] font-semibold text-[var(--iw-semantic-text-secondary)]">
      {children}
    </span>
  );
}

function Subtitulo({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--iw-semantic-action-primary)]">
      {children}
    </h3>
  );
}

function EnlaceArchivo({ nombre, nota, formato }: { nombre: string; nota: string; formato: string }) {
  return (
    <a
      href={`/descargables/${nombre}`}
      download
      className="inline-flex min-h-11 flex-col justify-center rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-page)] px-4 py-2 transition-colors hover:border-[var(--iw-semantic-action-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--iw-semantic-focus-ring)]"
    >
      <span className="text-sm font-bold leading-tight">
        {formato === "xlsx" ? "Excel" : formato.toUpperCase()} · {pesoDe(nombre)}
      </span>
      <span className="text-[11px] leading-tight text-[var(--iw-semantic-text-secondary)]">{nota}</span>
    </a>
  );
}

function Columnas() {
  return (
    <div className="mt-7">
      <Subtitulo>Las {PLANILLA_COLUMNAS.length} columnas y qué va en cada una</Subtitulo>
      <ol className="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-2">
        {PLANILLA_COLUMNAS.map((columna, idx) => (
          <li key={columna.titulo} className="flex gap-3">
            <span aria-hidden="true" className="mt-0.5 w-6 shrink-0 font-mono text-[11px] text-[var(--iw-semantic-text-secondary)]">
              {String(idx + 1).padStart(2, "0")}
            </span>
            <span>
              <span className="block text-sm font-semibold">{columna.titulo}</span>
              <span className="block text-sm text-[var(--iw-semantic-text-secondary)]">{columna.seAnota}</span>
              <span className="block text-[11px] uppercase tracking-wide text-[var(--iw-semantic-text-secondary)]">
                {columna.donde}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Controles() {
  const grupos: { nombre: string; filas: FilaChecklist[] }[] = [];
  for (const fila of CHECKLIST_BIOSEGURIDAD) {
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.nombre === fila.grupo) ultimo.filas.push(fila);
    else grupos.push({ nombre: fila.grupo, filas: [fila] });
  }
  return (
    <div className="mt-7">
      <Subtitulo>Los {CHECKLIST_BIOSEGURIDAD.length} controles, agrupados como en el archivo</Subtitulo>
      <div className="mt-3 space-y-5">
        {grupos.map((grupo) => (
          <div key={grupo.nombre}>
            <h4 className="text-sm font-bold">{grupo.nombre}</h4>
            <ul className="mt-2 space-y-2">
              {grupo.filas.map((fila) => (
                <li key={fila.texto} className="flex gap-3">
                  <span
                    aria-hidden="true"
                    className="mt-0.5 h-4 w-4 shrink-0 rounded-[4px] border border-[var(--iw-semantic-border-default)] bg-white"
                  />
                  <span>
                    <span className="block text-sm">{fila.texto}</span>
                    <span className="block text-[11px] uppercase tracking-wide text-[var(--iw-semantic-text-secondary)]">
                      {fila.frecuencia} · {fila.registro}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

function ComoLlenarla() {
  return (
    <div className="mt-7">
      <Subtitulo>Las reglas de la hoja &ldquo;Cómo llenarla&rdquo;</Subtitulo>
      <dl className="mt-3 space-y-2.5">
        {PLANILLA_NOTAS.map(([regla, detalle]) => (
          <div key={regla}>
            <dt className="text-sm font-semibold">{regla}</dt>
            <dd className="text-sm text-[var(--iw-semantic-text-secondary)]">{detalle}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Fuentes({ ficha }: { ficha: FichaDescargable }) {
  return (
    <div className="mt-7">
      <Subtitulo>De dónde sale lo que este archivo afirma</Subtitulo>
      <ul className="mt-3 space-y-2.5">
        {ficha.fuentes.map((fuente) => (
          <li key={fuente.que} className="text-sm">
            <span className="block">{fuente.que}</span>
            <span className="block font-mono text-[11px] break-words text-[var(--iw-semantic-text-secondary)]">
              <EnlaceArchivoRepo archivo={fuente.evidencia.archivo} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Ficha({ ficha }: { ficha: FichaDescargable }) {
  const esPlanilla = ficha.id === "registro-diario";
  return (
    <section
      id={ficha.id}
      aria-labelledby={`titulo-${ficha.id}`}
      className="scroll-mt-24 rounded-3xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-5 sm:p-7"
    >
      <h2 id={`titulo-${ficha.id}`} className="font-display text-2xl font-bold sm:text-3xl">
        {ficha.titulo}
      </h2>
      <p className="mt-2 leading-relaxed text-[var(--iw-semantic-text-secondary)]">{ficha.resumen}</p>
      <p className="mt-3 text-sm leading-relaxed">{ficha.paraQuien}</p>

      <div className="mt-5 flex flex-wrap gap-3">
        {ficha.archivos.map((archivo) => (
          <EnlaceArchivo key={archivo.nombre} nombre={archivo.nombre} nota={archivo.nota} formato={archivo.formato} />
        ))}
      </div>

      {esPlanilla ? <Columnas /> : <Controles />}
      {esPlanilla && <ComoLlenarla />}
      <Fuentes ficha={ficha} />

      <p className="mt-7 rounded-2xl border-l-4 border-[var(--iw-semantic-accent-ochre)] bg-[var(--iw-semantic-bg-subtle)] p-4 text-sm leading-relaxed">
        <span className="font-bold">Lo que este archivo no hace. </span>
        {ficha.limite}
      </p>
    </section>
  );
}

export default function DescargablesPage() {
  return (
    <PublicPageShell
      title="Descargables de campo"
      intro="Dos archivos listos para imprimir o llenar: la planilla de registro diario y el checklist de bioseguridad con los controles POE que pide el ICA. Están armados con las columnas y los controles que BioCorral ya usa en sus pantallas, no con una lista inventada para la descarga."
      path="/recursos/descargables"
      description={DESCRIPTION}
      pageType="CollectionPage"
      breadcrumbs={[
        { name: "Recursos", path: "/recursos" },
        { name: "Descargables", path: "/recursos/descargables" },
      ]}
      headerAction={{ href: "/bitacora/planilla-de-excel-vs-biocorral", label: "Planilla vs BioCorral" }}
    >
      <div className="text-[var(--iw-semantic-text-primary)] leading-relaxed">
        <div className="flex flex-wrap gap-2">
          <Chip>verificado {VERIFICADO_DESCARGABLES}</Chip>
          <Chip>{PLANILLA_COLUMNAS.length} columnas en la planilla</Chip>
          <Chip>{CHECKLIST_BIOSEGURIDAD.length} controles en el checklist</Chip>
          <Chip>sin registro y sin cuenta</Chip>
        </div>

        <p className="mt-5 max-w-3xl text-sm text-[var(--iw-semantic-text-secondary)]">
          Descárguelos, imprímalos y llénelos a mano si así les resulta más rápido. La planilla replica las columnas del
          resumen diario que el producto exporta, y el checklist son los controles que la pantalla de Bioseguridad pide
          marcar cada día. Lo que hay en el archivo existe en la app.
        </p>

        <div className="mt-8 space-y-8">
          {DESCARGABLES.map((ficha) => (
            <Ficha key={ficha.id} ficha={ficha} />
          ))}
        </div>

        <section
          aria-labelledby="titulo-cuando-no-alcanza"
          className="mt-8 rounded-3xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-subtle)] p-5 sm:p-7"
        >
          <h2 id="titulo-cuando-no-alcanza" className="font-display text-2xl font-bold">
            Y cuando la hoja se quede corta
          </h2>
          <p className="mt-2 max-w-3xl text-sm text-[var(--iw-semantic-text-secondary)]">
            Una planilla captura; no impide vender huevo con tiempo de retiro vigente, no evita reescribir un día ya
            cerrado y no avisa cuando un certificado de capacitación está por vencer. La comparativa dice qué cambia de
            verdad al pasar de la hoja al sistema, y dónde la hoja sigue siendo la mejor opción.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link
              href="/registro"
              className="inline-flex min-h-11 items-center rounded-xl bg-[var(--iw-semantic-action-primary)] px-4 text-sm font-bold text-white transition-colors hover:bg-[var(--iw-semantic-action-primary-hover)]"
            >
              Crear granja gratis
            </Link>
            <Link
              href="/bitacora/planilla-de-excel-vs-biocorral"
              className="inline-flex min-h-11 items-center rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] px-4 text-sm font-bold hover:border-[var(--iw-semantic-action-primary)]"
            >
              Leer la comparativa
            </Link>
            <Link
              href="/guia/integraciones-erp-agentes"
              className="inline-flex min-h-11 items-center rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] px-4 text-sm font-bold hover:border-[var(--iw-semantic-action-primary)]"
            >
              Exportar desde la app
            </Link>
          </div>
        </section>
      </div>
    </PublicPageShell>
  );
}
