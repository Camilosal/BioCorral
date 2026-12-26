"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Plus, RefreshCw, Sprout } from "lucide-react";
import { HeroActionLink, HeroActionButton, HeroBanner } from "@/components/HeroBanner";
import { Badge, Button, Card, EmptyState, Input, Modal, Select, Table, Textarea } from "@/components/ui";
import { apiFetch } from "@/lib/fetch";
import { matchesTextQuery } from "@/lib/text";
import { normalizeSearch, type StandardFeedItem } from "@/lib/feeding/standard-feed-catalog";
import {
  CAMPOS_EDITABLES, CELDA_NUTRICIONAL, CLAVE_DE_FUENTE, LIMITE_TEXTO, OBLIGATORIAS, VOCABULARIOS,
  type CampoEditable,
} from "@/lib/feeding/feed-master-fields";
import { FEEDING_SPECIES } from "@/lib/species";

const MAESTRO_API = "/api/superadmin/maestro-alimentos";

/**
 * Fila tal como la devuelve `GET /api/superadmin/maestro-alimentos` (`filaPlataforma`): el contrato de granja
 * más lo que solo la curatoría necesita. Las cuatro columnas de enriquecimiento se re-declaren con su tipo
 * **almacenado** (`string | null`), no con el derivado que promete `StandardFeedItem`: la pantalla pinta lo
 * curado y pinta vacía lo que la granja ve inferido, y ese hueco es el trabajo que queda por hacer.
 */
export type MaestroItem = Omit<
  StandardFeedItem, "defaultCategory" | "defaultFeedType" | "description" | "imageUrl"
> & {
  defaultCategory: string | null;
  defaultFeedType: string | null;
  description: string | null;
  imageUrl: string | null;
  status: string;
  /** Token del candado optimista: viaja en `expectedUpdatedAt` en CADA `PATCH`. */
  updatedAt: string;
  targetSpeciesJson: readonly string[] | string | null;
  regionalNamesJson: readonly string[] | string | null;
};

/** Un cambio de `feed_master_edits` ya normalizado para pintar (tarea 8 expone `GET .../[ig]/historial`). */
export interface Cambio {
  campo: string;
  antes: string | null;
  despues: string | null;
  fecha: string | null;
  curator: string | null;
}

/** Medición que el diálogo de baja exige ANTES de dejar confirmar. */
interface Medicion {
  bodegas: number;
  granjas: number;
}

/** Cada celda vive en el estado como la cadena que pinta su input. `""` significa «celda vacía». */
type Celdas = Record<string, string>;

type FormaCelda = "numero" | "objeto" | "especies" | "lista" | "texto";

/**
 * Cómo se pinta y qué viaja por cada columna. `formaDe` y `textoDeCelda` son el par que mantiene el
 * round-trip: serializar con `textoDeCelda` y devolver con `valorDeEnvio` no puede inventar ni perder celdas,
 * porque si el texto inicial y el actual coinciden la clave **no viaja** (ruling D-20).
 */
function formaDe(campo: CampoEditable): FormaCelda {
  if ((CELDA_NUTRICIONAL as readonly string[]).includes(campo)) return "numero";
  if (campo === "fieldSources") return "objeto";
  if (campo === "targetSpeciesJson") return "especies";
  if (campo === "regionalNamesJson") return "lista";
  return "texto";
}

/** jsonb llega del driver como objeto **o** como la cadena cruda sembrada a mano: ambas son legibles. */
export function arregloDe(valor: unknown): string[] {
  let dato = valor;
  if (typeof dato === "string") {
    try {
      dato = JSON.parse(dato);
    } catch {
      return [];
    }
  }
  return Array.isArray(dato) ? dato.map((v) => String(v)) : [];
}

/** `field_sources` en objeto de citas; `{}` y `null` colapsan a «sin fuentes», igual que el guard. */
function objetoDe(valor: unknown): Record<string, string> {
  let dato = valor;
  if (typeof dato === "string") {
    try {
      dato = JSON.parse(dato);
    } catch {
      return {};
    }
  }
  if (!dato || typeof dato !== "object" || Array.isArray(dato)) return {};
  return Object.fromEntries(
    Object.entries(dato as Record<string, unknown>)
      .filter(([, v]) => typeof v === "string" && String(v).trim() !== "")
      .map(([k, v]) => [k, String(v)]),
  );
}

/**
 * Dos decimales en la pantalla porque dos decimales guarda el guard (ruling D-15): `parseOptionalPercent`
 * devuelve `n.toFixed(2)`, así que pintar `86.3` cuando la columna dice `86.30` invitaría a creer que el
 * número se puede reescribir más fino.
 */
export function textoDeCelda(campo: CampoEditable, valor: unknown): string {
  const forma = formaDe(campo);
  if (forma === "numero") {
    if (valor === null || valor === undefined || valor === "") return "";
    const n = Number(valor);
    return Number.isFinite(n) ? n.toFixed(2) : String(valor);
  }
  if (forma === "objeto") {
    const fuentes = objetoDe(valor);
    const claves = Object.keys(fuentes);
    // Claves ordenadas: la comparación de «tocada» es textual y el orden de jsonb no está garantizado.
    return claves.length === 0 ? "" : JSON.stringify(fuentes, claves.sort());
  }
  if (forma === "especies") {
    const lista = arregloDe(valor);
    return lista.length === 0 ? "" : JSON.stringify(lista);
  }
  if (forma === "lista") {
    const lista = arregloDe(valor);
    return lista.length === 0 ? "" : lista.join(", ");
  }
  if (valor === null || valor === undefined) return "";
  return valor instanceof Date ? valor.toISOString().slice(0, 10) : String(valor);
}

/**
 * El cuerpo del `PATCH`: SOLO las celdas tocadas, y con `null` explícito cuando el curador la vació.
 *
 * Dos decisiones del contrato, ambas medidas contra la ruta:
 * - la clave ausente significa «no tocada» y la celda curada sobrevive; borrar una celda exige mandar `null`,
 *   así que `""` se traduce acá y nunca se omite la clave (ruling D-20);
 * - se recorre `CAMPOS_EDITABLES` y no el payload: si mañana la whitelist crece, la pantalla manda la nueva
 *   columna apenas la pinte, pero un campo que la pantalla no controla no entra al envío por accidente.
 */
export function construirPatch(inicial: Celdas, actual: Celdas): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  for (const campo of CAMPOS_EDITABLES) {
    if (!(campo in actual)) continue;
    const antes = inicial[campo] ?? "";
    const ahora = actual[campo] ?? "";
    if (ahora === antes) continue;
    patch[campo] = valorDeEnvio(campo, ahora);
  }
  return patch;
}

/** Cadena del input → valor almacenable. `""` es `null` EXPLÍCITO, no clave ausente. */
export function valorDeEnvio(campo: CampoEditable, texto: string): unknown {
  const recortado = texto.trim();
  if (recortado === "") return null;
  // Tolerancia a la coma solo acá, en la capa de pantalla: ampliar la gramática de `ration.ts` ampliaría la de
  // los cálculos de ración que otras pruebas fijan.
  const forma = formaDe(campo);
  if (forma === "numero") return recortado.replace(/,/g, ".");
  if (forma === "lista") {
    // El input pinta `lista.join(", ")`, así que el viaje de vuelta tiene que ser el ARREGLO JSON que exige
    // `FORMA_JSON.regionalNamesJson = "arreglo"`. Mandar la cadena pelada hacía `JSON.parse("Maíz amarillo,
    // Purina")` en el guard → «No es JSON válido.» → 400 en toda edición de una de las filas con nombres
    // regionales curados, mientras vaciarla (`""` → `null`) sí pasaba: la pantalla ofrecía destruir y no
    // ofrecer corregir. La tolerancia a la coma vive acá, en la capa de pantalla, nunca en el guard.
    const nombres = recortado.split(",").map((s) => s.trim()).filter(Boolean);
    // Solo-comas (`", ,"`) no es un arreglo vacío disfrazado: es un formato inválido, y mandarlo como `null`
    // borraría los nombres curados por un tecleo a medias. El guard ya rechaza esa forma con nombre propio.
    if (nombres.length === 0) return recortado;
    return JSON.stringify(nombres);
  }
  return recortado;
}

/**
 * Token del candado que viaja en el envío N de la ficha. Una sola fuente para el componente (su `fetch`, con
 * `tokenActual`) y para la prueba conductual (el reintento, con la fila re-leída): sin `vigente` no hay
 * token nuevo — el reintento sale con el de la foto original y la ruta vuelve a responder 409, que es el
 * defecto de origen de I1. El fetch de la ficha queda anclado a la expresión literal (`bodyDeReintento(...)`)
 * y esta función es la que la conductual ejecuta; las dos líneas del re-baseo se cubren así por el mismo
 * camino.
 */
export function tokenParaEnvio(vigente: MaestroItem | null, tokenVigente: string): string {
  return vigente ? vigente.updatedAt : tokenVigente;
}

/** Envío N-ésimo de la ficha: la patch recalculada contra el baseline de apertura y el token vivo. */
export function bodyDeReintento(
  iniciales: Celdas,
  celdas: Celdas,
  vigente: MaestroItem | null,
  tokenVigente: string,
): string {
  return bodyDePatch(construirPatch(iniciales, celdas), tokenParaEnvio(vigente, tokenVigente));
}

/**
 * Baseline del formulario. `item = null` es el alta: todo parte vacío y viaja lo que el curador escriba.
 *
 * En el alta, los tres desplegables que la ruta fija por su cuenta arrancan pintando ese default EFECTIVO
 * y no un hueco: `status` nace `published` y `rowRole` nace `alimento` porque el `POST` los pisa
 * explícitamente, y `sanitaryStatus` nace `CONDICIONAL` por el default de la columna. Dejarlos vacíos hacía
 * que la ficha anunciara «asignado por el sistema» solo para el `id` mientras la historia se firmaba con un
 * valor que nadie eligió ni vio.
 */
const DEFAULTS_DE_ALTA: Partial<Record<CampoEditable, string>> = {
  sanitaryStatus: "CONDICIONAL", rowRole: "alimento", status: "published",
};

export function celdasIniciales(item: Partial<Record<CampoEditable, unknown>> | null): Celdas {
  const celdas: Celdas = {};
  for (const campo of CAMPOS_EDITABLES) {
    celdas[campo] = item && campo in item ? textoDeCelda(campo, item[campo]) : (DEFAULTS_DE_ALTA[campo] ?? "");
  }
  return celdas;
}

/** Agrupación por `base_label`, la misma clave con la que A unificó «Batata» y «Batata / camote». */
export interface Grupo {
  clave: string;
  etiqueta: string;
  filas: MaestroItem[];
}

/**
 * Se agrupa acá y NO con `groupFeedsByBase` ni `deriveFeedGroups`: la primera agrupa filas de **bodega** contra
 * el catálogo y descarta las no seleccionables (`feed-catalog-grouping.ts:191-196`), y la segunda agrupa por
 * `group`. Una pantalla de curación tiene que ver las filas `condicion` y `referencia` para poder editarlas.
 */
function agruparPorBase(items: readonly MaestroItem[]): Grupo[] {
  const mapa = new Map<string, Grupo>();
  for (const item of items) {
    const cruda = item.baseLabel?.trim() || item.name;
    const clave = normalizeSearch(cruda);
    const previo = mapa.get(clave);
    if (previo) {
      previo.filas.push(item);
    } else {
      mapa.set(clave, { clave, etiqueta: cruda, filas: [item] });
    }
  }
  return Array.from(mapa.values()).sort((a, b) => a.etiqueta.localeCompare(b.etiqueta, "es"));
}

/** Cuántas de las diez celdas nutricionales tiene curadas la fila: el conteo que guía al curador. */
function celdasCuradas(item: MaestroItem): number {
  return CELDA_NUTRICIONAL.filter((c) => {
    const valor = (item as unknown as Record<string, unknown>)[c];
    return valor !== null && valor !== undefined && String(valor).trim() !== "";
  }).length;
}

/** Filtros de la tabla: los tres controles del `Card` de cabecera, como datos y no como closures. */
export interface FiltrosMaestro {
  grupoFiltro: string;
  cicloFiltro: string;
  busqueda: string;
}

/**
 * Predicado de filtrado, puro y exportado: el revisor sustituyó el filtro por `() => true` y la suite quedó
 * verde, así que el requisito estaba implementado sin ancla. Vivir acá —y no dentro del `useMemo`— es lo que
 * permite fijar los tres controles conductualmente sin renderizar nada.
 */
export function pasaFiltro(item: MaestroItem, grupoClave: string, filtros: FiltrosMaestro): boolean {
  const { grupoFiltro, cicloFiltro, busqueda } = filtros;
  return (grupoFiltro === "all" || grupoClave === grupoFiltro)
    && (cicloFiltro === "all" || item.status === cicloFiltro)
    && matchesTextQuery(busqueda, [item.id, item.name, item.group, item.baseLabel ?? "", item.status]);
}

/** Filas de un grupo tras los tres controles. `gruposVisibles` solo llama acá; una quinta condición nace anclable. */
export function filasDelGrupo(grupo: Grupo, filtros: FiltrosMaestro): MaestroItem[] {
  return grupo.filas.filter((item) => pasaFiltro(item, grupo.clave, filtros));
}

/** Etiqueta humana de cada columna curable. Obligatoria por tipo: una columna nueva no se queda sin nombre. */
const ETIQUETAS: Record<CampoEditable, string> = {
  dryMatterPct: "Materia seca", crudeProteinDmPct: "Proteína cruda", energyKcalKgDm: "Energía metabolizable",
  calciumDmPct: "Calcio", availablePhosphorusDmPct: "Fósforo disponible", totalPhosphorusDmPct: "Fósforo total",
  lysineDigDmPct: "Lisina digestible", metCysDigDmPct: "Metionina + cistina", fatDmPct: "Grasa",
  crudeFiberDmPct: "Fibra cruda",
  publishedRange: "Rango publicado", fieldVerdict: "Veredicto de campo", fieldSources: "Fuentes por campo",
  compositionReviewedAt: "Fecha de consulta", evidenceQuality: "Calidad de evidencia",
  sourceUrl: "URL de la fuente", compositionNotes: "Notas de composición", preparation: "Preparación",
  risks: "Riesgos", stateNote: "Nota del estado", sanitaryStatus: "Estado sanitario",
  defaultCategory: "Categoría curada", defaultFeedType: "Tipo curado",
  targetSpeciesJson: "Especies objetivo", regionalNamesJson: "Nombres regionales",
  description: "Descripción", imageUrl: "Imagen", baseLabel: "Alimento padre (Base)",
  fraction: "Fracción", state: "Estado", rowRole: "Rol de la fila", group: "Grupo", name: "Nombre",
  botanicalName: "Nombre botánico", origin: "Origen", status: "Ciclo de vida",
};

/** Los tres estados que no son una lista de cambios dicen cosas distintas; no se fusionan. */
const MENSAJE_HISTORIAL: Record<"cargando" | "vacio" | "fallo", string> = {
  cargando: "Consultando la historia de la fila…",
  vacio: "Sin cambios registrados.",
  fallo: "Aún no se puede leer el historial de esta fila.",
};

/** Texto libre largo: `<textarea>` en vez de un input de una línea. */
const TEXTOS_LARGOS = new Set<CampoEditable>([
  "compositionNotes", "preparation", "risks", "stateNote", "description", "publishedRange",
]);

const SECCIONES: Array<{ titulo: string; ayuda: string; campos: CampoEditable[] }> = [
  {
    titulo: "Identificación y agrupación",
    ayuda: "«Base» es la clave que agrupa las presentaciones del mismo alimento en el catálogo de la granja.",
    campos: ["name", "group", "baseLabel", "botanicalName", "origin", "fraction", "state", "rowRole"],
  },
  {
    titulo: "Clasificación y sanidad",
    ayuda: "Si la columna guarda un valor legacy, la ruta lo rechaza con 400 nombrándola: se corrige acá mismo.",
    campos: ["sanitaryStatus", "defaultCategory", "defaultFeedType", "status"],
  },
  {
    titulo: "Procedencia y Enriquecimiento",
    ayuda: "Vaciar un campo curado lo deja sin curar: la granja vuelve a ver el valor derivado por el catálogo.",
    campos: ["fieldVerdict", "evidenceQuality", "publishedRange", "regionalNamesJson", "description",
      "preparation", "risks", "compositionNotes", "stateNote", "imageUrl"],
  },
];

/**
 * Tabla de curación del maestro global de alimentos (plataforma). Habla con
 * `/api/superadmin/maestro-alimentos` por `apiFetch`: el servidor no baja datos. El error de validación es
 * estado de campo — el repo no tiene primitiva de toast y un 400 que nombra la celda es más útil que una
 * banda que desaparece.
 */
export default function MaestroAlimentosTable() {
  const [items, setItems] = useState<MaestroItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [forbiddenMessage, setForbiddenMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [grupoFiltro, setGrupoFiltro] = useState("all");
  const [cicloFiltro, setCicloFiltro] = useState<"all" | "published" | "retirada">("all");
  const [editando, setEditando] = useState<MaestroItem | null>(null);
  const [altaAbierta, setAltaAbierta] = useState(false);
  const [baja, setBaja] = useState<MaestroItem | null>(null);

  // Secuencia de listados: solo la última carga puede escribir estado (misma disciplina que conceptos-maestros).
  const requestSeq = useRef(0);

  /**
   * El `GET` de plataforma, en una sola implementación: lo consumen el listado y el choque de 409. Escribió
   * `null` cuando la llamada no se completó (conexión), para que el llamador distinga «no hay datos» de
   * «no se pudo preguntar».
   */
  const leerLista = useCallback(async (): Promise<{
    items: MaestroItem[]; estado: "ok" | "error" | "denegado"; error?: string;
  } | null> => {
    try {
      const res = await apiFetch(MAESTRO_API, { cache: "no-store" });
      const json = await res.json().catch(() => null);
      if (res.status === 401 || res.status === 403) {
        return { items: [], estado: "denegado", error: json?.error };
      }
      if (!res.ok) return { items: [], estado: "error", error: json?.error };
      return { items: Array.isArray(json?.items) ? (json.items as MaestroItem[]) : [], estado: "ok" };
    } catch {
      return null;
    }
  }, []);

  const cargar = useCallback(async () => {
    const seq = ++requestSeq.current;
    setLoading(true);
    setForbiddenMessage(null);
    const listado = await leerLista();
    if (seq !== requestSeq.current) return;
    if (listado === null) {
      setActionError("Error de conexión al consultar el maestro de alimentos");
    } else if (listado.estado === "denegado") {
      setForbiddenMessage(listado.error || "No autorizado para curar el maestro de alimentos.");
    } else if (listado.estado === "error") {
      setActionError(listado.error || "Error cargando el maestro de alimentos");
    } else {
      setItems(listado.items);
    }
    if (seq === requestSeq.current) setLoading(false);
  }, [leerLista]);

  /**
   * Choque de 409: el body de la ruta trae solo `actualizadoEn`, así que el valor vigente hay que pedirlo.
   * Se re-carga la lista —la tabla también queda al día— y se devuelve la fila nueva a la ficha, que pinta
   * «intentado vs vigente» con ella. Sin esta lectura el panel diría «algo cambió» sin decir qué.
   */
  const refrescarFila = useCallback(async (ig: string): Promise<MaestroItem | null> => {
    const listado = await leerLista();
    if (listado?.estado === "ok") setItems(listado.items);
    return listado?.items.find((i) => i.id === ig) ?? null;
  }, [leerLista]);

  // Microtarea y no un `setState` síncrono en el efecto: `react-hooks/set-state-in-effect` lo rechaza.
  useEffect(() => {
    void Promise.resolve().then(cargar);
  }, [cargar]);

  const grupos = useMemo(() => agruparPorBase(items), [items]);

  const gruposVisibles = useMemo(() => {
    return grupos
      .map((grupo) => ({ ...grupo, filas: filasDelGrupo(grupo, { grupoFiltro, cicloFiltro, busqueda }) }))
      .filter((grupo) => grupo.filas.length > 0);
  }, [grupos, grupoFiltro, cicloFiltro, busqueda]);

  const filasVisibles = useMemo(
    () => gruposVisibles.reduce((total, grupo) => total + grupo.filas.length, 0),
    [gruposVisibles],
  );

  // Tras guardar o retirar, la tabla y el modal tienen que compartir el `updatedAt` nuevo: si no, el siguiente
  // envío llega con token viejo y es 409 por construcción. Cambiar `editando` remonta la ficha (la `key`
  // incluye el token), que vuelve a serializar sus celdas desde la fila recién escrita.
  const alGuardar = useCallback(async (item: MaestroItem, mensaje: string) => {
    setNotice(mensaje);
    setEditando((previo) => (previo && previo.id === item.id ? item : previo));
    await cargar();
  }, [cargar]);

  /**
   * Reactivar es curación y no necesita medición: no rompe ningún vínculo, los devuelve. La baja sí
   * (`DialogoBaja`), porque retirar le quita un alimento a las bodegas que lo tienen ligado.
   */
  const reactivar = useCallback(async (item: MaestroItem) => {
    setActionError("");
    setNotice("");
    // `expectedUpdatedAt` viaja SIEMPRE, también en los cambios de ciclo: sin token la ruta hace
    // last-writer-wins sobre una fila que otro curador pudo mover.
    const res = await apiFetch(`${MAESTRO_API}/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ patch: { status: "published" }, expectedUpdatedAt: item.updatedAt }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      setActionError(mensajeDeError(res.status, json));
      return;
    }
    setNotice(`${item.id} reactivada: vuelve al catálogo de las granjas.`);
    await cargar();
  }, [cargar]);

  if (forbiddenMessage) {
    return (
      <div className="space-y-6">
        <HeroBanner
          theme="guia"
          icon={<Sprout className="h-4 w-4 text-amber-200" aria-hidden="true" />}
          title="Curaduría del maestro de alimentos"
          metadata={`${items.length} filas · ${grupos.length} grupos`}
        />
        <div role="alert" className="rounded-2xl border-2 border-red-200 bg-red-50 p-6 text-red-900">
          <h2 className="mb-2 text-lg font-bold">Acceso Restringido</h2>
          <p className="text-sm">{forbiddenMessage}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <HeroBanner
        theme="guia"
        icon={<Sprout className="h-4 w-4 text-amber-200" aria-hidden="true" />}
        title="Curaduría del maestro de alimentos"
        // El conteo se MIDE sobre la lista que devolvió la ruta, no se escribe en el componente: fue uno de
        // los defectos que el sub-proyecto A dejó atrás (números de catálogo quemados en el JSX).
        metadata={loading ? "Cargando el maestro…" : `${items.length} filas · ${grupos.length} grupos`}
        description="Lo que se cura acá es el maestro compartido: alimenta el catálogo de todas las granjas y de todos los formuladores. Una celda vacía significa «sin curar»: la granja ve lo que el catálogo deriva."
        actions={
          <>
            <HeroActionLink href="/configuracion" tone="glass">
              <ArrowLeft className="h-4 w-4" />
              <span>Volver a Configuración</span>
            </HeroActionLink>
            <HeroActionButton tone="glass" onClick={() => void cargar()} disabled={loading}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              <span>Actualizar</span>
            </HeroActionButton>
            <HeroActionButton tone="solid" onClick={() => setAltaAbierta(true)}>
              <Plus className="h-4 w-4" />
              <span>Nueva fila</span>
            </HeroActionButton>
          </>
        }
      />

      {notice && (
        <p role="status" className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900">
          {notice}
        </p>
      )}
      {actionError && (
        <p role="alert" className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-semibold text-red-900">
          {actionError}
        </p>
      )}

      <Card>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <Input
            label="Buscar"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Ej. IG-014, maíz, batata, forraje…"
          />
          <Select label="Grupo (Base)" value={grupoFiltro} onChange={(e) => setGrupoFiltro(e.target.value)}>
            <option value="all">Todos los grupos ({grupos.length})</option>
            {grupos.map((grupo) => (
              <option key={grupo.clave} value={grupo.clave}>
                {grupo.etiqueta} ({grupo.filas.length})
              </option>
            ))}
          </Select>
          <Select
            label="Ciclo de vida"
            value={cicloFiltro}
            onChange={(e) => setCicloFiltro(e.target.value as "all" | "published" | "retirada")}
          >
            <option value="all">Publicadas y retiradas</option>
            <option value="published">Solo publicadas</option>
            <option value="retirada">Solo retiradas</option>
          </Select>
        </div>
      </Card>

      {loading ? (
        <p className="py-8 text-center text-xs text-[var(--iw-semantic-text-secondary)]">
          Cargando el maestro de alimentos…
        </p>
      ) : filasVisibles === 0 ? (
        <EmptyState icon="folder" message="Ninguna fila del maestro coincide con los filtros." />
      ) : (
        gruposVisibles.map((grupo) => (
          <details key={grupo.clave} open className="group rounded-2xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-3">
            <summary className="flex cursor-pointer flex-wrap items-center gap-2 px-1 py-1 text-sm font-semibold text-[var(--iw-semantic-text-primary)]">
              {grupo.etiqueta}
              <Badge color="gray">{grupo.filas.length} filas</Badge>
              <span className="text-xs font-normal text-[var(--iw-semantic-text-secondary)]">
                agrupado por «{normalizeSearch(grupo.etiqueta)}»
              </span>
            </summary>
            <div className="mt-3">
              <Table headers={["IG", "Nombre", "Rol", "Sanidad", "Celdas curadas", "Ciclo", "Acciones"]}>
                {grupo.filas.map((item) => (
                  <tr key={item.id} className="hover:bg-[var(--iw-semantic-bg-subtle)]">
                    <td className="px-4 py-3">
                      <span className="font-mono text-xs font-semibold text-[var(--iw-semantic-action-primary)]">
                        {item.id}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm font-medium text-[var(--iw-semantic-text-primary)]">
                      <div>{item.name}</div>
                      <div className="mt-0.5 text-[11px] font-normal text-[var(--iw-semantic-text-secondary)]">
                        {item.group}
                        {item.fraction ? ` · ${item.fraction}` : ""}
                        {item.state ? ` · ${item.state}` : ""}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <Badge color={item.rowRole === "alimento" ? "green" : "gray"}>{item.rowRole}</Badge>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <Badge color={item.sanitaryStatus === "NO USAR" ? "red"
                        : item.sanitaryStatus === "RESTRINGIDO" ? "yellow" : "success"}>
                        {item.sanitaryStatus}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-xs tabular-nums text-[var(--iw-semantic-text-secondary)]">
                      {celdasCuradas(item)} / {CELDA_NUTRICIONAL.length}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <Badge color={item.status === "published" ? "success" : "neutral"}>
                        {item.status === "published" ? "Publicada" : "Retirada"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button type="button" variant="ghost" aria-label={`Editar ${item.id}`}
                          onClick={() => setEditando(item)}>
                          Editar
                        </Button>
                        {item.status === "published" ? (
                          <Button type="button" variant="ghost" aria-label={`Dar de baja ${item.id}`}
                            onClick={() => setBaja(item)}>
                            {/* Nunca «Eliminar»: la fila se retira, `feed_inventory` la sigue referenciando. */}
                            Baja lógica
                          </Button>
                        ) : (
                          <Button type="button" variant="ghost" aria-label={`Reactivar ${item.id}`}
                            onClick={() => void reactivar(item)}>
                            Reactivar
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </Table>
            </div>
          </details>
        ))
      )}

      {!loading && (
        <p className="text-xs text-[var(--iw-semantic-text-secondary)]">
          Mostrando <strong>{filasVisibles}</strong> de {items.length} filas del maestro, en{" "}
          {gruposVisibles.length} de {grupos.length} grupos. La baja lógica no borra: la fila sigue
          referenciable y su historia queda.
        </p>
      )}

      {(editando || altaAbierta) && (
        <FilaMaestroForm
          key={editando ? `${editando.id}@${editando.updatedAt}` : "alta"}
          item={editando}
          onClose={() => {
            setEditando(null);
            setAltaAbierta(false);
          }}
          onSaved={alGuardar}
          onConflicto={refrescarFila}
          onCreada={(item) => {
            setAltaAbierta(false);
            setNotice(`Fila creada como ${item.id} en el maestro.`);
            void cargar();
          }}
          onError={setActionError}
        />
      )}

      {baja && (
        <DialogoBaja
          item={baja}
          onCerrar={() => setBaja(null)}
          onRetirada={(item) => {
            setBaja(null);
            setNotice(`${item.id} retirada del catálogo de las granjas; sigue visible acá para reactivarla.`);
            void cargar();
          }}
          onError={setActionError}
        />
      )}
    </div>
  );
}

function mensajeDeError(status: number, json: { error?: string; actualizadoEn?: string } | null): string {
  if (status === 409) {
    return `Otro curador cambió la fila${json?.actualizadoEn ? ` (último cambio: ${json.actualizadoEn})` : ""}. `
      + "Recargue la fila antes de volver a guardar.";
  }
  return json?.error || "No se pudo guardar la fila del maestro.";
}

/**
 * Un cambio de `feed_master_edits`, en la forma que produce la plataforma. Medido, no asumido: el `PATCH`
 * inserta con los nombres drizzle (`columnName`, `valueBefore`, `valueAfter`, `editedBy`, `sourceCited`,
 * `createdAt` — `[ig]/route.ts:146-155`) y así sale de la tabla; una lectura cruda por SQL daría
 * snake_case. Se fija SOLO esa forma (el plan prohíbe la tolerancia sin ancla): si la tarea 8 expusiera
 * `column_name`/`value_before`, la ficha pintaría `(campo): vacío → vacío` sin curator ni fecha y la prueba
 * conductual lo denuncia en vez de tragarlo en silencio. Contrato para la tarea 8:
 * `GET .../[ig]/historial` debe responder exactamente estos nombres camel.
 */
export function normalizarCambio(bruto: Record<string, unknown>): Cambio {
  const texto = (clave: string) => {
    const valor = bruto[clave];
    return valor !== null && valor !== undefined && String(valor).trim() !== "" ? String(valor) : null;
  };
  return {
    campo: texto("columnName") ?? "(campo)",
    antes: texto("valueBefore"),
    despues: texto("valueAfter"),
    fecha: texto("createdAt"),
    curator: texto("curator") ?? texto("editedBy"),
  };
}

/** Punto único de construcción del body del `PATCH`, incluido el token del candado optimista. */
export function bodyDePatch(patch: Record<string, unknown>, esperadoToken: string): string {
  return JSON.stringify({ patch, expectedUpdatedAt: esperadoToken });
}

/**
 * Anclas de fuente de la recuperación del 409. No son literales sueltos buscados en todo el archivo — un
 * ancla que solo busca la cadena pasa con la línea enterrada en un IIFE o re-asignada a una constante local
 * (`const tokenActual = item.updatedAt`) y eso es exactamente el defecto de I1. Cada ancla se extrae de la
 * ventana real del `fetch` (desde su `method: "PATCH"` hasta el cierre del objeto de opciones) y se ejecuta
 * contra la semántica por la misma ruta: `bodyDeReintento`/`tokenParaEnvio` son lo que la prueba conductual
 * calcula y manda, y el reintento sale del estado propio re-basado, no de la prop.
 */
export const ANCLAS_RECUPERACION_409 = [
  "body: bodyDeReintento(iniciales, celdas, null, tokenActual)",
  "if (vigente) setTokenActual(vigente.updatedAt);",
] as const;

/**
 * Ficha de alta/edición de una fila del maestro. Diez celdas nutricionales con su cita al lado, más la URL y
 * la fecha de consulta, porque la regla del guard es por columna: `Sin fuente no se guarda`.
 */
function FilaMaestroForm({
  item,
  onClose,
  onSaved,
  onConflicto,
  onCreada,
  onError,
}: {
  item: MaestroItem | null;
  onClose: () => void;
  onSaved: (item: MaestroItem, mensaje: string) => void | Promise<void>;
  /** El 409 no trae los valores vigentes: hay que volver a preguntar al `GET` de plataforma. */
  onConflicto: (ig: string) => Promise<MaestroItem | null>;
  onCreada: (item: MaestroItem) => void;
  onError: (mensaje: string) => void;
}) {
  const esAlta = item === null;
  // `iniciales` es la foto de la fila al abrir la ficha: «tocada» se decide contra ella, no contra el
  // payload crudo, para que un número pintado con sus dos decimales no cuente como edición.
  const [iniciales] = useState<Celdas>(() =>
    celdasIniciales(item as Partial<Record<CampoEditable, unknown>> | null));
  const [celdas, setCeldas] = useState<Celdas>(() => ({ ...iniciales }));
  // El token del candado vive en estado PROPIO de la ficha y no se lee de la prop en cada envío (la decisión y
  // su porqué, en el comentario del 409 abajo): tras un choque se re-basa con la fila re-leída sin tocar
  // `editando`, o sea sin remontar el modal — la `key` incluye el token y una remount barrería lo escrito.
  const [tokenActual, setTokenActual] = useState<string>(item?.updatedAt ?? "");
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [conflicto, setConflicto] = useState<{
    esperado: string; actualizadoEn: string | null; vigente: MaestroItem | null; tocadas: CampoEditable[];
  } | null>(null);
  const [guardando, setGuardando] = useState(false);
  // Un input `type="number"` con texto inválido (coma en un navegador que no la acepta) devuelve `value ===
  // ""`, y el guard lee `""` como «vaciar la celda»: mientras el campo esté inválido no se guarda.
  const [invalidos, setInvalidos] = useState<Record<string, boolean>>({});
  // Los cuatro estados son distintos a propósito: «sin cambios» y «todavía no se puede leer» no pueden
  // decirse lo mismo, y la ruta `/historial` nace en la tarea 8.
  const [historial, setHistorial] = useState<{ estado: "cargando" | "vacio" | "lista" | "fallo"; cambios: Cambio[] }>(
    { estado: "cargando", cambios: [] });
  const historialSeq = useRef(0);

  useEffect(() => {
    if (esAlta) return;
    const seq = ++historialSeq.current;
    const id = item.id;
    void Promise.resolve().then(async () => {
      try {
        const res = await apiFetch(`${MAESTRO_API}/${id}/historial`, { cache: "no-store" });
        const json = await res.json().catch(() => null);
        if (seq !== historialSeq.current) return;
        if (!res.ok || !Array.isArray(json?.cambios)) {
          setHistorial({ estado: "fallo", cambios: [] });
          return;
        }
        const cambios = (json.cambios as Record<string, unknown>[]).map(normalizarCambio);
        setHistorial({ estado: cambios.length === 0 ? "vacio" : "lista", cambios });
      } catch {
        if (seq === historialSeq.current) setHistorial({ estado: "fallo", cambios: [] });
      }
    });
  }, [esAlta, item]);

  const cambiar = (campo: CampoEditable, valor: string) => {
    setConflicto(null);
    setErrores((previos) => (previos[campo] ? { ...previos, [campo]: "" } : previos));
    setCeldas((previas) => ({ ...previas, [campo]: valor }));
  };

  /** `field_sources[clave]` de una celda, leído del JSON que comparte la misma columna. */
  const citaDe = (campo: (typeof CELDA_NUTRICIONAL)[number]): string =>
    objetoDe(celdas.fieldSources)[CLAVE_DE_FUENTE[campo]] ?? "";

  const cambiarCita = (campo: (typeof CELDA_NUTRICIONAL)[number], valor: string) => {
    const fuentes = objetoDe(celdas.fieldSources);
    if (valor.trim() === "") delete fuentes[CLAVE_DE_FUENTE[campo]];
    else fuentes[CLAVE_DE_FUENTE[campo]] = valor;
    const claves = Object.keys(fuentes);
    cambiar("fieldSources", claves.length === 0 ? "" : JSON.stringify(fuentes, claves.sort()));
  };

  const tocadas = useMemo(() => Object.keys(construirPatch(iniciales, celdas)), [iniciales, celdas]);
  // La fila como la ve la BD ahora mismo, lista para serializar celda por celda en el panel de 409.
  const vigenteCurada = conflicto?.vigente
    ? (conflicto.vigente as Partial<Record<CampoEditable, unknown>>)
    : null;
  const hayInvalido = Object.values(invalidos).some(Boolean);

  const guardar = async () => {
    const patch = construirPatch(iniciales, celdas);
    if (Object.keys(patch).length === 0) {
      setErrores({ _: "No hay cambios que guardar: la pantalla no reenvía la fila entera." });
      return;
    }
    setGuardando(true);
    setErrores({});
    setConflicto(null);
    try {
      if (esAlta) {
        // El alta no manda `id`: la numeración IG-### la asigna la ruta dentro de un LOCK.
        const res = await apiFetch(MAESTRO_API, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok) {
          if (res.status === 400 && json?.errores) setErrores(json.errores);
          else onError(mensajeDeError(res.status, json));
          return;
        }
        onCreada(json.item as MaestroItem);
        return;
      }
      const res = await apiFetch(`${MAESTRO_API}/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        // El token sale del estado propio (`tokenActual`), nunca de la prop: tras un 409 el re-baseo escribe
        // la fila re-leída acá y el segundo clic no vuelve a chocar (I1). `null` como tercera posición fija
        // que este primer envío NO está re-basado todavía — la función comparte camino con el reintento.
        body: bodyDeReintento(iniciales, celdas, null, tokenActual),
      });
      const json = await res.json().catch(() => null);
      if (res.status === 400 && json?.errores) {
        // Un 400 en una celda que el curador no tocó (clasificación legacy) se pinta, no se traga.
        setErrores(json.errores);
        return;
      }
      if (!res.ok) {
        if (res.status === 409) {
          // El body del 409 es `{ error, actualizadoEn }`: el valor vigente no viene, se pide. Se hace antes
          // de escribir estado para que el panel pueda decir «intentado X · vigente Y» y no solo «cambió».
          const vigente = await onConflicto(item.id);
          // Recuperar el choque sin perder la edición: si la re-lectura trajo la fila, su `updatedAt` es el
          // token del reintento (`route.ts` comprueba el token ANTES del UPDATE, así que sin este re-baseo el
          // segundo clic sería 409 otra vez). Se guarda en estado propio y NO en `editando`: cambiar
          // `editando` remonta la ficha —la `key` incluye el token— y barrería las `celdas` escritas. La
          // alternativa descartada, key = solo `item.id`, dejaría dos fichas abiertas sobre filas distintas
          // compartiendo baseline; el costo de esta es que tras un guardado exitoso el panel mostraría el
          // token viejo, y por eso el camino de éxito (`onSaved`) lo recalcula con la fila devuelta.
          // La función que consume ese token en el reintento es `tokenParaEnvio` —la misma que ejecuta la
          // prueba conductual—; mover o borrar esta línea cambia su cálculo y tumba la prueba por nombre.
          if (vigente) setTokenActual(vigente.updatedAt);
          setConflicto({
            esperado: tokenActual,
            actualizadoEn: typeof json?.actualizadoEn === "string" ? json.actualizadoEn : null,
            vigente,
            tocadas: Object.keys(patch) as CampoEditable[],
          });
        } else {
          onError(mensajeDeError(res.status, json));
        }
        return;
      }
      const cambiadas: string[] = Array.isArray(json?.cambiadas) ? json.cambiadas : [];
      // Guardado exitoso: el token vivo pasa a ser el de la fila devuelta por la ruta, para que un choque
      // posterior compare contra el estado real y no contra la foto con la que partió la edición.
      setTokenActual((json.item as MaestroItem).updatedAt);
      await onSaved(
        json.item as MaestroItem,
        cambiadas.length === 0
          ? `${item.id}: la fila ya tenía esos valores, no se escribió historia.`
          : `${item.id}: ${cambiadas.length} celda(s) curadas (${cambiadas.join(", ")}).`,
      );
    } catch {
      onError("Error de conexión al guardar la fila del maestro.");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="2xl"
      title={esAlta ? "Nueva fila del maestro de alimentos" : `Curar ${item.id} · ${item.name}`}
      subtitle={esAlta
        ? "Identificador: asignado por el sistema al guardar (IG-###). No se escribe a mano."
        : "Solo se envían las celdas que usted cambió. Una celda vacía = sin curar."}
    >
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          void guardar();
        }}
      >
        {errores._ && (
          <p role="alert" className="rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-sm font-semibold text-red-900">
            {errores._}
          </p>
        )}
        {conflicto && (
          <div role="alert" className="rounded-xl border-2 border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            <p className="font-semibold">La fila cambió mientras la editaba (409).</p>
            <p className="mt-1 text-xs">
              Su edición partía del estado guardado el <strong>{conflicto.esperado}</strong>
              {conflicto.actualizadoEn ? <>; el valor vigente es del <strong>{conflicto.actualizadoEn}</strong></> : null}.
              {" "}No se escribió nada. Cierre y vuelva a abrir la fila para curar sobre el dato actual.
            </p>
            {conflicto.vigente === null && (
              <p className="mt-1 text-xs">
                No se pudo releer la fila vigente: compare contra la tabla antes de repetir la edición.
              </p>
            )}
            {vigenteCurada && (
              <ul className="mt-2 space-y-1 text-xs">
                {conflicto.tocadas.map((campo) => (
                  <li key={campo}>
                    <strong>{ETIQUETAS[campo]}</strong>: usted puso{" "}
                    <span className="font-mono">{celdas[campo] === "" ? "vacío" : celdas[campo]}</span>; vigente{" "}
                    <span className="font-mono">
                      {(() => {
                        const texto = textoDeCelda(campo, vigenteCurada[campo]);
                        return texto === "" ? "vacío" : texto;
                      })()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {hayInvalido && (
          <p role="alert" className="rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-sm font-semibold text-red-900">
            Hay números escritos con un formato que el campo no acepta (use punto decimal). No se envió nada
            para no borrar la celda por accidente.
          </p>
        )}

        {esAlta ? (
          <p className="rounded-xl bg-[var(--iw-semantic-bg-subtle)] px-3 py-2 text-xs text-[var(--iw-semantic-text-secondary)]">
            Identificador: <strong>asignado por el sistema</strong>. La ruta numera la siguiente IG-### dentro
            de un candado de tabla, así que dos altas simultáneas no se pisan.
          </p>
        ) : (
          <p className="rounded-xl bg-[var(--iw-semantic-bg-subtle)] px-3 py-2 text-xs text-[var(--iw-semantic-text-secondary)]">
            Identificador: <strong>{item.id}</strong> (asignado por el sistema, no editable) · última
            escritura {tokenActual} · ciclo {item.status === "published" ? "publicada" : "retirada"}.
          </p>
        )}

        <section>
          <h3 className="text-sm font-bold text-[var(--iw-semantic-text-primary)]">
            Composición y fuentes
          </h3>
          <p className="mt-0.5 text-xs text-[var(--iw-semantic-text-secondary)]">
            Sin fuente no se guarda: cada número que nazca en la pantalla necesita su cita en
            <code className="mx-1">field_sources</code> para esa columna, más la URL de la fuente y la fecha de
            consulta. Vaciar una celda sí está permitido y no pide cita.
          </p>
          <div className="mt-3 space-y-3">
            {CELDA_NUTRICIONAL.map((campo) => (
              <div key={campo} className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
                <Input
                  label={`${ETIQUETAS[campo]} ${campo === "energyKcalKgDm" ? "(kcal/kg MS)" : "(% MS)"}`}
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min={campo === "dryMatterPct" ? "0.01" : "0"}
                  max={campo === "energyKcalKgDm" ? "9000" : "100"}
                  help="Dos decimales: así lo almacena el guard."
                  value={celdas[campo] ?? ""}
                  error={errores[campo]}
                  onChange={(e) => {
                    setInvalidos((previos) => ({
                      ...previos,
                      [campo]: Boolean(e.target.validity && e.target.validity.badInput),
                    }));
                    cambiar(campo, e.target.value);
                  }}
                />
                <Input
                  label={`Fuente: ${CLAVE_DE_FUENTE[campo]}`}
                  value={citaDe(campo)}
                  error={errores.fieldSources}
                  placeholder="Ej. Feedipedia, tabla XXX"
                  onChange={(e) => cambiarCita(campo, e.target.value)}
                />
              </div>
            ))}
          </div>
        </section>

        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            label={ETIQUETAS.sourceUrl}
            type="url"
            help="http:// o https://. Es la cita que acompaña a los números."
            value={celdas.sourceUrl ?? ""}
            error={errores.sourceUrl}
            onChange={(e) => cambiar("sourceUrl", e.target.value)}
          />
          <Input
            label={ETIQUETAS.compositionReviewedAt}
            type="date"
            help="AAAA-MM-DD: cuándo se consultó la fuente."
            value={celdas.compositionReviewedAt ?? ""}
            error={errores.compositionReviewedAt}
            onChange={(e) => cambiar("compositionReviewedAt", e.target.value)}
          />
        </section>

        <section>
          <h3 className="text-sm font-bold text-[var(--iw-semantic-text-primary)]">Especies objetivo</h3>
          <p className="mt-0.5 text-xs text-[var(--iw-semantic-text-secondary)]">
            Se pinta la columna curada (<code>target_species_json</code>), no el alias que la granja deriva.
            Si ninguna está marcada, el catálogo infiere.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {FEEDING_SPECIES.map((especie) => {
              const marcadas = arregloDe(celdas.targetSpeciesJson);
              const activa = marcadas.includes(especie);
              return (
                <label
                  key={especie}
                  className={`inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl border px-3 text-xs font-semibold ${
                    activa
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-200 bg-slate-50 text-slate-700"
                  }`}
                >
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={activa}
                    onChange={() => {
                      // Orden original conservado: reordenar la lista produciría historia de un cambio que el
                      // curador no hizo.
                      const actuales = arregloDe(celdas.targetSpeciesJson);
                      const siguiente = activa
                        ? actuales.filter((s) => s !== especie)
                        : [...actuales.filter((s) => s !== especie), especie];
                      cambiar("targetSpeciesJson", siguiente.length === 0 ? "" : JSON.stringify(siguiente));
                    }}
                  />
                  {especie}
                </label>
              );
            })}
          </div>
          {errores.targetSpeciesJson && (
            <p role="alert" className="mt-1 text-xs font-medium text-[var(--iw-semantic-status-danger)]">
              {errores.targetSpeciesJson}
            </p>
          )}
        </section>

        {SECCIONES.map((seccion) => (
          <section key={seccion.titulo}>
            <h3 className="text-sm font-bold text-[var(--iw-semantic-text-primary)]">{seccion.titulo}</h3>
            <p className="mt-0.5 text-xs text-[var(--iw-semantic-text-secondary)]">{seccion.ayuda}</p>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {seccion.campos.map((campo) => (
                <CampoMaestro
                  key={campo}
                  campo={campo}
                  esAlta={esAlta}
                  valor={celdas[campo] ?? ""}
                  error={errores[campo]}
                  onChange={(v) => cambiar(campo, v)}
                />
              ))}
            </div>
          </section>
        ))}

        {!esAlta && (
          <section>
            <h3 className="text-sm font-bold text-[var(--iw-semantic-text-primary)]">Historial de la fila</h3>
            {historial.estado !== "lista" ? (
              <p className="mt-1 text-xs text-[var(--iw-semantic-text-secondary)]">
                {MENSAJE_HISTORIAL[historial.estado]}
              </p>
            ) : (
              <ul className="mt-2 space-y-1">
                {historial.cambios.slice(0, 8).map((cambio, i) => (
                  <li key={`${cambio.campo}-${i}`} className="text-xs text-[var(--iw-semantic-text-secondary)]">
                    <strong className="text-[var(--iw-semantic-text-primary)]">{cambio.campo}</strong>:{" "}
                    {cambio.antes ?? "vacío"} → {cambio.despues ?? "vacío"}
                    {cambio.curator ? ` · ${cambio.curator}` : ""}
                    {cambio.fecha ? ` · ${cambio.fecha}` : ""}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--iw-semantic-border-default)] pt-3">
          <p className="text-xs text-[var(--iw-semantic-text-secondary)]">
            {tocadas.length === 0
              ? "Sin celdas tocadas: no se enviaría nada."
              : `${tocadas.length} celda(s) tocadas: ${tocadas.join(", ")}`}
          </p>
          <div className="flex gap-2.5">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={guardando || hayInvalido}>
              {guardando ? "Guardando..." : esAlta ? "Crear fila" : "Guardar cambios"}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

/** Control de una columna: `<Select>` si su vocabulario está en el guard, `<Textarea>` si es texto largo. */
function CampoMaestro({
  campo,
  esAlta,
  valor,
  error,
  onChange,
}: {
  campo: CampoEditable;
  esAlta: boolean;
  valor: string;
  error?: string;
  onChange: (valor: string) => void;
}) {
  const vocabulario = VOCABULARIOS[campo];
  const obligatoria = OBLIGATORIAS.has(campo);
  const limite = LIMITE_TEXTO[campo];
  const ayuda = vocabulario
    ? (obligatoria ? "Obligatoria: la columna no admite vacío." : "Vacío = sin curar, el catálogo deriva.")
    : undefined;

  // `status` no se edita en la ficha a propósito: retirar una fila es una decisión con costo para las bodegas
  // y exige la medición del diálogo de baja. La ficha lo pinta, no lo cambia.
  if (campo === "status") {
    return (
      <div className="rounded-xl bg-[var(--iw-semantic-bg-subtle)] px-3 py-2 text-xs text-[var(--iw-semantic-text-secondary)]">
        Ciclo de vida: se cambia con <strong>Baja lógica</strong> o <strong>Reactivar</strong> en la tabla, no
        acá, para que la baja mida antes de confirmar.
      </div>
    );
  }

  if (vocabulario) {
    return (
      <Select
        label={ETIQUETAS[campo]}
        help={ayuda}
        error={error}
        value={valor}
        onChange={(e) => onChange(e.target.value)}
      >
        {!obligatoria && <option value="">— sin curar —</option>}
        {vocabulario.map((v) => (
          <option key={v} value={v}>{v}</option>
        ))}
      </Select>
    );
  }

  if (formaDe(campo) === "lista") {
    return (
      <Input
        label={ETIQUETAS[campo]}
        help="Separados por coma. Vacío = sin nombres regionales curados."
        error={error}
        value={valor}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }

  if (TEXTOS_LARGOS.has(campo)) {
    return (
      <Textarea
        label={ETIQUETAS[campo]}
        error={error}
        rows={2}
        value={valor}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }

  return (
    <Input
      label={ETIQUETAS[campo]}
      help={obligatoria ? "Obligatoria: no puede quedar vacía." : undefined}
      error={error}
      maxLength={limite}
      placeholder={esAlta && campo === "name" ? "Ej. Harina de pescado 60 %" : undefined}
      value={valor}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

/**
 * Baja lógica con la medición pedida ANTES de confirmar (spec §6). Medir después de retirar daría 0 y sería
 * mentira: la fila ya salió del catálogo. Si la medida no llega, el diálogo no deja confirmar — negar la baja
 * antes que confirmarla a ciegas.
 */
function DialogoBaja({
  item,
  onCerrar,
  onRetirada,
  onError,
}: {
  item: MaestroItem;
  onCerrar: () => void;
  onRetirada: (item: MaestroItem) => void;
  onError: (mensaje: string) => void;
}) {
  const [medicion, setMedicion] = useState<Medicion | null>(null);
  const [midiendo, setMidiendo] = useState(true);
  const [fallo, setFallo] = useState("");
  const [ejecutando, setEjecutando] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    const pedido = ++seq.current;
    void Promise.resolve().then(async () => {
      try {
        const res = await apiFetch(`${MAESTRO_API}/avisos?medir=${encodeURIComponent(item.id)}`, {
          cache: "no-store",
        });
        const json = await res.json().catch(() => null);
        if (pedido !== seq.current) return;
        if (!res.ok || !json?.medicion) {
          setFallo(res.status === 404
            ? "La medición de bodegas todavía no está disponible en esta instalación."
            : (json?.error || "No se pudo medir el impacto en las bodegas."));
          return;
        }
        setMedicion({ bodegas: Number(json.medicion.bodegas ?? 0), granjas: Number(json.medicion.granjas ?? 0) });
      } catch {
        if (pedido === seq.current) setFallo("Error de conexión: no se pudo medir el impacto en las bodegas.");
      } finally {
        if (pedido === seq.current) setMidiendo(false);
      }
    });
  }, [item.id]);

  const confirmar = async () => {
    if (!medicion) return;
    setEjecutando(true);
    try {
      const res = await apiFetch(`${MAESTRO_API}/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        // `expectedUpdatedAt` también viaja en la retirada: sin token es last-writer-wins.
        body: JSON.stringify({ patch: { status: "retirada" }, expectedUpdatedAt: item.updatedAt }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        onError(mensajeDeError(res.status, json));
        return;
      }
      onRetirada(item);
    } catch {
      onError("Error de conexión al dar de baja la fila del maestro.");
    } finally {
      setEjecutando(false);
    }
  };

  return (
    <Modal
      open
      onClose={onCerrar}
      size="md"
      title={`Baja lógica de ${item.id}`}
      subtitle={`«${item.name}» sale del catálogo de las granjas, pero la fila y su historia quedan.`}
    >
      <div className="space-y-4">
        {midiendo && (
          <p role="status" className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
            Midiendo cuántas bodegas tienen ligado este alimento…
          </p>
        )}
        {!midiendo && medicion && (
          <p role="status" className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900">
            {medicion.bodegas} bodegas ligadas en {medicion.granjas} granjas. Ellas pierden el alimento al
            confirmar; si había raciones armadas con él, habrá que reformarlas.
          </p>
        )}
        {!midiendo && !medicion && (
          <p role="alert" className="rounded-xl border-2 border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-900">
            {fallo} Sin la medida no se puede confirmar la baja.
          </p>
        )}
        <div className="flex justify-end gap-2.5">
          <Button type="button" variant="secondary" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button type="button" variant="danger" disabled={!medicion || ejecutando} onClick={() => void confirmar()}>
            {ejecutando ? "Retirando..." : "Confirmar baja lógica"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
