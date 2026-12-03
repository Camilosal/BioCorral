"use client";

import { useState, type FormEvent } from "react";
import { trackAnalyticsEvent } from "@/components/AnalyticsTracker";

const money = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  maximumFractionDigits: 2,
});

const fields = [
  { name: "eggs", label: "Huevos recolectados en el día", min: 1, step: 1, example: "90" },
  { name: "feed", label: "Alimento consumido en el día (kg)", min: 0, step: "any", example: "12" },
  { name: "bagPrice", label: "Precio del bulto de 40 kg (COP)", min: 0, step: "any", example: "80000" },
  { name: "other", label: "Otros costos del día (COP)", min: 0, step: "any", example: "12000" },
  { name: "priceAAA", label: "Precio de venta por cubeta AAA (COP, opcional)", min: 0, step: "any", example: "16000" },
  { name: "priceB", label: "Precio de venta por cubeta B (COP, opcional)", min: 0, step: "any", example: "11000" },
] as const;

export function EggCostCalculator() {
  const [result, setResult] = useState<{ egg: number; tray: number; aaa: number | null; b: number | null } | null>(null);
  const [error, setError] = useState("");
  const [example, setExample] = useState(false);

  function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const read = (name: string) => Number(data.get(name));
    const egg = (read("feed") * (read("bagPrice") / 40) + read("other")) / read("eggs");
    const tray = egg * 30;
    if (!Number.isFinite(tray)) {
      setError("Revisa las cantidades ingresadas y vuelve a calcular.");
      setResult(null);
      return;
    }

    const margin = (name: string) => data.get(name) === "" ? null : read(name) - tray;
    setError("");
    setResult({ egg, tray, aaa: margin("priceAAA"), b: margin("priceB") });
    trackAnalyticsEvent("egg_cost_calculated", { example: String(example) });
  }

  return (
    <div className="space-y-6">
      <form key={String(example)} onSubmit={calculate} onChange={() => { setResult(null); setError(""); }}
        className="rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-5">
        <p className="mb-4 text-sm">Usa los datos del mismo lote y del mismo día. En otros costos incluye mano de obra, energía y empaques cuando correspondan.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          {fields.map((field, index) => (
            <label key={field.name} className="grid gap-1 text-sm font-semibold">
              {field.label}
              <input name={field.name} type="number" inputMode={field.step === 1 ? "numeric" : "decimal"}
                min={field.min} step={field.step} required={index < 4}
                defaultValue={example ? field.example : ""}
                className="min-h-12 rounded-md border border-[var(--iw-semantic-border-default)] bg-transparent px-3 font-normal" />
            </label>
          ))}
        </div>
        <div className="mt-5 flex flex-wrap gap-3">
          <button type="submit" className="min-h-12 rounded-md bg-[var(--iw-semantic-action-primary)] px-4 font-bold text-white">Calcular costo</button>
          <button type="button" onClick={() => { setExample(!example); setResult(null); setError(""); }}
            className="min-h-12 rounded-md border border-[var(--iw-semantic-border-default)] px-4 font-semibold">
            {example ? "Limpiar ejemplo" : "Cargar ejemplo ilustrativo"}
          </button>
        </div>
      </form>
      <div aria-live="polite">
        {error && <p>{error}</p>}
        {result && (
          <dl className="grid gap-4 rounded-xl bg-[var(--iw-semantic-bg-feature)] p-5 sm:grid-cols-2">
            <div><dt>Costo por huevo</dt><dd className="text-xl font-bold">{money.format(result.egg)}</dd></div>
            <div><dt>Precio para cubrir costos por cubeta de 30</dt><dd className="text-xl font-bold">{money.format(result.tray)}</dd></div>
            {result.aaa !== null && <div><dt>Margen por cubeta AAA</dt><dd className="text-xl font-bold">{money.format(result.aaa)}</dd></div>}
            {result.b !== null && <div><dt>Margen por cubeta B</dt><dd className="text-xl font-bold">{money.format(result.b)}</dd></div>}
          </dl>
        )}
      </div>
      <p className="text-sm">Costo por huevo = (kg de alimento × precio por kg + otros costos) ÷ huevos recolectados. El margen estima la diferencia frente al costo promedio por cubeta con los datos ingresados.</p>
    </div>
  );
}
