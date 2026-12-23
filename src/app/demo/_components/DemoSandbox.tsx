"use client";

import { useState } from "react";
import { Bird, Egg, Package, Wheat } from "lucide-react";
import { Badge, Button, Card, EmptyState, Input, StatCard } from "@/components/ui";
import {
  cerrarJornada,
  initialDemoFarmState,
  registrarRacion,
  registrarRecoleccion,
  reiniciarDemo,
  type DemoFarmState,
} from "@/lib/demo-farm";

/**
 * Demo pública con datos de ejemplo: el ciclo diario del producto
 * (recolección, ración y cierre) sobre la granja de ejemplo, con los
 * componentes UI reales de la app y estado local puro.
 */
export function DemoSandbox() {
  const [state, setState] = useState<DemoFarmState>(initialDemoFarmState);
  const [hogar, setHogar] = useState("2");
  const [venta, setVenta] = useState("5");
  const [kg, setKg] = useState("4");
  const [ultimo, setUltimo] = useState("");

  const cerrado = state.dia.cerrado;
  const huevosHoy = state.dia.hogar + state.dia.venta;

  const onRecoleccion = () => {
    const nuevo = registrarRecoleccion(state, { hogar: Number(hogar), venta: Number(venta) });
    setState(nuevo);
    setUltimo(`Recolección registrada: ${nuevo.dia.hogar + nuevo.dia.venta} huevos hoy (${nuevo.dia.hogar} para el hogar · ${nuevo.dia.venta} excedentes venta).`);
  };

  const onRacion = () => {
    const nuevo = registrarRacion(state, Number(kg));
    setState(nuevo);
    setUltimo(`Ración registrada: ${nuevo.dia.racionKg} kg servidos hoy.`);
  };

  const onCierre = () => {
    const nuevo = cerrarJornada(state);
    setState(nuevo);
    setUltimo("Jornada cerrada y bloqueada: los registros del día quedan auditados.");
  };

  const onReiniciar = () => {
    setState(initialDemoFarmState());
    setUltimo("Demo reiniciada con los datos de ejemplo.");
  };

  return (
    <div className="space-y-8">
      <section aria-labelledby="demo-resumen">
        <div className="flex flex-wrap items-center gap-3">
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--iw-semantic-action-primary)]">Resumen del día</p>
          <Badge color={cerrado ? "red" : "green"}>{cerrado ? "Jornada cerrada" : "Jornada abierta"}</Badge>
        </div>
        <h2 id="demo-resumen" className="mt-1 font-display text-2xl font-bold text-[var(--iw-semantic-text-primary)]">La granja de ejemplo, hoy</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <StatCard icon={<Bird className="h-5 w-5" aria-hidden="true" />} value={String(state.animales.activos)} label="Animales activos · 5 en postura" color="green" />
          <StatCard icon={<Egg className="h-5 w-5" aria-hidden="true" />} value={String(huevosHoy)} label="Huevos del día · promedio del ejemplo 2/día" color="green" />
          <StatCard icon={<Package className="h-5 w-5" aria-hidden="true" />} value={String(state.acumulado.huevos)} label={`Total Huevos · ${state.acumulado.hogar} Para el Hogar · ${state.acumulado.venta} Excedentes Venta`} color="blue" />
          <StatCard icon={<Wheat className="h-5 w-5" aria-hidden="true" />} value={`${state.alimento.diasCobertura} d`} label="Días de alimento · Stock crítico — reponer" color="red" />
        </div>
        <p aria-live="polite" className="mt-3 min-h-6 text-sm font-medium text-[var(--iw-semantic-action-primary)]">{ultimo}</p>
        <p className="text-xs leading-relaxed text-[var(--iw-semantic-text-secondary)]">Datos de ejemplo de la granja del tour; todo lo que registres aquí vive solo en este navegador y desaparece al recargar.</p>
      </section>

      <Card>
        <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--iw-semantic-action-primary)]">01 · Regla de los 2 minutos</p>
        <h2 className="mt-1 font-display text-2xl font-bold text-[var(--iw-semantic-text-primary)]">Recolección de huevos</h2>
        <p className="mt-2 max-w-prose text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
          «Recolección de huevos de Gallinas, Codornices y Patos con partición para el hogar y venta»: reparte lo que recogiste entre tu mesa y los excedentes que vendes.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Input label="Para el Hogar" type="number" inputMode="numeric" min={0} step={1} suffix="uds" touchSize="field" value={hogar} onChange={(e) => setHogar(e.target.value)} disabled={cerrado} />
          <Input label="Excedentes Venta" type="number" inputMode="numeric" min={0} step={1} suffix="uds" touchSize="field" value={venta} onChange={(e) => setVenta(e.target.value)} disabled={cerrado} />
        </div>
        <Button touchSize="field" className="mt-4" onClick={onRecoleccion} disabled={cerrado}>Registrar recolección</Button>
      </Card>

      <Card>
        <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--iw-semantic-action-primary)]">02 · Nutrición y alimentación</p>
        <h2 className="mt-1 font-display text-2xl font-bold text-[var(--iw-semantic-text-primary)]">Servir ración</h2>
        <p className="mt-2 max-w-prose text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
          El aviso «70 % del costo total» lo recuerda cada día: «El concentrado representa cerca del 70 % del costo productivo: ajustar comederos al nivel del dorso del ave reduce desperdicio silencioso».
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Input label="Ración servida hoy" type="number" inputMode="decimal" min={0} step={0.5} suffix="kg" touchSize="field" value={kg} onChange={(e) => setKg(e.target.value)} disabled={cerrado} help="En la app, este registro descuenta el inventario de bodega y recalcula la cobertura." />
        </div>
        <Button touchSize="field" className="mt-4" onClick={onRacion} disabled={cerrado}>Registrar ración</Button>
      </Card>

      <Card>
        <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--iw-semantic-action-primary)]">03 · Cierre diario auditable</p>
        <h2 className="mt-1 font-display text-2xl font-bold text-[var(--iw-semantic-text-primary)]">Cierre Operativo del Día</h2>
        <p className="mt-2 max-w-prose text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">«Bloquea ediciones retroactivas una vez auditada la jornada».</p>

        <div className="mt-4 grid gap-3 sm:grid-cols-4">
          <StatCard icon={<Egg className="h-5 w-5" aria-hidden="true" />} value={String(huevosHoy)} label="Huevos" color="green" />
          <StatCard icon={<Bird className="h-5 w-5" aria-hidden="true" />} value="0" label="Bajas" color="green" />
          <StatCard icon={<Package className="h-5 w-5" aria-hidden="true" />} value="$0" label="Ventas COP" color="blue" />
          <StatCard icon={<Wheat className="h-5 w-5" aria-hidden="true" />} value="0" label="Sanidad" color="green" />
        </div>

        <h3 className="mt-5 font-bold text-[var(--iw-semantic-text-primary)]">Conciliación de la jornada</h3>
        {state.eventos.length === 0 ? (
          <div className="mt-2">
            <EmptyState icon={<Egg className="h-6 w-6" aria-hidden="true" />} message="No se encontraron diferencias." />
          </div>
        ) : (
          <ul className="mt-2 grid gap-2">
            {state.eventos.map((evento, index) => (
              <li key={`${evento.tipo}-${index}`} className="rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-subtle)] px-4 py-3 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
                {evento.tipo === "recoleccion" ? `Recolección de huevos: ${evento.hogar} para el hogar · ${evento.venta} excedentes venta.` : null}
                {evento.tipo === "racion" ? `Ración servida: ${evento.kg} kg.` : null}
                {evento.tipo === "cierre" ? "Cierre y bloqueo de la jornada: registros auditados." : null}
              </li>
            ))}
          </ul>
        )}

        <div className="mt-4 flex flex-wrap gap-3">
          <Button touchSize="field" onClick={onCierre} disabled={cerrado}>Cerrar y Bloquear Jornada</Button>
          <Button touchSize="field" variant="secondary" onClick={onReiniciar}>Reiniciar la demo</Button>
        </div>
        {cerrado ? (
          <p className="mt-3 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
            Jornada de la demo cerrada con {huevosHoy} huevos ({state.dia.hogar} hogar · {state.dia.venta} venta) y {state.dia.racionKg} kg de ración. En la app real, esta operación requiere permiso y guarda el cierre con su evidencia.
          </p>
        ) : null}
      </Card>
    </div>
  );
}
