import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BadgeCheck, ShieldCheck } from "lucide-react";
import { PublicPageShell } from "@/components/LegalPage";
import { getPublicPricingMatrix, getPublicPricingOffer } from "@/lib/pricing/quote";
import type { PricingMatrix } from "@/lib/pricing/types";
import { LEGAL } from "@/lib/legal";
import {
  CONDICIONES_PRUEBA,
  MECANICA_PAGO,
  NO_PUBLICAMOS,
  RETRACTO_PUNTOS,
  REGLA_PRECIO,
  TRANSPARENCIA_ENLACES,
  TRANSPARENCIA_VERIFICADO,
  type Afirmacion,
} from "@/lib/transparencia";
import { buildPageMetadata, buildSoftwareNode } from "@/lib/seo";

const TITLE = "Transparencia comercial: tarifas y facturación · BioCorral";
const DESCRIPTION =
  "Cómo se forma el precio de cada plan, cómo se cobra de verdad, qué incluye el acceso sin costo y qué preferimos no publicar.";

export const metadata: Metadata = buildPageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/transparencia",
  ogImage: "/images/guia/finanzas-presupuestos.webp",
  ogImageAlt: "Tarifas, facturación y condiciones comerciales de BioCorral",
});

const NUM = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 });

function cop(value: number): string {
  return "$" + NUM.format(value);
}

function rango(opcion: { from: number; to: number | null }): string {
  return opcion.to === null ? `${opcion.from} o más` : `${opcion.from}–${opcion.to}`;
}

function Seccion({ id, numero, titulo, intro, children }: {
  id: string;
  numero: string;
  titulo: string;
  intro?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-10" aria-labelledby={id}>
      <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--iw-semantic-action-primary)]">
        {numero} · {titulo}
      </p>
      <h2 id={id} className="mt-1 font-display text-2xl font-bold text-[var(--iw-semantic-text-primary)]">
        {titulo}
      </h2>
      {intro && <p className="mt-2 max-w-3xl leading-relaxed text-[var(--iw-semantic-text-secondary)]">{intro}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Afirmaciones({ items }: { items: readonly Afirmacion[] }) {
  return (
    <ol className="space-y-3">
      {items.map((item, idx) => (
        <li key={item.titulo} className="rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-4">
          <p className="flex items-start gap-2 font-semibold text-[var(--iw-semantic-text-primary)]">
            <span aria-hidden="true" className="font-mono text-[11px] font-bold text-[var(--iw-semantic-action-primary)]">
              {String(idx + 1).padStart(2, "0")}
            </span>
            {item.titulo}
          </p>
          <p className="mt-1 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">{item.texto}</p>
          <p className="mt-2 font-mono text-[11px] break-all text-[var(--iw-semantic-text-secondary)]">
            fuente: {item.evidencia.archivo}
          </p>
        </li>
      ))}
    </ol>
  );
}

function TablaTramos({ titulo, columna, filas }: {
  titulo: string;
  columna: string;
  filas: Array<[string, string, string]>;
}) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-[var(--iw-semantic-border-default)]">
      <table className="w-full min-w-[420px] border-collapse text-sm">
        <caption className="sr-only">{titulo}</caption>
        <thead>
          <tr className="bg-[var(--iw-semantic-bg-feature)]">
            <th scope="col" className="p-3 text-left font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-[var(--iw-semantic-text-secondary)]">
              {columna}
            </th>
            <th scope="col" className="p-3 text-right font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-[var(--iw-semantic-text-secondary)]">
              Precio
            </th>
            <th scope="col" className="p-3 text-left font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-[var(--iw-semantic-text-secondary)]">
              Ahorro contra la primera
            </th>
          </tr>
        </thead>
        <tbody>
          {filas.map(([etiqueta, precio, ahorro]) => (
            <tr key={etiqueta} className="border-t border-[var(--iw-semantic-border-default)]">
              <th scope="row" className="p-3 text-left font-semibold text-[var(--iw-semantic-text-primary)]">{etiqueta}</th>
              <td className="p-3 text-right font-mono text-[var(--iw-semantic-text-primary)]">{precio}</td>
              <td className="p-3 text-[var(--iw-semantic-text-secondary)]">{ahorro}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Matriz({ matriz, unidad }: { matriz: PricingMatrix; unidad: string }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-[var(--iw-semantic-border-default)]">
      <table className="w-full min-w-[560px] border-collapse text-sm">
        <caption className="sr-only">
          {`Matriz de ${unidad.toLowerCase()} por plazo, calculada con el motor de planes de BioCorral`}
        </caption>
        <thead>
          <tr className="bg-[var(--iw-semantic-bg-feature)]">
            <th scope="col" className="p-3 text-left font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-[var(--iw-semantic-text-secondary)]">
              {unidad}
            </th>
            {matriz.terms.map((term) => (
              <th
                key={term.months}
                scope="col"
                className="p-3 text-right font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-[var(--iw-semantic-text-secondary)]"
              >
                {term.months} meses
                {term.discountPct > 0 && (
                  <span className="mt-0.5 block font-sans text-[11px] font-semibold normal-case tracking-normal text-[var(--iw-semantic-action-primary)]">
                    −{term.discountPct} %
                  </span>
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {matriz.quantityOptions.map((cantidad) => (
            <tr key={cantidad} className="border-t border-[var(--iw-semantic-border-default)]">
              <th scope="row" className="p-3 text-left font-mono font-semibold text-[var(--iw-semantic-text-primary)]">
                {NUM.format(cantidad)}
              </th>
              {matriz.terms.map((term) => {
                const celda = matriz.cells.find((c) => c.quantity === cantidad && c.months === term.months);
                if (!celda) {
                  return (
                    <td key={term.months} className="p-3 text-right text-[var(--iw-semantic-text-secondary)]">—</td>
                  );
                }
                return (
                  <td key={term.months} className="p-3 text-right">
                    <span className="block font-mono font-semibold text-[var(--iw-semantic-text-primary)]">
                      {cop(celda.subscriptionTotalCop)}
                    </span>
                    <span className="block text-[11px] text-[var(--iw-semantic-text-secondary)]">
                      ≈ {cop(celda.monthlyEquivalentCop)}/mes
                      {celda.bonusActivations ? ` · +${celda.bonusActivations} bonos` : ""}
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function TransparenciaPage() {
  const oferta = getPublicPricingOffer();
  const matrizProductor = getPublicPricingMatrix("producer");
  const matrizOrganizacion = getPublicPricingMatrix("aggregator");
  const envio = oferta.catalog.benefits.find((b) => b.id === "shipping");
  const kit = oferta.catalog.benefits.find((b) => b.id === "physical-qr-kit");

  const primeraPlaza = oferta.producer.userTiers[0]?.priceCop ?? 0;
  const filasProductor: Array<[string, string, string]> = oferta.producer.userTiers.map((tramo) => {
    const ahorro = primeraPlaza > 0 ? Math.round(((primeraPlaza - tramo.priceCop) / primeraPlaza) * 100) : 0;
    return [
      `${rango(tramo)} usuarios`,
      `${cop(tramo.priceCop)} / usuario / mes`,
      ahorro > 0 ? `${ahorro} % menos por plaza` : "tramo base",
    ];
  });

  const primerBeneficiario = oferta.aggregator.beneficiaryTiers[0]?.priceCop ?? 0;
  const filasOrganizacion: Array<[string, string, string]> = oferta.aggregator.beneficiaryTiers.map((tramo) => {
    const ahorro = primerBeneficiario > 0
      ? Math.round(((primerBeneficiario - tramo.priceCop) / primerBeneficiario) * 100)
      : 0;
    return [
      `${rango(tramo)} beneficiarios`,
      `${cop(tramo.priceCop)} / beneficiario / mes`,
      ahorro > 0 ? `${ahorro} % menos por beneficiario` : "tramo base",
    ];
  });

  return (
    <PublicPageShell
      title="Transparencia comercial"
      intro="Las tarifas de BioCorral, cómo se forma cada total, qué pasa cuando alguien paga y qué preferimos no publicar. Los números no los escribió esta página: los calcula el mismo motor de la calculadora de planes."
      path="/transparencia"
      description={DESCRIPTION}
      breadcrumbs={[{ name: "Transparencia comercial", path: "/transparencia" }]}
      extraJsonLdNodes={[buildSoftwareNode()]}
    >
      <div className="rounded-2xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-feature)] p-5">
        <p className="flex flex-wrap items-center gap-2 text-sm text-[var(--iw-semantic-text-secondary)]">
          <BadgeCheck className="h-4 w-4 shrink-0 text-[var(--iw-semantic-status-success)]" aria-hidden="true" />
          Política de precios
          <span className="font-mono text-[11px] text-[var(--iw-semantic-text-primary)]">{oferta.policyVersion}</span>
          · política tributaria
          <span className="font-mono text-[11px] text-[var(--iw-semantic-text-primary)]">{oferta.taxPolicy.version}</span>
          · verificadas el {TRANSPARENCIA_VERIFICADO}
        </p>
        <p className="mt-2 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
          {oferta.taxPolicy.publicLabel} {oferta.catalog.benefits.length} prestaciones catalogadas con su estado real.
          Estos identificadores conservan el nombre técnico anterior del producto porque así siguen llamándose en el código
          y en la configuración del servidor.
        </p>
      </div>

      <Seccion
        id="regla"
        numero="01"
        titulo="Cómo se forma lo que se cobra"
        intro="Cinco pasos, en este orden exacto. Si cambia la política, cambian los números de abajo; el procedimiento es el que está en el código."
      >
        <Afirmaciones items={REGLA_PRECIO} />
      </Seccion>

      <Seccion
        id="productor"
        numero="02"
        titulo="Productor: tramos y plazos"
        intro={`Para granjas donde varias personas registran en distintos lugares. Hasta ${oferta.producer.maxUsers} usuarios por cuenta propia y plazos de ${oferta.producer.terms.map((t) => t.months).join(", ")} meses. El descuento por renovación es del ${oferta.producer.renewalDiscountPct} % en los plazos ${oferta.producer.renewalTerms.join(", ")} meses.`}
      >
        <TablaTramos
          titulo="Tramos de precio por usuario de BioCorral en el plan Productor"
          columna="Usuarios contratados"
          filas={filasProductor}
        />
        <div className="mt-4">
          <Matriz matriz={matrizProductor} unidad="Usuarios" />
          <p className="mt-2 text-xs leading-relaxed text-[var(--iw-semantic-text-secondary)]">
            Total pagado por el período completo, sin kit ni extras. El equivalente mensual es informativo: lo que se
            prepaga es el período. El descuento de fidelidad no está aplicado en la tabla porque depende de renovar una
            cuenta vigente.
          </p>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-4">
            <p className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--iw-semantic-action-primary)]">
              Localizaciones incluidas para el kit
            </p>
            <ul className="mt-2 space-y-1 text-sm text-[var(--iw-semantic-text-primary)]">
              {oferta.producer.locationBands.map((banda) => (
                <li key={banda.minUsers} className="flex justify-between gap-3">
                  <span>{banda.minUsers}–{banda.maxUsers} usuarios</span>
                  <span className="font-mono">hasta {banda.maxLocations}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-[var(--iw-semantic-text-secondary)]">
              {oferta.producer.includedAreasPerLocation} áreas incluidas por localización. Kit desde{" "}
              {oferta.producer.physicalKitMinMonths} meses en alta inicial.
            </p>
          </div>
          <div className="rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-4">
            <p className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--iw-semantic-action-primary)]">
              Cupos de Gina por persona y mes
            </p>
            <dl className="mt-2 space-y-1 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-[var(--iw-semantic-text-secondary)]">Gratis</dt>
                <dd className="font-mono text-[var(--iw-semantic-text-primary)]">
                  {oferta.free.gina.queriesPerUser} consultas · {oferta.free.gina.audiosPerUser} audios ·{" "}
                  {oferta.free.gina.attachmentsPerUser} adjuntos
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-[var(--iw-semantic-text-secondary)]">Pagado</dt>
                <dd className="font-mono text-[var(--iw-semantic-text-primary)]">
                  {oferta.producer.gina.queriesPerUser} consultas · {oferta.producer.gina.audiosPerUser} audios ·{" "}
                  {oferta.producer.gina.attachmentsPerUser} adjuntos
                </dd>
              </div>
            </dl>
            <p className="mt-2 text-xs text-[var(--iw-semantic-text-secondary)]">
              Audio de hasta {oferta.producer.gina.maxAudioSeconds} segundos en plan pagado y {oferta.free.gina.maxAudioSeconds}{" "}
              en Gratis. Cada audio o adjunto consume además una consulta y el saldo no se acumula al mes siguiente.
            </p>
          </div>
        </div>
      </Seccion>

      <Seccion
        id="organizacion"
        numero="03"
        titulo="Organización: tramos, plazos y activaciones bonificadas"
        intro={`Desde ${oferta.aggregator.minPaidBeneficiaries} beneficiarios con suscripción pagada y plazos de ${oferta.aggregator.terms.map((t) => t.months).join(", ")} meses. La estimadora llega hasta ${NUM.format(oferta.aggregator.maxEstimatorBeneficiaries)} beneficiarios; más allá se coordina con el equipo.`}
      >
        <TablaTramos
          titulo="Tramos de precio por beneficiario de BioCorral en el plan Organización"
          columna="Beneficiarios pagos"
          filas={filasOrganizacion}
        />
        <div className="mt-4">
          <Matriz matriz={matrizOrganizacion} unidad="Beneficiarios" />
          <p className="mt-2 text-xs leading-relaxed text-[var(--iw-semantic-text-secondary)]">
            Las activaciones bonificadas se suman al total activado de la cohorte, no al cobro: por eso cada celda puede
            mostrar más activados que beneficiarios pagos. La formación y el kit se calculan sobre los activados.
          </p>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-4">
            <p className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--iw-semantic-action-primary)]">
              Activaciones bonificadas por tamaño de cohorte
            </p>
            <ul className="mt-2 space-y-1 text-sm text-[var(--iw-semantic-text-primary)]">
              {oferta.aggregator.bonusTiers.map((tramo) => (
                <li key={tramo.minimum} className="flex justify-between gap-3">
                  <span>desde {NUM.format(tramo.minimum)} pagos</span>
                  <span className="font-mono">+{tramo.ratePct} %</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-4">
            <p className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--iw-semantic-action-primary)]">
              Formación incluida por cohorte inicial
            </p>
            <p className="mt-2 text-sm text-[var(--iw-semantic-text-primary)]">
              {oferta.aggregator.training.includedHours} horas compartidas: {oferta.aggregator.training.virtualLiveHours}{" "}
              sincrónicas, {oferta.aggregator.training.portalHours} autoguiadas y {oferta.aggregator.training.inPersonHours}{" "}
              presenciales grupales.
            </p>
            <p className="mt-2 text-xs leading-relaxed text-[var(--iw-semantic-text-secondary)]">
              La bolsa es por cohorte, no por beneficiario, y no se repite al renovar. Viáticos y desplazamientos se
              acuerdan aparte.
            </p>
          </div>
        </div>
      </Seccion>

      <Seccion
        id="extras"
        numero="04"
        titulo="Extras que sí tienen precio publicado"
        intro="Todo lo que no está en esta lista no tiene tarifa pública: se confirma antes de contratar. Los topes los impone la propia calculadora."
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-4">
            <p className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--iw-semantic-action-primary)]">
              Placas QR adicionales
            </p>
            <ul className="mt-2 space-y-1 text-sm text-[var(--iw-semantic-text-primary)]">
              {oferta.extraPlates.map((tramo) => (
                <li key={tramo.priceCop} className="flex justify-between gap-3">
                  <span>{tramo.upTo === null ? "desde la placa siguiente" : `hasta ${NUM.format(tramo.upTo)} placas`}</span>
                  <span className="font-mono">{cop(tramo.priceCop)} c/u</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-[var(--iw-semantic-text-secondary)]">
              Máximo {NUM.format(oferta.maxExtraPlates)} placas adicionales por cálculo.
            </p>
          </div>
          <div className="rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-4">
            <p className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--iw-semantic-action-primary)]">
              Paquetes de formación extra
            </p>
            <p className="mt-2 text-sm text-[var(--iw-semantic-text-primary)]">
              {oferta.extraTraining.packageHours} horas por {cop(oferta.extraTraining.packagePriceCop)}, hasta{" "}
              {oferta.maxExtraTrainingPackages} paquetes por cálculo.
            </p>
            <p className="mt-2 text-xs leading-relaxed text-[var(--iw-semantic-text-secondary)]">
              La modalidad presencial y los viáticos se confirman aparte; el precio cubre las horas, no el desplazamiento.
            </p>
          </div>
          {envio && (
            <div className="rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-4">
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--iw-semantic-action-primary)]">
                Envío de materiales
              </p>
              <p className="mt-2 text-sm text-[var(--iw-semantic-text-primary)]">{envio.coverage.producer.summary}</p>
              <ul className="mt-2 space-y-1 text-xs text-[var(--iw-semantic-text-secondary)]">
                {envio.coverage.producer.limits.map((limite) => (
                  <li key={limite}>{limite}</li>
                ))}
              </ul>
            </div>
          )}
          {kit && (
            <div className="rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-4">
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--iw-semantic-action-primary)]">
                Qué no garantiza el cálculo
              </p>
              <ul className="mt-2 space-y-1 text-xs text-[var(--iw-semantic-text-secondary)]">
                {kit.exclusions.map((exclusion) => (
                  <li key={exclusion}>{exclusion}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </Seccion>

      <Seccion
        id="mecanica"
        numero="05"
        titulo="Qué pasa cuando alguien paga"
        intro="El camino completo, descrito por lo que hace el código de la ruta de facturación. No es una promesa de marketing: es el orden en que ocurren las cosas."
      >
        <Afirmaciones items={MECANICA_PAGO} />
      </Seccion>

      <Seccion
        id="prueba"
        numero="06"
        titulo="Empezar sin pagar"
        intro="Quien pregunta por la prueba suele querer saber dos cosas: cuánto dura y qué pierde si no paga. Aquí están las dos."
      >
        <Afirmaciones items={CONDICIONES_PRUEBA} />
      </Seccion>

      <Seccion
        id="retracto"
        numero="07"
        titulo="Retracto y reembolsos"
        intro="La política completa está en su propia página, con el enlace a la autoridad de consumo. Este es el resumen, con las mismas condiciones."
      >
        <Afirmaciones items={RETRACTO_PUNTOS} />
      </Seccion>

      <Seccion
        id="nopublicamos"
        numero="08"
        titulo="Lo que no publicamos, y por qué"
        intro="Una página de transparencia que solo muestra lo conveniente no es transparente. Estas son las cifras que vas a tener que pedirnos."
      >
        <ul className="grid gap-3 sm:grid-cols-2">
          {NO_PUBLICAMOS.map((item) => (
            <li key={item.titulo} className="rounded-xl border border-[var(--iw-semantic-status-warning)]/35 bg-[var(--iw-semantic-bg-surface)] p-4">
              <p className="flex items-start gap-2 font-semibold text-[var(--iw-semantic-text-primary)]">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--iw-semantic-status-warning)]" aria-hidden="true" />
                {item.titulo}
              </p>
              <p className="mt-1 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">{item.texto}</p>
              {item.evidencia && (
                <p className="mt-2 font-mono text-[11px] break-all text-[var(--iw-semantic-text-secondary)]">
                  fuente: {item.evidencia.archivo}
                </p>
              )}
            </li>
          ))}
        </ul>
      </Seccion>

      <Seccion id="ir" numero="09" titulo="Dónde calcular y dónde firmar">
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {TRANSPARENCIA_ENLACES.map((enlace) => (
            <li key={enlace.href}>
              <Link
                href={enlace.href}
                className="flex h-full min-h-11 items-start gap-2 rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-4 hover:bg-[var(--iw-semantic-bg-feature)]"
              >
                <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-[var(--iw-semantic-action-primary)]" aria-hidden="true" />
                <span>
                  <span className="block font-semibold text-[var(--iw-semantic-text-primary)]">{enlace.label}</span>
                  <span className="mt-0.5 block text-sm leading-snug text-[var(--iw-semantic-text-secondary)]">{enlace.descripcion}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
          Si encuentras un número de esta página que no coincida con la calculadora, gana la calculadora y escríbenos a{" "}
          <a
            href={`mailto:${LEGAL.email}`}
            className="font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-2"
          >
            {LEGAL.email}
          </a>
          .
        </p>
      </Seccion>
    </PublicPageShell>
  );
}
