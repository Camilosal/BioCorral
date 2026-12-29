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

/**
 * Quién afirmó un número. `publicado` es el caso que no se podía nombrar antes de la fusión: el valor no estaba
 * en ninguna columna y salió del rango que la fuente publicó para esa clase.
 */
export type DuenoDeNumero = "ficha" | "catalogo" | "publicado";
