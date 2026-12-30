"use client";

/**
 * Calculadora de raciones abierta (el gancho público de la calculadora de la app).
 *
 * La mezcla la calcula el mismo programador lineal que usa la app sobre el maestro de alimentos publicado, pero
 * sin bodega detrás: el costo sale del precio por kilo que escribe quien visita. Por eso el resultado se muestra
 * con sus supuestos a la vista y con la diferencia clara frente a la versión con cuenta —no es una promesa de
 * precio, es la misma matemática con menos datos.
 *
 * La pantalla va en dos columnas: los cinco pasos a la izquierda y el resultado anclado a la derecha, porque la
 * pregunta real es «si cambio esto, ¿qué cambia en mi mezcla?». En el celular las columnas se apilan y los datos
 * quedan primero. Cada paso escribe sobre el mismo estado y nadie pulsa «calcular»: la consulta se lanza al
 * confirmar un dato —píldora, ±, salir del campo o Enter— y no por tecla, que es lo que la limita de peticiones
 * de la ruta permite sostener. Por eso `borrador` sigue lo que se digita y `confirmado` es lo que ya se mandó.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { trackAnalyticsEvent } from "@/components/AnalyticsTracker";
import { NUTRITION_STAGES } from "@/lib/configuration/nutrition-master";
import { SPECIES_LABELS, FEEDING_SPECIES, type FeedingSpecies } from "@/lib/species";
import { useCatalogoAlimentos, type FilaAlimento } from "@/lib/feeding/catalogo-alimentos-client";
import type { ResultadoRacionPublica } from "@/lib/feeding/public-ration";
import { CampoNumero, Chip, Paso } from "./Campo";
import { IconoAnimal, unidadDe } from "./iconos-animales";
import { PasoAlimentos } from "./PasoAlimentos";
import { MisAlimentosModal, type ItemAlimento } from "./MisAlimentosModal";
import { PanelResultado, PanelSinDato } from "./PanelResultado";

/** Precio de muestra por kilo para que la herramienta muestre algo sin obligar a nadie a escribir primero: el
 *  ejemplo de siempre ($2.800 el kilo). El kilo es la unidad de captura: no todo se compra en saco de 40 kg. */
const PRECIO_EJEMPLO = 2800;

/** La fila agregada guarda su nombre: es lo que se pesa en la lista de ingredientes y lo que muestra «Mis
 *  alimentos» aunque después se cambie de animal y el catálogo de la pantalla ya no la contenga. */
interface Marca {
  id: string;
  nombre: string;
  pendiente: boolean;
}

interface Formulario {
  especie: FeedingSpecies;
  etapa: string;
  animales: number | null;
  gramos: number | null;
  /** Tope de alimento de finca en la mezcla. Vacío = el que declara la etapa. */
  fresco: number | null;
  /** Lo que cuesta el kilo de lo que se compra, sin importar la presentación. */
  precioComprado: number | null;
  /** Lo que cuesta criar un kilo propio. Vacío = se valora como comprado. */
  precioProducido: number | null;
  /** Lo que el visitante tiene, produce o quiere usar: el resto del maestro no entra a la mezcla. */
  marcados: Marca[];
  /** Sello «a veces»: `estacionales ⊆ marcados`. */
  estacionales: string[];
}

const ETAPAS_DE = (especie: FeedingSpecies) => NUTRITION_STAGES.filter((s) => s.species === especie);

const INICIAL: Formulario = {
  especie: "gallina",
  etapa: ETAPAS_DE("gallina")[0]?.stageKey ?? "",
  animales: null,
  gramos: null,
  fresco: null,
  precioComprado: PRECIO_EJEMPLO,
  precioProducido: null,
  marcados: [],
  estacionales: [],
};

/** Sin etapa no hay requerimientos; sin precio comprado no hay costo que declarar (la ruta lo exige). */
const motivoSinConsulta = (f: Formulario): string | null => {
  if (!f.etapa) return "Elige un animal y una etapa para armar la mezcla.";
  if (f.precioComprado === null || f.precioComprado < 1)
    return "Escribe cuánto te cuesta un kilo de alimento comprado: sin precio no hay costo que calcular.";
  return null;
};

function aQuery(f: Formulario, verOpciones: boolean): string {
  const q = new URLSearchParams({
    especie: f.especie,
    etapa: f.etapa,
    precio: String(f.precioComprado),
  });
  if (f.gramos) q.set("gramos", String(f.gramos));
  if (f.precioProducido) q.set("finca", String(f.precioProducido));
  // Cero sí es una respuesta («de lo mío, nada»): guardarlo solo cuando es verdad dejaba el campo sin efecto.
  if (f.fresco !== null) q.set("fresco", String(f.fresco));
  if (f.marcados.length > 0) q.set("disponibles", f.marcados.map((m) => m.id).join(","));
  if (f.estacionales.length > 0) q.set("estacionales", f.estacionales.join(","));
  if (verOpciones) q.set("opciones", "1");
  return q.toString();
}

export function RacionCalculator() {
  const [borrador, setBorrador] = useState<Formulario>(INICIAL);
  const [confirmado, setConfirmado] = useState<Formulario>(INICIAL);
  const [verOpciones, setVerOpciones] = useState(false);
  /** La respuesta lleva la consulta a la que pertenece: así «cargando» se deduce y no hace falta encenderla a mano. */
  const [respuesta, setRespuesta] = useState<{
    q: string;
    datos: ResultadoRacionPublica | null;
    error: string | null;
  } | null>(null);
  const [esEjemplo, setEsEjemplo] = useState(true);
  const [modalAbierto, setModalAbierto] = useState(false);
  /** Kilos declarados por fila: no viajan a ningún lado, solo alcanzan para los días de cobertura. */
  const [kilos, setKilos] = useState<Record<string, number | null>>({});
  const ultimo = useRef<Formulario>(INICIAL);
  const anunciado = useRef(false);

  const { filas, cargando: catalogoCargando } = useCatalogoAlimentos(borrador.especie);

  const etapaElegida = ETAPAS_DE(borrador.especie).find((s) => s.stageKey === borrador.etapa) ?? null;
  const unidad = unidadDe(borrador.especie);
  const faltante = motivoSinConsulta(borrador);
  const consulta = useMemo(
    () => (motivoSinConsulta(confirmado) ? null : aQuery(confirmado, verOpciones)),
    [confirmado, verOpciones],
  );
  const vigente = consulta !== null && respuesta?.q === consulta;
  const datos = vigente ? respuesta?.datos ?? null : null;
  const error = vigente ? respuesta?.error ?? null : null;
  const cargando = consulta !== null && !vigente;

  const escribir = (changes: Partial<Formulario>, commit: boolean) => {
    setEsEjemplo(false);
    const actual = ultimo.current;
    const siguiente: Formulario = { ...actual, ...changes };
    if (changes.especie && changes.especie !== actual.especie) {
      siguiente.etapa = ETAPAS_DE(changes.especie)[0]?.stageKey ?? "";
    }
    ultimo.current = siguiente;
    setBorrador(siguiente);
    if (commit) setConfirmado(siguiente);
  };
  const confirmar = () => setConfirmado(ultimo.current);

  useEffect(() => {
    if (!consulta) return;
    const control = new AbortController();
    fetch(`/api/public/racion?${consulta}`, { signal: control.signal })
      .then(async (res) => {
        const cuerpo = await res.json().catch(() => null);
        if (!res.ok) throw new Error(cuerpo?.error ?? `La calculadora no respondió (HTTP ${res.status}).`);
        return cuerpo as ResultadoRacionPublica;
      })
      .then((r) => {
        if (control.signal.aborted) return;
        setRespuesta({ q: consulta, datos: r, error: null });
        if (!anunciado.current) {
          anunciado.current = true;
          trackAnalyticsEvent("public_racion_calculada", { especie: r.especie, estado: r.estado });
        }
      })
      .catch((e: Error) => {
        if (e.name === "AbortError" || control.signal.aborted) return;
        setRespuesta({ q: consulta, datos: null, error: e.message });
      });
    return () => control.abort();
  }, [consulta]);

  /** Agregar abre «Mis alimentos»: la frecuencia y los kilos se responden con la fila todavía fresca. */
  const agregar = (fila: FilaAlimento) => {
    if (borrador.marcados.some((m) => m.id === fila.id)) return;
    escribir({ marcados: [...ultimo.current.marcados, { id: fila.id, nombre: fila.nombre, pendiente: fila.pendiente }] }, true);
    setModalAbierto(true);
  };

  const quitar = (id: string) =>
    escribir(
      {
        marcados: ultimo.current.marcados.filter((m) => m.id !== id),
        estacionales: ultimo.current.estacionales.filter((x) => x !== id),
      },
      true,
    );

  const marcarFrecuencia = (id: string, aVeces: boolean) => {
    const actuales = ultimo.current.estacionales;
    escribir(
      { estacionales: aVeces ? [...new Set([...actuales, id])] : actuales.filter((x) => x !== id) },
      true,
    );
  };

  /** «Ver opciones» pide la capa de variantes y relanza; después cada cambio la trae incluida. */
  const pedirOpciones = () => {
    setVerOpciones(true);
    confirmar();
  };

  /** El remedio de un toque: el motor ya probó que con este cambio la mezcla cierra, así que se aplica y se
   *  recalcula solo, sin pulsar otra vez el botón de calcular. */
  const aplicarRemedio = (id: string, accion: "a_veces" | "quitar") => {
    const actual = ultimo.current;
    const marcados = accion === "quitar" ? actual.marcados.filter((m) => m.id !== id) : actual.marcados;
    const estacionales =
      accion === "a_veces"
        ? actual.estacionales.includes(id)
          ? actual.estacionales
          : [...actual.estacionales, id]
        : actual.estacionales.filter((x) => x !== id);
    escribir({ marcados, estacionales }, true);
  };

  const volverAlEjemplo = () => {
    setEsEjemplo(true);
    setVerOpciones(false);
    setKilos({});
    ultimo.current = INICIAL;
    setBorrador(INICIAL);
    setConfirmado(INICIAL);
  };

  /** Los gramos por animal salen de la mezcla calculada y el motor no devuelve ids, así que el cruce es por nombre. */
  const gramosPorNombre = useMemo(
    () => new Map((datos?.mezcla ?? []).map((l) => [l.nombre, l.gramosPorAnimalDia])),
    [datos],
  );
  const items: ItemAlimento[] = useMemo(
    () =>
      borrador.marcados.map((m) => ({
        id: m.id,
        nombre: m.nombre,
        kg: kilos[m.id] ?? null,
        aVeces: borrador.estacionales.includes(m.id),
        gramosPorAnimal: datos ? gramosPorNombre.get(m.nombre) ?? null : null,
        pendiente: m.pendiente,
      })),
    [borrador.marcados, borrador.estacionales, datos, gramosPorNombre, kilos],
  );

  /** El nombre es la única identidad que `noEntraron` trae, y la respuesta pertenece a lo confirmado: cruzar con
   *  la marca ya mandada es lo que hace que el botón quite justo lo que la pantalla nombró. */
  const idDeMarca = (nombre: string) => confirmado.marcados.find((m) => m.nombre === nombre)?.id ?? null;

  return (
    <div className="mt-6">
      <div className="mb-5 flex flex-wrap items-center gap-3 rounded-[var(--iw-radius-card)] border border-[var(--iw-semantic-border-strong)] bg-[var(--iw-semantic-bg-subtle)] px-4 py-3">
        {esEjemplo ? (
          <p className="flex-1 text-sm leading-relaxed text-[var(--iw-semantic-text-primary)]">
            <b className="text-[var(--iw-semantic-status-warning)]">Ejemplo ilustrativo.</b> El precio de arranque es
            de muestra. Escribe el tuyo —el de tu zona, no el de una bodega— y cambia los pasos: la mezcla se
            recalcula sola.
          </p>
        ) : (
          <p className="flex-1 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
            Nada de lo que escribes se guarda ni se asocia a una cuenta: la mezcla sale del maestro de alimentos
            publicado y de los precios que indicas.
          </p>
        )}
        <button
          type="button"
          onClick={volverAlEjemplo}
          className="min-h-[var(--iw-size-touch-min)] rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-strong)] px-3 text-sm font-semibold text-[var(--iw-semantic-text-primary)] hover:bg-[var(--iw-semantic-bg-feature)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--iw-semantic-focus-ring)]"
        >
          Volver al ejemplo
        </button>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] xl:grid-cols-[minmax(0,1fr)_minmax(0,30rem)]">
        {/* `min-w-0` en las dos columnas: un `li` ancho de la lista de ingredientes empujaba la pista `auto`
            del grid y la pantalla de 360 px ganaba desplazamiento horizontal. */}
        <div className="min-w-0 space-y-4">
          <h2 className="font-display text-2xl font-bold text-[var(--iw-semantic-text-primary)]">Tus datos</h2>

          <Paso n={1} titulo="¿Qué crías?" ayuda="Cada animal tiene su mezcla y sus etapas.">
            <div className="flex flex-wrap gap-2">
              {FEEDING_SPECIES.map((especie) => (
                <Chip
                  key={especie}
                  seleccionado={borrador.especie === especie}
                  onClick={() => escribir({ especie }, true)}
                  icono={<IconoAnimal especie={especie} size={28} />}
                >
                  {SPECIES_LABELS[especie].plural}
                </Chip>
              ))}
            </div>
          </Paso>

          <Paso
            n={2}
            titulo="¿En qué etapa está?"
            ayuda={`Las etapas de ${SPECIES_LABELS[borrador.especie].plural.toLowerCase()} publicadas en el catálogo, con la ración que cada una suele pedir.`}
          >
            <div className="flex flex-wrap gap-2">
              {ETAPAS_DE(borrador.especie).map((s) => (
                <Chip
                  key={s.stageKey}
                  seleccionado={borrador.etapa === s.stageKey}
                  onClick={() => escribir({ etapa: s.stageKey }, true)}
                >
                  <span className="text-left">
                    {s.stageLabel}
                    <span className="block text-xs font-normal tabular-nums opacity-80">
                      {s.dailyIntakeMinG}–{s.dailyIntakeMaxG} g
                    </span>
                  </span>
                </Chip>
              ))}
            </div>
          </Paso>

          <Paso
            n={3}
            titulo="Alimentos y precios"
            ayuda="Marca lo que ya tienes o das; lo que falta lo completa el catálogo al menor costo."
          >
            <PasoAlimentos
              filas={filas}
              cargando={catalogoCargando}
              marcados={borrador.marcados.map((m) => m.id)}
              onAgregar={agregar}
              onAbrirLista={() => setModalAbierto(true)}
            />

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <CampoNumero
                label="¿Cuánto te cuesta el kilo comprado?"
                prefijo="$"
                step={100}
                min={1}
                max={100000}
                ejemplo={String(PRECIO_EJEMPLO)}
                value={borrador.precioComprado}
                onChange={(v) => escribir({ precioComprado: v }, false)}
                onCommit={confirmar}
                ayuda="El kilo de lo que compras, sin importar la presentación: saco, bulto, quintal o granel."
              />
              <CampoNumero
                label="¿Cuánto te sale el kilo de lo que crías?"
                prefijo="$"
                step={50}
                min={1}
                max={100000}
                ejemplo="400"
                value={borrador.precioProducido}
                onChange={(v) => escribir({ precioProducido: v }, false)}
                onCommit={confirmar}
                ayuda="Tu forraje, tu raíz, tu subproducto. Vacío, se valora como si hubiera que comprarlo."
              />
            </div>
          </Paso>

          <Paso n={4} titulo="¿Cuántos tienes?" ayuda="Solo multiplica: el número nunca sale de este navegador.">
            <CampoNumero
              label={`Cantidad de ${unidad.plural}`}
              sufijo={unidad.plural}
              step={5}
              min={1}
              max={100000}
              ejemplo="30"
              value={borrador.animales}
              onChange={(v) => escribir({ animales: v }, false)}
              onCommit={confirmar}
            />
          </Paso>

          <Paso n={5} titulo="Ración y tope de tu finca" ayuda="Opcional: se sale de lo que la etapa declara solo si tú lo dices.">
            <div className="grid gap-4 sm:grid-cols-2">
              <CampoNumero
                label="Ración por animal (g/día)"
                sufijo="g"
                step={5}
                min={1}
                max={5000}
                ejemplo={
                  etapaElegida ? String(Math.round((etapaElegida.dailyIntakeMinG + etapaElegida.dailyIntakeMaxG) / 2)) : "125"
                }
                value={borrador.gramos}
                onChange={(v) => escribir({ gramos: v }, false)}
                onCommit={confirmar}
                ayuda={
                  etapaElegida
                    ? `Ventana de la etapa: ${etapaElegida.dailyIntakeMinG}–${etapaElegida.dailyIntakeMaxG} g. Vacío, se usa el punto medio.`
                    : undefined
                }
              />
              <CampoNumero
                label="Máximo de tu finca en la mezcla (%)"
                sufijo="%"
                step={5}
                min={0}
                /* El tope de la etapa no es decorativo: por encima de él la ración deja de caber en el comedero.
                   El motor recorta igual si alguien escribe más, pero un `max` honesto evita prometer 60 %. */
                max={etapaElegida?.freshShareMaxPct ?? 100}
                ejemplo={etapaElegida?.freshShareMaxPct !== undefined ? String(etapaElegida.freshShareMaxPct) : undefined}
                value={borrador.fresco}
                onChange={(v) => escribir({ fresco: v }, false)}
                onCommit={confirmar}
                ayuda={
                  etapaElegida?.freshShareMaxPct !== undefined
                    ? `La etapa admite hasta ${etapaElegida.freshShareMaxPct} % de alimento fresco o de un paso. Vacío, se usa ese tope.`
                    : "Sin dato para esta etapa: escribe cuánto de la mezcla puede salir de lo que produces."
                }
              />
            </div>
          </Paso>
        </div>

        <div className="min-w-0 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto lg:pr-1">
          {error ? (
            <div className="mb-4 flex items-start gap-3 rounded-[var(--iw-radius-card)] border border-[var(--iw-semantic-status-danger)] bg-[var(--iw-semantic-bg-subtle)] p-4">
              <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-[var(--iw-semantic-status-danger)]" />
              <div>
                <p className="text-sm font-semibold text-[var(--iw-semantic-status-danger)]">No se pudo calcular</p>
                <p className="mt-1 text-sm text-[var(--iw-semantic-text-secondary)]">{error}</p>
              </div>
            </div>
          ) : null}

          {faltante ? (
            <PanelSinDato razon={faltante} />
          ) : (
            <PanelResultado
              datos={datos}
              cargando={cargando}
              etapaLabel={etapaElegida?.stageLabel ?? ""}
              unidad={unidad}
              animales={borrador.animales}
              precioComprado={borrador.precioComprado}
              precioProducido={borrador.precioProducido}
              onRemedio={aplicarRemedio}
              idDeMarca={idDeMarca}
              onPedirOpciones={pedirOpciones}
            />
          )}
        </div>
      </div>

      <MisAlimentosModal
        abierto={modalAbierto}
        onCerrar={() => setModalAbierto(false)}
        items={items}
        animales={borrador.animales}
        especie={borrador.especie}
        onKg={(id, kg) => setKilos((k) => ({ ...k, [id]: kg }))}
        onFrecuencia={marcarFrecuencia}
        onQuitar={quitar}
      />

      <div className="mt-6 rounded-[var(--iw-radius-card)] border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-subtle)] px-4 py-4 sm:px-5">
        <p className="text-sm font-semibold text-[var(--iw-semantic-text-primary)]">
          Lo que falta aquí es lo que hace la cuenta
        </p>
        <p className="mt-1 text-sm leading-relaxed text-[var(--iw-semantic-text-primary)]">
          Esta página es abierta: cualquiera calcula una mezcla. La tabla nutricional —proteína, energía, calcio y
          fósforo por ingrediente y de la ración completa, contra el rango de la etapa— y los precios reales de tu
          bodega están dentro de la cuenta, porque son datos de tu granja.
        </p>
        <ul className="mt-3 grid gap-2 text-sm text-[var(--iw-semantic-text-primary)] sm:grid-cols-2">
          <li>· Costo con los precios de tu bodega, no con un promedio que tú declaras.</li>
          <li>· Tabla nutricional por alimento y el contraste contra la etapa.</li>
          <li>· Conversión realmente medida en tus lotes (carne y huevo) escalada a esta ración.</li>
          <li>· Guardar el programa y seguir el consumo de la parvada.</li>
        </ul>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link
            href="/registro"
            className="inline-flex min-h-[var(--iw-size-touch-min)] items-center rounded-[var(--iw-radius-control)] bg-[var(--iw-semantic-action-primary)] px-4 text-sm font-bold text-[var(--iw-semantic-action-primary-text)] hover:bg-[var(--iw-semantic-action-primary-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--iw-semantic-focus-ring)]"
          >
            Crear mi granja gratis
          </Link>
          <Link
            href="/planes"
            className="inline-flex min-h-[var(--iw-size-touch-min)] items-center text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4"
          >
            Comparar planes
          </Link>
        </div>
      </div>
    </div>
  );
}
