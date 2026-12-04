"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui";
import { apiFetch } from "@/lib/fetch";

type Commitment = {
  projectId: string; projectTitle: string; commitmentId: string; commitmentTitle: string;
  version: string; accepted: boolean; revoked: boolean; activities: string[];
};
type Evidence = { id: string; activity: string; confirmedAt: string };
type Preview = { confirmationId: string; project: string; commitment: string; activity: string; confirmedAt: string };

function label(path: string) {
  if (path.endsWith("/huevos")) return "Registro de huevos";
  if (path.endsWith("/soberania")) return "Destino al hogar";
  if (path.endsWith("/movimientos")) return "Movimiento de alimento";
  if (path.includes("/ventas")) return "Registro de venta";
  if (path.endsWith("/finanzas")) return "Movimiento financiero";
  if (path.endsWith("/control")) return "Revisión sanitaria";
  if (path.endsWith("/reproduccion")) return "Evento reproductivo";
  if (path.endsWith("/incubacion")) return "Registro de incubación";
  if (path.endsWith("/compostaje")) return "Registro de compostaje";
  return "Cierre de jornada";
}

async function requestProject(payload: Record<string, unknown>) {
  if (!navigator.onLine) throw new Error("Vuelve a conectarte para consultar Formación.");
  const response = await apiFetch("/api/onboarding/proyecto", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
  });
  if (!response.ok) throw new Error(response.status === 409
    ? "El compromiso cambió. Actualiza su estado y vuelve a revisar."
    : "Formación no pudo verificar la vinculación en este momento.");
  return response.json();
}

export default function FarmProjectCommitments() {
  const [data, setData] = useState<{ commitments: Commitment[]; records?: Evidence[] }>();
  const [choice, setChoice] = useState<{ commitmentId: string; receiptId: string }>();
  const [preview, setPreview] = useState<Preview>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => setData(await requestProject({ action: "status" })), []);
  useEffect(() => {
    let active = true;
    // Keep /inicio silent on initial probe failures when the farm has no linked cohort projects or is offline.
    void requestProject({ action: "status" }).then(
      (next) => {
        if (active) setData(next);
      },
      () => {},
    );
    return () => {
      active = false;
    };
  }, []);

  async function act(action: string, commitment: Commitment, receiptId?: string) {
    setBusy(true);
    setMessage("");
    try {
      const result = await requestProject({ action, projectId: commitment.projectId, commitmentId: commitment.commitmentId,
        version: commitment.version, receiptId, confirmed: true, confirmationId: preview?.confirmationId });
      if (action === "preview") {
        setPreview(result);
      } else {
        setPreview(undefined);
        await refresh();
        if (action === "share") setMessage("Formación confirmó que recibió la evidencia.");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "No se pudo actualizar el compromiso.");
    } finally {
      setBusy(false);
    }
  }

  if (!data?.commitments.length) {
    return null;
  }

  return (
    <section aria-label="Compromisos de proyecto" className="mb-5 space-y-3 rounded-xl border p-4">
      <h2 className="font-display text-xl font-semibold">Lo que propone mi proyecto</h2>
      {data.commitments.map((item) => (
        <div key={item.commitmentId} className="space-y-3">
          <h3 className="font-semibold">{item.commitmentTitle}</h3>
          <p>{item.projectTitle}</p>
          {item.revoked ? <p>Retiraste la aceptación de este compromiso.</p> : item.accepted ? <>
            <label className="block">
              Elige un registro confirmado
              <select className="mt-1 block min-h-12 max-w-full rounded-lg border p-2"
                value={choice?.commitmentId === item.commitmentId ? choice.receiptId : ""}
                onChange={(event) => {
                  setPreview(undefined);
                  setChoice({ commitmentId: item.commitmentId, receiptId: event.target.value });
                }}>
                <option value="">Seleccionar registro</option>
                {data?.records?.filter((record) => item.activities.includes(record.activity)).map((record) =>
                  <option key={record.id} value={record.id}>{label(record.activity)} · {record.confirmedAt.slice(0, 10)}</option>)}
              </select>
            </label>
            <Button type="button" variant="secondary" disabled={busy || choice?.commitmentId !== item.commitmentId || !choice?.receiptId}
              onClick={() => void act("preview", item, choice?.receiptId)}>Revisar evidencia</Button>
            <Button type="button" variant="secondary" disabled={busy} onClick={() => void act("revoke", item)}>Retirar aceptación</Button>
            {preview && choice?.commitmentId === item.commitmentId && (
              <div className="space-y-2 rounded-lg border p-3">
                <p>{preview.project} recibirá «{label(preview.activity)}» y su fecha de confirmación {preview.confirmedAt.slice(0, 10)}.</p>
                <Button type="button" disabled={busy} onClick={() => void act("share", item, choice.receiptId)}>Enviar evidencia a Formación</Button>
              </div>
            )}
          </> : <Button type="button" disabled={busy} onClick={() => void act("accept", item)}>Aceptar este compromiso</Button>}
        </div>
      ))}
      {message && <p role="status">{message}</p>}
      {message && <button type="button" className="min-h-12 underline" onClick={() => {
        setMessage("");
        void refresh().catch((error) => setMessage(error.message));
      }}>Actualizar estado</button>}
    </section>
  );
}
