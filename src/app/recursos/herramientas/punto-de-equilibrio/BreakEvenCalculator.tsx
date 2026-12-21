"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Badge, Tooltip } from "@/components/ui";
import { trackAnalyticsEvent } from "@/components/AnalyticsTracker";
import type { PoolComponentKey } from "@/lib/analytics/unit-break-even";
import { NumericField } from "./NumericField";
import { PoolComposition, PriceVsBreakEven, RevenueVsExpenses, SharedCostSplit } from "./CalculatorVisuals";
import {
  BLANK_VALUES,
  BREAKDOWN_LABELS,
  EGGS_PER_CUBETA,
  EXAMPLE_VALUES,
  FIELDS,
  GROUP_TITLES,
  buildPeriodModel,
  formatCop,
  formatQty,
  type FieldGroup,
  type LineResult,
  type PeriodModel,
  type RawValues,
} from "./calculator-model";

const FIELD_GRID = "grid gap-4 sm:grid-cols-2";
const GROUP =
  "rounded-[var(--iw-radius-card)] border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] px-4 py-4 sm:px-5";
const GROUP_LEGEND = "px-1 text-sm font-bold text-[var(--iw-semantic-text-primary)]";
const CARD =
  "rounded-[var(--iw-radius-card)] border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-subtle)] px-4 py-4";

const GROUP_ORDER: FieldGroup[] = ["plantel", "alimento", "gastoAves", "gastoPeriodo", "ventas", "reparto"];

const REPARTO_HELP =
  "Mientras los dos grupos estén en el mismo galpón y coman del mismo comedero, los aves-día son la base más justa: reparten el gasto según el tiempo que cada grupo estuvo consumiendo. Escríbelo solo si tu realidad es otra.";

/** Muestra el cálculo que la persona no escribió, para que la cifra se pueda discutir y no solo leer. */
function Derivation({ children }: { children: ReactNode }) {
  return (
    <p className="mt-3 rounded-[var(--iw-radius-control)] bg-[var(--iw-semantic-bg-feature)] px-3 py-2 text-xs font-semibold leading-relaxed tabular-nums text-[var(--iw-semantic-text-primary)]">
      {children}
    </p>
  );
}

/**
 * Ficha de resultado. `StatCard` recorta la cifra cuando no cabe en la columna de resultados,
 * y un monto de granja como `$ 3.287.760` debe leerse completo: aquí el valor nunca se abrevia.
 */
function ResultTile({
  label,
  value,
  note,
  tone = "neutral",
  size = "body",
}: {
  label: string;
  value: string;
  note?: string;
  tone?: "neutral" | "good" | "bad";
  size?: "head" | "body";
}) {
  const toneClass =
    tone === "bad"
      ? "text-[var(--iw-semantic-status-danger)]"
      : tone === "good"
        ? "text-[var(--iw-semantic-status-success)]"
        : "text-[var(--iw-semantic-text-primary)]";
  return (
    <div className="rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] px-3 py-2.5">
      <p className="text-xs font-semibold leading-tight text-[var(--iw-semantic-text-secondary)]">{label}</p>
      <p
        className={`mt-1 font-bold leading-tight tabular-nums ${size === "head" ? "text-2xl" : "text-lg"} ${toneClass}`}
      >
        {value}
      </p>
      {note ? <p className="mt-0.5 text-xs leading-tight text-[var(--iw-semantic-text-secondary)]">{note}</p> : null}
    </div>
  );
}

function LineBlock({ line, model }: { line: LineResult; model: PeriodModel }) {
  if (!line.active) return null;
  const unitLabel = `${formatQty(line.units)} ${line.unitPlural}`;
  const origin =
    line.key === "huevos"
      ? `${formatQty(model.flock.huevosDia)} huevos al día × ${formatQty(model.flock.dias)} días = ${unitLabel} · ${formatQty(line.tradeUnits)} cubetas`
      : `${formatQty(model.flock.avesCarne)} aves × ${formatQty(model.flock.pesoCanalAve)} kg = ${unitLabel}`;
  return (
    <section aria-label={`Línea de ${line.unitPlural}`} className={CARD}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 className="text-sm font-bold text-[var(--iw-semantic-text-primary)]">
          {line.key === "huevos" ? "Huevos" : "Carne en canal"}
        </h3>
        <p className="text-xs leading-relaxed tabular-nums text-[var(--iw-semantic-text-secondary)]">{origin}</p>
      </div>
      <div className="mt-4 space-y-4">
        <PriceVsBreakEven line={line} />
        <PoolComposition line={line} labels={BREAKDOWN_LABELS} unitLabel={unitLabel} />
        {line.marginPerTrade !== null ? (
          <p
            className={`rounded-[var(--iw-radius-control)] border px-3 py-2 text-sm font-bold ${
              line.belowBreakEven
                ? "border-[var(--iw-semantic-status-danger)] text-[var(--iw-semantic-status-danger)]"
                : "border-[var(--iw-semantic-status-success)] text-[var(--iw-semantic-status-success)]"
            }`}
          >
            {line.belowBreakEven
              ? `Estás cobrando ${formatCop(Math.abs(line.marginPerTrade))} por ${line.tradeName} por debajo de lo que cuesta producirlo.`
              : `Tu precio cubre lo registrado y deja ${formatCop(line.marginPerTrade)} por ${line.tradeName}.`}
          </p>
        ) : (
          <p className="text-sm font-semibold text-[var(--iw-semantic-text-primary)]">
            Escribe el {line.key === "huevos" ? "precio de la cubeta" : "precio del kilo en canal"} para comparar contra
            el costo.
          </p>
        )}
      </div>
    </section>
  );
}

export function BreakEvenCalculator() {
  const [raw, setRaw] = useState<RawValues>(() => ({ ...EXAMPLE_VALUES }));
  const [isExample, setIsExample] = useState(true);
  const announced = useRef(false);

  const model = useMemo(() => buildPeriodModel(raw), [raw]);
  const { flock, expenses } = model;

  useEffect(() => {
    if (!model.hasAnything || announced.current) return;
    announced.current = true;
    trackAnalyticsEvent("break_even_calculated", { lineas: model.meat.active ? "huevos-y-carne" : "huevos" });
  }, [model.hasAnything, model.meat.active]);

  const patch = (changes: Partial<RawValues>) => {
    setIsExample(false);
    setRaw((prev) => ({ ...prev, ...changes }));
  };

  return (
    <div className="mt-6 space-y-5">
      <div className="flex flex-wrap items-center gap-3 rounded-[var(--iw-radius-card)] border border-[var(--iw-semantic-accent-ochre)]/45 bg-[var(--iw-semantic-bg-subtle)] px-4 py-3">
        {isExample ? (
          <>
            <Badge color="yellow">Ejemplo ilustrativo</Badge>
            <p className="flex-1 text-sm leading-relaxed text-[var(--iw-semantic-text-primary)]">
              Estas cifras son de ejemplo, no salieron de tu galpón. Escribe encima: todo se recalcula en tu navegador.
            </p>
          </>
        ) : (
          <p className="flex-1 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
            Todo se calcula en este navegador: ningún dato sale de tu equipo ni se guarda.
          </p>
        )}
        <button
          type="button"
          onClick={isExample ? () => setRaw({ ...BLANK_VALUES }) : () => setRaw({ ...EXAMPLE_VALUES })}
          className="min-h-12 rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-strong)] px-3 text-sm font-semibold text-[var(--iw-semantic-text-primary)] hover:bg-[var(--iw-semantic-bg-feature)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--iw-semantic-focus-ring)]"
        >
          {isExample ? "Vaciar campos" : "Cargar ejemplo ilustrativo"}
        </button>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-start">
        <div className="order-2 space-y-4">
          {GROUP_ORDER.map((group) => (
            <fieldset key={group} className={GROUP}>
              <legend className={GROUP_LEGEND}>{GROUP_TITLES[group].title}</legend>
              <p className="px-1 text-xs leading-relaxed text-[var(--iw-semantic-text-secondary)]">
                {GROUP_TITLES[group].detail}
              </p>
              <div className={`mt-3 ${FIELD_GRID}`}>
                {FIELDS.filter((field) => field.group === group).map((field) => (
                  <NumericField
                    key={field.key}
                    label={field.label}
                    help={field.help}
                    suffix={field.suffix}
                    kind={field.kind}
                    value={raw[field.key]}
                    onValueChange={(value) => patch({ [field.key]: value })}
                  />
                ))}
              </div>

              {group === "plantel" && flock.huevos > 0 && (
                <Derivation>
                  {formatQty(flock.avesPonedoras)} aves × {formatQty(flock.posturaPct)}% ={" "}
                  {formatQty(flock.huevosDia)} huevos al día × {formatQty(flock.dias)} días ={" "}
                  {formatQty(flock.huevos)} huevos = {formatQty(flock.cubetas)} cubetas de {EGGS_PER_CUBETA}
                </Derivation>
              )}
              {group === "alimento" && flock.kgAlimento > 0 && (
                <Derivation>
                  {formatQty(flock.avesComiendo)} aves comiendo × {formatQty(flock.gramosPorAveDia)} g ×{" "}
                  {formatQty(flock.dias)} días = {formatQty(flock.kgAlimento)} kg ×{" "}
                  {formatCop(flock.precioKgAlimento)} = {formatCop(expenses.alimento)}
                </Derivation>
              )}
              {group === "gastoAves" && expenses.empaque > 0 && (
                <Derivation>
                  {formatCop(expenses.empaque)} de empaque queda completo en el huevo; {formatCop(expenses.alimento)} de
                  alimento y {formatCop(expenses.insumos)} de insumos se reparten con los aves-día.
                </Derivation>
              )}
              {group === "gastoPeriodo" && expenses.generales > 0 && (
                <Derivation>Gastos generales del período: {formatCop(expenses.generales)}</Derivation>
              )}
              {group === "ventas" && flock.kgCanal > 0 && (
                <Derivation>
                  {formatQty(flock.avesCarne)} aves × {formatQty(flock.pesoCanalAve)} kg = {formatQty(flock.kgCanal)} kg
                  de canal × {formatCop(model.meat.pricePerTrade)} = {formatCop(model.meat.revenue)}
                </Derivation>
              )}
              {group === "reparto" && (
                <>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <p className="flex-1 text-xs leading-relaxed tabular-nums text-[var(--iw-semantic-text-primary)]">
                      {formatQty(flock.avesDiaHuevos)} aves-día de postura ({formatQty(flock.avesPonedoras)} aves ×{" "}
                      {formatQty(flock.dias)} días) y {formatQty(flock.avesDiaCarne)} de carne ({formatQty(flock.avesCarne)}{" "}
                      × {formatQty(flock.dias)}) → {formatQty(flock.repartoAutoPct)}% para la carne.
                    </p>
                    <Tooltip text={REPARTO_HELP} />
                  </div>
                  {flock.repartoEscrito && (
                    <button
                      type="button"
                      onClick={() => patch({ repartoCarnePct: "" })}
                      className="mt-3 min-h-12 rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-strong)] px-3 text-sm font-semibold text-[var(--iw-semantic-text-primary)] hover:bg-[var(--iw-semantic-bg-feature)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--iw-semantic-focus-ring)]"
                    >
                      Volver al porcentaje de aves-día
                    </button>
                  )}
                </>
              )}
            </fieldset>
          ))}
        </div>

        <section aria-label="Resultado del punto de equilibrio" className="order-1 space-y-4 lg:order-2">
          {!model.hasAnything ? (
            <div className={CARD}>
              <p className="text-sm font-semibold text-[var(--iw-semantic-text-primary)]">
                Escribe cuántas aves tienes, cuánto comen y cuánto gastaste. Con eso ya se ve el equilibrio por huevo y
                por kilo de canal.
              </p>
            </div>
          ) : (
            <>
              <div className="rounded-[var(--iw-radius-card)] border-2 border-[var(--iw-semantic-border-strong)] bg-[var(--iw-semantic-bg-surface)] px-4 py-4 sm:px-5 lg:sticky lg:top-24">
                <p className="sr-only" role="status">
                  El equilibrio es {formatCop(model.egg.costPerUnit)} por huevo y {formatCop(model.meat.costPerUnit)} por
                  kilo de canal. Los egresos del período suman {formatCop(model.totalExpenses)}; los ingresos{" "}
                  {model.totalRevenue === null ? "aún no se pueden calcular" : formatCop(model.totalRevenue)}.
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <ResultTile
                    size="head"
                    label="Punto de equilibrio por huevo"
                    value={formatCop(model.egg.costPerUnit)}
                    note={`Por cubeta de ${EGGS_PER_CUBETA}: ${formatCop(model.egg.costPerTrade)}`}
                  />
                  <ResultTile
                    size="head"
                    label="Equilibrio por kilo de canal"
                    value={model.meat.active ? formatCop(model.meat.costPerUnit) : "Sin aves de carne"}
                    note={
                      model.meat.active ? `${formatQty(model.meat.units)} kg en canal en el período` : "Escribe cuántas aves salieron para carne."
                    }
                  />
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <ResultTile
                    label="Ingresos menos egresos"
                    value={model.result === null ? "Falta un precio" : formatCop(model.result)}
                    tone={model.result === null ? "neutral" : model.result < 0 ? "bad" : "good"}
                  />
                  <ResultTile
                    label="Gastos cubiertos"
                    value={model.coveragePct === null ? "Falta un precio" : `${formatQty(model.coveragePct)}%`}
                    tone={model.coveragePct === null ? "neutral" : model.coveragePct < 100 ? "bad" : "good"}
                  />
                </div>
                <div className="mt-4">
                  <RevenueVsExpenses model={model} />
                </div>
              </div>

              <SharedCostSplit model={model} />
              <LineBlock line={model.egg} model={model} />
              <LineBlock line={model.meat} model={model} />

              {model.egg.hasPrice && (
                <p className="text-xs leading-relaxed tabular-nums text-[var(--iw-semantic-text-secondary)]">
                  Ingreso de huevos = {formatQty(flock.cubetas)} cubetas × {formatCop(model.egg.pricePerTrade)} ={" "}
                  {formatCop(model.egg.revenue)}. Los gastos cubren toda la producción del período, se venda o no: la
                  diferencia entre ingresos y egresos no es la utilidad del negocio.
                </p>
              )}

              <details className={CARD}>
                <summary className="cursor-pointer text-sm font-semibold text-[var(--iw-semantic-text-primary)]">
                  Ver los números sin formato
                </summary>
                {[model.egg, model.meat].map((line) =>
                  line.active ? (
                    <table
                      key={line.key}
                      className="mt-3 w-full text-left text-sm text-[var(--iw-semantic-text-primary)]"
                    >
                      <caption className="pb-1 text-left text-xs font-bold uppercase tracking-wide text-[var(--iw-semantic-text-secondary)]">
                        {line.key === "huevos" ? "Huevos" : "Carne en canal"}
                      </caption>
                      <thead>
                        <tr className="text-[var(--iw-semantic-text-secondary)]">
                          <th className="py-1 font-semibold">Componente</th>
                          <th className="py-1 font-semibold">COP</th>
                          <th className="py-1 font-semibold">Participación</th>
                        </tr>
                      </thead>
                      <tbody>
                        {line.breakdown
                          .filter((entry) => entry.amount > 0)
                          .map((entry) => (
                            <tr key={entry.key} className="border-t border-[var(--iw-semantic-border-default)]">
                              <td className="py-1">{BREAKDOWN_LABELS[entry.key as PoolComponentKey]}</td>
                              <td className="py-1 tabular-nums">{formatCop(entry.amount)}</td>
                              <td className="py-1 tabular-nums">{formatQty(entry.sharePct)}%</td>
                            </tr>
                          ))}
                        <tr className="border-t border-[var(--iw-semantic-border-default)]">
                          <td className="py-1 font-semibold">Total del período</td>
                          <td className="py-1 font-semibold tabular-nums">{formatCop(line.poolCost)}</td>
                          <td className="py-1 tabular-nums">
                            {formatQty(line.units)} {line.unitPlural}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  ) : null,
                )}
              </details>

              <div className="flex flex-wrap gap-3 pt-1">
                <Link
                  href="/planes"
                  className="inline-flex min-h-12 items-center rounded-[var(--iw-radius-control)] bg-[var(--iw-semantic-action-primary)] px-4 text-sm font-bold text-[var(--iw-semantic-action-primary-text)] hover:bg-[var(--iw-semantic-action-primary-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--iw-semantic-focus-ring)]"
                >
                  Registrar costos y ventas en BioCorral
                </Link>
                <Link
                  href="/funcionalidades"
                  className="inline-flex min-h-12 items-center text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4"
                >
                  Ver cómo la app calcula esto con tus datos reales
                </Link>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
