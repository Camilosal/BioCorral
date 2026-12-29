"use client";

/**
 * Pantalla del formulador: qué especie, qué etapa, qué tengo — y la mezcla sale sola.
 *
 * Todo lo que aquí se muestra viene de `/api/formulador/dieta`, es decir de la BD de la granja. Cuando el motor
 * no puede afirmar un número, la pantalla muestra «—» y su motivo. La trazabilidad de cada cifra (qué ficha lo
 * afirmó, qué cláusula del catálogo lo respalda) no se pinta acá: vive en la ficha del saco y en la pantalla de
 * maestro de alimentos, donde sí se corrige.
 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, Calculator, Drumstick, Egg, Scale, TriangleAlert, Wheat } from "lucide-react";
import { Badge, Button, Card, EmptyState, Input, PageHeader, Select, Table } from "@/components/ui";
import { apiFetch } from "@/lib/fetch";
import { canPerformAction } from "@/lib/rbac";
import { useAppRole } from "@/lib/useAppRole";
import { NUTRITION_STAGES } from "@/lib/configuration/nutrition-master";
import { FEEDING_SPECIES, SPECIES_LABELS, isFeedingSpecies, type FeedingSpecies } from "@/lib/species";
import type { BloqueConversion, ResultadoCalculadora } from "@/lib/feeding/diet-calculator";
import type { RespuestaFormulador } from "@/lib/feeding/diet-options";
import { remediosProbados } from "@/lib/feeding/remedios";
import { FeedPicker } from "@/components/FeedPicker";

const NUM = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 });
const dec = (v: number | null | undefined, d = 2): string =>
  v === null || v === undefined || !Number.isFinite(v) ? "—" : v.toFixed(d);
const cop = (v: number | null | undefined): string =>
  v === null || v === undefined || !Number.isFinite(v) ? "—" : `$${NUM.format(v)}`;
/**
 * El redactor por rol (`src/lib/api-handler.ts`) elimina la clave entera cuando el usuario no lee finanzas, así
 * que en el navegador llega `undefined` aunque el tipo la declare obligatoria.
 */
const opt = (v: number | undefined): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

interface Formulario {
  especie: FeedingSpecies;
  etapa: string;
  gramos: string;
  fresco: string;
  precio: string;
  sinReferencia: boolean;
  /** Lo que el productor tiene o quiere usar: las candidatas de la mezcla. Vacío = todo el maestro. */
  marcados: string[];
  /** Subconjunto de `marcados` con sello «a veces»: se prefiere, no se exige. */
  estacionales: string[];
}

const ETAPAS_DE = (especie: FeedingSpecies) => NUTRITION_STAGES.filter((s) => s.species === especie);

const listaDeIds = (v: string | null): string[] | null =>
  v === null ? null : v.split(",").map((s) => s.trim()).filter(Boolean);

function desdeUrl(params: URLSearchParams, idsDeBodega: string[]): Formulario {
  const crudo = params.get("especie");
  const especie = isFeedingSpecies(crudo) ? crudo : "gallina";
  const etapa = params.get("etapa");
  return {
    especie,
    etapa: etapa && ETAPAS_DE(especie).some((s) => s.stageKey === etapa) ? etapa : ETAPAS_DE(especie)[0]?.stageKey ?? "",
    gramos: params.get("gramos") ?? "",
    fresco: params.get("fresco") ?? "",
    precio: params.get("precio") ?? "",
    sinReferencia: params.get("sinReferencia") === "1",
    // Sin `disponibles` en la URL manda la precarga de bodega (spec §6.1): lo que la granja ya compra.
    marcados: listaDeIds(params.get("disponibles")) ?? idsDeBodega,
    estacionales: listaDeIds(params.get("estacionales")) ?? [],
  };
}

function aQuery(f: Formulario, verOpciones: boolean): string {
  const q = new URLSearchParams({ especie: f.especie, etapa: f.etapa });
  if (f.gramos.trim()) q.set("gramos", f.gramos.trim());
  if (f.fresco.trim()) q.set("fresco", f.fresco.trim());
  if (f.precio.trim()) q.set("precio", f.precio.trim());
  if (f.sinReferencia) q.set("sinReferencia", "1");
  if (f.marcados.length > 0) q.set("disponibles", f.marcados.join(","));
  if (f.estacionales.length > 0) q.set("estacionales", f.estacionales.join(","));
  if (verOpciones) q.set("opciones", "1");
  return q.toString();
}

export default function FormuladorRacionClient(props: { idsDeBodega?: string[] }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const role = useAppRole();
  const puedeVerCostos = canPerformAction(role, "finance:read");
  const idsDeBodega = props.idsDeBodega ?? [];

  const [form, setForm] = useState<Formulario>(() => desdeUrl(new URLSearchParams(searchParams.toString()), idsDeBodega));
  const [verOpciones, setVerOpciones] = useState(false);
  const [consulta, setConsulta] = useState<string | null>(() => {
    const inicial = new URLSearchParams(searchParams.toString());
    // La consulta inicial se arma desde el formulario para que la despensa precargada de bodega entre desde el
    // primer render, aunque la URL todavía no la traiga.
    return inicial.get("especie") ? aQuery(form, false) : null;
  });
  const [datos, setDatos] = useState<RespuestaFormulador | null>(null);
  // Arranca en carga si la URL ya trae consulta: el efecto de abajo dispara ese fetch en el primer render.
  const [cargando, setCargando] = useState(() => Boolean(consulta));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!consulta) return;
    let vivo = true;
    apiFetch(`/api/formulador/dieta?${consulta}`)
      .then(async (res) => {
        const cuerpo = await res.json().catch(() => null);
        if (!res.ok) throw new Error(cuerpo?.error ?? `La calculadora no respondió (HTTP ${res.status}).`);
        return cuerpo as RespuestaFormulador;
      })
      .then((r) => {
        if (vivo) setDatos(r);
      })
      .catch((e: Error) => {
        if (vivo) {
          setDatos(null);
          setError(e.message);
        }
      })
      .finally(() => {
        if (vivo) setCargando(false);
      });
    return () => {
      vivo = false;
    };
  }, [consulta]);

  const lanzar = useCallback((q: string) => {
    router.replace(`/formulador?${q}`);
    // Misma consulta: el efecto no volvería a correr y el banderín de carga quedaría prendido sobre un resultado
    // que ya está en pantalla.
    if (q === consulta) return;
    setCargando(true);
    setError(null);
    setConsulta(q);
  }, [router, consulta]);

  const calcular = useCallback(() => {
    lanzar(aQuery(form, verOpciones));
  }, [form, verOpciones, lanzar]);

  const cambiarEspecie = (especie: FeedingSpecies) => {
    setForm((f) => ({ ...f, especie, etapa: ETAPAS_DE(especie)[0]?.stageKey ?? "" }));
  };

  const cambiarDespensa = (marcados: string[], estacionales: string[]) => {
    setForm((f) => ({ ...f, marcados, estacionales }));
  };

  /** El remedio de un toque: el motor ya probó que con este cambio la mezcla cierra, así que se aplica y se
   *  recalcula solo, sin pulsar otra vez el botón de calcular. */
  const aplicarRemedio = (id: string, accion: "a_veces" | "quitar") => {
    const marcados = accion === "quitar" ? form.marcados.filter((x) => x !== id) : form.marcados;
    const estacionales =
      accion === "a_veces"
        ? form.estacionales.includes(id)
          ? form.estacionales
          : [...form.estacionales, id]
        : form.estacionales.filter((x) => x !== id);
    const siguiente = { ...form, marcados, estacionales };
    setForm(siguiente);
    lanzar(aQuery(siguiente, verOpciones));
  };

  /** La capa de opciones es perezosa: se calcula solo cuando el productor la pide. */
  const pedirOpciones = () => {
    setVerOpciones(true);
    lanzar(aQuery(form, true));
  };

  const etapa = datos?.etapa ?? null;
  const etapaElegida = ETAPAS_DE(form.especie).find((s) => s.stageKey === form.etapa) ?? null;
  const gramos = Math.round(datos?.consumoDiarioGTalCual ?? 0);
  const declarados = Math.round(datos?.consumoDeclaradoGTalCual ?? 0);
  const secos = datos?.materiaSecaDiaG == null ? null : Math.round(datos.materiaSecaDiaG);
  const agua = secos === null ? 0 : gramos - secos;
  /** Solo cuando la mezcla trajo forraje: el peso servido ya no es el peso de la tabla de la etapa. */
  const compensada = gramos > declarados;
  const gramosPorAve = useMemo(() => {
    const mapa = new Map<string, number>();
    for (const g of datos?.formulacion.gramosPorAnimal ?? []) mapa.set(g.ig, g.gramosTalCual);
    return mapa;
  }, [datos]);

  /**
   * `g por ave/día` es lo que se pesa en el balde. Las columnas de nutriente por fila van en el perfil de la
   * mezcla (abatido): el productor tiene que leer cuánto echar, no nueve números por ingrediente.
   */
  const encabezados = puedeVerCostos
    ? ["Ingrediente", "g por ave/día", "% de la mezcla", "Costo/kg MS"]
    : ["Ingrediente", "g por ave/día", "% de la mezcla"];

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Almacén · Alimentación"
        title="Calculadora de raciones"
        description="Dime qué tienes y te digo qué mezclar, cuánto dar y cuánto cuesta. Si algo falta, lo nombra."
        icon={<Calculator className="w-6 h-6" />}
      />

      <Card>
        <div className="grid gap-3 sm:grid-cols-2">
          <Select label="Especie" value={form.especie} onChange={(e) => cambiarEspecie(e.target.value as FeedingSpecies)}>
            {FEEDING_SPECIES.map((s) => (
              <option key={s} value={s}>{SPECIES_LABELS[s].plural}</option>
            ))}
          </Select>
          <Select label="Etapa" value={form.etapa} onChange={(e) => setForm((f) => ({ ...f, etapa: e.target.value }))}>
            {ETAPAS_DE(form.especie).map((s) => (
              <option key={s.stageKey} value={s.stageKey}>{s.stageLabel}</option>
            ))}
          </Select>
        </div>
        <div className="mt-4">
          <label htmlFor="picker-buscar" className="text-sm font-medium text-[var(--iw-semantic-text-primary)]">
            ¿Qué les das?
          </label>
          <FeedPicker
            especie={form.especie}
            marcados={form.marcados}
            estacionales={form.estacionales}
            onCambiar={cambiarDespensa}
          />
        </div>
        <details className="mt-4">
          <summary className="cursor-pointer text-sm font-semibold text-[var(--iw-semantic-text-primary)]">
            Ajustes
          </summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Input
              label="Ración por ave (g/día)"
              type="number"
              min={1}
              max={5000}
              suffix="g"
              placeholder={etapaElegida ? `${Math.round((etapaElegida.dailyIntakeMinG + etapaElegida.dailyIntakeMaxG) / 2)}` : "125"}
              help={etapaElegida ? `Ventana de la etapa: ${etapaElegida.dailyIntakeMinG}–${etapaElegida.dailyIntakeMaxG} g.` : undefined}
              value={form.gramos}
              onChange={(e) => setForm((f) => ({ ...f, gramos: e.target.value }))}
            />
            <Input
              label="Tope de fresco (% tal cual)"
              type="number"
              min={0}
              max={100}
              suffix="%"
              placeholder={etapaElegida ? String(etapaElegida.freshShareMaxPct ?? 20) : "20"}
              value={form.fresco}
              onChange={(e) => setForm((f) => ({ ...f, fresco: e.target.value }))}
            />
            <Input
              label="Precio de referencia (kg)"
              type="number"
              min={1}
              suffix="$"
              placeholder="Solo si no hay precio en bodega"
              help="Se usa únicamente para las filas sin precio de bodega y queda declarado como supuesto, no como cifra de compra."
              value={form.precio}
              onChange={(e) => setForm((f) => ({ ...f, precio: e.target.value }))}
            />
            <label className="flex items-end gap-2 pb-3 text-sm font-medium text-[var(--iw-semantic-text-primary)]">
              <input
                type="checkbox"
                className="h-5 w-5 rounded border-[var(--iw-semantic-border-input)]"
                checked={form.sinReferencia}
                onChange={(e) => setForm((f) => ({ ...f, sinReferencia: e.target.checked }))}
              />
              Sin lecturas de lote (solo la mezcla)
            </label>
          </div>
        </details>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button onClick={calcular} disabled={cargando || !form.etapa}>
            <Wheat className="w-4 h-4" />
            {cargando ? "Calculando…" : "Calcular ración"}
          </Button>
          <p className="text-xs text-[var(--iw-semantic-text-secondary)]">
            Calcula con los números de tus fichas: {datos ? `los ${datos.filasDespensa} sacos de tu despensa` : "los sacos de tu despensa"} y, para lo que no registraste, las clases curadas del catálogo.
          </p>
        </div>
      </Card>

      {error && (
        <Card className="border-[var(--iw-semantic-status-danger)]">
          <div className="flex items-start gap-3">
            <TriangleAlert className="mt-0.5 w-5 h-5 shrink-0 text-[var(--iw-semantic-status-danger)]" />
            <div>
              <p className="text-sm font-semibold text-[var(--iw-semantic-status-danger)]">No se pudo calcular</p>
              <p className="mt-1 text-sm text-[var(--iw-semantic-text-secondary)]">{error}</p>
            </div>
          </div>
        </Card>
      )}

      {!consulta && !error && (
        <EmptyState
          icon={<Calculator className="w-7 h-7" />}
          message="Escoge la especie y la etapa, luego pulsa «Calcular ración»."
        />
      )}

      {cargando && !datos && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-2xl bg-[var(--iw-semantic-bg-subtle)]" />
          ))}
        </div>
      )}

      {datos && (
        <>
          <Card>
            <EstadoRacion datos={datos} puedeVerCostos={puedeVerCostos} gramos={gramos} />
          </Card>

          {datos.formulacion.estado === "optimada" && datos.formulacion.lineas.length > 0 && (
            <Card>
              <h2 className="text-lg font-semibold text-[var(--iw-semantic-text-primary)]">La mezcla</h2>
              <p className="mt-1 text-sm text-[var(--iw-semantic-text-secondary)]">
                {gramos} g por ave al día, echados en este orden.
                {compensada && secos !== null && ` Son ${gramos} g en vez de ${declarados} para llevar la misma energía`
                  + ` que la mezcla sin forraje: ${secos} g son materia seca y ${agua} g agua.`}
              </p>
              <div className="mt-3">
                <Table headers={encabezados}>
                  {datos.formulacion.lineas.map((l) => (
                    <tr key={l.ig}>
                      <td className="px-4 py-2.5 font-medium">{l.nombre}</td>
                      <td className="px-4 py-2.5">{dec(gramosPorAve.get(l.ig), 1)} g</td>
                      <td className="px-4 py-2.5">{dec(l.participacionTalCualPct, 1)} %</td>
                      {puedeVerCostos && (
                        <td className="px-4 py-2.5">{cop(opt(l.costoPorKilogramoMateriaSeca))}</td>
                      )}
                    </tr>
                  ))}
                </Table>
              </div>
              <details className="mt-3">
                <summary className="cursor-pointer text-sm font-semibold text-[var(--iw-semantic-text-primary)]">
                  Perfil de la mezcla
                </summary>
                <PerfilRacion datos={datos} puedeVerCostos={puedeVerCostos} />
              </details>
            </Card>
          )}

          {datos.porConseguir.length > 0 && (
            <Card>
              <h2 className="text-lg font-semibold text-[var(--iw-semantic-text-primary)]">Qué hay que conseguir</h2>
              <p className="mt-1 text-sm text-[var(--iw-semantic-text-secondary)]">
                {datos.formulacion.estado === "optimada"
                  ? "Estas líneas no tienen saco en tu bodega: hay que conseguirlas. Cuando registres el saco, mandan tus números."
                  : "Con lo que tienes la mezcla no cierra. Con estos ingredientes del catálogo sí. Falta tu precio para saber cuánto costaría."}
              </p>
              <ul className="mt-3 space-y-2 text-sm">
                {datos.porConseguir.map((c) => (
                  <li
                    key={c.ig}
                    className="rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-default)] p-3"
                  >
                    <span className="font-medium text-[var(--iw-semantic-text-primary)]">{c.nombre}</span>
                    {c.clase !== null && (
                      <span className="ml-2 font-mono text-xs text-[var(--iw-semantic-text-secondary)]">{c.clase}</span>
                    )}
                    {c.fraccionMateriaSecaPct !== null && (
                      <span className="ml-2 text-[var(--iw-semantic-text-secondary)]">
                        {dec(c.fraccionMateriaSecaPct, 1)} % de la mezcla
                      </span>
                    )}
                    <p className="mt-1 text-[var(--iw-semantic-text-secondary)]">{c.motivo}</p>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {(datos.noEntraron.length > 0 || datos.sugerencias.length > 0) && (
            <Card>
              <h2 className="text-lg font-semibold text-[var(--iw-semantic-text-primary)]">Qué puedes cambiar</h2>
              <Faltantes
                titulo={`Marcados que no cupieron (${datos.noEntraron.length})`}
                filas={datos.noEntraron}
                pie="Marcar es forzar la entrada. Si algo no cupo, se puede quitar de la lista o marcar «a veces» para que entre solo cuando haga falta."
              />
              {datos.sugerencias.length > 0 && (
                <div className="mt-4">
                  <p className="text-sm font-semibold text-[var(--iw-semantic-text-primary)]">Cómo cerrar la mezcla</p>
                  <div className="mt-2 space-y-2">
                    {datos.sugerencias.map((s) => (
                      <div
                        key={s.ig}
                        className="rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-default)] p-3"
                      >
                        <p className="text-sm text-[var(--iw-semantic-text-secondary)]">
                          <span className="font-medium text-[var(--iw-semantic-text-primary)]">{s.nombre}</span>
                          {s.clase !== null && <> {" "}<span className="font-mono">{s.clase}</span></>} — {s.motivo}
                        </p>
                        {/* Solo el botón que el motor ya probó: la promesa vive en el motivo, el atajo acá. */}
                        {remediosProbados(s.motivo).map((accion) => (
                          <button
                            key={accion}
                            type="button"
                            onClick={() => aplicarRemedio(s.ig, accion)}
                            className="mt-2 min-h-[48px] rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-default)] px-3 text-sm"
                          >
                            {accion === "a_veces" ? "Marcar como «a veces»" : "Quitar de mi lista"}
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div className="mt-4">
                <Button variant="secondary" onClick={pedirOpciones}>Ver otras mezclas</Button>
              {datos.opciones.length > 0 && (
                <div className="mt-3 space-y-3">
                  {datos.opciones.map((o) => (
                    <div key={o.clave} className="rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-default)] p-3">
                      <p className="text-sm font-semibold text-[var(--iw-semantic-text-primary)]">{o.titulo}</p>
                      <p className="mt-1 text-sm text-[var(--iw-semantic-text-secondary)]">{o.motivo}</p>
                      {o.resultado ? (
                        <>
                          <ul className="mt-2 space-y-1 text-sm text-[var(--iw-semantic-text-secondary)]">
                            {o.resultado.formulacion.lineas.map((l) => (
                              <li key={l.ig}>
                                <span className="font-medium text-[var(--iw-semantic-text-primary)]">{l.nombre}</span>
                                {" — "}{dec(l.participacionTalCualPct, 1)} %
                              </li>
                            ))}
                          </ul>
                          {puedeVerCostos && o.resultado.formulacion.perfil && (
                            <p className="mt-2 text-sm text-[var(--iw-semantic-text-secondary)]">
                              Costo de la mezcla: <span className="font-semibold text-[var(--iw-semantic-text-primary)]">
                                {cop(opt(o.resultado.formulacion.perfil.costoKgTalCual))}</span> por kilo tal cual.
                            </p>
                          )}
                        </>
                      ) : (
                        <p className="mt-1 text-sm text-[var(--iw-semantic-status-warning)]">
                          Sin mezcla posible con esta restricción.
                        </p>
                      )}
                    </div>
                  ))}
                </div>
                )}
              </div>
            </Card>
          )}

          <Card>
            <h2 className="text-lg font-semibold text-[var(--iw-semantic-text-primary)]">Cuánto rinde</h2>
            <div className="mt-3 space-y-4">
              <BloqueConversionVista
                titulo="En carne"
                icon={<Drumstick className="w-4 h-4" />}
                bloque={datos.conversion.carne}
                puedeVerCostos={puedeVerCostos}
              />
              <BloqueConversionVista
                titulo="En huevo"
                icon={<Egg className="w-4 h-4" />}
                bloque={datos.conversion.huevo}
                puedeVerCostos={puedeVerCostos}
              />
            </div>
            {datos.formulacion.supuestos.length > 0 && (
              <details className="mt-3">
                <summary className="cursor-pointer text-sm font-semibold text-[var(--iw-semantic-text-primary)]">
                  Supuestos que usamos ({datos.formulacion.supuestos.length})
                </summary>
                <ul className="mt-2 space-y-2 text-sm text-[var(--iw-semantic-text-secondary)]">
                  {datos.formulacion.supuestos.map((s) => (
                    <li key={s} className="flex gap-2">
                      <AlertTriangle className="mt-0.5 w-4 h-4 shrink-0 text-[var(--iw-semantic-status-warning)]" />
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </Card>
        </>
      )}
    </div>
  );
}

function EstadoRacion({
  datos, puedeVerCostos, gramos,
}: { datos: ResultadoCalculadora; puedeVerCostos: boolean; gramos: number }) {
  const { formulacion, ingesta } = datos;
  const perfil = formulacion.perfil;
  const fuera = formulacion.restricciones.filter((r) => r.obtenido !== null
    && ((r.min !== null && r.obtenido < r.min - 1e-6) || (r.max !== null && r.obtenido > r.max + 1e-6)));
  const costoDiaAve = perfil?.costoKgTalCual == null || !Number.isFinite(perfil.costoKgTalCual)
    ? null
    : (perfil.costoKgTalCual * gramos) / 1000;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold text-[var(--iw-semantic-text-primary)]">
          {datos.etapa ? `${datos.etapa.stageLabel}` : "Sin etapa declarada"}
        </h2>
        {formulacion.estado === "optimada" && <Badge color="success">mezcla encontrada</Badge>}
        {formulacion.estado === "infeasible" && <Badge color="danger">no hay mezcla posible</Badge>}
        {formulacion.estado === "sin_candidatos" && <Badge color="warning">sin filas valorables</Badge>}
      </div>
      <p className="text-3xl font-semibold tabular-nums text-[var(--iw-semantic-text-primary)]">
        {gramos} g<span className="ml-2 text-base font-medium text-[var(--iw-semantic-text-secondary)]">por ave al día</span>
      </p>
      {ingesta && (
        <p className={`text-sm ${ingesta.dentro ? "text-[var(--iw-semantic-status-success)]" : "text-[var(--iw-semantic-status-warning)]"}`}>
          {ingesta.texto}
        </p>
      )}
      {formulacion.motivo && (
        <p className="text-sm text-[var(--iw-semantic-status-danger)]">{formulacion.motivo}</p>
      )}
      {formulacion.estado === "optimada" && (
        <p className={`text-sm ${fuera.length === 0 ? "text-[var(--iw-semantic-status-success)]" : "text-[var(--iw-semantic-status-warning)]"}`}>
          {fuera.length === 0
            ? `Cumple los ${formulacion.restricciones.length} rangos de la etapa.`
            : `No alcanzan: ${fuera.map((r) => r.metrica).join(", ")}.`}
        </p>
      )}
      {perfil && puedeVerCostos && (
        <p className="text-sm text-[var(--iw-semantic-text-secondary)]">
          Costo de la mezcla: <span className="font-semibold text-[var(--iw-semantic-text-primary)]">
            {cop(opt(perfil.costoKgTalCual))}</span> por kilo tal cual ·{" "}
          <span className="font-semibold text-[var(--iw-semantic-text-primary)]">{cop(costoDiaAve)}</span> por ave al día.
        </p>
      )}
      {formulacion.restricciones.length > 0 && (
        <details>
          <summary className="cursor-pointer text-sm font-semibold text-[var(--iw-semantic-text-primary)]">
            Comparación contra la etapa
          </summary>
          <div className="mt-3">
            <Table headers={["Métrica", "Mínimo", "Máximo", "La ración"]}>
              {formulacion.restricciones.map((r, i) => (
                // Dos sacos de la misma clase_topan con el mismo texto («tope de IG-004»): la etiqueta es para
                // leerla, el índice es lo que hace única la fila.
                <tr key={`${r.metrica}-${i}`}>
                  <td className="px-4 py-2.5 font-medium">{r.metrica}</td>
                  <td className="px-4 py-2.5">{r.min === null ? "—" : dec(r.min, 2)}</td>
                  <td className="px-4 py-2.5">{r.max === null ? "—" : dec(r.max, 2)}</td>
                  <td className="px-4 py-2.5">{dec(r.obtenido, 2)}</td>
                </tr>
              ))}
            </Table>
          </div>
        </details>
      )}
    </div>
  );
}

function PerfilRacion({ datos, puedeVerCostos }: { datos: ResultadoCalculadora; puedeVerCostos: boolean }) {
  const perfil = datos.formulacion.perfil;
  if (!perfil) return null;
  const celdas: Array<[string, string]> = [
    ["Materia seca", `${dec(perfil.materiaSecaPct, 1)} %`
      + (datos.materiaSecaDiaG === null ? "" : ` · ${Math.round(datos.materiaSecaDiaG)} g/ave/día`)],
    ["Proteína", `${dec(perfil.proteinaDmPct, 2)} %`],
    ["Energía", `${dec(perfil.energiaKcalKgDm, 0)} kcal/kg MS`],
    ["Calcio", `${dec(perfil.calcioDmPct, 2)} %`],
    ["Fósforo disponible", perfil.fosforoDisponibleDmPct === null ? "—" : `${dec(perfil.fosforoDisponibleDmPct, 2)} %`],
    ["Fibra", perfil.fibraDmPct === null ? "—" : `${dec(perfil.fibraDmPct, 2)} %`],
    ["Lisina", perfil.lisinaDmPct === null ? "—" : `${dec(perfil.lisinaDmPct, 2)} %`],
    ["Metionina + cistina", perfil.metCistinaDmPct === null ? "—" : `${dec(perfil.metCistinaDmPct, 2)} %`],
    ["Fresco en la mezcla", `${dec(perfil.frescoPctTalCual, 1)} %`],
  ];
  if (puedeVerCostos) celdas.push(["Costo/kg tal cual", cop(opt(perfil.costoKgTalCual))]);
  return (
    <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm sm:grid-cols-3 lg:grid-cols-5">
      {celdas.map(([label, valor]) => (
        <div key={label}>
          <dt className="text-xs text-[var(--iw-semantic-text-secondary)]">{label}</dt>
          <dd className="font-semibold tabular-nums text-[var(--iw-semantic-text-primary)]">{valor}</dd>
        </div>
      ))}
    </dl>
  );
}

function BloqueConversionVista({
  titulo, icon, bloque, puedeVerCostos,
}: {
  titulo: string;
  icon: ReactNode;
  bloque: BloqueConversion | null;
  puedeVerCostos: boolean;
}) {
  if (!bloque) {
    return (
      <div className="rounded-[var(--iw-radius-control)] border border-dashed border-[var(--iw-semantic-border-default)] p-3">
        <p className="text-sm font-semibold text-[var(--iw-semantic-text-primary)]">{titulo}</p>
        <p className="mt-1 text-sm text-[var(--iw-semantic-text-secondary)]">
          Esta especie no tiene producción de {titulo === "En carne" ? "carne" : "huevo"} que convertir.
        </p>
      </div>
    );
  }
  const e = bloque.estimada;
  return (
    <div className="rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-default)] p-3">
      <div className="flex items-center gap-2">
        <span className="text-[var(--iw-semantic-action-primary)]">{icon}</span>
        <p className="text-sm font-semibold text-[var(--iw-semantic-text-primary)]">{titulo}</p>
        {e ? <Badge color="success">{dec(e.fcrEstimada, 2)}</Badge> : <Badge color="neutral">—</Badge>}
      </div>
      {e ? (
        <div className="mt-2 space-y-1 text-sm text-[var(--iw-semantic-text-secondary)]">
          {bloque.referencia && (
            <p className="text-xs">
              {bloque.referencia.supuestos?.length ? "Estimada a partir de " : "Sobre la conversión medida en "}
              {bloque.referencia.fuente}
            </p>
          )}
          {puedeVerCostos && bloque.costoKiloProducto !== null && (
            <p>
              Costo del kilo de producto: <span className="font-semibold text-[var(--iw-semantic-text-primary)]">
                {cop(bloque.costoKiloProducto)}</span>
            </p>
          )}
          {bloque.gramosDiaEquivalente !== null && (
            <p>{dec(bloque.gramosDiaEquivalente, 1)} g/día entregarían la misma energía que la dieta medida.</p>
          )}
        </div>
      ) : (
        <div className="mt-2 space-y-1 text-sm">
          <p className="text-[var(--iw-semantic-text-secondary)]">{bloque.motivo}</p>
          {bloque.referencia && (
            <p className="text-xs text-[var(--iw-semantic-text-secondary)]">
              {bloque.referencia.supuestos?.length
                ? "Conversión estimada con lo disponible: "
                : "Conversión medida que sí tienes: "}
              {dec(bloque.referencia.fcr, 2)} ({bloque.referencia.fuente}).
              {bloque.referencia.supuestos?.length ? ` Supuestos: ${bloque.referencia.supuestos.join("; ")}.` : ""}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function Faltantes({
  titulo, filas, pie,
}: {
  titulo: string;
  filas: Array<{ ig: string; nombre: string; clase: string | null; motivo: string }>;
  pie: string;
}) {
  if (filas.length === 0) return null;
  return (
    <details className="mt-4 rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-default)] p-3">
      <summary className="cursor-pointer text-sm font-semibold text-[var(--iw-semantic-text-primary)]">{titulo}</summary>
      <ul className="mt-2 max-h-72 space-y-1.5 overflow-y-auto text-xs text-[var(--iw-semantic-text-secondary)]">
        {filas.map((f) => (
          <li key={`${f.ig}-${f.motivo}`}>
            <span className="font-medium text-[var(--iw-semantic-text-primary)]">{f.nombre}</span>
            {f.clase !== null && <> {" "}<span className="font-mono">{f.clase}</span></>} — {f.motivo}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-[var(--iw-semantic-text-secondary)]">{pie}</p>
    </details>
  );
}
