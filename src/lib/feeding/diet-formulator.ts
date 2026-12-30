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
 * Qué NO hace: no afirma lo que el maestro no tiene. El perfil de la ración se suma solo sobre las filas que
 * entraron al plato, y si a alguna de ellas le falta un nutriente, esa cifra del perfil queda en `null` —
 * tratar null como cero es exactamente cómo una ración se vende como «cumple fósforo» sin haberlo calculado
 * nunca. Lo que sí se restringe siempre es lo que la etapa exige, con dos reglas distintas según el sentido:
 * un **mínimo** se certifica contando los huecos en cero (cota pesimista: ningún nutriente es negativo), y una
 * fila a la le falta un nutriente que la etapa **topa** queda fuera del LP y se nombra en `excluidas`, porque
 * no se puede acotar por arriba lo que no se conoce. Omitir la restricción entera —como hacía este módulo—
 * era peor: medido en `gallinero_ci` con la etapa gallina_postura, una sola fila sin fibra bastaba para
 * devolver una ración de postura al 18,9 % de fibra contra el tope de 7,5 % que declara la propia etapa.
 */
import { isFreshFeedCategory } from "@/lib/feed-classification";
import {
  aplicarReglasDePool,
  MAXIMO_ALIMENTOS_POR_MEZCLA,
  type ConversionPresentacion,
  type FilaRetirada,
  type Imputacion,
  type ReglaDeRetiro,
} from "@/lib/feeding/pool-raciones";

/** Fila del maestro ya convertida a lo que el LP necesita. `precioKgTalCual` sale de `feed_inventory.cost_per_unit`. */
export interface IngredienteFormulable {
  /** Clave con la que el LP nombra la fila: `feed_inventory.id` en la despensa, `IG-###` en el catálogo. */
  ig: string;
  nombre: string;
  /** Clase del catálogo de esa fila, o `null` si el productor registra un producto sin clase. Solo etiqueta. */
  clase?: string | null;
  categoria: string | null;
  materiaSecaPct: number;
  proteinaDmPct: number;
  energiaKcalKgDm: number;
  calcioDmPct: number;
  /** `null` = sin dato curado. No es cero: ver `restricciones` y el bloque «Qué NO hace» del módulo. */
  fosforoDisponibleDmPct: number | null;
  fibraDmPct: number | null;
  lisinaDmPct: number | null;
  metCistinaDmPct: number | null;
  precioKgTalCual: number;
  /** Tope de uso (% de la MS). El maestro lo trae curado en todas sus filas alimento desde `drizzle/0072`; una
   *  fila sin tope es propia de la finca: se deja a 1 y se reporta en `supuestos`. */
  maximoInclusionPct?: number;
  /**
   * Números que la fila no traía en columna y se sacaron de un rango publicado, con el documento que los
   * publicó. Viajan junto al ingrediente para que la pantalla pueda decir de dónde salió cada cifra en vez de
   * presentarlos como datos de la finca. Vacío = todos los números ya estaban en la fila.
   */
  valoresDeFuente?: Array<{ campo: string; valor: number; fuente: string }>;
  /**
   * Alimento padre (`base_label` + `fraction` del maestro). Dos presentaciones del mismo alimento comparten
   * clave, y esa es la unidad que cuenta la regla de no repetir ingrediente en dos formas
   * (`src/lib/feeding/pool-raciones.ts`). `null` = la app no recibió la etiqueta.
   */
  familia?: string | null;
  /** `state` del maestro (`fresco`, `deshidratado`, `molido`…). `null` = sin curar o ficha propia de la finca. */
  estado?: string | null;
  /** Etapas que cubre este balanceado (`stage_keys_json`, `drizzle/0082`). `null` = no es un concentrado curado. */
  etapasCubiertas?: readonly string[] | null;
  /**
   * Si la comida la produce esta granja o hay que comprarla. Es el ORIGEN, no la presentación: el maíz sembrado en
   * el lote es de la finca aunque entre seco, y la hierba comprada al vecino no lo es aunque llegue fresca.
   *
   * Lo resuelve `prepararCandidatos` (la marca del productor; si no marcó, la fila de `feed_inventory`; si tampoco,
   * la categoría) y acá es vinculante: de esta bandera dependen el tope de la finca, el reparto del costo y la
   * etiqueta «de tu finca». `isFreshFeedCategory` responde otra pregunta —cuánta agua trae el bocado— y no la
   * sustituye: confundiéndolas, un productor que cría maíz veía su grano contado como comprado.
   */
  deLaFinca?: boolean;
  /**
   * La fila es un saco registrado en la despensa de la granja (`feed_inventory`), o sea: alimento que físicamente
   * ya está ahí. Es OTRO eje que `deLaFinca` —un costal comprado también está en bodega y un grano propio puede no
   * estar registrado— y es el que resuelve el desempate entre dos presentaciones del mismo alimento: se sirve lo
   * que hay, no lo que el catálogo deduce.
   */
  enBodega?: boolean;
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
  /**
   * Proporción máxima DE FRESCO, en base tal cual — el mismo sentido que valida `nutrition-validator.ts:515`. Es
   * una regla biológica (el comedero no cabe de agua y fibra) y la pone la etapa: no es el tope de lo que crías.
   */
  frescoMaxPct?: number;
  /**
   * Proporción máxima que puede salir de la finca, en base tal cual, sobre las filas marcadas como producidas acá
   * —secas o frescas, `deLaFinca`—. Lo escribe el productor; si falta, lo que se cría no se limita.
   */
  fincaMaxPct?: number;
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
  /**
   * % del peso tal cual que sale de filas producidas en la finca (`deLaFinca`), secas o frescas. No es
   * `frescoPctTalCual`: un kilo de hoja es sobre todo agua y un saco de maíz del lote no es fresco, y las dos
   * preguntas —cuánto peso y de dónde— las hace la tarjeta de origen por separado.
   */
  fincaPctTalCual: number;
  /**
   * Fracción del costo de la mezcla que aportan las filas de la finca (`deLaFinca`), sobre 1. Sale del mismo
   * numerador y denominador que `costoKgMateriaSeca`, así que las dos cifras de la tarjeta «de la finca /
   * comprado» suman exactamente el costo que se muestra arriba. No es `fincaPctTalCual`: un kilo de hoja tiene
   * mucha agua y poco alimento, y pesa distinto en la báscula que en la plata.
   */
  cuotaFincaCosto: number;
  costoKgMateriaSeca: number;
  costoKgTalCual: number;
}

export interface LineaRacion {
  ig: string;
  nombre: string;
  /** Clase del catálogo de la fila (`IG-###`) o `null`: se muestra al lado del nombre, nunca decide el cálculo. */
  clase: string | null;
  categoria: string | null;
  /**
   * Lo que afirmó el motor sobre el origen de esta fila, con la misma resolución que usó para el tope de la finca
   * y el reparto del costo. Viaja porque ninguna pantalla debe volver a deducirlo de la categoría: hacerlo era
   * exactamente el fallo que hacía ver el maíz del lote como comprado.
   */
  deLaFinca: boolean;
  /** kg de MS del ingrediente por kg de MS de dieta (×100 = % de la mezcla en seco). */
  fraccionMateriaSecaPct: number;
  /** kg tal cual necesarios para 1 kg de MS de dieta — lo que hay que echar al mezclador. */
  kilosTalCualPorKgMateriaSeca: number;
  /** %MS de la fila: la única forma de decir cuántos de los gramos pesados son agua. */
  materiaSecaPct: number;
  /** % de la mezcla en peso tal cual, el número que ve el granjero al pesar. */
  participacionTalCualPct: number;
  costoPorKilogramoMateriaSeca: number;
  /**
   * Precio por kilo tal cual con el que esta fila entró al objetivo del LP: el de la bodega si el saco lo tiene,
   * si no el que el productor escribió para este alimento, si no el de finca o el de referencia. Viaja porque sin
   * él la pantalla no puede decir «este alimento se te tasó a $X» y mostrar el precio editable con otro número.
   */
  precioKgTalCual: number;
  proteinaDmPct: number;
  energiaKcalKgDm: number;
  calcioDmPct: number;
  fosforoDisponibleDmPct: number | null;
}

export type ResultadoFormulacion = {
  estado: "optimada" | "infeasible" | "sin_candidatos";
  lineas: LineaRacion[];
  perfil: PerfilRacion | null;
  /** Métricas que sí se restringieron, con su valor alcanzado: la auditoría de «cumple» se lee acá. Cuando la
   *  etapa solo exige mínimo y alguna fila del plato no tiene el dato, `obtenido` es la **cota pesimista**
   *  (huecos contados en 0), no el valor de la ración — ese vive en `perfil` y puede ser `null`. */
  restricciones: Array<{ metrica: string; min: number | null; max: number | null; obtenido: number | null }>;
  /** Filas candidatas que no llegaron al plato, con motivo legible. `ig` es la clave de fila; `clase`, el código
   *  visible. `regla` solo la traen las que apartó `pool-raciones.ts`; el solver deja el campo vacío. */
  excluidas: Array<{ ig: string; nombre: string; clase: string | null; motivo: string; regla?: ReglaDeRetiro }>;
  motivo: string | null;
  /** Reglas que el resultado asume y el usuario tiene derecho a leer. */
  supuestos: string[];
  /**
   * Equivalencias entre presentaciones del mismo alimento (`pool-raciones.ts`): cuántos kilos verdes aportan
   * la misma materia seca que el renglón que entró. Solo la pone `formularDieta`, no el solver crudo.
   */
  conversiones?: ConversionPresentacion[];
  /** Valores estimados desde la hermana de familia, con la fila que prestó el número. */
  estimados?: Imputacion[];
};

const EPS = 1e-9;

/**
 * Inclusión mínima (fracción de la MS) para que una fila cuente como parte de la mezcla: es el 0,01 % con el
 * que `lineas` se lista, y el mismo corte decide qué filas aportan al perfil. Una fila por debajo puede tener
 * un nutriente sin registrar sin que eso borre el perfil de una ración donde no entró.
 */
const UMBRAL_FILA = 1e-4;

/** Hueco del maestro: `null` o un valor no finito. No es cero — ver el bloque «Qué NO hace» del módulo. */
const esHueco = (v: number | null): boolean => v === null || !Number.isFinite(v);

/**
 * Nombre legible de una fila para el texto que lee una persona: la clase del catálogo si la tiene, si no el
 * nombre que el productor le puso a su saco. `ig` es la clave con la que el LP nombra la fila —un
 * `feed_inventory.id` cuando viene de la despensa— y un uuid en una frase de pantalla no le sirve a nadie.
 */
const etiquetaDe = (f: IngredienteFormulable): string => f.clase ?? f.nombre;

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

/**
 * Por qué no hubo mezcla. Un `infeasible` que solo enumera las exigencias no dice qué curar, así que se
 * responde primero lo que no necesita resolver nada: una combinación convexa jamás puede quedar por encima
 * del mejor candidato en un mínimo, ni por debajo del peor en un máximo. Si una exigencia falla aislada, ese
 * es el cuello de botella y se nombra con la fila que manda (medido en `gallinero_ci`: la etapa de cuy
 * exigía 0,8 % de calcio y ninguna de sus 16 filas candidatas pasaba de 0,44 % — IG-029).
 */
function motivoDeInviabilidad(
  n: number,
  metricas: Array<{
    metrica: string; unidad: string;
    leer: (f: IngredienteFormulable) => number | null;
    min: number | undefined; max: number | undefined;
  }>,
  candidatos: IngredienteFormulable[],
): string {
  const exigidas = metricas.filter((m) => m.min !== undefined || m.max !== undefined);
  const base = `No existe combinación de las ${n} filas candidatas que cumpla a la vez: ` +
    `${exigidas.map((m) => m.metrica).join(", ")}.`;
  const cuellos: string[] = [];
  for (const m of exigidas) {
    const leer = (f: IngredienteFormulable) => (esHueco(m.leer(f)) ? 0 : (m.leer(f) as number));
    const dona = (v: number) => {
      const f = candidatos.find((c) => leer(c) === v);
      return f ? etiquetaDe(f) : "—";
    };
    const mejor = Math.max(...candidatos.map(leer));
    const peor = Math.min(...candidatos.map(leer));
    if (m.min !== undefined && mejor < m.min) {
      cuellos.push(`${m.metrica}: la fila que más aporta llega a ${Number(mejor.toFixed(3))} ${m.unidad} ` +
        `(${dona(mejor)}) y la etapa exige ${m.min}`);
    }
    if (m.max !== undefined && peor > m.max) {
      cuellos.push(`${m.metrica}: la fila que menos aporta está en ${Number(peor.toFixed(3))} ${m.unidad} ` +
        `(${dona(peor)}) y la etapa lo topa a ${m.max}`);
    }
  }
  if (cuellos.length === 0) {
    return `${base} Cada exigencia se cumple por separado; el conflicto es entre varias a la vez.`;
  }
  return `${base} Cuello de botella verificable fila por fila: ${cuellos.join("; ")}.`;
}

/**
 * Formulación de mínimo costo sobre el pool ya depurado, con las reglas de logística de plato aplicadas antes
 * de resolver (`src/lib/feeding/pool-raciones.ts`) y con la mezcla cerrada a `maximoAlimentos` renglones.
 *
 * `consumoDiarioGTalCual` (opcional) convierte el resultado a gramos por animal y día; sin él la salida se
 * queda en fracciones de mezcla, que es lo que el LP realmente resolvió.
 *
 * El orden no es cosmético: estimar, colapsar presentaciones y elegir balanceado tienen que pasar **antes** de
 * que el LP descarte filas por huecos topados —si no, la fila fresca de un alimento cuyo dato solo publicaba su
 * hermana seca se va del pool sin oportunidad de entrar—, y por eso tampoco se puede dejar que cada superficie
 * (calculadora pública, formulador de la finca) arme su propio pool.
 */
export function formularDieta(args: {
  ingredientes: IngredienteFormulable[];
  rangos: RangoEtapa;
  consumoDiarioGTalCual?: number;
  /** Filas que el productor ya da a sus animales: entran con piso de inclusión visible, no solo como opción. */
  forzados?: ReadonlySet<string>;
  /** `stageKey` de la etapa formulada; sin ella la regla de un solo balanceado no puede decidir. */
  etapa?: string | null;
  /** Tope de renglones de la mezcla. `0` o `undefined` = el declarado por el productor (10). */
  maximoAlimentos?: number;
}): ResultadoFormulacion & { gramosPorAnimal?: Array<{ ig: string; gramosTalCual: number }> } {
  const pool = aplicarReglasDePool(args.ingredientes, { etapa: args.etapa, forzados: args.forzados });
  /**
   * El balanceado que la regla de etapa eligió entra con el mismo piso de inclusión que lo que el productor
   * marcó: «uno solo, el que toca» no se cumple si el optimador lo deja fuera porque un grano de la finca sale
   * más barato por kilo de materia seca. Es un piso, no una cuota —cuánto más lleva lo decide el costo— y por
   * eso mismo la fila queda protegida de la poda al tope de renglones.
   */
  const forzadas = pool.concentrado === null || args.forzados?.has(pool.concentrado)
    ? args.forzados
    : new Set([...(args.forzados ?? []), pool.concentrado]);
  const tope = args.maximoAlimentos ?? MAXIMO_ALIMENTOS_POR_MEZCLA;
  const resultado = cerrarMezclaAlTope({ ...args, ingredientes: pool.ingredientes, forzados: forzadas }, tope);

  // Las filas que las reglas apartaron nunca llegaron al LP, así que el solver no las puede nombrar: se
  // declaran acá para que «no todo lo que agregaste pudo entrar» diga la verdad con su remedio.
  resultado.excluidas.unshift(...pool.retiradas);
  resultado.supuestos.unshift(...pool.supuestos);
  /**
   * El piso de inclusión fuerza la fila dentro del LP, pero solo si el LP la aceptó como candidata: a una bolsa
   * le puede faltar un nutriente que su etapa topa y `prepararCandidatos` la descarta antes de resolver. La
   * regla de arriba ya afirmó que ese balanceado «entra», así que la nota se corrige con el motivo que el propio
   * solver dio; dejarla pasar sería prometer un renglón que nadie va a pesar en el corral.
   */
  if (resultado.estado === "optimada" && pool.concentrado !== null
    && !resultado.lineas.some((l) => l.ig === pool.concentrado)) {
    const nombre = pool.ingredientes.find((f) => f.ig === pool.concentrado)?.nombre ?? pool.concentrado;
    const motivo = resultado.excluidas.find((e) => e.ig === pool.concentrado)?.motivo ?? "no quedó en el plato";
    resultado.supuestos.unshift(
      `«${nombre}» es el balanceado que le toca a «${args.etapa}», pero no pudo entrar: ${motivo}. Curar ese dato `
      + `en el maestro o marcar en tu lista la bolsa que sí usas es lo que lo devuelve a la mezcla.`,
    );
  }
  resultado.conversiones = pool.conversiones;
  resultado.estimados = pool.imputaciones;
  return resultado;
}

/**
 * Resuelve y, si la mezcla sale con más renglones que el tope, saca el de menor aporte y vuelve a resolver
 * (eliminación inversa). Un LP no puede expresar «como mucho N variables»: la única forma honesta de llegar a
 * N es quitar filas y comprobar que la ración sigue cerrando.
 *
 * Dos cosas no se tocan: las filas que el productor marcó («todos entran» — quitarlas desobedecería el dato
 * que él digitó, no un capricho del motor) y las que ya se probaron y **no se pudieron** quitar, porque al
 * sacarlas la etapa dejó de cerrarse. Esas entran a `intocables` igual que las forzadas: el bucle avanza de
 * renglón en renglón y termina porque cada iteración crece el conjunto, no porque cuente puntos.
 */
function cerrarMezclaAlTope(
  args: Parameters<typeof resolverMezcla>[0],
  tope: number,
): ResultadoFormulacion & { gramosPorAnimal?: Array<{ ig: string; gramosTalCual: number }> } {
  const intocables = new Set<string>(args.forzados ?? []);
  let ingredientes = args.ingredientes;
  let resultado = resolverMezcla({ ...args, ingredientes });
  if (!(tope > 0)) return resultado;

  const salieron: FilaRetirada[] = [];
  for (let iter = 0; iter < 40; iter += 1) {
    if (resultado.estado !== "optimada" || resultado.lineas.length <= tope) break;
    const victima = resultado.lineas
      .filter((l) => !intocables.has(l.ig))
      .sort((a, b) => a.fraccionMateriaSecaPct - b.fraccionMateriaSecaPct
        || a.ig.localeCompare(b.ig, "es"))[0];
    if (!victima) break;
    intocables.add(victima.ig);

    const intento = ingredientes.filter((f) => f.ig !== victima.ig);
    const prueba = resolverMezcla({ ...args, ingredientes: intento });
    if (prueba.estado !== "optimada") continue; // sin esa fila la etapa no cierra: no era descartable

    salieron.push({
      ig: victima.ig,
      nombre: victima.nombre,
      clase: victima.clase,
      regla: "tope",
      motivo: `la mezcla se cerró a ${tope} alimentos y este era el de menor aporte `
        + `(${victima.fraccionMateriaSecaPct.toFixed(1)} % de la materia seca): con lo que queda la ración sigue cumpliendo`,
    });
    ingredientes = intento;
    resultado = prueba;
  }

  // Las filas que el bucle sacó ya no están en el plato, se reporten como cierre o no: omitirlas sería decir
  // que nunca estuvieron. Lo que solo se afirma cuando la mezcla sí llegó al tope es que «cerró».
  resultado.excluidas.push(...salieron);
  const plural = (n: number) => `${n} alimento${n === 1 ? "" : "s"}`;
  if (salieron.length > 0 && resultado.lineas.length <= tope) {
    resultado.supuestos.push(
      `Mezcla cerrada a ${plural(tope)} (regla de preparación, no nutricional): salieron `
      + `${salieron.map((s) => s.nombre).join(", ")}. Si uno de esos es lo que tienes, quita otro de tu lista y`
      + ` vuelve a calcular.`,
    );
  }
  if (resultado.estado === "optimada" && resultado.lineas.length > tope) {
    resultado.supuestos.push(
      `La mezcla quedó en ${resultado.lineas.length} renglones —por encima del tope de ${plural(tope)}— porque los`
      + ` que sobran no se pueden quitar: son los que marcaste como obligados, o porque al quitarlos rompe un`
      + ` rango de la etapa.${salieron.length > 0 ? ` Ya se sacaron ${salieron.map((s) => s.nombre).join(", ")}.` : ""}`,
    );
  }
  return resultado;
}

/**
 * Formulación de mínimo costo. `consumoDiarioGTalCual` (opcional) convierte el resultado a gramos por animal y
 * día; sin él la salida se queda en fracciones de mezcla, que es lo que el LP realmente resolvió.
 */
function resolverMezcla(args: {
  ingredientes: IngredienteFormulable[];
  rangos: RangoEtapa;
  consumoDiarioGTalCual?: number;
  /** Filas que el productor ya da a sus animales: entran con piso de inclusión visible, no solo como opción. */
  forzados?: ReadonlySet<string>;
}): ResultadoFormulacion & { gramosPorAnimal?: Array<{ ig: string; gramosTalCual: number }> } {
  const { ingredientes, rangos } = args;
  const supuestos: string[] = [];
  const excluidas: Array<{ ig: string; nombre: string; clase: string | null; motivo: string }> = [];

  const candidatosBase = ingredientes.filter((f) => {
    if (!(f.materiaSecaPct > 0) || !Number.isFinite(f.precioKgTalCual) || f.precioKgTalCual <= 0) {
      excluidas.push({ ig: f.ig, nombre: f.nombre, clase: f.clase ?? null, motivo: "sin %MS o sin precio de bodega" });
      return false;
    }
    if (f.proteinaDmPct < 0 || f.energiaKcalKgDm < 0 || f.calcioDmPct < 0) {
      excluidas.push({ ig: f.ig, nombre: f.nombre, clase: f.clase ?? null, motivo: "nutriente base negativo" });
      return false;
    }
    return true;
  });
  if (candidatosBase.length === 0) {
    return {
      estado: "sin_candidatos", lineas: [], perfil: null, restricciones: [], excluidas,
      motivo: "Ningún ingrediente tiene a la vez %MS, proteína, energía, calcio y precio: sin precio de"
        + " bodega registrado, o sin un precio de referencia declarado, no hay mezcla que calcular.",
      supuestos,
    };
  }

  /** Las métricas que la etapa declara, con su sentido y su unidad. Un `max` convierte un hueco en exclusión
   *  de la fila; un `min` lo convierte en cero declarado en `supuestos`. Ver «Qué NO hace» del módulo. */
  const metricas: Array<{
    metrica: string;
    unidad: string;
    leer: (f: IngredienteFormulable) => number | null;
    min: number | undefined;
    max: number | undefined;
  }> = [
    { metrica: "proteína", unidad: "% MS", leer: (f) => f.proteinaDmPct, min: rangos.proteinaDmPctMin, max: rangos.proteinaDmPctMax },
    { metrica: "energía", unidad: "kcal/kg MS", leer: (f) => f.energiaKcalKgDm, min: rangos.energiaKcalKgDmMin, max: rangos.energiaKcalKgDmMax },
    { metrica: "calcio", unidad: "% MS", leer: (f) => f.calcioDmPct, min: rangos.calcioDmPctMin, max: rangos.calcioDmPctMax },
    { metrica: "fósforo disponible", unidad: "% MS", leer: (f) => f.fosforoDisponibleDmPct, min: rangos.fosforoDisponibleDmPctMin, max: undefined },
    { metrica: "fibra", unidad: "% MS", leer: (f) => f.fibraDmPct, min: rangos.fibraDmPctMin, max: rangos.fibraDmPctMax },
  ];

  // Una fila puede carecer de varias métricas topadas a la vez; se nombran todas en el motivo.
  const topesSinDato = new Map<string, string[]>();
  for (const f of candidatosBase) {
    const faltan = metricas.filter((m) => m.max !== undefined && esHueco(m.leer(f))).map((m) => m.metrica);
    if (faltan.length > 0) topesSinDato.set(f.ig, faltan);
  }
  candidatosBase.forEach((f) => {
    const faltan = topesSinDato.get(f.ig);
    if (!faltan) return;
    excluidas.push({
      ig: f.ig, nombre: f.nombre, clase: f.clase ?? null,
      motivo: `sin ${faltan.join(" y ")} registrado, y la etapa le impone tope: no se puede acotar lo que no se conoce`,
    });
  });
  const candidatos = candidatosBase.filter((f) => !topesSinDato.has(f.ig));
  if (candidatos.length === 0) {
    return {
      estado: "sin_candidatos", lineas: [], perfil: null, restricciones: [], excluidas, motivo:
        `Las ${candidatosBase.length} filas candidatas carecen de algún nutriente que la etapa topa ` +
        `${[...new Set([...topesSinDato.values()].flat())].join(", ")}. Curar ese dato las devuelve a la mezcla.`,
      supuestos,
    };
  }

  const n = candidatos.length;
  const precioKgMateriaSeca = candidatos.map((f) => (f.precioKgTalCual * 100) / f.materiaSecaPct);
  const filasLP: Fila[] = [];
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
    const coefs = candidatos.map((f) => (esHueco(leer(f)) ? 0 : (leer(f) as number)));
    if (min !== undefined) filasLP.push({ coefs, sentido: "ge", limite: min });
    if (max !== undefined) filasLP.push({ coefs: [...coefs], sentido: "le", limite: max });
    if (min !== undefined && max === undefined) {
      const sinDato = candidatos.filter((f) => esHueco(leer(f)));
      if (sinDato.length > 0) {
        const cortos = sinDato.slice(0, 4).map(etiquetaDe).join(", ") + (sinDato.length > 4 ? "…" : "");
        supuestos.push(
          `${metrica}: ${sinDato.length} fila(s) sin el dato siguieron en la lista y se contaron en 0 para el ` +
          `mínimo (${cortos}). El «cumple» es cota pesimista —la ración real aporta igual o más—, pero el valor ` +
          `del perfil queda sin afirmar mientras esa fila entre al plato.`,
        );
      }
    }
    exigidas.push({ metrica, min: min ?? null, max: max ?? null, obtenido: () => sumaCertificada(leer) });
  };

  for (const m of metricas) agregar(m.metrica, m.leer, m.min, m.max);

  /** kg tal cual de cada fila por cada kg de MS de dieta: `a = 100/%MS`. Es el peso con que se mide el plato. */
  const pesosTalCual = candidatos.map((f) => 100 / f.materiaSecaPct);

  /**
   * Cota de participación en peso tal cual sobre un subconjunto de filas. La proporción se escribe
   * Σ_S a·x ≤ p·Σ_todo a·x con a = 100/%MS, así sigue siendo lineal y fiel a lo que valida la plataforma.
   *
   * Dos subconjuntos distintos, porque son dos preguntas distintas: `fresco` es cuánto agua trae el plato (la
   * limita la etapa) y `finca` es cuánto sale de lo que se cría acá (lo limita el productor, y cuenta el grano
   * seco del lote igual que la hoja).
   */
  const cotaTalCual = (
    metrica: string,
    pertenece: (f: IngredienteFormulable) => boolean,
    maxPct: number,
    obtenido: () => number,
  ) => {
    const coefs = candidatos.map((f, i) => ((pertenece(f) ? 1 : 0) - maxPct / 100) * pesosTalCual[i]!);
    filasLP.push({ coefs, sentido: "le", limite: 0 });
    exigidas.push({ metrica, min: null, max: maxPct, obtenido });
  };

  if (rangos.frescoMaxPct !== undefined) {
    cotaTalCual("fresco", (f) => isFreshFeedCategory(f.categoria), rangos.frescoMaxPct, () => frescoPctTalCual);
  }
  if (rangos.fincaMaxPct !== undefined) {
    cotaTalCual("finca", (f) => f.deLaFinca === true, rangos.fincaMaxPct, () => fincaPctTalCual);
  }

  // Cada tope entra al LP, incluso el de 100: la restricción es la cota de la fila y una curaduría futura
  // puede bajarla sin tocar el formulador. Al reporte solo van los topes que acotan algo —un tope de 100 es
  // redundante con Σx = 1 y, con el maestro de `drizzle/0072`, llenaría la tabla de restricciones del
  // formulador con 40 filas vacías en lugar de mostrar los rangos de la etapa.
  const sinTope = candidatos.filter((f) => f.maximoInclusionPct === undefined);
  if (sinTope.length > 0) {
    const cortos = sinTope.slice(0, 4).map(etiquetaDe).join(", ") + (sinTope.length > 4 ? "…" : "");
    supuestos.push(
      `${sinTope.length} fila(s) sin tope de uso curado (${cortos}): el LP las pudo llevar hasta el 100 % de ` +
      `la MS. El maestro trae tope en todas sus filas alimento desde drizzle/0072, así que una fila sin tope ` +
      `es una fila propia de esta finca o una condición de proceso, no un descuido de la fórmula.`,
    );
  }
  candidatos.forEach((f, i) => {
    if (f.maximoInclusionPct === undefined) return;
    const coefs = new Array<number>(n).fill(0);
    coefs[i] = 1;
    filasLP.push({ coefs, sentido: "le", limite: f.maximoInclusionPct / 100 });
    if (f.maximoInclusionPct >= 100) return;
    exigidas.push({ metrica: `tope de ${etiquetaDe(f)}`, min: null, max: f.maximoInclusionPct, obtenido: () => (x?.[i] ?? 0) * 100 });
  });

  // Piso de lo forzado («Todos entran»): la fila entra con al menos `piso` del peso tal cual y el catálogo la
  // rodea al mínimo costo. En tal cual, share_i ≥ p ⇔ Σ_j (p·a_j − [j==i]·a_i)·x_j ≤ 0 con a = 100/%MS — el
  // signo invertido escribiría share_i ≤ p. El 0.9·tope evita que el piso choque con el tope en %MS de la fila.
  for (const igForzada of args.forzados ?? []) {
    const i = candidatos.findIndex((f) => f.ig === igForzada);
    if (i < 0) continue;
    const f = candidatos[i]!;
    const piso = Math.min(0.05, ((f.maximoInclusionPct ?? 100) / 100) * 0.9);
    const pesos = candidatos.map((c) => 100 / c.materiaSecaPct);
    filasLP.push({ coefs: pesos.map((a, j) => piso * a - (j === i ? a : 0)), sentido: "le", limite: 0 });
  }

  const x = simplex(precioKgMateriaSeca, filasLP);
  if (x === null) {
    /**
     * Las filas que llegaron hasta el solver tampoco están en el plato, y un `infeasible` que solo nombra a las
     * que se descartaron antes deja candidatas sin dueño: el panel promete «todo lo que agregaste está en la
     * mezcla o explicado», así que las que el LP no pudo usar se nombran con la verdad de su exclusión.
     */
    for (const f of candidatos) {
      excluidas.push({
        ig: f.ig, nombre: f.nombre, clase: f.clase ?? null,
        motivo: "llegó al optimizador y la etapa no cerró con él: ninguna combinación de estas filas cumple los "
          + "rangos a la vez",
      });
    }
    return {
      estado: "infeasible", lineas: [], perfil: null, restricciones: [], excluidas,
      motivo: motivoDeInviabilidad(n, metricas, candidatos),
      supuestos,
    };
  }

  /** kg tal cual de mezcla por cada kg de materia seca de dieta: 1 es lo que el LP equilibró. */
  const totalKgTalCual = candidatos.reduce((s, f, i) => s + (x[i] ?? 0) * (100 / f.materiaSecaPct), 0);
  const materiaSecaPct = totalKgTalCual > 0 ? 100 / totalKgTalCual : 0;
  const costoKgMateriaSeca = candidatos.reduce((s, f, i) => s + (x[i] ?? 0) * (precioKgMateriaSeca[i] ?? 0), 0);
  // El dinero se reparte por ORIGEN, no por presentación: lo que decide si criar paga es cuánto de la plata se
  // queda en la finca, y el maíz del lote cuenta aunque llegue seco.
  const costoDeFincaKgMateriaSeca = candidatos.reduce(
    (s, f, i) => s + (f.deLaFinca === true ? (x[i] ?? 0) * (precioKgMateriaSeca[i] ?? 0) : 0), 0);
  const kgFrescos = candidatos.reduce(
    (s, f, i) => s + (isFreshFeedCategory(f.categoria) ? (x[i] ?? 0) * pesosTalCual[i]! : 0), 0);
  const kgDeFinca = candidatos.reduce(
    (s, f, i) => s + (f.deLaFinca === true ? (x[i] ?? 0) * pesosTalCual[i]! : 0), 0);
  const frescoPctTalCual = totalKgTalCual > 0 ? (kgFrescos / totalKgTalCual) * 100 : 0;
  const fincaPctTalCual = totalKgTalCual > 0 ? (kgDeFinca / totalKgTalCual) * 100 : 0;

  /**
   * Σ x·valor sobre las filas que de verdad entran en el plato, o `null` si a alguna de ellas le falta el
   * dato: la suma no se puede afirmar sobre un hueco. Se omite lo que el LP no usó —el mismo corte con que se
   * lista la ración— porque su aporte es cero: pedirle un número a una fila que no está en la mezcla borraba
   * el perfil entero. Medido en el maestro tras `drizzle/0072`: de las 117 filas alimento, 81 no publican
   * lisina digestible y 57 no publican fibra (IG-055 moringa e IG-010 Tenebrio entre ellas), así que una mezcla
   * que lleve al plato una fila con hueco declara ese nutriente como no afirmable aunque los demás campos de la
   * misma mezcla sí se puedan sumar.
   */
  const sumaMetrica = (leer: (f: IngredienteFormulable) => number | null): number | null => {
    let suma = 0;
    for (let i = 0; i < n; i += 1) {
      if ((x[i] ?? 0) <= UMBRAL_FILA) continue;
      const v = leer(candidatos[i]!);
      if (esHueco(v)) return null;
      suma += (x[i] ?? 0) * (v as number);
    }
    return suma;
  };

  /** La misma suma del perfil, pero con los huecos en 0: es lo que el LP certificó en el mínimo, y por eso
   *  `restricciones.obtenido` puede ser un número mientras `perfil` declara el dato como no afirmable. */
  const sumaCertificada = (leer: (f: IngredienteFormulable) => number | null): number => {
    let suma = 0;
    for (let i = 0; i < n; i += 1) {
      if ((x[i] ?? 0) <= UMBRAL_FILA) continue;
      const v = leer(candidatos[i]!);
      suma += (x[i] ?? 0) * (esHueco(v) ? 0 : (v as number));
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
    fincaPctTalCual,
    cuotaFincaCosto: costoKgMateriaSeca > 0 ? costoDeFincaKgMateriaSeca / costoKgMateriaSeca : 0,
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
      clase: f.clase ?? null,
      categoria: f.categoria,
      deLaFinca: f.deLaFinca === true,
      fraccionMateriaSecaPct: (x[i] ?? 0) * 100,
      kilosTalCualPorKgMateriaSeca: (x[i] ?? 0) * (100 / f.materiaSecaPct),
      materiaSecaPct: f.materiaSecaPct,
      participacionTalCualPct: totalKgTalCual > 0 ? ((x[i] ?? 0) * (100 / f.materiaSecaPct)) / totalKgTalCual * 100 : 0,
      costoPorKilogramoMateriaSeca: (x[i] ?? 0) * (precioKgMateriaSeca[i] ?? 0),
      precioKgTalCual: f.precioKgTalCual,
      proteinaDmPct: f.proteinaDmPct,
      energiaKcalKgDm: f.energiaKcalKgDm,
      calcioDmPct: f.calcioDmPct,
      fosforoDisponibleDmPct: f.fosforoDisponibleDmPct,
    }))
    .filter((l) => l.fraccionMateriaSecaPct > UMBRAL_FILA * 100)
    .sort((a, b) => b.fraccionMateriaSecaPct - a.fraccionMateriaSecaPct);

  // Gramos por animal: la participación en peso tal cual reparte el consumo declarado. No se multiplica por el
  // %MS dos veces —error que hace que la ración "coma" menos de lo que el ganadero va a echar al mezclador.
  const gramosPorAnimal = args.consumoDiarioGTalCual === undefined
    ? undefined
    : lineas.map((l) => ({ ig: l.ig, gramosTalCual: (l.participacionTalCualPct / 100) * args.consumoDiarioGTalCual! }));

  /**
   * Una candidata puede llegar al óptimo y salir en cero —por cara, o empatada al mismo $/kg de materia seca en
   * un vértice degenerado del simplex— y entonces no está en `lineas` pero tampoco estaba nombrada: el contrato del
   * panel, «todo lo que agregaste está en la mezcla o explicado», se rompía en silencio. Se reportan acá con el
   * mismo corte de umbral que usó `lineas`, así la cuenta de candidatas cierra contra plato + excluidas.
   */
  const enElPlato = new Set(lineas.map((l) => l.ig));
  for (const f of candidatos) {
    if (enElPlato.has(f.ig)) continue;
    excluidas.push({
      ig: f.ig, nombre: f.nombre, clase: f.clase ?? null,
      motivo: "la mezcla óptima no le dio peso: con lo que entró la etapa cierra igual de barato o más, así que "
        + "este alimento sobra en el balde de hoy",
    });
  }

  return { estado: "optimada", lineas, perfil, restricciones, excluidas, motivo: null, supuestos, gramosPorAnimal };
}
