import Link from "next/link";
import { PublicPageShell } from "@/components/LegalPage";
import { buildPageMetadata } from "@/lib/seo";
import { MonitoringBudget } from "./MonitoringBudget";

const path = "/recursos/herramientas/presupuesto-seguimiento";
const title = "Presupuesto de seguimiento para proyectos rurales";
const description = "Organiza la puesta en marcha, el kit de campo, la formación y la operación de tu sistema de seguimiento. Usa tus valores y descarga el resultado.";

export const metadata = buildPageMetadata({ title, description, path });

export default function MonitoringBudgetPage() {
  return (
    <PublicPageShell title={title} intro={description} path={path} description={description}
      breadcrumbs={[
        { name: "Recursos", path: "/recursos" },
        { name: "Herramientas y calculadoras", path: "/recursos/herramientas" },
        { name: "Presupuesto de seguimiento", path },
      ]}>
      <p className="mb-4 text-sm">
        Consulta el <Link className="font-semibold underline" href="/planes?restorePlan=1&segment=aggregator#calculadora">configurador de Organización</Link> si necesitas estimar la suscripción.
        Antes de trasladar un valor, revisa los rubros que cubre para evitar duplicarlos.
      </p>
      <MonitoringBudget />
    </PublicPageShell>
  );
}
