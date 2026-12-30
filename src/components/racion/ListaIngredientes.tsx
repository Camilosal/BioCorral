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
import type { FilaAlimento } from "@/lib/feeding/catalogo-alimentos-client";
import { CampoCifra, ENFOQUE } from "./Campo";
import { ReemplazarPor } from "./ReemplazarPor";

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
  "h-9 shrink-0 rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-strong)] px-2 text-xs " +
  `font-semibold text-[var(--iw-semantic-text-primary)] hover:bg-[var(--iw-semantic-bg-feature)] ${ENFOQUE}`;

function PrecioFila(props: { fila: FilaIngrediente; onPrecio: (valor: number | null) => void }) {
  const { fila, onPrecio } = props;
  if (fila.precioKg === null) {
    // Rol sin permiso de finanzas: la mezcla se muestra, el dinero no.
    return <span className="text-xs text-[var(--iw-semantic-text-secondary)]">precio no visible</span>;
  }
  if (!fila.editable || fila.precioId === null) {
    return (
      <span className="text-xs text-[var(--iw-semantic-text-secondary)]">
        {moneda(fila.precioKg)}/kg
        {fila.editable ? "" : " · de tu bodega"}
      </span>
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
    />
  );
}

function TarjetaIngrediente(props: {
  fila: FilaIngrediente;
  color: string;
  unidad: { singular: string; plural: string };
  animales: number | null;
  candidatos: FilaAlimento[];
  onPrecio: (precioId: string, valor: number | null) => void;
  onQuitar: (id: string) => void;
  onReemplazar: (id: string, nuevaId: string) => void;
}) {
  const { fila, color, unidad, animales, candidatos, onPrecio, onQuitar, onReemplazar } = props;
  return (
    <li className="flex flex-col rounded-[var(--iw-radius-card)] border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-3">
      <div className="flex items-start gap-2">
        <span aria-hidden="true" className="mt-1 h-3 w-3 shrink-0 rounded-[var(--iw-radius-xs)]" style={{ background: color }} />
        <div className="min-w-0 flex-1">
          {/* `anywhere`, no `break-words`: la tarjeta vive dentro de una columna de grid y un nombre de una
              palabra larguísima es lo que desborda la pantalla de 360 px. */}
          <b className="text-sm leading-snug [overflow-wrap:anywhere] text-[var(--iw-semantic-text-primary)]">{fila.nombre}</b>
          <span className="mt-0.5 block text-xs text-[var(--iw-semantic-text-secondary)]">
            {decimal(fila.pct)} % · {fila.deLaFinca ? "de tu finca" : "hay que comprarlo"}
          </span>
        </div>
        <div className="shrink-0 text-right">
          <span className="block text-sm font-bold tabular-nums text-[var(--iw-semantic-text-primary)]">{decimal(fila.gramos)} g</span>
          <span className="block text-xs tabular-nums text-[var(--iw-semantic-text-secondary)]">
            1 {unidad.singular}
          </span>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-[var(--iw-semantic-border-default)] pt-2 text-xs">
        <PrecioFila fila={fila} onPrecio={(v) => fila.precioId !== null && onPrecio(fila.precioId, v)} />
        {animales ? (
          <span className="tabular-nums text-[var(--iw-semantic-text-secondary)]">
            lote: {entero(fila.gramos * animales)} g
          </span>
        ) : null}
        {fila.costoKgMs !== undefined && fila.costoKgMs !== null ? (
          <span className="tabular-nums text-[var(--iw-semantic-text-secondary)]">
            {moneda(fila.costoKgMs)}/kg MS
          </span>
        ) : null}
        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            onClick={() => onQuitar(fila.id)}
            className={BOTON}
            aria-label={`Quitar ${fila.nombre} de la mezcla`}
          >
            Quitar
          </button>
          <ReemplazarPor
            nombre={fila.nombre}
            candidatos={candidatos.filter((c) => c.id !== fila.precioId)}
            onElegir={(nueva) => onReemplazar(fila.id, nueva)}
          />
        </div>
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
  candidatos: FilaAlimento[];
  onPrecio: (precioId: string, valor: number | null) => void;
  onQuitar: (id: string) => void;
  onReemplazar: (id: string, nuevaId: string) => void;
}) {
  const { filas, unidad, animales, candidatos, onPrecio, onQuitar, onReemplazar } = props;
  const [todo, setTodo] = useState(false);
  const visibles = todo ? filas : filas.slice(0, TARJETAS_A_LA_VISTA);
  const total = filas.reduce((s, l) => s + l.gramos, 0);

  return (
    <div className="@container">
      <div className="flex items-baseline justify-between gap-2 text-xs font-bold text-[var(--iw-semantic-text-secondary)]">
        <span>Ingrediente</span>
        <span className="tabular-nums">
          {entero(filas.length)} filas · {decimal(total)} g por {unidad.singular}
        </span>
      </div>
      {/* Dos tarjetas por renglón solo cuando el contenedor lo permite: una columna ancha se lee mejor que dos
          columnas donde el nombre corta en tres líneas. */}
      <ul className="mt-2 grid gap-2 @xl:grid-cols-2">
        {visibles.map((f, i) => (
          <TarjetaIngrediente
            key={f.id}
            fila={f}
            color={COLORES[i % COLORES.length]}
            unidad={unidad}
            animales={animales}
            candidatos={candidatos}
            onPrecio={onPrecio}
            onQuitar={onQuitar}
            onReemplazar={onReemplazar}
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
