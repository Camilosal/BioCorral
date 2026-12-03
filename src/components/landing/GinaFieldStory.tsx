import Link from "next/link";
import Image from "next/image";

const requests = [
  {
    label: "Registrar una compra",
    question: "Gina, registra $48.000 de alimento para el lote de conejos.",
    response: "Gina prepara un borrador de egreso por $48.000. Revisa el concepto y el monto antes de confirmarlo.",
  },
  {
    label: "Consultar existencias",
    question: "¿Para cuántos días queda alimento en el corral de conejos?",
    response: "Con 6,4 kg disponibles y un consumo de 1,6 kg al día, quedan unos cuatro días de alimento.",
  },
  {
    label: "Pedir el parte diario",
    question: "Gina, ¿cómo va la granja hoy?",
    response: "En este ejemplo, el parte reúne la recolección de ponedoras, el pesaje del lote de engorde y la cobertura de alimento de los conejos. También puedes pedir el parte por Telegram con /parte si vinculaste el canal.",
  },
] as const;

export function GinaFieldStory() {
  return (
    <section id="gina" aria-labelledby="gina-heading" className="grid items-start gap-6 scroll-mt-24 md:grid-cols-2">
      <div>
        <h2 id="gina-heading" className="font-display text-3xl font-bold leading-tight sm:text-4xl">¿Qué puedes pedirle a Gina?</h2>
        <p className="mt-3 text-sm leading-relaxed">Habla o escríbele a la asistente de BioCorral. Estos ejemplos muestran qué puedes pedirle y cuándo confirmar un registro.</p>
        <figure className="mt-4 overflow-hidden rounded-xl">
          <Image src="/media/acciones/gina.webp" alt="Una productora habla con su celular durante la ronda de la granja" width={720} height={720} sizes="(max-width: 767px) 92vw, 48vw" className="aspect-[16/9] w-full object-cover object-[center_40%]" />
        </figure>
        <div className="mt-2 text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4">
          <Link className="inline-flex min-h-12 items-center" href="/guia/asistente-operativo">Ver qué puedes pedirle a Gina</Link>
        </div>
      </div>
      <div className="rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-4">
        <p className="text-xs text-[var(--iw-semantic-text-secondary)]">Ejemplos de conversación</p>
        <div className="mt-2 divide-y divide-[var(--iw-semantic-border-default)]">
          {requests.map(({ label, question, response }, index) => (
            <details key={label} name="gina-ejemplos" open={index === 0}>
              <summary className="min-h-12 cursor-pointer py-3 font-semibold">{label}</summary>
              <div className="space-y-2 pb-3 text-sm leading-relaxed">
                <p className="rounded-lg bg-[var(--iw-semantic-bg-feature)] p-3"><strong>Tú</strong> · {question}</p>
                <p>{response}</p>
              </div>
            </details>
          ))}
        </div>
        <p className="mt-3 border-t border-[var(--iw-semantic-border-default)] pt-3 text-sm leading-relaxed">Si estás sin señal, puedes grabar una nota de voz. Gina la procesa al recuperar la conexión.</p>
      </div>
    </section>
  );
}
