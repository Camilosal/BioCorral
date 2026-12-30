"use client";

/**
 * La columna del resultado: lo que sale de la calculadora, dicho en el orden en que se lee en el galpón.
 *
 * Tres cosas tienen que quedar a la vez en la pantalla sin que haya que bajar y subir: cuánto echa un animal,
 * cuánto es eso para el lote completo, y cuánto del peso y de la plata sale de la finca. Las tres tarjetas van
 * arriba, la barra debajo da la proporción de un vistazo, y las tarjetas por ingrediente son lo que se pesa —con
 * su precio editable y sus botones de quitar/reemplazar, porque el productor itera la mezcla, no la lee una vez—.
 *
 * El método («¿Cómo se calculó?») y los supuestos ya no viven acá: se van a la franja del pie
 * (`components/racion/FranjaMetodo`), a lo ancho, para que esta columna se lea de arriba abajo sin toparse con
 * cuatro párrafos entre la mezcla y el botón de opciones.
 *
 * Ninguna cifra se rellena cuando falta el dato. Si no hay precio, si no hay cantidad de animales o si el motor
 * no encontró mezcla, la tarjeta dice «Sin dato» y por qué, en vez de mostrar un cero que nadie afirmó.
 */
import { resumenRebano } from "@/lib/feeding/racion-rebano";
import { remediosProbados } from "@/lib/feeding/remedios";
import type { ResultadoRacionPublica } from "@/lib/feeding/public-ration";
import type { FilaAlimento } from "@/lib/feeding/catalogo-alimentos-client";
import { BarraMezcla, ListaIngredientes, type FilaIngrediente } from "@/components/racion/ListaIngredientes";
import { TarjetasResumen } from "@/components/racion/TarjetasResumen";
import { ENFOQUE } from "@/components/racion/Campo";
import { OpcionesPanel } from "./OpcionesPanel";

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
  /** `true` cuando la mezcla salió sin forraje porque no se declaró a cuánto sale criarlo. */
  precioProducido: number | null;
  /** Precio por fila escrito en las tarjetas (`IG-### → 1.900`): lo que la pantalla vuelve a mostrar escrito. */
  precios: Record<string, number>;
  candidatos: FilaAlimento[];
  onPrecio: (id: string, valor: number | null) => void;
  onQuitarFila: (id: string) => void;
  onReemplazarFila: (id: string, nuevaId: string) => void;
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
    precioProducido,
    precios,
    candidatos,
    onPrecio,
    onQuitarFila,
    onReemplazarFila,
    onRemedio,
    idDeMarca,
    onPedirOpciones,
  } = props;

  if (cargando && !datos) {
    return (
      <div className="space-y-3" aria-live="polite" aria-busy="true">
        <p className="text-sm text-[var(--iw-semantic-text-secondary)]">Calculando la mezcla…</p>
        <div className="grid gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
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
  // Fuera de la cuenta no hay bodega que le gane al campo: toda fila publicada es editable por precio.
  const filas: FilaIngrediente[] = datos.mezcla.map((l) => ({
    id: l.id,
    precioId: l.id,
    nombre: l.nombre,
    pct: l.participacionTalCualPct,
    gramos: l.gramosPorAnimalDia,
    deLaFinca: l.deLaFinca,
    precioKg: l.precioKgAplicado,
    editable: true,
    declarado: precios[l.id] ?? null,
  }));
  /** El dinero del lote lo arma el mismo helper puro que usa la app: el mes de 30 días no se vuelve a inventar aquí. */
  const lote =
    hayMezcla && costo && animales && datos.cuotaFrescaCosto !== null
      ? resumenRebano({
          costoAnimalDia: costo.animalDia,
          gramos: {
            compra: filas.filter((f) => !f.deLaFinca).reduce((s, f) => s + f.gramos, 0),
            finca: filas.filter((f) => f.deLaFinca).reduce((s, f) => s + f.gramos, 0),
          },
          cuotaFrescaCosto: datos.cuotaFrescaCosto,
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

        <TarjetasResumen
          hayMezcla={hayMezcla}
          unidad={unidad}
          gramos={grams}
          animales={animales}
          costo={costo}
          lote={lote}
          sinMezcla="Falta la mezcla para poder pesarla."
          sinLote="Escribe cuántos tienes en el paso 4."
          fincaSinDeclarar={precioProducido === null}
        />

        {hayMezcla && filas.length > 0 ? (
          <>
            <BarraMezcla filas={filas} />
            <ListaIngredientes
              filas={filas}
              unidad={unidad}
              animales={animales}
              candidatos={candidatos}
              onPrecio={onPrecio}
              onQuitar={onQuitarFila}
              onReemplazar={onReemplazarFila}
            />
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

        <OpcionesPanel opciones={datos.opciones} onPedir={onPedirOpciones} />
      </div>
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
