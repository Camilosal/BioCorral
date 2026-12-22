"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Calculator, PenLine, Sigma } from "lucide-react";
import { Badge } from "@/components/ui";
import { trackAnalyticsEvent } from "@/components/AnalyticsTracker";
import { NumericField } from "../punto-de-equilibrio/NumericField";
import {
  GroupCalculation,
  PoolComposition,
  PriceVsBreakEven,
  ResultTile,
  RevenueVsExpenses,
  Zone,
} from "../punto-de-equilibrio/CalculatorVisuals";
import {
  BLANK_VALUES,
  EGGS_PER_CUBETA,
  EXAMPLE_VALUES,
  FIELDS,
  GROUP_TITLES,
  breakdownLabelsFor,
  buildPeriodModel,
  formatCop,
  formatQty,
  formatSignedCop,
  formatSignedPct,
  toNumber,
  type RawValues,
} from "../punto-de-equilibrio/calculator-model";
import { calibreFila, type CalibreFila } from "./egg-calibre";
import { EGG_FIELD_KEYS, EGG_GROUP_ORDER, soloHuevos } from "./egg-fields";

const FIELD_GRID = "grid gap-4 sm:grid-cols-2";
const GROUP =
  "rounded-[var(--iw-radius-card)] border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] px-4 py-4 sm:px-5";
const GROUP_LEGEND = "px-1 text-sm font-bold text-[var(--iw-semantic-text-primary)]";
const CARD =
  "rounded-[var(--iw-radius-card)] border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-subtle)] px-4 py-4";

const EGG_KEYS = new Set(EGG_FIELD_KEYS);
const EGG_EXAMPLE: RawValues = soloHuevos(EXAMPLE_VALUES);
const EGG_BLANK: RawValues = soloHuevos(BLANK_VALUES);

const VENTAS_DETAIL =
  "Tú escribes los precios: la calculadora no los deduce de totales ni de promedios. El costo de la cubeta es uno solo, los calibres se comparan contra él.";

const CALIBRE_B_HELP =
  "La calidad que menos se paga sale del mismo galpón y costó lo mismo producirse. Escríbela para ver cuánto deja, no para que la calculadora la suponga.";

export function EggCostCalculator() {
  const [raw, setRaw] = useState<RawValues>(() => ({ ...EGG_EXAMPLE }));
  const [calibreB, setCalibreB] = useState("");
  const [isExample, setIsExample] = useState(true);
  const announced = useRef(false);

  const model = useMemo(() => buildPeriodModel(raw), [raw]);
  const { flock, egg } = model;

  const filas = useMemo(
    () =>
      [
        { nombre: "Calibre AAA", escrito: raw.precioCubeta },
        { nombre: "Calibre B", escrito: calibreB },
      ]
        .map((calibre) => calibreFila(calibre.nombre, calibre.escrito, egg.costPerTrade))
        .filter((fila): fila is CalibreFila => fila !== null),
    [raw.precioCubeta, calibreB, egg.costPerTrade],
  );

  useEffect(() => {
    if (!model.hasAnything || announced.current) return;
    announced.current = true;
    trackAnalyticsEvent("egg_cost_calculated", { calibres: filas.length > 1 ? "dos" : "uno" });
  }, [model.hasAnything, filas.length]);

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
          onClick={() => {
            setCalibreB("");
            if (isExample) {
              setRaw({ ...EGG_BLANK });
              setIsExample(false);
            } else {
              setRaw({ ...EGG_EXAMPLE });
              setIsExample(true);
            }
          }}
          className="min-h-12 rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-strong)] px-3 text-sm font-semibold text-[var(--iw-semantic-text-primary)] hover:bg-[var(--iw-semantic-bg-feature)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--iw-semantic-focus-ring)]"
        >
          {isExample ? "Vaciar campos" : "Cargar ejemplo ilustrativo"}
        </button>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-start">
        <Zone
          id="zona-datos"
          title="Tus datos"
          icon={PenLine}
          caption="Estos números los escribes tú. Cada grupo guarda plegado el cálculo que se hace con ellos."
          className="order-2 lg:col-start-1 lg:row-start-1 lg:row-span-3"
        >
          {EGG_GROUP_ORDER.map((group) => {
            const campos = FIELDS.filter((field) => field.group === group && EGG_KEYS.has(field.key));
            return (
              <fieldset key={group} className={GROUP}>
                <legend className={GROUP_LEGEND}>{GROUP_TITLES[group].title}</legend>
                <p className="px-1 text-xs leading-relaxed text-[var(--iw-semantic-text-secondary)]">
                  {group === "ventas" ? VENTAS_DETAIL : GROUP_TITLES[group].detail}
                </p>
                <div className={`mt-3 ${FIELD_GRID}`}>
                  {campos.map((field) => (
                    <NumericField
                      key={field.key}
                      label={field.key === "precioCubeta" ? "Precio de la cubeta AAA" : field.label}
                      help={field.help}
                      suffix={field.suffix}
                      kind={field.kind}
                      value={raw[field.key]}
                      onValueChange={(value) => patch({ [field.key]: value })}
                    />
                  ))}
                  {group === "ventas" && (
                    <NumericField
                      label="Precio de la cubeta B (opcional)"
                      help={CALIBRE_B_HELP}
                      suffix="$"
                      kind="cop"
                      value={calibreB}
                      onValueChange={(value) => {
                        setIsExample(false);
                        setCalibreB(value);
                      }}
                    />
                  )}
                </div>

                {group === "plantel" && flock.huevos > 0 && (
                  <GroupCalculation label="Los huevos del período">
                    {formatQty(flock.avesPonedoras)} aves × {formatQty(flock.posturaPct)}% ={" "}
                    {formatQty(flock.huevosDia)} huevos al día × {formatQty(flock.dias)} días ={" "}
                    {formatQty(flock.huevos)} huevos. De eso sale a la venta {formatQty(flock.comercializadoPct)}% ={" "}
                    {formatQty(flock.huevosComerciales)} huevos = {formatQty(flock.cubetasComerciales)} cubetas de{" "}
                    {EGGS_PER_CUBETA}.
                  </GroupCalculation>
                )}
                {group === "alimento" && flock.kgAlimento > 0 && (
                  <GroupCalculation label="Lo que cuesta alimentar">
                    {formatQty(flock.avesComiendo)} aves × {formatQty(flock.dias)} días ={" "}
                    {formatQty(flock.kgComprado)} kg de concentrado + {formatQty(flock.kgPropio)} kg de la granja ={" "}
                    {formatQty(flock.kgAlimento)} kg. A {formatCop(flock.precioKgConcentrado)} y{" "}
                    {formatCop(flock.precioKgPropio)} el kilo: {formatCop(model.expenses.alimentoComprado)} +{" "}
                    {formatCop(model.expenses.alimentoPropio)} = {formatCop(model.expenses.alimento)}.
                  </GroupCalculation>
                )}
                {group === "gastoAves" && model.expenses.empaqueHuevo > 0 && (
                  <GroupCalculation label="El empaque de la cubeta">
                    {formatQty(flock.cubetasComerciales)} cubetas vendidas ×{" "}
                    {formatCop(toNumber(raw.empaqueHuevoUnidad))} de huevera y empaque ={" "}
                    {formatCop(model.expenses.empaqueHuevo)}. Se cuenta sobre lo que sale del portón, no sobre lo
                    recolectado.
                  </GroupCalculation>
                )}
                {group === "gastoPeriodo" && model.expenses.generales > 0 && (
                  <GroupCalculation label="La suma de los gastos generales">
                    Los gastos generales del período —mano de obra, galpón, ruta y desgaste— suman{" "}
                    {formatCop(model.expenses.generales)} y acá no se reparten: sin aves de carne, los carga todos el
                    huevo.
                  </GroupCalculation>
                )}
              </fieldset>
            );
          })}
        </Zone>

        <Zone
          id="zona-resultados"
          title="Resultados"
          icon={Calculator}
          caption="Ninguna de estas cifras la escribiste: salen de los datos que llenas y cambian en cuanto los corriges."
          className="order-1 lg:col-start-2 lg:row-start-1"
        >
          {!model.hasAnything ? (
            <div className={CARD}>
              <p className="text-sm font-semibold text-[var(--iw-semantic-text-primary)]">
                Escribe cuántas aves tienes, cuánto comen y cuánto gastaste en el período. Con eso ya se ve el costo por
                huevo y por cubeta.
              </p>
            </div>
          ) : (
            <div className="rounded-[var(--iw-radius-card)] border-2 border-[var(--iw-semantic-border-strong)] bg-[var(--iw-semantic-bg-surface)] px-4 py-4 sm:px-5">
              <p className="sr-only" role="status">
                Producir un huevo te cuesta {formatCop(egg.costPerUnit)} y una cubeta de {EGGS_PER_CUBETA} cuesta{" "}
                {formatCop(egg.costPerTrade)}. Los egresos del período suman {formatCop(model.totalExpenses)}; los
                ingresos {model.totalRevenue === null ? "aún no se pueden calcular" : formatCop(model.totalRevenue)}.
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <ResultTile
                  size="head"
                  label="Costo de producir un huevo"
                  tip="Todo lo que salió del bolsillo en el período —concentrado, alimento de la granja, insumos, trabajo, galpón, ruta y desgaste— dividido entre los huevos que salen a la venta. No es un precio de mercado: es el piso."
                  value={formatCop(egg.costPerUnit)}
                  note={
                    egg.units > 0
                      ? `Cubeta de ${EGGS_PER_CUBETA}: ${formatCop(egg.costPerTrade)}`
                      : "Ningún huevo sale a la venta, así que no hay unidades que dividan el gasto."
                  }
                />
                <ResultTile
                  size="head"
                  label="Costo de una cubeta de 30"
                  tip="El mismo costo por huevo multiplicado por las treinta unidades de la fila. Con este número se comparan los precios que escribes abajo."
                  value={formatCop(egg.costPerTrade)}
                  note={`${formatQty(flock.cubetasComerciales)} cubetas comercializadas en ${formatQty(flock.dias)} días`}
                />
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <ResultTile
                  label="Ingresos menos egresos"
                  tip="La resta entre lo que entra por las cubetas vendidas y todo lo que costó el período. Solo cuenta lo que tú escribiste: no es la utilidad del negocio."
                  value={model.result === null ? "Falta tu precio" : formatSignedCop(model.result)}
                  tone={model.result === null ? "neutral" : model.result < 0 ? "bad" : "good"}
                />
                <ResultTile
                  label="Margen sobre el costo"
                  tip="La misma resta medida en porcentaje de los egresos. Cero significa que el precio paga exactamente lo que cuesta producir; negativo, que cada cubeta vendida cubre menos de su costo."
                  value={model.marginPct === null ? "Falta tu precio" : formatSignedPct(model.marginPct)}
                  tone={model.marginPct === null ? "neutral" : model.marginPct < 0 ? "bad" : "good"}
                />
              </div>
              <div className="mt-4">
                <RevenueVsExpenses model={model} />
              </div>
            </div>
          )}
          {model.hasAnything && (
            <section aria-label="Comparación de calibres" className={CARD}>
              <h3 className="text-sm font-bold text-[var(--iw-semantic-text-primary)]">
                Tus precios contra el mismo costo
              </h3>
              {filas.length === 0 ? (
                <p className="mt-2 text-sm leading-relaxed text-[var(--iw-semantic-text-primary)]">
                  Escribe lo que te pagan por la cubeta para ver cuánto queda por encima o por debajo del costo. La
                  calculadora no propone precios.
                </p>
              ) : (
                <ul className="mt-3 space-y-2.5">
                  {filas.map((fila) => (
                    <li
                      key={fila.nombre}
                      className="rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] px-3 py-2.5"
                    >
                      <p className="text-xs font-semibold text-[var(--iw-semantic-text-secondary)]">{fila.nombre}</p>
                      <p
                        className={`mt-1 text-lg font-bold leading-tight tabular-nums ${
                          fila.cubre === null
                            ? "text-[var(--iw-semantic-text-primary)]"
                            : fila.cubre
                              ? "text-[var(--iw-semantic-status-success)]"
                              : "text-[var(--iw-semantic-status-danger)]"
                        }`}
                      >
                        {fila.margen === null ? "Sin costo que comparar" : `${formatSignedCop(fila.margen)} por cubeta`}
                      </p>
                      <p className="mt-0.5 text-xs leading-tight tabular-nums text-[var(--iw-semantic-text-secondary)]">
                        Te pagan {formatCop(fila.precio)} ·{" "}
                        {fila.coberturaPct === null
                          ? "el período no dejó unidades que dividir"
                          : `cubre ${formatQty(fila.coberturaPct)}% del costo`}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
              {egg.units === 0 && flock.huevos > 0 && (
                <p className="mt-3 text-xs leading-relaxed text-[var(--iw-semantic-text-secondary)]">
                  El porcentaje comercializado no dejó huevos a la venta: no hay costo unitario con cual comparar.
                </p>
              )}
            </section>
          )}
        </Zone>

        {model.hasAnything && (
          <Zone
            id="zona-calculo"
            title="Cómo se calculó"
            icon={Sigma}
            caption="De dónde sale el costo de la cubeta, qué gastos lo forman y contra qué precio se comparó."
            className="order-3 lg:col-start-2 lg:row-start-2"
          >
            <section aria-label="De dónde sale el costo" className={CARD}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <h3 className="text-sm font-bold text-[var(--iw-semantic-text-primary)]">Huevos</h3>
                <p className="text-xs leading-relaxed tabular-nums text-[var(--iw-semantic-text-secondary)]">
                  {formatQty(flock.huevos)} huevos recolectados · {formatQty(flock.comercializadoPct)}% vendidos ={" "}
                  {formatQty(egg.units)} huevos · {formatQty(egg.tradeUnits)} cubetas
                </p>
              </div>
              <div className="mt-4 space-y-4">
                <PriceVsBreakEven line={egg} />
                <PoolComposition
                  line={egg}
                  labels={breakdownLabelsFor("huevos")}
                  unitLabel={`${formatQty(egg.units)} huevos`}
                />
              </div>
            </section>

            <p className="text-xs leading-relaxed text-[var(--iw-semantic-text-secondary)]">
              Acá el galpón entero le sirve al huevo, así que todo el gasto carga sobre él. Si además despachas aves
              para carne, parte del gasto del período le toca a esa línea y el costo por huevo baja: eso lo calcula la{" "}
              <Link
                href="/recursos/herramientas/punto-de-equilibrio"
                className="font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-2"
              >
                calculadora de punto de equilibrio
              </Link>
              .
            </p>
          </Zone>
        )}
      </div>
    </div>
  );
}
