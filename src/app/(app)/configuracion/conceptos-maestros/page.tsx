import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { canManagePlatformTenants } from "@/lib/superadmin-tenants";
import MaestrosConceptosTable from "./_components/MaestrosConceptosTable";

export const dynamic = "force-dynamic";

/**
 * Pestaña super-admin de curaduría del maestro de conceptos financieros
 * (CST-###/CAP-### + familias). El gate replica el patrón de
 * /configuracion/granjas: la sesión debe pertenecer a la granja base y tener
 * rol admin/superadmin (canManagePlatformTenants); el resto va a /inicio.
 * La autoridad final sigue siendo la API /api/superadmin/conceptos-maestros
 * (403 para quien no gatea).
 */
export default async function ConceptosMaestrosPage() {
  const user = await getSessionUser();
  if (!user || !canManagePlatformTenants(user)) {
    redirect("/inicio");
  }
  return <MaestrosConceptosTable />;
}
