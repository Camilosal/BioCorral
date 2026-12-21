"use client";

import { useEffect, useState } from "react";
import { Button, Input, Modal, Select, Textarea } from "@/components/ui";
import { apiFetch } from "@/lib/fetch";
import { useFinanceConcepts } from "@/lib/finance/use-finance-concepts";
import {
  DRIVER_LABELS,
  TREATMENT_LABELS,
  type ExpenseDriverType,
  type ExpenseTreatmentType,
} from "@/lib/finance/standard-expense-catalog";
import {
  CAPEX_CLASSIFICATION_LABELS,
  CAPEX_DESTINATIONS,
  CAPEX_DESTINATION_LABELS,
  type CapexClassificationType,
  type CapexDestinationType,
} from "@/lib/finance/standard-capex-catalog";

const NEW_FAMILY_OPTION = "__nueva_familia__";

/**
 * Estado de un LOC que se edita desde las pestañas de Configuración. Se
 * construye desde el item del catálogo (id = código LOC-###). Los campos
 * classification/destination/subfamily amplían el shape del brief para que el
 * formulario CAPEX precargue su vocabulario propio al editar.
 */
export interface ConceptLocalEditing {
  code: string;
  name: string;
  family: string;
  treatment?: string;
  driver?: string;
  priority: string;
  costUnit?: string;
  note?: string;
  isActive: boolean;
  classification?: string;
  destination?: string;
}

/**
 * Formulario de alta/edición de un concepto propio (LOC-###) de la granja.
 * Crea (POST) o edita (PUT) vía /api/configuracion/conceptos-propios; los
 * errores del servidor (400/403/404) se muestran con role="alert". La API
 * PUT no crea familias nuevas (solo POST), por eso la opción "Nueva familia"
 * solo existe al crear.
 */
export default function ConceptLocalForm({
  kind,
  onClose,
  onSaved,
  editing,
}: {
  kind: "egresos" | "capex";
  onClose: () => void;
  onSaved: () => void;
  editing?: ConceptLocalEditing | null;
}) {
  // Familias maestro+propias desde el hook (universo de gestión: incluye las
  // familias de LOC inactivos). Ambos hooks se montan siempre (regla de hooks);
  // el que no corresponde queda deshabilitado y nunca hace fetch.
  const egresosConcepts = useFinanceConcepts("egresos", kind === "egresos", { includeInactive: true });
  const capexConcepts = useFinanceConcepts("capex", kind === "capex", { includeInactive: true });
  const families: { code: string; name: string; label?: string }[] =
    kind === "egresos"
      ? egresosConcepts.families.map((f) => ({ code: f.code, name: f.name, label: f.label }))
      : capexConcepts.families.map((f) => ({ code: f.code, name: f.name, label: f.label }));

  const [name, setName] = useState(editing?.name ?? "");
  const initialFamily = editing?.family ?? (families[0]?.name ?? "");
  const [family, setFamily] = useState(initialFamily);
  const [useNewFamily, setUseNewFamily] = useState(false);
  const [newFamilyName, setNewFamilyName] = useState("");
  const [treatment, setTreatment] = useState<ExpenseTreatmentType>((editing?.treatment as ExpenseTreatmentType) ?? "VARIABLE");
  const [driver, setDriver] = useState<ExpenseDriverType>((editing?.driver as ExpenseDriverType) ?? "EVENTO");
  const [capexDriver, setCapexDriver] = useState(editing?.driver ?? "");
  const [classification, setClassification] = useState<CapexClassificationType>((editing?.classification as CapexClassificationType) ?? "CAPEX_DEPRECIABLE");
  const [destination, setDestination] = useState<CapexDestinationType | "">((editing?.destination as CapexDestinationType) ?? "");
  const [priority, setPriority] = useState(editing?.priority || "P2");
  const [costUnit, setCostUnit] = useState(editing?.costUnit ?? "");
  const [note, setNote] = useState(editing?.note ?? "");
  const [isActive, setIsActive] = useState(editing?.isActive ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Al editar, la familia actual siempre es seleccionable aunque el catálogo
  // aún no la liste (defensivo: evita perder el valor al guardar).
  const familyOptions = families.some((f) => f.name === family) || !family
    ? families
    : [{ code: "", name: family }, ...families];

  // Las familias llegan asincrónicas del hook: al crear, preselecciona la
  // primera cuando cargan (evita un estado vacío que el Select no muestra).
  useEffect(() => {
    if (!editing && !family && families.length > 0) setFamily(families[0].name);
  }, [editing, family, families]);

  const save = async () => {
    const trimmedName = name.trim();
    const familyValue = useNewFamily ? newFamilyName.trim() : family;
    if (!trimmedName) {
      setError("El nombre del concepto es obligatorio");
      return;
    }
    if (!familyValue) {
      setError("Selecciona o escribe la familia del concepto");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const body: Record<string, unknown> = { kind, name: trimmedName };
      if (editing) body.code = editing.code;
      if (useNewFamily) {
        body.family = familyValue;
        body.newFamily = familyValue;
      } else {
        body.family = familyValue;
        const meta = families.find((f) => f.name === familyValue);
        if (meta) {
          body.familyCode = meta.code;
          body.familyLabel = meta.label || meta.name;
        }
      }
      if (kind === "egresos") {
        body.treatment = treatment;
        body.driver = driver;
        body.priority = priority;
        body.costUnit = costUnit.trim();
      } else {
        body.classification = classification;
        body.destination = destination;
        body.priority = priority;
        body.driver = capexDriver.trim();
      }
      body.note = note.trim();
      if (editing) body.isActive = isActive;

      const response = await apiFetch("/api/configuracion/conceptos-propios", {
        method: editing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(data?.error || "No se pudo guardar el concepto");
      }
      onSaved();
      onClose();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={editing ? `Editar concepto propio ${editing.code}` : "Nuevo concepto propio"}
      subtitle={
        kind === "egresos"
          ? "Concepto del catálogo de egresos de esta granja; recibe código LOC-### automático."
          : "Concepto del catálogo CapEx de esta granja; recibe código LOC-### automático."
      }
      size="lg"
    >
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <Input
          id="concept-local-name"
          label="Nombre del concepto"
          touchSize="field"
          value={name}
          maxLength={150}
          required
          onChange={(event) => setName(event.target.value)}
          placeholder="Ej: Mangueras de riego propias"
        />
        <Select
          id="concept-local-family"
          label="Familia"
          touchSize="field"
          value={useNewFamily ? NEW_FAMILY_OPTION : family}
          onChange={(event) => {
            if (event.target.value === NEW_FAMILY_OPTION) setUseNewFamily(true);
            else {
              setUseNewFamily(false);
              setFamily(event.target.value);
            }
          }}
        >
          {familyOptions.map((f) => (
            <option key={f.name} value={f.name}>{f.name}</option>
          ))}
          {!editing && <option value={NEW_FAMILY_OPTION}>➕ Nueva familia</option>}
        </Select>
        {useNewFamily && (
          <Input
            id="concept-local-new-family"
            label="Nombre de la familia nueva"
            touchSize="field"
            value={newFamilyName}
            maxLength={120}
            required
            onChange={(event) => setNewFamilyName(event.target.value)}
            help="Se crea como familia propia de esta granja con código T<nn> automático."
          />
        )}
        {kind === "egresos" ? (
          <>
            <Select
              id="concept-local-treatment"
              label="Tratamiento"
              touchSize="field"
              value={treatment}
              onChange={(event) => setTreatment(event.target.value as ExpenseTreatmentType)}
            >
              {(Object.keys(TREATMENT_LABELS) as ExpenseTreatmentType[]).map((tr) => (
                <option key={tr} value={tr}>{tr} — {TREATMENT_LABELS[tr]}</option>
              ))}
            </Select>
            <Select
              id="concept-local-driver"
              label="Driver de costeo"
              touchSize="field"
              value={driver}
              onChange={(event) => setDriver(event.target.value as ExpenseDriverType)}
            >
              {(Object.keys(DRIVER_LABELS) as ExpenseDriverType[]).map((dr) => (
                <option key={dr} value={dr}>{dr} — {DRIVER_LABELS[dr]}</option>
              ))}
            </Select>
            <Input
              id="concept-local-cost-unit"
              label="Unidad de costo"
              touchSize="field"
              value={costUnit}
              maxLength={60}
              onChange={(event) => setCostUnit(event.target.value)}
              placeholder="Ej: dosis/unidad, mes, evento"
            />
          </>
        ) : (
          <>
            <Select
              id="concept-local-classification"
              label="Clasificación contable"
              touchSize="field"
              value={classification}
              onChange={(event) => setClassification(event.target.value as CapexClassificationType)}
            >
              {(Object.keys(CAPEX_CLASSIFICATION_LABELS) as CapexClassificationType[]).map((cls) => (
                <option key={cls} value={cls}>{CAPEX_CLASSIFICATION_LABELS[cls]}</option>
              ))}
            </Select>
            <Select
              id="concept-local-destination"
              label="Destino productivo (opcional)"
              touchSize="field"
              value={destination}
              onChange={(event) => setDestination(event.target.value as CapexDestinationType | "")}
            >
              <option value="">Sin destino</option>
              {CAPEX_DESTINATIONS.map((dest) => (
                <option key={dest} value={dest}>{CAPEX_DESTINATION_LABELS[dest]}</option>
              ))}
            </Select>
            <Input
              id="concept-local-capex-driver"
              label="Driver de reparto"
              touchSize="field"
              value={capexDriver}
              maxLength={60}
              onChange={(event) => setCapexDriver(event.target.value)}
              placeholder="Ej: lineal_m, unidades, evento"
            />
          </>
        )}
        <Select
          id="concept-local-priority"
          label="Prioridad"
          touchSize="field"
          value={priority}
          onChange={(event) => setPriority(event.target.value)}
        >
          <option value="P1">P1 (esencial)</option>
          <option value="P2">P2 (complementario)</option>
          {kind === "capex" && <option value="P3">P3 (diferible)</option>}
        </Select>
        <Textarea
          id="concept-local-note"
          label="Nota para el equipo"
          value={note}
          maxLength={500}
          onChange={(event) => setNote(event.target.value)}
          help="Control, evidencia o criterio de uso del concepto dentro de la granja."
        />
        {editing && (
          <label className="flex items-center gap-2 text-sm text-[var(--iw-semantic-text-primary)]">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(event) => setIsActive(event.target.checked)}
            />
            Activo (desmarcar desactiva el concepto sin borrar su historia)
          </label>
        )}
        {error && <p role="alert" className="text-sm text-[var(--iw-semantic-status-danger)]">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" disabled={saving} onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={saving}>{saving ? "Guardando…" : editing ? "Guardar cambios" : "Crear concepto"}</Button>
        </div>
      </form>
    </Modal>
  );
}
