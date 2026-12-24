export const REPOSITORIO = "https://github.com/Camilosal/BioCorral";

// Anclado a la revisión compilada: una cita pública debe señalar el árbol exacto
// que se leyó al verificarla, no `main`, que cambia sin avisar.
const REVISION = process.env.NEXT_PUBLIC_IWAGRANJA_BUILD_REVISION || "main";

// Archivos del repositorio que no llevan extensión: sin esta lista se leerían como carpeta.
const ARCHIVOS_SIN_EXTENSION = new Set(["LICENSE"]);

export function urlArchivoRepo(archivo: string): string {
  const ruta = archivo.replace(/^\.\/+/, "").replace(/\/+$/, "");
  const ultimo = ruta.split("/").pop() ?? "";
  // GitHub responde 301 si se pide una carpeta como archivo (o al revés): se elige la vista correcta.
  const vista = ruta.includes(".") || ARCHIVOS_SIN_EXTENSION.has(ultimo) ? "blob" : "tree";
  return `${REPOSITORIO}/${vista}/${REVISION}/${ruta}`;
}

const RUTA_REPO =
  /(?:(?:src|drizzle|tests|db|docs|scripts|public)\/[A-Za-z0-9_.\-/]+|[A-Za-z0-9_.\-]+\.(?:ts|tsx|js|mjs|sql|md|json|ya?ml|example))/g;

// El texto citado de docs/ trae enlaces markdown sueltos: se muestra la etiqueta y enlaza la ruta.
const ENLACE_MARKDOWN = /\[([^\]]+)\]\(([^)\s]+)\)/g;

/** Solo rutas del repositorio; las que el documento escribe relativas a su propio archivo cuelgan de `base`. */
function rutaMarkdown(destino: string, base?: string): string | undefined {
  if (!/^[A-Za-z0-9_.-]/.test(destino) || destino.includes("://")) return undefined;
  const ruta = destino.replace(/^\.\/+/, "");
  return base && !ruta.includes("/") ? `${base}/${ruta}` : ruta;
}

/** Parte un texto público en segmentos: las rutas de repo se vuelven enlace, lo demás queda igual. */
export function segmentarRutasRepo(
  texto: string,
  base?: string,
): ({ texto: string; archivo?: string } | { texto: string; archivo: string })[] {
  const enlaces = [...texto.matchAll(ENLACE_MARKDOWN)];
  const segmentos: { texto: string; archivo?: string }[] = [];
  let ultimo = 0;
  const empujar = (inicio: number, fin: number, etiqueta: string, archivo: string) => {
    if (inicio > ultimo) segmentos.push({ texto: texto.slice(ultimo, inicio) });
    segmentos.push({ texto: etiqueta, archivo });
    ultimo = fin;
  };
  for (const coincidencia of texto.matchAll(RUTA_REPO)) {
    if (coincidencia.index! < ultimo) continue;
    const enlace = enlaces.find((e) => coincidencia.index! >= e.index! && coincidencia.index! < e.index! + e[0].length);
    const archivo = enlace && rutaMarkdown(enlace[2], base);
    if (enlace && archivo) {
      empujar(enlace.index!, enlace.index! + enlace[0].length, enlace[1], archivo);
      continue;
    }
    const ruta = coincidencia[0];
    const cola = ruta.match(/[.,;:)\]]+$/)?.[0] ?? "";
    const limpia = cola ? ruta.slice(0, -cola.length) : ruta;
    const inicio = coincidencia.index!;
    if (inicio > ultimo) segmentos.push({ texto: texto.slice(ultimo, inicio) });
    segmentos.push({ texto: limpia, archivo: limpia });
    if (cola) segmentos.push({ texto: cola });
    ultimo = inicio + ruta.length;
  }
  if (ultimo < texto.length) segmentos.push({ texto: texto.slice(ultimo) });
  return segmentos;
}
