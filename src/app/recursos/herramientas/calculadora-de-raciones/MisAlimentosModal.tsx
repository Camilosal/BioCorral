"use client";

/**
 * «Mis alimentos»: la lista de lo que uno cría o compra, abierta desde el paso 3.
 *
 * Existe porque agregar un alimento y luego administrarlo son dos momentos distintos. Al agregar se busca en el
 * catálogo; después lo que se quiere ver es «¿qué tengo apuntado, cuánto me dura y cada cuánto se los doy?». La
 * ventana abre sola al agregar (para que la frecuencia se responda ahí, con la fila fresca) y se reabre con «Ver
 * mi lista (n)», que es también la prueba de que lo agregado quedó guardado en la sesión.
 *
 * Es `<dialog>` nativo con `showModal()`: el navegador ya hace el encuadre del foco, el bloqueo del resto de la
 * página y la tecla Esc, que son exactamente las tres cosas que un `div` a medida suele romper.
 *
 * La cantidad en kilos no es adorno: con los gramos de la mezcla calcula cuántos días alcanzan. Si la fila no
 * está en la mezcla, lo dice; si falta el número de animales, dice qué falta. No se muestra un campo que no
 * produce ninguna consecuencia.
 */
import { useEffect, useId, useMemo, useRef } from "react";
import { Plus, X } from "lucide-react";
import { entero, decimal } from "@/lib/numeros-es-co";
import { CampoCifra } from "@/components/racion/Campo";
import { Tooltip } from "@/components/ui";
import { DIAS_DEL_MES } from "@/lib/feeding/racion-rebano";
import { unidadDe, type FeedingSpecies } from "@/lib/species";

export interface ItemAlimento {
  id: string;
  nombre: string;
  kg: number | null;
  /** $/kg que el productor escribió para ESTE alimento; `null` = se valora al promedio del paso 3. */
  precioKg: number | null;
  aVeces: boolean;
  /** Gramos por animal al día dentro de la mezcla actual; `null` si la fila no entró o si no hay mezcla. */
  gramosPorAnimal: number | null;
  /** El maestro todavía no le curó los datos duros: puede estar en la lista pero no en la mezcla. */
  pendiente: boolean;
}

/**
 * Días de cobertura del lote con lo que hay. Devuelve `null` cuando falta alguna de las tres piezas —kilos,
 * gramos en la mezcla, animales— y `razon` dice cuál, para que la pantalla no tenga que adivinar por qué está
 * vacío.
 */
export function diasDeCobertura(args: {
  kg: number | null;
  gramosPorAnimal: number | null;
  animales: number | null;
}): { dias: number | null; razon: string | null } {
  if (args.kg === null || args.kg <= 0) return { dias: null, razon: "Escribe cuántos kilos tienes." };
  if (args.gramosPorAnimal === null) return { dias: null, razon: "No está en la mezcla de hoy." };
  if (args.animales === null || args.animales < 1) return { dias: null, razon: "Escribe cuántos animales tienes." };
  const alDia = args.gramosPorAnimal * args.animales;
  if (alDia <= 0) return { dias: null, razon: "No está en la mezcla de hoy." };
  return { dias: Math.floor((args.kg * 1000) / alDia), razon: null };
}

export function MisAlimentosModal(props: {
  abierto: boolean;
  onCerrar: () => void;
  items: ItemAlimento[];
  animales: number | null;
  especie: FeedingSpecies;
  onKg: (id: string, kg: number | null) => void;
  /** Precio por alimento: es el único campo de la ventana que cambia la mezcla, no solo la cobertura. */
  onPrecio: (id: string, valor: number | null) => void;
  onFrecuencia: (id: string, aVeces: boolean) => void;
  onQuitar: (id: string) => void;
  /** Volver al buscador del paso 3: la ventana administra lo agregado, agregar es lo que no podía hacerse desde acá. */
  onAgregarOtro: () => void;
}) {
  const { abierto, onCerrar, items, animales, especie, onKg, onPrecio, onFrecuencia, onQuitar, onAgregarOtro } = props;
  const caja = useRef<HTMLDialogElement>(null);
  const titulo = useId();
  const unidad = unidadDe(especie);

  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    if (abierto && !el.open) el.showModal();
    if (!abierto && el.open) el.close();
  }, [abierto]);

  const filas = useMemo(
    () =>
      items.map((item) => ({
        item,
        cobertura: diasDeCobertura({
          kg: item.kg,
          gramosPorAnimal: item.gramosPorAnimal,
          animales,
        }),
      })),
    [items, animales],
  );

  const botonFrecuencia = (activo: boolean) =>
    `min-h-[var(--iw-size-touch-min)] rounded-[var(--iw-radius-control)] border-2 px-3 text-sm font-bold ${
      activo
        ? "border-[var(--iw-semantic-action-primary)] bg-[var(--iw-semantic-action-primary)] text-[var(--iw-semantic-action-primary-text)]"
        : "border-[var(--iw-semantic-border-strong)] bg-[var(--iw-semantic-bg-surface)] text-[var(--iw-semantic-text-primary)]"
    } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--iw-semantic-focus-ring)]`;

  /** El mismo botón de «Ver mi lista»: agregar se hace en el paso 3, así que este camino lleva de vuelta allá. */
  const botonAgregar = `inline-flex min-h-[var(--iw-size-touch-min)] items-center justify-center gap-1.5 rounded-[var(--iw-radius-control)] border-2 border-[var(--iw-semantic-action-primary)] bg-[var(--iw-semantic-bg-surface)] px-4 text-sm font-bold text-[var(--iw-semantic-action-primary)] hover:bg-[var(--iw-semantic-bg-feature)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--iw-semantic-focus-ring)]`;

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
        Escribe a cuánto te cuesta el kilo de cada uno: con tus precios se calcula la mezcla.
      </p>

      {items.length === 0 ? (
        <div className="mt-4">
          <p className="text-sm">Todavía no agregas alimentos.</p>
          <button type="button" onClick={onAgregarOtro} className={`${botonAgregar} mt-3`}>
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            Agregar alimento
          </button>
        </div>
      ) : (
        <ul className="mt-4 flex flex-col">
          {filas.map(({ item, cobertura }, i) => (
            <li
              key={item.id}
              className={`py-4 sm:grid sm:grid-cols-[minmax(0,1fr)_auto_auto_auto_auto] sm:items-start sm:gap-4 ${
                i > 0 ? "border-t border-[var(--iw-semantic-border-default)]" : ""
              }`}
            >
              <div className="min-w-0">
                <b className="text-sm">{item.nombre}</b>
                {item.pendiente ? (
                  <Tooltip text={"Al catálogo le falta un nutriente obligatorio de este alimento: por eso está en tu "
                    + "lista pero no en la mezcla. Con cuenta se ve cuál falta y se cura."}>
                    <span className="ml-1 text-xs text-[var(--iw-semantic-status-warning)] underline decoration-dotted underline-offset-2">
                      dato pendiente
                    </span>
                  </Tooltip>
                ) : null}
                <p className="mt-0.5 text-xs leading-snug text-[var(--iw-semantic-text-secondary)]">
                  {item.gramosPorAnimal === null
                    ? "Sin dato: no está en la mezcla de hoy."
                    : `${decimal(item.gramosPorAnimal)} g por ${unidad.singular} al día`}
                </p>
              </div>

              <div className="mt-2 sm:mt-0">
                <span className="flex items-center justify-start gap-1 sm:justify-end">
                  <label htmlFor={`precio-${item.id}`} className="text-xs font-semibold">
                    Precio por kilo
                  </label>
                  <Tooltip
                    text={item.precioKg === null
                      ? "Cuánto te cuesta a ti un kilo de este alimento. Vacío, la mezcla lo valora al precio de "
                        + "referencia que escribiste en el paso 3."
                      : "Este número es el que usa el cálculo: la mezcla se valora a tu precio y puede salir otra "
                        + "combinación."}
                  />
                </span>
                <div className="mt-1">
                  <CampoCifra
                    id={`precio-${item.id}`}
                    value={item.precioKg}
                    onCommit={(v) => onPrecio(item.id, v)}
                    prefijo="$"
                    sufijo="/kg"
                    className="h-[var(--iw-size-touch-min)] w-24 text-sm"
                  />
                </div>
              </div>

              <div className="mt-2 sm:mt-0">
                <span className="flex items-center justify-start gap-1 sm:justify-end">
                  <label htmlFor={`kg-${item.id}`} className="text-xs font-semibold">
                    Cantidad disponible
                  </label>
                  {/* La consecuencia va escrita debajo (es el resultado del campo), la explicación va en el
                      tooltip: en una fila de cinco columnas no caben dos líneas por campo. */}
                  <Tooltip text={"Cuánto te queda del alimento. No cambia la mezcla: con los gramos de la mezcla y el "
                    + "número de animales dice cuántos días les alcanza."} />
                </span>
                <div className="mt-1">
                  <CampoCifra
                    id={`kg-${item.id}`}
                    describedBy={`cob-${item.id}`}
                    value={item.kg}
                    onChange={(v) => onKg(item.id, v)}
                    sufijo="kg"
                    className="h-[var(--iw-size-touch-min)] w-24 text-sm"
                  />
                </div>
                <p id={`cob-${item.id}`} className="mt-1 text-xs leading-snug text-[var(--iw-semantic-text-secondary)]">
                  {cobertura.dias === null
                    ? cobertura.razon
                    : cobertura.dias < DIAS_DEL_MES
                      ? `Alcanza para ${entero(cobertura.dias)} días, menos de un mes.`
                      : `Alcanza para ${entero(cobertura.dias)} días.`}
                </p>
              </div>

              <div className="mt-2 sm:mt-0">
                <span className="flex items-center justify-start gap-1 sm:justify-end">
                  <span className="text-xs font-semibold">¿Cada cuánto se lo da?</span>
                  <Tooltip text={'«Permanente» obliga al alimento a entrar en la mezcla. «A veces» se prefiere pero no '
                    + "se exige: entra si le conviene al costo y, si esta mezcla no lo necesitó, no te lo reclama."} />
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

              <button
                type="button"
                onClick={() => onQuitar(item.id)}
                aria-label={`Quitar ${item.nombre} de mi lista`}
                className="mt-2 flex min-h-[var(--iw-size-touch-min)] w-full items-center justify-center gap-1.5 rounded-[var(--iw-radius-control)] border-2 border-[var(--iw-semantic-border-strong)] bg-[var(--iw-semantic-bg-surface)] px-3 text-sm font-bold sm:mt-0 sm:w-auto"
              >
                <X className="h-5 w-5 shrink-0" aria-hidden="true" />
                Quitar
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* En 360 px el botón y la nota lado a lado dejaban tres líneas de texto aplastadas: primero el botón,
          debajo la nota, y en escritorio vuelven a la misma línea. */}
      <div className="mt-5 flex flex-col-reverse items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs leading-snug text-[var(--iw-semantic-text-secondary)]">
          Nada sale de este navegador: el precio cambia cómo se valora la mezcla, los kilos solo cuentan los días.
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
