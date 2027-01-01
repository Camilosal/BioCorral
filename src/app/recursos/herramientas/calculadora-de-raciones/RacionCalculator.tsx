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
import { SPECIES_LABELS, FEEDING_SPECIES, unidadDe, type FeedingSpecies } from "@/lib/species";
import { useCatalogoAlimentos, type FilaAlimento } from "@/lib/feeding/catalogo-alimentos-client";
import type { ResultadoRacionPublica } from "@/lib/feeding/public-ration";
import { CampoNumero, Chip, ENFOQUE, Paso } from "@/components/racion/Campo";
import { AlimentosEntrada, ID_BUSCADOR } from "@/components/racion/AlimentosEntrada";
import { AlimentosModal, type ItemAlimento } from "@/components/racion/AlimentosModal";
import { FranjaMetodo } from "@/components/racion/FranjaMetodo";
import { moneda } from "@/lib/numeros-es-co";
import { IconoAnimal } from "./iconos-animales";
import { PanelResultado, PanelSinDato } from "./PanelResultado";
import GuardarBorrador from "./GuardarBorrador";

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
  /** Tope del alimento FRESCO —el que trae agua—. Vacío = el que declara la etapa. No es lo mismo que `tope`. */
  fresco: number | null;
  /**
   * Tope de LO TUYO en la mezcla, criado o cosechado acá, seco o fresco. Vacío = sin tope propio. Va aparte de
   * `fresco` porque un maíz propio no es fresco y el tope de la etapa no debería limitar lo que tú produces.
   */
  tope: number | null;
  /** Lo que cuesta el kilo de lo que se compra, sin importar la presentación. */
  precioComprado: number | null;
  /** Lo que cuesta criar un kilo propio. Vacío = se valora como comprado. */
  precioProducido: number | null;
  /** Lo que el visitante tiene, produce o quiere usar: el resto del maestro no entra a la mezcla. */
  marcados: Marca[];
  /**
   * Origen declarado, en dos listas que se excluyen: `producidos` = lo crías, `comprados` = lo compras. Lo que no
   * está en ninguna lo deduce el motor (hoy, por categoría) y por eso la ventana muestra la deducción como si
   * estuviera seleccionada: se corrige sin tener que afirmar lo que ya es cierto.
   */
  producidos: string[];
  comprados: string[];
  /** Precio escrito por alimento (`IG-013 → 1900`): entra al objetivo del optimador, no solo a la etiqueta. */
  precios: Record<string, number>;
  /** Filas sacadas del plato desde las tarjetas («Quitar»): el motor las descarta antes de optimar. */
  excluidos: string[];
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
  tope: null,
  precioComprado: PRECIO_EJEMPLO,
  precioProducido: null,
  marcados: [],
  producidos: [],
  comprados: [],
  estacionales: [],
  precios: {},
  excluidos: [],
};

/** El precio dicho en prosa para la franja del pie: se leen los datos que confirmaron la mezcla, no los que se
 *  están digitando en este instante, para que la explicación no contradiga al número que está arriba. */
const kiloDe = (v: number | null, cuandoFalta: string) => (v === null ? cuandoFalta : `${moneda(v)} el kilo`);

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
  if (f.tope !== null) q.set("tope", String(f.tope));
  if (f.marcados.length > 0) q.set("disponibles", f.marcados.map((m) => m.id).join(","));
  if (f.estacionales.length > 0) q.set("estacionales", f.estacionales.join(","));
  if (f.producidos.length > 0) q.set("producidos", f.producidos.join(","));
  if (f.comprados.length > 0) q.set("comprados", f.comprados.join(","));
  // `$0` no se manda: el motor lee cero como «sin precio registrado», no como «gratis» (`PRECIO_MIN` en diet-query).
  const pares = Object.entries(f.precios).filter(([, v]) => v >= 1);
  if (pares.length > 0) q.set("precios", pares.map(([id, v]) => `${id}:${v}`).join(","));
  if (f.excluidos.length > 0) q.set("excluidos", f.excluidos.join(","));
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
  /** Bump al volver al ejemplo: fuerza el remontaje de los campos, que guardan su borrador escrito por dentro. */
  const [revision, setRevision] = useState(0);
  /** La ventana de alternativas, abierta por quien la pidió (ver `OpcionesPanel`). */
  const [opcionesAbiertas, setOpcionesAbiertas] = useState(false);
  /**
   * «Pedí las alternativas» es una intención del usuario, no un estado del dato: el panel se desmonta mientras
   * llega la consulta nueva, así que la orden tiene que vivir arriba y consumirse cuando la respuesta trae
   * variantes. Medido en producción: con la ventana abriéndose al ver los datos, aplicar una mezcla la devolvía
   * encima del plato recién elegido.
   */
  const pedidasPendientes = useRef(false);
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
        if (pedidasPendientes.current) {
          pedidasPendientes.current = false;
          if ((r.opciones?.length ?? 0) > 0) setOpcionesAbiertas(true);
        }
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

  /** Agregar abre «Mis alimentos»: el precio y la frecuencia se responden con la fila todavía fresca. */
  const agregar = (fila: FilaAlimento) => {
    if (borrador.marcados.some((m) => m.id === fila.id)) return;
    // Si la fila estaba quitada de la mezcla, volver a agregarla la devuelve: lo contrario sería una casilla
    // marcada que sigue sin entrar y nadie entendería por qué.
    escribir(
      {
        marcados: [...ultimo.current.marcados, { id: fila.id, nombre: fila.nombre, pendiente: fila.pendiente }],
        excluidos: ultimo.current.excluidos.filter((x) => x !== fila.id),
      },
      true,
    );
    setModalAbierto(true);
  };

  const quitar = (id: string) => {
    const precios = { ...ultimo.current.precios };
    delete precios[id];
    escribir(
      {
        marcados: ultimo.current.marcados.filter((m) => m.id !== id),
        estacionales: ultimo.current.estacionales.filter((x) => x !== id),
        excluidos: ultimo.current.excluidos.filter((x) => x !== id),
        // La marca de origen se va con la fila: sin ella el motor vuelve a deducir, que es lo que pasa con una
        // fila que ya no está en la lista. Dejarla escrita sería gobernar una fila que nadie ve.
        producidos: ultimo.current.producidos.filter((x) => x !== id),
        comprados: ultimo.current.comprados.filter((x) => x !== id),
        precios,
      },
      true,
    );
  };

  /** Precio escrito desde la tarjeta del alimento; `null` devuelve la fila al precio promedio declarado. */
  const fijarPrecio = (id: string, valor: number | null) => {
    const precios = { ...ultimo.current.precios };
    if (valor === null) delete precios[id];
    else precios[id] = valor;
    escribir({ precios }, true);
  };

  /** «Quitar» de la mezcla: la fila sigue en tu lista, pero el motor la descarta antes de optimar. */
  const quitarFila = (id: string) =>
    escribir({ excluidos: [...new Set([...ultimo.current.excluidos, id])] }, true);

  /** Devolver una fila quitada: sin este camino, la exclusión solo se deshacía re-agregando desde el buscador. */
  const devolverFila = (id: string) =>
    escribir({ excluidos: ultimo.current.excluidos.filter((x) => x !== id) }, true);
  const devolverTodas = () => escribir({ excluidos: [] }, true);

  /** Origen declarado desde «Mis alimentos»: las dos listas se excluyen, así que marcar uno desmarca el otro. */
  const marcarOrigen = (id: string, criado: boolean) => {
    const actual = ultimo.current;
    escribir(
      criado
        ? { producidos: [...new Set([...actual.producidos, id])], comprados: actual.comprados.filter((x) => x !== id) }
        : { comprados: [...new Set([...actual.comprados, id])], producidos: actual.producidos.filter((x) => x !== id) },
      true,
    );
  };

  /**
   * «Agregar otro alimento»: cierra la ventana y deja el cursor en el buscador del paso 3. La ventana administra
   * lo que ya está en la lista; agregar vive arriba, y sin este puente quien llegaba acá se quedaba sin cómo.
   */
  const agregarOtro = () => {
    setModalAbierto(false);
    document.getElementById(ID_BUSCADOR)?.focus();
  };

  /**
   * El nombre de cada fila quitada. Ya no está en el plato cuando la mezcla se recalcula, así que se busca en los
   * tres sitios que lo conocen: el catálogo cargado, la mezcla que lo mostraba y la lista agregada —esta última
   * manda, porque guarda el nombre que el visitante escribió aunque cambie de animal—.
   */
  const nombres = useMemo(() => {
    const m = new Map<string, string>();
    for (const f of filas) m.set(f.id, f.nombre);
    for (const l of datos?.mezcla ?? []) m.set(l.id, l.nombre);
    for (const s of borrador.marcados) m.set(s.id, s.nombre);
    return m;
  }, [filas, datos, borrador.marcados]);
  const quitados = useMemo(
    () => borrador.excluidos.map((id) => ({ id, nombre: nombres.get(id) ?? id })),
    [borrador.excluidos, nombres],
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
    pedidasPendientes.current = true;
    confirmar();
  };

  /**
   * «Usar esta mezcla»: la alternativa elegada pasa a ser la principal. No se le pide al motor que la vuelva a
   * sacar —se copian al formulario LAS MISMAS tres listas con las que se calculó (`aplicar`)—, así que la tarjeta
   * que se vio es la que queda en pantalla. `disponibles: null` es el maestro abierto, y ahí la lista propia se
   * vacía; `excluidos` reemplaza lo que había, porque el resolver también lo reemplazó.
   */
  const aplicarVariante = (id: string) => {
    const variante = datos?.opciones.find((o) => o.id === id);
    if (!variante?.mezcla) return;
    const { disponibles, estacionales, excluidos } = variante.aplicar;
    // Filtrar la lista actual conserva el nombre escrito por el visitante y su sello de fila pendiente. Los ids
    // siempre vienen de ahí: toda variante se resolvió sobre un subconjunto de lo marcado, o sobre nada.
    const marcados =
      disponibles === null ? [] : ultimo.current.marcados.filter((m) => disponibles.includes(m.id));
    escribir({ marcados, estacionales, excluidos }, true);
    trackAnalyticsEvent("public_racion_variante_aplicada", { id });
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
    setRevision((r) => r + 1);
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
        precioKg: borrador.precios[m.id] ?? null,
        aVeces: borrador.estacionales.includes(m.id),
        origen: borrador.producidos.includes(m.id) ? true
          : borrador.comprados.includes(m.id) ? false : null,
        // Lo que el catálogo afirma sin que nadie lo haya marcado: el motor deduce lo mismo, así que la ventana
        // muestra la deducción seleccionada y el productor solo toca lo que quiere corregir.
        origenSugerido: filas.find((f) => f.id === m.id)?.deLaFinca ?? false,
        gramosPorAnimal: datos ? gramosPorNombre.get(m.nombre) ?? null : null,
        pendiente: m.pendiente,
      })),
    [borrador.marcados, borrador.estacionales, borrador.producidos, borrador.comprados, borrador.precios, datos, filas, gramosPorNombre],
  );

  return (
    <div className="mt-6">
      {/* Una nota al margen, no un aviso en caja: el porqué completo de los números se lee en la franja del pie. */}
      <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1">
        <p className="min-w-0 flex-1 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
          {esEjemplo ? (
            <>
              <b className="text-[var(--iw-semantic-status-warning)]">Ejemplo ilustrativo.</b> Los precios de arranque
              son de muestra: escribe el tuyo —el de tu zona, no el de una bodega— y la mezcla sale con tus números.
            </>
          ) : (
            <>Estás calculando con lo que escribiste, no con el ejemplo.</>
          )}{" "}
          <b className="text-[var(--iw-semantic-text-primary)]">Nada se guarda ni se asocia a una granja:</b> para eso
          hace falta una cuenta, que es donde viven el inventario, los lotes y el historial.
        </p>
        <button
          type="button"
          onClick={volverAlEjemplo}
          className={`${ENFOQUE} inline-flex min-h-[var(--iw-size-touch-min)] shrink-0 items-center px-1 text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4`}
        >
          Volver al ejemplo
        </button>
      </div>

      {/* Dos columnas iguales: el resultado necesita el mismo aire que los pasos para que las tres tarjetas y las
          tarjetas de ingrediente quepan legibles. `key={revision}` —los campos guardan su borrador por dentro, así
          que «Volver al ejemplo» tiene que remontar la fila para que lo escrito desaparezca de la pantalla. */}
      <div key={revision} className="grid items-start gap-5 lg:grid-cols-2">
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
            ayuda="Marca lo que ya tienes o das y escríbele el precio en la lista; lo que falta lo completa el catálogo al menor costo."
          >
            <AlimentosEntrada
              filas={filas}
              cargando={catalogoCargando}
              marcados={borrador.marcados.map((m) => m.id)}
              precios={borrador.precios}
              onAgregar={agregar}
              onAbrirLista={() => setModalAbierto(true)}
              quitados={quitados}
              onDevolver={devolverFila}
              onDevolverTodos={devolverTodas}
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
                ayuda="Tu forraje, tu maíz, tu raíz, tu subproducto. Vacío, se valora como si hubiera que comprarlo."
              />
            </div>
          </Paso>

          <Paso n={4} titulo="¿Cuántos y cuánto comen?" ayuda="Los dos números del plato: cuánto come una y cuántas eres.">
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
            </div>
          </Paso>

          <Paso n={5} titulo="Topes de tu finca" ayuda="Opcional: se sale de lo que la etapa declara solo si tú lo dices.">
            <div className="grid gap-4 sm:grid-cols-2">
              <CampoNumero
                label="Máximo de lo tuyo en la mezcla (%)"
                sufijo="%"
                step={5}
                min={0}
                max={100}
                value={borrador.tope}
                onChange={(v) => escribir({ tope: v }, false)}
                onCommit={confirmar}
                ayuda={"Cuánto del peso puede salir de lo que tú crías —el forraje y también tu maíz, tu sorgo o un"
                  + " deshidratado tuyo—. Vacío, entra todo lo que convenga."}
              />
              <CampoNumero
                label="Máximo de alimento fresco (%)"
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
                    ? `La etapa admite hasta ${etapaElegida.freshShareMaxPct} % de alimento con agua —forraje, verdura,`
                      + " fruta—. Vacío, se usa ese tope."
                    : "Sin dato para esta etapa: escribe cuánto del plato puede ser alimento con agua."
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
            <>
              <PanelResultado
                datos={datos}
                cargando={cargando}
                etapaLabel={etapaElegida?.stageLabel ?? ""}
                unidad={unidad}
                animales={borrador.animales}
                precioProducido={confirmado.precioProducido}
                precios={confirmado.precios}
                onPrecio={fijarPrecio}
                onQuitarFila={quitarFila}
                onRemedio={aplicarRemedio}
                onPedirOpciones={pedirOpciones}
                onAplicarMezcla={aplicarVariante}
                opcionesAbiertas={opcionesAbiertas}
                onAbrirOpciones={() => setOpcionesAbiertas(true)}
                onCerrarOpciones={() => setOpcionesAbiertas(false)}
              />
              <GuardarBorrador consulta={consulta} />
            </>
          )}
        </div>
      </div>

      {/* Una sola franja a lo ancho, debajo de las dos columnas: la mezcla se mira arriba y el método se consulta
          abajo, sin toparse con cuatro párrafos entre el resultado y el botón de opciones. */}
      {datos ? (
        <FranjaMetodo
          tasacion={`con ${kiloDe(confirmado.precioComprado, "Sin dato")} de lo comprado y `
            + `${kiloDe(confirmado.precioProducido, "sin declarar")} de lo que crías`}
          gramos={Math.round(datos.consumoDiarioGTalCual)}
          secos={datos.materiaSecaDiaG === null ? null : Math.round(datos.materiaSecaDiaG)}
          supuestos={datos.supuestos}
          conteo={{
            delMaestro: datos.filasDelMaestro,
            consideradas: datos.filasConsideradas,
            especie: SPECIES_LABELS[datos.especie].plural.toLowerCase(),
          }}
        />
      ) : null}

      <AlimentosModal
        // Misma razón que la grilla: cada campo guarda su borrador escrito por dentro y «Volver al ejemplo»
        // tiene que borrar lo escrito, no solo el estado.
        key={revision}
        abierto={modalAbierto}
        onCerrar={() => setModalAbierto(false)}
        items={items}
        especie={borrador.especie}
        onPrecio={fijarPrecio}
        onFrecuencia={marcarFrecuencia}
        onOrigen={marcarOrigen}
        onQuitar={quitar}
        onAgregarOtro={agregarOtro}
      />

      {/* La invitación dicho en dos frases: qué usó esta página y qué usaría la tuya. Sin títulos crípticos ni
          términos de sistema, porque el lector ya tiene la mezcla en pantalla y decide con el bolsillo. */}
      <div className="mt-6 rounded-[var(--iw-radius-card)] border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-subtle)] px-4 py-4 sm:px-5">
        <h2 className="font-display text-lg font-bold text-[var(--iw-semantic-text-primary)]">
          ¿Y esto con tus números?
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-[var(--iw-semantic-text-primary)]">
          La mezcla que acabas de ver se calculó con el precio que tú escribiste y con las razas promedio del
          catálogo. Crea tu granja y la misma cuenta se hace con los sacos que compraste y los pesos de tus
          animales.
        </p>
        <ul className="mt-3 grid gap-2 text-sm leading-snug text-[var(--iw-semantic-text-primary)] sm:grid-cols-2">
          {[
            ["Cuánto te cuesta un kilo", "De huevo o de carne, con lo que comieron tus animales y lo que pagaste."],
            ["Lo que dice tu bodega", "El costo sale de tus sacos registrados, no de un promedio que tienes que estimar."],
            ["Por qué entró cada alimento", "Proteína, energía y calcio de cada ingrediente y de la mezcla completa, contra la etapa."],
            ["Se queda guardado", "El programa queda en el lote y el consumo de la parvada se sigue día a día."],
          ].map(([titulo, detalle]) => (
            <li key={titulo} className="flex gap-2">
              <span
                aria-hidden="true"
                className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--iw-color-terracotta)]"
              />
              <span className="min-w-0 flex-1">
                <b>{titulo}</b> — {detalle}
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex flex-wrap items-center gap-3">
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
