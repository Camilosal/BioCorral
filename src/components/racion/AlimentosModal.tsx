"use client";

/**
 * «Mis alimentos»: la lista de lo que uno cría o compra, abierta desde el buscador.
 *
 * Existe porque agregar un alimento y luego administrarlo son dos momentos distintos. Al agregar se busca en el
 * catálogo; después lo que se quiere ver es «¿qué tengo apuntado, cuánto me dura y cada cuánto se los doy?». La
 * ventana abre sola al agregar (para que la frecuencia se responda ahí, con la fila fresca) y se reabre con «Ver
 * mi lista (n)», que es también la prueba de que lo agregado quedó guardado en la sesión.
 *
 * Es `<dialog>` nativo con `showModal()`: el navegador ya hace el encuadre del foco, el bloqueo del resto de la
 * página y la tecla Esc, que son exactamente las tres cosas que un `div` a medida suele romper.
 *
 * No hay campo de kilos en la ventana. Prometía «te dice cuántos días alcanzan» y decía una cifra falsa: la
 * mezcla se recalcula con cada cambio, así que los gramos por ave del día de hoy no son los del lunes, y un
 * «alcanza para 7.716 días» no le sirve a nadie para decidir. Lo que sí cambia la mezcla —el precio por kilo, si
 * el alimento se cría o se compra, y cada cuánto se da— es lo que se edita acá.
 *
 * La marca de origen existe porque el catálogo clasifica por PRESENTACIÓN: una fila «En Fresco» puede comprarse
 * en la plaza y un maíz puede cosecharse acá. Sin la marca, el tope de la finca y el reparto del dinero se
 * calculan sobre lo que la categoría supone.
 *
 * Lo que solo aporta la cuenta va por props opcionales, no por componentes separados: el sello «en tu bodega», la
 * nota de la escritura del precio y el botón de ficha. La calculadora abierta no los pasa y no los ve, así que la
 * regla de un alimento (un precio, un origen, una frecuencia) vive una sola vez.
 */
import { useEffect, useId, useRef } from "react";
import { Plus, Trash2 } from "lucide-react";
import { decimal } from "@/lib/numeros-es-co";
import { CampoCifra } from "@/components/racion/Campo";
import { Tooltip } from "@/components/ui";
import { unidadDe, type FeedingSpecies } from "@/lib/species";

export interface ItemAlimento {
  id: string;
  nombre: string;
  /** $/kg que el productor escribió para ESTE alimento; `null` = se valora al promedio del paso 3. */
  precioKg: number | null;
  aVeces: boolean;
  /**
   * Origen declarado: `true` lo cría, `false` lo compra, `null` = no dijo nada y decide el motor. La marca manda
   * sobre la deducción porque la deducción mira la categoría —cuánta agua trae el bocado— y se equivoca cuando el
   * forraje se compra en la plaza o el maíz se cosecha acá.
   */
  origen: boolean | null;
  /** Lo que el motor infiere cuando `origen` es `null`. Se pinta como seleccionado: es lo que la mezcla ya asume. */
  origenSugerido: boolean;
  /** Gramos por animal al día dentro de la mezcla actual; `null` si la fila no entró o si no hay mezcla. */
  gramosPorAnimal: number | null;
  /** El maestro todavía no le curó los datos duros: puede estar en la lista pero no en la mezcla. */
  pendiente: boolean;
  /** La granja ya tiene saco de esta clase: el precio se lee de ahí y se escribe ahí, no en la sesión. */
  enBodega?: boolean;
  /** Texto dicho bajo el precio: confirmó la escritura al saco o nombró por qué no entró (solo la cuenta). */
  notaPrecio?: string | null;
  /** Se está guardando el precio en la ficha del saco: el campo se apaga para no escribir encima. */
  guardandoPrecio?: boolean;
}

export function AlimentosModal(props: {
  abierto: boolean;
  onCerrar: () => void;
  items: ItemAlimento[];
  especie: FeedingSpecies;
  /**
   * Precio por alimento: es el único campo de la ventana que cambia la mezcla, no solo la etiqueta. A dónde va
   * escrito lo decide quien monta la ventana —en la pública queda en la sesión, en la cuenta se guarda en el
   * saco—, así que el modal no sabe de endpoints ni de roles.
   */
  onPrecio: (id: string, valor: number | null) => void;
  onFrecuencia: (id: string, aVeces: boolean) => void;
  /** Origen por alimento: cambia cuánto cuenta como tuyo y a qué precio se valora. */
  onOrigen: (id: string, criado: boolean) => void;
  onQuitar: (id: string) => void;
  /** Volver al buscador: la ventana administra lo agregado, agregar es lo que no podía hacerse desde acá. */
  onAgregarOtro: () => void;
  /** Abrir la tabla de datos del alimento. Ausente = la pantalla no tiene ficha qué mostrar. */
  onAbrirFicha?: (id: string) => void;
}) {
  const { abierto, onCerrar, items, especie, onPrecio, onFrecuencia, onOrigen, onQuitar, onAgregarOtro, onAbrirFicha } =
    props;
  const caja = useRef<HTMLDialogElement>(null);
  const titulo = useId();
  const unidad = unidadDe(especie);

  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    if (abierto && !el.open) el.showModal();
    if (!abierto && el.open) el.close();
  }, [abierto]);

  const botonFrecuencia = (activo: boolean) =>
    `min-h-[var(--iw-size-touch-min)] rounded-[var(--iw-radius-control)] border-2 px-3 text-sm font-bold ${
      activo
        ? "border-[var(--iw-semantic-action-primary)] bg-[var(--iw-semantic-action-primary)] text-[var(--iw-semantic-action-primary-text)]"
        : "border-[var(--iw-semantic-border-strong)] bg-[var(--iw-semantic-bg-surface)] text-[var(--iw-semantic-text-primary)]"
    } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--iw-semantic-focus-ring)]`;

  /** El mismo botón de «Ver mi lista»: agregar se hace en el buscador, así que este camino lleva de vuelta allá. */
  const botonAgregar = `inline-flex min-h-[var(--iw-size-touch-min)] items-center justify-center gap-1.5 rounded-[var(--iw-radius-control)] border-2 border-[var(--iw-semantic-action-primary)] bg-[var(--iw-semantic-bg-surface)] px-4 text-sm font-bold text-[var(--iw-semantic-action-primary)] hover:bg-[var(--iw-semantic-bg-feature)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--iw-semantic-focus-ring)]`;

  /** El nombre es el acceso a la ficha: «dar click al alimento y ver sus datos» no necesita un ícono aparte. */
  const nombre = (item: ItemAlimento) =>
    onAbrirFicha === undefined
      ? <b className="text-sm">{item.nombre}</b>
      : (
        <button
          type="button"
          onClick={() => onAbrirFicha(item.id)}
          title={`Ver los datos de ${item.nombre}`}
          className="text-left text-sm font-bold text-[var(--iw-semantic-text-primary)] underline decoration-dotted underline-offset-4 hover:text-[var(--iw-semantic-action-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--iw-semantic-focus-ring)]"
        >
          {item.nombre}
        </button>
      );

  return (
    <dialog
      ref={caja}
      // Cerrar con Esc o clic fuera sin trampa de foco escrita a mano; donde el navegador no lo soporta, Esc ya
      // es nativo de `<dialog>`.
      {...({ closedby: "any" } as Record<string, string>)}
      onClose={onCerrar}
      aria-labelledby={titulo}
      className="m-auto max-h-[86dvh] w-[min(94vw,880px)] overflow-auto rounded-[var(--iw-radius-card)] border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-5 text-[var(--iw-semantic-text-primary)] backdrop:bg-[var(--iw-color-ink-strong)]/60"
    >
      <h2 id={titulo} className="font-display text-2xl font-bold">
        Mis alimentos
      </h2>
      <p className="mt-1 text-sm text-[var(--iw-semantic-text-secondary)]">
        Escribe a cuánto te cuesta el kilo de cada uno y si lo crías o lo compras: con tus datos se calcula la mezcla.
      </p>

      {items.length === 0 ? (
        <div className="mt-4">
          <p className="text-sm">
            Lista vacía: la mezcla se busca en todo el catálogo al menor costo. Agrega solo lo que de verdad les
            das, que lo agregado se obliga a entrar.
          </p>
          <button type="button" onClick={onAgregarOtro} className={`${botonAgregar} mt-3`}>
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            Agregar alimento
          </button>
        </div>
      ) : (
        <ul className="mt-4 flex flex-col">
          {items.map((item, i) => {
            /** Lo que la mezcla está usando: la marca si el productor habló, la deducción del catálogo si no. */
            const efectivo = item.origen ?? item.origenSugerido;
            return (
            <li
              key={item.id}
              className={`py-3 sm:grid sm:grid-cols-[minmax(0,1fr)_auto_auto_auto_auto] sm:items-end sm:gap-4 ${
                i > 0 ? "border-t border-[var(--iw-semantic-border-default)]" : ""
              }`}
            >
              <div className="min-w-0">
                <span className="flex flex-wrap items-center gap-1">
                  {nombre(item)}
                  {item.enBodega ? (
                    <span className="rounded-full border border-[var(--iw-semantic-border-default)] px-2 text-[11px] font-semibold text-[var(--iw-semantic-text-secondary)]">
                      en tu bodega
                    </span>
                  ) : null}
                  {item.pendiente ? (
                    <Tooltip text={"Al catálogo le falta un nutriente obligatorio: está en tu lista pero no puede"
                      + " entrar a la mezcla. Con cuenta se ve cuál falta y se cura."}>
                      <span className="text-xs text-[var(--iw-semantic-status-warning)] underline decoration-dotted underline-offset-2">
                        dato pendiente
                      </span>
                    </Tooltip>
                  ) : null}
                </span>
                <p className="mt-0.5 text-xs leading-snug text-[var(--iw-semantic-text-secondary)]">
                  {item.gramosPorAnimal === null
                    ? "Hoy no está en la mezcla."
                    : `${decimal(item.gramosPorAnimal)} g por ${unidad.singular} al día`}
                </p>
              </div>

              <div className="mt-2 sm:mt-0">
                <span className="flex items-center justify-start gap-1 sm:justify-end">
                  <label htmlFor={`precio-${item.id}`} className="text-xs font-semibold">
                    Precio por kilo
                  </label>
                  <Tooltip
                    text={item.enBodega
                      ? "Ya tienes saco de este alimento: lo que escribas acá actualiza la ficha de ese saco."
                      : item.precioKg === null
                        ? "Vacío, la mezcla lo valora al precio de referencia del paso 3."
                        : "La mezcla se tasa a este precio y puede salir otra combinación."}
                  />
                </span>
                <div className="mt-1">
                  <CampoCifra
                    id={`precio-${item.id}`}
                    value={item.precioKg}
                    onCommit={(v) => onPrecio(item.id, v)}
                    disabled={item.guardandoPrecio === true}
                    prefijo="$"
                    sufijo="/kg"
                    className="h-[var(--iw-size-touch-min)] w-24 text-sm"
                  />
                </div>
                {item.guardandoPrecio || item.notaPrecio ? (
                  <p role="status" className="mt-1 text-right text-[11px] leading-snug text-[var(--iw-semantic-text-secondary)]">
                    {item.guardandoPrecio ? "Guardando…" : item.notaPrecio}
                  </p>
                ) : null}
              </div>

              <div className="mt-2 sm:mt-0">
                <span className="flex items-center justify-start gap-1 sm:justify-end">
                  <span className="text-xs font-semibold">¿De dónde sale?</span>
                  <Tooltip text={item.origen === null
                    ? "La calculadora lo deduce del tipo de alimento y a veces se equivoca: márcalo si lo compras en"
                      + " la plaza o si lo crías tú."
                    : "Ya lo marcaste: tu marca manda sobre lo que deduce el catálogo."} />
                </span>
                <div className="mt-1 flex flex-wrap gap-2">
                  <button
                    type="button"
                    aria-pressed={efectivo}
                    onClick={() => onOrigen(item.id, true)}
                    className={botonFrecuencia(efectivo)}
                  >
                    Lo crío
                  </button>
                  <button
                    type="button"
                    aria-pressed={!efectivo}
                    onClick={() => onOrigen(item.id, false)}
                    className={botonFrecuencia(!efectivo)}
                  >
                    Lo compro
                  </button>
                </div>
              </div>

              <div className="mt-2 sm:mt-0">
                <span className="flex items-center justify-start gap-1 sm:justify-end">
                  <span className="text-xs font-semibold">¿Cada cuánto se lo da?</span>
                  <Tooltip text={'«Permanente» lo obliga a entrar. «A veces» se prefiere, pero entra solo si le'
                    + " conviene al costo."} />
                </span>
                <div className="mt-1 flex flex-wrap gap-2">
                  <button
                    type="button"
                    aria-pressed={!item.aVeces}
                    onClick={() => onFrecuencia(item.id, false)}
                    className={botonFrecuencia(!item.aVeces)}
                  >
                    Permanente
                  </button>
                  <button
                    type="button"
                    aria-pressed={item.aVeces}
                    onClick={() => onFrecuencia(item.id, true)}
                    className={botonFrecuencia(item.aVeces)}
                  >
                    A veces
                  </button>
                </div>
              </div>

              {/* Icono nada más: la línea ya dice el alimento y el botón de texto lo que hacía era ensanchar la
                  fila. Alineado al pie para que las tres columnas de control terminen en la misma línea. */}
              <button
                type="button"
                onClick={() => onQuitar(item.id)}
                aria-label={`Quitar ${item.nombre} de mi lista`}
                title={`Quitar ${item.nombre} de mi lista`}
                className="mt-2 flex h-[var(--iw-size-touch-min)] w-full items-center justify-center gap-1.5 rounded-[var(--iw-radius-control)] border-2 border-[var(--iw-semantic-border-strong)] bg-[var(--iw-semantic-bg-surface)] text-[var(--iw-semantic-text-secondary)] hover:border-[var(--iw-semantic-status-error)] hover:text-[var(--iw-semantic-status-error)] sm:mt-0 sm:w-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--iw-semantic-focus-ring)]"
              >
                <Trash2 className="h-5 w-5 shrink-0" aria-hidden="true" />
              </button>
            </li>
            );
          })}
        </ul>
      )}

      {/* En 360 px el botón y la nota lado a lado dejaban tres líneas de texto aplastadas: primero el botón,
          debajo la nota, y en escritorio vuelven a la misma línea. */}
      <div className="mt-5 flex flex-col-reverse items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs leading-snug text-[var(--iw-semantic-text-secondary)]">
          Nada sale de este navegador: el precio cambia cómo se valora la mezcla y puede cambiar qué alimento entra.
        </p>
        <div className="flex flex-col-reverse items-stretch gap-2 sm:flex-row sm:items-center">
          <button type="button" onClick={onAgregarOtro} className={botonAgregar}>
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            Agregar otro alimento
          </button>
          <button
            type="button"
            autoFocus
            onClick={onCerrar}
            className="min-h-[var(--iw-size-touch-min)] rounded-[var(--iw-radius-control)] bg-[var(--iw-semantic-action-primary)] px-5 text-sm font-bold text-[var(--iw-semantic-action-primary-text)] sm:w-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--iw-semantic-focus-ring)]"
          >
            Listo
          </button>
        </div>
      </div>
    </dialog>
  );
}
