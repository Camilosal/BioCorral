/**
 * Formulador de raciones sobre el maestro de alimentos de la BD (sub-proyecto B).
 *
 * Qué es: un programador lineal —simplex de dos fases con regla de Bland— que resuelve la mezcla de **mínimo
 * costo** que cumple los rangos nutricionales de una etapa. Las variables son fracciones de kilogramo de
 * materia seca (`Σ x = 1`), porque todos los límites de `NUTRITION_STAGES` están declarados en base seca; el
 * costo entra por kilo de MS de cada ingrediente (`$/kg tal cual ÷ %MS`), que es como se compara de verdad un
 * maíz contra una pasta sojera.
 *
 * De dónde sale cada número: los requerimientos vienen de
 * `src/lib/configuration/stage-nutrition-references.json` (FEDNA / NRC / Hy-Line / Aviagen, citados campo por
 * campo en `src/lib/feeding/nutrition-validator.ts:28-37`), y los nutrientes de `feed_master_items`. Este
 * módulo no inventa ni un rango ni un límite de inclusión.
 *
 * Qué NO hace: no afirma lo que el maestro no tiene. Una métrica solo se restringe si **todos** los
 * ingredientes candidatos la traen registrada; si a alguno le falta, la métrica cae a `omitidas` con las filas
 * culpadas en vez de tratarse el hueco como cero — tratar null como cero es exactamente cómo una ración se
 * vende como «cumple fósforo» sin haberlo calculado nunca.
 */
import { isFreshFeedCategory } from "@/lib/feed-classification";

/** Fila del maestro ya convertida a lo que el LP necesita. `precioKgTalCual` sale de `feed_inventory.cost_per_unit`. */
export interface IngredienteFormulable {
  ig: string;
  nombre: string;
  categoria: string | null;
  materiaSecaPct: number;
  proteinaDmPct: number;
  energiaKcalKgDm: number;
  calcioDmPct: number;
  /** `null` = sin dato curado. No es cero: ver `restricciones` / `omitidas`. */
  fosforoDisponibleDmPct: number | null;
  fibraDmPct: number | null;
  lisinaDmPct: number | null;
  metCistinaDmPct: number | null;
  precioKgTalCual: number;
  /** Tope de uso (fracción de la MS). Sin tope documentado en el repo se deja a 1 y se reporta en `supuestos`. */
  maximoInclusionPct?: number;
}

/** Los rangos que el LP impone. Todo opcional: lo que la etapa no declara, no se restringe. */
export interface RangoEtapa {
  proteinaDmPctMin: number;
  proteinaDmPctMax?: number;
  energiaKcalKgDmMin: number;
  energiaKcalKgDmMax?: number;
  calcioDmPctMin: number;
  calcioDmPctMax?: number;
  fosforoDisponibleDmPctMin?: number;
  fibraDmPctMin?: number;
  fibraDmPctMax?: number;
  /** Proporción máxima EN FRESCO, en base tal cual — el mismo sentido que valida `nutrition-validator.ts:515`. */
  frescoMaxPct?: number;
}

export interface PerfilRacion {
  /** %MS de la dieta (1 / Σ x·100/ms), para convertir entre base seca y tal cual. */
  materiaSecaPct: number;
  proteinaDmPct: number;
  energiaKcalKgDm: number;
  calcioDmPct: number;
  /** `null` cuando algún ingrediente no tiene el dato: la suma no se puede afirmar. */
  fosforoDisponibleDmPct: number | null;
  fibraDmPct: number | null;
  lisinaDmPct: number | null;
  metCistinaDmPct: number | null;
  frescoPctTalCual: number;
  costoKgMateriaSeca: number;
  costoKgTalCual: number;
}

export interface LineaRacion {
  ig: string;
  nombre: string;
  categoria: string | null;
  /** kg de MS del ingrediente por kg de MS de dieta (×100 = % de la mezcla en seco). */
  fraccionMateriaSecaPct: number;
  /** kg tal cual necesarios para 1 kg de MS de dieta — lo que hay que echar almezclador. */
  kilosTalCualPorKgMateriaSeca: number;
  /** % de la mezcla en peso tal cual, el número que ve el granjero al pesar. */
  participacionTalCualPct: number;
  costoPorKilogramoMateriaSeca: number;
  proteinaDmPct: number;
  energiaKcalKgDm: number;
  calcioDmPct: number;
  fosforoDisponibleDmPct: number | null;
}

export type ResultadoFormulacion = {
  estado: "optimada" | "infeasible" | "sin_candidatos";
  lineas: LineaRacion[];
  perfil: PerfilRacion | null;
  /** Métricas que sí se restringieron, con su valor alcanzado: la auditoría de «cumple» se lee acá. */
  restricciones: Array<{ metrica: string; min: number | null; max: number | null; obtenido: number | null }>;
  /** Métricas declaradas por la etapa pero NO restringidas porque faltaba el dato en alguna fila. */
  omitidas: Array<{ metrica: string; filasSinDato: string[] }>;
  /** Filas que el maestro tiene pero no entraron al LP, con motivo legible. */
  excluidas: Array<{ ig: string; nombre: string; motivo: string }>;
  motivo: string | null;
  /** Reglas que el resultado asume y el usuario tiene derecho a leer. */
  supuestos: string[];
};

const EPS = 1e-9;

type Sentido = "le" | "ge" | "eq";
interface Fila { coefs: number[]; sentido: Sentido; limite: number }

/** Costo de una artificial en la fase 2, deliberadamente fuera de escala con cualquier $/kg de MS real. */
const GRAN_M = 1e9;

/**
 * Simplex de dos fases sobre `min cᵀx, x ≥ 0, A·x (sentido) b`, con regla de Bland para que una base degenerada
 * no cicloe. Columnas: `n` variables, `m` holguras/excesos y `m` artificiales, todas ubicadas por índice de
 * fila. Fijar la posición por fila es lo que evita reindexar las artificiales —el error clásico aquí es escribir
 * la holgura dentro de la columna de un ingrediente y destruir la restricción que se quería imponer.
 */
function simplex(objetivo: number[], filas: Fila[], maximoPivotes = 5000): number[] | null {
  const n = objetivo.length;
  const m = filas.length;
  const ancho = n + 2 * m;
  const tabla: number[][] = [];
  const base: number[] = [];
  const artificial: boolean[] = [];

  for (const f of filas) {
    let coefs = f.coefs;
    let limite = f.limite;
    let sentido = f.sentido;
    if (limite < 0) {
      // La fase 1 arranca con las artificiales en la base, y eso exige `b ≥ 0`: la fila se multiplica por −1
      // y el sentido se invierte. `x_i ≤ u` con u ≥ 0 nunca entra por acá.
      coefs = coefs.map((v) => -v);
      limite = -limite;
      sentido = sentido === "le" ? "ge" : sentido === "ge" ? "le" : "eq";
    }
    const i = tabla.length;
    const fila = new Array<number>(ancho + 1).fill(0);
    for (let j = 0; j < n; j += 1) fila[j] = coefs[j] ?? 0;
    artificial.push(sentido !== "le");
    if (sentido === "le") {
      fila[n + i] = 1;
      base.push(n + i);
    } else if (sentido === "ge") {
      fila[n + i] = -1;
      fila[n + m + i] = 1;
      base.push(n + m + i);
    } else {
      fila[n + m + i] = 1;
      base.push(n + m + i);
    }
    fila[ancho] = limite;
    tabla.push(fila);
  }

  const pivote = (costos: number[]): boolean => {
    for (let iter = 0; iter < maximoPivotes; iter += 1) {
      // Los costos reducidos (z_j − c_j) se recalculan completos en cada iteración en vez de mantenerse
      // incrementalmente: con decenas de columnas el costo es nulo y es la parte del simplex que se degrada en
      // silencio cuando algo se desalinea. Bland: se toma el PRIMER índice negativo.
      let entra = -1;
      for (let j = 0; j < ancho; j += 1) {
        let zj = 0;
        for (let r = 0; r < m; r += 1) zj += (costos[base[r] ?? -1] ?? 0) * (tabla[r]?.[j] ?? 0);
        // Mínimo: entra la columna cuyo costo reducido `c_j − z_j` es negativo, o sea `z_j − c_j > 0`. El signo
        // contrario es el criterio de máximo, y con él la fase 1 abandona en cuanto ve una holgura.
        if (zj - (costos[j] ?? 0) > EPS) { entra = j; break; }
      }
      if (entra < 0) return true;
      let sale = -1;
      let mejor = Infinity;
      for (let r = 0; r < m; r += 1) {
        const a = tabla[r]?.[entra] ?? 0;
        if (a <= EPS) continue;
        const cociente = (tabla[r]?.[ancho] ?? 0) / a;
        if (cociente < mejor - EPS || (cociente < mejor + EPS && sale >= 0 && (base[r] ?? 0) < (base[sale] ?? 0))) {
          if (cociente < mejor) mejor = cociente;
          sale = r;
        }
      }
      if (sale < 0) return false;
      const divisor = tabla[sale]?.[entra] ?? 1;
      const filaPivote = (tabla[sale] ?? []).map((v) => v / divisor);
      tabla[sale] = filaPivote;
      for (let r = 0; r < m; r += 1) {
        if (r === sale) continue;
        const factor = tabla[r]?.[entra] ?? 0;
        if (Math.abs(factor) < EPS) continue;
        tabla[r] = (tabla[r] ?? []).map((v, k) => v - factor * (filaPivote[k] ?? 0));
      }
      base[sale] = entra;
    }
    return false;
  };

  if (artificial.some(Boolean)) {
    const costosFase1 = new Array<number>(ancho).fill(0);
    for (let i = 0; i < m; i += 1) if (artificial[i]) costosFase1[n + m + i] = 1;
    if (!pivote(costosFase1)) return null;
    for (let i = 0; i < m; i += 1) {
      // Lo que hace infeasible el problema es una artificial que SIGUE en la base con valor > 0. Mirar solo el
      // lado derecho de la fila confunde el `1` de `Σ x = 1` —factible y ya cubierto por una variable real— con
      // una restricción insatisfecha, y entonces todo problema devuelve null.
      if (artificial[i] && base[i] === n + m + i && (tabla[i]?.[ancho] ?? 0) > 1e-7) return null;
    }
  }
  const costos = new Array<number>(ancho).fill(0);
  for (let j = 0; j < n; j += 1) costos[j] = objetivo[j] ?? 0;
  for (let i = 0; i < m; i += 1) if (artificial[i]) costos[n + m + i] = GRAN_M;
  if (!pivote(costos)) return null;
  const x = new Array<number>(n).fill(0);
  for (let r = 0; r < m; r += 1) {
    const col = base[r] ?? -1;
    if (col >= 0 && col < n) x[col] = tabla[r]?.[ancho] ?? 0;
    else if (col >= n + m && (tabla[r]?.[ancho] ?? 0) > 1e-7) return null;
  }
  return x;
}

/** `Σ a_i x_i` con los coeficientes de una métrica; `null` si alguna fila no tiene el dato. */
const coeficientes = (
  filas: IngredienteFormulable[],
  leer: (f: IngredienteFormulable) => number | null,
): number[] | null => {
  const out: number[] = [];
  for (const f of filas) {
    const v = leer(f);
    if (v === null || !Number.isFinite(v)) return null;
    out.push(v);
  }
  return out;
};

/**
 * Formulación de mínimo costo. `consumoDiarioGTalCual` (opcional) convierte el resultado a gramos por animal y
 * día; sin él la salida se queda en fracciones de mezcla, que es lo que el LP realmente resolvió.
 */
export function formularDieta(args: {
  ingredientes: IngredienteFormulable[];
  rangos: RangoEtapa;
  consumoDiarioGTalCual?: number;
}): ResultadoFormulacion & { gramosPorAnimal?: Array<{ ig: string; gramosTalCual: number }> } {
  const { ingredientes, rangos } = args;
  const supuestos: string[] = [];
  const excluidas: Array<{ ig: string; nombre: string; motivo: string }> = [];

  const candidatos = ingredientes.filter((f) => {
    if (!(f.materiaSecaPct > 0) || !Number.isFinite(f.precioKgTalCual) || f.precioKgTalCual <= 0) {
      excluidas.push({ ig: f.ig, nombre: f.nombre, motivo: "sin %MS o sin precio de bodega" });
      return false;
    }
    if (f.proteinaDmPct < 0 || f.energiaKcalKgDm < 0 || f.calcioDmPct < 0) {
      excluidas.push({ ig: f.ig, nombre: f.nombre, motivo: "nutriente base negativo" });
      return false;
    }
    return true;
  });
  if (candidatos.length === 0) {
    return {
      estado: "sin_candidatos", lineas: [], perfil: null, restricciones: [], omitidas: [], excluidas,
      motivo: "Ningún ingrediente del maestro tiene a la vez %MS, proteína, energía, calcio y precio.",
      supuestos,
    };
  }

  const n = candidatos.length;
  const precioKgMateriaSeca = candidatos.map((f) => (f.precioKgTalCual * 100) / f.materiaSecaPct);
  const filasLP: Fila[] = [];
  const omitidas: ResultadoFormulacion["omitidas"] = [];
  /** Lo que el LP realmente impuso, con su lectura ya resuelta. Se declara antes de resolver: un `infeasible`
   *  sin esta lista no dice qué restricción fue la que no se pudo cumplir. */
  const exigidas: Array<{ metrica: string; min: number | null; max: number | null; obtenido: () => number | null }> = [];

  // Σ x = 1 (fracciones de materia seca).
  filasLP.push({ coefs: new Array<number>(n).fill(1), sentido: "eq", limite: 1 });

  const agregar = (
    metrica: string,
    leer: (f: IngredienteFormulable) => number | null,
    min: number | undefined,
    max: number | undefined,
  ) => {
    if (min === undefined && max === undefined) return;
    const coefs = coeficientes(candidatos, leer);
    if (!coefs) {
      const culpadas = candidatos.filter((f) => {
        const v = leer(f);
        return v === null || !Number.isFinite(v);
      }).map((f) => f.ig);
      omitidas.push({ metrica, filasSinDato: culpadas });
      return;
    }
    if (min !== undefined) filasLP.push({ coefs: [...coefs], sentido: "ge", limite: min });
    if (max !== undefined) filasLP.push({ coefs: [...coefs], sentido: "le", limite: max });
    exigidas.push({ metrica, min: min ?? null, max: max ?? null, obtenido: () => sumaMetrica(leer) });
  };

  agregar("proteína", (f) => f.proteinaDmPct, rangos.proteinaDmPctMin, rangos.proteinaDmPctMax);
  agregar("energía", (f) => f.energiaKcalKgDm, rangos.energiaKcalKgDmMin, rangos.energiaKcalKgDmMax);
  agregar("calcio", (f) => f.calcioDmPct, rangos.calcioDmPctMin, rangos.calcioDmPctMax);
  agregar("fósforo disponible", (f) => f.fosforoDisponibleDmPct, rangos.fosforoDisponibleDmPctMin, undefined);
  agregar("fibra", (f) => f.fibraDmPct, rangos.fibraDmPctMin, rangos.fibraDmPctMax);

  if (rangos.frescoMaxPct !== undefined) {
    // En tal cual: kg fresco de cada fila por kg de MS de dieta es 100/%MS, así que la proporción fresca se
    // escribe Σ_fresco a·x ≤ p·Σ_todo a·x con a = 100/%MS. Lineal y fiel al validador de la plataforma.
    const pesos = candidatos.map((f) => 100 / f.materiaSecaPct);
    const coefs = pesos.map((a, i) => (isFreshFeedCategory(candidatos[i]!.categoria) ? a : 0) - (rangos.frescoMaxPct! / 100) * a);
    filasLP.push({ coefs, sentido: "le", limite: 0 });
    exigidas.push({ metrica: "fresco", min: null, max: rangos.frescoMaxPct, obtenido: () => frescoPctTalCual });
  }

  const conTope = candidatos.filter((f) => f.maximoInclusionPct !== undefined);
  if (conTope.length === 0) supuestos.push("Ningún ingrediente trae tope de uso registrado: el LP pudo usar hasta el 100 % de cualquiera.");
  candidatos.forEach((f, i) => {
    if (f.maximoInclusionPct === undefined) return;
    const coefs = new Array<number>(n).fill(0);
    coefs[i] = 1;
    filasLP.push({ coefs, sentido: "le", limite: f.maximoInclusionPct / 100 });
    exigidas.push({ metrica: `tope de ${f.ig}`, min: null, max: f.maximoInclusionPct, obtenido: () => (x?.[i] ?? 0) * 100 });
  });

  const x = simplex(precioKgMateriaSeca, filasLP);
  if (x === null) {
    return {
      estado: "infeasible", lineas: [], perfil: null, restricciones: [], omitidas, excluidas, motivo:
        `No existe combinación de las ${n} filas candidatas que cumpla a la vez: ` +
        `${exigidas.map((e) => e.metrica).join(", ") || "ninguna métrica"}.`,
      supuestos,
    };
  }

  /** kg tal cual de mezcla por cada kg de materia seca de dieta: 1 es lo que el LP equilibró. */
  const totalKgTalCual = candidatos.reduce((s, f, i) => s + (x[i] ?? 0) * (100 / f.materiaSecaPct), 0);
  const materiaSecaPct = totalKgTalCual > 0 ? 100 / totalKgTalCual : 0;
  const costoKgMateriaSeca = candidatos.reduce((s, f, i) => s + (x[i] ?? 0) * (precioKgMateriaSeca[i] ?? 0), 0);
  const kgFrescos = candidatos.reduce(
    (s, f, i) => s + (isFreshFeedCategory(f.categoria) ? (x[i] ?? 0) * (100 / f.materiaSecaPct) : 0), 0);
  const frescoPctTalCual = totalKgTalCual > 0 ? (kgFrescos / totalKgTalCual) * 100 : 0;

  /** Σ x·valor, o `null` si a alguna fila usada le falta el dato: la suma no se puede afirmar sobre un hueco. */
  const sumaMetrica = (leer: (f: IngredienteFormulable) => number | null): number | null => {
    let suma = 0;
    for (let i = 0; i < n; i += 1) {
      const v = leer(candidatos[i]!);
      if (v === null || !Number.isFinite(v)) return null;
      suma += (x[i] ?? 0) * v;
    }
    return suma;
  };

  const perfil: PerfilRacion = {
    materiaSecaPct,
    proteinaDmPct: sumaMetrica((f) => f.proteinaDmPct) ?? 0,
    energiaKcalKgDm: sumaMetrica((f) => f.energiaKcalKgDm) ?? 0,
    calcioDmPct: sumaMetrica((f) => f.calcioDmPct) ?? 0,
    fosforoDisponibleDmPct: sumaMetrica((f) => f.fosforoDisponibleDmPct),
    fibraDmPct: sumaMetrica((f) => f.fibraDmPct),
    lisinaDmPct: sumaMetrica((f) => f.lisinaDmPct),
    metCistinaDmPct: sumaMetrica((f) => f.metCistinaDmPct),
    frescoPctTalCual,
    costoKgMateriaSeca,
    costoKgTalCual: costoKgMateriaSeca * (materiaSecaPct / 100),
  };

  const restricciones = exigidas.map((e) => ({
    metrica: e.metrica, min: e.min, max: e.max, obtenido: e.obtenido(),
  }));

  const lineas: LineaRacion[] = candidatos
    .map((f, i) => ({
      ig: f.ig,
      nombre: f.nombre,
      categoria: f.categoria,
      fraccionMateriaSecaPct: (x[i] ?? 0) * 100,
      kilosTalCualPorKgMateriaSeca: (x[i] ?? 0) * (100 / f.materiaSecaPct),
      participacionTalCualPct: totalKgTalCual > 0 ? ((x[i] ?? 0) * (100 / f.materiaSecaPct)) / totalKgTalCual * 100 : 0,
      costoPorKilogramoMateriaSeca: (x[i] ?? 0) * (precioKgMateriaSeca[i] ?? 0),
      proteinaDmPct: f.proteinaDmPct,
      energiaKcalKgDm: f.energiaKcalKgDm,
      calcioDmPct: f.calcioDmPct,
      fosforoDisponibleDmPct: f.fosforoDisponibleDmPct,
    }))
    .filter((l) => l.fraccionMateriaSecaPct > 0.01)
    .sort((a, b) => b.fraccionMateriaSecaPct - a.fraccionMateriaSecaPct);

  // Gramos por animal: la participación en peso tal cual reparte el consumo declarado. No se multiplica por el
  // %MS dos veces —error que hace que la ración "coma" menos de lo que el ganadero va a echar al mezclador.
  const gramosPorAnimal = args.consumoDiarioGTalCual === undefined
    ? undefined
    : lineas.map((l) => ({ ig: l.ig, gramosTalCual: (l.participacionTalCualPct / 100) * args.consumoDiarioGTalCual! }));

  return { estado: "optimada", lineas, perfil, restricciones, omitidas, excluidas, motivo: null, supuestos, gramosPorAnimal };
}
