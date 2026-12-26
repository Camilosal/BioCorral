// tests/feed-master-no-embedded.test.ts
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CELDA_NUTRICIONAL, CLAVE_DE_FUENTE } from "@/lib/feeding/feed-master-fields";
import { validarEnvioMaestro } from "@/lib/feeding/feed-master-editable";

const raiz = process.cwd();
const caminar = (dir: string, out: string[] = []): string[] => {
  for (const entrada of fs.readdirSync(path.join(raiz, dir), { withFileTypes: true })) {
    const ruta = path.join(dir, entrada.name);
    if (entrada.isDirectory()) caminar(ruta, out);
    else if (/\.(ts|tsx)$/.test(entrada.name)) out.push(ruta);
  }
  return out;
};
const codigo = [...caminar("src"), ...caminar("scripts")];

/**
 * Detecta la RESOLUCIÓN de la ruta del CSV (`path.resolve(...)` / `path.join(...)` sobre la literal). El regex
 * del brief —`path\.(resolve|join)\([^)]*Catalogo Alimentos\.csv`— no casa con el único lector real: la llamada
 * anidada `path.resolve(process.cwd(), "docs/Catalogos/Catalogo Alimentos.csv")` tiene un `)` antes de la
 * literal y `[^)]*` se detiene ahí. Se corrigió permitiendo un nivel de paréntesis anidados sin saltar de
 * línea (medido: casa con `scripts/load-feed-master-csv.ts` y con nada más; aflojarlo a `[^\n]*` contaría como
 * lectura cualquier prosa que escriba `path.join(..., "docs/…/Catalogo Alimentos.csv")` dentro de un comentario).
 */
const RUTA_CSV = /path\.(resolve|join)\((?:[^()\n]|\([^()\n]*\))*Catalogo Alimentos\.csv/;

describe("el maestro de alimentos vive en la base de datos, no en el repo", () => {
  it("el instrumento de parcheo del CSV está borrado", () => {
    expect(fs.existsSync(path.join(raiz, "scripts/apply-feed-master-curation.ts"))).toBe(false);
  });

  it("ningún archivo de src lee el CSV: lo nombra en comentarios, no lo abre", () => {
    // Ruling D-29: lo que se prohíbe es la LECTURA (abrir el archivo desde `src/`), no el nombre. Siete
    // lugares de `src/` citan `Catalogo Alimentos.csv` como prosa de origen y ninguno lo abre.
    for (const archivo of codigo.filter((a) => a.startsWith("src/"))) {
      const texto = fs.readFileSync(path.join(raiz, archivo), "utf-8");
      if (!texto.includes("Catalogo Alimentos.csv")) continue;
      expect(texto, `${archivo} abre el CSV congelado`).not.toMatch(/readFileSync|createReadStream|fs\/promises/);
      expect(texto, `${archivo} resuelve la ruta del CSV: solo el cargador lo hace`).not.toMatch(RUTA_CSV);
    }
    for (const archivo of codigo) {
      const texto = fs.readFileSync(path.join(raiz, archivo), "utf-8");
      expect(texto, `${archivo} sigue parcheando el CSV`).not.toMatch(
        /applyCurationPatch|CurationPatchRow|assertPatchVocabularios|VOCABULARIOS_DE_PATCH/,
      );
    }
    // Y el único lector sigue siendo exactamente uno: si mañana aparece un segundo `path.resolve` sobre el
    // CSV, «semilla de un solo arranque» volvió a ser «fuente alterna» sin que nadie lo dijera.
    const lectores = codigo.filter((a) => RUTA_CSV.test(fs.readFileSync(path.join(raiz, a), "utf-8")));
    expect(lectores, `los lectores de ruta del CSV son ${lectores.join(", ") || "ninguno"}`).toEqual([
      "scripts/load-feed-master-csv.ts",
    ]);
  });

  it("el cargador aborta si la tabla ya tiene filas", () => {
    const cargador = fs.readFileSync(path.join(raiz, "scripts/load-feed-master-csv.ts"), "utf-8");
    // El literal del mensaje es plantilla (`${filas}`), no un número: hardcodear el conteo sería peor.
    expect(cargador).toMatch(/ya tiene \$\{filas\} filas/);
    expect(cargador).toMatch(/select\(\{ n: count\(\) \}\)\.from\(feedMasterItems\)/);
    expect(cargador).toMatch(/El CSV es semilla congelada/);
  });

  it("el congelamiento se declara fuera del dato, y el dato sigue sin líneas de comentario", () => {
    // Ruling D-28: un banner dentro del CSV es imposible sin romper `assertCsvShape` (columna 0 = `ID`) y las
    // tres pruebas que leen el archivo real línea por línea. La declaración vive en el schema y en el spec.
    const lineas = fs.readFileSync(path.join(raiz, "docs/Catalogos/Catalogo Alimentos.csv"), "utf-8")
      .split(/\r?\n/);
    expect(lineas[0]).toMatch(/^"ID"/);
    expect(lineas.filter((l) => l.startsWith("#")).length,
      "el CSV tiene líneas de comentario: los parsers del repo no las saltan").toBe(0);
    const schema = fs.readFileSync(path.join(raiz, "src/db/schema.ts"), "utf-8");
    expect(schema, "el comentario del schema no declara el congelamiento").toMatch(/[Cc]ongelado/);
    const cargador = fs.readFileSync(path.join(raiz, "scripts/load-feed-master-csv.ts"), "utf-8");
    expect(cargador).toMatch(/[Cc]ongelado/);
  });

  it("el dump se genera desde la tabla, no desde el CSV", () => {
    const generador = fs.readFileSync(path.join(raiz, "scripts/generate-reference-catalog-dumps.ts"), "utf-8");
    // Fija el SENTIDO del flujo (spec §7): hasta B0 el CSV era la fuente y el dump su copia.
    expect(generador).toMatch(/SELECT \* FROM/);
    expect(generador).not.toMatch(/Catalogo Alimentos\.csv/);
  });

  it("una pantalla no importa datos del maestro: importan la ruta de API", () => {
    // La directiva se detecta al INICIO del archivo (ruling D-30): `feed-master-editable.ts:16` menciona la
    // cadena dentro de un comentario y no es cliente.
    const directiva = /^\s*['"]use client['"];?\s*$/m;
    let clientes = 0;
    for (const archivo of codigo.filter((a) => a.startsWith("src/"))) {
      const texto = fs.readFileSync(path.join(raiz, archivo), "utf-8");
      if (!directiva.test(texto)) continue;
      clientes += 1;
      expect(texto, `${archivo} trae datos embebidos a un cliente`).not.toMatch(
        /import[^;]*from "@\/lib\/feeding\/feed-(master-csv|master-repository)"/,
      );
    }
    // Y el recorrido no está vacío: un guard que no mira ningún cliente es verde por ausencia.
    expect(clientes, "ningún archivo de src fue detectado como cliente").toBeGreaterThan(100);
  });

  it("el módulo de declaraciones del maestro declara columnas, no datos", () => {
    // Ancla de contenido dejada por la reseña de la tarea 5: `feed-master-fields.ts` sí vive en el grafo del
    // cliente (la pantalla importa de ahí la whitelist), así que una ancla de imports no lo cubriría. Si
    // mañana alguien pega filas del maestro dentro, eso es exactamente la semilla que B0 vino a quitar.
    const puro = fs.readFileSync(path.join(raiz, "src/lib/feeding/feed-master-fields.ts"), "utf-8");
    expect(puro).not.toMatch(/IG-\d/);                        // ninguna clave de fila
    expect(puro).not.toMatch(/Ma[íi]z en Grano|Torta de soya|Frijol\.?canario/);  // ningún valor de fila
    expect(puro).toMatch(/export const CAMPOS_EDITABLES/);    // y sigue siendo la lista, no una copia mueca
  });

  it("toda celda nutricional se valida por la rama numérica, no por la textil", () => {
    // Contraste conductual (ruling D-31.2): `CAMPOS_NUMERICOS` se DERIVA de `CELDA_NUTRICIONAL`, así que
    // comparar los dos conjuntos es tautológico y no puede fallar. Lo que decide la validación es
    // `NUMERICOS_PERCENT` + `energyKcalKgDm` dentro de `validarCelda`; una columna que salga de esa lista cae
    // en `TEXTILES`, se guarda como cadena y devuelve 500 por `numeric` en vez de 400 por campo.
    for (const campo of CELDA_NUTRICIONAL) {
      const ruido = validarEnvioMaestro({ [campo]: "ocho por ciento" }, null);
      expect(ruido.errores[campo], `${campo} acepta texto: cae en la rama textil del guard`).toBeDefined();
      const decimales = validarEnvioMaestro({
        [campo]: "88.567",
        fieldSources: { [CLAVE_DE_FUENTE[campo]]: "https://ejemplo.org/x" },
        sourceUrl: "https://ejemplo.org/x",
        compositionReviewedAt: "2026-12-26",
      }, null);
      expect(String(decimales.patch[campo]), `${campo}: se guardó con más de dos decimales`).toBe("88.57");
    }
  });
});
