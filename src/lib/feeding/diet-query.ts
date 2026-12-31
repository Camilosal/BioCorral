/**
 * Lectura y rechazo de la consulta de ración, compartida por `/api/formulador/dieta` (con sesión) y
 * `/api/public/racion` (sin ella).
 *
 * Vive aparte porque las dos calculadoras formulan con el mismo motor y tienen que rechazar lo mismo: una
 * copia del validador en cada ruta garantiza que una de las dos se quede atrás cuando se agregue un parámetro.
 * `precioObligatorio` es la única diferencia real —fuera de la app no hay bodega que consulte, así que sin
 * precio declarado del visitante no hay costo posible.
 */
import { NUTRITION_STAGES } from "@/lib/configuration/nutrition-master";
import { entero } from "@/lib/numeros-es-co";
import { isFeedingSpecies, SPECIES_LABELS, type FeedingSpecies } from "@/lib/species";

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const ID_MAESTRO = /^IG-\d{3}$/;
/** `IG-013:1900`: el código del maestro y el precio por kilo que el productor le asigna a ESA fila. */
const PRECIO_POR_ID = /^(IG-\d{3}):(\d{1,7})$/i;
/** Una exclusión también puede nombrar un saco de la bodega (`feed_inventory.id`), que no tiene código IG. */
const ID_O_SACO = /^IG-\d{3}$|^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const MAX_MARCADAS = 40;
/** El piso es 1 y no 0 por una razón del motor: una fila a $0 se descarta como «sin precio», no como gratis. */
const PRECIO_MIN = 1;
const PRECIO_MAX = 100_000;

/**
 * `IG-013:1900,ig-045:3500` → `{ "IG-013": 1900, "IG-045": 3500 }`. `null` cuando algún par no respeta la
 * gramática o pasarse del tope de filas: la ruta lo traduce a rechazo y la pantalla a «no hay precio escrito».
 *
 * Vive acá y lo usan las dos mitades porque es una gramática, no un validador: copiada en el cliente, la
 * pantalla podía mostrar un precio que la ruta nunca aceptó —o aceptar una forma que el servidor rechaza—.
 * Repetida la fila gana la primera, igual que decidía el servidor desde siempre.
 */
export function leerParesDePrecio(crudo: string | null | undefined): Record<string, number> | null {
  if (crudo === null || crudo === undefined || crudo.trim() === "") return null;
  const pares = crudo.split(",").map((x) => x.trim()).filter((x) => x !== "");
  if (pares.length === 0 || pares.length > MAX_MARCADAS) return null;
  const salida: Record<string, number> = {};
  for (const par of pares) {
    const m = PRECIO_POR_ID.exec(par);
    if (!m) return null;
    const valor = Number(m[2]);
    if (valor < PRECIO_MIN || valor > PRECIO_MAX) return null;
    const id = m[1].toUpperCase();
    if (!(id in salida)) salida[id] = valor;
  }
  return salida;
}

/**
 * `"IG-013,ig-045"` → `["IG-013","IG-045"]`. `undefined` = no viene (vacío cuenta como ausente, spec §7.1);
 * `null` = viene inválida.
 */
function leerIds(params: URLSearchParams, clave: string, patron = ID_MAESTRO): string[] | null | undefined {
  const crudo = params.get(clave);
  if (crudo === null || crudo.trim() === "") return undefined;
  // El código del maestro se normaliza a mayúsculas; una id de saco se conserva tal cual porque el motor la
  // compara contra `feed_inventory.id` y un UUID en mayúsculas no coincide con ninguna fila.
  const ids = crudo.split(",")
    .map((x) => x.trim())
    .filter((x) => x !== "")
    .map((x) => (/^ig-\d{3}$/i.test(x) ? x.toUpperCase() : x));
  if (ids.length === 0 || ids.length > MAX_MARCADAS) return null;
  if (ids.some((x) => !patron.test(x))) return null;
  return [...new Set(ids)];
}

export interface ConsultaRacion {
  especie: FeedingSpecies;
  stageKey?: string;
  gramos?: number;
  /** Tope del alimento FRESCO (el que trae agua). Se topea contra la regla de la etapa, nunca la afloja. */
  fresco?: number;
  /**
   * Tope de LO CRIADO EN LA FINCA, seco o fresco (`tope=40`). Va aparte de `fresco` porque son dos preguntas
   * distintas: cuánto agua cabe en el plato y cuánto del plato sale de acá.
   */
  tope?: number;
  precio?: number;
  /** Valor que el visitante asigna al kilo de lo que él produce. Opcional: sin él, lo propio se paga al precio de referencia. */
  finca?: number;
  /**
   * Precio por kilo que el productor declaró para un alimento concreto (`precios=IG-013:1900`). Vale para
   * cualquier fila, no solo para lo propio: el maíz comprado en el pueblo y el de la tienda de la esquina no
   * cuestan igual y el optimador decide con esa diferencia. `undefined` = no vino ninguna.
   */
  precios?: ReadonlyMap<string, number>;
  /** Lo que el productor tiene o quiere usar: marca el conjunto candidato (spec §2.1). */
  disponibles?: string[];
  /** Subconjunto de `disponibles` con sello «a veces»: se prefiere, no se exige (spec §2.6). */
  estacionales?: string[];
  /** Filas sacadas del pool a propósito («Quitar» en la mezcla). No exige estar en `disponibles`. */
  excluidos?: string[];
  /**
   * Lo que el productor marcó como criado acá (`producidos`) y lo que marcó como comprado (`comprados`). Sin
   * marca, el motor deduce; con marca, la deducción se calla. Una fila en las dos listas gana como comprada.
   */
  producidos?: string[];
  comprados?: string[];
  /** El visitante pidió variantes de la mezcla (spec §4). */
  opciones?: boolean;
  fecha?: string;
  sinReferencia: boolean;
}

export type LecturaConsulta =
  | { ok: true; consulta: ConsultaRacion }
  | { ok: false; mensaje: string };

/** `undefined` = no viene; `null` = viene inválido. El llamador distingue los dos casos. */
function leerNumero(params: URLSearchParams, clave: string, min: number, max: number): number | null | undefined {
  const crudo = params.get(clave);
  if (crudo === null || crudo.trim() === "") return undefined;
  const valor = Number(crudo);
  return Number.isFinite(valor) && valor >= min && valor <= max ? valor : null;
}

/** `IG-013:1900,ig-045:3500` → `Map{IG-013→1900, IG-045→3500}`. Repetida la fila, gana la primera. */
function leerPreciosPorId(params: URLSearchParams): ReadonlyMap<string, number> | null | undefined {
  const crudo = params.get("precios");
  if (crudo === null || crudo.trim() === "") return undefined;
  const pares = leerParesDePrecio(crudo);
  return pares === null ? null : new Map(Object.entries(pares));
}

export function leerConsultaRacion(
  params: URLSearchParams,
  args: { precioObligatorio: boolean; idsDelMaestro?: ReadonlySet<string> },
): LecturaConsulta {
  const especie = params.get("especie");
  if (!especie) {
    return { ok: false, mensaje: "Di qué especie vas a formular (gallina, pollo, codorniz, pato, conejo, cuy o gallo)." };
  }
  if (!isFeedingSpecies(especie)) {
    return { ok: false, mensaje: `«${especie}» no es una especie formulable.` };
  }

  const etapa = params.get("etapa");
  if (etapa && !NUTRITION_STAGES.some((s) => s.stageKey === etapa && s.species === especie)) {
    const validas = NUTRITION_STAGES.filter((s) => s.species === especie).map((s) => s.stageKey).join(", ");
    return { ok: false, mensaje: `La ${SPECIES_LABELS[especie].singular} no tiene la etapa «${etapa}». Etapas: ${validas}.` };
  }

  const gramos = leerNumero(params, "gramos", 1, 5000);
  if (gramos === null) return { ok: false, mensaje: "La ración diaria debe ser un número entre 1 y 5000 gramos." };

  const fresco = leerNumero(params, "fresco", 0, 100);
  if (fresco === null) return { ok: false, mensaje: "El tope de fresco es un porcentaje entre 0 y 100." };

  const tope = leerNumero(params, "tope", 0, 100);
  if (tope === null) {
    return { ok: false, mensaje: "El máximo de tu finca es un porcentaje entre 0 y 100." };
  }

  const precio = leerNumero(params, "precio", PRECIO_MIN, PRECIO_MAX);
  if (precio === null) {
    return { ok: false, mensaje: `El precio de referencia debe ser un valor entre $${PRECIO_MIN} y $${entero(PRECIO_MAX)} por kilo.` };
  }
  if (args.precioObligatorio && precio === undefined) {
    return { ok: false, mensaje: "Escribe el precio de referencia por kilo: sin él no hay costo que calcular." };
  }

  const finca = leerNumero(params, "finca", PRECIO_MIN, PRECIO_MAX);
  if (finca === null) {
    // El piso es 1 y no 0 por una razón del motor: una fila con precio $0 se descarta como «sin precio», así que
    // decir «gratis» quitaría el forraje de la mezcla en vez de darle todo el peso. Se dice, no se calla.
    return {
      ok: false,
      mensaje: `El precio de tu propio alimento debe ser un valor entre $${PRECIO_MIN} y $${entero(PRECIO_MAX)} por kilo. Si te sale gratis, `
        + "escribe 1: el motor toma $0 como «sin precio registrado» y saca la fila de la mezcla.",
    };
  }

  const precios = leerPreciosPorId(params);
  if (precios === null) {
    return {
      ok: false,
      mensaje: `«${params.get("precios")}» no es una lista de precios por alimento. Usa el código del maestro, dos puntos y `
        + `lo que te cuesta un kilo de ESE alimento (IG-013:1900), entre $${PRECIO_MIN} y $${entero(PRECIO_MAX)}, máximo `
        + `${MAX_MARCADAS}. Si uno te sale gratis, escribe 1: el motor toma $0 como «sin precio registrado» y lo saca de la mezcla.`,
    };
  }

  const disponibles = leerIds(params, "disponibles");
  if (disponibles === null) {
    return {
      ok: false,
      mensaje: `«${params.get("disponibles")}» no es una lista de ids del maestro: usa el código IG-###, `
        + `separados por coma (IG-013,IG-045), máximo ${MAX_MARCADAS}.`,
    };
  }
  const estacionales = leerIds(params, "estacionales");
  if (estacionales === null) {
    return {
      ok: false,
      mensaje: `«${params.get("estacionales")}» no es una lista de ids del maestro: usa el código IG-###, `
        + "separados por coma.",
    };
  }
  if (estacionales && (!disponibles || !estacionales.every((id) => disponibles.includes(id)))) {
    const sobran = estacionales.filter((id) => !disponibles?.includes(id)).join(", ");
    return { ok: false, mensaje: `Marcaste ${sobran} como estacional sin tenerlo en tu lista.` };
  }
  // Se lee después de `disponibles` pero no se exige que esté ahí: lo que alguien quita de la mezcla suele ser
  // una fila que el catálogo escogió por su cuenta, no una que él marcó.
  const excluidos = leerIds(params, "excluidos", ID_O_SACO);
  if (excluidos === null) {
    return {
      ok: false,
      mensaje: `«${params.get("excluidos")}» no es una lista de alimentos para excluir: usa el código IG-### `
        + `del maestro (o la id del saco), separados por coma, máximo ${MAX_MARCADAS}.`,
    };
  }
  // Las marcas de origen usan la misma gramática que las exclusiones: código del maestro o id de saco, porque
  // lo que se marca es el producto que el productor tiene delante, no la clase curada.
  const producidos = leerIds(params, "producidos", ID_O_SACO);
  if (producidos === null) {
    return {
      ok: false,
      mensaje: `«${params.get("producidos")}» no es una lista de alimentos criados acá: usa el código IG-### `
        + `del maestro (o la id del saco), separados por coma, máximo ${MAX_MARCADAS}.`,
    };
  }
  const comprados = leerIds(params, "comprados", ID_O_SACO);
  if (comprados === null) {
    return {
      ok: false,
      mensaje: `«${params.get("comprados")}» no es una lista de alimentos comprados: usa el código IG-### `
        + `del maestro (o la id del saco), separados por coma, máximo ${MAX_MARCADAS}.`,
    };
  }
  // Las ids que llegan de la pantalla tienen que existir en el maestro; una id de saco es un identificador de
  // la bodega de la granja y no tiene código IG, así que se deja pasar. Un código mal escrito no se calla: si
  // llegara al motor, la fila no cambiaría y la pantalla afirmaría un costo calculado con un precio que nadie aplicó.
  const desconocidasDe = (ids: readonly string[] | undefined): string[] => {
    if (!ids || !args.idsDelMaestro) return [];
    return ids.filter((id) => ID_MAESTRO.test(id) && !args.idsDelMaestro!.has(id));
  };
  for (const [lista, ids] of [
    ["tu lista", disponibles], ["los precios", precios ? [...precios.keys()] : undefined],
    ["las exclusiones", excluidos], ["lo que crías", producidos], ["lo que compras", comprados],
  ] as const) {
    const desconocidas = desconocidasDe(ids);
    if (desconocidas.length > 0) {
      return {
        ok: false,
        mensaje: `Estos códigos no están en el maestro de alimentos (${lista}): ${desconocidas.join(", ")}.`,
      };
    }
  }

  const fecha = params.get("fecha");
  if (fecha !== null && fecha !== "" && !FECHA.test(fecha)) {
    return { ok: false, mensaje: "La fecha debe tener el formato AAAA-MM-DD." };
  }

  return {
    ok: true,
    consulta: {
      especie,
      stageKey: etapa ?? undefined,
      gramos,
      fresco,
      tope,
      precio,
      finca,
      precios,
      fecha: fecha || undefined,
      disponibles,
      estacionales,
      excluidos,
      producidos,
      comprados,
      opciones: params.get("opciones") === "1",
      sinReferencia: params.get("sinReferencia") === "1",
    },
  };
}

/** Una fila de la respuesta, dicha solo por las dos claves que este cruce necesita. */
interface FilaClasificada {
  ig: string;
  clase: string | null;
}

/**
 * Qué exclusiones sobreviven a un cambio en «Mis alimentos»: la de un alimento que el productor volvió a marcar
 * no, porque si no la casilla queda marcada y el alimento sigue fuera —la trampa que ninguna de las dos
 * calculadoras puede tener—.
 *
 * `excluidos` guarda la clave real de la fila, que en la app es el `id` de un saco de la bodega; lo que el
 * productor marca son códigos del maestro. El puente (`ig → clase`) está en las tres listas de la respuesta y no
 * solo en la mezcla: una fila recién quitada ya no está en `lineas`, está nombrada en `descartes` o en
 * `excluidas`. Mirar nada más que `lineas` hace la exclusión perpetua.
 */
export function levantarExclusiones(args: {
  excluidos: readonly string[];
  marcados: readonly string[];
  lineas?: readonly FilaClasificada[];
  descartes?: readonly FilaClasificada[];
  excluidas?: readonly FilaClasificada[];
}): string[] {
  const claseDe = new Map<string, string | null>();
  for (const f of [...(args.lineas ?? []), ...(args.descartes ?? []), ...(args.excluidas ?? [])]) {
    if (!claseDe.has(f.ig)) claseDe.set(f.ig, f.clase);
  }
  const tenidos = new Set(args.marcados);
  return args.excluidos.filter((clave) => {
    // Una exclusión escrita como código del maestro no necesita cruce: el código ya es su propia clase.
    const clase = claseDe.get(clave) ?? (ID_MAESTRO.test(clave) ? clave : null);
    return clase === null || !tenidos.has(clase);
  });
}

/**
 * Lo que `calcularRacion` recibe, derivado de la consulta ya validada. Vive junto al parseador —no junto a la
 * ruta— porque dos caminos (el GET de `/api/formulador/dieta` y el guardado de la mezcla) tienen que armar
 * exactamente el mismo plato a partir de la misma cadena. Duplicado el mapeo, el plato guardado empezaría a
 * discrepar del mostrado en cuanto alguien agregue un parámetro a la consulta.
 *
 * Es un subconjunto de los argumentos del motor a propósito: `fuentes` y `maximoAlimentos` no se leen de la
 * URL, los pone quien llama.
 */
export interface BaseRacion {
  especie: FeedingSpecies;
  stageKey?: string;
  consumoDiarioGTalCual?: number;
  frescoMaxPct?: number;
  fincaMaxPct?: number;
  producidos?: string[];
  comprados?: string[];
  precioReferenciaKg?: number;
  precioFincaKg?: number;
  precioKgPorId?: ReadonlyMap<string, number>;
  fecha?: string;
  sinReferencia: boolean;
  disponibles?: string[];
  estacionales?: string[];
  excluidos?: string[];
}

export function baseDesdeConsulta(c: ConsultaRacion): BaseRacion {
  return {
    especie: c.especie,
    stageKey: c.stageKey,
    // El LP trabaja con fracciones; los gramos solo pesan en el control de ingesta y en la dosis servida.
    consumoDiarioGTalCual: c.gramos,
    frescoMaxPct: c.fresco,
    // Tope de lo criado en la finca —seco o fresco—, declarado por la granja. No es el de fresco: `fresco`
    // limita el agua del plato y `tope` de cuánto del plato sale de acá.
    fincaMaxPct: c.tope,
    // Marca explícita de origen, fila por fila. Sin ella el motor deduce, y la deducción se equivoca cuando el
    // forraje se compra en la plaza o el maíz se cría acá.
    producidos: c.producidos,
    comprados: c.comprados,
    // Precio por kilo para las filas sin bodega: es un supuesto declarado, no un dato de la granja.
    precioReferenciaKg: c.precio,
    // Lo que la granja cría y no tiene registro en bodega: sin este precio se valoraría como si hubiera que
    // comprarlo, y el optimador dejaría fuera el grano que está curado y disponible.
    precioFincaKg: c.finca,
    // Precio fila por fila («Mis alimentos»): entra al objetivo del LP, no solo a la etiqueta.
    precioKgPorId: c.precios,
    fecha: c.fecha,
    sinReferencia: c.sinReferencia,
    // Lo que el productor tiene o quiere usar: sin esto, todas las filas formulables son candidatas.
    disponibles: c.disponibles,
    estacionales: c.estacionales,
    // «Quitar» de la mezcla: filas sacadas del pool a propósito.
    excluidos: c.excluidos,
  };
}
