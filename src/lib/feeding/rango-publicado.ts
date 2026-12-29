/**
 * Lectura de `published_range`: el valor externo que ya está escrito en la fila del maestro.
 *
 * Cada fila curada del maestro trae la frase de la fuente —`AMEn gallo 6,3-9,9 MJ/kg MS (SD 1,2, n=15)`— y en
 * `field_sources` el documento que respalda cada campo (feedipedia.org, feedtables.com/INRAE-CIRAD-AFZ). La
 * base lo guarda en 126 de 126 filas, pero el formulador solo mira las columnas numéricas: una fila cuya
 * energía está publicada en el texto y vacía en la columna se descartaba como «sin energía» mientras el número
 * estaba a la vista. Recuperarlo es buscar en la fuente, no promediar.
 *
 * Reglas de lectura, todas para no meter un número falso en la mezcla:
 * - Se toma el **punto medio** del intervalo publicado (o el valor único si la fuente publica uno solo) y se
 *   conserva la cláusula original: sin cláusula no hay cómo decir de dónde salió.
 * - Solo se aceptan las bases que el motor compara: `% MS`, `g/kg MS`, `MJ/kg MS`, `kcal/kg MS`, y `%` a secas
 *   para materia seca. Un nutriente publicado «tal cual» no se convierte —faltaria el %MS de la misma fuente—,
 *   así que se deja fuera.
 * - «Lis total» y «Met+Cys total» no son aminoácidos digestibles: usar el total inflaría la proteína aprovechable.
 * - «Ca 3,5-4 % de la dieta en postura → tope 10 %» es nivel de inclusión, no composición: se ignora.
 * - `0` es un dato afirmado (la sal declara energía 0) y `null` es ausencia: acá solo se llena ausencia.
 */
import { CLAVE_DE_FUENTE, ETIQUETAS } from "@/lib/feeding/feed-master-fields";

/** Columnas nutricionales del maestro que pueden venir publicadas en el rango. */
export type CampoPublicable = keyof typeof CLAVE_DE_FUENTE;

/** Valor rescatado del rango publicado, ya en la escala que usa el LP, con la frase y el documento. */
export interface ValorPublicado {
  campo: CampoPublicable;
  valor: number;
  /** Cláusula literal del `published_range` de donde salió el número. */
  frase: string;
  /** Documento que lo publicó: `field_sources[campo]`, y si no, `source_url` de la fila. */
  fuente: string;
}

interface Regla {
  campo: CampoPublicable;
  /** Reconoce la etiqueta del nutriente al inicio de la cláusula. */
  etiqueta: RegExp;
  /** Bases aceptadas: la unidad escrita después del número decide la conversión. */
  bases: ReadonlyArray<"pct" | "gkg" | "mjkj" | "kcal">;
  /**
   * Palabra que la cláusula tiene que traer para que el número signifique lo que el motor compara. Sin ella, un
   * aminoácido publicado como contenido total no es la fracción digestible.
   */
  requiere?: RegExp;
}

/**
 * `Ca` no puede confundirse con `cenizas` ni `P total` con `P disponible`, así que las reglas van ordenadas de
 * la etiqueta más específica a la más corta y se usa la primera que case.
 */
const REGLAS: readonly Regla[] = [
  { campo: "availablePhosphorusDmPct", etiqueta: /^p\s*disponible/i, bases: ["pct", "gkg"] },
  { campo: "totalPhosphorusDmPct", etiqueta: /^p\s*total/i, bases: ["pct", "gkg"] },
  { campo: "metCysDigDmPct", etiqueta: /^(met\+?\s*cys|metionina)/i, bases: ["pct", "gkg"], requiere: /aviar|sid|digestible/i },
  { campo: "lysineDigDmPct", etiqueta: /^(lis|lisina)\b/i, bases: ["pct", "gkg"], requiere: /aviar|sid|digestible/i },
  { campo: "dryMatterPct", etiqueta: /^ms\b/i, bases: ["pct"] },
  { campo: "crudeProteinDmPct", etiqueta: /^(pb|prote[ií]na bruta)\b/i, bases: ["pct"] },
  // Solo energía METABOLIZABLE. «energia bruta 17,4 MJ/kg MS» (IG-039, IG-049) es calor de combustión: ponerla
  // en la columna de EM hincha la energía de la mezcla y el LP diría «cierra» sobre un número falso.
  { campo: "energyKcalKgDm", etiqueta: /^(amen|ame|em|me)\b|^(energ[ií]a)\s+metab/i, bases: ["mjkj", "kcal"] },
  { campo: "calciumDmPct", etiqueta: /^ca(lcio)?\b/i, bases: ["pct", "gkg"] },
  { campo: "crudeFiberDmPct", etiqueta: /^(fibra bruta|fibra|fb)\b/i, bases: ["pct", "gkg"] },
  { campo: "fatDmPct", etiqueta: /^(grasa|ee)\b/i, bases: ["pct", "gkg"] },
];

const MJ_A_KCAL = 239.006;

/**
 * En estos textos la coma es el decimal y el punto separa miles (`3.300 kcal/kg MS`), así que el punto seguido
 * de tres cifras se quita y la coma se vuelve punto.
 */
const decimal = (texto: string): number => Number(texto.replace(/\.(?=\d{3}(?:\D|$))/g, "").replace(",", "."));

/** `85,1-94,3` o `1,9` → intervalo publicado. */
function leerIntervalo(clausula: string): { min: number; max: number; texto: string } | null {
  const m = clausula.match(/(\d+(?:[.,]\d+)?)\s*(?:-|–|—|~)\s*(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)/);
  if (!m) return null;
  if (m[1] !== undefined && m[2] !== undefined) {
    const min = decimal(m[1]);
    const max = decimal(m[2]);
    if (!Number.isFinite(min) || !Number.isFinite(max) || max < min) return null;
    return { min, max, texto: m[0] };
  }
  const solo = decimal(m[3]);
  if (!Number.isFinite(solo)) return null;
  return { min: solo, max: solo, texto: m[3] };
}

/** Base declarada después del número: `% MS`, `% tal cual`, `g/kg MS`, `MJ/kg MS`, `kcal/kg MS`. */
function leerBase(resto: string): { base: "pct" | "gkg" | "mjkj" | "kcal"; talCual: boolean } | null {
  const m = resto.match(/^\s*(%|g\s*\/\s*kg|MJ\s*\/\s*kg|kcal\s*\/\s*kg)/i);
  if (!m) return null;
  const despues = resto.slice(m[0].length).match(/^\s*(tal cual|MS|materia seca)/i);
  const unidad = m[1].toLowerCase();
  const base = unidad === "%" ? "pct" : unidad.startsWith("g") ? "gkg" : unidad.startsWith("mj") ? "mjkj" : "kcal";
  return { base, talCual: despues?.[1].toLowerCase() === "tal cual" };
}

/** Pasa el número publicado a la unidad del motor: `% MS` directo, `g/kg MS` entre 10, `MJ/kg` a kcal. */
function convertir(valor: number, base: string, campo: CampoPublicable): number | null {
  if (base === "pct") return valor;
  if (base === "gkg") return valor / 10;
  if (campo !== "energyKcalKgDm") return null;
  return base === "mjkj" ? valor * MJ_A_KCAL : valor;
}

/**
 * Lee el `published_range` y devuelve un valor por campo publicado. Texto entra, números salen: no escribe nada.
 */
export function parsearRangosPublicados(
  texto: string | null,
): Array<{ campo: CampoPublicable; valor: number; frase: string }> {
  if (!texto?.trim()) return [];
  const salida: Array<{ campo: CampoPublicable; valor: number; frase: string }> = [];
  const vistos = new Set<CampoPublicable>();

  for (const bruto of texto.split(/[;·\n]/)) {
    const clausula = bruto.trim();
    if (!clausula || /de la dieta|tope/i.test(clausula)) continue;
    const regla = REGLAS.find((r) => r.etiqueta.test(clausula));
    if (!regla || vistos.has(regla.campo)) continue;
    if (regla.requiere && !regla.requiere.test(clausula)) continue;

    const desde = clausula.replace(regla.etiqueta, "");
    const intervalo = leerIntervalo(desde);
    if (!intervalo) continue;
    const resto = desde.slice(desde.indexOf(intervalo.texto) + intervalo.texto.length);

    const unidad = leerBase(resto);
    if (!unidad || !regla.bases.includes(unidad.base)) continue;
    // Un nutriente en fresco no es un nutriente en materia seca; la conversión necesitaría el %MS de ESA fuente.
    if (unidad.talCual && regla.campo !== "dryMatterPct") continue;

    const valor = convertir((intervalo.min + intervalo.max) / 2, unidad.base, regla.campo);
    if (valor === null || !Number.isFinite(valor) || valor <= 0) continue;

    vistos.add(regla.campo);
    salida.push({ campo: regla.campo, valor, frase: clausula });
  }
  return salida;
}

/**
 * Documento que la fila cita para un campo: la clave propia de `field_sources` y, si el curador no la escribió,
 * la fuente general de la fila. Una sola regla porque la pantalla del formulador tiene que poder repetir el
 * mismo razonamiento sin abrir una segunda definición de «quién lo afirmó».
 */
export function fuenteDeCampo(
  origen: { fieldSources: Record<string, string> | null; sourceUrl: string | null },
  campo: CampoPublicable,
): string | null {
  return (origen.fieldSources?.[CLAVE_DE_FUENTE[campo]] ?? origen.sourceUrl)?.trim() || null;
}

/**
 * Valores que se pueden sacar del rango publicado para los campos que hoy no tienen número.
 *
 * `actuales` es el perfil que va al LP. Un campo con `0` está afirmado y NO se toca: la sal y la caliza declaran
 * energía y proteína cero en serio, y reemplazarlas por un rango de clase inventaría un alimento falso.
 */
export function rescatarDePublicado(
  origen: { publishedRange: string | null; fieldSources: Record<string, string> | null; sourceUrl: string | null },
  actuales: Partial<Record<CampoPublicable, number | null | undefined>>,
): ValorPublicado[] {
  const salida: ValorPublicado[] = [];
  for (const v of parsearRangosPublicados(origen.publishedRange)) {
    const actual = actuales[v.campo];
    if (actual !== null && actual !== undefined && Number.isFinite(actual)) continue;
    const fuente = fuenteDeCampo(origen, v.campo);
    if (!fuente) continue;                             // Sin documento citado no hay fuente que declarar.
    salida.push({ ...v, fuente });
  }
  return salida;
}

/** Nombre del campo tal como se le muestra al productor. */
export const etiquetaDeCampo = (campo: CampoPublicable): string => ETIQUETAS[campo];
