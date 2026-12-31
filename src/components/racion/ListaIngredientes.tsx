"use client";

/**
 * La lista de ingredientes: UNA línea por alimento, con lo que se pesa a la derecha.
 *
 * Fue tabla de cuatro columnas, después tarjetas de dos líneas en dos y hasta tres columnas. Las dos cosas que
 * sobraban: la segunda línea —origen, porcentaje y precio caben en la misma frase— y el precio editable cuando el
 * precio ya se escribió en el paso 3. Con diez alimentos por mezcla, la lista tiene que leerse de un vistazo y no
 * volverse un formulario.
 *
 * El precio editable queda solo donde no hay un paso 3 que lo contenga: dentro de la cuenta, donde la fila puede
 * venir de un saco de bodega y el productor necesita probar otro número sin ir a Inventarios.
 */
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { decimal, entero, moneda } from "@/lib/numeros-es-co";
import { Tooltip } from "@/components/ui";
import { CampoCifra, ENFOQUE } from "./Campo";

/** Órdenes de la barra: ocho tonos del tema, en el mismo orden que las tarjetas de abajo. */
export const COLORES = [
  "var(--iw-color-forest)",
  "var(--iw-color-ochre)",
  "var(--iw-color-info)",
  "var(--iw-color-terracotta)",
  "var(--iw-color-success)",
  "var(--iw-color-graphite)",
  "var(--iw-color-warning)",
  "var(--iw-color-outline-soft)",
];

export interface FilaIngrediente {
  /** Lo que la pantalla manda en `excluidos=`: la id del maestro o la clave del saco. */
  id: string;
  /**
   * Lo que la pantalla manda en `precios=` —solo admite código del maestro—. `null` cuando la fila es un saco
   * sin clase vinculada: no hay precio que escribir porque el motor ya lo lee de la bodega.
   */
  precioId: string | null;
  nombre: string;
  pct: number;
  gramos: number;
  deLaFinca: boolean;
  /** Precio con el que el motor tasó la fila. `null` = el rol no lee finanzas y la pantalla no lo nombra. */
  precioKg: number | null;
  /** `false` cuando el precio salió de un saco registrado: se muestra, no se edita (el saco le gana al campo). */
  editable: boolean;
  /** El precio que el productor escribió para esta fila; `null` si nunca escribió uno. */
  declarado: number | null;
  /**
   * Costo por kilo de materia seca con el que comparó el optimador. Solo lo trae la cuenta: es el número fino
   * con el que se audita por qué entró un alimento y no otro, y fuera de la app no hay bodega que auditar.
   */
  costoKgMs?: number | null;
  /**
   * kg de la presentación más verde del mismo alimento que aportan la misma materia seca que 1 kg tal cual de la
   * fila que entró al plato. Lo afirma la regla de familia (`pool-raciones.ts`), no la categoría: el porcentaje
   * del plato no dice cuánto hay que cortar.
   */
  frescoKgPorKgTalCual?: number | null;
  /** Nombre de esa presentación verde, para decir «230 g de maralfalfa fresca» y no un factor suelto. */
  nombreFresco?: string | null;
  /** La fila entró seca y su familia sí existe en verde: servirla exige secar, que no es lo mismo que picar. */
  requiereProceso?: boolean;
  /** Nutrientes que el catálogo no publicaba para esta fila y se estimaron desde su hermana de familia. */
  camposEstimados?: string[];
}

/**
 * La proporción de un vistazo. Es un solo elemento con su descripción en texto: la barra no añade información
 * que no esté en las tarjetas de abajo, así que un lector de pantalla recibe los porcentajes dicho por dicho y no
 * veintidós segmentos sueltos sin nombre.
 */
export function BarraMezcla({ filas }: { filas: Array<Pick<FilaIngrediente, "nombre" | "pct">> }) {
  const descripcion = filas.map((l) => `${l.nombre} ${Math.round(l.pct)} %`).join(", ");
  return (
    <div
      role="img"
      aria-label={`Proporción de la mezcla: ${descripcion}`}
      className="flex h-7 gap-0.5 overflow-hidden rounded-[var(--iw-radius-control)]"
    >
      {filas.map((l, i) => (
        <div
          key={`${l.nombre}-${i}`}
          title={`${l.nombre} · ${decimal(l.pct)} %`}
          style={{ width: `${l.pct}%`, background: COLORES[i % COLORES.length] }}
        />
      ))}
    </div>
  );
}

/** El botón de quitar es un icono con etiqueta: la línea ya dice el alimento, no hay que repetirlo. */
const BOTON_ICONO =
  "flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-strong)] " +
  `text-[var(--iw-semantic-text-secondary)] hover:bg-[var(--iw-semantic-bg-feature)] hover:text-[var(--iw-semantic-status-error)] ${ENFOQUE}`;

/** `min-h` corto a propósito: son controles ocasionales y el productor se quejó de que tapaban la lista. */
const BOTON =
  "h-8 shrink-0 rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-strong)] px-2 text-xs " +
  `font-semibold text-[var(--iw-semantic-text-primary)] hover:bg-[var(--iw-semantic-bg-feature)] ${ENFOQUE}`;

/** Datos del renglón que se dicen con una palabra y se explican adentro del tooltip. */
interface Nota {
  /** La palabra visible. Vive en la tarjeta para que el lector sepa qué va a leer antes de tocarla. */
  disparador: string;
  alerta: boolean;
  texto: string;
}

/**
 * Las tres cosas que le cambian la decisión al productor sobre un renglón: a cuánto corresponde en fresco, que la
 * versión del plato hay que secarla, y qué dato no es análisis propio sino un préstamo de su hermana de familia.
 *
 * Van en UN tooltip y no escritas en la línea: el factor solo se nombra cuando pasa de 1 —si la fila ya es la
 * fresca, «≈ lo mismo» es ruido— y se escala a los gramos que hay que echar, no a un kilo teórico.
 */
function notaDelRenglón(fila: FilaIngrediente, singular: string): Nota | null {
  const factor = fila.frescoKgPorKgTalCual ?? null;
  const verde = factor !== null && factor > 1 ? fila.nombreFresco : null;
  const estimados = fila.camposEstimados ?? [];
  if (verde === null && estimados.length === 0) return null;
  const gramosVerdes = verde === null ? null : decimal(fila.gramos * (factor as number));
  const partes: string[] = [];
  if (verde !== null && !fila.requiereProceso) {
    partes.push(`≈ ${gramosVerdes} g de ${verde} por ${singular} dan la misma materia seca.`);
  }
  if (verde !== null && fila.requiereProceso) {
    partes.push(`Entró la versión seca de ${verde}: secar cuesta tiempo y riesgo de molde. Con ${gramosVerdes} g`
      + ` frescos por ${singular} te lo ahorras — cámbiala en el paso 3.`);
  }
  if (estimados.length > 0) {
    partes.push(`${estimados.join(", ")}: prestados de otra presentación del mismo alimento, no análisis de esta fila.`);
  }
  return {
    disparador: fila.requiereProceso ? "secar" : verde !== null ? "≈ fresco" : "estimado",
    alerta: fila.requiereProceso === true,
    texto: partes.join("\n\n"),
  };
}

/**
 * Una línea por alimento: qué es, con qué se tasa y cuánto le toca a cada animal. Lo demás vive en el tooltip.
 *
 * En 360 px solo caben el nombre y los gramos —el porcentaje, el origen y el precio se leen en la barra de
 * proporción y en las tarjetas—, así que la línea corre por el ancho del contenedor, no por el de la ventana.
 */
function LineaIngrediente(props: {
  fila: FilaIngrediente;
  color: string;
  unidad: { singular: string; plural: string };
  animales: number | null;
  editarPrecio: boolean;
  onPrecio: (precioId: string, valor: number | null) => void;
  onQuitar: (id: string) => void;
  /**
   * Abrir la ficha del alimento. Se pasa solo donde hay una ficha de finca que revisar: fuera de la cuenta no hay
   * saco que editar, y un nombre que no lleva a ningún lado es un botón mentiroso.
   */
  onAbrirFicha?: (clase: string) => void;
}) {
  const { fila, color, unidad, animales, editarPrecio, onPrecio, onQuitar, onAbrirFicha } = props;
  const nota = notaDelRenglón(fila, unidad.singular);
  const lote = animales ? ` En el lote son ${entero(fila.gramos * animales)} g.` : "";
  const ayudaGramos = fila.precioKg === null
    ? `Lo que le echas a 1 ${unidad.singular} por día, tal cual cae al balde.${lote}`
    : `Lo que le echas a 1 ${unidad.singular} por día, tasado a ${moneda(fila.precioKg)}/kg.${lote}${
        fila.costoKgMs ? ` Cuesta ${moneda(fila.costoKgMs)} por kilo de materia seca, que es como lo compara el optimador.` : ""
      }`;

  return (
    <li className="flex items-center gap-2 py-1">
      <span
        aria-hidden="true"
        className="h-2.5 w-2.5 shrink-0 rounded-[var(--iw-radius-xs)]"
        style={{ background: color }}
      />
      {/* `anywhere`, no `break-words`: un nombre de una palabra larguísima es lo que desborda la pantalla de 360 px. */}
      {onAbrirFicha && fila.precioId !== null ? (
        /* El nombre es el único acceso directo a la ficha desde el plato: la pregunta «este número, ¿de dónde
           salió?» se hace leyendo la mezcla, no antes de armarla. Sin clase vinculada no hay ficha qué armar. */
        <button
          type="button"
          onClick={() => onAbrirFicha(fila.precioId as string)}
          title={`Ver y corregir los datos de ${fila.nombre}`}
          className={`min-w-0 flex-1 truncate text-left text-sm font-bold leading-snug underline decoration-dotted
            decoration-1 underline-offset-2 [overflow-wrap:anywhere] hover:decoration-2
            text-[var(--iw-semantic-text-primary)] ${ENFOQUE}`}
        >
          {fila.nombre}
        </button>
      ) : (
        <b className="min-w-0 flex-1 truncate text-sm leading-snug [overflow-wrap:anywhere] text-[var(--iw-semantic-text-primary)]">
          {fila.nombre}
        </b>
      )}
      {nota ? (
        <Tooltip text={nota.texto}>
          <span
            className={`shrink-0 text-xs font-semibold underline decoration-dotted underline-offset-2 ${
              nota.alerta
                ? "text-[var(--iw-semantic-status-warning)]"
                : "text-[var(--iw-semantic-text-secondary)]"
            }`}
          >
            {nota.disparador}
          </span>
        </Tooltip>
      ) : null}
      <span className="hidden shrink-0 tabular-nums text-xs text-[var(--iw-semantic-text-secondary)] @md:inline">
        {decimal(fila.pct)} % · {fila.deLaFinca ? "de tu finca" : "comprado"}
        {fila.precioKg === null ? "" : ` · ${moneda(fila.precioKg)}/kg${fila.editable ? "" : " de bodega"}`}
      </span>
      {editarPrecio && fila.editable && fila.precioId !== null && fila.precioKg !== null ? (
        <CampoCifra
          label={`Precio por kilo de ${fila.nombre}, en pesos`}
          value={fila.declarado}
          onCommit={(v) => onPrecio(fila.precioId as string, v)}
          placeholder={entero(fila.precioKg)}
          prefijo="$"
          sufijo="/kg"
          className="h-8 w-[6.5rem] text-xs"
        />
      ) : null}
      <Tooltip text={ayudaGramos}>
        <span className="w-[4.5rem] shrink-0 text-right text-sm font-bold tabular-nums text-[var(--iw-semantic-text-primary)]">
          {decimal(fila.gramos)} g
        </span>
      </Tooltip>
      <button
        type="button"
        onClick={() => onQuitar(fila.id)}
        className={BOTON_ICONO}
        aria-label={`Quitar ${fila.nombre} de la mezcla`}
      >
        <Trash2 className="h-4 w-4" aria-hidden="true" />
      </button>
    </li>
  );
}

/** Con el tope de diez alimentos por mezcla, la lista nunca se pliega: lo que hay, se muestra. */
const FILAS_A_LA_VISTA = 10;

export function ListaIngredientes(props: {
  filas: FilaIngrediente[];
  unidad: { singular: string; plural: string };
  animales: number | null;
  onPrecio: (precioId: string, valor: number | null) => void;
  onQuitar: (id: string) => void;
  /** Se baja a cada línea: con ficha disponible, el nombre del alimento deja de ser texto. */
  onAbrirFicha?: (clase: string) => void;
  /**
   * `true` solo dentro de la cuenta: ahí la fila puede venir de un saco y no hay paso 3 donde escribir su precio.
   * Fuera, el precio ya se declaró al agregar el alimento y repetirlo en la mezcla era un campo de más.
   */
  editarPrecio?: boolean;
}) {
  const { filas, unidad, animales, onPrecio, onQuitar, onAbrirFicha, editarPrecio = false } = props;
  const [todo, setTodo] = useState(false);
  const visibles = todo ? filas : filas.slice(0, FILAS_A_LA_VISTA);
  const total = filas.reduce((s, l) => s + l.gramos, 0);
  const deFinca = filas.filter((f) => f.deLaFinca).length;

  return (
    <div className="@container">
      {/* El conteo manda sobre la palabra «filas»: lo que el productor paga en trabajo es el número de costales
          que hay que abrir, y cuántos de esos ya los tiene en la finca. */}
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 border-b border-[var(--iw-semantic-border-default)] pb-1 text-xs font-bold text-[var(--iw-semantic-text-secondary)]">
        <span>Ingrediente</span>
        <span className="tabular-nums">
          {entero(filas.length)} alimentos · {entero(deFinca)} de tu finca · {decimal(total)} g por {unidad.singular}
        </span>
      </div>
      <ul className="divide-y divide-[var(--iw-semantic-border-default)]">
        {visibles.map((f, i) => (
          <LineaIngrediente
            key={f.id}
            fila={f}
            color={COLORES[i % COLORES.length]}
            unidad={unidad}
            animales={animales}
            editarPrecio={editarPrecio}
            onPrecio={onPrecio}
            onQuitar={onQuitar}
            onAbrirFicha={onAbrirFicha}
          />
        ))}
      </ul>
      {filas.length > FILAS_A_LA_VISTA && !todo ? (
        <button
          type="button"
          onClick={() => setTodo(true)}
          className={`mt-2 ${BOTON} w-full`}
        >
          Ver los {entero(filas.length - FILAS_A_LA_VISTA)} alimentos restantes
        </button>
      ) : null}
    </div>
  );
}
