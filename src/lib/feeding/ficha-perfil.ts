/**
 * Resolución del perfil nutricional de la GRANJA sobre el catálogo de referencia.
 *
 * El productor digita en su ficha (`feed_inventory`) los números del saco que compró; el maestro
 * (`feed_master_items`) guarda el valor típico de la clase con su procedencia multi-fuente. Los dos existen,
 * se parecen y no se hablaban: el formulador leía solo el maestro y el LP se quedaba con dos filas candidatas
 * cuando la despensa de la granja traía once con precio.
 *
 * Regla de este módulo —elige número, no almacena datos—: la ficha eclipsa al campo del maestro cuando la
 * ficha afirma algo, y lo conserva cuando no. Todo se deja en escala de materia seca, que es la única en la que
 * el LP compara con el requerimiento de la etapa. `null` es ausencia; `0` es un dato afirmado (la caliza declara
 * proteína 0,00 y ese cero es verdad).
 *
 * Lo que NO hace: no escribe, no borra, no promedia dos fichas del mismo ingrediente. El promedio silencioso es
 * justamente el error que produce una ración falsa con aspecto de cálculo.
 */
import { round2 } from "@/lib/feeding/standard-feed-catalog";

export type EscalaProteina = "ms" | "fresco";
export type OrigenValor = "ficha" | "maestro";

/** Las ocho columnas nutricionales que la ficha puede afirmar, ya normalizadas a escala de materia seca. */
export interface PerfilNumerico {
  dryMatterPct: number | null;
  crudeProteinDmPct: number | null;
  energyKcalKgDm: number | null;
  calciumDmPct: number | null;
  availablePhosphorusDmPct: number | null;
  crudeFiberDmPct: number | null;
  lysineDigDmPct: number | null;
  metCysDigDmPct: number | null;
}

export const CAMPOS_DE_FICHA = [
  "dryMatterPct", "crudeProteinDmPct", "energyKcalKgDm", "calciumDmPct",
  "availablePhosphorusDmPct", "crudeFiberDmPct", "lysineDigDmPct", "metCysDigDmPct",
] as const satisfies readonly (keyof PerfilNumerico)[];

/** Los ocho nutrientes que la ficha de la granja puede afirmar sobre el catálogo. */
export type FichaCampo = (typeof CAMPOS_DE_FICHA)[number];

/** Fila de `feed_inventory` reducida a lo que el formulador consume. */
export interface PerfilFicha {
  ig: string | null;
  nombre: string;
  dryMatterPct: number | null;
  /**
   * Proteína CRUDA en la escala que declaró quien digitó. `feed_inventory.crude_protein_pct` está documentada
   * en base fresca, pero los datos medidos vienen mezclados (batata en fresco, maíz y concentrados en MS), así
   * que la escala se asume por humedad y se puede declarar a mano.
   */
  crudeProteinPct: number | null;
  energyKcalKgDm: number | null;
  calciumDmPct: number | null;
  availablePhosphorusDmPct: number | null;
  crudeFiberDmPct: number | null;
  lysineDigDmPct: number | null;
  metCysDigDmPct: number | null;
  escala?: EscalaProteina;
}

/** Clave del perfil → columna de la ficha que la alimenta. */
const COLUMNA_DE_FICHA: Record<(typeof CAMPOS_DE_FICHA)[number], keyof PerfilFicha> = {
  dryMatterPct: "dryMatterPct",
  crudeProteinDmPct: "crudeProteinPct",
  energyKcalKgDm: "energyKcalKgDm",
  calciumDmPct: "calciumDmPct",
  availablePhosphorusDmPct: "availablePhosphorusDmPct",
  crudeFiberDmPct: "crudeFiberDmPct",
  lysineDigDmPct: "lysineDigDmPct",
  metCysDigDmPct: "metCysDigDmPct",
};

const UMBRAL_SECO = 80;

/** Las columnas `decimal` llegan como texto y una ficha editada a mano puede traer basura: ilegible = hueco. */
export function numeroLegible(valor: unknown): number | null {
  const n = typeof valor === "string" ? Number(valor) : typeof valor === "number" ? valor : null;
  return n !== null && Number.isFinite(n) ? n : null;
}

/**
 * %MS ≥ 80 es alimento seco: quien lo digita copia el garantiado del saco, que reporta proteína en base
 * natural de un producto con ~11 % de humedad, es decir casi lo mismo. Por debajo de 80 es forraje, raíz o
 * fruta: ahí la diferencia entre fresco y seco es de 3 a 5 veces y no se puede adivinar, así que se convierte.
 * Validado contra las filas de la BD local (IG-039 batata reproduce el 5,50 del maestro; IG-058 el 20,00).
 */
export function escalaPorDefecto(materiaSecaPct: number | null): EscalaProteina {
  return materiaSecaPct !== null && materiaSecaPct < UMBRAL_SECO ? "fresco" : "ms";
}

export function proteinaEnMateriaSeca(
  proteina: number | null,
  materiaSecaPct: number | null,
  declarada?: EscalaProteina,
): { valor: number | null; escala: EscalaProteina; convertida: boolean } {
  const escala = declarada ?? escalaPorDefecto(materiaSecaPct);
  if (proteina === null) return { valor: null, escala, convertida: false };
  if (escala === "ms") return { valor: round2(proteina), escala, convertida: false };
  // Sin un %MS en la propia fila no hay división posible, y dividir por el %MS de otra es el error de base que
  // el contrato de curaduría ya prohíbe: mejor la fila queda sin proteína afirmada que convertir con un invento.
  if (materiaSecaPct === null || materiaSecaPct <= 0) return { valor: null, escala, convertida: false };
  return { valor: round2(proteina / (materiaSecaPct / 100)), escala, convertida: true };
}

export function fusionarPerfil(maestro: PerfilNumerico, ficha: PerfilFicha): {
  perfil: PerfilNumerico;
  origen: Record<(typeof CAMPOS_DE_FICHA)[number], OrigenValor>;
  escala: EscalaProteina;
} {
  const protein = proteinaEnMateriaSeca(
    numeroLegible(ficha.crudeProteinPct), numeroLegible(ficha.dryMatterPct), ficha.escala,
  );
  const perfil = { ...maestro };
  const origen = {} as Record<(typeof CAMPOS_DE_FICHA)[number], OrigenValor>;
  for (const campo of CAMPOS_DE_FICHA) {
    const bruto = numeroLegible(ficha[COLUMNA_DE_FICHA[campo]]);
    if (bruto === null) {
      origen[campo] = "maestro";
      continue;
    }
    if (campo === "crudeProteinDmPct") {
      if (protein.valor === null) {
        origen[campo] = "maestro";
        continue;
      }
      perfil[campo] = protein.valor;
      origen[campo] = "ficha";
      continue;
    }
    perfil[campo] = round2(bruto);
    origen[campo] = "ficha";
  }
  return { perfil, origen, escala: protein.escala };
}

/** Cómo se llama cada columna en la pantalla: el productor no lee claves de tabla. */
export const ETIQUETA_DE_CAMPO: Record<(typeof CAMPOS_DE_FICHA)[number], string> = {
  dryMatterPct: "materia seca",
  crudeProteinDmPct: "proteína",
  energyKcalKgDm: "energía",
  calciumDmPct: "calcio",
  availablePhosphorusDmPct: "fósforo disponible",
  crudeFiberDmPct: "fibra",
  lysineDigDmPct: "lisina",
  metCysDigDmPct: "met+cis",
};

/** Lo que la pantalla necesita del origen de una fila (`OrigenAplicado` en el calculador, estructural acá). */
export interface OrigenDeFichaLegible {
  nombreFicha: string;
  escala: EscalaProteina;
  proteinaConvertida: boolean;
  deFicha: readonly (typeof CAMPOS_DE_FICHA)[number][];
  materiaSecaPct: number | null;
}

const DECIMAL = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 1 });

/** «proteína y materia seca», «proteína, fibra y energía»: la conjunción final, no una coma de más. */
function listaEnEspañol(items: readonly string[]): string {
  return items.length === 1
    ? items[0]
    : `${items.slice(0, -1).join(", ")} y ${items[items.length - 1]}`;
}

/**
 * Texto del origen de una fila de la mezcla. Devuelve `null` cuando la ficha no aportó ningún nutriente, para
 * que la pantalla no le ponga etiqueta «ficha» a una fila que salió completa del catálogo curado.
 *
 * El divisor va escrito a propósito: la conversión de proteína en fresco a materia seca es el único número del
 * resolutor que cambia la mezcla sin que se vea, y quien revisa tiene que poder rechazarlo con la etiqueta del
 * saco en la mano.
 */
export function describirOrigenDeFicha(origen: OrigenDeFichaLegible | null): {
  etiqueta: string;
  campos: string[];
  detalle: string;
} | null {
  if (!origen || origen.deFicha.length === 0) return null;
  const campos = origen.deFicha.map((c) => ETIQUETA_DE_CAMPO[c]);
  const lista = listaEnEspañol(campos);
  const convertida = origen.proteinaConvertida && origen.materiaSecaPct !== null
    ? `, con su ${DECIMAL.format(origen.materiaSecaPct)} % de materia seca`
    : "";
  return {
    etiqueta: ETIQUETA_DE_DUENO.ficha,
    campos,
    detalle: `Ficha «${origen.nombreFicha}»: aporta ${lista}`
      + `${convertida ? `; la proteína pasada a base materia seca${convertida}` : ""}.`,
  };
}

/**
 * Quién afirmó un número. `publicado` es el caso que no se podía nombrar antes de la fusión: el valor no estaba
 * en ninguna columna y salió del rango que la fuente publicó para esa clase.
 */
export type DuenoDeNumero = "ficha" | "catalogo" | "publicado";

/** Cómo se le dice a cada dueño en la pantalla. Vocabulario único: las dos calculadoras muestran lo mismo. */
export const ETIQUETA_DE_DUENO: Record<DuenoDeNumero, string> = {
  ficha: "tu ficha",
  catalogo: "catálogo curado",
  publicado: "rango publicado",
};

/**
 * Orden de lectura: primero lo que el productor digitó —es lo que él puede corregir—, luego lo curado por la
 * app y al final lo que solo se pudo rescatar de un rango publicado, que es el eslabón más débil.
 */
const ORDEN_DE_DUENOS: readonly DuenoDeNumero[] = ["ficha", "catalogo", "publicado"];

/** La fila de procedencia que arma el calculador, reducida a lo que alcanza para escribirla. */
export interface ProcedenciaLegible {
  nombre: string;
  campos: Partial<Record<FichaCampo, DuenoDeNumero>>;
  citas: Partial<Record<FichaCampo, string>>;
  rangoPublicado: string | null;
}

/** Uno de los números de la fila: con qué nombre, de quién es y con qué documento se puede revisar. */
export interface NumeroAtribuido {
  campo: string;
  dueno: string;
  cita: string | null;
}

/**
 * Frase y desglose de quién afirmó cada número de una fila de la mezcla. `null` cuando la fila no llegó a tener
 * ningún número atribuido: sin dueño no hay nada que declarar, y escribir «catálogo» sobre un hueco sería
 * afirmar que alguien lo midió.
 *
 * La cita se omite para lo que salió de la ficha del productor aunque el maestro traiga un documento pegado:
 * achacarle a NRC lo que él digitó en el saco inventaría una procedencia, que es el error que la fusión vino a
 * cerrar. `documentos` es la misma información agrupada por documento —uno se cita una vez, no ocho— y
 * `rangoPublicado` trae la cláusula completa de donde el motor tomó el número: sin ella «rango» no se puede ir a
 * revisar.
 */
export function describirProcedenciaDeFila(fila: ProcedenciaLegible | null | undefined): {
  numeros: NumeroAtribuido[];
  documentos: Array<{ campos: string; cita: string | null }>;
  texto: string;
  rangoPublicado: string | null;
} | null {
  if (!fila) return null;
  const entradas = Object.entries(fila.campos) as [FichaCampo, DuenoDeNumero][];
  if (entradas.length === 0) return null;

  const grupos = ORDEN_DE_DUENOS
    .map((dueno) => ({ dueno, campos: entradas.filter(([, d]) => d === dueno) }))
    .filter((g) => g.campos.length > 0);
  const citaDe = (campo: FichaCampo, dueno: DuenoDeNumero): string | null =>
    dueno === "ficha" ? null : (fila.citas[campo] ?? null);

  return {
    texto: grupos
      .map((g) => `${listaEnEspañol(g.campos.map(([c]) => ETIQUETA_DE_CAMPO[c]))}: ${ETIQUETA_DE_DUENO[g.dueno]}`)
      .join(" · "),
    numeros: grupos.flatMap((g) => g.campos.map(([campo, dueno]) => ({
      campo: ETIQUETA_DE_CAMPO[campo],
      dueno: ETIQUETA_DE_DUENO[dueno],
      cita: citaDe(campo, dueno),
    }))),
    // Un saco puede citar el mismo documento en siete nutrientes: nombrarlo siete veces convierte la auditoría
    // en ruido. Se agrupa por dueño y documento, en el orden en que se leyeron los números.
    documentos: grupos.flatMap((g) => {
      if (g.dueno === "ficha") return [];
      const porCita = new Map<string | null, string[]>();
      for (const [campo, dueno] of g.campos) {
        const cita = citaDe(campo, dueno);
        porCita.set(cita, [...(porCita.get(cita) ?? []), ETIQUETA_DE_CAMPO[campo]]);
      }
      return [...porCita].map(([cita, campos]) => ({ campos: listaEnEspañol(campos), cita }));
    }),
    rangoPublicado: fila.rangoPublicado?.trim() || null,
  };
}
