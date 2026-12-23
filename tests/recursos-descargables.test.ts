import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { navigationGroups } from "@/lib/navigation";
import { STATIC_ROUTE_LAST_MODIFIED } from "@/lib/seo";
import { POE_ITEMS } from "@/lib/bioseguridad-poe";
import {
  CHECKLIST_BIOSEGURIDAD,
  DESCARGABLES,
  PLANILLA_COLUMNAS,
  PLANILLA_NOTAS,
  VERIFICADO_DESCARGABLES,
  checklistCsv,
  checklistSheets,
  checklistXlsx,
  planillaCsv,
  planillaSheets,
  planillaXlsx,
} from "@/lib/recursos/descargables";

const RAIZ = process.cwd();

/** Los conteos van escritos en palabra en la ficha: si cambia el arreglo, esta tabla obliga a reescribir la frase. */
const EN_PALABRAS: Record<number, string> = { 13: "Trece", 23: "Veintitrés" };
const CARPETA = path.join(RAIZ, "public", "descargables");

function leer(...partes: string[]): string {
  return fs.readFileSync(path.join(RAIZ, ...partes), "utf8");
}

/** Las cabeceras reales del resumen diario: se leen del archivo fuente porque no son exportadas. */
function encabezerasResumen(): string[] {
  const bloque = leer("src", "lib", "export", "datasets.ts").match(/const RESUMEN_HEADERS = \[([\s\S]*?)\n\];/);
  expect(bloque, "RESUMEN_HEADERS debería existir en el exportador").not.toBeNull();
  return [...bloque![1].matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1].replace(/\\"/g, '"').replace(/\\n/g, "\n"));
}

const ARCHIVOS_ESPERADOS: Record<string, () => Buffer> = {
  "planilla-registro-diario-biocorral.csv": () => Buffer.from(planillaCsv(), "utf8"),
  "planilla-registro-diario-biocorral.xlsx": () => Buffer.from(planillaXlsx()),
  "checklist-bioseguridad-poe-biocorral.csv": () => Buffer.from(checklistCsv(), "utf8"),
  "checklist-bioseguridad-poe-biocorral.xlsx": () => Buffer.from(checklistXlsx()),
};

/** Todo texto que el visitante lee del descargable, junto, para las guardas de honestidad. */
const TEXTOS_PUBLICADOS = [
  ...PLANILLA_COLUMNAS.flatMap((c) => [c.titulo, c.seAnota, c.donde]),
  ...PLANILLA_NOTAS.flat(),
  ...CHECKLIST_BIOSEGURIDAD.flatMap((f) => [f.grupo, f.texto, f.frecuencia, f.registro]),
  ...DESCARGABLES.flatMap((f) => [
    f.titulo,
    f.resumen,
    f.paraQuien,
    f.limite,
    ...f.archivos.map((a) => `${a.nombre} ${a.nota}`),
    ...f.fuentes.map((s) => `${s.que} ${s.evidencia.archivo} ${s.evidencia.texto}`),
  ]),
].join("\n");

describe("los archivos publicados son lo que los builders producen", () => {
  it("coinciden byte a byte con la salida de este módulo", () => {
    for (const [nombre, generar] of Object.entries(ARCHIVOS_ESPERADOS)) {
      const enDisco = fs.readFileSync(path.join(CARPETA, nombre));
      expect(enDisco.length, `${nombre} cambió en disco o cambió el builder`).toBe(generar().length);
      expect(enDisco.equals(generar()), `${nombre} ya no es lo que genera src/lib/recursos/descargables.ts`).toBe(true);
    }
  });

  it("no hay archivos huérfanos ni fichas que anuncien algo inexistente", () => {
    const enDisco = fs.readdirSync(CARPETA).sort();
    expect(enDisco).toEqual(Object.keys(ARCHIVOS_ESPERADOS).sort());
    const anunciados = DESCARGABLES.flatMap((f) => f.archivos.map((a) => a.nombre)).sort();
    expect(anunciados).toEqual(enDisco);
    for (const ficha of DESCARGABLES) {
      for (const archivo of ficha.archivos) {
        expect(archivo.nombre.endsWith(`.${archivo.formato}`), `${archivo.nombre} no es ${archivo.formato}`).toBe(true);
      }
    }
  });

  it("la planilla es la cuadrícula de cabeceras, sin filas de ejemplo disfrazadas de datos", () => {
    const csv = planillaCsv();
    expect(csv.startsWith("\uFEFF"), "sin BOM Excel abre mal los acentos").toBe(true);
    const lineas = csv.slice(1).split("\r\n");
    expect(lineas).toHaveLength(1);
    expect(lineas[0].split(",").length).toBe(PLANILLA_COLUMNAS.length);
  });

  it("el checklist trae una fila por control y ninguna casilla marcada", () => {
    const lineas = checklistCsv().slice(1).split("\r\n");
    expect(lineas).toHaveLength(CHECKLIST_BIOSEGURIDAD.length + 1);
    expect(lineas[0]).toBe("Grupo,Control,Frecuencia,Dónde se registra,Verificado (sí/no),Fecha,Responsable,Observaciones");
    for (const [i, fila] of CHECKLIST_BIOSEGURIDAD.entries()) {
      expect(lineas[i + 1].startsWith(fila.grupo), `${fila.texto} perdió su grupo`).toBe(true);
      expect(lineas[i + 1]).toContain(fila.texto);
      expect(lineas[i + 1].endsWith(",,,,"), `${fila.texto} salió con casilla marcada`).toBe(true);
    }
  });

  it("los XLSX contienen las hojas y los controles anunciados", () => {
    expect(planillaSheets().map((h) => h.name)).toEqual(["Registro diario", "Cómo llenarla"]);
    expect(checklistSheets().map((h) => h.name)).toEqual(["Checklist POE"]);

    const planilla = Buffer.from(planillaXlsx());
    expect(planilla.subarray(0, 2).toString()).toBe("PK");
    expect(planilla.includes("Registro diario")).toBe(true);
    expect(planilla.includes("Cómo llenarla")).toBe(true);
    expect(planilla.includes("Vacío no es cero")).toBe(true);
    expect(planilla.includes(PLANILLA_COLUMNAS[PLANILLA_COLUMNAS.length - 1].titulo)).toBe(true);

    const lista = Buffer.from(checklistXlsx());
    expect(lista.includes("Checklist POE")).toBe(true);
    expect(lista.includes(CHECKLIST_BIOSEGURIDAD[CHECKLIST_BIOSEGURIDAD.length - 1].texto)).toBe(true);
    for (const fila of CHECKLIST_BIOSEGURIDAD) {
      expect(lista.includes(fila.texto), `${fila.texto} no llegó al XLSX`).toBe(true);
    }
  });
});

describe("el contenido está anclado a lo que el producto sostiene", () => {
  it("las columnas de la planilla son las del resumen diario del exportador", () => {
    const reales = encabezerasResumen();
    expect(reales.length).toBe(23);
    expect(PLANILLA_COLUMNAS.map((c) => c.titulo)).toEqual(reales);
    expect(DESCARGABLES.find((f) => f.id === "registro-diario")?.resumen).toContain(EN_PALABRAS[reales.length]);
  });

  it("el chequeo diario del checklist son los ítems POE de la pantalla de Bioseguridad", () => {
    const filasPoe = CHECKLIST_BIOSEGURIDAD.filter((f) => f.grupo === "Chequeo diario del galpón");
    expect(filasPoe.map((f) => f.texto)).toEqual(POE_ITEMS.map((i) => i.label));
    for (const fila of filasPoe) {
      expect(fila.registro).toContain("Sanidad → Bioseguridad");
      expect(fila.frecuencia).toBe("Diario");
    }
  });

  it("cada «dónde se registra» existe en el menú real de la app", () => {
    const grupos = new Map(navigationGroups.map((g) => [g.label, g.items.map((i) => i.label)]));
    const rutas = [...PLANILLA_COLUMNAS.map((c) => c.donde), ...CHECKLIST_BIOSEGURIDAD.map((f) => f.registro)];
    let verificadas = 0;
    for (const ruta of rutas) {
      if (!ruta.includes("→")) continue;
      const [grupo, resto] = ruta.split("→").map((p) => p.trim());
      const seccion = resto.split(",")[0].trim();
      expect(grupos.has(grupo), `el menú no tiene un grupo «${grupo}»`).toBe(true);
      expect(grupos.get(grupo), `«${seccion}» no está bajo ${grupo}`).toContain(seccion);
      verificadas += 1;
    }
    expect(verificadas).toBeGreaterThan(20);
  });

  it("cada afirmación pública cita un archivo del repositorio donde está escrita", () => {
    const evidencias = [
      ...CHECKLIST_BIOSEGURIDAD.map((f) => f.evidencia),
      ...DESCARGABLES.flatMap((f) => f.fuentes.map((s) => s.evidencia)),
    ];
    expect(evidencias.length).toBeGreaterThanOrEqual(10);
    for (const evidencia of evidencias) {
      expect(fs.existsSync(path.join(RAIZ, evidencia.archivo)), `${evidencia.archivo} no existe`).toBe(true);
      const fuente = leer(...evidencia.archivo.split("/"));
      expect(fuente, `${evidencia.texto.slice(0, 40)}… no está en ${evidencia.archivo}`).toContain(evidencia.texto);
    }
  });

  it("la fecha de verificación es la que el sitemap publica para la página", () => {
    expect(VERIFICADO_DESCARGABLES).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(STATIC_ROUTE_LAST_MODIFIED["/recursos/descargables"]).toBe(VERIFICADO_DESCARGABLES);
  });
});

describe("las guardas de honestidad", () => {
  it("no publica importes, márgenes ni porcentajes que la página no pueda sostener", () => {
    expect(TEXTOS_PUBLICADOS).not.toMatch(/\$\s?\d/);
    expect(TEXTOS_PUBLICADOS).not.toMatch(/\b\d[\d.,]*\s?%/);
    expect(TEXTOS_PUBLICADOS).not.toMatch(/margen|utilidad neta|rentabilidad/);
  });

  it("dice que la planilla no aplica reglas y que BioCorral no certifica", () => {
    const planilla = DESCARGABLES.find((f) => f.id === "registro-diario")!;
    const checklist = DESCARGABLES.find((f) => f.id === "checklist-bioseguridad")!;
    expect(planilla.limite).toContain("no bloquea");
    expect(checklist.limite).toContain("el ICA");
    expect(checklist.limite).toContain("Ninguna pantalla de BioCorral otorga la certificación");
    expect(PLANILLA_NOTAS.map(([regla]) => regla)).toContain("Lo que la planilla no hace");
  });

  it("cada ficha declara su límite y sus fuentes", () => {
    for (const ficha of DESCARGABLES) {
      expect(ficha.limite.length, `${ficha.id} sin límite declarado`).toBeGreaterThan(60);
      const conteo = ficha.id === "registro-diario" ? PLANILLA_COLUMNAS.length : CHECKLIST_BIOSEGURIDAD.length;
      expect(ficha.resumen, `${ficha.id} anuncia un conteo que ya no es el del arreglo`).toContain(EN_PALABRAS[conteo]);
      expect(ficha.fuentes.length).toBeGreaterThanOrEqual(3);
      expect(ficha.archivos.length).toBe(2);
    }
  });
});

describe("la página pública y su descubribilidad", () => {
  const pagina = leer("src", "app", "recursos", "descargables", "page.tsx");

  it("pinta los conteos del módulo en lugar de copiarlos", () => {
    expect(pagina).toContain("PLANILLA_COLUMNAS.length");
    expect(pagina).toContain("CHECKLIST_BIOSEGURIDAD.length");
    expect(pagina).toContain("VERIFICADO_DESCARGABLES");
    expect(pagina).not.toMatch(/Las 23 columnas|Los 13 controles/);
  });

  it("enlaza los archivos de disco y evita el lenguaje de marketing", () => {
    expect(pagina).toContain("/descargables/");
    expect(pagina).toContain("min-h-11");
    expect(pagina).not.toMatch(/gratuito por tiempo limitado|¡Descárgalo ya!/);
  });

  it("está en el sitemap, el pie, el índice de recursos y llms.txt", () => {
    expect(Object.keys(STATIC_ROUTE_LAST_MODIFIED)).toContain("/recursos/descargables");
    expect(leer("src", "components", "LandingFooter.tsx")).toContain('href: "/recursos/descargables"');
    expect(leer("src", "app", "recursos", "page.tsx")).toContain('href="/recursos/descargables"');
    expect(leer("src", "app", "llms.txt", "route.ts")).toContain("/recursos/descargables");
  });

  it("la comparativa enlaza la descarga que describe", () => {
    expect(leer("src", "app", "bitacora", "[slug]", "page.tsx")).toContain('href="/recursos/descargables"');
  });
});
