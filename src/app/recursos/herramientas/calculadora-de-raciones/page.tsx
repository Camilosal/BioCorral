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

      {/* La lectura quedó en lo que ninguna otra parte dice. Los cinco pasos ya están numerados en la pantalla, así
          que la lista repetida sale del DOM visible y se conserva solo en el JSON-LD (`step:` más arriba), que es
          donde le sirve a quien busca; el método corto vive en la franja del pie del resultado. Acá quedan la
          matemática fina tras el disclosure y los límites que hay que conocer antes de confiar la cifra. */}
      <section aria-label="Cómo se calcula y sus límites" className="mt-6 space-y-3">
        <div className={`${CARD} flex flex-col items-start gap-4 sm:flex-row sm:items-center`}>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-2xl font-bold tracking-tight text-[var(--iw-semantic-text-primary)]">
              Cómo se llega a la mezcla
            </h2>
            <p className="mt-1 max-w-prose text-sm leading-relaxed text-[var(--iw-semantic-text-primary)]">
              La respuesta sale de resolver un optimizador, no de una tabla fija: se busca la combinación más barata
              que cumple la etapa y se dice con qué supuestos se calculó. Los gramos que ves son los que pesas al
              mezclar, y si lo que crías trae agua el peso se corrige hacia arriba para que alimente lo mismo que la
              tabla de la etapa. Agrega lo que tienes: el catálogo completa al menor costo y lo que no pudo entrar se
              explica con su motivo.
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
        <ul className="grid gap-2 text-sm leading-relaxed text-[var(--iw-semantic-text-primary)] sm:grid-cols-2">
          <li>
            El costo usa dos precios que tú declaras —el kilo comprado y el kilo de lo que crías—, no los de tu
            bodega: con tus precios reales la mezcla puede cambiar. Esta respuesta es el método, no tu factura.
          </li>
          <li>
            La tabla nutricional queda del lado de la cuenta: aquí ves la mezcla y su costo; la concentración de
            proteína, energía, calcio y fósforo por ingrediente y su contraste contra el rango de la etapa están en la
            calculadora de la app, junto con los precios reales de tu inventario.
          </li>
          <li>
            Si falta un nutriente del maestro, la pantalla lo anuncia y no afirma la cifra que no puede calcular; con
            cuenta esa falta se ve en la pantalla de curación de tu granja. Tampoco se estima la conversión
            alimenticia: un FCR solo se escala si se conoce la dieta que lo produjo, y eso requiere tus registros.
          </li>
          <li>
            No reemplaza la formulación técnica ni la supervisión veterinaria: el maestro cubre especies y etapas
            declaradas, y lo que no tiene curado lo muestra como falta en vez de rellenarlo. Lo que escribes no se
            guarda ni se asocia a una cuenta; la consulta se limita por dirección IP para que la herramienta siga
            abierta.
          </li>
        </ul>
      </section>
    </PublicPageShell>
  );
}
