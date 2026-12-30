import { PublicPageShell } from "@/components/LegalPage";
import { buildPageMetadata, canonicalUrlFor, SITE_NAME } from "@/lib/seo";
import { RacionCalculator } from "./RacionCalculator";

const path = "/recursos/herramientas/calculadora-de-raciones";
// El <h1> y el nombre del JSON-LD son el nombre de la página; la marca solo pertenece al título de la pestaña.
const heading = "Calculadora de raciones por etapa, abierta y sin cuenta";
const title = `${heading} · ${SITE_NAME}`;
const description =
  "Elige el animal y la etapa, agrega uno por uno los alimentos que tienes o produces y escribe cuánto te cuesta el kilo " +
  "comprado y cuánto te sale el kilo de lo que crías. " +
  "La calculadora arma la mezcla de menor costo que incluye todo lo que agregaste —el catálogo la completa— y, si algo " +
  "no cupo, lo dice con su remedio en un botón. Con los animales que digas, también cuánto cuesta alimentarlos al día y al mes. " +
  "Sin registro y sin guardar nada.";

export const metadata = buildPageMetadata({ title, description, path });

const STEPS = [
  {
    name: "Elige el animal y la etapa",
    detail:
      "gallinas, gallos, pollos de engorde, codornices, patos, conejos o cuyes, y dentro de cada uno las etapas publicadas en el catálogo: cría, levante, prepostura, postura activa o engorde. Cada etapa trae su ventana de ingesta y sus rangos de nutriente, leídos de las referencias que cita la plataforma (FEDNA, NRC, Hy-Line y Aviagen).",
  },
  {
    name: "Agrega lo que tienes",
    detail:
      "busca el alimento por su nombre de la región —maíz, choclo, elote— y agrégalo; en «Mis alimentos» dices cada cuánto se lo das y, si quieres, cuántos kilos te quedan para saber cuánto te alcanza. Todo lo que agregues se fuerza dentro de la mezcla y el catálogo la completa al menor costo. Si algo no cupo se dice con su motivo y con el remedio que el motor probó, en un botón.",
  },
  {
    name: "Escribe los dos precios",
    detail:
      "cuánto te cuesta el kilo comprado y cuánto te sale el kilo de lo que crías. El kilo es la unidad: da igual si compras saco, bulto, quintal o granel. Tú los escribes —BioCorral no publica precios de alimento— y con ellos se valora la mezcla y todo el lote.",
  },
  {
    name: "Di cuántos tienes",
    detail:
      "el número multiplica, no cambia la mezcla: con él salen los gramos del lote, lo que cuesta alimentarlo al día y al mes y los kilos que hay que comprar. Se queda en tu navegador.",
  },
  {
    name: "Ajusta la ración y el tope de tu finca",
    detail:
      "los gramos por animal y el porcentaje máximo de lo que crías. Vacíos, usan la ventana de la etapa; llenos, obligan a la mezcla a respetar lo que tú mandas. Los gramos que ves son los que pesas al mezclar: si el alimento de tu finca trae agua, la calculadora corrige el peso hacia arriba para que la ración alimente lo mismo que la tabla de la etapa, y separa cuánto es materia seca y cuánto agua.",
  },
];

const CARD =
  "rounded-[var(--iw-radius-card)] border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-subtle)] px-4 py-3 sm:px-5";

export default function CalculadoraDeRacionesPage() {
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
        { name: "Calculadora de raciones", path },
      ]}
      extraJsonLdNodes={[
        {
          "@type": "HowTo",
          "@id": `${canonical}#howto`,
          name: "Calcular una ración de mínimo costo por etapa",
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
      <RacionCalculator />

      <section
        aria-label="Cómo se calcula"
        className="mt-6 overflow-hidden rounded-[var(--iw-radius-card)] border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)]"
      >
        <div className="flex flex-col items-center gap-3 border-b border-[var(--iw-semantic-border-default)] px-4 py-4 sm:flex-row sm:justify-between sm:px-5">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-[var(--iw-semantic-text-primary)]">Cinco datos y una mezcla</h2>
            <p className="mt-1 max-w-prose text-xs leading-relaxed text-[var(--iw-semantic-text-secondary)]">
              Los cinco datos que se escriben arriba y lo que sale de cada uno.
            </p>
          </div>
          <img
            src="/images/herramientas/calculadora-de-raciones.svg"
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

      <section aria-label="Cómo se calcula y sus límites" className="mt-6 space-y-3">
        <div className={CARD}>
          <p className="font-semibold text-[var(--iw-semantic-text-primary)]">
            Cómo se llega a la mezcla
          </p>
          <p className="mt-1 text-sm leading-relaxed text-[var(--iw-semantic-text-primary)]">
            La respuesta sale de resolver un optimizador, no de una tabla fija: se busca la combinación más barata
            que cumple la etapa, y se dice con qué supuestos se calculó.
          </p>
          <p className="mt-1 text-sm leading-relaxed text-[var(--iw-semantic-text-primary)]">
            Los gramos que ves son los que pesas al mezclar. Si marcas lo que crías y ese alimento trae agua, la
            calculadora corrige el peso hacia arriba para que la ración alimente lo mismo que la tabla de la etapa.
          </p>
          <p className="mt-1 text-sm leading-relaxed text-[var(--iw-semantic-text-primary)]">
            Agrega lo que tienes y la mezcla lo incluye: el catálogo la completa al menor costo, y lo que no pudo
            usar se explica con su motivo.
          </p>
        </div>
        <details className={CARD}>
          <summary className="cursor-pointer font-semibold text-[var(--iw-semantic-text-primary)]">
            Cómo se calcula (versión técnica)
          </summary>
          <div className="mt-2 space-y-1">
            <p className="text-sm leading-relaxed text-[var(--iw-semantic-text-primary)]">
              La mezcla la resuelve un programador lineal sobre el maestro de alimentos. Las variables son kilogramos
              de materia seca de cada alimento y suman uno; la función objetivo minimiza el costo por kilo de materia
              seca de la mezcla (precio por kilo tal cual dividido entre el porcentaje de materia seca, que es como se
              compara de verdad un maíz contra una pasta sojera). Las restricciones son los rangos de la etapa:
              proteína, energía, calcio, fósforo disponible y fibra, más el tope de uso de cada alimento cuando el
              maestro lo tiene documentado.
            </p>
            <p className="text-sm leading-relaxed text-[var(--iw-semantic-text-primary)]">
              Los nutrientes salen del maestro de alimentos de la plataforma —filas revisadas y publicadas, con su
              fuente citada—, no de un catálogo genérico. Una fila sin % de materia seca, proteína, energía o calcio no
              entra a la mezcla y se cuenta entre las que quedaron fuera.
            </p>
            <p className="text-sm leading-relaxed text-[var(--iw-semantic-text-primary)]">
              La mezcla se expresa en peso tal cual, que es como se pesa al mezclar: los gramos por animal y día son la
              participación de cada alimento multiplicada por la ración. Y la ración no siempre son los gramos que
              escribiste. La ventana de ingesta de cada etapa está medida con dieta concentrada, así que al meterle
              forraje —una hoja al 20 % de materia seca es cuatro quintas partes agua— hay que echar más peso para
              llevar la misma energía: cuando entra alimento de tu finca, la calculadora corrige hacia arriba. Te
              muestra los gramos corregidos junto a los de la tabla y separa cuánto es materia seca y cuánto agua.
              Cambiar parte del concentrado por lo que crías cuesta poco, pero no es gratis: el precio es ese peso
              extra y el volumen del comedero.
            </p>
          </div>
        </details>
        <ul className="list-disc space-y-1 pl-5 text-sm text-[var(--iw-semantic-text-primary)]">
          <li>
            El costo usa dos precios que tú declaras: el kilo de lo comprado y el kilo de lo que crías. Sigue sin ser
            un precio por ingrediente —con los precios reales de tu bodega la mezcla puede cambiar—: esta respuesta es
            el método, no tu factura.
          </li>
          <li>
            Cuando falta un dato, la pantalla dice «Sin dato» y su motivo. Si una fila del maestro no tiene un
            nutriente cargado, la calculadora lo anuncia y no afirma la cifra que no puede calcular. Con cuenta, esa
            falta se ve en la pantalla de curación de tu granja.
          </li>
          <li>
            La tabla nutricional queda del lado de la cuenta: aquí ves la mezcla y su costo; la concentración de
            proteína, energía, calcio y fósforo por ingrediente y el contraste contra el rango de la etapa están en la
            calculadora de la app, junto con los precios reales de tu inventario.
          </li>
          <li>
            No se estima la conversión alimenticia. Un FCR solo se puede escalar si se conoce la dieta que lo produjo,
            y eso requiere los registros de tu lote.
          </li>
          <li>
            La ración no reemplaza la formulación técnica ni la supervisión veterinaria: el maestro cubre especies y
            etapas declaradas, y lo que no tiene curado lo muestra como falta en vez de rellenarlo.
          </li>
          <li>
            Lo que escribes no se guarda ni se asocia a una cuenta; la consulta se limita por dirección IP para que la
            herramienta siga abierta.
          </li>
        </ul>
      </section>
    </PublicPageShell>
  );
}
