"use client";

/**
 * La columna del resultado: lo que sale de la calculadora, dicho en el orden en que se lee en el galpón.
 *
 * Tres cosas tienen que quedar a la vez en la pantalla sin que haya que bajar y subir: cuánto echa un animal,
 * cuánto es eso para el lote completo, y de qué está hecha la mezcla. Por eso las dos tarjetas grandes van
 * arriba (una clara por ave, una oscura por lote), la barra debajo da la proporción de un vistazo, y la lista por
 * ingrediente es lo que se pesa. El color de la barra no inventa categorías: el payload solo distingue lo que se
 * cría de lo que se compra, y esa es justamente la pregunta del productor.
 *
 * Ninguna cifra se rellena cuando falta el dato. Si no hay precio, si no hay cantidad de animales o si el motor
 * no encontró mezcla, la tarjeta dice «Sin dato» y por qué, en vez de mostrar un cero que nadie afirmó.
 */
import { decimal, entero, moneda } from "@/lib/numeros-es-co";
import { SPECIES_LABELS } from "@/lib/species";
import { DIAS_DEL_MES, resumenRebano } from "@/lib/feeding/racion-rebano";
import { remediosProbados } from "@/lib/feeding/remedios";
import type { ResultadoRacionPublica } from "@/lib/feeding/public-ration";
import { OpcionesPanel } from "./OpcionesPanel";
import { ENFOQUE } from "./Campo";

/** Órdenes de la barra: ocho tonos del tema, en el mismo orden que la lista de ingredientes de abajo. */
const COLORES = [
  "var(--iw-color-forest)",
  "var(--iw-color-ochre)",
  "var(--iw-color-info)",
  "var(--iw-color-terracotta)",
  "var(--iw-color-success)",
  "var(--iw-color-graphite)",
  "var(--iw-color-warning)",
  "var(--iw-color-outline-soft)",
];

export interface LineaIngrediente {
  nombre: string;
  pct: number;
  gramos: number;
  deLaFinca: boolean;
}

function Encabezado() {
  return (
    <h2 className="border-b-4 border-[var(--iw-semantic-action-primary)] pb-2 font-display text-2xl font-bold text-[var(--iw-semantic-text-primary)]">
      Tu resultado
    </h2>
  );
}

/**
 * Falta un dato obligatorio y no hay mezcla que mostrar. La columna no se queda en blanco ni repite la respuesta
 * anterior: dice qué falta, que es la diferencia entre una calculadora muda y una que se puede seguir sola.
 */
export function PanelSinDato({ razon }: { razon: string }) {
  return (
    <div className="space-y-4">
      <Encabezado />
      <div className="rounded-[var(--iw-radius-card)] border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-5">
        <p className="text-sm font-bold text-[var(--iw-semantic-text-primary)]">Sin dato</p>
        <p className="mt-1 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">{razon}</p>
      </div>
    </div>
  );
}

export function PanelResultado(props: {
  datos: ResultadoRacionPublica | null;
  cargando: boolean;
  etapaLabel: string;
  unidad: { singular: string; plural: string };
  animales: number | null;
  /** El precio que se escribió, para repetirlo en «¿Cómo se calculó?» y que la cuenta sea auditable. */
  precioComprado: number | null;
  precioProducido: number | null;
  onRemedio: (id: string, accion: "a_veces" | "quitar") => void;
  /** El motor devuelve `noEntraron` nombrado, no con la id de la marca; sin ese cruce no hay remedio que aplicar. */
  idDeMarca: (nombre: string) => string | null;
  onPedirOpciones: () => void;
}) {
  const {
    datos,
    cargando,
    etapaLabel,
    unidad,
    animales,
    precioComprado,
    precioProducido,
    onRemedio,
    idDeMarca,
    onPedirOpciones,
  } = props;

  if (cargando && !datos) {
    return (
      <div className="space-y-3" aria-live="polite" aria-busy="true">
        <p className="text-sm text-[var(--iw-semantic-text-secondary)]">Calculando la mezcla…</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {[0, 1].map((i) => (
            <div key={i} className="h-32 animate-pulse rounded-[var(--iw-radius-card)] bg-[var(--iw-semantic-bg-subtle)]" />
          ))}
        </div>
      </div>
    );
  }

  if (!datos) return null;

  const hayMezcla = datos.estado === "optimada";
  const grams = Math.round(datos.consumoDiarioGTalCual);
  const costo = datos.costo;
  const lineas: LineaIngrediente[] = datos.mezcla.map((l) => ({
    nombre: l.nombre,
    pct: l.participacionTalCualPct,
    gramos: l.gramosPorAnimalDia,
    deLaFinca: l.deLaFinca,
  }));
  const etiquetaPrecio = precioComprado === null ? "Sin dato" : `${moneda(precioComprado)} el kilo`;
  const etiquetaFinca = precioProducido === null ? "sin declarar" : `${moneda(precioProducido)} el kilo`;
  /** El dinero del lote lo arma el mismo helper puro que usa la app: el mes de 30 días no se vuelve a inventar aquí. */
  const lote =
    hayMezcla && costo && animales
      ? resumenRebano({
          costoAnimalDia: costo.animalDia,
          gramosCompradosAnimalDia: lineas.filter((l) => !l.deLaFinca).reduce((s, l) => s + l.gramos, 0),
          animales,
        })
      : null;

  return (
    <div className="space-y-4">
      <Encabezado />

      <div className="flex flex-col gap-4 rounded-[var(--iw-radius-card)] border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-display text-xl font-bold text-[var(--iw-semantic-text-primary)]">
            Tu mezcla para: {datos.etapa ?? etapaLabel}
          </h3>
          {hayMezcla ? (
            <span className="rounded-full bg-[var(--iw-semantic-status-success)] px-3 py-1 text-xs font-bold text-[var(--iw-semantic-text-inverse)]">
              mezcla encontrada
            </span>
          ) : (
            <span className="rounded-full bg-[var(--iw-semantic-status-danger)] px-3 py-1 text-xs font-bold text-[var(--iw-semantic-text-inverse)]">
              {datos.estado === "sin_candidatos" ? "sin filas valorables" : "no hay mezcla posible"}
            </span>
          )}
        </div>

        {datos.motivo ? (
          <p className="text-sm leading-relaxed text-[var(--iw-semantic-status-warning)]">{datos.motivo}</p>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2">
          <Tarjeta
            oscura={false}
            titulo={`Por 1 ${unidad.singular}`}
            grande={hayMezcla ? `${entero(grams)} g` : "Sin dato"}
            lineas={
              hayMezcla
                ? [
                    costo ? `${moneda(costo.animalDia)} al día` : "Sin dato de costo",
                    costo ? `${moneda(costo.animalDia * DIAS_DEL_MES)} al mes` : null,
                  ].filter((x): x is string => x !== null)
                : ["Falta la mezcla para poder pesarla."]
            }
          />
          <Tarjeta
            oscura
            titulo={`Todo el lote${animales ? ` (${entero(animales)} ${unidad.plural})` : ""}`}
            grande={hayMezcla && animales ? `${entero(grams * animales)} g` : "Sin dato"}
            lineas={
              !animales
                ? ["Escribe cuántos tienes en el paso 4."]
                : lote
                  ? [
                      `${moneda(lote.costoDia)} al día`,
                      `${moneda(lote.costoMes)} al mes`,
                      lote.kilosAlMes === 0
                        ? "No hay que comprar alimento: todo sale de lo que crías."
                        : `${decimal(lote.kilosAlMes)} kg comprados al mes`,
                    ]
                  : ["La mezcla no cerró, así que no hay costo."]
            }
          />
        </div>

        {hayMezcla && lineas.length > 0 ? (
          <>
            <BarraMezcla lineas={lineas} />
            <ListaIngredientes lineas={lineas} unidad={unidad} animales={animales} />
          </>
        ) : null}

        {hayMezcla && datos.ingesta && !datos.ingesta.dentro ? (
          <p className="rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-status-warning)] bg-[var(--iw-semantic-bg-subtle)] p-3 text-sm leading-relaxed text-[var(--iw-semantic-text-primary)]">
            <b>La mezcla cabe, el comedero no.</b> {datos.ingesta.texto}
          </p>
        ) : null}

        <AvisoNoEntraron
          noEntraron={datos.noEntraron}
          sugerencias={datos.sugerencias}
          onRemedio={onRemedio}
          idDeMarca={idDeMarca}
        />

        {datos.frescoPctTalCual === 0 && precioProducido === null ? (
          <p className="text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
            Salió 0 % de lo que crías porque no dijiste cuánto te cuesta producirlo: al mismo precio que lo comprado,
            un kilo de hoja rinde menos materia seca y el calculador prefiere comprar. Escribe «Cuánto te sale el kilo
            de lo que crías» para ver qué parte de esta mezcla puedes cubrir criándola.
          </p>
        ) : null}

        <ComoSeCalculo
          precioComprado={etiquetaPrecio}
          precioProducido={etiquetaFinca}
          gramos={grams}
          secos={datos.materiaSecaDiaG === null ? null : Math.round(datos.materiaSecaDiaG)}
        />

        <ul className="flex flex-col gap-2 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
          {datos.supuestos.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>

        <OpcionesPanel opciones={datos.opciones} onPedir={onPedirOpciones} />

        <p className="border-t border-[var(--iw-semantic-border-default)] pt-3 text-xs leading-snug text-[var(--iw-semantic-text-secondary)]">
          De {entero(datos.filasDelMaestro)} alimentos del maestro, {entero(datos.filasConsideradas)} pueden entrar
          a la mezcla de {SPECIES_LABELS[datos.especie].plural.toLowerCase()}.
        </p>
      </div>
    </div>
  );
}

function Tarjeta(props: { titulo: string; grande: string; lineas: string[]; oscura?: boolean }) {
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
      <p className="mt-1 text-3xl font-bold tabular-nums">{grande}</p>
      <ul className="mt-1 space-y-0.5 text-sm tabular-nums">
        {lineas.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
    </div>
  );
}

/**
 * La proporción de un vistazo. Es un solo elemento con su descripción en texto: la barra no añade información
 * que no esté en la lista de abajo, así que un lector de pantalla recibe los porcentajes dicho por dicho y no
 * veintidós segmentos sueltos sin nombre.
 */
function BarraMezcla({ lineas }: { lineas: LineaIngrediente[] }) {
  const descripcion = lineas.map((l) => `${l.nombre} ${Math.round(l.pct)} %`).join(", ");
  return (
    <div
      role="img"
      aria-label={`Proporción de la mezcla: ${descripcion}`}
      className="flex h-7 gap-0.5 overflow-hidden rounded-[var(--iw-radius-control)]"
    >
      {lineas.map((l, i) => (
        <div
          key={`${l.nombre}-${i}`}
          title={`${l.nombre} · ${decimal(l.pct)} %`}
          style={{ width: `${l.pct}%`, background: COLORES[i % COLORES.length] }}
        />
      ))}
    </div>
  );
}

function ListaIngredientes(props: {
  lineas: LineaIngrediente[];
  unidad: { singular: string; plural: string };
  animales: number | null;
}) {
  const { lineas, unidad, animales } = props;
  const total = lineas.reduce((s, l) => s + l.gramos, 0);
  return (
    <div>
      <div className="flex items-center gap-2 border-b border-[var(--iw-semantic-border-default)] pb-1 text-xs font-bold text-[var(--iw-semantic-text-secondary)] sm:gap-3">
        <span className="min-w-0 flex-1">Ingrediente</span>
        <span className="w-14 shrink-0 text-right sm:w-16">1 {unidad.singular}</span>
        <span className="w-16 shrink-0 text-right sm:w-20">Lote</span>
      </div>
      <ul>
        {lineas.map((l, i) => (
          <li key={`${l.nombre}-${i}`} className="flex items-center gap-2 border-b border-[var(--iw-semantic-border-default)] py-3 sm:gap-3">
            <span
              aria-hidden="true"
              className="h-4 w-4 shrink-0 rounded-[var(--iw-radius-xs)]"
              style={{ background: COLORES[i % COLORES.length] }}
            />
            <span className="min-w-0 flex-1">
              {/* `anywhere`, no `break-words`: solo este cambia el ancho mínimo de la fila, que es lo que
                  desborda la pantalla de 360 px cuando el maestro trae un nombre de una palabra larguísima. */}
              <b className="text-sm [overflow-wrap:anywhere] text-[var(--iw-semantic-text-primary)]">{l.nombre}</b>
              <span className="block text-xs text-[var(--iw-semantic-text-secondary)]">
                {decimal(l.pct)} % · {l.deLaFinca ? "de tu finca" : "hay que comprarlo"}
              </span>
            </span>
            <span className="w-14 shrink-0 text-right text-sm tabular-nums text-[var(--iw-semantic-text-primary)] sm:w-16">
              {decimal(l.gramos)} g
            </span>
            <span className="w-16 shrink-0 text-right text-sm font-bold tabular-nums text-[var(--iw-semantic-text-primary)] sm:w-20">
              {animales ? `${entero(l.gramos * animales)} g` : "—"}
            </span>
          </li>
        ))}
        <li className="flex items-center gap-2 pt-3 text-sm font-bold text-[var(--iw-semantic-text-primary)] sm:gap-3">
          <span className="min-w-0 flex-1">La mezcla completa</span>
          <span className="w-14 shrink-0 text-right tabular-nums sm:w-16">{decimal(total)} g</span>
          <span className="w-16 shrink-0 text-right tabular-nums sm:w-20">{animales ? `${entero(total * animales)} g` : "—"}</span>
        </li>
      </ul>
    </div>
  );
}

const BOTON_REMEDIO =
  `min-h-[var(--iw-size-touch-min)] shrink-0 rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-strong)] ` +
  `bg-[var(--iw-semantic-bg-surface)] px-3 text-sm font-semibold text-[var(--iw-semantic-action-primary)] ${ENFOQUE}`;

/**
 * «Todo lo que agregaste quedó en la mezcla» solo se afirma cuando es verdad. Si algo no cupo, el panel cambia
 * de color y de mensaje y da el motivo con el remedio que el motor ya probó —nunca un botón que prometa algo que
 * no calculó.
 */
function AvisoNoEntraron(props: {
  noEntraron: Array<{ nombre: string; motivo: string }>;
  sugerencias: Array<{ id: string; nombre: string; motivo: string }>;
  onRemedio: (id: string, accion: "a_veces" | "quitar") => void;
  idDeMarca: (nombre: string) => string | null;
}) {
  const { noEntraron, sugerencias, onRemedio, idDeMarca } = props;
  if (noEntraron.length === 0 && sugerencias.length === 0) {
    return (
      <p className="rounded-[var(--iw-radius-control)] bg-[var(--iw-semantic-bg-feature)] p-4 text-sm leading-relaxed text-[var(--iw-semantic-text-primary)]">
        <b>Todo lo que agregaste quedó en la mezcla.</b> Si algo no cabe, aquí aparece el motivo y un botón para
        resolverlo.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-3 rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-status-warning)] bg-[var(--iw-semantic-bg-subtle)] p-4">
      <p className="text-sm font-bold text-[var(--iw-semantic-text-primary)]">
        No todo lo que agregaste pudo entrar
      </p>
      {sugerencias.length > 0
        ? sugerencias.map((s) => (
            <div key={s.id} className="text-sm leading-relaxed text-[var(--iw-semantic-text-primary)]">
              <b>{s.nombre}</b>: {s.motivo}
              <span className="mt-1 flex flex-wrap gap-2">
                {remediosProbados(s.motivo).map((accion) => (
                  <button
                    key={accion}
                    type="button"
                    onClick={() => onRemedio(s.id, accion)}
                    className={BOTON_REMEDIO}
                  >
                    {accion === "a_veces" ? "Darlo solo a veces" : "Quitar de mi lista"}
                  </button>
                ))}
              </span>
            </div>
          ))
        : null}
      {noEntraron.length > 0 ? (
        <ul className="flex flex-col gap-2 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
          {noEntraron.map((n) => {
            const id = idDeMarca(n.nombre);
            return (
              <li key={n.nombre} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="min-w-0 flex-1">
                  <b className="text-[var(--iw-semantic-text-primary)]">{n.nombre}</b>: {n.motivo}
                </span>
                {/* Ya quedó fuera, así que el único botón honesto es dejar de pedirlo: obliga a salir de la lista. */}
                {id ? (
                  <button type="button" onClick={() => onRemedio(id, "quitar")} className={BOTON_REMEDIO}>
                    Quitar de mi lista
                  </button>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

function ComoSeCalculo(props: {
  precioComprado: string;
  precioProducido: string;
  gramos: number;
  secos: number | null;
}) {
  const { precioComprado, precioProducido, gramos, secos } = props;
  const pasos = [
    ["Mira qué necesitan", "Proteína, energía, calcio, fósforo y fibra según la etapa, con los rangos que cita la plataforma."],
    ["Revisa lo que tienes", "Todo lo que agregaste intenta entrar; el tope de uso de cada alimento y el máximo de lo criado siguen mandando."],
    ["Busca lo más barato", `Completa con el catálogo al menor costo, con ${precioComprado} de lo comprado y ${precioProducido} de lo que crías.`],
    [
      "Ajusta el peso",
      secos === null || secos === gramos
        ? "Si la mezcla es seca, lo que pesa el balde es lo que dice la tabla de la etapa."
        : `Si hay forraje con agua, suma gramos para que alimente lo mismo: de ${entero(gramos)} g, ${entero(secos)} g alimentan.`,
    ],
  ] as const;
  return (
    <details open className="border-t border-[var(--iw-semantic-border-default)] pt-3">
      <summary className="min-h-[var(--iw-size-touch-min)] cursor-pointer font-display text-lg font-bold text-[var(--iw-semantic-text-primary)]">
        ¿Cómo se calculó?
      </summary>
      <p className="mt-2 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
        Como armar un mercado: que no falte nada y que salga lo más económico.
      </p>
      <ol className="mt-3 flex list-none flex-col gap-2 p-0">
        {pasos.map(([titulo, detalle], i) => (
          <li key={titulo} className="flex gap-3 rounded-[var(--iw-radius-control)] bg-[var(--iw-semantic-bg-feature)] p-3">
            <b className="text-xl text-[var(--iw-semantic-action-primary)]" aria-hidden="true">
              {i + 1}
            </b>
            <span className="text-sm leading-relaxed text-[var(--iw-semantic-text-primary)]">
              <b>{titulo}</b>
              <br />
              {detalle}
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-sm text-[var(--iw-semantic-text-secondary)]">
        No reemplaza la asesoría veterinaria ni la cuenta de tu bodega.
      </p>
    </details>
  );
}
