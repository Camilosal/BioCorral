"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Plus, RefreshCw, Sprout } from "lucide-react";
import { HeroActionLink, HeroActionButton, HeroBanner } from "@/components/HeroBanner";
import { Badge, Button, Card, EmptyState, Input, Modal, Select, Table } from "@/components/ui";
import { apiFetch } from "@/lib/fetch";
import { matchesTextQuery } from "@/lib/text";
import {
  DRIVER_LABELS,
  TREATMENT_LABELS,
  type ExpenseDriverType,
  type ExpenseTreatmentType,
} from "@/lib/finance/standard-expense-catalog";
import {
  CAPEX_CLASSIFICATION_LABELS,
  CAPEX_DESTINATION_LABELS,
} from "@/lib/finance/standard-capex-catalog";

const MAESTROS_API = "/api/superadmin/conceptos-maestros";

type ConceptKind = "egresos" | "capex";
type KindTab = ConceptKind | "families";

/** Fila del maestro tal como la devuelve GET /api/superadmin/conceptos-maestros
 * (row completa de finance_concepts / finance_capex_items + usos cross-farm). */
interface MasterConceptItem {
  code: string;
  name: string;
  family: string;
  familyLabel?: string;
  treatment?: string;
  driver?: string;
  classification?: string;
  destination?: string;
  priority?: string;
  costUnit?: string;
  unit?: string;
  isActive: boolean;
  usos: number;
}

/** Fila de finance_concept_families (GET ?kind=families). */
interface MasterFamilyItem {
  code: string;
  kind: ConceptKind;
  name: string;
  label: string;
  defaultTreatment?: string | null;
  defaultDriver?: string | null;
  defaultClassification?: string | null;
  defaultDestination?: string | null;
  sortOrder: number;
}

interface SeedSummary {
  expenses: number;
  capex: number;
  families: number;
}

const KIND_TABS: { id: KindTab; label: string }[] = [
  { id: "egresos", label: "Egresos (CST)" },
  { id: "capex", label: "CAPEX (CAP)" },
  { id: "families", label: "Familias" },
];

function labelFor(map: Record<string, string>, value?: string | null): string {
  if (!value) return "—";
  return map[value] || value;
}

function PriorityBadge({ priority }: { priority?: string }) {
  if (!priority) return <span>—</span>;
  return <Badge color={priority === "P1" ? "green" : "gray"}>{priority}</Badge>;
}

/**
 * Tabla de curaduría del maestro financiero compartido (super-admin): ver /
 * crear / editar / desactivar / eliminar conceptos CST-### y CAP-###, revisar
 * familias y re-sembrar el maestro desde el código. Consumes
 * /api/superadmin/conceptos-maestros (Task 4).
 */
export default function MaestrosConceptosTable() {
  const [kind, setKind] = useState<KindTab>("egresos");
  const [items, setItems] = useState<MasterConceptItem[]>([]);
  const [families, setFamilies] = useState<MasterFamilyItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [forbiddenMessage, setForbiddenMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [familyFilter, setFamilyFilter] = useState("all");
  const [seeding, setSeeding] = useState(false);

  // Modal de crear/editar concepto maestro
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<MasterConceptItem | null>(null);
  // Secuencia de peticiones de listado: solo la última puede escribir estado.
  const requestSeq = useRef(0);
  // Secuencia independiente para loadFamilies (no debe invalidar cargas de listados).
  const familiesSeq = useRef(0);

  const load = useCallback(async (targetKind: KindTab) => {
    const seq = ++requestSeq.current;
    setLoading(true);
    setForbiddenMessage(null);
    try {
      const res = await apiFetch(`${MAESTROS_API}?kind=${targetKind}`, { cache: "no-store" });
      const json = await res.json().catch(() => null);
      if (seq !== requestSeq.current) return; // respuesta obsoleta (cambió el kind)
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          setForbiddenMessage(json?.error || "No autorizado para curar el maestro de conceptos.");
        } else {
          setActionError(json?.error || `Error cargando ${targetKind}`);
        }
        return;
      }
      if (targetKind === "families") {
        setFamilies(Array.isArray(json?.families) ? json.families : []);
      } else {
        setItems(Array.isArray(json?.items) ? json.items : []);
      }
    } catch {
      if (seq === requestSeq.current) {
        setActionError("Error de conexión al consultar el maestro de conceptos");
      }
    } finally {
      if (seq === requestSeq.current) setLoading(false);
    }
  }, []);

  const loadFamilies = useCallback(async () => {
    const seq = ++familiesSeq.current;
    try {
      const res = await apiFetch(`${MAESTROS_API}?kind=families`, { cache: "no-store" });
      const json = await res.json().catch(() => null);
      if (seq !== familiesSeq.current) return; // respuesta obsoleta
      if (res.ok && Array.isArray(json?.families)) {
        setFamilies(json.families);
      } else {
        setActionError(json?.error || "Error cargando las familias del maestro");
      }
    } catch {
      if (seq === familiesSeq.current) {
        setActionError("Error de conexión al cargar las familias del maestro");
      }
    }
  }, []);

  // Microtask + secuencia: mismo patrón que useFinanceConcepts — evita setState
  // síncrono en el efecto (lint react-hooks/set-state-in-effect) y descarta
  // respuestas obsoletas al alternar de pestaña rápido.
  useEffect(() => {
    void Promise.resolve().then(() => load(kind));
  }, [kind, load]);

  useEffect(() => {
    void Promise.resolve().then(loadFamilies);
  }, [loadFamilies]);

  const conceptKind: ConceptKind = kind === "capex" ? "capex" : "egresos";
  const familiesForKind = useMemo(
    () => families.filter((f) => f.kind === conceptKind),
    [families, conceptKind],
  );

  const filteredItems = useMemo(() => {
    if (kind === "families") return [];
    return items.filter((item) => {
      if (familyFilter !== "all" && item.family !== familyFilter) return false;
      return matchesTextQuery(search, [item.code, item.name, item.family, item.familyLabel ?? ""]);
    });
  }, [items, kind, search, familyFilter]);

  const filteredFamilies = useMemo(
    () =>
      kind === "families"
        ? families.filter((f) => matchesTextQuery(search, [f.code, f.name, f.label, f.kind]))
        : [],
    [families, kind, search],
  );

  const toggleActive = async (item: MasterConceptItem) => {
    setActionError("");
    setNotice("");
    const res = await apiFetch(MAESTROS_API, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: conceptKind, code: item.code, isActive: !item.isActive }),
    });
    if (!res.ok) {
      setActionError((await res.json().catch(() => null))?.error || "No se pudo cambiar el estado del concepto");
      return;
    }
    setNotice(
      item.isActive
        ? `${item.code} desactivado: deja de offerecerse en los pickers sin borrar su historia.`
        : `${item.code} reactivado.`,
    );
    await load(kind);
  };

  const removeItem = async (item: MasterConceptItem) => {
    if (!confirm(`¿Eliminar el concepto ${item.code} (${item.name})? Solo es posible si no tiene historia registrada.`)) {
      return;
    }
    setActionError("");
    setNotice("");
    const res = await apiFetch(MAESTROS_API, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: conceptKind, code: item.code }),
    });
    if (!res.ok) {
      // 409 con historia: el body trae {error, usos}; se muestra el conteo
      // (D2: desactivar en vez de borrar).
      const json = (await res.json().catch(() => null)) as { error?: string; usos?: number } | null;
      setActionError(
        json?.error
          ? json.usos !== undefined
            ? `${json.error} Usos registrados: ${json.usos}`
            : json.error
          : "No se pudo eliminar el concepto",
      );
      return;
    }
    setNotice(`${item.code} eliminado del maestro.`);
    await load(kind);
  };

  const reseed = async () => {
    if (!confirm("¿Re-sembrar el maestro desde el código? Es idempotente: solo añade filas nuevas por código y no toca las editadas.")) {
      return;
    }
    setSeeding(true);
    setActionError("");
    setNotice("");
    try {
      const res = await apiFetch(`${MAESTROS_API}/seed`, { method: "POST" });
      const json = (await res.json().catch(() => null)) as (SeedSummary & { error?: string }) | null;
      if (!res.ok || !json) {
        setActionError(json?.error || "No se pudo re-sembrar el maestro");
        return;
      }
      setNotice(
        `Re-sembrado del código: ${json.expenses} egresos, ${json.capex} CAPEX y ${json.families} familias nuevos.`,
      );
      await loadFamilies();
      await load(kind);
    } catch {
      setActionError("Error de conexión al re-sembrar el maestro");
    } finally {
      setSeeding(false);
    }
  };

  if (forbiddenMessage) {
    return (
      <div className="space-y-6">
        <HeroBanner
          theme="guia"
          icon={<Sprout className="h-4 w-4 text-amber-200" aria-hidden="true" />}
          title="Conceptos Maestros de Finanzas"
          description="Curaduría del maestro compartido de egresos (CST-###), CAPEX (CAP-###) y familias."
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
        title="Conceptos Maestros de Finanzas"
        description="Curaduría del maestro compartido: egresos CST-###, CAPEX CAP-### y familias. Los cambios impactan los catálogos de todas las granjas; desactiva en vez de borrar cuando haya historia."
        actions={
          <>
            <HeroActionLink href="/configuracion" tone="glass">
              <ArrowLeft className="h-4 w-4" />
              <span>Volver a Configuración</span>
            </HeroActionLink>
            <HeroActionButton tone="glass" onClick={() => void load(kind)} disabled={loading}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              <span>Actualizar</span>
            </HeroActionButton>
            <HeroActionButton tone="glass" onClick={() => void reseed()} disabled={seeding}>
              <Sprout className="h-4 w-4" aria-hidden="true" />
              <span>{seeding ? "Re-sembrando..." : "Re-sembrar del código"}</span>
            </HeroActionButton>
            {kind !== "families" && (
              <HeroActionButton
                tone="solid"
                onClick={() => {
                  setEditing(null);
                  setFormOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                <span>Nuevo concepto</span>
              </HeroActionButton>
            )}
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
        <div className="flex flex-wrap items-center gap-2">
          {KIND_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setKind(tab.id)}
              className={`min-h-[44px] whitespace-nowrap rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                kind === tab.id
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          <Input
            label="Buscar"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              kind === "families"
                ? "Ej: 01, sanitaria, alimentación..."
                : "Ej: CST-090, vacuna, agua, luz..."
            }
          />
          {kind !== "families" && (
            <Select
              label="Familia / centro"
              value={familyFilter}
              onChange={(e) => setFamilyFilter(e.target.value)}
            >
              <option value="all">Todas las familias</option>
              {familiesForKind.map((f) => (
                <option key={f.code} value={f.name}>
                  {f.name}
                </option>
              ))}
            </Select>
          )}
        </div>
      </Card>

      {loading ? (
        <p className="py-8 text-center text-xs text-[var(--iw-semantic-text-secondary)]">
          Cargando el maestro de conceptos…
        </p>
      ) : kind === "families" ? (
        filteredFamilies.length === 0 ? (
          <EmptyState icon="folder" message="No hay familias que coincidan con la búsqueda." />
        ) : (
          <Table headers={["Código", "Tipo", "Familia", "Etiqueta", "Defaults", "Orden"]}>
            {filteredFamilies.map((family) => (
              <tr key={`${family.kind}-${family.code}`} className="hover:bg-[var(--iw-semantic-bg-subtle)]">
                <td className="px-4 py-3">
                  <span className="font-mono text-xs font-semibold text-[var(--iw-semantic-action-primary)]">
                    {family.code}
                  </span>
                </td>
                <td className="px-4 py-3 text-xs">
                  <Badge color={family.kind === "egresos" ? "green" : "purple"}>
                    {family.kind === "egresos" ? "Egresos" : "CAPEX"}
                  </Badge>
                </td>
                <td className="px-4 py-3 text-sm font-medium text-[var(--iw-semantic-text-primary)]">
                  {family.name}
                </td>
                <td className="px-4 py-3 text-xs text-[var(--iw-semantic-text-secondary)]">
                  {family.label || "—"}
                </td>
                <td className="px-4 py-3 text-xs text-[var(--iw-semantic-text-secondary)]">
                  {family.kind === "egresos" ? (
                    <>
                      <div>{labelFor(TREATMENT_LABELS, family.defaultTreatment ?? undefined)}</div>
                      <div>{labelFor(DRIVER_LABELS, family.defaultDriver ?? undefined)}</div>
                    </>
                  ) : (
                    <>
                      <div>{labelFor(CAPEX_CLASSIFICATION_LABELS, family.defaultClassification ?? undefined)}</div>
                      <div>{labelFor(CAPEX_DESTINATION_LABELS, family.defaultDestination ?? undefined)}</div>
                    </>
                  )}
                </td>
                <td className="px-4 py-3 text-xs tabular-nums text-[var(--iw-semantic-text-secondary)]">
                  {family.sortOrder}
                </td>
              </tr>
            ))}
          </Table>
        )
      ) : filteredItems.length === 0 ? (
        <EmptyState icon="outgoing" message="No hay conceptos del maestro que coincidan con los filtros." />
      ) : (
        <Table
          headers={
            kind === "egresos"
              ? ["Código", "Familia", "Concepto", "Tratamiento", "Driver", "Prioridad", "Activo", "Usos", "Acciones"]
              : ["Código", "Familia", "Concepto", "Clasificación", "Destino", "Prioridad", "Activo", "Usos", "Acciones"]
          }
        >
          {filteredItems.map((item) => (
            <tr key={item.code} className="hover:bg-[var(--iw-semantic-bg-subtle)]">
              <td className="px-4 py-3">
                <span className="font-mono text-xs font-semibold text-[var(--iw-semantic-action-primary)]">
                  {item.code}
                </span>
              </td>
              <td className="px-4 py-3 text-xs font-medium text-[var(--iw-semantic-text-primary)]">
                {item.family}
              </td>
              <td className="px-4 py-3 text-sm font-medium text-[var(--iw-semantic-text-primary)]">
                <div>{item.name}</div>
                {kind === "egresos" && item.costUnit && (
                  <div className="mt-0.5 text-[11px] font-normal text-[var(--iw-semantic-text-secondary)]">
                    {item.costUnit}
                  </div>
                )}
              </td>
              <td className="px-4 py-3 text-xs">
                {kind === "egresos" ? (
                  <Badge color="green">{labelFor(TREATMENT_LABELS, item.treatment)}</Badge>
                ) : (
                  <Badge color="purple">{labelFor(CAPEX_CLASSIFICATION_LABELS, item.classification)}</Badge>
                )}
              </td>
              <td className="px-4 py-3 text-xs text-[var(--iw-semantic-text-secondary)]">
                {kind === "egresos"
                  ? labelFor(DRIVER_LABELS, item.driver)
                  : labelFor(CAPEX_DESTINATION_LABELS, item.destination)}
              </td>
              <td className="px-4 py-3 text-xs">
                <PriorityBadge priority={item.priority} />
              </td>
              <td className="px-4 py-3 text-xs">
                <Badge color={item.isActive ? "success" : "gray"}>
                  {item.isActive ? "Activo" : "Inactivo"}
                </Badge>
              </td>
              <td className="px-4 py-3 text-xs tabular-nums text-[var(--iw-semantic-text-secondary)]">
                {item.usos}
              </td>
              <td className="px-4 py-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    variant="ghost"
                    aria-label={`Editar ${item.code}`}
                    onClick={() => {
                      setEditing(item);
                      setFormOpen(true);
                    }}
                  >
                    Editar
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    aria-label={`${item.isActive ? "Desactivar" : "Reactivar"} ${item.code}`}
                    onClick={() => void toggleActive(item)}
                  >
                    {item.isActive ? "Desactivar" : "Reactivar"}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    aria-label={`Eliminar ${item.code}`}
                    onClick={() => void removeItem(item)}
                  >
                    Eliminar
                  </Button>
                </div>
              </td>
            </tr>
          ))}
        </Table>
      )}

      {kind !== "families" && (
        <p className="text-xs text-[var(--iw-semantic-text-secondary)]">
          Mostrando <strong>{filteredItems.length}</strong> de {items.length} conceptos del
          maestro ({kind === "egresos" ? "CST" : "CAP"}).{" "}
          <Link href="/configuracion/catalogos" className="underline">
            Ver cómo se consumen en las pestañas de la granja
          </Link>
          .
        </p>
      )}

      {formOpen && (
        <MasterConceptForm
          kind={conceptKind}
          families={familiesForKind}
          editing={editing}
          onClose={() => {
            setFormOpen(false);
            setEditing(null);
          }}
          onSaved={async (message) => {
            setFormOpen(false);
            setEditing(null);
            setNotice(message);
            await loadFamilies();
            await load(kind);
          }}
        />
      )}
    </div>
  );
}

/**
 * Formulario de alta/edición de un concepto del maestro. Los Selects de
 * tratamiento/driver/clasificación/destino usan los vocabularios controlados
 * de los catálogos estándar (misma fuente que las validaciones de la API);
 * el código CST-###/CAP-### lo asigna la API al crear.
 */
function MasterConceptForm({
  kind,
  families,
  editing,
  onClose,
  onSaved,
}: {
  kind: ConceptKind;
  families: MasterFamilyItem[];
  editing: MasterConceptItem | null;
  onClose: () => void;
  onSaved: (message: string) => void | Promise<void>;
}) {
  const [name, setName] = useState(editing?.name ?? "");
  const [family, setFamily] = useState(editing?.family ?? families[0]?.name ?? "");
  const [treatment, setTreatment] = useState<ExpenseTreatmentType>(
    (editing?.treatment as ExpenseTreatmentType) ?? "VARIABLE",
  );
  const [driver, setDriver] = useState<ExpenseDriverType>(
    (editing?.driver as ExpenseDriverType) ?? "EVENTO",
  );
  const [classification, setClassification] = useState(
    editing?.classification ?? "CAPEX_DEPRECIABLE",
  );
  const [destination, setDestination] = useState(editing?.destination ?? "");
  const [priority, setPriority] = useState(editing?.priority || "P2");
  const [costUnit, setCostUnit] = useState(editing?.costUnit ?? "");
  const [unit, setUnit] = useState(editing?.unit ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Al editar, la familia actual siempre es seleccionable aunque el maestro
  // aún no la liste (defensivo: evita perder el valor al guardar).
  const familyOptions =
    !editing?.family || families.some((f) => f.name === editing.family) || !family
      ? families
      : [{ code: "", kind, name: family, label: "", sortOrder: 0 }, ...families];

  const save = async () => {
    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setError("El nombre del concepto es obligatorio (mínimo 2 caracteres)");
      return;
    }
    if (!family.trim()) {
      setError("Selecciona la familia del concepto");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const selectedFamily = families.find((f) => f.name === family);
      const body: Record<string, unknown> = {
        kind,
        name: trimmedName,
        family,
        priority,
      };
      // El PUT es patch: campos ausentes no se tocan (route.ts assign() solo
      // omite undefined). Si la familia del concepto no está en la lista
      // cargada, omitir familyCode/familyLabel evita blank-ear la columna con "".
      if (selectedFamily?.code) {
        body.familyCode = selectedFamily.code;
        body.familyLabel = selectedFamily.label || family;
      }
      if (editing) body.code = editing.code;
      if (kind === "egresos") {
        body.treatment = treatment;
        body.driver = driver;
        body.costUnit = costUnit.trim();
      } else {
        body.classification = classification;
        body.destination = destination;
        body.unit = unit.trim();
      }
      const res = await apiFetch(MAESTROS_API, {
        method: editing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(json?.error || "No se pudo guardar el concepto del maestro");
        return;
      }
      await onSaved(
        editing
          ? `${editing.code} actualizado en el maestro.`
          : `Concepto creado como ${json?.code ?? "nuevo"} en el maestro.`,
      );
    } catch {
      setError("Error de conexión al guardar el concepto");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={editing ? `Editar concepto maestro ${editing.code}` : `Nuevo concepto maestro (${kind === "egresos" ? "CST" : "CAP"})`}
      subtitle={
        editing
          ? "Los cambios impactan los catálogos de todas las granjas."
          : "El código se asigna automáticamente al guardar."
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        {error && (
          <p role="alert" className="rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-sm font-semibold text-red-900">
            {error}
          </p>
        )}

        <Input
          label="Nombre del concepto"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ej. Vacuna Newcastle (edición regular)"
        />

        <Select label="Familia / centro" value={family} onChange={(e) => setFamily(e.target.value)}>
          {familyOptions.map((f) => (
            <option key={f.code || f.name} value={f.name}>
              {f.code ? `${f.code} · ` : ""}
              {f.label || f.name}
            </option>
          ))}
        </Select>

        {kind === "egresos" ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              label="Tratamiento"
              value={treatment}
              onChange={(e) => setTreatment(e.target.value as ExpenseTreatmentType)}
            >
              {(Object.keys(TREATMENT_LABELS) as ExpenseTreatmentType[]).map((tr) => (
                <option key={tr} value={tr}>
                  {tr} — {TREATMENT_LABELS[tr]}
                </option>
              ))}
            </Select>
            <Select
              label="Driver de costeo"
              value={driver}
              onChange={(e) => setDriver(e.target.value as ExpenseDriverType)}
            >
              {(Object.keys(DRIVER_LABELS) as ExpenseDriverType[]).map((dr) => (
                <option key={dr} value={dr}>
                  {dr} — {DRIVER_LABELS[dr]}
                </option>
              ))}
            </Select>
            <Input
              label="Unidad de costo"
              value={costUnit}
              onChange={(e) => setCostUnit(e.target.value)}
              placeholder="Ej. por dosis, por mes, por evento"
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              label="Clasificación"
              value={classification}
              onChange={(e) => setClassification(e.target.value)}
            >
              {Object.entries(CAPEX_CLASSIFICATION_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {key} — {label}
                </option>
              ))}
            </Select>
            <Select
              label="Destino (opcional)"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
            >
              <option value="">Sin destino específico</option>
              {Object.entries(CAPEX_DESTINATION_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {key} — {label}
                </option>
              ))}
            </Select>
            <Input
              label="Unidad"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              placeholder="Ej. unidad, m2, lote"
            />
          </div>
        )}

        <Select label="Prioridad" value={priority} onChange={(e) => setPriority(e.target.value)}>
          {(kind === "egresos" ? ["P1", "P2"] : ["P1", "P2", "P3"]).map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </Select>

        <div className="flex justify-end gap-2.5 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Guardando..." : editing ? "Guardar cambios" : "Crear concepto"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
