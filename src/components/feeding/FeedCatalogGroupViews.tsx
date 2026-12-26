"use client";

import type { ComponentProps, ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { Button, Tooltip } from "@/components/ui";
import {
  resolveFeedBase,
  type FeedBaseBucket,
  type GroupableFeed,
} from "@/lib/feeding/feed-catalog-grouping";
import type { RowRole, StandardFeedItem } from "@/lib/feeding/standard-feed-catalog";

/**
 * Presentación compartida del catálogo agrupado por alimento (sub-proyecto A de
 * docs/plan-formulador-dietas-a-catalogo.md).
 *
 * La pantalla de alimentación y el picker de alimentos muestran el mismo objeto: un alimento
 * padre con sus presentaciones debajo y, al pie, las filas del maestro que no se ofrecen como
 * alimento. Sin estas piezas cada pantalla mantenía su propia copia del encabezado, de la
 * tarjeta y del bloque de descarte, y las dos divergían en lo único que importa: qué filas se
 * nombran y cuáles desaparecen.
 *
 * Aquí no hay estado ni datos: el criterio de elegibilidad lo pone
 * `@/lib/feeding/feed-catalog-grouping` y cada pantalla sigue trayendo su propio catálogo. Lo
 * que sí difiere de verdad entre las dos superficies —el cuerpo de la tarjeta (la página muestra
 * MS y PB del maestro; el picker muestra especie, alias y stock de la bodega), el contenedor
 * (grid de tres columnas frente a pila vertical) y las acciones (vincular frente a elegir y
 * cerrar)— se queda en la pantalla que lo es. Unificar eso sería rediseñar, no extraer.
 */

/** Variantes de `Button` sin duplicar la lista: se derivan del propio componente. */
type ButtonVariant = NonNullable<ComponentProps<typeof Button>["variant"]>;

/**
 * Frase que explica por qué el módulo descartó una fila. El rol lo decide
 * `resolveFeedBase`; aquí solo se traduce a texto, no se reimplementa el criterio.
 */
export function motivoDeDescarte(rowRole: RowRole | null): string {
  if (rowRole === "condicion") return "condición sanitaria, no un alimento";
  if (rowRole === "referencia") return "fila de referencia del catálogo";
  return "sin ficha en el maestro";
}

/**
 * Un alimento padre: su encabezado con el conteo de presentaciones, lo que la pantalla pinte
 * dentro (tarjetas) y las notas de condición o referencia del grupo.
 *
 * `prefijoId` separa los `id` de encabezado entre superficies: dos modales abiertos a la vez
 * pueden mostrar el mismo alimento y un `id` duplicado rompería el `aria-labelledby`. El prefijo
 * por defecto deja intactos los identificadores que la página ya usaba.
 */
export function FeedBaseGroupSection<T extends GroupableFeed>({
  grupo,
  prefijoId = "base",
  iconoEnNota = false,
  children,
}: {
  grupo: Pick<FeedBaseBucket<T>, "baseLabel" | "opciones" | "notas">;
  prefijoId?: string;
  /** El picker marca la nota con un triángulo; la página no lo usaba y sigue sin usarlo. */
  iconoEnNota?: boolean;
  children: ReactNode;
}) {
  const headingId = `${prefijoId}-${grupo.baseLabel.replace(/[^\p{L}\p{N}]+/gu, "-")}`;
  return (
    <section aria-labelledby={headingId} className="space-y-2">
      <h4
        id={headingId}
        className="flex flex-wrap items-baseline gap-x-2 font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--iw-semantic-action-primary)]"
      >
        {grupo.baseLabel}
        <span className="font-sans text-[10px] font-semibold normal-case tracking-normal text-[var(--iw-semantic-text-secondary)]">
          {grupo.opciones.length} {grupo.opciones.length === 1 ? "presentación" : "presentaciones"}
        </span>
      </h4>

      {children}

      {grupo.notas.length > 0 && (
        <ul className="space-y-1.5">
          {grupo.notas.map((nota) => (
            <li
              key={nota.id}
              className="flex items-start gap-2 rounded-lg border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-subtle)] px-3 py-2 text-[11px] leading-relaxed text-[var(--iw-semantic-text-secondary)]"
            >
              {iconoEnNota && <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
              <span>
                <strong className="font-semibold text-[var(--iw-semantic-text-primary)]">{nota.name}.</strong>{" "}
                {nota.texto}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * Tarjeta de una presentación. La página y el picker ya dibujaban exactamente este armazón; lo
 * que cada una le aporta es su propio dato: la miniatura, la etiqueta del código, el cuerpo
 * (children) y las acciones.
 */
export function FeedOptionCard({
  feedId,
  nombre,
  miniatura,
  codigo,
  stateLabel,
  stateNote,
  isSelected,
  onApply,
  etiquetaAplicar,
  etiquetaSeleccionado,
  variante,
  accionExtra,
  children,
}: {
  feedId: string;
  nombre: string;
  /** Cada pantalla resuelve su imagen: la página lee la fila del maestro, el picker el perfil efectivo de la bodega. */
  miniatura: string;
  /** `null` oculta la insignia: el picker solo la pinta cuando el alimento de bodega apunta a un IG. */
  codigo: string | null;
  stateLabel: string;
  stateNote: string | null;
  isSelected: boolean;
  onApply: (feedId: string) => void;
  etiquetaAplicar: string;
  etiquetaSeleccionado: string;
  /** Sin valor manda `Button` su por defecto, que es lo que el picker hacía hoy. */
  variante?: ButtonVariant;
  /** El botón «Ver ficha» del picker; la página no tiene. */
  accionExtra?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div
      className={`flex flex-col gap-3 rounded-xl border p-3 sm:flex-row sm:items-center sm:justify-between ${
        isSelected
          ? "border-[var(--iw-semantic-action-primary)] bg-[var(--iw-semantic-bg-feature)]"
          : "border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)]"
      }`}
    >
      <div className="flex min-w-0 items-start gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={miniatura}
          alt={nombre}
          className="h-14 w-16 shrink-0 rounded-lg border border-[var(--iw-semantic-border-default)] object-cover"
        />
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-sm font-bold text-[var(--iw-semantic-text-primary)]">
              {nombre}
            </span>
            {codigo && (
              <span className="rounded border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-subtle)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--iw-semantic-text-secondary)]">
                {codigo}
              </span>
            )}
            {stateLabel && (
              <span className="rounded-full border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-page)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--iw-semantic-text-secondary)]">
                {stateLabel}
              </span>
            )}
            {stateNote && <Tooltip text={stateNote} />}
          </div>
          {children}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
        {accionExtra}
        <Button
          type="button"
          variant={variante}
          onClick={() => onApply(feedId)}
          className="min-h-[36px] px-3 py-1 text-xs"
        >
          {isSelected ? etiquetaSeleccionado : etiquetaAplicar}
        </Button>
      </div>
    </div>
  );
}

/**
 * Coincidencias del filtro que el maestro no ofrece como alimento. Spec §6: se nombran, no se
 * esconden. Spec §2: sin maestro cargado no hay rol verificado, así que `catalogoResuelto` corta
 * el bloque entero — no se le puede afirmar «no se ofrece» a una fila que nunca se consultó.
 */
export function FeedNoOfrecidosBlock<T extends GroupableFeed>({
  items,
  catalogoResuelto,
  catalogo,
  motivoDeDescarte: explicarMotivo,
}: {
  items: readonly T[];
  catalogoResuelto: boolean;
  /** El maestro completo: el rol de la fila solo se conoce contra él. */
  catalogo: readonly StandardFeedItem[];
  motivoDeDescarte: (rowRole: RowRole | null) => string;
}) {
  if (!catalogoResuelto || items.length === 0) return null;
  return (
    <div className="space-y-1 rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-subtle)] px-3 py-2.5 text-[11px] leading-relaxed text-[var(--iw-semantic-text-secondary)]">
      <p className="flex items-center gap-2 font-semibold text-[var(--iw-semantic-text-primary)]">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        No se ofrecen como alimento:
      </p>
      <ul className="space-y-1">
        {items.map((feed) => (
          <li key={feed.id}>
            <strong className="font-semibold text-[var(--iw-semantic-text-primary)]">
              {feed.name}
            </strong>
            {" · "}
            {/* La tarjeta del grid del catálogo ya dice código y estado; acá era el nombre a secas y
                con nueve filas homónimas no había cómo saber cuál es la que se descartó (E-2). */}
            {feed.id}
            {feed.sanitaryStatus ? ` · ${feed.sanitaryStatus}` : ""}
            {" · "}
            {explicarMotivo(resolveFeedBase(feed, catalogo).rowRole)}
          </li>
        ))}
      </ul>
    </div>
  );
}
