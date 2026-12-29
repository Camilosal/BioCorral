/**
 * Tandas de curación del maestro de alimentos (el vehículo es `scripts/curar-maestro-alimentos.ts`).
 *
 * Por qué vive en `src/lib` y no en el script: las dos funciones que deciden cómo se fusiona la procedencia
 * (`fusionarVeredicto`, `extenderRango`) son contrato, no utilería de consola. Una tanda que reescribiera el
 * veredicto completo borraría las cláusulas de los campos que no se tocan — MS, proteína, calcio, lisina — y
 * eso es perder auditoría por conveniencia del script. Aquí queda la regla, con prueba propia.
 *
 * Convención de energía por familia (oleada 27-dic-2026):
 * - `EM: tabla (…)` = ensayo aviar de la MISMA forma que declara la fila.
 * - `EM: proxy (…)` = el número no viene de un ensayo aviar de esta forma. Dos motivos, escritos en la
 *   cláusula: base de otra especie (DE/MEn de cerdo o conejo) o forma distinta (ensayo en harina aplicado a
 *   la fila fresca). Lo segundo es legítimo porque la columna guarda kcal por kilo de **materia seca**: el
 *   ensayo publicado ya es por kilo de MS, así que secar o no secar no cambia el número, solo cambia cuántos
 *   kilos tal cual hay que dar.
 * - Toda fila `proxy` lleva `evidence_quality = 'PROXY'`, que es el marcador que ya existía en el catálogo
 *   (IG-007 y siete más) y el único que la interfaz puede mostrar sin cambiar contratos.
 * - Nunca se infla un número: si la fuente no declara si su cifra es base MS o base tal cual, se fija el
 *   extremo bajo del intervalo publicado y se dice por qué (moringa, leucaena).
 * - La base del número tiene que ser aviar. El ruling A-9 (`docs/plan-formulador-dietas-a-rulings.md`) declara
 *   la columna AMEn de gallo, y el LP lee esa columna como energía metabolizable para todas las especies. Un
 *   DE/MEn de cerdo o conejo no es un proxy legítimo acá: en la única matriz donde el catálogo tiene ambas
 *   cifras del mismo alimento (plátano deshidratado, IG-052) el DE de cerdo 15,1 excede al AMEn de ave 13,1 en
 *   un 15 %. Por eso **IG-061 (hojas de batata, solo MEn de cerdo 6,8 *) e IG-069 (nacedero, solo DE de cerdo
 *   7,6 * / DE de conejo 7,8)** quedaron fuera del repaso por familia de esta tanda: mientras su única cifra
 *   publicada fuera de cerdo, no había número legítimo que poner. Después aparecieron ensayos de ave y las dos
 *   filas recibieron número —IG-069 2 310,00 en `drizzle/0067` y IG-061 2 672,44 en `drizzle/0068`—, pero esos
 *   archivos escribieron la columna sin tocar la cláusula `EM`, que se quedó en `no_generalizable`. Ese es el
 *   defecto que cierra `drizzle/0071`: las tres instancias medían el mismo número con un veredicto que lo
 *   desautorizaba. Las citas verificadas para ellas quedan en el histórico de este archivo.
 *
 * Los factores usados son los del catálogo: 1 MJ/kg MS = 238,846 kcal/kg MS. Las fichas de Feedipedia
 * marcan con `*` el promedio «obtenido por ecuación»; cuando el único dato disponible está estrellado se
 * escribe en la cláusula, no se omite.
 *
 * Tanda de PERFIL (oleada 28-dic-2026, `TANDAS.concentrados`): un `FilaPerfil` escribe varias celdas de una
 * fila, cada una con su propia cita, su cláusula y su grado de confianza. El vocabulario de confianza es
 * cerrado y viaja en la primera palabra de la cláusula, que es lo que la ficha pinta:
 * - `etiqueta de fabricante` → `GARANTÍA DE ETIQUETA`: el número está publicado como garantía de un producto
 *   o de una guía técnica citable. Basta un documento.
 * - `típico multi-fuente` → `TÍPICO MULTI-FUENTE`: valor promedio de la CATEGORÍA (no de un saco), afirmado
 *   solo cuando dos documentos distintos lo respaldan y el intervalo publicado queda en `published_range`.
 * - `proxy` → `PROXY`: el número viene de otra forma, otra especie o una estimación declarada.
 * La `evidence_quality` de la fila es el TIER MÁS DÉBIL entre sus celdas: una fila con dos celdas típicas y
 * una proxy es PROXY, porque el producto se juzga por el eslabón flojo y la ficha no puede prometer más de lo
 * que cada número tiene. `no_generalizable` deja de ser una celda vacía: se convierte en cláusula pegada a un
 * valor publicable, que es lo que devuelve la fila al LP sin mentir sobre su procedencia.
 */
import { TANDA_CONCENTRADOS } from "@/lib/feeding/feed-master-curation-concentrados";
import { CELDA_NUTRICIONAL, CLAVE_DE_FUENTE } from "@/lib/feeding/feed-master-fields";


export interface FilaCurada {
  ig: string;
  nombre: string;
  /** kcal por kilo de materia seca, ya convertidas (MJ x 238,846, redondeado). */
  kcalKgDm: number;
  /** Va literal en `field_sources.energy`: host/ruta + celda citada + autor/año. */
  fuente: string;
  /** Cláusula «EM: …» completa. Reemplaza a la que hubiera, el resto del veredicto se conserva. */
  emClause: string;
  /** Frase de rango que se añade a `published_range`; no reemplaza lo publicado para otros campos. */
  rango: string;
  /** `TABLA PARCIAL` si es ensayo aviar de esta forma; `PROXY` si el número viene de otra base o forma. */
  calidad: string;
  /** Fecha de la sesión de curación, va en `composition_reviewed_at` (`AAAA-MM-DD`). */
  sesion: string;
}

const SESION = "2026-12-27";

export type CampoCelda = (typeof CELDA_NUTRICIONAL)[number];

/** tiers de confianza que este vehículo sabe escribir, del más fuerte al más débil. */
export const CALIDADES_PERFIL = ["GARANTÍA DE ETIQUETA", "TÍPICO MULTI-FUENTE", "PROXY"] as const;
export type CalidadPerfil = (typeof CALIDADES_PERFIL)[number];

/**
 * Cómo se llama cada columna dentro de `field_verdict`. No es un invento de esta tanda: son los diez prefijos
 * con los que el maestro ya está escrito (medido en CI: MS 126, PB 126, EM 126, Ca 126, P total 126,
 * P disp 126, Lis 126, Met+Cys 126, Grasa 125, Fibra 125). Usar otro nombre duplicaría la cláusula en vez de
 * reemplazar el `no_generalizable`, que es el texto que la ficha pinta como razón del hueco.
 */
export const PREFIJO_DE_CLAUSULA: Record<CampoCelda, string> = {
  dryMatterPct: "MS", crudeProteinDmPct: "PB", energyKcalKgDm: "EM", calciumDmPct: "Ca",
  availablePhosphorusDmPct: "P disp", totalPhosphorusDmPct: "P total", lysineDigDmPct: "Lis",
  metCysDigDmPct: "Met+Cys", fatDmPct: "Grasa", crudeFiberDmPct: "Fibra",
};

/** Una celda del perfil: el valor, la cita que lo respalda y la cláusula que lo explica en la ficha. */
export interface CeldaPerfil {
  /**
   * En la unidad de la columna: `dryMatterPct` es % tal cual, el resto es % sobre materia seca y
   * `energyKcalKgDm` es kcal/kg MS ya convertida. El guard normaliza a dos decimales, así que un valor
   * escrito con coma (`88,5`) no es un número para `Number()` y el envío se rechaza.
   */
  valor: number;
  /** Va literal en `field_sources[CLAVE_DE_FUENTE[campo]]`. Debe traer la ruta del documento; dos, si el tier es típico. */
  fuente: string;
  /** Cláusula `<prefijo>: <tier> (…)` completa. Reemplaza a la que hubiera para ese prefijo. */
  clause: string;
  /** Frase de intervalo publicado que se añade a `published_range`. */
  rango?: string;
}

/** Fila de una tanda que afirma varios nutrientes de una vez (concentrados, subproductos, mezclas). */
export interface FilaPerfil {
  ig: string;
  nombre: string;
  /** URL del documento principal; va en `source_url`, que el guard exige junto con la fuente por campo. */
  url: string;
  /** Tier más débil entre las celdas escritas (`validarFilaPerfil` lo comprueba). */
  calidad: string;
  sesion: string;
  celdas: Partial<Record<CampoCelda, CeldaPerfil>>;
  /** Nota larga de la fila, va a `composition_notes`. Omite la clave si no viene. */
  notas?: string;
}

/** Lo que `armarPatch` necesita leer de la fila. Estructural y no `FilaMaestro` para no arrastrar el guard. */
export interface FilaParaPatch {
  publishedRange?: string | null;
  fieldVerdict?: string | null;
  /** Ya normalizada (`normalizarFuentesPorCampo`): este módulo no puede importar `feed-master-editable`. */
  fieldSources?: Record<string, string> | null;
}

/** Fila de cualquier tanda: una celda de energía, o un perfil multi-campo. */
export type EntradaDeTanda = FilaCurada | FilaPerfil;


/**
 * Parte el veredicto en cláusulas, cortando solo en los `;` que están fuera de paréntesis.
 *
 * Separar por `;` a secas —como hacía esta función— rompe los veredictos reales: una cláusula larga explica su
 * base dentro del paréntesis y ahí mismo usa `;` («EM: no_generalizable (ficha X; solo DE de cerdo)»). El corte
 * dejaba la segunda mitad convertida en cláusula huérfana, con el paréntesis colgando y citando como afirmación
 * independiente lo que era una salvedad. Medido en CI: 7 de las 13 filas de la tanda quedaron desbalanceadas.
 */
function dividirClausulas(texto: string): string[] {
  const partes: string[] = [];
  let actual = "";
  let profundidad = 0;
  for (const c of texto) {
    if (c === "(") profundidad++;
    else if (c === ")") profundidad = Math.max(0, profundidad - 1);
    if (c === ";" && profundidad === 0) {
      partes.push(actual);
      actual = "";
      continue;
    }
    actual += c;
  }
  partes.push(actual);
  return partes.map((p) => p.trim()).filter(Boolean);
}

/**
 * Reemplaza la cláusula del campo que trae la cláusula nueva y deja intactas las demás.
 *
 * El veredicto es una lista de cláusulas separadas por `;` en el estilo de la tanda D3 (`MS: …; PB: …; EM:
 * …; Ca: …`). Antes esta función buscaba a mano el prefijo `EM:` —suficiente mientras solo existía la tanda de
 * energía— y una tanda de perfil que escribiera `PB:` no reemplazaba nada: añadía una segunda cláusula y el
 * `no_generalizable` viejo seguía vivo, o sea la ficha mostrando dos afirmaciones del mismo nutriente. Ahora el
 * prefijo se deriva de la cláusula que llega, así que la firma sirve a los diez campos sin que cada tanda
 * tenga que recordar cómo se llama el suyo. Si la fila no tenía cláusula para ese prefijo, se añade al final:
 * es el caso de las filas curadas antes de que el veredicto cubriera todos los campos.
 */
export function fusionarVeredicto(veredictoActual: string | null | undefined, nuevaClause: string): string {
  const actual = (veredictoActual ?? "").trim();
  if (!actual) return nuevaClause;
  const partes = dividirClausulas(actual);
  const prefijo = prefijoDeClause(nuevaClause);
  const i = prefijo === null ? -1 : partes.findIndex((p) => prefijoDeClause(p) === prefijo);
  if (i === -1) partes.push(nuevaClause);
  else partes[i] = nuevaClause;
  return partes.join("; ");
}

/**
 * Nombre del campo que una cláusula documenta: lo que va antes de su primer `:` **fuera de paréntesis**, en
 * minúsculas. El paréntesis importa porque una cláusula real explica su base ahí dentro y puede llevar dos
 * puntos («P disp: no_generalizable (ratio Ca:P 1,2:1)»); cortar por el primero deja el prefijo correcto y
 * partir por el último lo convertiría en prosa.
 */
function prefijoDeClause(clause: string): string | null {
  let profundidad = 0;
  for (let i = 0; i < clause.length; i++) {
    const c = clause[i];
    if (c === "(") profundidad++;
    else if (c === ")") profundidad = Math.max(0, profundidad - 1);
    else if (c === ":" && profundidad === 0) {
      const cabeza = clause.slice(0, i).trim().toLowerCase();
      return cabeza === "" ? null : cabeza;
    }
  }
  return null;
}

/**
 * Añade la frase de energía al rango publicado sin duplicarla. Idempotente: relanzar la misma tanda sobre la
 * misma fila devuelve el mismo `published_range`, que es lo que permite que el script la cuente como
 * «sin cambio» en vez de escribir historia falsa.
 */
export function extenderRango(rangoActual: string | null | undefined, frase: string): string {
  const actual = (rangoActual ?? "").trim();
  if (!frase.trim()) return actual;
  if (actual.includes(frase.trim())) return actual;
  return actual ? `${actual}; ${frase.trim()}` : frase.trim();
}

/**
 * El `patch` que la pantalla enviaría por esta fila: los números y la procedencia que los respalda.
 *
 * Vive acá y no en el script porque es contrato: decide qué columnas se tocan y cuáles se conservan, y eso se
 * prueba sin base de datos. Veredicto, rango y fuentes se FUSIONAN con lo que ya tiene la fila, no se
 * reemplazan. Cada cláusula del veredicto cubre un campo y cada clave de `field_sources` documenta uno; una
 * tanda de energía solo puede hablar de energía y una de perfil solo de sus celdas: escribir cualquiera de las
 * tres columnas desde cero habría borrado la auditoría de los campos que no se tocan, que es justo lo que
 * `describeValueProvenance` muestra en la ficha de la granja.
 */
export function armarPatch(entrada: EntradaDeTanda, fila: FilaParaPatch): Record<string, unknown> {
  return "celdas" in entrada ? armarPatchPerfil(entrada, fila) : armarPatchEnergia(entrada, fila);
}

function armarPatchEnergia(entrada: FilaCurada, fila: FilaParaPatch): Record<string, unknown> {
  return {
    energyKcalKgDm: String(entrada.kcalKgDm),
    publishedRange: extenderRango(fila.publishedRange, entrada.rango),
    fieldVerdict: fusionarVeredicto(fila.fieldVerdict, entrada.emClause),
    // Objeto, no cadena: `validarEnvioMaestro` normaliza con `normalizarFuentesPorCampo`, que acepta ambas
    // formas pero no debe tener que adivinar; la ruta recibe el objeto directo del JSON del navegador.
    fieldSources: { ...(fila.fieldSources ?? {}), energy: entrada.fuente },
    compositionReviewedAt: entrada.sesion,
    evidenceQuality: entrada.calidad,
  };
}

/**
 * Perfil en varias celdas. Se recorre en el orden de `CELDA_NUTRICIONAL`, no en el de las claves del objeto:
 * el orden de inserción del archivo fuente no puede decidir cómo se leen las cláusulas en la ficha ni qué
 * rango se pinta primero.
 */
function armarPatchPerfil(entrada: FilaPerfil, fila: FilaParaPatch): Record<string, unknown> {
  const fuentes: Record<string, string> = { ...(fila.fieldSources ?? {}) };
  let veredicto = fila.fieldVerdict ?? null;
  let rango = fila.publishedRange ?? null;
  const patch: Record<string, unknown> = {
    // `source_url` viaja porque las celdas de un perfil NACEN sobre una fila que no tiene cita útil (medido:
    // las doce del pin de honestidad apuntan a la portada del fabricante). Sin esta clave, `fuenteCubre`
    // rechazaría cada celda nueva por «sin fuente», aunque su cita esté en `field_sources`.
    sourceUrl: entrada.url,
    compositionReviewedAt: entrada.sesion,
    evidenceQuality: entrada.calidad,
  };
  for (const campo of CELDA_NUTRICIONAL) {
    const celda = entrada.celdas[campo];
    if (!celda) continue;
    patch[campo] = String(celda.valor);
    fuentes[CLAVE_DE_FUENTE[campo]] = celda.fuente;
    veredicto = fusionarVeredicto(veredicto, celda.clause);
    if (celda.rango) rango = extenderRango(rango, celda.rango);
  }
  patch.fieldSources = fuentes;
  patch.fieldVerdict = veredicto;
  patch.publishedRange = rango;
  // La nota habla de la FILA y el veredicto de cada número: la ficha muestra `composition_notes` como la
  // aclaración larga, que es donde cabe «valor típico de la categoría, no la garantía del saco».
  if (entrada.notas) patch.compositionNotes = entrada.notas;
  return patch;
}

/** Una cita reconocible: host con ruta. `nrc.nationalacademies.org` solo no cuenta, tiene que ser el documento. */
const CITA_CON_RUTA = /[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.[a-z]{2,}\/\S+/gi;

function sinParenthesis(cadena: string): boolean {
  return (cadena.match(/\(/g) ?? []).length === (cadena.match(/\)/g) ?? []).length;
}

/** El tier que una cláusula se autoatribuye, por su primera palabra después del prefijo. */
function tierDeClause(clause: string): CalidadPerfil | null {
  const m = /^[^:]+:\s*([\wáéíóúñ-]+)/i.exec(clause);
  if (!m) return null;
  const palabra = m[1].toLowerCase();
  if (palabra.startsWith("etiqueta")) return "GARANTÍA DE ETIQUETA";
  if (palabra.startsWith("típico") || palabra.startsWith("tipico")) return "TÍPICO MULTI-FUENTE";
  if (palabra.startsWith("proxy")) return "PROXY";
  return null;
}

/**
 * Revisa la forma de una fila de perfil antes de tocar la base.
 *
 * Por qué no basta el guard de escritura: `validarEnvioMaestro` exige que toda celda que nace tenga cita, y la
 * tiene; lo que no puede saber es si la cita sostiene la palabra que la cláusula promete. «típico
 * multi-fuente» con un solo documento es exactamente el tipo de afirmación inflada que este incremento existe
 * para dejar de hacer, y entraría al maestro con historia firmada y fecha de consulta. Devuelve textos en vez
 * de lanzar para que el script los acumule en `fallidas` con la fila nombrada.
 */
export function validarFilaPerfil(entrada: FilaPerfil): string[] {
  const errores: string[] = [];
  if (!/^IG-\d{3}$/.test(entrada.ig)) errores.push(`${entrada.ig}: el id no tiene la forma IG-### del maestro`);
  if (entrada.nombre.trim().length < 4) errores.push(`${entrada.ig}: falta el nombre de la fila`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(entrada.sesion)) {
    errores.push(`${entrada.ig}: la fecha de sesión debe ser AAAA-MM-DD`);
  }
  if (!/^https?:\/\/\S+$/i.test(entrada.url)) {
    errores.push(`${entrada.ig}: la url de la fila debe empezar por http:// o https://`);
  }
  const claves = Object.keys(entrada.celdas);
  if (claves.length === 0) errores.push(`${entrada.ig}: la fila de perfil no escribe ninguna celda`);
  if (!CALIDADES_PERFIL.includes(entrada.calidad as CalidadPerfil)) {
    errores.push(`${entrada.ig}: calidad de evidencia "${entrada.calidad}" fuera de los tiers ${CALIDADES_PERFIL.join(", ")}`);
  }
  const debiles: CalidadPerfil[] = [];
  for (const campo of claves) {
    if (!(CELDA_NUTRICIONAL as readonly string[]).includes(campo)) {
      errores.push(`${entrada.ig}: ${campo} no es una de las diez celdas nutricionales curables`);
      continue;
    }
    const celda = entrada.celdas[campo as CampoCelda]!;
    const citas = new Set((celda.fuente.match(CITA_CON_RUTA) ?? []).map((c) => c.toLocaleLowerCase()));
    if (citas.size === 0) {
      errores.push(`${entrada.ig}: ${campo} nace sin ninguna cita con ruta en la fuente del campo`);
    }
    const tier = tierDeClause(celda.clause);
    if (tier === null) {
      errores.push(`${entrada.ig}: la cláusula de ${campo} debe abrir con uno de los tiers `
        + `${CALIDADES_PERFIL.join(", ")} después del prefijo`);
    } else {
      debiles.push(tier);
      if (tier === "TÍPICO MULTI-FUENTE" && citas.size < 2) {
        errores.push(`${entrada.ig}: ${campo} se afirma TÍPICO MULTI-FUENTE con una sola cita; el tier exige `
          + "dos documentos distintos y, si no los hay, la cláusula dice proxy");
      }
    }
    const prefijo = PREFIJO_DE_CLAUSULA[campo as CampoCelda];
    if (!celda.clause.startsWith(`${prefijo}:`)) {
      errores.push(`${entrada.ig}: la cláusula de ${campo} debe empezar por «${prefijo}:», `
        + "que es como el maestro nombra ese nutriente");
    }
    for (const [nombre, texto] of [["cláusula", celda.clause], ["rango", celda.rango ?? ""]] as const) {
      if (texto && !sinParenthesis(texto)) {
        errores.push(`${entrada.ig}: el ${nombre} de ${campo} deja paréntesis sin cerrar`);
      }
    }
    if (!Number.isFinite(celda.valor) || celda.valor <= 0) {
      errores.push(`${entrada.ig}: ${campo} no tiene un valor numérico positivo`);
    } else if (campo === "energyKcalKgDm" && (celda.valor < 600 || celda.valor > 4500)) {
      errores.push(`${entrada.ig}: energía ${celda.valor} kcal/kg MS está fuera del rango de un alimento`);
    } else if (campo !== "energyKcalKgDm" && celda.valor > 100) {
      errores.push(`${entrada.ig}: ${campo} = ${celda.valor} % pasa del techo de 100 del guard`);
    }
  }
  // La fila se juzga por su eslabón más flojo: una celda proxy convierte la fila en PROXY aunque las otras
  // cuatro tengan etiqueta. Escribir el tier fuerte sería afirmar en la pantalla más confianza de la que hay.
  if (debiles.length > 0) {
    const masDebil = CALIDADES_PERFIL[Math.max(...debiles.map((t) => CALIDADES_PERFIL.indexOf(t)))];
    if (entrada.calidad !== masDebil) {
      errores.push(`${entrada.ig}: la calidad declarada "${entrada.calidad}" no es la más débil de sus celdas `
        + `(${[...new Set(debiles)].join(", ")}), que debería ser ${masDebil}`);
    }
  }
  return errores;
}

export const TANDA_ENERGIA: FilaCurada[] = [

  {
    ig: "IG-039", nombre: "Batata / camote raíz fresca", kcalKgDm: 3463,
    fuente: "feedipedia.org/node/12680, poultry nutritive values: AMEn cockerel | MJ/kg DM | 14.5 | 0.1 | 14.3 | 14.8 | 15",
    emClause: "EM: proxy (14,5 x 238,846 = 3463 kcal/kg MS; es el AMEn de gallo medido en batata DESHIDRATADA (n=15, rango 14,3-14,8) aplicado a la fila fresca. La columna guarda kcal por kilo de materia seca y la ficha publica por kilo de MS, asi que la forma no altera el numero; lo que cambia es cuanto tal cual hay que dar, y eso lo hace el %MS de esta fila. El gemelo deshidratado (IG-040) ya tenia este mismo valor)",
    rango: "AMEn gallo 14,3-14,8 MJ/kg MS (n=15) ensayado en batata deshidratada",
    calidad: "PROXY", sesion: SESION,
  },
  {
    ig: "IG-052", nombre: "Plátano verde fresco", kcalKgDm: 3129,
    fuente: "feedipedia.org/node/683, Plantain banana fruits, dehydrated: AMEn broiler | MJ/kg DM | 13.1 | | 12.7 | 13.5 | 2",
    emClause: "EM: proxy (13,1 x 238,846 = 3129 kcal/kg MS; AMEn de pollo medido en platano deshidratado (n=2) aplicado a la fruta verde por base MS. Es deliberadamente bajo: la misma ficha da DE de cerdo 14,4 MJ/kg MS (12,8-14,4, n=2) para fruto inmaduro fresco y 15,1 para el deshidratado, y ahi se puede comparar directo - en ESA matriz el DE de cerdo excede al AMEn de ave en un 15 %. Toda la familia Musa del catalogo queda en 3129 por esa razon)",
    rango: "AMEn pollo 12,7-13,5 MJ/kg MS (n=2) en platano deshidratado; DE cerdo 12,8-14,4 (n=2) en fruto inmaduro fresco",
    calidad: "PROXY", sesion: SESION,
  },
  {
    ig: "IG-053", nombre: "Plátano verde pelado", kcalKgDm: 3129,
    fuente: "feedipedia.org/node/683, Plantain banana fruits, dehydrated: AMEn broiler | MJ/kg DM | 13.1 | | 12.7 | 13.5 | 2",
    emClause: "EM: proxy (13,1 x 238,846 = 3129 kcal/kg MS; mismo ancla de la familia Musa que IG-052: AMEn de pollo del platano deshidratado (n=2). La pulpa verde pelada publica DE de cerdo 15,3 MJ/kg MS y MEn de cerdo 15,0, o sea un numero mas alto que el que se fija aqui; se mantiene el valor aviar medido y no el de cerdo)",
    rango: "DE cerdo 15,3 y MEn cerdo 15,0 MJ/kg MS en fruto inmaduro sin cascara; AMEn pollo 12,7-13,5 (n=2) en platano deshidratado",
    calidad: "PROXY", sesion: SESION,
  },
  {
    ig: "IG-098", nombre: "Banano maduro entero", kcalKgDm: 3129,
    fuente: "feedipedia.org/node/683, Plantain banana fruits, dehydrated: AMEn broiler | MJ/kg DM | 13.1 | | 12.7 | 13.5 | 2",
    emClause: "EM: proxy (13,1 x 238,846 = 3129 kcal/kg MS; ancla de la familia Musa, ensayada en platano deshidratado. La ficha de banano maduro entero solo publica DE de cerdo 14,2 MJ/kg MS (12,4-14,2, n=2) y MEn de cerdo 13,8, ambos con energia de cerdo: se toma el valor aviar de la familia, que queda por debajo)",
    rango: "DE cerdo 12,4-14,2 MJ/kg MS (n=2) y MEn cerdo 13,8 en banano maduro entero; AMEn pollo 12,7-13,5 (n=2) en platano deshidratado",
    calidad: "PROXY", sesion: SESION,
  },
  {
    ig: "IG-099", nombre: "Banano maduro sin cáscara", kcalKgDm: 3129,
    fuente: "feedipedia.org/node/683, Plantain banana fruits, dehydrated: AMEn broiler | MJ/kg DM | 13.1 | | 12.7 | 13.5 | 2",
    emClause: "EM: proxy (13,1 x 238,846 = 3129 kcal/kg MS; ancla de la familia Musa. La pulpa madura sin cascara publica DE de cerdo 15,2 MJ/kg MS por ecuacion, 23 % mas alta que el numero fijado: en esa familia el DE de cerdo y el AMEn de ave difieren bastante y se prefiere el aviar. Ojo: esta fila sigue sin calcio publicado, o sea no entra al LP aunque ya tenga energia)",
    rango: "DE cerdo 15,2 MJ/kg MS (sin cascara, maduro, por ecuacion); AMEn pollo 12,7-13,5 (n=2) en platano deshidratado",
    calidad: "PROXY", sesion: SESION,
  },
  {
    ig: "IG-054", nombre: "Moringa hojas frescas", kcalKgDm: 2205,
    fuente: "alice.cnptia.embrapa.br/handle/doc/794778 (Moringa oleifera, hoja: 'The AME and AMEn values of moringa leaf meal ranged from 2557 to 2868 Kcal/kg and 2205 to 2479 Kcal/kg', metodo Matterson en pollos)",
    emClause: "EM: proxy (2205 kcal/kg MS = extremo bajo del AMEn publicado para harina de hoja de moringa, intervalo 2205-2479. La tabla del articulo no declara si la cifra es base MS o base tal cual; con MS 89,6 % la diferencia seria +12 %, y en vez de inflar el numero se fija el bajo. El ensayo es de hoja deshidratada y esta fila es fresca, trasladado por base MS)",
    rango: "AMEn 2205-2479 kcal/kg y AME 2557-2868 kcal/kg en harina de hoja de moringa; GE 15,82 MJ/kg MS (=3779) declarada si en base MS",
    calidad: "PROXY", sesion: SESION,
  },
  {
    ig: "IG-055", nombre: "Moringa hojas deshidratadas", kcalKgDm: 2205,
    fuente: "alice.cnptia.embrapa.br/handle/doc/794778 (Moringa oleifera, hoja: 'The AME and AMEn values of moringa leaf meal ranged from 2557 to 2868 Kcal/kg and 2205 to 2479 Kcal/kg', metodo Matterson en pollos)",
    emClause: "EM: proxy (2205 kcal/kg MS; el ensayo es de harina de hoja, o sea de esta misma forma, pero se marca proxy porque la tabla no declara la base del numero y no se quiere afirmar un valor inflado. Si fuera base tal cual, el equivalente en MS seria 2461: el intervalo publicado 2205-2479 cubre las dos lecturas)",
    rango: "AMEn 2205-2479 kcal/kg en harina de hoja de moringa (n de aves: pollos de cuello desnudo en crecimiento)",
    calidad: "PROXY", sesion: SESION,
  },
  {
    ig: "IG-056", nombre: "Morera blanca hojas frescas", kcalKgDm: 1338,
    fuente: "feedipedia.org/node/123, White mulberry leaf meal (MS 90,5 %, n=7): AMEn broiler | MJ/kg DM | 5.6 * y AMEn cockerel 5.7 * (asterisco = promedio obtenido por ecuacion)",
    emClause: "EM: proxy (5,6 x 238,846 = 1338 kcal/kg MS; AMEn de pollo de la hoja de morera deshidratada, valor medio por ecuacion en la ficha. Hay ensayos medidos reportados mas altos (7,52 MJ/kg MS en pollos y 7,62 en gallinas), pero no los verifique en la fuente primaria y por eso quedan solo en el rango, no en la celda. Aplicado a la hoja fresca por base MS)",
    rango: "AMEn pollo 5,6 MJ/kg MS por ecuacion; ensayos medidos citados en la literatura 7,52-7,62 MJ/kg MS; DE cerdo 11,0 * y MEn conejo 9,2 *",
    calidad: "PROXY", sesion: SESION,
  },
  {
    ig: "IG-057", nombre: "Morera negra follaje fresco", kcalKgDm: 1338,
    fuente: "feedipedia.org/node/123, White mulberry leaf meal: AMEn broiler | MJ/kg DM | 5.6 * (aplicado a Morus nigra por genero: no hay ficha propia de morera negra)",
    emClause: "EM: proxy (5,6 x 238,846 = 1338 kcal/kg MS; valor de la hoja deshidratada de Morus alba trasladado a morera negra por genero y por base MS. Es la regla de esta tanda: cuando la ficha publicada es del grupo y no del elemento especifico, se dice en la clause y la calidad queda PROXY)",
    rango: "AMEn pollo 5,6 MJ/kg MS (Morus alba, por ecuacion); sin ficha propria de Morus nigra",
    calidad: "PROXY", sesion: SESION,
  },
  {
    ig: "IG-058", nombre: "Alfalfa parte aérea fresca", kcalKgDm: 908,
    fuente: "feedipedia.org/node/275, Alfalfa, dehydrated: AMEn cockerel | MJ/kg DM | 3.8 | | | | 1",
    emClause: "EM: proxy (3,8 x 238,846 = 908 kcal/kg MS; AMEn medido de pollito en alfalfa deshidratada (n=1), llevado a la parte aerea fresca por base MS. Es bajo y asi se deja: la misma ficha da para la alfalfa fresca DE de cerdo 8,7 MJ/kg MS por ecuacion, y comparar ambas bases en la familia Musa mostro que la energia de cerdo excede a la de ave. Con este numero la alfalfa no compite como fuente de energia, que es lo que dicen los ensayos)",
    rango: "AMEn cockerel 3,8 MJ/kg MS (n=1) en alfalfa deshidratada; parte aerea fresca solo publica ME rumiantes 8,3-11,5 y DE cerdo 8,7 *",
    calidad: "PROXY", sesion: SESION,
  },
  {
    ig: "IG-060", nombre: "Follaje de yuca tratado", kcalKgDm: 1863,
    fuente: "feedipedia.org/node/528, Cassava leaves and foliage (subtabla MS 89,6 %, n=18): AMEn broiler | MJ/kg DM | 7.8 | | | | 1",
    emClause: "EM: tabla (7,8 x 238,846 = 1863 kcal/kg MS; AMEn de pollo de la harina de hoja de yuca, y esta fila es follaje deshidratado tratado - misma forma, asi que no es proxy. Un solo ensayo (n=1) y otras citas llegan a 2826 kcal/kg sin declarar base: por eso la calidad es TABLA PARCIAL y no TABLA)",
    rango: "AMEn broiler 7,8 MJ/kg MS (n=1) en harina de hoja de yuca; ME citada 2826 kcal/kg sin base declarada; DE cerdo 12,5 * y MEn cerdo 11,6 * (n=3)",
    calidad: "TABLA PARCIAL", sesion: SESION,
  },
  {
    ig: "IG-064", nombre: "Azolla fresca", kcalKgDm: 1051,
    fuente: "feedipedia.org/node/565, Azolla (subtabla deshidratada, MS 91,9 %): AMEn broiler | MJ/kg DM | 4.4 | | | | 1",
    emClause: "EM: proxy (4,4 x 238,846 = 1051 kcal/kg MS; AMEn de pollo medido en harina de azolla (n=1), aplicado a la fila fresca por base MS. La misma ficha da DE de cerdo 10,4 MJ/kg MS para la azolla fresca, casi el doble: la cifra aviar es la unica medida del genero y es la que se usa. Es energia baja, coherente con que la azolla aporta proteina y minerales antes que energia)",
    rango: "AMEn broiler 4,4 MJ/kg MS (n=1) en azolla deshidratada; DE cerdo 10,4 MJ/kg MS (n=1) en fresca; GE 16,4-17,0 * MJ/kg MS",
    calidad: "PROXY", sesion: SESION,
  },
  {
    ig: "IG-067", nombre: "Leucaena follaje fresco", kcalKgDm: 676,
    fuente: "cipav.org.co/TAP/TAP/TAP42/4_2_1.pdf y lrrd.org/lrrd15/8/muta158.htm (D'Mello y Thomas, 1978: 'The N-corrected metabolizable energy (ME) for poultry was 2.83 + 0.74 MJ/kg DM')",
    emClause: "EM: proxy (2,83 x 238,846 = 676 kcal/kg MS; AMEn medido en pollos jovenes con hoja de leucaena, desviacion +/- 0,74 MJ. Se fija el promedio medido y no las cifras altas que circulan (2.820 kcal/kg en Thamaga 2021) porque esas vienen de ecuaciones de digestibilidad (Fonnesbeck/Khalil), no de un ensayo de balance. Valor bajo y realista: la mimosina castiga la energia utilizable de esta hoja)",
    rango: "AMEn pollo 2,83 +/- 0,74 MJ/kg MS medido (526-852 en el intervalo de la desviacion); otras citas 2,2 MJ/kg MS; 2,82 Mcal/kg estimado por ecuacion, no medido",
    calidad: "PROXY", sesion: SESION,
  },
];

/**
 * Registro de tandas por nombre, que es como las llama el script (`--tanda=energia`). Las listas se exportan
 * también por su nombre propio porque cada forma tiene su contrato: los pines de la tanda de energía necesitan
 * ver `FilaCurada[]` (con `kcalKgDm` y `emClause`), no la unión, y los de un perfil necesitan `FilaPerfil[]`.
 *
 * Los datos del perfil viven en su propio archivo: las doce filas de concentrados son citas con ruta, cláusula
 * y rango por celda, y mezclar ese cuerpo de citas con las reglas del vehículo haría que una revisión de la
 * tanda tenga que leer doscientas líneas de bibliografía para cambiar una regla. El import es de valor hacia
 * este lado y de tipo hacia el otro, así que no hay ciclo en tiempo de ejecución.
 */
export const TANDAS: Record<string, EntradaDeTanda[]> = { energia: TANDA_ENERGIA, concentrados: TANDA_CONCENTRADOS };
