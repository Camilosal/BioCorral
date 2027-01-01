/**
 * Calculadora de raciones abierta a quien no tiene cuenta (el gancho público).
 *
 * No es otro motor: llama a `calcularRacion` con las fuentes inyectadas vacías, de modo que lo único que se lee
 * es el maestro de alimentos publicado. Un visitante no tiene bodega ni `app_settings`, y exponer esas tablas
 * sería peor que no responder: revelaría precios de compra de una granja ajena.
 *
 * El recorte del resultado es la parte que importa. Viaja la mezcla (qué alimento, %, gramos por ave y el precio
 * con que se tasó) y el costo derivado de los precios que el visitante declaró; no viaja ninguna concentración
 * nutricional, ni por ingrediente ni de la ración completa, porque esa tabla —y el contraste contra el rango de la
 * etapa— es lo que la app entrega a quien registra su granja.
 */
import {
  calcularRacion, MOTIVO_CAMBIOS_VARIOS, type FuentesCalculadora,
} from "@/lib/feeding/diet-calculator";
import { explorarOpciones, type VarianteAplicable, type VarianteCalculadora } from "@/lib/feeding/diet-options";
import { type CostoProducto } from "@/lib/feeding/costo-producto";
import { costoAnimalDia } from "@/lib/feeding/racion-rebano";
import { cifrasDelPerfil, type PerfilCifras } from "@/lib/feeding/perfil-mezcla";
import type { FeedingSpecies } from "@/lib/species";
import type { ConsultaRacion } from "@/lib/feeding/diet-query";

/**
 * Sin parámetros confirmados y sin despensa: el LP del visitante solo conoce el precio único que él escribe y las
 * clases publicadas del catálogo. `despensa: []` es lo que impide que una consulta anónima formule con los números
 * —y los costos de compra— de la granja por defecto.
 */
const FUENTES_PUBLICAS: FuentesCalculadora = { valoresConfirmados: {}, despensa: [] };

/**
 * Consulta ya validada → argumentos de `calcularRacionPublica`. Vive al lado del calculador porque la ruta pública
 * y el borrador guardado tienen que servir EL MISMO plato: dos copias de esta lista se desincronizan en cuanto
 * alguien agrega un parámetro a la consulta, y el enlace del visitante mostraría otros números que la calculadora
 * de la que salió.
 */
export function argsPublicosDesde(c: ConsultaRacion): Parameters<typeof calcularRacionPublica>[0] {
  return {
    especie: c.especie,
    stageKey: c.stageKey,
    consumoDiarioGTalCual: c.gramos,
    frescoMaxPct: c.fresco,
    fincaMaxPct: c.tope,
    producidos: c.producidos,
    comprados: c.comprados,
    // Las dos rutas públicas llaman al validador con `precioObligatorio: true`, que es lo que hace posible
    // afirmar el precio acá: sin él no hay costo que calcular y la consulta se rechaza antes.
    precioReferenciaKg: c.precio!,
    precioFincaKg: c.finca,
    precioKgPorId: c.precios,
    disponibles: c.disponibles,
    estacionales: c.estacionales,
    excluidos: c.excluidos,
    opciones: c.opciones,
  };
}
/** El precio se lee en prosa, no en una consola: "$2.800/kg" como en cualquier otra parte de la pantalla. */
const MONEDA = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 });

export interface LineaRacionPublica {
  /**
   * Código del maestro de la fila (`IG-013`). Es la segunda vez que el gancho público publica una id —el picker
   * de `/api/public/alimentos` ya lo hace— y la pantalla la necesita para señalar qué fila se quita o se
   * reemplaza sin depender del nombre, que se repite entre categorías.
   */
  id: string;
  nombre: string;
  /** % del peso de la mezcla, el número con el que se pesa al mezclar. */
  participacionTalCualPct: number;
  gramosPorAnimalDia: number;
  /**
   * Si la fila la cría la finca o hay que comprarla. Viene del motor (`LineaRacion.deLaFinca`), donde el origen
   * se resolvió una vez con la marca del productor primero y la categoría al final; la pantalla no vuelve a
   * deducirlo de la categoría porque la categoría dice cuánta agua trae el bocado, no de quién salió.
   */
  deLaFinca: boolean;
  /**
   * Lo que cuesta un kilo de ESTA fila en esta mezcla. Es el número con el que el optimador comparó, dicho de
   * otra forma: si el visitante escribió un precio para este alimento, acá aparece; si no, el de finca o el
   * promedio. Sin bodega inyectada no hay otra fuente posible, así que publicar la columna no divulga precios
   * de nadie —y le permite a la pantalla confrontar «$1.900» con la mezcla que salió de ese $1.900.
   */
  precioKgAplicado: number;
  /**
   * Cuántos kilos de la presentación fresca del mismo alimento hacen falta para conseguir un kilo tal cual de lo
   * que entró (materia seca por materia seca). `null` cuando la familia llegó en una sola presentación al plato:
   * no hay nada que convertir. Es un factor, no gramos, para que la pantalla lo escale al lote sin volver a
   * preguntar al motor.
   */
  frescoKgPorKgTalCual: number | null;
  /** Nombre de esa presentación fresca, para decir «esto sale de 2,3 kg de hoja fresca» y no solo un factor. */
  nombreFresco: string | null;
  /**
   * La fila que entró es la procesada y su familia sí existe fresca: para servirla hay que secar o deshidratar,
   * que es tiempo, costo y riesgo en finca —no solo picar. Sale de la regla de plato, no de la categoría.
   */
  requiereProceso: boolean;
  /**
   * Campos que el catálogo no publicaba para esta fila y se estimaron desde su hermana de familia. Van los
   * nombres, no los números: el productor necesita saber qué dato leer con desconfianza, no una segunda tabla.
   */
  camposEstimados: string[];
}

export interface CostoReferencial {
  /** Lo que cuesta un kilo de esta mezcla tal cual, al precio declarado. */
  kilo: number;
  /** Lo que come un animal por día, veces ese precio. */
  animalDia: number;
}

/**
 * Reparto del costo diario entre lo que la finca cría y lo que hay que comprar. Van redondeados a pesos y la
 * segunda mitad se calcula como `total − finca`, no sumando sus filas: así las dos cifras que lee el productor
 * suman exactamente el total que ve arriba, en vez de diferir por un redondeo.
 */
export interface CostoPorOrigen {
  /** Plata del día que corresponde a las filas criadas acá, secas o frescas. */
  fincaDia: number;
  compradoDia: number;
}

export interface ResultadoRacionPublica {
  estado: "optimada" | "infeasible" | "sin_candidatos";
  motivo: string | null;
  especie: FeedingSpecies;
  etapa: string | null;
  /** Lo que hay que echar: los gramos de la etapa ya compensados por el agua que trajo el alimento de finca. */
  consumoDiarioGTalCual: number;
  /** Los gramos que la etapa declara (o el visitante escribió) antes de compensar. Iguales si la mezcla es seca. */
  consumoDeclaradoGTalCual: number;
  /** De los gramos servidos, cuántos son materia seca. El resto es agua: no alimenta, solo llena el buche. */
  materiaSecaDiaG: number | null;
  /** La ración compensada confrontada con la ventana de la etapa. Viaja el texto, no las concentraciones. */
  ingesta: { dentro: boolean; texto: string } | null;
  precioReferenciaKg: number;
  /** Lo que el visitante declaró por kilo de su propio alimento. `null` si no declaró: entonces se valoró como comprado. */
  precioFincaKg: number | null;
  filasDelMaestro: number;
  filasConsideradas: number;
  filasFuera: number;
  mezcla: LineaRacionPublica[];
  /**
   * % del peso tal cual que es forraje u otro alimento con agua. Mide PRESENTACIÓN, no propiedad: lo criado acá
   * también puede ser seco. `null` cuando no hubo mezcla.
   */
  frescoPctTalCual: number | null;
  /**
   * % del peso tal cual que sale de la finca del productor, seco o fresco. Es la cifra que la pantalla llama
   * «tuyo» y la que limita `fincaMaxPct`. `null` cuando no hubo mezcla.
   */
  fincaPctTalCual: number | null;
  /** El tope que el visitante pidió (`null` si no pidió ninguno), para que la pantalla lo repita y no lo pierda. */
  frescoMaxPct: number | null;
  /** Tope de lo criado que pidió el visitante, seco o fresco. `null` si no lo declaró. */
  fincaMaxPct: number | null;
  costo: CostoReferencial | null;
  /** De la plata de `costo.animalDia`, cuánto sale de la finca y cuánto hay que comprar. `null` si no hubo mezcla. */
  costoPorOrigen: CostoPorOrigen | null;
  /**
   * Fracción del costo total que aportan las filas criadas acá (`PerfilRacion.cuotaFincaCosto`, dicha por el
   * motor). `null` si no hubo mezcla. Viaja para que la pantalla escale el reparto a lote y al mes con el mismo
   * número con que el motor lo repartió, en vez de reconstruirlo dividiendo cifras redondeadas.
   */
  cuotaFincaCosto: number | null;
  /**
   * Cuánto cuesta el kilo de lo que el animal entrega —carne en canal, huevo o peso vivo— comiendo esta mezcla.
   * Es la cifra con la que se decide si el negocio cierra, y sale de la definición de conversión alimenticia más
   * la curva publicada de la raza (`costo-producto.ts`), no de un promedio inventado: por eso viaja con su
   * aritmética y su fuente para que quepan en un tooltip. `null` cuando la curva no llega a la etapa.
   */
  producto: CostoProducto | null;
  /** Por qué no hay kilo de producto que mostrar. `null` cuando sí lo hay. */
  motivoSinProducto: string | null;
  /**
   * El perfil de la mezcla que salió, en nombres de lectura y sin una sola clave de columna. Es lo que el
   * visitante pesó y mezcló, no la tabla de cada alimento ni la ventana que la etapa exige: eso sigue siendo lo
   * que compra quien se registra. `null` cuando no hubo mezcla —no se afirma un perfil de una respuesta que no
   * existe.
   */
  perfil: PerfilCifras | null;
  supuestos: string[];
  /**
   * Lo que marcaste y no entró a la mezcla: la id del maestro para poder aplicar el remedio justo, y el motivo en
   * texto llano —sin códigos ni cifras dentro del texto, que es lo que se lee—.
   */
  noEntraron: Array<{ id: string; nombre: string; motivo: string }>;
  /**
   * Identidad del maestro que viaja en las dos listas de remedios (spec §7.5): «quítalo de tu lista» / «ponlo
   * como a veces» necesitan saber a qué fila tocan, y el picker público ya publica ids por diseño.
   */
  sugerencias: Array<{ id: string; nombre: string; motivo: string }>;
  /** Variantes «ver opciones», pedidas con `opciones=1`. `mezcla`/`costo` son la misma forma recortada. */
  opciones: Array<{
    /** Distingue una tarjeta de otra: `clave` repite entre los planes B, que son uno por fila de la mezcla. */
    id: string;
    clave: string;
    titulo: string;
    motivo: string;
    mezcla: LineaRacionPublica[] | null;
    costo: CostoReferencial | null;
    /** Las tres listas que el motor usó: «usar esta mezcla» las escribe en el formulario y la tarjeta se reproduce. */
    aplicar: VarianteAplicable;
  }>;
}

/**
 * El maestro nombra sus filas con el código interno del catálogo (`IG-013`). En la pantalla de curación eso es
 * trazabilidad; para un visitante son caracteres sin significado, así que el supuesto se conserva y solo se
 * retira la lista entre paréntesis.
 */
const sinCodigosDelMaestro = (texto: string): string => texto.replace(/\s*\((?:IG-[^)]*)\)/g, "");

/**
 * Por qué no hay mezcla, dicho sin abrir el catálogo. El motivo fino que arma `diet-formulator` nombra la fila
 * que traba cada rango y el valor que aporta (`IG-045 llega a 3.215 %`): eso es precisamente la tabla
 * nutricional que pertenece a la cuenta, así que el público se queda con el hecho, no con la evidencia.
 */
const MOTIVO_PUBLICO: Record<"infeasible" | "sin_candidatos", string> = {
  infeasible:
    "Ninguna combinación de los alimentos del maestro cumple a la vez todos los rangos de esta etapa. Dentro de la"
    + " cuenta se ve qué fila la traba y cuánto aporta cada una.",
  sin_candidatos:
    "Ninguna fila del maestro sirve para esta especie con los datos que tiene cargados. Dentro de la cuenta se"
    + " listan las filas y qué les falta.",
};

/**
 * Por qué no hay mezcla, dicho sin abrir el catálogo y sin nombrar productos: la evidencia fina (quién traba qué
 * y cuánto aporta cada uno) pertenece a la cuenta. Con despensa se distingue si la salida es de un toque —un
 * producto obligatorio que estorba, nombrado en `sugerencias`— o si pide varios cambios; sin ella, el motivo
 * genérico de `MOTIVO_PUBLICO`.
 */
function motivoDeNoCierre(
  estado: "infeasible" | "sin_candidatos",
  conDespensa: boolean,
  r: { sugerencias: ReadonlyArray<{ motivo: string }>; noEntraron: ReadonlyArray<{ motivo: string }> },
): string {
  if (!conDespensa) return MOTIVO_PUBLICO[estado];
  if (r.sugerencias.length > 0) {
    return "Un producto que marcaste no cabe obligatorio en la mezcla de esta etapa: márcalo como «a veces» "
      + "o quítalo de tu lista. En las sugerencias está nombrado cuál.";
  }
  if (r.noEntraron.some((n) => n.motivo === MOTIVO_CAMBIOS_VARIOS)) {
    return "Lo que marcaste no cabe todo junto en esta etapa y hacen falta varios cambios: prueba marcar como "
      + "«a veces» los que menos necesites.";
  }
  return MOTIVO_PUBLICO[estado];
}

export async function calcularRacionPublica(args: {
  especie: FeedingSpecies;
  stageKey?: string;
  consumoDiarioGTalCual?: number;
  frescoMaxPct?: number;
  /** Tope de lo que el visitante cría, seco o fresco. Va aparte del de fresco: ver `ConsultaRacion.tope`. */
  fincaMaxPct?: number;
  /** Lo que el visitante marcó como criado acá / comprado afuera (`producidos`, `comprados`). */
  producidos?: string[];
  comprados?: string[];
  precioReferenciaKg: number;
  /** Precio del alimento que el visitante cría; ve a las filas marcadas como propias y nunca pisa un precio de bodega. */
  precioFincaKg?: number;
  /**
   * Lo que al visitante le cuesta un kilo de un alimento concreto (`IG-013 → 1900`). Entra al objetivo del LP, no
   * solo a la etiqueta: el maíz del pueblo y el de la tienda de la esquina no cuestan igual y la mezcla se decide
   * con esa diferencia. Nunca pisa un precio de bodega —fuera de la cuenta no hay bodega que pisar.
   */
  precioKgPorId?: ReadonlyMap<string, number>;
  disponibles?: string[];
  estacionales?: string[];
  /** Filas que el productor sacó del plato («Quitar»): el motor las descarta antes de optimizar. */
  excluidos?: string[];
  opciones?: boolean;
}): Promise<ResultadoRacionPublica> {
  const base = {
    especie: args.especie,
    stageKey: args.stageKey,
    consumoDiarioGTalCual: args.consumoDiarioGTalCual,
    frescoMaxPct: args.frescoMaxPct,
    fincaMaxPct: args.fincaMaxPct,
    producidos: args.producidos,
    comprados: args.comprados,
    precioReferenciaKg: args.precioReferenciaKg,
    precioFincaKg: args.precioFincaKg,
    precioKgPorId: args.precioKgPorId,
    sinReferencia: true as const,
    fuentes: FUENTES_PUBLICAS,
    disponibles: args.disponibles,
    estacionales: args.estacionales,
    excluidos: args.excluidos,
  };
  const r = await calcularRacion(base);

  // La MISMA proyección recortada para la mezcla principal y para cada variante: misma forma, mismo criterio.
  const proyectar = (fuente: typeof r) => {
    const g = new Map((fuente.formulacion.gramosPorAnimal ?? []).map((x) => [x.ig, x.gramosTalCual]));
    // El puente fresco/seco lo arma la regla de plato por familia (`pool-raciones.ts`): la cifra en seco del plato
    // no es lo que se pesa en el bulto, y sin el factor el productor no sabe cuánto tiene que cortar.
    const conversion = new Map((fuente.formulacion.conversiones ?? []).map((c) => [c.ig, c]));
    const imputados = new Map<string, string[]>();
    for (const e of fuente.formulacion.estimados ?? []) {
      imputados.set(e.ig, [...(imputados.get(e.ig) ?? []), e.campo]);
    }
    const p = fuente.formulacion.perfil;
    const animalDia = p ? costoAnimalDia(p.costoKgTalCual, fuente.consumoDiarioGTalCual) : null;
    // La cuota la afirma el motor (`cuotaFincaCosto`), sobre el mismo `costoKgMateriaSeca` que se publica: la
    // pantalla no vuelve a sumar filas, así que no puede descuadrarse del costo que muestra arriba.
    const fincaDia = p && animalDia !== null ? Math.round(animalDia * p.cuotaFincaCosto) : 0;
    return {
      mezcla: p
        ? fuente.formulacion.lineas.map((l) => ({
          id: l.ig,
          nombre: l.nombre,
          participacionTalCualPct: l.participacionTalCualPct,
          gramosPorAnimalDia: g.get(l.ig) ?? 0,
          deLaFinca: l.deLaFinca,
          precioKgAplicado: l.precioKgTalCual,
          frescoKgPorKgTalCual: conversion.get(l.ig)?.frescoKgPorKgTalCual ?? null,
          nombreFresco: conversion.get(l.ig)?.nombreFresco ?? null,
          requiereProceso: conversion.get(l.ig)?.requiereProceso ?? false,
          camposEstimados: imputados.get(l.ig) ?? [],
        }))
        : null,
      costo: p && animalDia !== null ? { kilo: p.costoKgTalCual, animalDia } : null,
      costoPorOrigen: animalDia === null ? null : { fincaDia, compradoDia: Math.round(animalDia) - fincaDia },
    };
  };

  const opcionesPublicas = args.opciones
    ? (await explorarOpciones({ base, mezcla: r.formulacion.lineas.map(({ ig, nombre }) => ({ ig, nombre })) }))
      .map((v: VarianteCalculadora) => {
        const { mezcla, costo } = v.resultado ? proyectar(v.resultado) : { mezcla: null, costo: null };
        return { id: v.id, clave: v.clave, titulo: v.titulo, motivo: v.motivo, mezcla, costo, aplicar: v.aplicar };
      })
    : [];

  const principal = proyectar(r);
  const estado = r.formulacion.estado;

  // El kilo de producto ya viene resuelto por el motor sobre la mezcla que sirvió (`calcularRacion`), con la misma
  // etapa y el mismo costo: volver a llamarlo acá sería resolver dos veces la ventana de semanas.
  const kiloProducto = { producto: r.producto, motivo: r.motivoSinProducto };

  // Filas cuyo precio escrito sí se aplicó —no las que el visitante digitó y el motor nunca usó porque esa fila no
  // entró al plato—. Si no hay ninguna, el supuesto del promedio sigue siendo cierto y se dice como siempre.
  const declarados = args.precioKgPorId ?? new Map<string, number>();
  const valorados = (principal.mezcla ?? []).filter((l) => declarados.get(l.id) === l.precioKgAplicado);
  const supuestoDePrecio = valorados.length === 0
    ? args.precioFincaKg === undefined
      ? `Todo el alimento se valoró al mismo precio ($${MONEDA.format(Math.round(args.precioReferenciaKg))}/kg) porque sin cuenta no`
        + " leemos tu bodega: con un precio único la mezcla favorece los ingredientes más secos por kilo, no los más"
        + " baratos de tu región. Es un promedio del mercado que tú declaras, no una cifra de compra. Si quieres ver"
        + " tu forraje en la mezcla, dime a cuánto te sale el kilo de lo que crías."
      : `Comprado a $${MONEDA.format(Math.round(args.precioReferenciaKg))}/kg y lo que tú crías a `
        + `$${MONEDA.format(Math.round(args.precioFincaKg))}/kg:`
        + " el forraje entra en la mezcla cuando sale más barato por kilo de materia seca, que es la unidad con la que"
        + " compara el optimador. Un kilo de hoja al 20 % de materia seca rinde una quinta parte de kilo seco que un"
        + " concentrado, así que solo conviene si tu costo de criarlo es bastante más bajo."
    : `${valorados.length} alimento(s) se tasaron al precio que escribiste para cada uno (`
      + `${valorados.map((l) => `${l.nombre}: $${MONEDA.format(l.precioKgAplicado)}/kg`).join(", ")})`
      + ` y el resto al promedio de $${MONEDA.format(Math.round(args.precioReferenciaKg))}/kg`
      + `${args.precioFincaKg === undefined ? "" : ` y tu forraje a $${MONEDA.format(Math.round(args.precioFincaKg))}/kg`}:`
        + " la herramienta no conoce tus facturas, así que esto es una simulación con tus números y no un precio de tienda.";

  return {
    estado,
    motivo: estado === "optimada"
      ? null
      : motivoDeNoCierre(estado, (args.disponibles?.length ?? 0) > 0, r),
    especie: r.especie,
    etapa: r.etapa?.stageLabel ?? null,
    consumoDiarioGTalCual: r.consumoDiarioGTalCual,
    consumoDeclaradoGTalCual: r.consumoDeclaradoGTalCual,
    materiaSecaDiaG: r.materiaSecaDiaG,
    ingesta: r.ingesta,
    precioReferenciaKg: args.precioReferenciaKg,
    precioFincaKg: args.precioFincaKg ?? null,
    // Sin despensa inyectada, las candidatas son las clases publicadas: el número que lee el visitante sigue
    // siendo «cuántos alimentos conozco», no una cifra interna del motor.
    filasDelMaestro: r.filasCandidatas,
    filasConsideradas: r.filasFormulables,
    filasFuera: r.descartes.length + r.formulacion.excluidas.length,
    mezcla: principal.mezcla ?? [],
    frescoPctTalCual: r.formulacion.perfil?.frescoPctTalCual ?? null,
    fincaPctTalCual: r.formulacion.perfil?.fincaPctTalCual ?? null,
    frescoMaxPct: args.frescoMaxPct ?? null,
    fincaMaxPct: args.fincaMaxPct ?? null,
    costo: principal.costo,
    costoPorOrigen: principal.costoPorOrigen,
    cuotaFincaCosto: r.formulacion.perfil?.cuotaFincaCosto ?? null,
    producto: kiloProducto.producto,
    motivoSinProducto: kiloProducto.motivo,
    perfil: cifrasDelPerfil(r.formulacion.perfil),
    supuestos: [
      supuestoDePrecio,
      ...r.formulacion.supuestos.map(sinCodigosDelMaestro),
    ],
    noEntraron: r.noEntraron.map((n) => ({
      id: n.ig,
      nombre: sinCodigosDelMaestro(n.nombre),
      motivo: sinCodigosDelMaestro(n.motivo),
    })),
    sugerencias: r.sugerencias.map((s) => ({
      id: s.ig,
      nombre: sinCodigosDelMaestro(s.nombre),
      motivo: s.motivo,
    })),
    opciones: opcionesPublicas,
  };
}
