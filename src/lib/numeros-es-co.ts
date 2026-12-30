/**
 * Números en español de Colombia para las pantallas.
 *
 * Existe porque el mismo campo se escribía en cuatro archivos distintos (`RacionCalculator`,
 * `FormuladorRacionClient`, `public-ration`, `diet-calculator`) y cada copia elegía su propio separador: la
 * pantalla mostraba «62.5 %» al lado de «$112.000», o prometía decimales que luego no formateaba. Un solo
 * módulo fija el idioma (`es-CO`, punto para miles y coma para decimales) y la forma de leer lo que alguien
 * escribió con el separador ya puesto.
 */

const ENTEROS = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 });
const UN_DECIMAL = new Intl.NumberFormat("es-CO", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const DOS_DECIMALES = new Intl.NumberFormat("es-CO", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const MONEDA = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });

const finito = (v: number | null | undefined): v is number => v !== null && Number.isFinite(v);

/** `1500` → `1.500`. `null` o `NaN` salen como `—`: la pantalla no afirma un cero que no existe. */
export const entero = (v: number | null | undefined): string => (finito(v) ? ENTEROS.format(v) : "—");

/** `94.77` → `94,8`. Un decimal: es lo que la balanza y el maestro distinguen. */
export const decimal = (v: number | null | undefined): string => (finito(v) ? UN_DECIMAL.format(v) : "—");

/** `18.534` → `18,53`. Dos decimales: la precisión con la que el maestro declara proteína, calcio o aminoácidos. */
export const concentracion = (v: number | null | undefined): string => (finito(v) ? DOS_DECIMALES.format(v) : "—");

/** `2600` → `$ 2.600` (con el espacio fino que publica `es-CO`, no con el `$2.600` de `en-US`). */
export const moneda = (v: number | null | undefined): string => (finito(v) ? MONEDA.format(v) : "—");

/**
 * Lo que se puede escribir en un campo numérico con separador de miles visible: `1.500`, `1,500`, `1500` o
 * `1 500` valen; `abc` o vacío valen `null` para que el llamador distinga «no escribió» de «escribió cero».
 * Se quedan solo los dígitos: un campo de gramos, aves o pesos nunca necesita negativos ni decimales, y la
 * frontera de la API (`leerConsultaRacion`) rechaza lo que no sea entero positivo.
 */
export const leerEntero = (texto: string | null | undefined): number | null => {
  const digitos = (texto ?? "").replace(/[^\d]/g, "");
  if (digitos === "") return null;
  const valor = Number(digitos);
  return Number.isSafeInteger(valor) ? valor : null;
};

/** `1500` → `1.500` para mostrarlo dentro de un `<input>`; `null` deja el campo vacío (no escribe «—» en un input). */
export const escribirEntero = (v: number | null | undefined): string => (finito(v) ? ENTEROS.format(v) : "");
