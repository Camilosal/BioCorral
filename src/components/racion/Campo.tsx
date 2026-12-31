"use client";

/**
 * Las piezas de formulario de la calculadora: un paso numerado, una píldora de elección, el sello del estado de
 * la mezcla y un número que se escribe, se toca y se lee en español de Colombia. Viven en `components/racion`
 * porque las consumen las dos calculadoras —la pública y el formulador de la cuenta— y la interfaz tiene que ser
 * la misma.
 *
 * Viven separadas del cuerpo de la calculadora porque los cinco pasos son la misma tarjeta con otro contenido y
 * los mismos controles, y porque el comportamiento delicado —el separador de miles dentro del campo, el ± que
 * nunca deja un número imposible, la píldora que anuncia cuál está elegida— tiene que escribirse una vez. Sin
 * esto, cada paso reinventaría cómo se dactilea un precio y la pantalla se llenaría de variaciones mínimas.
 */
import { useId, useState, type ReactNode } from "react";
import { Minus, Plus } from "lucide-react";
import { escribirEntero, leerEntero } from "@/lib/numeros-es-co";
import { Tooltip } from "@/components/ui";

/** El mismo anillo de foco en toda la calculadora: quien navega con teclado tiene que ver dónde está. */
export const ENFOQUE =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--iw-semantic-focus-ring)] focus-visible:ring-offset-1";

/** Botón del remedio de un toque: mismo tacto y mismo foco en las dos pantallas que lo ofrecen. */
export const BOTON_REMEDIO =
  `min-h-[var(--iw-size-touch-min)] shrink-0 rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-strong)] ` +
  `bg-[var(--iw-semantic-bg-surface)] px-3 text-sm font-semibold text-[var(--iw-semantic-action-primary)] ${ENFOQUE}`;

/**
 * El sello del estado de la mezcla. Va dicho por el motor y no por la pantalla: «no hay mezcla posible» y «sin
 * filas valorables» son respuestas distintas y ninguna de las dos debería pintarse de verde.
 */
const SELLO = {
  optimada: { texto: "mezcla encontrada", clase: "bg-[var(--iw-semantic-status-success)]" },
  infeasible: { texto: "no hay mezcla posible", clase: "bg-[var(--iw-semantic-status-danger)]" },
  sin_candidatos: { texto: "sin filas valorables", clase: "bg-[var(--iw-semantic-status-warning)]" },
} as const;

export function SelloMezcla({ estado }: { estado: keyof typeof SELLO }) {
  const { texto, clase } = SELLO[estado];
  return (
    <span className={`rounded-full px-3 py-1 text-xs font-bold text-[var(--iw-semantic-text-inverse)] ${clase}`}>
      {texto}
    </span>
  );
}

/** Tarjeta del paso: el número dice en cuál vas, el título se repite en el resultado para poder leerlos sueltos. */
export function Paso({
  n,
  titulo,
  ayuda,
  children,
}: {
  n: number;
  titulo: string;
  ayuda?: string;
  children: ReactNode;
}) {
  return (
    <section
      className="rounded-[var(--iw-radius-card)] border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-4 sm:p-5"
      aria-labelledby={`paso-${n}`}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--iw-semantic-accent-ochre)] font-display text-base font-bold text-[var(--iw-semantic-text-on-accent)]"
        >
          {n}
        </span>
        <div className="min-w-0">
          <h2 id={`paso-${n}`} className="font-display text-lg font-bold text-[var(--iw-semantic-text-primary)]">
            {titulo}
          </h2>
          {ayuda ? (
            <p className="mt-0.5 text-sm leading-snug text-[var(--iw-semantic-text-secondary)]">{ayuda}</p>
          ) : null}
        </div>
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

/** Píldora de elección única: `aria-pressed` es lo que un lector de pantalla anuncia como «elegida». */
export function Chip({
  seleccionado,
  onClick,
  children,
  icono,
}: {
  seleccionado: boolean;
  onClick: () => void;
  children: ReactNode;
  icono?: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={seleccionado}
      onClick={onClick}
      className={`inline-flex min-h-[var(--iw-size-touch-min)] items-center justify-center gap-2 rounded-full border px-4 text-sm font-semibold ${ENFOQUE} ${
        seleccionado
          ? "border-[var(--iw-semantic-action-primary)] bg-[var(--iw-semantic-action-primary)] text-[var(--iw-semantic-action-primary-text)]"
          : "border-[var(--iw-semantic-border-strong)] bg-[var(--iw-semantic-bg-surface)] text-[var(--iw-semantic-text-primary)] hover:bg-[var(--iw-semantic-bg-feature)]"
      }`}
    >
      {icono}
      {children}
    </button>
  );
}

/**
 * Número sin los ±: el campo chiquito de una fila.
 *
 * `CampoNumero` es la tarjeta de los cinco pasos; en la fila de un ingrediente o de «Mis alimentos» los botones
 * sobran, pero la digitación delicada es la misma —el texto se guarda escrito, el separador de miles entra al
 * salir y el recálculo se avisa, nunca por tecla—. Se escribe una vez acá para que las dos pantallas dactíleen
 * igual.
 */
export function CampoCifra(props: {
  /** Nombre accesible cuando no hay un `<label htmlFor>` propio (en la fila del precio no lo hay). */
  label?: string;
  id?: string;
  describedBy?: string;
  value: number | null;
  /** Por tecla: alimenta el texto vivo del modal. No lanza consultas. */
  onChange?: (value: number | null) => void;
  /** Al salir del campo o con Enter: lo que debe leer quien recalcula la mezcla. */
  onCommit?: (value: number | null) => void;
  placeholder?: string;
  prefijo?: string;
  sufijo?: string;
  /** La nota del campo, en el tooltip compartido: no todas las filas admiten una línea de texto debajo. */
  ayuda?: string;
  /** Alto, ancho y tamaño de letra: el campo de una tarjeta no pesa lo mismo que el de un formulario. */
  className?: string;
  /** Apagado mientras se escribe afuera: si alguien está guardando el precio, escribir encima perdería el turno. */
  disabled?: boolean;
}) {
  const {
    label, id, describedBy, value, onChange, onCommit, placeholder, prefijo, sufijo, ayuda,
    className = "h-9 w-20 text-sm", disabled = false,
  } = props;
  const [texto, setTexto] = useState(() => escribirEntero(value));

  const decir = () => {
    const valor = leerEntero(texto);
    setTexto(escribirEntero(valor));
    onCommit?.(valor);
  };

  return (
    <span className="flex items-center gap-1 text-[var(--iw-semantic-text-secondary)]">
      {prefijo ? <span aria-hidden="true">{prefijo}</span> : null}
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        aria-label={label}
        aria-describedby={describedBy}
        disabled={disabled}
        value={texto}
        placeholder={placeholder ?? ""}
        onChange={(e) => {
          setTexto(e.target.value);
          onChange?.(leerEntero(e.target.value));
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") decir();
        }}
        onBlur={decir}
        className={`${className} rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-input)] bg-[var(--iw-semantic-bg-surface)] px-1 text-center font-semibold tabular-nums text-[var(--iw-semantic-text-primary)] placeholder:font-normal placeholder:text-[var(--iw-semantic-text-secondary)] disabled:opacity-50 ${ENFOQUE}`}
      />
      {sufijo ? <span aria-hidden="true">{sufijo}</span> : null}
      {ayuda ? <Tooltip text={ayuda} /> : null}
    </span>
  );
}

/**
 * Número con el separador de miles a la vista.
 *
 * El campo guarda el texto que se escribió y solo lo renormaliza al salir: formatear en cada tecla borraría el
 * punto mientras se digita «2.600» y el cursor saldría disparado. A cambio, `onChange` siempre recibe el entero
 * (o `null` si no hay número), que es lo que necesita quien arma la consulta.
 */
export function CampoNumero(props: {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  /** Lo que se puede escribir con los dedos: el ± avanza de a este paso, no de a uno. */
  step?: number;
  min?: number;
  max?: number;
  prefijo?: string;
  sufijo?: string;
  ejemplo?: string;
  ayuda?: string;
  type?: "text" | "number";
  /** El `inputmode` correcto hace que el celular abra el teclado numérico, no el alfanumérico. */
  inputMode?: "numeric" | "decimal";
  /**
   * Avisa cuando el número ya está dicho: al tocar ±, al salir del campo o al pulsar Enter. Quien escucha puede
   * recalcular ahí en vez de hacerlo por tecla, que es lo que la limita de peticiones de la ruta exige.
   */
  onCommit?: () => void;
}) {
  const {
    label,
    value,
    onChange,
    step = 1,
    min = 0,
    max = Number.MAX_SAFE_INTEGER,
    prefijo,
    sufijo,
    ejemplo,
    ayuda,
    type = "text",
    inputMode = "numeric",
    onCommit,
  } = props;
  const id = useId();
  const [texto, setTexto] = useState(() => escribirEntero(value));

  const ajustar = (delta: number) => {
    const base = leerEntero(texto) ?? value ?? 0;
    const siguiente = Math.min(max, Math.max(min, base + delta));
    setTexto(escribirEntero(siguiente));
    onChange(siguiente);
    onCommit?.();
  };

  const numero = leerEntero(texto) ?? value;
  const boton =
    `flex h-[var(--iw-size-touch-min)] w-[var(--iw-size-touch-min)] shrink-0 items-center justify-center rounded-full border ` +
    `border-[var(--iw-semantic-border-strong)] bg-[var(--iw-semantic-bg-surface)] text-lg font-bold ` +
    `text-[var(--iw-semantic-action-primary)] hover:bg-[var(--iw-semantic-bg-feature)] disabled:opacity-40 ${ENFOQUE}`;

  return (
    <div>
      {/* La nota del campo vive en el tooltip del `?`, no escrita debajo: los cinco pasos se ven parejos y la
          explicación sigue accessible (el botón trae la misma frase en `aria-label`) para quien la quiera leer. */}
      <div className="flex items-center gap-1">
        <label htmlFor={id} className="block text-sm font-semibold text-[var(--iw-semantic-text-primary)]">
          {label}
        </label>
        {ayuda ? <Tooltip text={ayuda} /> : null}
      </div>
      <div className="mt-1.5 flex items-stretch gap-2">
        <button
          type="button"
          // Sin quitar el foco del campo: si el toque hiciera `blur`, el ± dispararía dos recálculos seguidos.
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => ajustar(-step)}
          disabled={numero === null || numero <= min}
          aria-label={`Quitar ${step} de ${label}`}
          className={boton}
        >
          <Minus className="h-4 w-4" aria-hidden="true" />
        </button>
        <div className="relative flex min-w-0 flex-1 items-center">
          {prefijo ? (
            <span aria-hidden="true" className="pointer-events-none absolute left-3 text-base font-semibold text-[var(--iw-semantic-text-secondary)]">
              {prefijo}
            </span>
          ) : null}
          <input
            id={id}
            type={type}
            inputMode={inputMode}
            autoComplete="off"
            value={texto}
            placeholder={ejemplo ?? ""}
            onChange={(e) => {
              setTexto(e.target.value);
              onChange(leerEntero(e.target.value));
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") onCommit?.();
            }}
            onBlur={() => {
              setTexto((t) => escribirEntero(leerEntero(t)));
              onCommit?.();
            }}
            className={`h-[var(--iw-size-touch-min)] w-full rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-input)] bg-[var(--iw-semantic-bg-surface)] text-center text-base font-semibold tabular-nums text-[var(--iw-semantic-text-primary)] placeholder:font-normal placeholder:text-[var(--iw-semantic-text-secondary)] ${ENFOQUE} ${
              // Centrado y con el mismo aire a los dos lados: el número se lee como una cifra, no como un campo
              // de formulario, y el prefijo o el sufijo nunca lo empujan fuera del eje de la tarjeta.
              prefijo || sufijo ? "px-8" : "px-3"
            }`}
          />
          {sufijo ? (
            <span aria-hidden="true" className="pointer-events-none absolute right-3 text-sm text-[var(--iw-semantic-text-secondary)]">
              {sufijo}
            </span>
          ) : null}
        </div>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => ajustar(step)}
          disabled={numero !== null && numero >= max}
          aria-label={`Agregar ${step} a ${label}`}
          className={boton}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
