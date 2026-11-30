import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

const actions = [
  {
    image: "gina",
    title: "Habla con Gina",
    description: "Dicta una compra, pregunta por un lote o pide el parte del día.",
    href: "#gina",
  },
  {
    image: "qr",
    title: "Escanea la etiqueta del corral",
    description: "Lee el QR físico para abrir la ficha del lugar, del lote o del equipo.",
    href: "/guia/escanear-qr",
  },
  {
    image: "sin-senal",
    title: "Registra sin señal",
    description: "Prepara la copia antes de salir. Guarda en el celular y sincroniza al volver.",
    href: "/realidad-campo",
  },
  {
    image: "decidir",
    title: "Decide cuándo reponer",
    description: "Cruza existencias y consumo para saber cuántos días de alimento quedan.",
    href: "/guia/inventario-alimentos",
  },
  {
    image: "rutinas",
    title: "Sostén la rutina",
    description: "Anota el consumo al cerrar la ronda y revisa cuántos días seguidos lo hiciste.",
    href: "#modulos",
  },
  {
    image: "aprender",
    title: "Aprende y enseña en campo",
    description: "Practica con una microlección y aplica el cálculo con tu equipo o las familias.",
    href: "/recursos#microleccion",
  },
] as const;

export function FieldActions() {
  return (
    <section id="acciones" aria-labelledby="acciones-title" className="scroll-mt-24">
      <h2 id="acciones-title" className="font-display text-3xl font-bold leading-tight sm:text-4xl">Así se usa IwaGranja en campo</h2>
      <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {actions.map(({ image, title, description, href }) => (
          <li key={image} className="overflow-hidden rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)]">
            <Image
              src={`/media/acciones/${image}.webp`}
              alt=""
              width={540}
              height={540}
              sizes="(max-width: 639px) 92vw, (max-width: 1023px) 46vw, 380px"
              className="aspect-[4/3] w-full object-cover"
            />
            <div className="px-4 pb-4 pt-2">
              <h3 className="font-display text-xl font-bold">
                <Link href={href} className="inline-flex min-h-12 items-center gap-2 underline decoration-[var(--iw-semantic-border-strong)] underline-offset-4 hover:text-[var(--iw-semantic-action-primary)]">
                  {title} <ArrowRight size={15} className="shrink-0" aria-hidden="true" />
                </Link>
              </h3>
              <p className="text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">{description}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
