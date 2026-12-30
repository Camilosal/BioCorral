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
      "Busca el alimento por su nombre de la región —maíz, choclo, elote— y agrégalo; en «Mis alimentos» dices cada " +
      "cuánto se lo das, cuántos kilos te quedan y cuánto te cuesta el kilo. Todo lo que agregues se fuerza dentro de " +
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
    name: "Ración y tope de tu finca",
    corto: "Opcional: tú mandas los gramos y cuánto de lo criado entra.",
    detail:
      "Los gramos por animal y el porcentaje máximo de lo que crías. Vacíos, usan la ventana de la etapa; llenos, " +
      "obligan a la mezcla a respetar lo que tú mandas. Los gramos que ves son los que pesas al mezclar: si el " +
      "alimento de tu finca trae agua, la calculadora sube el peso para que alimente lo mismo que la tabla de la " +
      "etapa y separa cuánto es materia seca y cuánto agua.",
  },
];

/** Cada paso, con su número dicho por el DOM y no por un contenedor: se lee suelto en un lector de pantalla. */
const VIÑETA = "mt-[6px] h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--iw-color-terracotta)]";

const CARD =
  "rounded-[var(--iw-radius-card)] border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-subtle)] px-4 py-3 sm:px-5";

/**
 * La franja al lado de la introducción: dice qué tiene que hacer la persona antes de tocar nada, en cinco renglones.
 *
 * Vive acá y no debajo del resultado porque es la pregunta de quien llega («¿y esto qué me pide?») y porque el
 * encabezado del shell es una columna de lectura dentro de un contenedor el doble de ancho: sin este bloque el
 * espacio sobrante se veía como un error de maquetación y solo empujaba scroll.
 */
function PasosVisibles() {
  return (
    <section
      aria-labelledby="pasos-titulo"
      className="rounded-[var(--iw-radius-card)] border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-subtle)] p-3.5"
    >
      <h2 id="pasos-titulo" className="font-display text-base font-bold text-[var(--iw-semantic-text-primary)]">
        Cinco pasos, en orden
      </h2>
      <ol className="mt-2 flex flex-col gap-1.5">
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

export default function CalculadoraDeRacionesPage() {
  const canonical = canonicalUrlFor(path);

  return (
    <PublicPageShell
      title={heading}
      intro={description}
      headerAside={<PasosVisibles />}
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

      {/* Los pasos ya están numerados arriba y en las tarjetas, así que acá no se repiten: queda lo que ninguna otra
          parte dice —la matemática fina tras el disclosure y los límites que hay que conocer antes de confiar la
          cifra— y el método corto vive en la franja del pie del resultado. */}
      <section aria-label="Cómo se calcula y sus límites" className="mt-6 space-y-3">
        <div className={`${CARD} flex flex-col items-start gap-4 sm:flex-row sm:items-center`}>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-2xl font-bold tracking-tight text-[var(--iw-semantic-text-primary)]">
              Cómo se llega a la mezcla
            </h2>
            <p className="mt-1 max-w-prose text-sm leading-relaxed text-[var(--iw-semantic-text-primary)]">
              No es una receta guardada: la respuesta se calcula en el momento buscando la combinación más barata que
              cumple los rangos de tu etapa. Debajo del resultado quedan escritos los supuestos con los que se
              calculó y, si algún alimento no pudo entrar, su motivo junto al botón que lo soluciona.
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
          <dl className="mt-2 grid gap-x-6 gap-y-2 sm:grid-cols-2">
            {[
              [
                "La búsqueda",
                "Un programador lineal prueba combinaciones del maestro de alimentos. Las variables son kilos de " +
                  "materia seca de cada alimento y suman uno; la restricción es el rango de la etapa y el tope de uso " +
                  "de cada alimento cuando el maestro lo tiene documentado.",
              ],
              [
                "Lo que se minimiza",
                "El costo por kilo de materia seca de la mezcla: precio por kilo tal cual dividido entre el " +
                  "porcentaje de materia seca. Así se compara de verdad un maíz contra una pasta sojera.",
              ],
              [
                "De dónde salen los nutrientes",
                "Del maestro de alimentos de la plataforma —filas revisadas y publicadas, con su fuente citada—, no " +
                  "de un catálogo genérico. Una fila sin materia seca, proteína, energía o calcio no entra a la " +
                  "mezcla y se cuenta entre las que quedaron fuera.",
              ],
              [
                "Por qué los gramos suben con el forraje",
                "La ventana de ingesta de cada etapa está medida con dieta concentrada. Una hoja al 20 % de materia " +
                  "seca es cuatro quintas partes agua, así que hay que echar más peso para llevar la misma energía. " +
                  "Cambiar parte del concentrado por lo que crías cuesta poco, pero no es gratis: el precio es ese " +
                  "peso extra y el volumen del comedero.",
              ],
            ].map(([termino, explicacion]) => (
              <div key={termino}>
                <dt className="text-sm font-bold text-[var(--iw-semantic-text-primary)]">{termino}</dt>
                <dd className="mt-0.5 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
                  {explicacion}
                </dd>
              </div>
            ))}
          </dl>
        </details>

        <section aria-labelledby="limites-titulo" className={CARD}>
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
      </section>
    </PublicPageShell>
  );
}
