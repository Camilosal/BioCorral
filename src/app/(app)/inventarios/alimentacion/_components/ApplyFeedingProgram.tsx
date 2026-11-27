"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import { apiFetch } from "@/lib/fetch";

export function ApplyFeedingProgram() {
  const router = useRouter();
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState("");

  async function applyProgram() {
    setWorking(true);
    setMessage("");
    try {
      const response = await apiFetch("/api/produccion/alimentacion/programa/ejecutar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const result = await response.json();
      if (!response.ok) {
        setMessage(result.error || "No se pudo aplicar el programa.");
        return;
      }
      const skipped = result.skippedItems?.length ?? 0;
      setMessage(`Consumos registrados: ${result.movementsCreated}. Procesado hasta ${result.throughDate}.` +
        (skipped ? ` Se omitieron ${skipped} alimentos sin conversión a masa.` : ""));
      router.refresh();
    } catch {
      setMessage("No se recibió confirmación. Puedes volver a aplicar el programa.");
    } finally {
      setWorking(false);
    }
  }

  return (
    <div className="mb-4">
      <Button onClick={applyProgram} disabled={working} variant="secondary">
        {working ? "Aplicando programa…" : "Aplicar consumos del programa"}
      </Button>
      {message && <p role="status" className="mt-2 text-sm text-slate-700">{message}</p>}
    </div>
  );
}
