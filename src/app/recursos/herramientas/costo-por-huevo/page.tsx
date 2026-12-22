import { PublicPageShell } from "@/components/LegalPage";
import { buildPageMetadata, canonicalUrlFor } from "@/lib/seo";
import { EggCostCalculator } from "./EggCostCalculator";

const path = "/recursos/herramientas/costo-por-huevo";
const title = "Calculadora de costo por huevo y por cubeta";
const description =
  "Cuenta cuánto te cuesta producir un huevo y una cubeta de 30 con los datos de tu período: el concentrado que compras y el alimento que produces, lo que se queda en la casa y el empaque por cubeta vendida. Después compara dos calibres contra ese mismo costo.";

export const metadata = buildPageMetadata({ title, description, path });

const STEPS = [
  {
    name: "Cuenta el plantel",
    detail:
      "aves en postura, postura promedio, días del período y qué parte de lo producido sale realmente a la venta. El huevo que se queda en la casa costó pero no trae dinero.",
  },
  {
    name: "Registra el alimento",
    detail:
      "el concentrado que compras y el que produces en el predio, cada uno con sus gramos por ave y día y su precio por kilo. Lo cosechado vale aunque no tenga factura.",
  },
  {
    name: "Clasifica los egresos",
    detail:
      "lo que cambia con las aves —alimento, insumos y la huevera, que se cobra por cubeta vendida— y lo que paga el galpón —mano de obra, arriendo y servicios, ruta y desgaste—.",
  },
  {
    name: "Escribe lo que te pagan",
    detail:
      "el precio de la cubeta AAA y, si manejas una calidad menor, el del calibre B. Tú los escribes: la calculadora no los deduce de totales ni de promedios.",
  },
  {
    name: "Lee el costo y los dos márgenes",
    detail:
      "costo por huevo, costo por cubeta, el resultado del período y cuánto queda por encima o por debajo del costo en cada calibre.",
  },
];

const CARD =
  "rounded-[var(--iw-radius-card)] border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-subtle)] px-4 py-3 sm:px-5";

export default function EggCostPage() {
  const canonical = canonicalUrlFor(path);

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
      extraJsonLdNodes={[
        {
          "@type": "HowTo",
          "@id": `${canonical}#howto`,
          name: "Calcular el costo real de un huevo y de una cubeta de 30",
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
              Del plantel al margen: cada paso toma lo que tú escribiste o lo que de ahí se multiplica.
            </p>
          </div>
          <img
            src="/images/herramientas/costo-por-huevo.svg"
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
      <EggCostCalculator />
      <section aria-label="Cómo se calcula y sus límites" className="mt-6 space-y-3">
        <div className={CARD}>
          <p className="font-semibold text-[var(--iw-semantic-text-primary)]">
            Cómo se calcula el costo · contabilidad analítica
          </p>
          <p className="mt-1 text-sm leading-relaxed text-[var(--iw-semantic-text-primary)]">
            costo por huevo = gasto del período ÷ huevos comercializados. Se divide entre lo que sale del portón, no
            entre lo recolectado: el huevo que se queda en la casa no tiene precio, así que su parte del gasto la carga
            lo que sí se vende.
          </p>
          <p className="mt-1 text-sm leading-relaxed text-[var(--iw-semantic-text-primary)]">
            El alimento entra por las dos fuentes que bajan al comedero: los kilos de concentrado comprado a su precio
            y los kilos producidos en el predio a la tasa que tú escribas. La huevera y el empaque se cuentan por cubeta
            vendida, no como un gasto suelto del galpón.
          </p>
          <p className="mt-1 text-sm leading-relaxed text-[var(--iw-semantic-text-primary)]">
            Los dos calibres se comparan contra el mismo costo, porque el galpón cuesta lo mismo por huevo se venda como
            se venda. Lo que cambia entre ellos es cuánto te pagan, y eso se lee como margen por cubeta y como
            porcentaje del costo cubierto.
          </p>
        </div>
        <ul className="list-disc space-y-1 pl-5 text-sm text-[var(--iw-semantic-text-primary)]">
          <li>
            Resume lo que tú escribes: no demuestra que estén todos los costos del período ni calcula la utilidad del
            negocio.
          </li>
          <li>
            El costo divide entre lo comercializado. Si retienes huevo, sube: menos unidades cargan el mismo gasto del
            galpón.
          </li>
          <li>
            Aquí no hay aves de carne, así que todo el gasto del período carga sobre el huevo. Si también despachas
            aves, parte de ese gasto le toca a la carne y el costo por huevo baja: eso lo calcula la calculadora de
            punto de equilibrio.
          </li>
          <li>
            La cuenta es del período completo. Un día suelto sirve para el costo del alimento, pero no para el trabajo,
            el galpón ni el desgaste, que se pagan aunque no se recolecte.
          </li>
          <li>Todo se calcula en tu navegador y nada se guarda ni se envía.</li>
        </ul>
      </section>
    </PublicPageShell>
  );
}
