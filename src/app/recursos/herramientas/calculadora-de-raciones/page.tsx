import { PublicPageShell } from "@/components/LegalPage";
import { buildPageMetadata, canonicalUrlFor, SITE_NAME } from "@/lib/seo";
import { RacionCalculator } from "./RacionCalculator";

const path = "/recursos/herramientas/calculadora-de-raciones";
// El <h1> y el nombre del JSON-LD son el nombre de la página; la marca solo pertenece al título de la pestaña.
const heading = "Calculadora de raciones: la mezcla más barata que cumple tu etapa";
const title = `${heading} · ${SITE_NAME}`;
const description =
  "Elige el animal, la etapa y escribe cuánto te cuesta el kilo comprado. La calculadora arma la mezcla de menor " +
  "costo que cumple la etapa, con los alimentos que tienes, y te dice cuánto cuesta alimentar tu lote al día y al " +
  "mes. Sin registro y sin guardar nada.";

export const metadata = buildPageMetadata({ title, description, path });

/**
 * Los cinco pasos, dichos como los nombra la pantalla (los títulos de las tarjetas son estos mismos), con dos
 * longitudes: `corto` para la franja del encabezado y `detail` para el JSON-LD, que es donde la explicación larga
 * le sirve a quien busca y a quien responde con IA.
 */
const STEPS = [
  {
    name: "¿Qué crías?",
    corto: "El animal manda: cada uno tiene su mezcla y sus etapas.",
    detail:
      "Gallinas, gallos, pollos de engorde, codornices, patos, conejos o cuyes. Cada animal tiene su mezcla y sus " +
      "etapas, y la calculadora solo afirma las que el maestro de la plataforma tiene curadas: las que no, se dicen " +
      "como falta.",
  },
  {
    name: "¿En qué etapa está?",
    corto: "Cría, levante, prepostura, postura o engorde, con su propio rango.",
    detail:
      "Las etapas publicadas en el catálogo para ese animal. Cada etapa trae su ventana de ingesta y sus rangos de " +
      "proteína, energía, calcio, fósforo y fibra, leídos de las referencias que cita la plataforma (FEDNA, NRC, " +
      "Hy-Line y Aviagen).",
  },
  {
    name: "Alimentos y precios",
    corto: "Marca lo que tienes, escríbele el precio y el catálogo completa lo que falta.",
    detail:
      "Busca el alimento por su nombre de la región —maíz, choclo, elote— y agrégalo; en «Mis alimentos» dices a " +
      "cuánto te cuesta el kilo, si lo crías tú o lo compras y cada cuánto se lo das. Todo lo que agregues se fuerza dentro de " +
      "la mezcla y el catálogo la completa al menor costo; si algo no cupo, se dice con su motivo y con el remedio en " +
      "un botón. Los dos precios —el kilo comprado y el kilo de lo que crías— los escribes tú, porque la plataforma " +
      "no publica precios de alimento.",
  },
  {
    name: "¿Cuántos tienes?",
    corto: "Solo multiplica: da el costo del lote al día y al mes.",
    detail:
      "El número multiplica, no cambia la mezcla: con él salen los gramos del lote, lo que cuesta alimentarlo al día " +
      "y al mes y los kilos que hay que comprar. Se queda en tu navegador.",
  },
  {
    name: "Ración y topes de tu finca",
    corto: "Opcional: tú mandas los gramos, cuánto de lo tuyo entra y cuánto fresco.",
    detail:
      "Los gramos por animal, el porcentaje máximo de lo que tú crías —seco o fresco, porque en la finca también se" +
      " da maíz, sorgo o un deshidratado— y el porcentaje máximo de alimento con agua. Vacíos, usan la ventana y el" +
      " tope de la etapa; llenos, obligan a la mezcla a respetar lo que tú mandas. Los gramos que ves son los que" +
      " pesas al mezclar: si el plato trae agua, la calculadora sube el peso para que alimente lo mismo que la tabla" +
      " de la etapa y separa cuánto es materia seca y cuánto agua.",
  },
];

/**
 * El método, dicho UNA sola vez. Antes vivía en tres sitios de la página y los tres contaban lo mismo con otras
 * palabras: cuatro pasos en voz baja y las mismas cuatro afirmaciones en voz técnica, en dos bloques aparte más
 * uno al pie del resultado. Acá cada paso lleva su frase cotidiana y debajo la precisión que le corresponde, sin
 * repetir el paso vecino.
 */
const METODO = [
  {
    titulo: "Mira qué necesitan",
    llano: "Proteína, energía, calcio, fósforo y fibra según la etapa, con los rangos que cita la plataforma.",
    tecnica:
      "Cada etapa publicada trae su ventana de ingesta y sus rangos, leídos de FEDNA, NRC, Hy-Line y Aviagen. Una " +
      "fila del maestro a la que le falta materia seca, proteína, energía o calcio no entra a la mezcla y se cuenta " +
      "entre las que quedaron fuera.",
  },
  {
    titulo: "Revisa lo que tienes",
    llano: "Todo lo que agregaste intenta entrar; el tope de uso de cada alimento y el máximo de lo criado mandan.",
    tecnica:
      "Un programador lineal prueba combinaciones del maestro de alimentos en dos fases. Las variables son kilos de " +
      "materia seca de cada alimento, suman uno, y las restricciones son el rango de la etapa y el tope de uso cuando " +
      "el maestro lo tiene documentado.",
  },
  {
    titulo: "Busca lo más barato",
    llano: "Completa con el catálogo al menor costo, con los precios que tú escribiste.",
    tecnica:
      "Se minimiza el costo por kilo de materia seca —precio por kilo tal cual dividido entre el porcentaje de " +
      "materia seca—, que es la única unidad con la que un grano se compara de verdad con una hoja.",
  },
  {
    titulo: "Ajusta el peso",
    llano: "Si el plato lleva forraje con agua, son más gramos en el balde para alimentar lo mismo.",
    tecnica:
      "La ventana de ingesta de la etapa está medida con dieta concentrada. Una hoja al 20 % de materia seca es " +
      "cuatro quintas partes agua, así que hay que subir el peso para llevar la misma energía. Cuesta gramos y " +
      "volumen de comedero, no nutrición.",
  },
  {
    titulo: "Se recalcula contigo",
    llano: "Cada alimento, precio o tope que cambias vuelve a calcular la mezcla y el costo desde cero.",
    tecnica:
      "La mezcla que ves es la óptima para los datos de ese momento. «Ver mezclas alternativas» re-resuelve el mismo " +
      "problema sacando un ingrediente a la vez: dice si la etapa cierra sin él, qué lo reemplaza y cuánto cambia " +
      "el costo.",
  },
];

/** Cada paso, con su número dicho por el DOM y no por un contenedor: se lee suelto en un lector de pantalla. */
const VIÑETA = "mt-[6px] h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--iw-color-terracotta)]";

const CARD =
  "rounded-[var(--iw-radius-card)] border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-subtle)] px-4 py-3 sm:px-5";

/**
 * La fila de los cinco pasos, debajo de la introducción y a lo ancho de la página.
 *
 * Vivía al lado del párrafo del encabezado: cinco renglones en una columna de 22 rem competían con la promesa de
 * la página y desordenaban la pantalla. En una fila se lee como lo que es —un índice, no el contenido—, y en el
 * celular se apila sin perder el número.
 */
function PasosVisibles() {
  return (
    <section aria-labelledby="pasos-titulo" className={`${CARD} mb-6`}>
      <h2
        id="pasos-titulo"
        className="font-display text-base font-bold text-[var(--iw-semantic-text-primary)]"
      >
        Cinco pasos, en orden
      </h2>
      <ol className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {STEPS.map((step, i) => (
          <li key={step.name} className="flex gap-2">
            <b
              aria-hidden="true"
              className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--iw-semantic-accent-ochre)] text-xs font-bold tabular-nums text-[var(--iw-semantic-text-on-accent)]"
            >
              {i + 1}
            </b>
            <span className="min-w-0 text-sm leading-snug text-[var(--iw-semantic-text-primary)]">
              <b>{step.name}</b> — {step.corto}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** La ilustración de la herramienta, ahora en el hueco del encabezado: adorna menos que un bloque de texto. */
function FiguraIntro() {
  return (
    <figure className="rounded-[var(--iw-radius-card)] border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-subtle)] p-3">
      <img
        src="/images/herramientas/calculadora-de-raciones.svg"
        alt=""
        width={240}
        height={160}
        className="mx-auto h-auto w-full max-w-[15rem]"
      />
      <figcaption className="mt-2 text-xs leading-snug text-[var(--iw-semantic-text-secondary)]">
        Nada se guarda: escribes tus precios, sale una mezcla y se recalcula sola cuando cambias uno.
      </figcaption>
    </figure>
  );
}

export default function CalculadoraDeRacionesPage() {
  const canonical = canonicalUrlFor(path);

  return (
    <PublicPageShell
      title={heading}
      intro={description}
      headerAside={<FiguraIntro />}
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
      <PasosVisibles />

      <RacionCalculator />

      {/* Un solo bloque dice cómo se llega al número. La lista de límites sigue debajo porque no es método: es lo
          que hay que saber antes de usar la cifra, y ninguna otra parte de la página lo afirma. */}
      <section aria-labelledby="metodo-titulo" className={`${CARD} mt-6`}>
        <h2 id="metodo-titulo" className="font-display text-lg font-bold text-[var(--iw-semantic-text-primary)]">
          Cómo se calcula
        </h2>
        <p className="mt-1 max-w-prose text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
          No es una receta guardada: la mezcla se calcula en el momento, buscando la combinación más barata que cumple
          los rangos de tu etapa.
        </p>
        <ol className="mt-3 grid gap-3 sm:grid-cols-2">
          {METODO.map((paso, i) => (
            <li key={paso.titulo} className="flex gap-2">
              <b
                aria-hidden="true"
                className="mt-0.5 shrink-0 tabular-nums text-sm font-bold text-[var(--iw-semantic-action-primary)]"
              >
                {i + 1}.
              </b>
              <span className="min-w-0">
                <b className="text-sm text-[var(--iw-semantic-text-primary)]">{paso.titulo}</b>
                <span className="block text-sm leading-relaxed text-[var(--iw-semantic-text-primary)]">
                  {paso.llano}
                </span>
                <span className="mt-0.5 block text-xs leading-relaxed text-[var(--iw-semantic-text-secondary)]">
                  {paso.tecnica}
                </span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="limites-titulo" className={`${CARD} mt-3`}>
          <h2 id="limites-titulo" className="font-display text-lg font-bold text-[var(--iw-semantic-text-primary)]">
            Lo que hay que saber antes de usar la cifra
          </h2>
          <ul className="mt-2 grid gap-2 text-sm leading-relaxed text-[var(--iw-semantic-text-primary)] sm:grid-cols-2">
            {[
              [
                "Es el método, no tu factura",
                "El costo usa los dos precios que tú escribes. Con los precios reales de tu bodega la mezcla puede " +
                  "cambiar.",
              ],
              [
                "El kilo de carne y de huevo es un promedio",
                "Sale de la curva de la raza publicada y del rendimiento de faena del catálogo, no de tus pesajes. " +
                  "Pesa tus animales y verás el tuyo.",
              ],
              [
                "La tabla fina está en la cuenta",
                "La proteína, la energía, el calcio y el fósforo de cada ingrediente, comparados contra la etapa, y " +
                  "los precios de tu inventario viven en la calculadora de la app.",
              ],
              [
                "Lo que falta se anuncia",
                "Si el catálogo no tiene un nutriente, la pantalla lo dice en vez de rellenar la cifra. Con cuenta, " +
                  "ese hueco se ve en la pantalla de curación de tu granja.",
              ],
              [
                "No reemplaza al técnico",
                "No sustituye la formulación técnica ni la supervisión veterinaria: cubre las especies y etapas " +
                  "declaradas en el maestro.",
              ],
              [
                "Nada se guarda",
                "Lo que escribes no se guarda ni se asocia a una cuenta. La consulta se limita por dirección IP para " +
                  "que la herramienta siga abierta.",
              ],
            ].map(([titulo, detalle]) => (
              <li key={titulo} className="flex gap-2">
                <span aria-hidden="true" className={VIÑETA} />
                <span className="min-w-0 flex-1">
                  <b>{titulo}</b> — {detalle}
                </span>
              </li>
            ))}
          </ul>
      </section>
    </PublicPageShell>
  );
}
