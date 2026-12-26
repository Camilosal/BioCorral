import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { canManagePlatformTenants } from "@/lib/superadmin-tenants";
import MaestroAlimentosTable from "./_components/MaestroAlimentosTable";

export const dynamic = "force-dynamic";

/**
 * Pestaña de plataforma para curar el maestro global de alimentos (`feed_master_items`, las filas sin
 * `farm_id` que alimentan el catálogo de todas las granjas; el conteo se mide en la pantalla, no se escribe
 * acá). Espejo de /configuracion/conceptos-maestros:
 * la página solo gatea y delega, el servidor no baja datos — la lista entra por
 * `GET /api/superadmin/maestro-alimentos` desde el cliente.
 *
 * El gate replica `canManagePlatformTenants` (sesión de la granja base con rol admin/superadmin) porque la
 * pantalla es de plataforma; la autoridad final sigue siendo la API, que responde 401/403 a quien no gatea y
 * la tabla muestra el panel de «Acceso Restringido» en lugar de una lista vacía.
 */
export default async function MaestroAlimentosPage() {
  const user = await getSessionUser();
  if (!user || !canManagePlatformTenants(user)) {
    redirect("/inicio");
  }
  return <MaestroAlimentosTable />;
}
