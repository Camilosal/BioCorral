import { segmentarRutasRepo, urlArchivoRepo } from "@/lib/repositorio";

const ENLACE =
  "underline underline-offset-2 decoration-dotted decoration-[var(--iw-semantic-border-strong)] text-[var(--iw-semantic-action-primary)] hover:text-[var(--iw-semantic-action-primary-hover)]";

export function EnlaceArchivoRepo({
  archivo,
  etiqueta,
  className = "",
}: {
  archivo: string;
  etiqueta?: string;
  className?: string;
}) {
  return (
    <a
      href={urlArchivoRepo(archivo)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Abrir ${archivo} en el repositorio público de BioCorral`}
      className={`${ENLACE} ${className}`.trim()}
    >
      {etiqueta ?? archivo}
    </a>
  );
}

/** Línea de procedencia: el archivo verificado, abierto de un clic. */
export function LineaFuente({ archivo }: { archivo: string }) {
  return (
    <p className="mt-2 font-mono text-[11px] break-words text-[var(--iw-semantic-text-secondary)]">
      fuente: <EnlaceArchivoRepo archivo={archivo} />
    </p>
  );
}

/** Texto público que menciona archivos: deja de ser una ruta ilegible y pasa a abrirse. */
export function TextoConRutas({ texto, base, className = "" }: { texto: string; base?: string; className?: string }) {
  return (
    <>
      {segmentarRutasRepo(texto, base).map((segmento, i) =>
        segmento.archivo ? (
          <EnlaceArchivoRepo key={`${segmento.archivo}-${i}`} archivo={segmento.archivo} etiqueta={segmento.texto} className={className} />
        ) : (
          <span key={`t-${i}`}>{segmento.texto}</span>
        ),
      )}
    </>
  );
}
