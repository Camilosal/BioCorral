"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Settings } from "lucide-react";
import { Button, Card, EmptyState, Input, Select, Textarea } from "@/components/ui";
import TableSearch from "@/components/TableSearch";
import { apiFetch } from "@/lib/fetch";
import { invalidateMasterSettingsCache } from "@/lib/use-master-settings";
import { matchesTextQuery } from "@/lib/text";
import {
  getMunicipalitiesByDepartment,
  resolveDivipolaMunicipality,
  type DivipolaMunicipality,
} from "@/lib/divipola-catalog";
import { useDivipolaCatalog } from "@/lib/use-divipola-catalog";

interface SettingItem {
  key: string;
  label: string;
  description: string;
  group: string;
  type: "number" | "integer" | "boolean" | "string";
  reference: string | null;
  proposal: string | null;
  status: "confirmed" | "review" | "missing";
  value: string;
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  inputType?: "text" | "date" | "email" | "tel";
  multiline?: boolean;
  setupRequired?: boolean;
  sourceLabel?: string;
  sourceUrl?: string;
  effectiveFrom?: string;
  reviewRequired?: boolean;
}

export default function ParametrosTab({
  group,
  excludeGroups = [],
  title = "Parámetros y datos de la granja",
  description = "Completa los campos por diligenciar y revisa las referencias precargadas antes de usarlas en los cálculos.",
}: {
  group?: string;
  excludeGroups?: string[];
  title?: string;
  description?: string;
}) {
  const [items, setItems] = useState<SettingItem[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [parameterGroup, setParameterGroup] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "review" | "missing" | null>(null);
  const [reviewed, setReviewed] = useState(false);
  const [customCountry, setCustomCountry] = useState(false);
  const divipolaMunicipalities = useDivipolaCatalog();
  const departments = useMemo(
    () =>
      Array.from(new Set(divipolaMunicipalities.map((m) => m.department))).sort((a, b) =>
        a.localeCompare(b, "es"),
      ),
    [divipolaMunicipalities],
  );

  const load = useCallback(() => {
    setLoading(true);
    apiFetch("/api/configuracion/parametros")
      .then((response) => {
        if (!response.ok) throw new Error("No se pudieron cargar los parámetros");
        return response.json() as Promise<SettingItem[]>;
      })
      .then((data: SettingItem[]) => {
        setItems(data);
        setValues(Object.fromEntries(data.map((item) => [item.key, item.value || item.proposal || ""])));
      })
      .catch(() => setError("No se pudieron cargar los parámetros"))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  const scopedItems = useMemo(
    () => items.filter((item) => (group ? item.group === group : !item.group.startsWith("Nutrición · ")) && !excludeGroups.includes(item.group)),
    [items, group, excludeGroups],
  );
  const missingCount = scopedItems.filter((item) => item.status === "missing").length;
  const reviewCount = scopedItems.filter((item) => item.status === "review").length;
  const activeFilter = statusFilter ?? (missingCount ? "missing" : reviewCount ? "review" : "all");

  const filteredItems = scopedItems.filter((item) =>
    (!parameterGroup || parameterGroup === item.group) &&
    (activeFilter === "all" || item.status === activeFilter) &&
    matchesTextQuery(search, [item.label, item.description, item.group, item.key, values[item.key] ?? item.value, item.unit]),
  );

  const grouped = new Map<string, SettingItem[]>();
  for (const item of filteredItems) {
    const groupItems = grouped.get(item.group) ?? [];
    groupItems.push(item);
    grouped.set(item.group, groupItems);
  }

  const reviewedItems = filteredItems.filter((item) => item.status === "review");
  const visibleReferences = new Set(reviewedItems.map((item) => item.key));

  const save = async () => {
    const updates = scopedItems.flatMap((item) => {
      const value = values[item.key] ?? item.value;
      const include = item.status === "review" ? reviewed && visibleReferences.has(item.key) : value !== item.value;
      return include && value.trim() ? [{ key: item.key, value }] : [];
    });
    if (updates.length === 0) {
      setError("Completa un dato pendiente o marca la revisión de las referencias para guardarlas.");
      return;
    }

    setSaving(true);
    setMessage("");
    setError("");
    try {
      const res = await apiFetch("/api/configuracion/parametros", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ updates, confirmReferences: reviewed }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !Array.isArray(data)) {
        setError(data?.error || "No se pudieron guardar los parámetros. Intenta de nuevo.");
        return;
      }
      setItems(data);
      setValues(Object.fromEntries((data as SettingItem[]).map((item) => [item.key, item.value || item.proposal || ""])));
      setReviewed(false);
      invalidateMasterSettingsCache();
      setMessage("Los valores guardados quedaron confirmados.");
    } catch {
      setError("No se pudieron guardar los parámetros. Revisa la conexión e intenta de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  const countryVal = (values["farm.country"] ?? "").trim();
  const isColombia = countryVal.toLowerCase() === "colombia";
  const selectedDept = (values["farm.department"] ?? "").trim();
  const deptMunicipalities = useMemo(() => {
    const filtered = getMunicipalitiesByDepartment(selectedDept, divipolaMunicipalities);
    return filtered.length > 0 ? filtered : divipolaMunicipalities;
  }, [selectedDept, divipolaMunicipalities]);

  const applyDivipolaSelection = useCallback((muni: DivipolaMunicipality) => {
    setValues((prev) => ({
      ...prev,
      "farm.country": "Colombia",
      "farm.department": muni.department,
      "farm.city": muni.municipality,
      "farm.dane_municipality_code": muni.daneCode,
      "farm.altitude_meters": String(muni.altitudeMeters),
      "farm.latitude": String(muni.latitude),
      "farm.longitude": String(muni.longitude),
    }));
  }, []);

  if (loading) return <p className="text-center py-10 text-slate-400">Cargando parámetros...</p>;

  return (
    <div className="space-y-5">
      <Card>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="font-semibold text-slate-700 flex items-center gap-2">
              <Settings className="w-4 h-4 text-slate-500" aria-hidden="true" />
              {title}
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              {description}
            </p>
          </div>
          <Button onClick={save} disabled={saving}>{saving ? "Guardando..." : "Guardar cambios"}</Button>
        </div>
        {scopedItems.length > 0 && (
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <Select
              label="Mostrar parámetros"
              touchSize="field"
              value={activeFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value as typeof statusFilter);
                setReviewed(false);
              }}
            >
              <option value="missing">Por diligenciar ({missingCount})</option>
              <option value="review">Referencias por revisar ({reviewCount})</option>
              <option value="all">Todos ({scopedItems.length})</option>
            </Select>
            {!group && (
              <Select label="Tema" touchSize="field" value={parameterGroup} onChange={(event) => {
                setParameterGroup(event.target.value);
                setReviewed(false);
              }}>
                <option value="">Todos los temas</option>
                {Array.from(new Set(scopedItems.map((item) => item.group))).sort().map((topic) => (
                  <option key={topic} value={topic}>{topic}</option>
                ))}
              </Select>
            )}
          </div>
        )}
        {reviewedItems.length > 0 && (
          <label className="mt-2 flex min-h-12 items-center gap-3 text-sm text-slate-700">
            <input type="checkbox" checked={reviewed} onChange={(event) => setReviewed(event.target.checked)} />
            Revisé las referencias que se muestran y confirmo sus valores.
          </label>
        )}
        {error && <p role="alert" className="mt-3 text-sm text-red-600 bg-red-50 p-3 rounded-lg">{error}</p>}
        {message && <p className="mt-3 text-sm text-green-700 bg-green-50 p-3 rounded-lg">{message}</p>}
      </Card>

      {scopedItems.length > 0 && (
        <TableSearch
          value={search}
          onChange={(value) => { setSearch(value); setReviewed(false); }}
          placeholder="Buscar parámetro por nombre, grupo, clave o descripción..."
          resultCount={filteredItems.length}
          totalCount={scopedItems.length}
        />
      )}

      {grouped.size === 0 ? (
        <Card>
          <EmptyState icon="clipboard" message={search ? "No hay parámetros que coincidan con la búsqueda" : activeFilter === "missing" ? "No hay parámetros por diligenciar en esta sección" : activeFilter === "review" ? "No hay referencias por revisar en esta sección" : "No hay parámetros disponibles en esta sección"} />
        </Card>
      ) : (
        Array.from(grouped, ([group, groupItems]) => (
        <Card key={group}>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h4 className="font-semibold text-slate-700">{group}</h4>
            {group === "Ubicación general" && isColombia && (
              <span className="text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1">
                Selector DIVIPOLA activo: al guardar, el sistema carga clima, precios y sanidad de la zona (o promedio regional/nacional).
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {groupItems.map((item) => {
              const currentValue = values[item.key] ?? item.value;
              const isCountryKey = item.key === "farm.country";
              const isDeptKey = item.key === "farm.department" && isColombia;
              const isCityKey = item.key === "farm.city" && isColombia;
              const isDaneKey = item.key === "farm.dane_municipality_code" && isColombia;

              return (
              <div key={item.key} className="border border-slate-200 rounded-lg p-3">
                {isCountryKey ? (
                  <div className="space-y-2">
                    <Select
                      label={`${item.label}${item.setupRequired ? " · requerido para el inicio" : ""}`}
                      value={isColombia ? "Colombia" : countryVal || customCountry ? "__OTHER__" : ""}
                      onChange={(e) => {
                        const chosen = e.target.value;
                        if (chosen === "Colombia") {
                          setCustomCountry(false);
                          setValues((prev) => ({ ...prev, "farm.country": "Colombia" }));
                        } else {
                          setValues((prev) => ({ ...prev, "farm.country": "" }));
                          setCustomCountry(true);
                        }
                      }}
                      help={item.description}
                    >
                      <option value="" disabled>Selecciona el país</option>
                      <option value="Colombia">Colombia (Catálogo oficial DIVIPOLA)</option>
                      <option value="__OTHER__">Otro país</option>
                    </Select>
                    {!isColombia && (customCountry || countryVal) && (
                      <Input
                        label="Nombre del país"
                        value={currentValue}
                        onChange={(e) => setValues((prev) => ({ ...prev, "farm.country": e.target.value }))}
                        placeholder="Ej: Ecuador, Perú, México"
                      />
                    )}
                  </div>
                ) : isDeptKey ? (
                  <Select
                    label={`${item.label} (DIVIPOLA)${item.setupRequired ? " · requerido para el inicio" : ""}`}
                    value={currentValue}
                    onChange={(e) => {
                      const dept = e.target.value;
                      setValues((prev) => ({
                        ...prev, "farm.department": dept, "farm.city": "", "farm.dane_municipality_code": "",
                      }));
                    }}
                    help={item.description}
                  >
                    <option value="" disabled>Selecciona el departamento</option>
                    {!departments.includes(currentValue) && currentValue && (
                      <option value={currentValue}>{currentValue}</option>
                    )}
                    {departments.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </Select>
                ) : isCityKey ? (
                  <Select
                    label={`${item.label} (Lista DIVIPOLA)${item.setupRequired ? " · requerido para el inicio" : ""}`}
                    value={currentValue}
                    onChange={(e) => {
                      const muni = resolveDivipolaMunicipality(e.target.value, values["farm.department"], divipolaMunicipalities);
                      if (muni) applyDivipolaSelection(muni);
                    }}
                    help="Seleccione el municipio oficial de Colombia; departamento, código DANE, coordenadas y altitud se completan automáticamente."
                  >
                    <option value="" disabled>Selecciona el municipio</option>
                    {!deptMunicipalities.some((m) => m.municipality === currentValue) && currentValue && (
                      <option value={currentValue}>{currentValue} (valor previo)</option>
                    )}
                    {deptMunicipalities.map((m) => (
                      <option key={m.daneCode} value={m.municipality}>
                        {m.municipality} ({m.department}) · {m.altitudeMeters} msnm
                      </option>
                    ))}
                  </Select>
                ) : isDaneKey ? (
                  <Select
                    label={`${item.label} (DIVIPOLA DANE)`}
                    value={currentValue}
                    onChange={(e) => {
                      const muni = resolveDivipolaMunicipality(e.target.value, undefined, divipolaMunicipalities);
                      if (muni) applyDivipolaSelection(muni);
                    }}
                    help="Al elegir el código DANE se actualizan municipio, departamento, coordenadas y altitud."
                  >
                    <option value="" disabled>Selecciona el código DANE</option>
                    {!divipolaMunicipalities.some((m) => m.daneCode === currentValue) && currentValue && (
                      <option value={currentValue}>{currentValue}</option>
                    )}
                    {divipolaMunicipalities.map((m) => (
                      <option key={m.daneCode} value={m.daneCode}>
                        {m.daneCode} — {m.municipality} ({m.department})
                      </option>
                    ))}
                  </Select>
                ) : item.multiline ? (
                  <Textarea
                    label={`${item.label}${item.setupRequired ? " · requerido para el inicio" : ""}`}
                    value={currentValue}
                    onChange={(e) => setValues((prev) => ({ ...prev, [item.key]: e.target.value }))}
                    help={item.description}
                  />
                ) : item.type === "boolean" ? (
                  <Select
                    label={`${item.label}${item.setupRequired ? " · requerido para el inicio" : ""}`}
                    value={currentValue}
                    onChange={(e) => setValues((prev) => ({ ...prev, [item.key]: e.target.value }))}
                    help={item.description}
                  >
                    <option value="" disabled>Selecciona una opción</option>
                    <option value="true">Activado (Sí)</option>
                    <option value="false">Desactivado (No)</option>
                  </Select>
                ) : (
                  <Input
                    label={`${item.label}${item.unit ? ` (${item.unit})` : ""}${item.setupRequired ? " · requerido para el inicio" : ""}`}
                    type={item.type === "number" || item.type === "integer" ? "number" : item.inputType || "text"}
                    step={item.step}
                    min={item.min}
                    max={item.max}
                    value={currentValue}
                    onChange={(e) => setValues((prev) => ({ ...prev, [item.key]: e.target.value }))}
                    help={item.description}
                  />
                )}
                <p className="text-[11px] text-slate-400 mt-2">
                  {item.status === "confirmed" ? "Confirmado" : item.status === "review" ? "Requiere confirmación" : "Pendiente de diligenciar"}
                  {item.reference !== null && <> · Referencia: <code>{item.reference}</code></>}
                </p>
                {item.sourceUrl ? (
                  <p className="mt-2 text-[11px] text-slate-600">
                    Fuente: <a className="font-medium text-emerald-700 underline" href={item.sourceUrl} target="_blank" rel="noreferrer">{item.sourceLabel || "Consultar fuente oficial"}</a>
                    {item.effectiveFrom ? ` · Vigente desde ${item.effectiveFrom}` : ""}
                  </p>
                ) : null}
                {item.reviewRequired ? (
                  <p className="mt-2 rounded-md bg-amber-50 px-2.5 py-2 text-[11px] text-amber-900">
                    Dato normativo: verifica la fuente y su vigencia antes de guardar. El valor aprobado se usará en operaciones nuevas.
                  </p>
                ) : null}
              </div>
              );
            })}
          </div>
        </Card>
      ))
      )}
    </div>
  );
}
