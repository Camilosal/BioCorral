/**
 * Reglas del pool de candidatos que el programador lineal no puede expresar.
 *
 * El LP de `src/lib/feeding/diet-formulator.ts` minimise $/kg de materia seca sobre fracciones que suman 1.
 * En ese modelo «uno solo de estos renglones», «prefiere la presentación fresca del mismo alimento» y «no
 * adivines lo que la hermana de la misma familia sí publicó» no son restricciones: la cardinalidad no es
 * lineal y la procedencia de un número no entra en la función objetivo. Por eso viven acá, antes de resolver,
 * como funciones puras sobre `IngredienteFormulable`, y por eso las dos superficies (la calculadora pública y
 * el formulador de la finca) las comparten: ambas llaman a `formularDieta`.
 *
 * Qué decide cada regla y por qué se escribió así:
 *
 * 1. `imputarHuecosDeFamilia` — un alimento del maestro puede traer fibra en su presentación deshidratada y
 *    no traerla en la fresca (medido en `el_gallinero_test`: IG-010 *Gusano de harina Tenebrio fresco* no
 *    publica fibra e IG-011 *…deshidratado* publica 5,1 % MS). Como la etapa topa la fibra, la regla de hueco
 *    de `diet-formulator.ts:366` saca la fresca y deja entrar la seca: el plato recomienda un producto
 *    deshidratado por no tener un número que su propia familia sí tiene. Se estima desde la hermana más
 *    parecida en humedad y se anota en `valoresDeFuente`, que es el canal de procedencia que la pantalla ya
 *    usa para los números rescatados de un rango publicado. No se inventa materia seca: la humedad es
 *    justamente lo que distingue a dos presentaciones.
 *
 * 2. `unaPresentacionPorFamilia` — el plato no repite un alimento en dos presentaciones. Gana la fresca
 *    (`docs/plan-ejecucion-*`, decisión de productor del 2026-12-30) porque el productor no deshidrata: secar
 *    bien es un proceso con costo, tiempo y riesgo de molde, mientras que picar o partir sí está en su mano.
 *    Manda, en este orden, lo que el productor afirmó tener (fila marcada, saco en bodega), después lo fresco,
 *    después el $/kg de MS. Cuando gana un saco de la finca sobre una sugerencia del catálogo no se finge que
 *    es fresco: se calcula la equivalencia en fresco para que la pantalla pueda decir «esto es lo mismo en
 *    verde, y son N kg».
 *
 * 3. `unConcentradoPorEtapa` — un plato lleva UN solo alimento balanceado, el de la etapa, y ese entra
 *    garantizado. La columna `stage_keys_json` (`drizzle/0082`) es la que lo hace expresable: sin ella, dos
 *    costales compiten igual que cualquier par de granos y el LP los mezcla sin razón agronómica. Manda lo que
 *    el productor marcó, después la bolsa declarada para la etapa, después la universal; entre candidatas del
 *    mismo escalón, el $/kg de materia seca. La elegida sale como `ganadora` para que `formularDieta` la sume a
 *    `forzados`: si no, el LP la deja fuera cuando un grano de la finca resulta más barato por kilo seco —que
 *    es exactamente lo que el productor veía como «no le toca el de la etapa».
 * 4. `puenteDePrecioFamiliar` — el catálogo no trae precios, así que toda fila sin bodega se tasa al promedio
 *    que declaró el productor, y eso pone «Tenebrio fresco» y «Tenebrio deshidratado» costando lo mismo por kilo
 *    tal cual: el plato que gana la fresca cobraría el kilo del producto seco. Corre en `prepararCandidatos`
 *    (`diet-calculator.ts`), no dentro de `aplicarReglasDePool`, porque necesita saber cuáles precios escribió
 *    la finca y cuáles son el promedio —ese dato vive en la escalera de precios, antes de elegir presentación—.
 *    No retira filas: re-tasa los supuestos y deja la nota.
 */
import { isFreshFeedCategory } from "@/lib/feed-classification";
import { moneda } from "@/lib/numeros-es-co";
import type { IngredienteFormulable } from "@/lib/feeding/diet-formulator";

/**
 * Tope de alimentos distintos por mezcla, declarado por el productor: más de diez renglones no los mezcla
 * nadie en un corral sin balanza por producto. Cuenta TODO lo del plato —minerales, sal y aditivos incluidos
 * — porque lo que se paga en trabajo es el número de costales que hay que abrir.
 */
export const MAXIMO_ALIMENTOS_POR_MEZCLA = 10;

/**
 * Fracción máxima del kilo deshidratado que puede costar el kilo fresco del mismo alimento. Afirmación del
 * productor (2026-12-30): secar consume proceso, tiempo y volumen —salen ~1 kg seco de 2 o 3 kg verdes—, así que
 * el fresco es «mínimo un 50 % más económico». Se lee como techo de la fila fresca y, en espejo, como piso de la
 * deshidratada; no es un precio tasado: un número de la finca más barato que el techo no se toca.
 */
export const FRESCO_TOPE_FRACCION_DEL_SECO = 0.5;

/**
 * Qué regla sacó la fila. Viaja en `FilaRetirada` para que la pantalla agrupe sin leer prosa: «no entró por
 * precio» y «lo apartamos nosotros para que el plato se pueda preparar» son dos mensajes distintos, y el
 * remedio de cada uno también (`diet-formulator.ts` `excluidas`).
 */
export type ReglaDeRetiro = "presentacion" | "etapa" | "tope";

/** Fila que una regla sacó del pool, con la razón en el lenguaje que lee una persona. */
export interface FilaRetirada {
  ig: string;
  nombre: string;
  clase: string | null;
  motivo: string;
  regla: ReglaDeRetiro;
}

/** Qué se estimó, de dónde y por qué: viaja a `valoresDeFuente` y al bloque «estimados» del resultado. */
export interface Imputacion {
  ig: string;
  nombre: string;
  campo: string;
  valor: number;
  /** Fila hermana que prestó el número. */
  desde: string;
}

/** Puente entre dos presentaciones del mismo alimento: cuánto fresco equivale a lo que entró al plato. */
export interface ConversionPresentacion {
  /** Fila que quedó en el pool. */
  ig: string;
  nombre: string;
  /** kg de la presentación más verde de la familia que aportan la misma materia seca que 1 kg tal cual de `ig`. */
  frescoKgPorKgTalCual: number;
  /** Nombre de esa presentación verde (puede ser la fila misma cuando ya es la fresca). */
  nombreFresco: string;
  /** Hermana apartada por la regla; `null` = la familia no llegó dividida al pool. */
  apartada: { ig: string; nombre: string; materiaSecaPct: number } | null;
  /** Para existir, esta fila le quitó agua al producto: hay que deshidratar o secar, no solo picar. */
  requiereProceso: boolean;
}

export interface ResultadoRegla {
  ingredientes: IngredienteFormulable[];
  retiradas: FilaRetirada[];
  supuestos: string[];
}

/** `ResultadoRegla` de la regla de balanceado: además de lo que sacó, nombra la fila que hay que garantizar. */
export interface ResultadoConcentrado extends ResultadoRegla {
  /**
   * Fila del único balanceado que puede estar en el plato, o `null` si la regla no eligió ninguno (no hay etapa,
   * no hay bolsas en el pool, o ninguna es de esta etapa ni universal). Quien resuelve el LP la fuerza dentro:
   * «uno solo, el que toca» no se cumple si el optimador lo deja fuera porque un grano de la finca sale más
   * barato por kilo de materia seca.
   */
  ganadora: string | null;
}

/** Métricas que se pueden comparar entre dos presentaciones del mismo alimento porque se declaran en base seca. */
const CAMPOS_ESTIMABLES = [
  { campo: "fibraDmPct", etiqueta: "fibra" },
  { campo: "fosforoDisponibleDmPct", etiqueta: "fósforo disponible" },
  { campo: "lisinaDmPct", etiqueta: "lisina" },
  { campo: "metCistinaDmPct", etiqueta: "metionina + cistina" },
] as const satisfies ReadonlyArray<{ campo: keyof IngredienteFormulable; etiqueta: string }>;

type CampoEstimable = (typeof CAMPOS_ESTIMABLES)[number]["campo"];

const leer = (f: IngredienteFormulable, campo: CampoEstimable): number | null =>
  f[campo] as number | null;

/**
 * Familia de una fila: el alimento padre, no el costal. La construye `prepararCandidatos` con
 * `base_label` + `fraction` del maestro, así que raíz y hoja del mismo tubérculo siguen siendo dos alimentos
 * distintos en el plato (batata raíz IG-039 e hojas de batata IG-061) mientras «Tenebrio fresco» y «Tenebrio
 * deshidratado» son uno solo en dos presentaciones. Sin maestro —ficha propia de la finca— la familia es el
 * nombre de la fila, que es lo único que se puede afirmar.
 */
export function claveDeFamilia(f: IngredienteFormulable): string {
  return f.familia ?? f.nombre.trim().toLocaleLowerCase("es");
}

/** Si la fila es la presentación verde del alimento (la que sale de la planta sin quitarle agua). */
export function esPresentacionFresca(f: IngredienteFormulable): boolean {
  return f.estado === "fresco" || isFreshFeedCategory(f.categoria);
}

/**
 * Estados del vocabulario cerrado (`src/lib/feeding/feed-master-vocab.ts`) que solo existen si alguien le quitó
 * agua al producto. Se juzga por la etiqueta curada y no por el %MS: un maíz que seca en la milpa y un grano
 * que la finca tuvo que hornear llegan al plato con la misma materia seca y con un trabajo muy distinto.
 */
const ESTADOS_DESECADOS = new Set(["deshidratado", "seco"]);

function agruparPorFamilia(items: readonly IngredienteFormulable[]): Map<string, IngredienteFormulable[]> {
  const grupos = new Map<string, IngredienteFormulable[]>();
  for (const f of items) {
    const clave = claveDeFamilia(f);
    const cubo = grupos.get(clave);
    if (cubo) cubo.push(f);
    else grupos.set(clave, [f]);
  }
  return grupos;
}

/**
 * Rellena los huecos de una fila con el número de su hermana de familia, y deja la nota de procedencia.
 *
 * Se elige la hermana de humedad más parecida, no un promedio: entre «harina BSF desgrasada» (91,7 % MS) y
 * «larvas BSF frescas» (40 % MS), el número que se parece al de una fila al 92 % MS es el de la otra fila
 * seca. El orden estable del `filter` hace que un empate de humedad resuelva siempre a la misma fila, que es
 * lo que necesita una pantalla que se compara contra sí misma.
 */
export function imputarHuecosDeFamilia(
  items: readonly IngredienteFormulable[],
): ResultadoRegla & { imputaciones: Imputacion[] } {
  const grupos = agruparPorFamilia(items);
  const imputaciones: Imputacion[] = [];
  const ingredientes = items.map((f) => {
    const hermanas = (grupos.get(claveDeFamilia(f)) ?? []).filter((h) => h.ig !== f.ig);
    if (hermanas.length === 0) return f;
    const copia: IngredienteFormulable = { ...f };
    for (const { campo, etiqueta } of CAMPOS_ESTIMABLES) {
      if (leer(copia, campo) !== null) continue;
      const donante = [...hermanas]
        .filter((h) => leer(h, campo) !== null)
        .sort((a, b) => Math.abs(a.materiaSecaPct - f.materiaSecaPct)
          - Math.abs(b.materiaSecaPct - f.materiaSecaPct)
          || a.ig.localeCompare(b.ig, "es"))[0];
      if (!donante) continue;
      const valor = leer(donante, campo) as number;
      copia[campo] = valor;
      imputaciones.push({ ig: f.ig, nombre: f.nombre, campo: etiqueta, valor, desde: donante.nombre });
      copia.valoresDeFuente = [
        ...(copia.valoresDeFuente ?? []),
        {
          campo: `${etiqueta} (estimada)`,
          valor,
          fuente: `estimada desde «${donante.nombre}», otra presentación del mismo alimento (${donante.materiaSecaPct} % MS) `
            + `—no es análisis de esta presentación: se presta el número en base seca porque la familia lo publica`,
        },
      ];
    }
    return copia;
  });

  const supuestos = imputaciones.length === 0 ? [] : [
    `${imputaciones.length} valor(es) se estimaron desde otra presentación del mismo alimento, no desde un libro: `
    + `${imputaciones.slice(0, 3).map((i) => `${i.nombre} ${i.campo} ${i.valor}`).join(", ")}`
    + `${imputaciones.length > 3 ? "…" : ""}. Están marcados como estimados en la lista; curar el dato los reemplaza.`,
  ];
  return { ingredientes, retiradas: [], supuestos, imputaciones };
}

/**
 * Deja una sola presentación por alimento. La fila ganadora se queda, las demás salen a `retiradas` con la
 * razón, y toda familia con dos presentaciones produce una `ConversionPresentacion`: el puente fresco/seco
 * que el productor necesita para decidir, porque la cifra en seco del plato no es lo que se pesa en el bulto.
 */
export function unaPresentacionPorFamilia(
  items: readonly IngredienteFormulable[],
  args: { forzados?: ReadonlySet<string> } = {},
): ResultadoRegla & { conversiones: ConversionPresentacion[] } {
  const grupos = agruparPorFamilia(items);
  const ganadores = new Map<string, IngredienteFormulable>();

  for (const [clave, filas] of grupos) {
    if (filas.length === 1) {
      ganadores.set(clave, filas[0]!);
      continue;
    }
    ganadores.set(clave, [...filas].sort(porPresentacion(args.forzados))[0]!);
  }

  const retiradas: FilaRetirada[] = [];
  const conversiones: ConversionPresentacion[] = [];
  const ingredientes: IngredienteFormulable[] = [];

  for (const f of items) {
    const ganadora = ganadores.get(claveDeFamilia(f))!;
    if (ganadora.ig === f.ig) {
      ingredientes.push(f);
      const familia = grupos.get(claveDeFamilia(f))!;
      if (familia.length < 2) continue;
      const verde = familia.reduce((a, b) => (b.materiaSecaPct < a.materiaSecaPct ? b : a));
      conversiones.push({
        ig: f.ig,
        nombre: f.nombre,
        // Materia seca por materia seca: 1 kg tal cual de la fila que entró aporta `MS/100` kg secos, y eso lo
        // da (MS_fila / MS_verde) kg de la presentación verde. No es una equivalencia de proteína.
        frescoKgPorKgTalCual: Math.round((f.materiaSecaPct / verde.materiaSecaPct) * 100) / 100,
        nombreFresco: verde.nombre,
        apartada: familia.find((h) => h.ig !== f.ig) ?? null,
        requiereProceso: ESTADOS_DESECADOS.has((f.estado ?? "").trim().toLocaleLowerCase("es"))
          && !esPresentacionFresca(f)
          && familia.some(esPresentacionFresca),
      });
      continue;
    }
    retiradas.push({
      ig: f.ig,
      nombre: f.nombre,
      clase: f.clase ?? null,
      regla: "presentacion",
      motivo: `del mismo alimento ya entró «${ganadora.nombre}»: un plato no repite el ingrediente en dos `
        + `presentaciones${esPresentacionFresca(ganadora) && !esPresentacionFresca(f)
          ? ", y la fresca manda porque deshidratar es proceso, costo y tiempo que el productor no hace en finca"
          : ""}`,
    });
  }

  const supuestos = retiradas.length === 0 ? [] : [
    `${retiradas.length} fila(s) se apartaron por repetir alimento en otra presentación (ganó la que tienes `
    + `marcada, si no la fresca, si no la más barata por kilo de materia seca): la mezcla se puede preparar con `
    + `menos costales, y la conversión en fresco está junto a cada renglón.`,
  ];
  return { ingredientes, retiradas, supuestos, conversiones };
}

/** Orden de preferencia entre presentaciones del mismo alimento: marcada > en bodega > fresca > $/kg MS. */
function porPresentacion(forzados?: ReadonlySet<string>) {
  return (a: IngredienteFormulable, b: IngredienteFormulable): number =>
    (pesoAfirmacion(b, forzados) - pesoAfirmacion(a, forzados))
    || (Number(esPresentacionFresca(b)) - Number(esPresentacionFresca(a)))
    || (costoKgMateriaSeca(a) - costoKgMateriaSeca(b))
    || a.ig.localeCompare(b.ig, "es");
}

/**
 * «Afirmada» = el productor la nombró: 2 si la marcó en la lista, 1 si el saco está en su despensa. Se mide sobre
 * `enBodega` y no sobre `deLaFinca`: el ORIGEN (criado acá) no dice qué hay en el bodegaje, y usarlo elegía la
 * categoría del catálogo por encima del saco que sí existe.
 */
const pesoAfirmacion = (f: IngredienteFormulable, forzados?: ReadonlySet<string>): number =>
  (forzados?.has(f.ig) ? 2 : 0) + (f.enBodega ? 1 : 0);

const costoKgMateriaSeca = (f: IngredienteFormulable): number =>
  (f.precioKgTalCual * 100) / f.materiaSecaPct;

/** Presentación que solo existe si a alguien le quitó el agua al producto (mismo vocabulario que la regla de plato). */
function esPresentacionDesecada(f: IngredienteFormulable): boolean {
  return !esPresentacionFresca(f) && ESTADOS_DESECADOS.has((f.estado ?? "").trim().toLocaleLowerCase("es"));
}

/** Fila re-tasada por su hermana de familia: número viejo, número nuevo y de dónde salió. */
export interface PuenteDePrecio {
  ig: string;
  nombre: string;
  /** Precio con el que llegó la fila: el promedio de referencia o el precio de finca. */
  de: number;
  /** Precio con el que entra al optimador. */
  a: number;
  /** Presentación hermana que puso la cifra. */
  desde: string;
  /** `true` = se bajó el precio de la fila fresca; `false` = se subió el de la deshidratada. */
  fresco: boolean;
}

/** `ResultadoRegla` de la regla de precio: no aparta filas, corrige tasaciones. */
export interface ResultadoPrecioFamiliar extends ResultadoRegla {
  puentes: PuenteDePrecio[];
}

/**
 * Tasa cada presentación por lo que cuesta en la finca, usando el precio de su hermana de familia.
 *
 * El catálogo no publica precios: sin este paso, una familia que llega dividida (IG-010 *Tenebrio fresco* e
 * IG-011 *Tenebrio deshidratado*) entra al LP con el mismo $/kg tal cual, y el plato que gana la fresca —que es
 * la regla de arriba— queda valorado como si hubiera que comprar el producto seco. Se usan dos anclas que NO son
 * simétricas, y la asimetría es el punto:
 *
 * - Fila fresca sin precio propio: le basta una hermana desecada en la familia, aunque esa también venga tasa al
 *   promedio. Lo que se corrige es un supuesto inflado, así que se aplica el techo
 *   (`FRESCO_TOPE_FRACCION_DEL_SECO`) y nunca se sube el número que ya traía.
 * - Fila deshidratada sin precio propio: solo se le mueve el piso si la fresca tiene un precio AFIRMADO por la
 *   finca (bodega, campo por alimento, o el precio de lo que cría). Subir una fila usando el mismo promedio que
 *   se quiere corregir sería inventar un costo.
 *
 * Un precio escrito por el productor manda siempre: cuando las dos presentaciones están afirmadas y el kilo verde
 * quedó por encima de la mitad del seco, la fila no se toca y la nota dice cuál revisar —que es el error de
 * digitación que este campo invita (anotar el precio del costal seco en la fila del producto fresco).
 */
export function puenteDePrecioFamiliar(
  items: readonly IngredienteFormulable[],
  args: { afirmados: ReadonlySet<string> },
): ResultadoPrecioFamiliar {
  const grupos = agruparPorFamilia(items);
  const puentes: PuenteDePrecio[] = [];
  const ingredientes = items.map((f) => {
    if (args.afirmados.has(f.ig) || !(f.precioKgTalCual > 0)) return f;
    const fresca = esPresentacionFresca(f);
    const ancla = (grupos.get(claveDeFamilia(f)) ?? [])
      .filter((h) => h.ig !== f.ig && (fresca
        ? esPresentacionDesecada(h)
        : esPresentacionFresca(h) && args.afirmados.has(h.ig)))
      .sort((a, b) => Number(args.afirmados.has(b.ig)) - Number(args.afirmados.has(a.ig))
        || a.ig.localeCompare(b.ig, "es"))[0];
    if (!ancla || !(ancla.precioKgTalCual > 0)) return f;
    const objetivo = fresca
      ? Math.max(1, Math.round(ancla.precioKgTalCual * FRESCO_TOPE_FRACCION_DEL_SECO))
      : Math.round(ancla.precioKgTalCual / FRESCO_TOPE_FRACCION_DEL_SECO);
    if (fresca ? f.precioKgTalCual <= objetivo : f.precioKgTalCual >= objetivo) return f;
    puentes.push({
      ig: f.ig, nombre: f.nombre, de: f.precioKgTalCual, a: objetivo, desde: ancla.nombre, fresco: fresca,
    });
    return { ...f, precioKgTalCual: objetivo };
  });

  const choques = [...grupos.values()].flatMap((familia) => {
    const verdes = familia.filter((f) => esPresentacionFresca(f) && args.afirmados.has(f.ig));
    const secas = familia.filter((f) => esPresentacionDesecada(f) && args.afirmados.has(f.ig));
    const par = verdes[0] && secas[0] && verdes[0]!.precioKgTalCual > secas[0]!.precioKgTalCual
      * FRESCO_TOPE_FRACCION_DEL_SECO
      ? [`«${verdes[0]!.nombre}» ${moneda(verdes[0]!.precioKgTalCual)}/kg contra «${secas[0]!.nombre}» `
        + `${moneda(secas[0]!.precioKgTalCual)}/kg`]
      : [];
    return par;
  });

  const nombrar = (ps: PuenteDePrecio[]): string => ps.slice(0, 3)
    .map((p) => `${p.nombre}: ${moneda(p.de)} pasó a ${moneda(p.a)}/kg, tomado de «${p.desde}»`)
    .join("; ");
  const supuestos: string[] = [];
  const bajaron = puentes.filter((p) => p.fresco);
  const subieron = puentes.filter((p) => !p.fresco);
  if (bajaron.length > 0) {
    supuestos.push(
      `${bajaron.length} fila(s) fresca(s) se valoraron por debajo de su presentación deshidratada (${nombrar(bajaron)})`
      + `: el kilo verde no paga el proceso de secar ni el volumen que se pierde, así que sale al menos la mitad de `
      + `barato. Si en tu zona cuesta otro número, escríbelo al armar la lista.`,
    );
  }
  if (subieron.length > 0) {
    supuestos.push(
      `${subieron.length} fila(s) deshidratada(s) se valoraron al doble de lo que cuesta fresca (${nombrar(subieron)})`
      + `: el precio que diste es de tu finca y deshidratar no es gratis.`,
    );
  }
  if (choques.length > 0) {
    supuestos.push(
      `${choques.length} alimento(s) que tú tasaste no cumplen esa regla (${choques.join("; ")}). Mandan tus `
      + `números, pero revisa: lo más común es haber escrito el precio del costal seco en la fila del producto fresco.`,
    );
  }
  // `retiradas` siempre vacío: esta regla corrige una tasación, no saca filas del pool.
  return { ingredientes, retiradas: [], supuestos, puentes };
}

/**
 * Un solo alimento balanceado por plato: el de la etapa, y entra garantizado.
 *
 * La regla mira `categoria === "Concentrado"` (la misma condición que siembra `drizzle/0082`), no el nombre:
 * las bolsas de la finca que no están en el maestro siguen siendo `Concentrado` por categoría pero llegan sin
 * `etapasCubiertas`, y tratan como universales —compiten, y pierden contra la bolsa declarada para la etapa.
 * Si la etapa no tiene ninguna bolsa declarada, el universal entra igual: dejar al animal sin balanceado por
 * no haber curado la etiqueta sería un error de la plataforma, no del productor.
 *
 * Corre también con una sola bolsa en el pool, y no solo para quitar rivales: la etiqueta de etapa es lo que
 * decide si ESE costal le toca a estos animales o le toca a otros. Una bolsa declarada para levante en una
 * ración de postura se retira aunque no tenga con quién competir, y la que sí le toca se devuelve como
 * `ganadora` para que quien resuelva el LP la force dentro.
 */
export function unConcentradoPorEtapa(
  items: readonly IngredienteFormulable[],
  args: { etapa: string | null | undefined; forzados?: ReadonlySet<string> } = { etapa: null },
): ResultadoConcentrado {
  const balanceados = args.etapa == null ? [] : items.filter((f) => f.categoria === "Concentrado");
  // Sin etapa no hay regla que aplicar: `stage_keys_json` es la única forma de saber a qué fase le toca cada
  // bolsa, y sin ella elegir sería adivinar. Se deja el pool intacto y no se fuerza nada.
  if (args.etapa == null || balanceados.length === 0) {
    return { ingredientes: [...items], retiradas: [], supuestos: [], ganadora: null };
  }

  const marcadas = balanceados.filter((f) => args.forzados?.has(f.ig) ?? false);
  const declarada = balanceados.filter((f) => f.etapasCubiertas?.includes(args.etapa!) ?? false);
  // Marca primero: si el productor dijo «esto es lo que les doy», esa bolsa manda sobre la etiqueta de etapa,
  // que es curaduría nuestra y puede estar mal o describir un costal que él ya no compra. Si no marcó ninguna,
  // elige la declarada para la etapa; sin declarada, la universal —la que no promete ninguna fase— porque una
  // bolsa de levante no alimenta postura. Y si el pool solo tiene bolsas de otras etapas no hay ganadora: el
  // plato sale sin balanceado y cada bolsa queda nombrada con su razón, que es la respuesta honesta a
  // «no tengo esa».
  const elegibles = marcadas.length > 0 ? marcadas
    : declarada.length > 0 ? declarada
      : balanceados.filter((f) => (f.etapasCubiertas?.length ?? 0) === 0);
  const ganadora = [...elegibles].sort(porConcentrado(args.forzados))[0] ?? null;

  const retiradas: FilaRetirada[] = [];
  const ingredientes = items.filter((f) => {
    if (f.categoria !== "Concentrado" || f.ig === ganadora?.ig) return true;
    const declaradaParaOtraEtapa = f.etapasCubiertas?.length
      && !f.etapasCubiertas.includes(args.etapa!);
    retiradas.push({
      ig: f.ig,
      nombre: f.nombre,
      clase: f.clase ?? null,
      regla: "etapa",
      motivo: declaradaParaOtraEtapa
        ? `es balanceado de otra etapa (${f.etapasCubiertas!.join(", ")})`
          + (ganadora ? ` —«${args.etapa}» recibe «${ganadora.nombre}»: cámbiala y la mezcla se recalcula`
            : `, y ninguna bolsa de la lista sirve a «${args.etapa}»: márcala y se recalcula`)
        : ganadora
          ? `un plato lleva un solo alimento balanceado: entró «${ganadora.nombre}» —cámbiala y la mezcla `
            + `se recalcula`
          : `un plato lleva un solo alimento balanceado y ningún balanceado de la lista sirve a «${args.etapa}»`,
    });
    return false;
  });

  if (!ganadora) {
    return {
      ingredientes,
      retiradas,
      supuestos: retiradas.length === 0 ? [] : [
        `Ninguno de los ${retiradas.length} balanceados de la lista está declarado para «${args.etapa}» `
        + `(stage_keys_json, drizzle/0082), así que el plato se arma sin concentrado. Marcar la bolsa que sí `
        + `le toca a la etapa la hace entrar y recalcula la mezcla.`,
      ],
      ganadora: null,
    };
  }

  // Por qué entró esa y no otra, dicho en la misma línea: el productor necesita distinguir «porque lo marqué»
  // de «porque el catálogo lo declara» para saber dónde corregir si la etiqueta está mal.
  const motivo = marcadas.length > 0 ? "el que marcaste en «Alimentos que sí uso»"
    : declarada.length > 0 ? "el declarado para esta etapa en stage_keys_json (drizzle/0082)"
      : "la bolsa universal de la lista, porque ninguna está declarada para la etapa";
  return {
    ingredientes,
    retiradas,
    supuestos: [
      `Un solo alimento balanceado por plato: «${ganadora.nombre}», ${motivo}. Entra aunque el grano de la `
      + `finca salga más barato por kilo de materia seca —la marca de «a veces» no lo saca; sacarlo de tu lista `
      + `sí, y entonces entra el sustituto que sí le toca a la etapa—`,
      ...(retiradas.length === 0 ? [] : [
        `Las ${retiradas.length} bolsa(s) restantes quedaron nombradas abajo por si esa es la que tienes: `
        + `cámbiala y la mezcla se recalcula.`,
      ]),
    ],
    ganadora: ganadora.ig,
  };
}

/** Igual que `porPresentacion` pero sin el criterio de frescura: dos costales no son dos presentaciones. */
function porConcentrado(forzados?: ReadonlySet<string>) {
  return (a: IngredienteFormulable, b: IngredienteFormulable): number =>
    (pesoAfirmacion(b, forzados) - pesoAfirmacion(a, forzados))
    || (costoKgMateriaSeca(a) - costoKgMateriaSeca(b))
    || a.ig.localeCompare(b.ig, "es");
}

/**
 * Las tres reglas en el orden que tienen que correr, con todo lo que el llamador debe reportar.
 *
 * Estimar va primero porque la regla de hueco topado del LP (`diet-formulator.ts`) descarta la fila fresca de
 * una familia cuyo número solo publicaba la hermana seca: si se colapsaran las presentaciones antes, la fila
 * descartada se iría del pool con el hueco todavía abierto y el plato perdería el alimento en vez de llenar el
 * dato. Después la presentación y al final el balanceado, que es la regla que habla con el nombre de la etapa.
 */
export function aplicarReglasDePool(
  items: readonly IngredienteFormulable[],
  args: { etapa?: string | null; forzados?: ReadonlySet<string> } = {},
): {
  ingredientes: IngredienteFormulable[];
  retiradas: FilaRetirada[];
  supuestos: string[];
  conversiones: ConversionPresentacion[];
  imputaciones: Imputacion[];
  /** Balanceado que la regla eligió y que el LP tiene que garantizar dentro del plato. `null` = no hay. */
  concentrado: string | null;
} {
  const estimadas = imputarHuecosDeFamilia(items);
  const presentaciones = unaPresentacionPorFamilia(estimadas.ingredientes, { forzados: args.forzados });
  const concentrados = unConcentradoPorEtapa(presentaciones.ingredientes, {
    etapa: args.etapa ?? null,
    forzados: args.forzados,
  });

  const siguen = new Set(concentrados.ingredientes.map((f) => f.ig));
  return {
    ingredientes: concentrados.ingredientes,
    retiradas: [...presentaciones.retiradas, ...concentrados.retiradas],
    supuestos: [...estimadas.supuestos, ...presentaciones.supuestos, ...concentrados.supuestos],
    // Una estimación sobre una fila que la regla de presentación retiró después ya no está en el plato:
    // reportarla sería prometer un número que ninguna línea usa.
    conversiones: presentaciones.conversiones.filter((c) => siguen.has(c.ig)),
    imputaciones: estimadas.imputaciones.filter((i) => siguen.has(i.ig)),
    concentrado: concentrados.ganadora,
  };
}
