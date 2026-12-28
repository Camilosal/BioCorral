"use client";

/**
 * Calculadora de raciones abierta (el gancho público de la calculadora de la app).
 *
 * La mezcla la calcula el mismo programador lineal que usa la app sobre el maestro de alimentos publicado, pero
 * sin bodega detrás: el costo sale del precio por kilo que escribe quien visita. Por eso el resultado se muestra
 * con sus supuestos a la vista y con la diferencia clara frente a la versión con cuenta —no es una promesa de
 * precio, es la misma matemática con menos datos.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CircleDollarSign, Droplet, Leaf, Scale, TriangleAlert, Wheat } from "lucide-react";
import { Badge, Button, Input, Select, Table } from "@/components/ui";
import { trackAnalyticsEvent } from "@/components/AnalyticsTracker";
import { NUTRITION_STAGES } from "@/lib/configuration/nutrition-master";
import { FEEDING_SPECIES, SPECIES_LABELS, type FeedingSpecies } from "@/lib/species";
import type { ResultadoRacionPublica } from "@/lib/feeding/public-ration";

const NUM = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 });
const UNO = new Intl.NumberFormat("es-CO", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
// `toFixed` escribiría «62.5 %» al lado de un costo en «$112.000»: la pantalla no puede cambiar de idioma a mitad.
const dec = (v: number | null | undefined): string =>
  v === null || v === undefined || !Number.isFinite(v) ? "—" : UNO.format(v);
const cop = (v: number | null | undefined): string =>
  v === null || v === undefined || !Number.isFinite(v) ? "—" : `$${NUM.format(v)}`;

const BLOCK =
  "rounded-[var(--iw-radius-card)] border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] px-4 py-4 sm:px-5";
const SUAVE =
  "rounded-[var(--iw-radius-card)] border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-subtle)] px-4 py-4";

/** Precio de muestra para que la herramienta muestre algo sin obligar a nadie a escribir primero. */
const PRECIO_EJEMPLO = "2800";

interface Formulario {
  especie: FeedingSpecies;
  etapa: string;
  gramos: string;
  precio: string;
  /** Lo que al visitante le cuesta criar un kilo de su propio alimento. Vacío = se valora como comprado. */
  finca: string;
  /** Tope de alimento de finca en la mezcla. Vacío = el que declara la etapa. */
  fresco: string;
}

const ETAPAS_DE = (especie: FeedingSpecies) => NUTRITION_STAGES.filter((s) => s.species === especie);

const INICIAL: Formulario = {
  especie: "gallina",
  etapa: ETAPAS_DE("gallina")[0]?.stageKey ?? "",
  gramos: "",
  precio: PRECIO_EJEMPLO,
  finca: "",
  fresco: "",
};

function aQuery(f: Formulario): string {
  const q = new URLSearchParams({ especie: f.especie, etapa: f.etapa, precio: f.precio.trim() });
  if (f.gramos.trim()) q.set("gramos", f.gramos.trim());
  if (f.finca.trim()) q.set("finca", f.finca.trim());
  if (f.fresco.trim()) q.set("fresco", f.fresco.trim());
  return q.toString();
}

export function RacionCalculator() {
  const [form, setForm] = useState<Formulario>(INICIAL);
  const [consulta, setConsulta] = useState<string>(() => aQuery(INICIAL));
  const [datos, setDatos] = useState<ResultadoRacionPublica | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [esEjemplo, setEsEjemplo] = useState(true);
  const anunciado = useRef(false);

  // El efecto solo dispara la lectura: el estado de carga lo mueven los manejadores, para que el arranque no
  // dependa de un setState síncrono dentro del effect.
  const calcular = useCallback(() => {
    const control = new AbortController();
    fetch(`/api/public/racion?${consulta}`, { signal: control.signal })
      .then(async (res) => {
        const cuerpo = await res.json().catch(() => null);
        if (!res.ok) throw new Error(cuerpo?.error ?? `La calculadora no respondió (HTTP ${res.status}).`);
        return cuerpo as ResultadoRacionPublica;
      })
      .then((r) => {
        setDatos(r);
        setCargando(false);
        if (!anunciado.current) {
          anunciado.current = true;
          trackAnalyticsEvent("public_racion_calculada", { especie: r.especie, estado: r.estado });
        }
      })
      .catch((e: Error) => {
        if (e.name === "AbortError") return;
        setDatos(null);
        setError(e.message);
        setCargando(false);
      });
    return () => control.abort();
  }, [consulta]);

  useEffect(() => calcular(), [calcular]);

  const lanzar = (q: string) => {
    if (q === consulta) return;
    setCargando(true);
    setError(null);
    setConsulta(q);
  };

  const cambiar = (changes: Partial<Formulario>) => {
    setEsEjemplo(false);
    setForm((f) => {
      const siguiente = { ...f, ...changes };
      if (changes.especie) siguiente.etapa = ETAPAS_DE(changes.especie)[0]?.stageKey ?? "";
      return siguiente;
    });
  };

  const enviar = () => lanzar(aQuery(form));

  const etapaElegida = ETAPAS_DE(form.especie).find((s) => s.stageKey === form.etapa) ?? null;
  /** Sin mezcla no hay peso que afirmar: la ficha mostraría los gramos de la ventana sobre una ración inexistente. */
  const hayMezcla = datos?.estado === "optimada";
  const gramos = Math.round(datos?.consumoDiarioGTalCual ?? 0);
  const declarados = Math.round(datos?.consumoDeclaradoGTalCual ?? 0);
  /** La diferencia existe solo cuando la mezcla trajo agua: sin forraje las dos cifras son la misma. */
  const compensada = gramos > declarados;
  const secos = datos?.materiaSecaDiaG == null ? null : Math.round(datos.materiaSecaDiaG);
  const agua = secos === null ? 0 : gramos - secos;
  /** Sin forraje, el agua que falta para llegar al 100 % es la humedad natural del concentrado: otro origen, otra lectura. */
  const hayForraje = (datos?.frescoPctTalCual ?? 0) > 0;
  const diasBulto = gramos > 0 ? 40_000 / gramos : 0;
  const totalGramos = (datos?.mezcla ?? []).reduce((s, l) => s + l.gramosPorAnimalDia, 0);

  return (
    <div className="mt-6 space-y-5">
      <div className="flex flex-wrap items-center gap-3 rounded-[var(--iw-radius-card)] border border-[var(--iw-semantic-border-strong)] bg-[var(--iw-semantic-bg-subtle)] px-4 py-3">
        {esEjemplo ? (
          <>
            <Badge color="yellow">Ejemplo ilustrativo</Badge>
            <p className="flex-1 text-sm leading-relaxed text-[var(--iw-semantic-text-primary)]">
              El precio de arranque es de muestra. Escribe el tuyo —el de tu región, no el de una bodega— y cambia la
              especie y la etapa: la mezcla se recalcula en el momento.
            </p>
          </>
        ) : (
          <p className="flex-1 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
            Nada de lo que escribes se guarda ni se asocia a una cuenta: la mezcla se calcula con el maestro de
            alimentos publicado y el precio que indicas.
          </p>
        )}
        <button
          type="button"
          onClick={() => {
            setEsEjemplo(true);
            setForm(INICIAL);
            lanzar(aQuery(INICIAL));
          }}
          className="min-h-12 rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-strong)] px-3 text-sm font-semibold text-[var(--iw-semantic-text-primary)] hover:bg-[var(--iw-semantic-bg-feature)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--iw-semantic-focus-ring)]"
        >
          Volver al ejemplo
        </button>
      </div>

      <div className={BLOCK}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Select touchSize="field" label="Especie" value={form.especie} onChange={(e) => cambiar({ especie: e.target.value as FeedingSpecies })}>
            {FEEDING_SPECIES.map((s) => (
              <option key={s} value={s}>{SPECIES_LABELS[s].plural}</option>
            ))}
          </Select>
          <Select touchSize="field" label="Etapa" value={form.etapa} onChange={(e) => cambiar({ etapa: e.target.value })}>
            {ETAPAS_DE(form.especie).map((s) => (
              <option key={s.stageKey} value={s.stageKey}>{s.stageLabel}</option>
            ))}
          </Select>
          <Input
            touchSize="field"
            label="Ración por animal (g/día)"
            type="number"
            min={1}
            max={5000}
            suffix="g"
            placeholder={etapaElegida ? String(Math.round((etapaElegida.dailyIntakeMinG + etapaElegida.dailyIntakeMaxG) / 2)) : "125"}
            help={etapaElegida ? `Ventana de la etapa: ${etapaElegida.dailyIntakeMinG}–${etapaElegida.dailyIntakeMaxG} g.` : undefined}
            value={form.gramos}
            onChange={(e) => cambiar({ gramos: e.target.value })}
          />
          <Input
            touchSize="field"
            label="Precio del kilo (COP)"
            type="number"
            min={1}
            max={100000}
            suffix="$"
            placeholder="2800"
            help="Promedio del mercado en tu zona. Tú lo escribes: BioCorral no publica precios."
            value={form.precio}
            onChange={(e) => cambiar({ precio: e.target.value })}
          />
          <Input
            touchSize="field"
            label="Precio de lo que tú crías (COP/kg)"
            type="number"
            min={1}
            max={100000}
            suffix="$"
            placeholder="400"
            help="Cuánto te sale un kilo de tu forraje, tu raíz o tu subproducto. Si lo dejas vacío se valorá como si hubiera que comprarlo, y la mezcla sale sin nada de tu finca."
            value={form.finca}
            onChange={(e) => cambiar({ finca: e.target.value })}
          />
          <Input
            touchSize="field"
            label="Máximo de tu finca en la mezcla (%)"
            type="number"
            min={0}
            /* El tope de la etapa no es decorativo: por encima de él la ración deja de caber en el comedero.
               El motor recorta igual si alguien escribe más, pero un `max` honesto evita prometer 60 %. */
            max={etapaElegida?.freshShareMaxPct ?? 100}
            suffix="%"
            placeholder={etapaElegida?.freshShareMaxPct !== undefined ? String(etapaElegida.freshShareMaxPct) : "20"}
            help={
              etapaElegida?.freshShareMaxPct !== undefined
                ? `La etapa admite hasta ${etapaElegida.freshShareMaxPct} % de alimento fresco o de un paso.`
                : "Cuánto de la mezcla puede salir de lo que produces."
            }
            value={form.fresco}
            onChange={(e) => cambiar({ fresco: e.target.value })}
          />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button touchSize="field" onClick={enviar} disabled={cargando || !form.etapa || !form.precio.trim()}>
            <Wheat className="w-4 h-4" />
            {cargando ? "Calculando…" : "Calcular ración"}
          </Button>
          <p className="text-xs text-[var(--iw-semantic-text-secondary)]">
            {datos
              ? `De ${datos.filasDelMaestro} alimentos del maestro, ${datos.filasConsideradas} pueden entrar a la mezcla de ${SPECIES_LABELS[form.especie].plural}.`
              : "Mezcla de mínimo costo sobre el maestro de alimentos de la plataforma."}
          </p>
        </div>
      </div>

      {error && (
        <div className={`${SUAVE} flex items-start gap-3 border-[var(--iw-semantic-status-danger)]`}>
          <TriangleAlert className="mt-0.5 w-5 h-5 shrink-0 text-[var(--iw-semantic-status-danger)]" />
          <div>
            <p className="text-sm font-semibold text-[var(--iw-semantic-status-danger)]">No se pudo calcular</p>
            <p className="mt-1 text-sm text-[var(--iw-semantic-text-secondary)]">{error}</p>
          </div>
        </div>
      )}

      {cargando && !datos && (
        <div className="grid gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-2xl bg-[var(--iw-semantic-bg-subtle)]" />
          ))}
        </div>
      )}

      {datos && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Ficha
              icon={<Scale className="w-5 h-5" />}
              label={`ración por ${SPECIES_LABELS[datos.especie].singular.toLowerCase()} al día`}
              value={hayMezcla ? `${gramos} g` : "—"}
              nota={hayMezcla ? (compensada
                ? `Sin alimento de tu finca serían ${declarados} g: lo que añades es agua, no comida.`
                : hayForraje
                  ? "La mezcla trae alimento de finca, pero pesa lo mismo que la tabla de la etapa."
                  : "La mezcla es seca: lo que pesa el balde es lo que dice la tabla de la etapa.") : undefined}
            />
            <Ficha
              icon={<Droplet className="w-5 h-5" />}
              label="de esos gramos, lo que realmente alimenta"
              value={secos === null ? "—" : `${secos} g secos`}
              nota={secos === null ? undefined : hayForraje
                ? `El resto, ${agua} g, es el agua del forraje.`
                : `El resto, ${agua} g, es la humedad natural del alimento, no forraje.`}
            />
            <Ficha
              icon={<CircleDollarSign className="w-5 h-5" />}
              label="costo de esa ración al día, al precio que escribiste"
              value={cop(datos.costo?.animalDia)}
              /* El precio del bulto solo sirve acompañado de lo que dura: 40 kg son N días a esta ración, y N
                 es el número con el que se planifica la compra. */
              nota={datos.costo && gramos > 0
                ? `${cop(datos.costo.bulto40)} cuesta un bulto de 40 kg, que alcanza para ${dec(diasBulto)} días`
                : undefined}
            />
            <Ficha
              icon={<Leaf className="w-5 h-5" />}
              label="de la mezcla sale de lo que tú crías"
              value={datos.frescoPctTalCual === null ? "—" : `${dec(datos.frescoPctTalCual)} %`}
            />
          </div>

          {datos.estado === "optimada" && datos.ingesta && !datos.ingesta.dentro && (
            <div className={`${SUAVE} flex items-start gap-3 border-[var(--iw-semantic-status-warning)]`}>
              <TriangleAlert className="mt-0.5 w-5 h-5 shrink-0 text-[var(--iw-semantic-status-warning)]" />
              <div>
                <p className="text-sm font-semibold text-[var(--iw-semantic-text-primary)]">
                  La mezcla cabe, el comedero no
                </p>
                <p className="mt-1 text-sm leading-relaxed text-[var(--iw-semantic-text-primary)]">
                  {datos.ingesta.texto} Para llevar la misma energía que una dieta concentrada hay que echar{" "}
                  {gramos} g, y eso se sale de esa ventana. Bajar el porcentaje de lo que crías es lo que hace
                  viable la ración: la mezcla cumple los rangos por kilo de materia seca, pero a este peso el ave
                  se queda corta de energía.
                </p>
              </div>
            </div>
          )}

          <div className={BLOCK}>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-[var(--iw-semantic-text-primary)]">
                {datos.etapa ?? "Mezcla"}
              </h2>
              {datos.estado === "optimada" && <Badge color="success">mezcla encontrada</Badge>}
              {datos.estado === "infeasible" && <Badge color="danger">no hay mezcla posible</Badge>}
              {datos.estado === "sin_candidatos" && <Badge color="warning">sin filas valorables</Badge>}
            </div>
            {datos.motivo && (
              <p className="mt-2 text-sm text-[var(--iw-semantic-status-danger)]">{datos.motivo}</p>
            )}
            {datos.estado === "optimada" && datos.mezcla.length > 0 && (
              <>
                <p className="mt-1 text-sm text-[var(--iw-semantic-text-secondary)]">
                  {gramos} g por animal al día se pesan así, en el orden en que se echan al mezclador.
                  {compensada && secos !== null && ` Son ${gramos} g en vez de ${declarados} porque lo que crías sale`
                    + ` con agua: de este peso, ${secos} g son materia seca y ${agua} g agua.`}
                </p>
                <div className="mt-3">
                  {/* Encabezados cortos y densos: a 320 px la columna de gramos es la que se pesa en el galpón y no
                      puede quedar detrás de un desplazamiento horizontal. */}
                  <Table headers={["Ingrediente", "% mezcla", "g/día"]} densa>
                    {datos.mezcla.map((l, i) => (
                      <tr key={`${l.nombre}-${i}`}>
                        <td className="px-2 py-2.5 font-medium sm:px-4">
                          {l.nombre}
                          {/* Marcado en texto, no solo con color ni solo con el icono: es la fila que dice si hay
                              que comprarla o si sale de lo que uno cría. */}
                          {l.deLaFinca && (
                            <span className="mt-0.5 flex items-center gap-1 text-xs font-normal text-[var(--iw-semantic-action-primary)]">
                              <Leaf aria-hidden="true" className="h-3.5 w-3.5" />
                              de tu finca
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-2.5 sm:px-4">{dec(l.participacionTalCualPct)} %</td>
                        <td className="px-2 py-2.5 sm:px-4">{dec(l.gramosPorAnimalDia)} g</td>
                      </tr>
                    ))}
                    <tr className="border-t border-[var(--iw-semantic-border-default)]">
                      <td className="px-2 py-2.5 font-semibold sm:px-4">La mezcla completa</td>
                      <td className="px-2 py-2.5 font-semibold sm:px-4">100 %</td>
                      <td className="px-2 py-2.5 font-semibold tabular-nums sm:px-4">{dec(totalGramos)} g</td>
                    </tr>
                  </Table>
                </div>
                {datos.frescoPctTalCual === 0 && !form.finca.trim() && (
                  <p className="mt-3 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
                    Salió 0 % de tu finca porque no dijiste cuánto te cuesta producir tu alimento: valorado al mismo
                    precio del saco, un kilo de hoja rinde menos materia seca y el calculador prefiere comprar. Escribe
                    «Precio de lo que tú crías» y verás qué parte de esta mezcla puedes cubrir criándola.
                  </p>
                )}
              </>
            )}
            <ul className="mt-4 space-y-2 text-sm text-[var(--iw-semantic-text-secondary)]">
              {datos.supuestos.map((s) => (
                <li key={s} className="flex gap-2">
                  <TriangleAlert className="mt-0.5 w-4 h-4 shrink-0 text-[var(--iw-semantic-status-warning)]" />
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className={SUAVE}>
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
                className="inline-flex min-h-12 items-center rounded-[var(--iw-radius-control)] bg-[var(--iw-semantic-action-primary)] px-4 text-sm font-bold text-[var(--iw-semantic-action-primary-text)] hover:bg-[var(--iw-semantic-action-primary-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--iw-semantic-focus-ring)]"
              >
                Crear mi granja gratis
              </Link>
              <Link
                href="/planes"
                className="inline-flex min-h-12 items-center text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4"
              >
                Comparar planes
              </Link>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Ficha({ icon, label, value, nota }: { icon: React.ReactNode; label: string; value: string; nota?: string }) {
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-[var(--iw-radius-card)] border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-4">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-feature)] text-[var(--iw-semantic-action-primary)]">
        <span aria-hidden="true">{icon}</span>
      </span>
      <div className="min-w-0">
        <p className="text-xs leading-snug text-[var(--iw-semantic-text-secondary)]">{label}</p>
        <p className="font-display text-xl font-bold tabular-nums text-[var(--iw-semantic-text-primary)]">{value}</p>
        {nota && <p className="mt-0.5 text-xs leading-snug text-[var(--iw-semantic-text-secondary)]">{nota}</p>}
      </div>
    </div>
  );
}
