"use client";

/**
 * Pantalla del formulador: qué especie, qué etapa, qué tengo — y la mezcla sale sola.
 *
 * Todo lo que aquí se muestra viene de `/api/formulador/dieta`, es decir de la BD de la granja. Cuando el motor
 * no puede afirmar un número, la pantalla muestra «—» y su motivo. La trazabilidad de cada cifra (qué ficha lo
 * afirmó, qué cláusula del catálogo lo respalda) no se pinta acá: vive en la ficha del saco y en la pantalla de
 * maestro de alimentos, donde sí se corrige.
 *
 * La interfaz es la de la calculadora pública (`src/components/racion`): las tres tarjetas del resultado, la
 * barra de proporción, el ingrediente en una línea con su precio editable y su botón quitar, y la
 * franja del método al pie. Lo que solo tiene la cuenta —el perfil nutricional, qué conseguir,
 * cuánto rinde— va debajo, y ningún número de la pantalla se formatea por su lado.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Calculator, Drumstick, Egg, TriangleAlert, Wheat } from "lucide-react";
import { Badge, Button, Card, EmptyState, PageHeader, Select, Table } from "@/components/ui";
import { apiFetch } from "@/lib/fetch";
import { canPerformAction } from "@/lib/rbac";
import { useAppRole } from "@/lib/useAppRole";
import { NUTRITION_STAGES } from "@/lib/configuration/nutrition-master";
import { FEEDING_SPECIES, SPECIES_LABELS, unidadDe, isFeedingSpecies, type FeedingSpecies } from "@/lib/species";
import type { BloqueConversion, ResultadoCalculadora } from "@/lib/feeding/diet-calculator";
import type { RespuestaFormulador } from "@/lib/feeding/diet-options";
import { costoAnimalDia, resumenRebano } from "@/lib/feeding/racion-rebano";
import { remediosProbados } from "@/lib/feeding/remedios";
import { useCatalogoAlimentos } from "@/lib/feeding/catalogo-alimentos-client";
import { concentracion, decimal, entero, leerEntero, moneda } from "@/lib/numeros-es-co";
import { leerParesDePrecio, levantarExclusiones } from "@/lib/feeding/diet-query";
import { FeedPicker } from "@/components/FeedPicker";
import { BOTON_REMEDIO, CampoNumero, SelloMezcla } from "@/components/racion/Campo";
import { FranjaMetodo } from "@/components/racion/FranjaMetodo";
import { OpcionesModal, type VariantePresentable } from "@/components/racion/OpcionesModal";
import { BarraMezcla, ListaIngredientes, type FilaIngrediente } from "@/components/racion/ListaIngredientes";
import { ListaExcluidos } from "@/components/racion/ListaExcluidos";
import { TarjetasResumen } from "@/components/racion/TarjetasResumen";
import { PerfilMezcla } from "@/components/racion/PerfilMezcla";
import { cifrasDelPerfil } from "@/lib/feeding/perfil-mezcla";

/**
 * El redactor por rol (`src/lib/api-handler.ts`) elimina la clave entera cuando el usuario no lee finanzas, así
 * que en el navegador llega `undefined` aunque el tipo la declare obligatoria.
 */
const opt = (v: number | undefined): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** `IG-013:1900,ig-045:3500` → `{ "IG-013": 1900, "IG-045": 3500 }`, la misma gramática que lee la ruta. */
const preciosDeUrl = (crudo: string | null): Record<string, number> => leerParesDePrecio(crudo) ?? {};

interface Formulario {
  especie: FeedingSpecies;
  etapa: string;
  gramos: number | null;
  fresco: number | null;
  /** Tope de LO CRIADO ACÁ, seco o fresco (`tope=`). Va aparte de `fresco`: son dos preguntas distintas. */
  tope: number | null;
  /** $/kg de lo que la finca cría y no tiene costo en bodega (`finca=`). */
  finca: number | null;
  precio: number | null;
  /** Cuántos animales hay en el lote: no entra al cálculo, solo escala las tarjetas. */
  animales: number | null;
  sinReferencia: boolean;
  /** Lo que el productor tiene o quiere usar: las candidatas de la mezcla. Vacío = todo el maestro. */
  marcados: string[];
  /** Subconjunto de `marcados` con sello «a veces»: se prefiere, no se exige. */
  estacionales: string[];
  /**
   * Origen declarado fila por fila: `producidos` lo crías tú, `comprados` lo compras. Manda sobre la deducción
   * del catálogo, que mira cuánta agua trae el bocado y no de quién es; si una fila cayera en las dos listas,
   * gana `comprados` porque es la afirmación que cuesta plata.
   */
  producidos: string[];
  comprados: string[];
  /** Precio por kilo escrito fila por fila (`IG-### → 1900`): entra al optimizador, no solo a la etiqueta. */
  precios: Record<string, number>;
  /** Filas sacadas del plato con «Quitar»: id del maestro o clave del saco. */
  excluidos: string[];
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
    gramos: leerEntero(params.get("gramos")),
    fresco: leerEntero(params.get("fresco")),
    tope: leerEntero(params.get("tope")),
    finca: leerEntero(params.get("finca")),
    precio: leerEntero(params.get("precio")),
    animales: leerEntero(params.get("animales")),
    sinReferencia: params.get("sinReferencia") === "1",
    // Sin `disponibles` en la URL manda la precarga de bodega (spec §6.1): lo que la granja ya compra.
    marcados: listaDeIds(params.get("disponibles")) ?? idsDeBodega,
    estacionales: listaDeIds(params.get("estacionales")) ?? [],
    producidos: listaDeIds(params.get("producidos")) ?? [],
    comprados: listaDeIds(params.get("comprados")) ?? [],
    precios: preciosDeUrl(params.get("precios")),
    excluidos: listaDeIds(params.get("excluidos")) ?? [],
  };
}

function aQuery(f: Formulario, verOpciones: boolean): string {
  const q = new URLSearchParams({ especie: f.especie, etapa: f.etapa });
  if (f.gramos !== null) q.set("gramos", String(f.gramos));
  if (f.fresco !== null) q.set("fresco", String(f.fresco));
  if (f.tope !== null) q.set("tope", String(f.tope));
  if (f.finca !== null) q.set("finca", String(f.finca));
  if (f.precio !== null) q.set("precio", String(f.precio));
  // El lote viaja para no perderse al recargar, pero la ruta lo ignora: no cambia la mezcla, solo la lectura.
  if (f.animales !== null) q.set("animales", String(f.animales));
  if (f.sinReferencia) q.set("sinReferencia", "1");
  if (f.marcados.length > 0) q.set("disponibles", f.marcados.join(","));
  if (f.estacionales.length > 0) q.set("estacionales", f.estacionales.join(","));
  const precios = Object.entries(f.precios).filter(([, v]) => v >= 1).map(([id, v]) => `${id}:${v}`);
  if (precios.length > 0) q.set("precios", precios.join(","));
  if (f.excluidos.length > 0) q.set("excluidos", f.excluidos.join(","));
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
  // Las variantes se presentan en ventana aparte, con la explicación de qué son: en línea se perdían entre los
  // párrafos del resultado y nadie las confrontaba con la mezcla principal.
  const [opcionesAbiertas, setOpcionesAbiertas] = useState(false);
  const variantesPrevias = useRef(0);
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

  /** Nombres del maestro para «Quitados de la mezcla»: ya están en caché porque el buscador las pidió igual. */
  const { filas: candidatas } = useCatalogoAlimentos(form.especie);
  const unidad = unidadDe(form.especie);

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

  /** Cambia lo que haga falta y recalcula: el precio, el quitar y el devolver son acciones deliberadas. */
  const lanzarCon = (changes: Partial<Formulario>) => {
    const siguiente = { ...form, ...changes };
    setForm(siguiente);
    lanzar(aQuery(siguiente, verOpciones));
  };

  const calcular = useCallback(() => {
    lanzar(aQuery(form, verOpciones));
  }, [form, verOpciones, lanzar]);

  const cambiarEspecie = (especie: FeedingSpecies) => {
    setForm((f) => ({ ...f, especie, etapa: ETAPAS_DE(especie)[0]?.stageKey ?? "" }));
  };

  /** El lote no cambia la mezcla —solo multiplica las tarjetas—, así que se guarda en la URL sin relanzar. */
  const fijarAnimales = (valor: number | null) => {
    const siguiente = { ...form, animales: valor };
    setForm(siguiente);
    router.replace(`/formulador?${aQuery(siguiente, verOpciones)}`, { scroll: false });
  };

  const cambiarDespensa = (marcados: string[], estacionales: string[]) => {
    // Re-agregar una clase levanta su exclusión de fila: si no, la casilla queda marcada y el alimento sigue
    // fuera, que es la trampa que esta pantalla no puede tener. La clave excluida puede ser un saco, y un saco
    // recién quitado ya no está en la mezcla: el cruce saco→clase hay que buscarlo también en los descartes.
    const excluidos = levantarExclusiones({
      excluidos: form.excluidos,
      marcados,
      lineas: datos?.formulacion.lineas,
      descartes: datos?.descartes,
      excluidas: datos?.formulacion.excluidas,
    });
    // La marca de origen sigue a la fila, no al productor que la borró de la lista: si mañana vuelve a agregar
    // el maíz, hay que volver a deducir (o a que él la marque), no aplicar un sello de una fila que no está.
    const quedan = new Set(marcados);
    setForm((f) => ({
      ...f,
      marcados,
      estacionales,
      excluidos,
      producidos: f.producidos.filter((id) => quedan.has(id)),
      comprados: f.comprados.filter((id) => quedan.has(id)),
    }));
  };

  /**
   * Origen declarado desde «Tu lista»: las dos listas se excluyen, así que marcar uno desmarca el otro. No se
   * relanza la mezcla por acá —el botón de calcular es el que la trae—, solo se guarda el sello en la URL.
   */
  const marcarOrigen = (id: string, criado: boolean) => {
    setForm((f) => ({
      ...f,
      producidos: criado ? [...new Set([...f.producidos, id])] : f.producidos.filter((x) => x !== id),
      comprados: criado ? f.comprados.filter((x) => x !== id) : [...new Set([...f.comprados, id])],
    }));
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
    lanzarCon({ marcados, estacionales });
  };

  /** La capa de opciones es perezosa: se calcula solo cuando el productor la pide. */
  const pedirOpciones = () => {
    setVerOpciones(true);
    lanzar(aQuery(form, true));
  };

  const fijarPrecio = (clase: string, valor: number | null) => {
    const precios = { ...form.precios };
    if (valor === null) delete precios[clase];
    else precios[clase] = valor;
    lanzarCon({ precios });
  };

  const quitarFila = (clave: string) => lanzarCon({ excluidos: [...new Set([...form.excluidos, clave])] });

  /** Devolver una fila quitada de la tarjeta. Sin este camino la exclusión era invisible y sin vuelta. */
  const devolverFila = (clave: string) => lanzarCon({ excluidos: form.excluidos.filter((x) => x !== clave) });
  const devolverTodas = () => lanzarCon({ excluidos: [] });

  const etapaElegida = ETAPAS_DE(form.especie).find((s) => s.stageKey === form.etapa) ?? null;
  const gramos = Math.round(datos?.consumoDiarioGTalCual ?? 0);
  const secos = datos?.materiaSecaDiaG == null ? null : Math.round(datos.materiaSecaDiaG);
  const gramosPorAve = useMemo(() => {
    const mapa = new Map<string, number>();
    for (const g of datos?.formulacion.gramosPorAnimal ?? []) mapa.set(g.ig, g.gramosTalCual);
    return mapa;
  }, [datos]);

  /** Las variantes ya calculadas, reducidas a lo que la ventana muestra: renglones, plato y costo. */
  const variantes = useMemo<VariantePresentable[]>(
    () => (datos?.opciones ?? []).map((o) => ({
      clave: o.clave,
      titulo: o.titulo,
      motivo: o.motivo,
      mezcla: o.resultado
        ? o.resultado.formulacion.lineas.map(({ nombre, participacionTalCualPct }) => ({
          nombre,
          participacionTalCualPct,
        }))
        : null,
      costoKilo: o.resultado ? opt(o.resultado.formulacion.perfil?.costoKgTalCual) : null,
      costoAnimalDia: null,
    })),
    [datos],
  );

  useEffect(() => {
    // Se abre la primera vez que llegan —el productor acaba de pedir «Ver otras mezclas»— y después queda el
    // botón: cerrarla y seguir editando no debe volver a abrirla encima.
    const n = datos?.opciones.length ?? 0;
    if (n > 0 && variantesPrevias.current === 0) setOpcionesAbiertas(true);
    variantesPrevias.current = n;
  }, [datos]);

  /**
   * Los precios con los que se calculó lo que está en pantalla, no los que se están digitando ahora: si la
   * tarjeta mostrara el número del formulario, afirmaría una mezcla que el motor nunca vio.
   */
  const preciosEnPantalla = useMemo(
    () => preciosDeUrl(consulta ? new URLSearchParams(consulta).get("precios") : null),
    [consulta],
  );

  const perfil = datos?.formulacion.perfil ?? null;
  const hayMezcla = datos?.formulacion.estado === "optimada";
  const origenes = datos?.origenes.porIngrediente ?? {};
  const formulacion = datos?.formulacion;
  const ingesta = datos?.ingesta ?? null;

  /** El puente fresco/seco y los datos prestados, indexados por fila: la tarjeta los muestra junto al nombre. */
  const conversiones = new Map((formulacion?.conversiones ?? []).map((c) => [c.ig, c]));
  const imputados = new Map<string, string[]>();
  for (const e of formulacion?.estimados ?? []) {
    imputados.set(e.ig, [...(imputados.get(e.ig) ?? []), e.campo]);
  }
  /**
   * La mezcla como la consume la espina compartida. `id` es la clave real de la fila —dos sacos de la misma
   * clase son dos filas—; `precioId` es la clase del maestro, lo único que admite `precios=`.
   */
  const filas: FilaIngrediente[] = (formulacion?.lineas ?? []).map((l) => ({
    id: l.ig,
    precioId: l.clase,
    nombre: l.nombre,
    pct: l.participacionTalCualPct,
    gramos: gramosPorAve.get(l.ig) ?? 0,
    // Origen resuelto por el motor —marca del productor, despensa o deducción—, no la categoría.
    deLaFinca: l.deLaFinca,
    precioKg: opt(l.precioKgTalCual),
    // El saco ya dice cuánto costó: ofrecer editar ese número sería prometer cambiar algo que manda la bodega.
    editable: puedeVerCostos && l.clase !== null && origenes[l.ig]?.precioDeBodega !== true,
    declarado: l.clase === null ? null : preciosEnPantalla[l.clase] ?? null,
    costoKgMs: opt(l.costoPorKilogramoMateriaSeca),
    frescoKgPorKgTalCual: conversiones.get(l.ig)?.frescoKgPorKgTalCual ?? null,
    nombreFresco: conversiones.get(l.ig)?.nombreFresco ?? null,
    requiereProceso: conversiones.get(l.ig)?.requiereProceso ?? false,
    camposEstimados: imputados.get(l.ig) ?? [],
  }));

  /**
   * El origen con el que el motor calculó cada fila que entró, indexado por clase del maestro: `disponibles` va
   * por clase y la respuesta viene por fila (un saco y su clase son dos claves), así que el chip de «Tu lista»
   * necesita este puente para no contradecir la mezcla.
   */
  const origenEnMezcla: Record<string, boolean> = {};
  for (const l of formulacion?.lineas ?? []) {
    if (l.clase !== null) origenEnMezcla[l.clase] = l.deLaFinca;
  }

  /**
   * Los quitados de las tarjetas, con nombre: la exclusión puede estar escrita como clave de saco o como código
   * del maestro, y el mapa se arma con las cuatro listas que la respuesta ya trae para no prometer un nombre que
   * el motor nunca vio. Sin nombre propio se mostraría el código, que al productor no le dice qué devolvió.
   */
  const quitados = useMemo(() => {
    const nombreDe = new Map<string, string>();
    const poner = (clave: string | null | undefined, nombre: string) => {
      if (clave && !nombreDe.has(clave)) nombreDe.set(clave, nombre);
    };
    for (const c of candidatas) poner(c.id, c.nombre);
    for (const l of formulacion?.lineas ?? []) { poner(l.ig, l.nombre); poner(l.clase, l.nombre); }
    for (const e of formulacion?.excluidas ?? []) { poner(e.ig, e.nombre); poner(e.clase, e.nombre); }
    for (const d of datos?.descartes ?? []) { poner(d.ig, d.nombre); poner(d.clase, d.nombre); }
    return form.excluidos.map((id) => ({ id, nombre: nombreDe.get(id) ?? id }));
  }, [form.excluidos, candidatas, formulacion, datos]);

  const kilo = perfil ? opt(perfil.costoKgTalCual) : null;
  const costo = !hayMezcla || kilo === null ? null : { kilo, animalDia: costoAnimalDia(kilo, gramos) };
  const gramosDe = (deLaFinca: boolean) =>
    filas.filter((f) => f.deLaFinca === deLaFinca).reduce((s, f) => s + f.gramos, 0);
  /** El peso del lote se escala aunque el rol no lea precios; la plata simplemente no viaja (`resumenRebano`). */
  const lote =
    hayMezcla && perfil && form.animales !== null
      ? resumenRebano({
          costoAnimalDia: costo?.animalDia ?? null,
          gramos: { compra: gramosDe(false), finca: gramosDe(true) },
          cuotaFincaCosto: perfil.cuotaFincaCosto,
          animales: form.animales,
        })
      : null;

  /** Cuántos rangos de la etapa no se alcanzaron: «cumple» o «no alcanzan», dicho con las métricas por nombre. */
  const fuera = (formulacion?.restricciones ?? []).filter((r) => r.obtenido !== null
    && ((r.min !== null && r.obtenido < r.min - 1e-6) || (r.max !== null && r.obtenido > r.max + 1e-6)));

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Almacén · Alimentación"
        title="Calculadora de raciones"
        description="Dime qué tienes y te digo qué mezclar, cuánto dar y cuánto cuesta. Si algo falta, lo nombra."
        icon={<Calculator className="w-6 h-6" />}
      />

      <Card>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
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
          <CampoNumero
            label={`Cantidad de ${unidad.plural}`}
            sufijo={unidad.plural}
            step={5}
            min={1}
            max={100000}
            ejemplo="30"
            value={form.animales}
            onChange={fijarAnimales}
          />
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
            producidos={form.producidos}
            comprados={form.comprados}
            onOrigen={marcarOrigen}
            origenEnMezcla={origenEnMezcla}
          />
        </div>
        <details className="mt-4">
          <summary className="cursor-pointer text-sm font-semibold text-[var(--iw-semantic-text-primary)]">
            Ajustes
          </summary>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <CampoNumero
              label="Ración por ave (g/día)"
              sufijo="g"
              min={1}
              max={5000}
              ejemplo={etapaElegida ? String(Math.round((etapaElegida.dailyIntakeMinG + etapaElegida.dailyIntakeMaxG) / 2)) : "125"}
              ayuda={etapaElegida
                ? `Ventana de la etapa: ${etapaElegida.dailyIntakeMinG}–${etapaElegida.dailyIntakeMaxG} g.`
                : undefined}
              value={form.gramos}
              onChange={(v) => setForm((f) => ({ ...f, gramos: v }))}
            />
            <CampoNumero
              label="Tope de lo tuyo (% tal cual)"
              sufijo="%"
              min={0}
              max={100}
              ejemplo="Sin tope"
              ayuda="Cuánto del peso del plato puede salir de lo que crías, seco o fresco —tu maíz, tu sorgo, un deshidratado tuyo, además del forraje. Manda sobre lo que el optimizador preferiría; el cálculo base no lo impone."
              value={form.tope}
              onChange={(v) => setForm((f) => ({ ...f, tope: v }))}
            />
            <CampoNumero
              label="Tope de fresco (% tal cual)"
              sufijo="%"
              min={0}
              max={100}
              ejemplo={etapaElegida ? String(etapaElegida.freshShareMaxPct ?? 20) : "20"}
              ayuda="Cuánto del plato puede ser alimento con agua. Es aparte del tope de lo tuyo: comprar forraje no lo vuelve criado acá, y criar grano tampoco lo vuelve fresco."
              value={form.fresco}
              onChange={(v) => setForm((f) => ({ ...f, fresco: v }))}
            />
            <CampoNumero
              label="Kilo de lo que crías"
              prefijo="$"
              sufijo="/kg"
              min={1}
              max={100000}
              ejemplo="Solo si no tiene costo en bodega"
              ayuda="Se usa para las filas marcadas «de la finca» que no tienen costo registrado. Sin él, lo criado se valora al precio de referencia, como si hubiera que comprarlo."
              value={form.finca}
              onChange={(v) => setForm((f) => ({ ...f, finca: v }))}
            />
            <CampoNumero
              label="Precio de referencia (kg)"
              prefijo="$"
              sufijo="/kg"
              min={1}
              max={100000}
              ejemplo="Solo si no hay precio en bodega"
              ayuda="Se usa únicamente para las filas sin precio de bodega y queda declarado como supuesto, no como cifra de compra."
              value={form.precio}
              onChange={(v) => setForm((f) => ({ ...f, precio: v }))}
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
        <div className="grid gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-32 animate-pulse rounded-[var(--iw-radius-card)] bg-[var(--iw-semantic-bg-subtle)]" />
          ))}
        </div>
      )}

      {datos && formulacion && (
        <>
          <Card>
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="border-b-4 border-[var(--iw-semantic-action-primary)] pb-2 font-display text-2xl font-bold text-[var(--iw-semantic-text-primary)]">
                  Tu mezcla para: {datos.etapa?.stageLabel ?? "sin etapa declarada"}
                </h2>
                <SelloMezcla estado={formulacion.estado} />
              </div>

              {formulacion.motivo && (
                <p className="text-sm leading-relaxed text-[var(--iw-semantic-status-warning)]">{formulacion.motivo}</p>
              )}

              <TarjetasResumen
                hayMezcla={hayMezcla}
                unidad={unidad}
                gramos={gramos}
                animales={form.animales}
                costo={costo}
                lote={lote}
                sinMezcla="Falta la mezcla para poder pesarla."
                sinLote="Escribe cuántos tienes, arriba junto a la etapa."
                sinCosto={puedeVerCostos ? "Sin dato de costo." : "Tu rol no ve los precios de compra."}
                fincaNoDeclarada={false}
              />

              {hayMezcla && filas.length > 0 && (
                <>
                  <BarraMezcla filas={filas} />
                  <ListaIngredientes
                    filas={filas}
                    unidad={unidad}
                    animales={form.animales}
                    onPrecio={fijarPrecio}
                    onQuitar={quitarFila}
                    editarPrecio
                  />
                </>
              )}

              {/* Fuera del condicional del plato: si el productor quitó la última fila, la lista es lo único que
                  le queda para deshacer el quite. */}
              <ListaExcluidos filas={quitados} onDevolver={devolverFila} onDevolverTodos={devolverTodas} />

              {ingesta && (
                <p
                  className={
                    ingesta.dentro
                      ? "text-sm text-[var(--iw-semantic-status-success)]"
                      : `rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-status-warning)] `
                        + `bg-[var(--iw-semantic-bg-subtle)] p-3 text-sm leading-relaxed text-[var(--iw-semantic-text-primary)]`
                  }
                >
                  {!ingesta.dentro && <b>La mezcla cabe, el comedero no. </b>}
                  {ingesta.texto}
                </p>
              )}

              {hayMezcla && formulacion.restricciones.length > 0 && (
                <p
                  className={`text-sm ${fuera.length === 0
                    ? "text-[var(--iw-semantic-status-success)]"
                    : "text-[var(--iw-semantic-status-warning)]"}`}
                >
                  {fuera.length === 0
                    ? `Cumple los ${entero(formulacion.restricciones.length)} rangos de la etapa.`
                    : `No alcanzan: ${fuera.map((r) => r.metrica).join(", ")}.`}
                </p>
              )}

              {hayMezcla && formulacion.perfil && (
                <details>
                  <summary className="cursor-pointer text-sm font-semibold text-[var(--iw-semantic-text-primary)]">
                    Perfil de la mezcla
                  </summary>
                  <PerfilMezcla
                    perfil={cifrasDelPerfil(formulacion.perfil)}
                    unidad={unidad}
                    materiaSecaDiaG={datos.materiaSecaDiaG}
                    frescoPct={formulacion.perfil.frescoPctTalCual}
                    fincaPct={formulacion.perfil.fincaPctTalCual}
                    densidad="grilla"
                    costoKgTalCual={puedeVerCostos ? formulacion.perfil.costoKgTalCual : null}
                  />
                </details>
              )}

              {formulacion.restricciones.length > 0 && (
                <details>
                  <summary className="cursor-pointer text-sm font-semibold text-[var(--iw-semantic-text-primary)]">
                    Comparación contra la etapa
                  </summary>
                  <div className="mt-3">
                    <Table headers={["Métrica", "Mínimo", "Máximo", "La ración"]}>
                      {formulacion.restricciones.map((r, i) => (
                        // Dos sacos de la misma clase topan con el mismo texto («tope de IG-004»): la etiqueta es
                        // para leerla, el índice es lo que hace única la fila.
                        <tr key={`${r.metrica}-${i}`}>
                          <td className="px-4 py-2.5 font-medium">{r.metrica}</td>
                          <td className="px-4 py-2.5">{r.min === null ? "—" : concentracion(r.min)}</td>
                          <td className="px-4 py-2.5">{r.max === null ? "—" : concentracion(r.max)}</td>
                          <td className="px-4 py-2.5">{concentracion(r.obtenido)}</td>
                        </tr>
                      ))}
                    </Table>
                  </div>
                </details>
              )}
            </div>
          </Card>

          {datos.porConseguir.length > 0 && (
            <Card>
              <h2 className="text-lg font-semibold text-[var(--iw-semantic-text-primary)]">Qué hay que conseguir</h2>
              <p className="mt-1 text-sm text-[var(--iw-semantic-text-secondary)]">
                {hayMezcla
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
                        {decimal(c.fraccionMateriaSecaPct)} % de la mezcla
                      </span>
                    )}
                    <p className="mt-1 text-[var(--iw-semantic-text-secondary)]">{c.motivo}</p>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {/* `opciones` también abre la card: con la mezcla limpia no había ni faltantes ni sugerencias, y el
              botón «Ver otras mezclas» pedía un cálculo que la pantalla no tenía dónde mostrar. */}
          {(datos.noEntraron.length > 0 || datos.sugerencias.length > 0 || datos.opciones.length > 0) && (
            <Card>
              <h2 className="text-lg font-semibold text-[var(--iw-semantic-text-primary)]">Qué puedes cambiar</h2>
              <Faltantes
                titulo={`Marcados que no cupieron (${entero(datos.noEntraron.length)})`}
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
                          <div key={accion} className="mt-2">
                            <button type="button" onClick={() => aplicarRemedio(s.ig, accion)} className={BOTON_REMEDIO}>
                              {accion === "a_veces" ? "Darlo solo a veces" : "Quitar de mi lista"}
                            </button>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div className="mt-4">
                <Button variant="secondary" onClick={pedirOpciones} disabled={datos.opciones.length > 0}>
                  Ver otras mezclas
                </Button>
                {datos.opciones.length > 0 ? (
                  <Button variant="secondary" className="ml-2" onClick={() => setOpcionesAbiertas(true)}>
                    Ver las {datos.opciones.length} alternativas
                  </Button>
                ) : null}
                <OpcionesModal
                  abierto={opcionesAbiertas}
                  onCerrar={() => setOpcionesAbiertas(false)}
                  opciones={variantes}
                  puedeVerCostos={puedeVerCostos}
                />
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
          </Card>

          <FranjaMetodo
            tasacion={puedeVerCostos
              ? `con el precio de tus fichas${Object.keys(preciosEnPantalla).length > 0
                ? ` y los ${entero(Object.keys(preciosEnPantalla).length)} precios que escribiste sobre el catálogo`
                : ""}`
              : "con el precio de tus fichas"}
            gramos={gramos}
            secos={secos}
            supuestos={formulacion.supuestos}
          />
        </>
      )}
    </div>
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
        {e ? <Badge color="success">{concentracion(e.fcrEstimada)}</Badge> : <Badge color="neutral">—</Badge>}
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
                {moneda(bloque.costoKiloProducto)}</span>
            </p>
          )}
          {bloque.gramosDiaEquivalente !== null && (
            <p>{decimal(bloque.gramosDiaEquivalente)} g/día entregarían la misma energía que la dieta medida.</p>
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
              {concentracion(bloque.referencia.fcr)} ({bloque.referencia.fuente}).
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
