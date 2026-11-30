import Link from "next/link";
import Image from "next/image";

const examples = [
  {
    title: "Al guardar · Recibes un microreporte",
    example: "Ponedoras · Quedan 9,6 kg. A 2,4 kg por día, tienes 4 días de cobertura.",
    detail: "Después de guardar la salida de alimento, el microreporte calcula la cobertura si tiene el saldo y el consumo. Si guardaste sin señal, te muestra que el registro quedó pendiente.",
  },
  {
    title: "En tu rutina · Encuentras una sugerencia",
    example: "Cuando termines la ronda, anota cuánto alimento serviste.",
    detail: "En Inicio y en las pantallas de trabajo, las sugerencias de economía conductual vinculan una acción corta a una rutina que ya existe. Se ajustan al propósito de la granja y pueden llevar a una guía o microlección.",
  },
  {
    title: "Antes del pedido · Practicas la decisión",
    example: "Si el proveedor tarda tres días y quedan cuatro, programa el pedido para no esperar al último día.",
    detail: "La microlección te deja cambiar saldo y consumo para ver cuándo conviene reponer. Propón al equipo usar el mismo cálculo al revisar la bodega.",
  },
  {
    title: "Al revisar la semana · Compruebas el hábito",
    example: "Tres días seguidos completando los registros esenciales.",
    detail: "El panel de adopción muestra el avance de los registros diarios y la racha lograda. Una meta de referencia es completar siete días seguidos. El equipo puede revisar si la rutina ya se sostiene.",
  },
];

export function AdoptionStory() {
  return (
    <section aria-labelledby="adopcion-title" className="grid items-start gap-6 md:grid-cols-2">
      <div>
        <h2 id="adopcion-title" className="font-display text-3xl font-bold leading-tight">¿Cómo se vuelve rutina revisar el alimento?</h2>
        <p className="mt-2 max-w-prose text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">Sigue el mismo caso desde la primera captura hasta la revisión semanal. El equipo puede empezar por una tarea y ver qué le aporta antes de sumar más módulos.</p>
        <figure className="mt-4 overflow-hidden rounded-xl">
          <Image src="/media/acciones/rutinas.webp" alt="Una productora marca las tareas de su ronda en un cuaderno de campo" width={720} height={720} sizes="(max-width: 767px) 92vw, 48vw" className="aspect-[16/9] w-full object-cover object-[center_40%]" />
        </figure>
      </div>
      <div className="divide-y divide-[var(--iw-semantic-border-default)] border-y border-[var(--iw-semantic-border-default)]">
        {examples.map(({ title, example, detail }, index) => (
          <details key={title} name="adopcion-ejemplos" open={index === 0} className="p-3 sm:px-4">
            <summary className="min-h-12 cursor-pointer py-2 font-semibold">{title}</summary>
            <div className="space-y-2 pb-2 text-sm leading-relaxed">
              <p className="rounded-lg bg-[var(--iw-semantic-bg-feature)] p-3 font-medium"><span className="block text-xs text-[var(--iw-semantic-text-secondary)]">Ejemplo ilustrativo</span>{example}</p>
              <p>{detail}</p>
            </div>
          </details>
        ))}
        <Link href="/recursos#microleccion" className="inline-flex min-h-12 items-center px-3 text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4 sm:px-4">Probar una microlección</Link>
      </div>
    </section>
  );
}
