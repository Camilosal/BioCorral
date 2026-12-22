"use client";

import type { ReactNode } from "react";
import { Minus, TrendingDown, TrendingUp, type LucideIcon } from "lucide-react";
import { Tooltip } from "@/components/ui";
import type { PoolComponentKey } from "@/lib/analytics/unit-break-even";
import { formatCop, formatQty, round2, type LineResult, type PeriodModel } from "./calculator-model";

/**
 * Tramo rotulado de la calculadora. Antes cada zona solo llevaba un `aria-label`, invisible en
 * pantalla: no se podía distinguir lo que la persona escribió de lo que salió de un cálculo.
 */
export function Zone({
  id,
  title,
  caption,
  icon: Icon,
  className,
  children,
}: {
  id: string;
  title: string;
  /** Dice qué pertenece acá, para que el rótulo no haya que deducirlo del contenido. */
  caption: string;
  /**
   * Se pasa el componente, no un nombre: `AppIcon` resuelve por string y lo que no conoce lo
   * dibuja como `Package`, así que un icono escrito a mano saldría como una caja de cartón.
   */
  icon?: LucideIcon;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className={className}>
      <div className="flex items-center gap-2.5">
        {Icon ? (
          <span
            aria-hidden="true"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-feature)] text-[var(--iw-semantic-action-primary)]"
          >
            <Icon className="h-4 w-4" strokeWidth={2} />
          </span>
        ) : null}
        <h2 id={id} className="font-display text-xl font-bold tracking-tight text-[var(--iw-semantic-text-primary)]">
          {title}
        </h2>
      </div>
      <p className="mt-1 max-w-prose text-xs leading-relaxed text-[var(--iw-semantic-text-secondary)]">{caption}</p>
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

/** El paso que la persona no escribió, plegado junto al campo que lo origina y rotulado como cálculo. */
export function GroupCalculation({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details className="mt-3 rounded-[var(--iw-radius-control)] border border-dashed border-[var(--iw-semantic-border-input)] bg-[var(--iw-semantic-bg-subtle)]">
      <summary className="min-h-12 cursor-pointer px-3 py-2.5 text-xs font-bold uppercase tracking-wide text-[var(--iw-semantic-text-secondary)] hover:text-[var(--iw-semantic-text-primary)]">
        Cálculo · {label}
      </summary>
      <p className="px-3 pb-3 text-xs font-semibold leading-relaxed tabular-nums text-[var(--iw-semantic-text-primary)]">
        {children}
      </p>
    </details>
  );
}

/** El veredicto se pinta también con forma: el color solo no puede cargar el estado (WCAG 1.4.1). */
const GLIFO_TONO: Record<"neutral" | "good" | "bad", LucideIcon> = {
  good: TrendingUp,
  bad: TrendingDown,
  neutral: Minus,
};

/**
 * Ficha de resultado. `StatCard` recorta la cifra cuando no cabe en la columna de resultados,
 * y un monto de granja como `$ 3.287.760` debe leerse completo: aquí el valor nunca se abrevia.
 */
export function ResultTile({
  label,
  value,
  note,
  tip,
  tone,
  size = "body",
}: {
  label: string;
  value: string;
  note?: string;
  /** Cada cifra se entiende sola solo si dice de dónde salió: sin esto, un equilibrio parece un precio. */
  tip: string;
  /** Sin valor por defecto: una ficha que no compara contra nada no debe fingir que falta un dato. */
  tone?: "neutral" | "good" | "bad";
  size?: "head" | "body";
}) {
  const toneClass =
    tone === "bad"
      ? "text-[var(--iw-semantic-status-danger)]"
      : tone === "good"
        ? "text-[var(--iw-semantic-status-success)]"
        : "text-[var(--iw-semantic-text-primary)]";
  const Glifo = tone ? GLIFO_TONO[tone] : null;
  return (
    <div className="rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] px-3 py-2.5">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-semibold leading-tight text-[var(--iw-semantic-text-secondary)]">{label}</p>
        <Tooltip text={tip} />
      </div>
      <p
        className={`mt-1 flex items-baseline gap-1.5 font-bold leading-tight tabular-nums ${size === "head" ? "text-2xl" : "text-lg"} ${toneClass}`}
      >
        {Glifo ? <Glifo aria-hidden="true" className="h-[0.85em] w-[0.85em] shrink-0 self-center" strokeWidth={2.5} /> : null}
        {value}
      </p>
      {note ? <p className="mt-0.5 text-xs leading-tight text-[var(--iw-semantic-text-secondary)]">{note}</p> : null}
    </div>
  );
}

// Cada componente del pool conserva su color en toda la página; los números nunca van sobre el color.
const SEGMENT_TONE: Record<PoolComponentKey, string> = {
  directExpenses: "var(--iw-semantic-action-primary)",
  accruedFeedCost: "var(--iw-semantic-accent-ochre)",
  accruedSupplyCost: "var(--iw-semantic-accent-terracotta)",
  proratedSharedCost: "var(--iw-semantic-status-info)",
  imputedOwnerLabor: "var(--iw-color-ink-strong)",
  depreciationCost: "var(--iw-semantic-border-strong)",
};

export function PriceVsBreakEven({ line }: { line: LineResult }) {
  const cost = line.costPerTrade;
  if (cost === null) return null;
  const scale = Math.max(cost, line.pricePerTrade, 1);
  const rows = [
    { key: "price", label: `Tu precio por ${line.tradeName}`, value: line.pricePerTrade, tone: "var(--iw-semantic-action-primary)" },
    { key: "cost", label: `Punto de equilibrio por ${line.tradeName}`, value: cost, tone: "var(--iw-semantic-accent-ochre)" },
  ];
  return (
    <div
      role="group"
      aria-label={`Precio de venta ${formatCop(line.pricePerTrade)} por ${line.tradeName} frente al punto de equilibrio ${formatCop(cost)}.`}
      className="space-y-2.5"
    >
      {rows.map((row) => (
        <div key={row.key} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1">
          <span className="col-start-1 text-xs font-semibold text-[var(--iw-semantic-text-secondary)]">{row.label}</span>
          <span className="col-start-2 row-start-1 text-sm font-bold tabular-nums text-[var(--iw-semantic-text-primary)]">
            {formatCop(row.value)}
          </span>
          <div className="col-span-2 h-6 rounded-[var(--iw-radius-control)] bg-[var(--iw-semantic-bg-feature)]">
            <div
              className="h-6 rounded-[var(--iw-radius-control)]"
              style={{ width: `${Math.max((row.value / scale) * 100, 3)}%`, background: row.tone }}
            />
          </div>
        </div>
      ))}
      <p className="text-xs leading-relaxed tabular-nums text-[var(--iw-semantic-text-secondary)]">
        Las dos barras están a la misma escala.{" "}
        {line.marginPerTrade === null
          ? `Escribe el precio que te pagan por ${line.tradeName} para ver la comparación.`
          : line.marginPerTrade >= 0
            ? `Te quedan ${formatCop(line.marginPerTrade)} por ${line.tradeName} después de cubrir los gastos del período.`
            : `Te faltan ${formatCop(Math.abs(line.marginPerTrade))} por ${line.tradeName} para cubrir los gastos.`}
      </p>
    </div>
  );
}

export function PoolComposition({
  line,
  labels,
  unitLabel,
}: {
  line: LineResult;
  labels: Record<PoolComponentKey, string>;
  unitLabel: string;
}) {
  const rows = [...line.breakdown].filter((entry) => entry.amount > 0).sort((a, b) => b.amount - a.amount);
  if (rows.length === 0) return null;
  const top = rows[0].amount;
  const perEgg = line.costPerUnit;
  return (
    <div
      role="group"
      aria-label={`Los gastos que carga ${line.unitPlural} suman ${formatCop(line.poolCost)} en ${rows.length} componentes.`}
      className="space-y-3"
    >
      <div className="flex h-2.5 overflow-hidden rounded-[var(--iw-radius-pill)] bg-[var(--iw-semantic-bg-feature)]">
        {rows.map((entry) => (
          <span
            key={entry.key}
            aria-hidden="true"
            style={{ width: `${entry.sharePct}%`, background: SEGMENT_TONE[entry.key] }}
          />
        ))}
      </div>
      <ul className="space-y-2">
        {rows.map((entry) => (
          <li key={entry.key} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1">
            <span className="flex items-center gap-2 text-xs font-semibold text-[var(--iw-semantic-text-primary)]">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 shrink-0 rounded-[var(--iw-radius-xs)]"
                style={{ background: SEGMENT_TONE[entry.key] }}
              />
              {labels[entry.key]}
            </span>
            <span className="text-xs tabular-nums text-[var(--iw-semantic-text-secondary)]">
              {formatCop(entry.amount)} · {formatQty(entry.sharePct)}%
            </span>
            <div className="col-span-2 h-2 rounded-[var(--iw-radius-control)] bg-[var(--iw-semantic-bg-feature)]">
              <div
                className="h-2 rounded-[var(--iw-radius-control)]"
                style={{ width: `${Math.max((entry.amount / top) * 100, 2)}%`, background: SEGMENT_TONE[entry.key] }}
              />
            </div>
          </li>
        ))}
      </ul>
      {perEgg !== null && (
        <p className="text-xs leading-relaxed tabular-nums text-[var(--iw-semantic-text-secondary)]">
          {formatCop(line.poolCost)} ÷ {unitLabel} ={" "}
          <strong className="text-[var(--iw-semantic-text-primary)]">{formatCop(perEgg)}</strong> por{" "}
          {line.unitName}
          {line.key === "huevos" && line.costPerTrade !== null
            ? ` · ${formatCop(line.costPerTrade)} por ${line.tradeName}`
            : ""}
        </p>
      )}
    </div>
  );
}

export function RevenueVsExpenses({ model }: { model: PeriodModel }) {
  const { totalExpenses, totalRevenue, coveragePct } = model;
  if (totalExpenses <= 0) return null;
  const reached = coveragePct !== null && coveragePct >= 100;
  const scale = Math.max(totalExpenses, totalRevenue ?? 0, 1);
  const rows = [
    { key: "expenses", label: "Egresos del período", value: totalExpenses, tone: "var(--iw-semantic-accent-terracotta)" },
    {
      key: "revenue",
      label: "Ingresos del período",
      value: totalRevenue ?? 0,
      tone: "var(--iw-semantic-action-primary)",
    },
  ];
  return (
    <div
      role="group"
      aria-label={
        totalRevenue === null
          ? `Los egresos del período son ${formatCop(totalExpenses)}. Falta el precio de venta para calcular los ingresos.`
          : `Los ingresos de ${formatCop(totalRevenue)} cubren ${formatQty(coveragePct ?? 0)}% de los egresos de ${formatCop(totalExpenses)}.`
      }
      className="space-y-3"
    >
      {rows.map((row) => (
        <div key={row.key} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1">
          <span className="col-start-1 text-xs font-semibold text-[var(--iw-semantic-text-secondary)]">{row.label}</span>
          <span className="col-start-2 row-start-1 text-sm font-bold tabular-nums text-[var(--iw-semantic-text-primary)]">
            {row.key === "revenue" && totalRevenue === null ? "—" : formatCop(row.value)}
          </span>
          <div className="col-span-2 h-6 rounded-[var(--iw-radius-control)] bg-[var(--iw-semantic-bg-feature)]">
            <div
              className="h-6 rounded-[var(--iw-radius-control)]"
              style={{ width: `${Math.max((row.value / scale) * 100, row.value > 0 ? 3 : 0)}%`, background: row.tone }}
            />
          </div>
        </div>
      ))}
      {coveragePct !== null && (
        <p className="text-xs leading-relaxed tabular-nums text-[var(--iw-semantic-text-secondary)]">
          <span
            className="mr-1 inline-block h-2.5 w-2.5 rounded-[var(--iw-radius-xs)] align-baseline"
            style={{ background: reached ? "var(--iw-semantic-action-primary)" : "var(--iw-semantic-status-warning)" }}
            aria-hidden="true"
          />
          {formatQty(coveragePct)}% de los gastos quedan cubiertos con lo vendido.{" "}
          {model.linesWithoutPrice.length > 0
            ? `Falta el precio de ${model.linesWithoutPrice.join(" y ")}: el ingreso mostrado está incompleto.`
            : "La diferencia no es la utilidad del negocio: solo resume lo que tú escribiste."}
        </p>
      )}
    </div>
  );
}

export function SharedCostSplit({ model }: { model: PeriodModel }) {
  const { flock, egg, meat } = model;
  if (!meat.active) return null;
  const carnePct = Math.min(Math.max(flock.repartoPct, 0), 100);
  // El empaque no pasa por el reparto, así que se nombra aparte: si se sumara al porcentaje, la
  // multiplicación que se muestra dejaría de dar el número que está al lado.
  const carneCompartida = round2(meat.poolCost - model.expenses.empaqueCarne);
  return (
    <div
      role="group"
      aria-label={`Del gasto del período de ${formatCop(model.totalExpenses)}, ${formatCop(meat.poolCost)} se imputa a la carne y ${formatCop(egg.poolCost)} al huevo.`}
      className="rounded-[var(--iw-radius-card)] border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-subtle)] px-4 py-3 space-y-2"
    >
      <p className="text-xs font-bold uppercase tracking-wide text-[var(--iw-semantic-text-secondary)]">
        Cómo se repartió el gasto
      </p>
      <div className="flex h-2.5 overflow-hidden rounded-[var(--iw-radius-pill)] bg-[var(--iw-semantic-bg-feature)]">
        <span aria-hidden="true" style={{ width: `${100 - carnePct}%`, background: "var(--iw-semantic-action-primary)" }} />
        <span aria-hidden="true" style={{ width: `${carnePct}%`, background: "var(--iw-semantic-accent-terracotta)" }} />
      </div>
      <p className="text-xs leading-relaxed tabular-nums text-[var(--iw-semantic-text-secondary)]">
        {formatQty(flock.avesDiaHuevos)} aves-día de postura y {formatQty(flock.avesDiaCarne)} de carne ·{" "}
        {formatQty(carnePct)}% de {formatCop(model.expenses.compartidos)} ={" "}
        <strong className="text-[var(--iw-semantic-text-primary)]">{formatCop(carneCompartida)}</strong> para la carne,{" "}
        más {formatCop(model.expenses.empaqueCarne)} de empaque que no se reparte.
        {flock.repartoEscrito ? " El porcentaje lo escribiste tú." : " Sacado de los aves-día."}
      </p>
      <p className="text-xs leading-relaxed tabular-nums text-[var(--iw-semantic-text-secondary)]">
        La división es sobre lo comercializado — {formatQty(flock.comercializadoPct)}% de {formatQty(flock.huevos)} huevos
        y de {formatQty(flock.kgCanal)} kg de canal — porque lo que se queda en la casa no tiene a quién venderse.
      </p>
    </div>
  );
}
