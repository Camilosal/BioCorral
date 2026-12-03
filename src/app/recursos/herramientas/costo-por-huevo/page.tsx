import { PublicPageShell } from "@/components/LegalPage";
import { buildPageMetadata } from "@/lib/seo";
import { EggCostCalculator } from "./EggCostCalculator";

const path = "/recursos/herramientas/costo-por-huevo";
const title = "Calculadora de costo por huevo y por cubeta";
const description = "Calcula cuánto te cuesta producir un huevo y una cubeta de 30. Compara el margen de dos calibres con tus precios de venta.";

export const metadata = buildPageMetadata({ title, description, path });

export default function EggCostPage() {
  return (
    <PublicPageShell
      title={title}
      intro={description}
      path={path}
      description={description}
      breadcrumbs={[
        { name: "Recursos", path: "/recursos" },
        { name: "Herramientas y calculadoras", path: "/recursos/herramientas" },
        { name: "Costo por huevo", path },
      ]}
    >
      <EggCostCalculator />
    </PublicPageShell>
  );
}
