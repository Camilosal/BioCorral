"use client";

import { useState } from "react";

const ITEMS = [
  { name: "Puesta en marcha del seguimiento", unit: "Proyecto", milestone: "Arranque" },
  { name: "Kit de campo", unit: "Familia", milestone: "Entrega de materiales" },
  { name: "Formación y acompañamiento", unit: "Cohorte", milestone: "Inicio de formación" },
  { name: "Operación y revisión de avances", unit: "Mes", milestone: "Cierre de cada período" },
];
const currency = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });

export function MonitoringBudget() {
  const [items, setItems] = useState(ITEMS.map(() => ({ quantity: "", price: "" })));
  const subtotals = items.map(({ quantity, price }) => Number(quantity) * Number(price));
  const total = subtotals.reduce((sum, value) => sum + value, 0);
  const ready = items.every(({ quantity, price }) =>
    [quantity, price].every((value) => value === "" || (Number.isSafeInteger(Number(value)) && Number(value) >= 0)),
  ) && Number.isSafeInteger(total);

  function download() {
    const lines = [["Rubro", "Unidad", "Hito", "Cantidad", "Valor unitario COP", "Subtotal COP"],
      ...ITEMS.map(({ name, unit, milestone }, index) =>
        [name, unit, milestone, items[index].quantity, items[index].price, String(subtotals[index])]),
      ["Total", "", "", "", "", String(total)],
    ];
    const blob = new Blob(["\uFEFF", lines.map((line) => line.join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" });
    const href = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = href;
    link.download = "presupuesto-seguimiento-biocorral.csv";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(href), 1000);
  }

  return (
    <section aria-label="Rubros del presupuesto" className="space-y-4">
      {ITEMS.map(({ name, unit, milestone }, index) => (
        <fieldset key={name} className="grid gap-3 rounded-xl border border-[var(--iw-semantic-border-default)] p-4 sm:grid-cols-2">
          <legend className="px-1 font-semibold">{name}</legend>
          <p className="text-sm sm:col-span-2">{unit} · {milestone}</p>
          {([{ key: "quantity", label: "Cantidad" }, { key: "price", label: "Valor unitario en COP" }] as const).map(({ key, label }) => (
            <label key={key} className="grid gap-1 text-sm font-semibold">
              {label}
              <input type="number" inputMode="numeric" min={0} step={1} value={items[index][key]}
                onChange={(event) => {
                  const value = event.target.value;
                  setItems((previous) => previous.map((item, itemIndex) => itemIndex === index ? { ...item, [key]: value } : item));
                }}
                className="min-h-12 rounded-md border border-[var(--iw-semantic-border-default)] bg-transparent px-3 font-normal" />
            </label>
          ))}
        </fieldset>
      ))}
      <p aria-live="polite" className="font-semibold">{ready ? `Total estimado · ${currency.format(total)}` : "Ingresa cantidades y valores enteros válidos."}</p>
      <p className="text-sm">Verifica los rubros que admite tu convocatoria y qué incluye cada proveedor antes de cerrar el presupuesto.</p>
      <button type="button" disabled={!ready || !items.some(({ quantity, price }) => quantity !== "" && price !== "")} onClick={download} className="min-h-12 rounded-md bg-[var(--iw-semantic-action-primary)] px-4 font-bold text-[var(--iw-semantic-action-primary-text)] disabled:opacity-50">
        Descargar presupuesto CSV
      </button>
    </section>
  );
}
