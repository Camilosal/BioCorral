import Image from "next/image";
import Link from "next/link";
import { FeedMicroLesson } from "./FeedMicroLesson";

export function IllustratedFieldStory({ kind }: { kind: "offline" | "practice" }) {
  const isOffline = kind === "offline";
  const title = isOffline ? "Una jornada con poca señal" : "Microlección: ¿cuándo pedir más alimento?";

  return (
    <section aria-label={title} className="grid overflow-hidden rounded-2xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-feature)] md:grid-cols-2">
      {isOffline ? (
        <video
          className="aspect-video h-full w-full object-cover"
          controls
          playsInline
          preload="none"
          poster="/media/recorridos/granja.webp"
          aria-label="Escena ilustrada de recolección de huevos en el galpón"
        >
          <source src="/media/recorridos/granja.mp4" type="video/mp4" />
          <track kind="captions" src="/media/recorridos/sin-senal.vtt" srcLang="es" label="Español" default />
        </video>
      ) : (
        <Image
          src="/images/heroes/alimentacion-2x.webp"
          width={800}
          height={450}
          sizes="(max-width: 767px) 100vw, 50vw"
          alt=""
          className="aspect-video w-full self-center object-cover"
        />
      )}
      <div className="self-center p-4 sm:p-6">
        <h2 className="font-display text-2xl font-bold">{title}</h2>
        {isOffline ? (
          <ol className="mt-3 ml-5 list-decimal space-y-1 text-sm leading-relaxed">
            <li>Con señal, abre BioCorral y prepara la copia en tu celular.</li>
            <li>En el galpón, guarda la recolección en el dispositivo.</li>
            <li>Al recuperar conexión, comprueba que el registro se sincronizó.</li>
          </ol>
        ) : (
          <FeedMicroLesson />
        )}
        <Link className="inline-flex min-h-12 items-center text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4" href={isOffline ? "/guia/modo-offline-voz" : "/guia/inventario-alimentos"}>
          {isOffline ? "Preparar mi copia sin conexión" : "Ver la guía de inventario de alimento"}
        </Link>
      </div>
    </section>
  );
}
