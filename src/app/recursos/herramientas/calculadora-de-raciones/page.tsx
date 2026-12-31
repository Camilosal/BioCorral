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
    name: "¿Cuántos y cuánto comen?",
    corto: "Los gramos por animal y la cantidad: de los dos sale el costo del día.",
    detail:
      "La ración por animal y el número de animales. Vacíos, usan el punto medio de la ventana de la etapa; llenos," +
      " mandas tú, porque nadie conoce el balde como quien echa. El número multiplica, no cambia la mezcla: con los" +
      " dos salen los kilos del lote, lo que cuesta alimentarlo al día y al mes y lo que hay que comprar. Los gramos" +
      " que ves son los que pesas al mezclar: si el plato trae agua, la calculadora sube el peso para que alimente lo" +
      " mismo que la tabla de la etapa y separa cuánto es materia seca y cuánto agua.",
  },
  {
    name: "Topes de tu finca",
    corto: "Opcional: cuánto de lo tuyo entra y cuánto fresco admite el plato.",
    detail:
      "El porcentaje máximo de lo que tú crías —seco o fresco, porque en la finca también se da maíz, sorgo o un" +
      " deshidratado— y el porcentaje máximo de alimento con agua. Vacíos, usan el tope que declara la etapa; llenos," +
      " obligan a la mezcla a respetar lo que tú mandas.",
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

/** Lo que el productor se lleva de la herramienta, en tres frases que se pueden verificar en la misma pantalla. */
const APORTES: Array<[string, string]> = [
  [
    "Cuánto sale tu kilo de ración",
    "El costo por kilo, por animal al día y por lote al mes, tasado con los precios que tú escribiste —los de tu" +
      " zona, no los de una casa comercial.",
  ],
  [
    "Qué pasa si te falta uno",
    "Las mezclas alternativas recalculan la cuenta sin cada alimento: dicen si la etapa cierra sin él, qué lo" +
      " reemplaza y cuánto sube o baja.",
  ],
  [
    "Cuánto tienes que comprar",
    "Los kilos del lote al día y al mes, y hasta dónde puede llegar lo que crías en la finca sin que el plato deje" +
      " de cumplir.",
  ],
];

/**
 * La presentación de la herramienta, en la columna ancha del encabezado.
 *
 * `description` —una frase, para el `<meta>` y el JSON-LD— no alcanza para explicar qué se calcula y contra qué, así
 * que la pantalla la desarrolla acá: qué sale, por qué existe esto y con qué se queda quien la usa. Va en la
 * columna de 44 rem frente a la tarjeta ilustrada: una sola línea dejaba un hueco que se leía como página mal
 * cortada.
 */
function IntroCalculadora() {
  return (
    <>
      <p>
        Elige el animal y la etapa, di qué alimentos tienes y escribe cuánto te cuesta el kilo. La calculadora
        resuelve en el momento <b className="text-[var(--iw-semantic-text-primary)]">la mezcla de menor costo que
        cumple los rangos de proteína, energía, calcio, fósforo y fibra de esa etapa</b>, y te dice cuánto sale
        alimentar el lote al día y al mes. No es una receta guardada: es el mismo optimizador de la app corriendo
        sobre el maestro de alimentos, y se recalcula sola cada vez que cambias un precio o quitas un ingrediente.
      </p>
      <p>
        Existe porque el alimento es la mitad o más de lo que cuesta producir y, aun así, es el número que menos se
        puede revisar: las recetas vienen de afuera y el precio de la vereda no está en ninguna tabla. Acá el precio
        lo pones tú, y la mezcla se arma contra esa cifra.
      </p>
      <ul className="mt-3 grid gap-2">
        {APORTES.map(([titulo, detalle]) => (
          <li key={titulo} className="flex gap-2">
            <span aria-hidden="true" className={VIÑETA} />
            <span className="min-w-0 flex-1">
              <b className="text-[var(--iw-semantic-text-primary)]">{titulo}</b> — {detalle}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

/** La ilustración de la herramienta, ahora en el hueco del encabezado: adorna menos que un bloque de texto. */
function FiguraIntro() {
  return (
    // La tarjeta se estira con la columna y el dibujo sube con ella: a 240 px fijos el encabezado quedaba corto
    // frente a la introducción y la ilustración parecía pegada arriba de un espacio vacío.
    <figure className="flex h-full flex-col items-center justify-center gap-3 rounded-[var(--iw-radius-card)] border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-subtle)] p-4">
      <img
        src="/images/herramientas/calculadora-de-raciones.svg"
        alt=""
        width={240}
        height={160}
        className="h-auto w-full max-w-[30rem]"
      />
      <figcaption className="max-w-[26rem] text-center text-xs leading-snug text-[var(--iw-semantic-text-secondary)]">
        Escribes tus precios, sale una mezcla y se recalcula sola cuando cambias uno.
      </figcaption>
    </figure>
  );
}

export default function CalculadoraDeRacionesPage() {
  const canonical = canonicalUrlFor(path);

  return (
    <PublicPageShell
      title={heading}
      intro={<IntroCalculadora />}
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
                "Se limita por IP",
                "Para que la herramienta siga abierta a cualquiera, las consultas tienen un tope por dirección IP: si " +
                  "aparece el aviso de esperar, vuelve en unos minutos.",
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
