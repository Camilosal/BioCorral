"use client";

import { useState } from "react";
import { Button, Input, Textarea } from "@/components/ui";
import { apiFetch } from "@/lib/fetch";
import type { ConceptCatalog } from "@/lib/finance/concept-customizations";

export type EditableConcept = { id: string; concept: string; localNote?: string };

export default function ConceptCustomizationForm({
  catalog, item, onClose, onSave,
}: {
  catalog: ConceptCatalog;
  item: EditableConcept;
  onClose: () => void;
  onSave: () => Promise<void>;
}) {
  const [name, setName] = useState(item.concept);
  const [note, setNote] = useState(item.localNote ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const save = async (reset: boolean) => {
    setSaving(true);
    setError("");
    try {
      const response = await apiFetch("/api/configuracion/conceptos", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ catalog, id: item.id, name, note, reset }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(data?.error || "No se pudo guardar el concepto");
      }
      await onSave();
      onClose();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-label={`Editar concepto ${item.id}`} className="mt-2 min-w-56 rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-subtle)] p-3">
      <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); void save(false); }}>
        <Input id="concept-custom-name" label="Nombre en esta granja" touchSize="field" value={name} maxLength={150} required onChange={(event) => setName(event.target.value)} />
        <Textarea id="concept-custom-note" label="Nota para el equipo" value={note} maxLength={500} onChange={(event) => setNote(event.target.value)} />
        {error && <p role="alert" className="text-sm text-[var(--iw-semantic-status-danger)]">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          {item.localNote !== undefined && <Button type="button" variant="secondary" disabled={saving} onClick={() => void save(true)}>Restaurar referencia</Button>}
          <Button type="button" variant="secondary" disabled={saving} onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={saving || !name.trim()}>{saving ? "Guardando…" : "Guardar concepto"}</Button>
        </div>
      </form>
    </section>
  );
}
