"use client";

/**
 * La fila de tres tarjetas del resultado, compartida por la calculadora pública y el formulador de la cuenta.
 *
 * Existe porque las dos pantallas responden la misma pregunta con los mismos números y cada una la venía
 * armando por su lado: cuánto echa un animal, cuánto es eso para el lote, y de dónde sale la plata y el peso de
 * esa ración. La tercera tarjeta es la que el productor usa para decidir: si lo que crías cubre la mitad del
 * costo, le conviene seguir criando; si cubre 5 %, el esfuerzo no paga.
 *
 * Ninguna cifra se rellena cuando falta el dato. El reparto del dinero viene de `resumenRebano`, que toma la
 * cuota del motor (`PerfilRacion.cuotaFrescaCosto`), así que las dos mitades suman exactamente el total que la
 * tarjeta de al lado muestra. Dentro de la cuenta hay además una pantalla que ve la mezcla sin ver los precios
 * (el rol sin `finance:read`): ahí el peso se afirma y la plata se nombra como lo que es, no visible.
 */
import { decimal, entero, moneda } from "@/lib/numeros-es-co";
import { DIAS_DEL_MES, type ResumenRebano } from "@/lib/feeding/racion-rebano";

export interface CostoPorAnimal {
  /** Lo que cuesta un kilo de esta mezcla tal cual. */
  kilo: number;
  /** Lo que come un animal por día, veces ese precio. */
  animalDia: number;
}

export function Tarjeta(props: { titulo: string; grande: string; lineas: string[]; oscura?: boolean }) {
  const { titulo, grande, lineas, oscura } = props;
  return (
    <div
      className={`rounded-[var(--iw-radius-card)] p-4 ${
        oscura
          ? "bg-[var(--iw-semantic-action-primary)] text-[var(--iw-semantic-action-primary-text)]"
          : "bg-[var(--iw-semantic-bg-feature)] text-[var(--iw-semantic-text-primary)]"
      }`}
    >
      <p className="text-sm font-bold">{titulo}</p>
      <p className="mt-1 text-xl font-bold tabular-nums @lg:text-2xl">{grande}</p>
      <ul className="mt-1 space-y-0.5 text-sm tabular-nums">
        {lineas.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
    </div>
  );
}

/** El título se escribe una vez: las cuatro salidas de la tarjeta lo comparten. */
const TITULO_ORIGEN = "De tu finca / comprado";

/**
 * Cuánto del peso y cuánto de la plata salen de la finca. Se habla de las dos cosas porque no van juntas: un
 * kilo de hoja es 80 % agua, así que ocupa mucho en el balde y poco en el costo.
 */
function TarjetaOrigen(props: {
  lote: ResumenRebano | null;
  hayMezcla: boolean;
  sinMezcla: string;
  sinLote: string;
  sinCosto: string;
  /** La mezcla salió sin forraje porque no se declaró a cuánto sale criarlo. */
  fincaSinDeclarar: boolean;
}) {
  const { lote, hayMezcla, sinMezcla, sinLote, sinCosto, fincaSinDeclarar } = props;
  // Sin mezcla falta la solución; con mezcla y sin lote falta un dato de la pantalla (los animales o el permiso
  // de precios). Decir «falta la mezcla» sobre una respuesta que sí llegó sería mentir.
  if (!lote) return <Tarjeta titulo={TITULO_ORIGEN} grande="Sin dato" lineas={[hayMezcla ? sinLote : sinMezcla]} />;

  const kilos = lote.kilosFincaAlMes + lote.kilosAlMes;
  const cuota = kilos > 0 ? lote.kilosFincaAlMes / kilos : 0;
  const plataMes = lote.costoMes === null ? sinCosto : `${moneda(Math.round(lote.costoMes))} al mes`;
  const lineaOrigen = (kilosParciales: number, plata: number | null) =>
    `${decimal(kilosParciales)} kg${plata === null ? "" : ` · ${moneda(plata)}`}`;

  // Se decide por peso: si no entrou un gramo de lo criado no hay reparto que mostrar, se vean o no los precios.
  if (lote.kilosFincaAlMes === 0) {
    return (
      <Tarjeta
        titulo={TITULO_ORIGEN}
        grande="Todo comprado"
        lineas={[
          fincaSinDeclarar
            ? "No dijiste cuánto te sale criar un kilo, así que se valoró como comprado: escríbelo y verás qué parte te ahorras."
            : "En esta mezcla no cabe lo que crías: el tope de la etapa o el precio que declaraste lo dejan fuera.",
          plataMes,
        ]}
      />
    );
  }
  if (lote.kilosAlMes === 0) {
    return <Tarjeta titulo={TITULO_ORIGEN} grande="Todo de tu finca" lineas={[plataMes, "No hay que comprar alimento."]} />;
  }
  return (
    <div className="rounded-[var(--iw-radius-card)] bg-[var(--iw-semantic-bg-surface)] p-4 ring-1 ring-[var(--iw-semantic-border-default)]">
      <p className="text-sm font-bold text-[var(--iw-semantic-text-primary)]">{TITULO_ORIGEN}</p>
      <p className="mt-1 text-xl font-bold tabular-nums text-[var(--iw-semantic-text-primary)]">
        {decimal(cuota * 100)} % tuyo
      </p>
      {/* La barra pinta peso y la lista pesa y plata: la descripción dice las dos cosas, en el mismo orden. */}
      <div
        role="img"
        aria-label={`${decimal(cuota * 100)} % del peso del lote sale de tu finca${
          lote.plataFincaMes === null || lote.plataCompraMes === null
            ? ""
            : `; de la plata del mes, ${moneda(lote.plataFincaMes)} es tuya y ${moneda(lote.plataCompraMes)} hay que comprarla`
        }`}
        className="mt-2 flex h-2 gap-0.5 overflow-hidden rounded-[var(--iw-radius-xs)]"
      >
        <div style={{ width: `${cuota * 100}%`, background: "var(--iw-color-forest)" }} />
        <div style={{ width: `${(1 - cuota) * 100}%`, background: "var(--iw-color-ochre)" }} />
      </div>
      <dl className="mt-2 space-y-1 text-sm tabular-nums text-[var(--iw-semantic-text-secondary)]">
        <div className="flex items-baseline justify-between gap-2">
          <dt>De tu finca</dt>
          <dd className="[overflow-wrap:anywhere] text-[var(--iw-semantic-text-primary)]">
            {lineaOrigen(lote.kilosFincaAlMes, lote.plataFincaMes)}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <dt>Hay que comprar</dt>
          <dd className="[overflow-wrap:anywhere] text-[var(--iw-semantic-text-primary)]">
            {lineaOrigen(lote.kilosAlMes, lote.plataCompraMes)}
          </dd>
        </div>
      </dl>
      <p className="mt-1 text-xs text-[var(--iw-semantic-text-secondary)]">
        {lote.plataFincaMes === null ? "Kilos" : "Kilos y plata"} del mes ({entero(DIAS_DEL_MES)} días) para el lote
        completo.
      </p>
    </div>
  );
}

export function TarjetasResumen(props: {
  hayMezcla: boolean;
  unidad: { singular: string; plural: string };
  /** Gramos servidos por animal (ya compensados por el agua del forraje). */
  gramos: number;
  animales: number | null;
  costo: CostoPorAnimal | null;
  lote: ResumenRebano | null;
  /** Lo que la pantalla dice cuando no puede afirmar la cifra. */
  sinMezcla: string;
  sinLote: string;
  /** Mezcla que cerró pero sin dinero a la vista: el rol no lee los precios de compra. */
  sinCosto: string;
  fincaSinDeclarar: boolean;
}) {
  const { hayMezcla, unidad, gramos, animales, costo, lote, sinMezcla, sinLote, sinCosto, fincaSinDeclarar } = props;
  return (
    // `@container`: las tres tarjetas se ordenan por el ancho de la columna donde caen, no por el ancho de
    // la ventana —en la pantalla partida al medio, `sm:` ya iba a prometer tres columnas ilegibles.
    <div className="@container grid gap-3 @md:grid-cols-3">
      <Tarjeta
        titulo={`Por 1 ${unidad.singular}`}
        grande={hayMezcla ? `${entero(gramos)} g` : "Sin dato"}
        lineas={
          !hayMezcla
            ? [sinMezcla]
            : costo
              ? [`${moneda(costo.animalDia)} al día`, `${moneda(costo.animalDia * DIAS_DEL_MES)} al mes`]
              : [sinCosto]
        }
      />
      <Tarjeta
        oscura
        titulo={`Todo el lote${animales ? ` (${entero(animales)} ${unidad.plural})` : ""}`}
        grande={hayMezcla && animales ? `${entero(gramos * animales)} g` : "Sin dato"}
        lineas={
          !animales
            ? [sinLote]
            : !lote
              ? ["La mezcla no cerró, así que no hay costo."]
              : lote.costoDia === null
                ? [sinCosto]
                : [`${moneda(lote.costoDia)} al día`, `${moneda(lote.costoMes)} al mes`]
        }
      />
      <TarjetaOrigen
        lote={hayMezcla ? lote : null}
        hayMezcla={hayMezcla}
        sinMezcla={sinMezcla}
        sinLote={sinLote}
        sinCosto={sinCosto}
        fincaSinDeclarar={fincaSinDeclarar}
      />
    </div>
  );
}
