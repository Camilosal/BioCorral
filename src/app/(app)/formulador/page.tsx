"use client";

import { Suspense } from "react";
import FormuladorRacionClient from "./_components/FormuladorRacionClient";

/** El cliente lee `useSearchParams`, así que la página lo monta dentro de `Suspense` (convención de `/analisis/reportes`). */
export default function FormuladorPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-[var(--iw-semantic-text-secondary)]">Cargando la calculadora…</div>}>
      <FormuladorRacionClient />
    </Suspense>
  );
}
