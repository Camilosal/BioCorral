"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { trackAnalyticsEvent } from "@/components/AnalyticsTracker";
import { computeUnitBreakEven, type PoolComponentKey } from "@/lib/analytics/unit-break-even";

type Mode = "huevos" | "carne";

const money = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  maximumFractionDigits: 0,
});

const COMPONENT_FIELDS: Array<{ key: PoolComponentKey; label: string }> = [
  { key: "directExpenses", label: "Gastos directos del período (COP)" },
  { key: "accruedFeedCost", label: "Alimento devengado (COP)" },
  { key: "accruedSupplyCost", label: "Insumos devengados (COP)" },
  { key: "proratedSharedCost", label: "Indirectos prorrateados (COP)" },
  { key: "imputedOwnerLabor", label: "Trabajo propio imputado (COP)" },
  { key: "depreciationCost", label: "Depreciación del período (COP)" },
];

const BREAKDOWN_LABELS: Record<PoolComponentKey, string> = {
  directExpenses: "Gastos directos",
  accruedFeedCost: "Alimento devengado",
  accruedSupplyCost: "Insumos devengados",
  proratedSharedCost: "Indirectos prorrateados",
  imputedOwnerLabor: "Trabajo propio imputado",
  depreciationCost: "Depreciación",
};

const num = (raw: string) => {
  const v = Number(raw);
  return Number.isFinite(v) && v > 0 ? v : 0;
};

export function BreakEvenCalculator() {
  const [mode, setMode] = useState<Mode>("huevos");
  const [includeOwnerLabor, setIncludeOwnerLabor] = useState(true);
  const [costs, setCosts] = useState<Record<PoolComponentKey, string>>({
    directExpenses: "", accruedFeedCost: "", accruedSupplyCost: "",
    proratedSharedCost: "", imputedOwnerLabor: "", depreciationCost: "",
  });
  const [mainUnits, setMainUnits] = useState("");
  const [liveKg, setLiveKg] = useState("");
  const [soldUnits, setSoldUnits] = useState("");
  const [soldRevenue, setSoldRevenue] = useState("");

  const result = useMemo(
    () =>
      computeUnitBreakEven({
        directExpenses: num(costs.directExpenses),
        accruedFeedCost: num(costs.accruedFeedCost),
        accruedSupplyCost: num(costs.accruedSupplyCost),
        proratedSharedCost: num(costs.proratedSharedCost),
        imputedOwnerLabor: includeOwnerLabor ? num(costs.imputedOwnerLabor) : 0,
        depreciationCost: num(costs.depreciationCost),
        usefulUnits: num(mainUnits),
        soldUnits: num(soldUnits) > 0 ? num(soldUnits) : undefined,
        soldRevenue: num(soldRevenue) > 0 ? num(soldRevenue) : undefined,
      }),
    [costs, includeOwnerLabor, mainUnits, soldUnits, soldRevenue],
  );
  const liveResult = useMemo(
    () =>
      mode === "carne"
        ? computeUnitBreakEven({
            directExpenses: num(costs.directExpenses),
            accruedFeedCost: num(costs.accruedFeedCost),
            accruedSupplyCost: num(costs.accruedSupplyCost),
            proratedSharedCost: num(costs.proratedSharedCost),
            imputedOwnerLabor: includeOwnerLabor ? num(costs.imputedOwnerLabor) : 0,
            depreciationCost: num(costs.depreciationCost),
            usefulUnits: num(liveKg),
            soldUnits: num(soldUnits) > 0 ? num(soldUnits) : undefined,
            soldRevenue: num(soldRevenue) > 0 ? num(soldRevenue) : undefined,
          })
        : null,
    [mode, costs, includeOwnerLabor, liveKg, soldUnits, soldRevenue],
  );

  const ready = result.costPerUnit !== null;

  return (
    <div className="mt-6 space-y-6">
      <div role="tablist" aria-label="Línea de producción" className="flex gap-2">
        {(["huevos", "carne"] as Mode[]).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => {
              setMode(m);
              trackAnalyticsEvent("break_even_calculated", { mode: m });
            }}
            className={`min-h-12 rounded-lg px-4 text-sm font-semibold ${
              mode === m ? "bg-slate-900 text-white" : "border border-slate-300 bg-white text-slate-800"
            }`}
          >
            {m === "huevos" ? "Huevos" : "Carne"}
          </button>
        ))}
      </div>

      <fieldset className="rounded-xl border border-slate-200 bg-white px-4 py-3">
        <legend className="px-1 text-sm font-semibold text-slate-800">Costos del período</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {COMPONENT_FIELDS.map((f) => (
            <label key={f.key} className="block text-sm text-slate-800">
              {f.label}
              <input
                type="number"
                min={0}
                inputMode="decimal"
                value={costs[f.key]}
                onChange={(e) => setCosts((prev) => ({ ...prev, [f.key]: e.target.value }))}
                className="mt-1 min-h-12 w-full rounded-lg border border-slate-300 px-3 text-slate-900"
              />
            </label>
          ))}
        </div>
        <label className="mt-3 flex min-h-12 items-center gap-2 text-sm text-slate-800">
          <input
            type="checkbox"
            checked={includeOwnerLabor}
            onChange={(e) => setIncludeOwnerLabor(e.target.checked)}
            className="h-5 w-5"
          />
          Incluir trabajo propio no retirado en el punto de equilibrio
        </label>
      </fieldset>

      <fieldset className="rounded-xl border border-slate-200 bg-white px-4 py-3">
        <legend className="px-1 text-sm font-semibold text-slate-800">Producción del período</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm text-slate-800">
            {mode === "huevos" ? "Huevos útiles (colectados − rotos − descartados − incubación)" : "Kilos de canal del período"}
            <input
              type="number"
              min={0}
              inputMode="decimal"
              value={mainUnits}
              onChange={(e) => setMainUnits(e.target.value)}
              className="mt-1 min-h-12 w-full rounded-lg border border-slate-300 px-3 text-slate-900"
            />
          </label>
          {mode === "carne" && (
            <label className="block text-sm text-slate-800">
              Kilos en peso vivo del período
              <input
                type="number"
                min={0}
                inputMode="decimal"
                value={liveKg}
                onChange={(e) => setLiveKg(e.target.value)}
                className="mt-1 min-h-12 w-full rounded-lg border border-slate-300 px-3 text-slate-900"
              />
            </label>
          )}
          <label className="block text-sm text-slate-800">
            {mode === "huevos" ? "Unidades vendidas (huevos, opcional)" : "Kilos de canal vendidos (opcional)"}
            <input
              type="number"
              min={0}
              inputMode="decimal"
              value={soldUnits}
              onChange={(e) => setSoldUnits(e.target.value)}
              className="mt-1 min-h-12 w-full rounded-lg border border-slate-300 px-3 text-slate-900"
            />
          </label>
          <label className="block text-sm text-slate-800">
            Ingreso por ventas (COP, opcional)
            <input
              type="number"
              min={0}
              inputMode="decimal"
              value={soldRevenue}
              onChange={(e) => setSoldRevenue(e.target.value)}
              className="mt-1 min-h-12 w-full rounded-lg border border-slate-300 px-3 text-slate-900"
            />
          </label>
        </div>
      </fieldset>

      <section
        aria-label="Resultado del punto de equilibrio"
        className="rounded-xl border-2 border-slate-900 bg-white px-4 py-4 text-slate-900"
      >
        {!ready ? (
          <p className="text-sm font-semibold">
            Escribe tus costos y la producción para ver el precio de equilibrio. Nada de lo que escribas sale de este navegador.
          </p>
        ) : (
          <div className="space-y-3">
            <div>
              <p className="text-sm font-semibold">
                Precio de equilibrio por {mode === "huevos" ? "huevo" : "kilo de canal"}
              </p>
              <p className="text-3xl font-bold">{money.format(result.breakEvenPrice ?? 0)}</p>
              {mode === "huevos" && (
                <p className="text-sm">
                  Por bandeja de 30: <strong>{money.format(result.costPerTray30 ?? 0)}</strong>
                </p>
              )}
              {mode === "carne" && liveResult?.costPerUnit != null && (
                <p className="text-sm">
                  Por kilo en peso vivo: <strong>{money.format(liveResult.costPerUnit)}</strong>
                </p>
              )}
            </div>

            {result.avgSalePrice !== null && (
              <div>
                <p className="text-sm font-semibold">Frente a tu precio de venta</p>
                <p className="text-lg">
                  Precio promedio {money.format(result.avgSalePrice)} · margen unitario{" "}
                  <strong>{money.format(result.unitMargin ?? 0)}</strong>
                  {mode === "huevos" && result.marginPerTray30 !== null
                    ? ` · por bandeja ${money.format(result.marginPerTray30)}`
                    : ""}
                </p>
                {result.belowBreakEven ? (
                  <p className="mt-1 rounded-lg bg-rose-100 px-3 py-2 text-sm font-bold text-rose-900">
                    Precio bajo punto de equilibrio: vendes por debajo del costo registrado.
                  </p>
                ) : (
                  <p className="mt-1 rounded-lg bg-emerald-100 px-3 py-2 text-sm font-bold text-emerald-900">
                    El precio promedio cubre el costo registrado del período.
                  </p>
                )}
              </div>
            )}

            <details className="rounded-lg border border-slate-300 px-3 py-2">
              <summary className="cursor-pointer text-sm font-semibold">
                Desglose del costo del período
              </summary>
              <table className="mt-2 w-full text-left text-sm">
                <thead>
                  <tr className="text-slate-700">
                    <th className="py-1 font-semibold">Componente</th>
                    <th className="py-1 font-semibold">COP</th>
                    <th className="py-1 font-semibold">%</th>
                  </tr>
                </thead>
                <tbody>
                  {result.poolBreakdown.map((entry) => (
                    <tr key={entry.key} className="border-t border-slate-200">
                      <td className="py-1">{BREAKDOWN_LABELS[entry.key]}</td>
                      <td className="py-1">{money.format(entry.amount)}</td>
                      <td className="py-1">{entry.sharePct.toFixed(2)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>

            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                href="/planes"
                className="inline-flex min-h-12 items-center rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white"
              >
                Registrar costos y ventas en BioCorral
              </Link>
              <Link
                href="/funcionalidades"
                className="inline-flex min-h-12 items-center text-sm font-semibold underline underline-offset-4"
              >
                Ver cómo la app calcula esto con tus datos reales
              </Link>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
