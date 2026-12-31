"use client";

/**
 * La tabla de datos de UN alimento, abierta desde «Mis alimentos» del formulador.
 *
 * No se escribió una ficha nueva: `FeedFichaModal` ya muestra los números del saco, los del maestro que lo
 * respalda y la cita de cada uno (`describeValueProvenance`), y está en uso en inventarios, almacén, captura
 * rápida y el explorador del catálogo. Duplicarla sería tener dos versiones de «de dónde sale este dato», que
 * es justamente la pregunta que el productor hace cuando la mezcla sale cara.
 *
 * Lo que faltaba era la parte de **actualizar**. La autoridad para escribir un saco es
 * `PUT /api/produccion/alimentacion`, que ya valida cada campo, ya distingue «no enviado» de «borrado» y ya
 * devuelve el nutriente borrado al maestro; esta hoja es la cara visible en el cliente de ese contrato, no un
 * segundo motor de conversión. Por eso solo expone las columnas que el formulador consume: precio, stock,
 * mínimo, proveedor y los ocho nutrientes.
 *
 * Se manda solo lo que se tocó. El `PUT` trata clave ausente como «no tocar» y `null` como «borrar», así que
 * reenviar el formulario entero borraría el proveedor de un saco a quien solo vino a corregir la proteína.
 *
 * El maestro se ve y no se edita acá. `MaestroAlimentosTable` es una tabla controlada que escribe con
 * `expectedUpdatedAt` y exige fuente en cada número; reimplementar ese control dentro del calculador partiría la
 * curaduría en dos pantallas que se pisan. Quien puede curar el maestro recibe el enlace a su pantalla.
 */
import { useState } from "react";
import { FeedFichaModal, type FeedFichaRecord } from "@/components/feeding/FeedFichaModal";
import { CampoCifra } from "@/components/racion/Campo";
import { Button, Modal } from "@/components/ui";
import { decimal, moneda } from "@/lib/numeros-es-co";
import { normalizeFeedQuantityToKg } from "@/lib/feeding/units";

/**
 * Lo que se manda al saco. La pantalla que guarda arma el cuerpo con SOLO las claves cambiadas: ausente = el
 * `PUT` no toca la columna, `null` = la borra y el campo vuelve al maestro (`fuenteTrasEditar` en la ruta).
 */
export interface CambiosSaco {
  costPerUnit?: number | null;
  currentStock?: number | null;
  minStock?: number | null;
  supplier?: string | null;
  dryMatterPct?: number | null;
  crudeProteinPct?: number | null;
  energyKcalKgDm?: number | null;
  calciumDmPct?: number | null;
  availablePhosphorusDmPct?: number | null;
  lysineDigDmPct?: number | null;
  metCysDigDmPct?: number | null;
  crudeFiberDmPct?: number | null;
}

/** `""` = el productor vació el campo (se manda `null`); número = se manda ese número. */
type Borrador = Record<string, number | string>;

/**
 * Las columnas que en la BD no admiten vacío (`schema.ts:382-384`, `notNull().default("0")`) y que el `PUT` lee
 * con `?? existente`: mandarle `null` no borra nada, el servidor lo toma como «no tocado» y la pantalla estaría
 * prometiendo un borrado falso. Vacío se escribe como `0`, que para el precio significa justamente «sin precio en
 * bodega» (`ficha-repository` solo tasa si `costo > 0`) y para el stock es el piso válido.
 */
const CERO_AL_BORRAR = new Set(["costPerUnit", "currentStock", "minStock"]);

type ColumnaNutriente = keyof Pick<
  CambiosSaco,
  "dryMatterPct" | "crudeProteinPct" | "energyKcalKgDm" | "calciumDmPct" | "availablePhosphorusDmPct"
    | "crudeFiberDmPct" | "lysineDigDmPct" | "metCysDigDmPct"
>;

/** Las ocho columnas que el optimizador lee del saco, dichas como las dice la finca. */
const NUTRIENTES: Array<{ columna: ColumnaNutriente; etiqueta: string; sufijo: string }> = [
  { columna: "dryMatterPct", etiqueta: "Materia seca", sufijo: "%" },
  { columna: "crudeProteinPct", etiqueta: "Proteína cruda", sufijo: "%" },
  { columna: "energyKcalKgDm", etiqueta: "Energía", sufijo: "kcal/kg" },
  { columna: "calciumDmPct", etiqueta: "Calcio", sufijo: "%" },
  { columna: "availablePhosphorusDmPct", etiqueta: "Fósforo disp.", sufijo: "%" },
  { columna: "crudeFiberDmPct", etiqueta: "Fibra", sufijo: "%" },
  { columna: "lysineDigDmPct", etiqueta: "Lisina", sufijo: "%" },
  { columna: "metCysDigDmPct", etiqueta: "Met+cist", sufijo: "%" },
];

function numeroDe(v: string | number | null | undefined): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/** `""` en el borrador: el número no estaba escrito, o el productor lo borró. */
function cifraDe(v: string | number | null | undefined): number | string {
  return numeroDe(v) ?? "";
}

export function FichaAlimento(props: {
  /** `null` cierra la ficha. La fila sin saco se pasa igual: `standardCatalogId` hace que el maestro la llene. */
  feed: FeedFichaRecord | null;
  puedeVerCostos: boolean;
  /** Puede escribir inventario. Sin saco no hay editor: lo que no existe en la finca no se corrige, se registra. */
  puedeEditar: boolean;
  /** Admin de plataforma: el enlace va a `/configuracion/maestro-alimentos`, que es donde el maestro se cura. */
  puedeCurarMaestro: boolean;
  onCerrar: () => void;
  /** Escribe el saco y devuelve el texto del rechazo, o `null` si quedó guardado. El refresco lo hace la pantalla. */
  onGuardar: (id: string, cambios: CambiosSaco) => Promise<string | null>;
}) {
  const { feed, puedeVerCostos, puedeEditar, puedeCurarMaestro, onCerrar, onGuardar } = props;
  const [editando, setEditando] = useState(false);
  const [inicial, setInicial] = useState<Borrador>({});
  const [borrador, setBorrador] = useState<Borrador>({});
  const [guardando, setGuardando] = useState(false);
  const [rechazo, setRechazo] = useState<string | null>(null);

  const unidad = feed?.unit?.trim() || "kg";
  // El saco guarda el precio en SU unidad y el formulador habla en $/kg. Se reutiliza la misma conversión con la
  // que `leerDespensa` leyó el precio: lo que se escribe acá es lo que la mezcla va a volver a leer.
  const kgPorUnidad = normalizeFeedQuantityToKg(1, unidad).quantityKg;

  const abrirEditor = (registro: FeedFichaRecord) => {
    const arranque: Borrador = { supplier: registro.supplier ?? "" };
    for (const campo of NUTRIENTES) arranque[campo.columna] = cifraDe(registro[campo.columna]);
    arranque.costPerUnit = cifraDe(registro.costPerUnit);
    arranque.currentStock = cifraDe(registro.currentStock);
    arranque.minStock = cifraDe(registro.minStock);
    setInicial(arranque);
    setBorrador({ ...arranque });
    setRechazo(null);
    setEditando(true);
  };

  const decir = (columna: string, valor: number | string) => {
    setBorrador((b) => ({ ...b, [columna]: valor }));
    setRechazo(null);
  };

  /** Solo las claves que cambiaron: `""` se manda como `null` (nutrientes) o `0` (las tres cifras no-null). */
  function cambios(): CambiosSaco | null {
    const salida: Record<string, number | string | null> = {};
    let toco = false;
    const columnas: string[] = ["costPerUnit", "currentStock", "minStock", ...NUTRIENTES.map((c) => c.columna)];
    for (const clave of columnas) {
      if (String(borrador[clave] ?? "") === String(inicial[clave] ?? "")) continue;
      salida[clave] = numeroDe(borrador[clave]) ?? (CERO_AL_BORRAR.has(clave) ? 0 : null);
      toco = true;
    }
    const proveedor = String(borrador.supplier ?? "").trim();
    if (proveedor !== String(inicial.supplier ?? "").trim()) {
      salida.supplier = proveedor || null;
      toco = true;
    }
    return toco ? (salida as CambiosSaco) : null;
  }

  const guardar = async () => {
    if (!feed?.id || guardando) return;
    const body = cambios();
    if (body === null) {
      setEditando(false);
      return;
    }
    setGuardando(true);
    const error = await onGuardar(feed.id, body);
    setGuardando(false);
    if (error) {
      setRechazo(error);
      return;
    }
    // Se cierra el editor y queda la ficha: la pantalla ya refrescó el saco, así que la ficha re-lerada muestra
    // el número nuevo, que es lo que el productor quiere ver antes de volver al plato.
    setEditando(false);
  };

  const precioKg = numeroDe(borrador.costPerUnit);

  return (
    <>
      <FeedFichaModal
        open={feed !== null}
        onClose={onCerrar}
        feed={feed}
        canSeeFinancials={puedeVerCostos}
        onEdit={puedeEditar && feed?.id ? abrirEditor : undefined}
      />

      <Modal
        open={editando && feed !== null}
        onClose={() => setEditando(false)}
        title={`Editar ${feed?.name ?? "el alimento"}`}
        subtitle="Se guarda en el saco de esta finca. Vaciar un nutriente lo devuelve al maestro; vaciar el precio deja el saco sin tasa."
        size="xl"
      >
        <div className="space-y-5">
          <p className="text-xs leading-snug text-[var(--iw-semantic-text-secondary)]">
            La mezcla usa el número de la finca cuando existe y el del maestro cuando falta. No hay campo
            obligatorio: se puede venir a corregir solo el precio.
          </p>

          {puedeVerCostos ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <span className="text-xs font-semibold text-[var(--iw-semantic-text-primary)]">
                  Precio por {unidad}
                </span>
                <div className="mt-1">
                  <CampoCifra
                    label={`Precio por ${unidad}`}
                    value={precioKg}
                    onChange={(v) => decir("costPerUnit", v ?? "")}
                    onCommit={(v) => decir("costPerUnit", v ?? "")}
                    prefijo="$"
                    sufijo={`/${unidad}`}
                    className="h-[var(--iw-size-touch-min)] w-full text-sm"
                  />
                </div>
                {/* El $/kg es lo que el optimizador multiplica: decirlo evita la sorpresa de «pagué 42.000 el
                    bulto y la ración tasa 1.050 el kilo». */}
                <p className="mt-1 text-[11px] leading-snug text-[var(--iw-semantic-text-secondary)]">
                  {kgPorUnidad === null
                    ? `La unidad «${unidad}» no declara su peso, así que el formulador no puede convertir este precio a kilos.`
                    : precioKg === null
                      ? "Sin precio escrito, este saco no tasa: la mezcla lo valora al precio de referencia."
                      : `Equivale a ${moneda(precioKg / kgPorUnidad)}/kg (1 ${unidad} = ${decimal(kgPorUnidad)} kg).`}
                </p>
              </div>

              <div>
                <span className="text-xs font-semibold text-[var(--iw-semantic-text-primary)]">Proveedor</span>
                <input
                  value={String(borrador.supplier ?? "")}
                  onChange={(e) => decir("supplier", e.target.value)}
                  className="mt-1 h-[var(--iw-size-touch-min)] w-full rounded-[var(--iw-radius-control)] border-2 border-[var(--iw-semantic-border-input)] bg-[var(--iw-semantic-bg-surface)] px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--iw-semantic-focus-ring)]"
                />
              </div>

              <div>
                <span className="text-xs font-semibold text-[var(--iw-semantic-text-primary)]">
                  Stock actual ({unidad})
                </span>
                <div className="mt-1">
                  <CampoCifra
                    label={`Stock actual en ${unidad}`}
                    value={numeroDe(borrador.currentStock)}
                    onChange={(v) => decir("currentStock", v ?? "")}
                    onCommit={(v) => decir("currentStock", v ?? "")}
                    className="h-[var(--iw-size-touch-min)] w-full text-sm"
                  />
                </div>
              </div>

              <div>
                <span className="text-xs font-semibold text-[var(--iw-semantic-text-primary)]">
                  Stock mínimo ({unidad})
                </span>
                <div className="mt-1">
                  <CampoCifra
                    label={`Stock mínimo en ${unidad}`}
                    value={numeroDe(borrador.minStock)}
                    onChange={(v) => decir("minStock", v ?? "")}
                    onCommit={(v) => decir("minStock", v ?? "")}
                    className="h-[var(--iw-size-touch-min)] w-full text-sm"
                  />
                </div>
              </div>
            </div>
          ) : null}

          <div>
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--iw-semantic-text-secondary)]">
              Aporte nutricional
            </h3>
            <div className="mt-2 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {NUTRIENTES.map((campo) => (
                <div key={campo.columna}>
                  <span className="text-xs font-semibold text-[var(--iw-semantic-text-primary)]">
                    {campo.etiqueta} ({campo.sufijo})
                  </span>
                  <div className="mt-1">
                    <CampoCifra
                      label={`${campo.etiqueta} (${campo.sufijo})`}
                      value={numeroDe(borrador[campo.columna])}
                      onChange={(v) => decir(campo.columna, v ?? "")}
                      onCommit={(v) => decir(campo.columna, v ?? "")}
                      placeholder={String(inicial[campo.columna] ?? "")}
                      className="h-[var(--iw-size-touch-min)] w-full text-sm"
                    />
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[11px] leading-snug text-[var(--iw-semantic-text-secondary)]">
              La proteína se digita como viene en el costal; los demás, en base materia seca. Vaciar un campo
              devuelve ese número al maestro y la mezcla lo tasa con su cita otra vez.
            </p>
          </div>

          {puedeCurarMaestro && feed?.standardCatalogId ? (
            <p className="text-xs leading-snug text-[var(--iw-semantic-text-secondary)]">
              El maestro global ({feed.standardCatalogId}) no se edita acá: se cura en{" "}
              <a
                href={`/configuracion/maestro-alimentos?q=${encodeURIComponent(feed.standardCatalogId)}`}
                className="font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-2"
              >
                Configuración › Maestro de alimentos
              </a>
              , donde el cambio entra contra la última edición y no pisa a quien estaba curando el mismo dato.
            </p>
          ) : null}

          {rechazo ? (
            <p role="alert" className="text-sm font-semibold text-[var(--iw-semantic-status-error)]">
              {rechazo}
            </p>
          ) : null}

          <div className="flex flex-col-reverse items-stretch gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setEditando(false)}>
              Cancelar
            </Button>
            <Button onClick={() => void guardar()} disabled={guardando || cambios() === null}>
              {guardando ? "Guardando…" : "Guardar en el saco"}
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
