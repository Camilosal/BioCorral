import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { canPerformAction } from "@/lib/rbac";
import { runWithFarmContext } from "@/db/tenant-context";
import { leerDespensa } from "@/lib/feeding/ficha-repository";
import FormuladorRacionClient from "./_components/FormuladorRacionClient";

export const dynamic = "force-dynamic";

// La página es servidor: precarga lo que la granja ya tiene en bodega como despensa inicial (spec §6.1).
export default async function FormuladorPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!canPerformAction(user.role, "inventory:read")) redirect("/inicio");
  // Se marcan las CLASES del maestro (IG-###) de los sacos con precio, no el id del saco: `disponibles` viaja en
  // la URL y el validador de `diet-query.ts` solo acepta códigos del catálogo. Dos sacos de IG-004 con precio
  // siguen siendo una sola marca marcada, y el motor ya los separa fila por fila.
  const idsDeBodega = await runWithFarmContext(user.farmId, async () =>
    [...new Set((await leerDespensa()).filter((f) => f.precioKgTalCual !== null).map((f) => f.ig))]
      .filter((ig): ig is string => ig !== null),
  );
  // El cliente lee `useSearchParams`, así que va dentro de `Suspense` (guía de Next y convención de
  // `/analisis/reportes`).
  return (
    <Suspense fallback={<div className="p-8 text-center text-[var(--iw-semantic-text-secondary)]">Cargando la calculadora…</div>}>
      <FormuladorRacionClient idsDeBodega={idsDeBodega} />
    </Suspense>
  );
}
