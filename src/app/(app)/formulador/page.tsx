import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { canPerformAction } from "@/lib/rbac";
import { canManagePlatformTenants } from "@/lib/superadmin-tenants";
import { runWithFarmContext } from "@/db/tenant-context";
import { leerDespensa } from "@/lib/feeding/ficha-repository";
import { leerLotesVivos } from "@/lib/feeding/lote-etapa";
import FormuladorRacionClient from "./_components/FormuladorRacionClient";

export const dynamic = "force-dynamic";

// La página es servidor: precarga lo que la granja ya tiene (bodega y lotes vivos) para no pedirlo después.
export default async function FormuladorPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!canPerformAction(user.role, "inventory:read")) redirect("/inicio");
  // Se marcan las CLASES del maestro (IG-###) de los sacos con precio, no el id del saco: `disponibles` viaja en
  // la URL y el validador de `diet-query.ts` solo acepta códigos del catálogo. Dos sacos de IG-004 con precio
  // siguen siendo una sola marca marcada, y el motor ya los separa fila por fila.
  //
  // NO son la lista de candidatas. Marcar un alimento es FORZARLO dentro del plato, así que precargar la bodega
  // como marcas obligaba a mezclar todos los sacos de la granja —aunque hubiera un grano más barato y cumplidor—
  // y la calculadora dejaba de ser calculadora. Viajan como referencia: el sello «en tu bodega» del buscador y el
  // atajo «usa solo lo que tienes», que el productor pulsa cuando de verdad quiere eso.
  const { clasesDeBodega, lotes } = await runWithFarmContext(user.farmId, async () => ({
    clasesDeBodega: [...new Set((await leerDespensa()).filter((f) => f.precioKgTalCual !== null).map((f) => f.ig))]
      .filter((ig): ig is string => ig !== null),
    lotes: await leerLotesVivos(),
  }));
  // El cliente lee `useSearchParams`, así que va dentro de `Suspense` (guía de Next y convención de
  // `/analisis/reportes`).
  return (
    <Suspense fallback={<div className="p-8 text-center text-[var(--iw-semantic-text-secondary)]">Cargando la calculadora…</div>}>
      <FormuladorRacionClient
        idsDeBodega={clasesDeBodega}
        lotes={lotes}
        // El maestro se lee en la ficha y no se edita acá: quien puede curarlo recibe el enlace a su pantalla, que
        // escribe con candado de última edición. El mismo gate de `/configuracion/maestro-alimentos`, no uno nuevo.
        puedeCurarMaestro={canManagePlatformTenants(user)}
      />
    </Suspense>
  );
}
