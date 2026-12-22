import { PublicPageShell } from "@/components/LegalPage";
import { buildPageMetadata, canonicalUrlFor, SITE_NAME } from "@/lib/seo";
import { BreakEvenCalculator } from "./BreakEvenCalculator";

const path = "/recursos/herramientas/punto-de-equilibrio";
// El <h1> y el nombre del JSON-LD son el nombre de la página; la marca solo pertenece al título de la pestaña.
const heading = "Calculadora de punto de equilibrio por huevo y por kilo de canal";
const title = `${heading} · ${SITE_NAME}`;
const description =
  "Parte de tus aves: cuántas están en postura, cuánto comen y cuánto cuesta el kilo de alimento. La calculadora reparte los gastos del período entre huevos y carne con los aves-día, descuenta lo que se queda en la casa y te da el precio de equilibrio por huevo, por cubeta de 30 y por kilo de canal.";

export const metadata = buildPageMetadata({ title, description, path });

const STEPS = [
  {
    name: "Cuenta el plantel",
    detail:
      "aves en postura, postura promedio, días del período y qué parte de lo producido sale realmente a la venta. De ahí salen los huevos, las cubetas vendidas y los aves-día de cada línea.",
  },
  {
    name: "Registra el alimento",
    detail:
      "el concentrado que compras y el que produces en la granja, cada uno con sus gramos por ave y día y su precio por kilo. La calculadora multiplica aves por consumo por días y te muestra el paso.",
  },
  {
    name: "Clasifica los egresos",
    detail:
      "lo que cambia con las aves —alimento, insumos y el empaque, que se cobra por unidad vendida— y lo que paga el galpón —mano de obra, arriendo y servicios, ruta y desgaste—, que es general del período y se reparte.",
  },
  {
    name: "Escribe lo que sale de la granja",
    detail:
      "el precio de la cubeta y, si salieron aves para carne, cuántas aves, cuántos kilos en canal cada una y cuánto pagaron por kilo.",
  },
  {
    name: "Lee las dos líneas juntas",
    detail:
      "equilibrio por huevo, por cubeta y por kilo de canal, egresos e ingresos del período y el margen sobre el costo de lo que vendiste.",
  },
];

const CARD =
  "rounded-[var(--iw-radius-card)] border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-subtle)] px-4 py-3 sm:px-5";

export default function BreakEvenPage() {
  const canonical = canonicalUrlFor(path);

  return (
    <PublicPageShell
      title={heading}
      intro={description}
      path={path}
      description={description}
      breadcrumbs={[
        { name: "Recursos", path: "/recursos" },
        { name: "Herramientas y calculadoras", path: "/recursos/herramientas" },
        { name: "Punto de equilibrio", path },
      ]}
      extraJsonLdNodes={[
        {
          "@type": "HowTo",
          "@id": `${canonical}#howto`,
          name: "Calcular el punto de equilibrio de un galpón de postura",
          description,
          step: STEPS.map((step, i) => ({
            "@type": "HowToStep",
            position: i + 1,
            name: step.name,
            text: `${step.name}: ${step.detail}`,
          })),
        },
      ]}
    >
      <section
        aria-label="Cómo se calcula"
        className="overflow-hidden rounded-[var(--iw-radius-card)] border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)]"
      >
        <div className="flex flex-col items-center gap-3 border-b border-[var(--iw-semantic-border-default)] px-4 py-4 sm:flex-row sm:justify-between sm:px-5">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-[var(--iw-semantic-text-primary)]">Cinco pasos</h2>
            <p className="mt-1 max-w-prose text-xs leading-relaxed text-[var(--iw-semantic-text-secondary)]">
              Del plantel al precio de equilibrio: cada paso toma lo que tú escribiste o lo que de ahí se multiplica.
            </p>
          </div>
          <img
            src="/images/herramientas/punto-de-equilibrio.svg"
            alt=""
            width={240}
            height={160}
            className="h-[124px] w-auto shrink-0"
          />
        </div>
        <ol className="px-4 py-4 sm:px-5">
          {STEPS.map((step, i) => (
            <li key={step.name} className="grid grid-cols-[1.75rem_1fr] gap-x-3">
              <span aria-hidden="true" className="flex flex-col items-center">
                <span className="font-display text-2xl font-bold leading-none tabular-nums text-[var(--iw-semantic-accent-ochre)]">
                  {i + 1}
                </span>
                {i < STEPS.length - 1 ? (
                  <span className="mt-1.5 w-px grow bg-[var(--iw-semantic-border-default)]" />
                ) : null}
              </span>
              <p className="pb-4 text-sm leading-relaxed text-[var(--iw-semantic-text-primary)]">
                <strong className="font-semibold">{step.name}</strong>: {step.detail}
              </p>
            </li>
          ))}
        </ol>
      </section>
      <BreakEvenCalculator />
      <section aria-label="Cómo se calcula y sus límites" className="mt-6 space-y-3">
        <div className={CARD}>
          <p className="font-semibold text-[var(--iw-semantic-text-primary)]">
            Cómo se calcula cada línea · contabilidad analítica
          </p>
          <p className="mt-1 text-sm leading-relaxed text-[var(--iw-semantic-text-primary)]">
            punto de equilibrio por unidad = gasto del período imputado a la línea ÷ unidades comercializadas de esa
            línea. El huevo se divide entre los huevos que salen a la venta y la carne entre los kilos en canal
            vendidos: lo que se queda en la casa no tiene precio, así que su parte del gasto la carga lo que sí se
            vende.
          </p>
          <p className="mt-1 text-sm leading-relaxed text-[var(--iw-semantic-text-primary)]">
            El gasto que sirve a las dos líneas se reparte con los aves-día: aves de postura por días frente a aves de
            carne por días. Puedes escribir tu propio porcentaje si sabes que la carne consumió otra proporción. El
            empaque no entra en ese reparto: cada cubeta y cada kilo cargan el suyo.
          </p>
          <p className="mt-1 text-sm leading-relaxed text-[var(--iw-semantic-text-primary)]">
            Los ingresos suman las dos ventas del período: cubetas comercializadas × precio de la cubeta, más kilos
            vendidos × precio del kilo. Tú escribes los precios; la calculadora no los deduce de totales ni de promedios
            anuales.
          </p>
        </div>
        <ul className="list-disc space-y-1 pl-5 text-sm text-[var(--iw-semantic-text-primary)]">
          <li>
            Resume lo que tú escribes: no demuestra que estén todos los costos del período ni calcula la utilidad del
            negocio.
          </li>
          <li>
            El costo se divide entre lo comercializado, no entre lo producido. Si retienes huevo o carne, el equilibrio
            sube: menos unidades cargan el mismo gasto del galpón.
          </li>
          <li>
            Si una línea no produjo, todo el gasto carga sobre la otra. Un galpón solo de postura o solo de aves de
            carne se lee igual de bien aquí.
          </li>
          <li>
            La carne se cuenta en kilos de canal. Si te compraron en peso vivo, ajusta el peso: el rendimiento del
            beneficio no se estima.
          </li>
          <li>Todo se calcula en tu navegador y nada se guarda ni se envía.</li>
        </ul>
      </section>
    </PublicPageShell>
  );
}
