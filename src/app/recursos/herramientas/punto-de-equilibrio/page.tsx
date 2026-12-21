import { JsonLd } from "@/components/JsonLd";
import { PublicPageShell } from "@/components/LegalPage";
import { buildJsonLd, buildPageMetadata, canonicalUrlFor } from "@/lib/seo";
import { BreakEvenCalculator } from "./BreakEvenCalculator";

const path = "/recursos/herramientas/punto-de-equilibrio";
const title = "Calculadora de punto de equilibrio unitario · BioCorral";
const description =
  "Calcula el precio de equilibrio por huevo, por bandeja de 30 o por kilo de carne con la fórmula FIN-05 de la contabilidad analítica, y detecta cuándo vendes por debajo de tu costo.";

export const metadata = buildPageMetadata({ title, description, path });

const STEPS = [
  "Elige la línea: huevos o carne.",
  "Registra los costos del período: gastos directos, alimento devengado, insumos, indirectos prorrateados, trabajo propio y depreciación.",
  "Registra la producción: huevos útiles, o kilos de canal y de peso vivo.",
  "Compara tu precio de venta con el precio de equilibrio y revisa la alerta de venta bajo costo.",
];

export default function BreakEvenPage() {
  const canonical = canonicalUrlFor(path);
  const jsonLd = buildJsonLd({
    path,
    title,
    description,
    breadcrumbs: [
      { name: "Recursos", path: "/recursos" },
      { name: "Herramientas y calculadoras", path: "/recursos/herramientas" },
      { name: "Punto de equilibrio", path },
    ],
    extraNodes: [
      {
        "@type": "HowTo",
        "@id": `${canonical}#howto`,
        name: "Calcular el punto de equilibrio unitario",
        description,
        step: STEPS.map((text, i) => ({
          "@type": "HowToStep",
          position: i + 1,
          name: text.split(":")[0],
          text,
        })),
      },
    ],
  });

  return (
    <PublicPageShell
      title={title}
      intro={description}
      path={path}
      description={description}
      breadcrumbs={[
        { name: "Recursos", path: "/recursos" },
        { name: "Herramientas y calculadoras", path: "/recursos/herramientas" },
        { name: "Punto de equilibrio", path },
      ]}
    >
      <section aria-label="Cómo se calcula">
        <h2 className="font-display text-xl font-bold">Cuatro pasos</h2>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-slate-800">
          {STEPS.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </section>
      <BreakEvenCalculator />
      <section aria-label="Fórmula y límites" className="mt-6 space-y-3">
        <div className="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-900">
          <p className="font-semibold">Fórmula FIN-05 (huevos) y FIN-06 (carne) · contabilidad analítica</p>
          <p className="mt-1">
            precio de equilibrio = (gastos directos + alimento devengado + insumos devengados +
            indirectos prorrateados + trabajo propio imputado + depreciación) ÷ unidades útiles.
          </p>
          <p className="mt-1">
            En huevos, la unidad es el huevo útil (colectados − rotos − descartados − incubación) y
            la bandeja de 30 es el huevo × 30. En carne, la unidad es el kilo de canal o el kilo en
            peso vivo.
          </p>
        </div>
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-900">
          <li>Resume costos registrados o asignados; no demuestra que se hayan capturado todos los costos del período ni la utilidad neta.</li>
          <li>El costo unitario se divide entre las unidades útiles producidas; la venta puede corresponder a existencias de otro período.</li>
          <li>Si el trabajo propio imputado está excluido, el precio de equilibrio queda más bajo: revisa el interruptor del formulario.</li>
        </ul>
      </section>
      <JsonLd data={jsonLd} />
    </PublicPageShell>
  );
}
