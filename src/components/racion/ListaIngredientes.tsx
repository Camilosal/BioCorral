"use client";

/**
 * La lista de ingredientes como tarjetas condensadas: el nombre arriba y abajo los detalles y las opciones.
 *
 * Antes era una tabla de cuatro columnas con botones enormes en cada fila: con ocho alimentos la tabla se
 * descuadraba en el celular (las columnas de gramos empujaban el ancho), y el productor no alcanzaba a quitar
 * un alimento sin pelearse con la grilla. Una tarjeta por alimento resuelve las dos cosas: el nombre manda, los
 * números se leen en su línea y los controles caben abajo sin abrir columnas.
 *
 * El precio por fila es la razón de que sea una tarjeta: `precioKgAplicado` es el número con el que el motor
 * comparó, y si el productor escribe otro encima, la mezcla que ve abajo es la de ese precio. Mostrarlo sin
 * poder editarlo sería un adorno; editarlo sin mostrarlo sería una caja negra.
 */
import { useState } from "react";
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
 * Van en UN tooltip y no escritas debajo del nombre: con las tres afuera la tarjeta ocupaba media pantalla y el
 * productor scrolleaba descripciones en vez de mezclar. La palabra visible dice de qué se trata y el tooltip la
 * explica con su número. El factor solo se nombra cuando pasa de 1 —si la fila ya es la fresca, «≈ lo mismo» es
 * ruido— y se escala a los gramos que hay que echar, no a un kilo teórico: lo que se pesa en el bulto son los
 * gramos del animal.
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
    partes.push(`El plato trae la versión seca de ${verde}: secar bien es tiempo, costo y riesgo de molde en`
      + ` finca. Con ${gramosVerdes} g de ${verde} por ${singular} te ahorras el secado — cámbiala en la lista de`
      + " alimentos y la mezcla se recalcula.");
  }
  if (estimados.length > 0) {
    partes.push(`${estimados.join(", ")}: estimados desde otra presentación del mismo alimento, no análisis de`
      + " esta fila.");
  }
  return {
    disparador: fila.requiereProceso ? "secar" : verde !== null ? "≈ fresco" : "estimado",
    alerta: fila.requiereProceso === true,
    texto: partes.join("\n\n"),
  };
}

/**
 * El precio de la fila, en una sola línea y con su explicación en el tooltip: es el campo que decide si la mezcla
 * cambia, así que la nota tiene que estar a la mano sin escribirse debajo de cada renglón.
 */
function PrecioFila(props: { fila: FilaIngrediente; onPrecio: (valor: number | null) => void }) {
  const { fila, onPrecio } = props;
  if (fila.precioKg === null) {
    // Rol sin permiso de finanzas: la mezcla se muestra, el dinero no.
    return (
      <Tooltip text="Tu rol no ve los precios de compra, así que la mezcla se muestra sin plata.">
        <span className="text-xs text-[var(--iw-semantic-text-secondary)]">precio no visible</span>
      </Tooltip>
    );
  }
  if (!fila.editable || fila.precioId === null) {
    return (
      <Tooltip
        text={`Sale de un saco registrado en tu bodega, a ${moneda(fila.precioKg)} el kilo. El saco le gana al`
          + " campo escrito: para simular otro precio, cámbialo en Inventarios."}
      >
        <span className="text-xs tabular-nums text-[var(--iw-semantic-text-secondary)]">
          {moneda(fila.precioKg)}/kg{fila.editable ? "" : " · bodega"}
        </span>
      </Tooltip>
    );
  }
  return (
    <CampoCifra
      label={`Precio por kilo de ${fila.nombre}, en pesos`}
      value={fila.declarado}
      onCommit={onPrecio}
      placeholder={entero(fila.precioKg)}
      prefijo="$"
      sufijo="/kg"
      ayuda={`Cuánto te cuesta a ti un kilo de ${fila.nombre} en la presentación en que lo compras. Vacío, la`
        + ` mezcla se valora al promedio que usó el motor (${moneda(fila.precioKg)}/kg); lleno, esta fila se tasa`
        + " a tu precio y la mezcla puede cambiar. Lo que pesa el lote no cambia con el precio: cambia qué"
        + " alimento entró."}
    />
  );
}

/**
 * Dos líneas por alimento: arriba qué es y cuánto le toca a cada animal, abajo con qué se tasa y qué hacer con él.
 * Lo que no cabe ahí —la equivalencia en fresco, el secado, los datos prestados— vive en el tooltip.
 */
function TarjetaIngrediente(props: {
  fila: FilaIngrediente;
  color: string;
  unidad: { singular: string; plural: string };
  animales: number | null;
  onPrecio: (precioId: string, valor: number | null) => void;
  onQuitar: (id: string) => void;
}) {
  const { fila, color, unidad, animales, onPrecio, onQuitar } = props;
  const nota = notaDelRenglón(fila, unidad.singular);
  return (
    <li className="rounded-[var(--iw-radius-card)] border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-2.5">
      <div className="flex items-center gap-1.5">
        <span
          aria-hidden="true"
          className="h-2.5 w-2.5 shrink-0 rounded-[var(--iw-radius-xs)]"
          style={{ background: color }}
        />
        {/* `anywhere`, no `break-words`: la tarjeta vive dentro de una columna de grid y un nombre de una
            palabra larguísima es lo que desborda la pantalla de 360 px. */}
        <b className="min-w-0 flex-1 truncate text-sm leading-snug [overflow-wrap:anywhere] text-[var(--iw-semantic-text-primary)]">
          {fila.nombre}
        </b>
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
        <Tooltip
          text={`Gramos que hay que echarle a 1 ${unidad.singular} por día, pesados tal cual caen al balde. Es`
            + ` ${decimal(fila.pct)} % del peso de la mezcla.`}
        >
          <span className="shrink-0 text-sm font-bold tabular-nums text-[var(--iw-semantic-text-primary)]">
            {decimal(fila.gramos)} g
          </span>
        </Tooltip>
      </div>

      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-[var(--iw-semantic-border-default)] pt-1.5 text-xs">
        <span className="shrink-0 tabular-nums text-[var(--iw-semantic-text-secondary)]">
          {decimal(fila.pct)} % · {fila.deLaFinca ? "de tu finca" : "comprado"}
        </span>
        <PrecioFila fila={fila} onPrecio={(v) => fila.precioId !== null && onPrecio(fila.precioId, v)} />
        {animales ? (
          <Tooltip text={`Los mismos ${decimal(fila.gramos)} g veces ${entero(animales)} ${unidad.plural}.`}>
            <span className="tabular-nums text-[var(--iw-semantic-text-secondary)]">
              lote {entero(fila.gramos * animales)} g
            </span>
          </Tooltip>
        ) : null}
        {fila.costoKgMs !== undefined && fila.costoKgMs !== null ? (
          <Tooltip
            text={"Costo por kilo de materia seca: la unidad con la que el optimador compara un grano contra una"
              + " hoja, porque alimenta la seca y no el agua."}
          >
            <span className="tabular-nums text-[var(--iw-semantic-text-secondary)]">
              {moneda(fila.costoKgMs)}/kg MS
            </span>
          </Tooltip>
        ) : null}
        <button
          type="button"
          onClick={() => onQuitar(fila.id)}
          className={`${BOTON} ml-auto`}
          aria-label={`Quitar ${fila.nombre} de la mezcla`}
        >
          Quitar
        </button>
      </div>
    </li>
  );
}

/** A partir de ocho alimentos la lista deja de caber en la pantalla: se despliega, no se encoge. */
const TARJETAS_A_LA_VISTA = 8;

export function ListaIngredientes(props: {
  filas: FilaIngrediente[];
  unidad: { singular: string; plural: string };
  animales: number | null;
  onPrecio: (precioId: string, valor: number | null) => void;
  onQuitar: (id: string) => void;
}) {
  const { filas, unidad, animales, onPrecio, onQuitar } = props;
  const [todo, setTodo] = useState(false);
  const visibles = todo ? filas : filas.slice(0, TARJETAS_A_LA_VISTA);
  const total = filas.reduce((s, l) => s + l.gramos, 0);
  const deFinca = filas.filter((f) => f.deLaFinca).length;

  return (
    <div className="@container">
      {/* El conteo manda sobre la palabra «filas»: lo que el productor paga en trabajo es el número de costales
          que hay que abrir, y cuántos de esos ya los tiene en la finca. */}
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-xs font-bold text-[var(--iw-semantic-text-secondary)]">
        <span>Ingrediente</span>
        <span className="tabular-nums">
          {entero(filas.length)} alimentos · {entero(deFinca)} de tu finca · {decimal(total)} g por {unidad.singular}
        </span>
      </div>
      {/* Dos tarjetas por renglón cuando el contenedor lo permite y tres cuando ya es una columna ancha: una
          tarjeta de 690 px se lee como un formulario, la misma de 430 px se lee como una lista. */}
      <ul className="mt-2 grid gap-2 @xl:grid-cols-2 @4xl:grid-cols-3">
        {visibles.map((f, i) => (
          <TarjetaIngrediente
            key={f.id}
            fila={f}
            color={COLORES[i % COLORES.length]}
            unidad={unidad}
            animales={animales}
            onPrecio={onPrecio}
            onQuitar={onQuitar}
          />
        ))}
      </ul>
      {filas.length > TARJETAS_A_LA_VISTA && !todo ? (
        <button
          type="button"
          onClick={() => setTodo(true)}
          className={`mt-2 ${BOTON} w-full`}
        >
          Ver los {entero(filas.length - TARJETAS_A_LA_VISTA)} alimentos restantes
        </button>
      ) : null}
    </div>
  );
}
