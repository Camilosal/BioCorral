"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, RefreshCw } from "lucide-react";
import { Badge, Button, Card, EmptyState, Input, Select, StatCard, Table } from "@/components/ui";
import ConceptCustomizationForm, { type EditableConcept } from "./ConceptCustomizationForm";
import ConceptLocalForm, { type ConceptLocalEditing } from "./ConceptLocalForm";
import { useFinanceConcepts, type CapexFinanceConcept } from "@/lib/finance/use-finance-concepts";
import { apiFetch } from "@/lib/fetch";
import { canPerformAction } from "@/lib/rbac";
import { useAppRole } from "@/lib/useAppRole";
import {
  CAPEX_CLASSIFICATION_LABELS,
  CAPEX_DESTINATIONS,
  CAPEX_DESTINATION_LABELS,
  capexPriorityBadgeColor,
  searchStandardCapexCatalog,
  type CapexClassificationType,
  type CapexDestinationType,
} from "@/lib/finance/standard-capex-catalog";

const CONCEPTOS_PROPIOS_API = "/api/configuracion/conceptos-propios";

export default function CapexCatalogTab() {
  // La pestaña de gestión necesita ver LOC inactivos para poder reactivarlos
  // (Ruling 11); los pickers siguen con universo activo.
  const { items, families, reload, loading, error } = useFinanceConcepts("capex", true, { includeInactive: true });
  // El permiso real lo aplica la API (requirePermission "catalogs:write"); el rol
  // de sesión solo oculta las acciones cuando se sabe que no aplican (patrón del
  // repo: useAppRole + canPerformAction, p. ej. inventarios/insumos).
  const canManageConcepts = canPerformAction(useAppRole(), "catalogs:write");
  const [editing, setEditing] = useState<EditableConcept | null>(null);
  const [localForm, setLocalForm] = useState<{ editing?: ConceptLocalEditing } | null>(null);
  const [actionError, setActionError] = useState("");
  const [search, setSearch] = useState("");
  const [familyFilter, setFamilyFilter] = useState("all");
  const [subfamilyFilter, setSubfamilyFilter] = useState("all");
  const [classificationFilter, setClassificationFilter] = useState("all");
  const [destinationFilter, setDestinationFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [aligning, setAligning] = useState(false);
  const [alignNotice, setAlignNotice] = useState("");

  const subfamilies = useMemo(() => {
    const source =
      familyFilter === "all"
        ? items
        : items.filter((item) => item.family === familyFilter);
    return Array.from(new Set(source.map((i) => i.subfamily))).sort((a, b) =>
      a.localeCompare(b, "es"),
    );
  }, [items, familyFilter]);

  const filtered = useMemo(
    () =>
      searchStandardCapexCatalog(search, {
        family: familyFilter,
        subfamily: subfamilyFilter,
        classification: classificationFilter,
        destination: destinationFilter,
        priority: priorityFilter,
      }, items) as CapexFinanceConcept[],
    [items, search, familyFilter, subfamilyFilter, classificationFilter, destinationFilter, priorityFilter],
  );

  const p1Count = useMemo(
    () => items.filter((item) => item.priority === "P1").length,
    [items],
  );

  const capexCount = useMemo(
    () => items.filter((item) => item.isPhysicalOrIntangibleCapex).length,
    [items],
  );

  const runAlignment = async () => {
    setAligning(true);
    setAlignNotice("");
    try {
      const res = await apiFetch("/api/operaciones/activos/alinear-catalogo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ syncCatalogosList: true }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setAlignNotice(data?.error || "No se pudo ejecutar la alineación de activos.");
        return;
      }
      setAlignNotice(
        `Alineación completada: ${data?.updatedAssets ?? 0} activos históricos enriquecidos y ${data?.addedCatalogEntries ?? 0} familias sincronizadas en Listas Maestras.`,
      );
    } finally {
      setAligning(false);
    }
  };

  const toLocalEditing = (item: CapexFinanceConcept): ConceptLocalEditing => ({
    code: item.id,
    name: item.concept,
    family: item.family,
    classification: item.classification,
    destination: item.destination,
    priority: item.priority,
    costUnit: item.unit,
    note: item.classificationNote,
    isActive: item.isActive !== false,
  });

  const setLocalActive = async (item: CapexFinanceConcept) => {
    setActionError("");
    const res = await apiFetch(CONCEPTOS_PROPIOS_API, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "capex", code: item.id, isActive: item.isActive === false }),
    });
    if (!res.ok) {
      setActionError((await res.json().catch(() => null))?.error || "No se pudo cambiar el estado del concepto");
      return;
    }
    await reload();
  };

  const removeLocal = async (item: CapexFinanceConcept) => {
    if (!confirm(`¿Eliminar el concepto ${item.id} (${item.concept})? Solo es posible si no tiene historia registrada.`)) return;
    setActionError("");
    const res = await apiFetch(CONCEPTOS_PROPIOS_API, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "capex", code: item.id }),
    });
    if (!res.ok) {
      // 409 con historia: se muestra tal cual el mensaje del body (D2: desactivar en vez de borrar).
      setActionError((await res.json().catch(() => null))?.error || "No se pudo eliminar el concepto");
      return;
    }
    await reload();
  };

  return (
    <div className="space-y-5">
      {error && <p role="alert">{error}</p>}
      {actionError && <p role="alert" className="text-sm text-[var(--iw-semantic-status-danger)]">{actionError}</p>}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-4">
        <StatCard
          icon="book-open"
          label="Conceptos del catálogo"
          value={String(items.length)}
          color="green"
        />
        <StatCard
          icon="folder"
          label="Familias CapEx"
          value={String(families.length)}
          color="blue"
        />
        <StatCard icon="tag" label="Prioridad P1" value={String(p1Count)} color="yellow" />
        <StatCard
          icon="wrench"
          label="Activos / Intangibles"
          value={String(capexCount)}
          color="purple"
        />
      </div>

      <Card>
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h3 className="text-base font-semibold text-[var(--iw-semantic-text-primary)]">
              Catálogo maestro de CapEx, activos e inversiones (Catalogo Capex - Inversiones.csv)
            </h3>
            <p className="mt-1 text-xs text-[var(--iw-semantic-text-secondary)]">
              Estructura jerárquica de 21 familias, 20 subfamilias y 242 conceptos (CAP-001 a CAP-242), con clasificación contable, destino productivo, vida útil sugerida, residual %, driver de reparto y fronteras anti-duplicación.
            </p>
            {alignNotice && (
              <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--iw-semantic-status-success)]">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{alignNotice}</span>
              </p>
            )}
          </div>
          <Button onClick={runAlignment} disabled={aligning} className="shrink-0">
            <RefreshCw className={`mr-1.5 h-4 w-4 ${aligning ? "animate-spin" : ""}`} aria-hidden="true" />
            <span>{aligning ? "Alineando..." : "Alinear activos y listas de la finca"}</span>
          </Button>
        </div>
      </Card>

      <Card>
        <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-3 lg:grid-cols-6">
          <div className="md:col-span-2 lg:col-span-2">
            <Input
              label="Buscar código o activo"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Ej: CAP-001, incubadora, terreno, panel solar..."
            />
          </div>
          <Select
            label="Familia"
            value={familyFilter}
            onChange={(e) => {
              setFamilyFilter(e.target.value);
              setSubfamilyFilter("all");
            }}
          >
            <option value="all">Todas ({families.length})</option>
            {families.map((f) => (
              <option key={f.code} value={f.name}>
                {f.name} ({f.conceptsCount})
              </option>
            ))}
          </Select>
          <Select
            label="Subfamilia"
            value={subfamilyFilter}
            onChange={(e) => setSubfamilyFilter(e.target.value)}
          >
            <option value="all">Todas ({subfamilies.length})</option>
            {subfamilies.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Select>
          <Select
            label="Clasificación"
            value={classificationFilter}
            onChange={(e) => setClassificationFilter(e.target.value)}
          >
            <option value="all">Todas</option>
            {(Object.keys(CAPEX_CLASSIFICATION_LABELS) as CapexClassificationType[]).map((cls) => (
              <option key={cls} value={cls}>
                {CAPEX_CLASSIFICATION_LABELS[cls]}
              </option>
            ))}
          </Select>
          <Select
            label="Destino / Prioridad"
            value={`${destinationFilter}::${priorityFilter}`}
            onChange={(e) => {
              const [dest, prio] = e.target.value.split("::");
              setDestinationFilter(dest || "all");
              setPriorityFilter(prio || "all");
            }}
          >
            <option value="all::all">Todos los destinos</option>
            {CAPEX_DESTINATIONS.map((d: CapexDestinationType) => (
              <option key={d} value={`${d}::all`}>
                Destino: {CAPEX_DESTINATION_LABELS[d]}
              </option>
            ))}
            <option value="all::P1">Solo Prioridad P1</option>
            <option value="all::P2">Solo Prioridad P2</option>
            <option value="all::P3">Solo Prioridad P3</option>
          </Select>
        </div>

        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-[var(--iw-semantic-text-secondary)]">
            Mostrando <strong>{filtered.length}</strong> de {items.length} conceptos del catálogo.
          </p>
          {canManageConcepts && (
            <Button type="button" onClick={() => setLocalForm({})}>
              Nuevo concepto
            </Button>
          )}
        </div>

        {loading ? (
          <p className="py-8 text-center text-xs text-[var(--iw-semantic-text-secondary)]">
            Cargando conceptos del catálogo…
          </p>
        ) : filtered.length === 0 ? (
          <EmptyState icon="wrench" message="No hay conceptos de CapEx que coincidan con los filtros." />
        ) : (
          <Table
            headers={[
              "Código",
              "Familia / Subfamilia",
              "Concepto / Activo",
              "Clasificación / Destino",
              "Vida útil / Residual",
              "Driver y control",
            ]}
          >
            {filtered.map((item) => (
              <tr key={item.id} className="hover:bg-[var(--iw-semantic-bg-subtle)]">
                <td className="px-4 py-3">
                  <span className="font-mono text-xs font-semibold text-[var(--iw-semantic-action-primary)]">
                    {item.id}
                  </span>
                  <div className="mt-1">
                    <Badge color={capexPriorityBadgeColor(item.priority)}>{item.priority}</Badge>
                  </div>
                </td>
                <td className="px-4 py-3 text-xs">
                  <div className="font-semibold text-[var(--iw-semantic-text-primary)]">{item.family}</div>
                  <div className="mt-0.5 text-[var(--iw-semantic-text-secondary)]">{item.subfamily}</div>
                </td>
                <td className="px-4 py-3 text-sm font-medium text-[var(--iw-semantic-text-primary)]">
                  <div>{item.concept}</div>
                  {item.localNote && <p className="mt-1 text-xs text-[var(--iw-semantic-text-secondary)]">{item.localNote}</p>}
                  {item.origin === "maestro" ? (
                    <Button type="button" variant="ghost" disabled={loading} aria-expanded={editing?.id === item.id} onClick={() => setEditing(editing?.id === item.id ? null : item)} aria-label={`Editar ${item.concept}`}>Editar</Button>
                  ) : (
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <Badge color="blue">Propio</Badge>
                      {item.isActive === false && <Badge color="gray">Inactivo</Badge>}
                      {canManageConcepts && (
                        <>
                          <Button type="button" variant="ghost" aria-label={`Editar ${item.concept}`} onClick={() => setLocalForm({ editing: toLocalEditing(item) })}>Editar</Button>
                          <Button type="button" variant="ghost" aria-label={`${item.isActive === false ? "Reactivar" : "Desactivar"} ${item.concept}`} onClick={() => void setLocalActive(item)}>
                            {item.isActive === false ? "Reactivar" : "Desactivar"}
                          </Button>
                          <Button type="button" variant="ghost" aria-label={`Eliminar ${item.concept}`} onClick={() => void removeLocal(item)}>Eliminar</Button>
                        </>
                      )}
                    </div>
                  )}
                  {editing?.id === item.id && <ConceptCustomizationForm key={item.id} catalog="capex" item={editing} onClose={() => setEditing(null)} onSave={reload} />}
                  {item.evidence && (
                    <div className="mt-0.5 text-[11px] font-normal text-[var(--iw-semantic-text-secondary)]">
                      Evidencia: {item.evidence}
                    </div>
                  )}
                </td>
                <td className="px-4 py-3 text-xs">
                  <Badge
                    color={
                      item.isFrontierExclusion
                        ? "yellow"
                        : item.isNonDepreciableLand
                        ? "blue"
                        : "green"
                    }
                  >
                    {CAPEX_CLASSIFICATION_LABELS[item.classification]}
                  </Badge>
                  <div className="mt-1 text-[11px] text-[var(--iw-semantic-text-secondary)]">
                    Destino: {item.destination}
                  </div>
                </td>
                <td className="px-4 py-3 text-xs text-[var(--iw-semantic-text-secondary)]">
                  <div className="font-medium text-[var(--iw-semantic-text-primary)]">
                    {item.isNonDepreciableLand
                      ? "No depreciable (0 m)"
                      : item.isFrontierExclusion
                      ? "No CapEx (0 m)"
                      : `${item.suggestedLifeMonths} meses`}
                  </div>
                  <div className="text-[11px]">
                    Residual: {Math.round(item.suggestedResidualRate * 100)}%
                  </div>
                </td>
                <td className="max-w-xs px-4 py-3 text-xs text-[var(--iw-semantic-text-secondary)]">
                  <div className="font-medium text-[var(--iw-semantic-text-primary)]">
                    Driver: {item.driver}
                  </div>
                  <div className="mt-0.5">{item.noDuplicateWith || item.classificationNote || "—"}</div>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      {localForm && (
        <ConceptLocalForm
          kind="capex"
          editing={localForm.editing ?? null}
          onClose={() => setLocalForm(null)}
          onSaved={() => void reload()}
        />
      )}
    </div>
  );
}
