"use client";

import { useState } from "react";

const numberLabel = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 1 });

export function FeedMicroLesson() {
  const [stock, setStock] = useState(9.6);
  const [daily, setDaily] = useState(2.4);
  const days = stock / daily;

  return (
    <div className="mt-3 space-y-3">
      <p className="text-sm">Tu proveedor tarda tres días en entregar. Ajusta los kilos disponibles y lo que sirve el equipo cada día.</p>
      <label className="block text-sm font-semibold">
        Alimento disponible · {numberLabel.format(stock)} kg
        <input className="mt-1 block min-h-12 w-full accent-[var(--iw-semantic-action-primary)]" type="range" min="0" max="24" step="0.1" value={stock} onChange={event => setStock(Number(event.target.value))} />
      </label>
      <label className="block text-sm font-semibold">
        Consumo diario · {numberLabel.format(daily)} kg
        <input className="mt-1 block min-h-12 w-full accent-[var(--iw-semantic-action-primary)]" type="range" min="0.5" max="8" step="0.1" value={daily} onChange={event => setDaily(Number(event.target.value))} />
      </label>
      <div className="rounded-lg bg-[var(--iw-semantic-bg-surface)] p-3 text-sm" aria-live="polite" aria-atomic="true">
        <strong className="block">Cobertura estimada · {numberLabel.format(days)} días</strong>
        <p>{days <= 3 ? "Haz el pedido hoy. Confirma si llega antes de que se agote lo que queda." : "Tienes más cobertura que el plazo de entrega. Programa el pedido antes de bajar a tres días."}</p>
      </div>
      <p className="text-xs">Ejemplo de formación. Calcula la cobertura dividiendo los kilos disponibles por los kilos consumidos al día.</p>
    </div>
  );
}
