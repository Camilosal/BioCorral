import type { Metadata } from "next";
import Link from "next/link";
import { PublicPageShell } from "@/components/LegalPage";
import { IllustratedFieldStory } from "@/components/landing/IllustratedFieldStory";
import { buildPageMetadata } from "@/lib/seo";

const TITLE = "Realidad del campo y soluciones en galpón · IwaGranja";
const DESCRIPTION =
  "Cómo resolvemos los 6 dolores reales del galpón y la granja mixta: operación sin señal, subsidio cruzado, retiro ICA, mermas NTC 1240 y bodega.";

export const metadata: Metadata = buildPageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/realidad-campo",
  ogImage: "/images/guia/captura-rapida-modal.webp",
  ogImageAlt: "Captura rápida sin señal en el galpón con IwaGranja",
});

const FIELD_PAINS = [
  {
    code: "RETO 02 · DINERO Y MARGEN REAL",
    pain: "No saber si realmente se gana o qué especie está sosteniendo a la otra",
    reality:
      "Cuando se mezclan gastos de luz, mano de obra y concentrado entre ponedoras, engorde, conejos o cuyes, el subsidio cruzado oculta qué lote da pérdida y se termina vendiendo por debajo del costo.",
    solution:
      "Contabilidad analítica por especie y lote: separa costos directos, prorratea indirectos compartidos y muestra el punto de equilibrio unitario antes de facturar.",
    moduleLink: "/bitacora/cuanto-cuesta-producir-un-huevo",
    moduleLabel: "Aprender a calcular el costo de un huevo",
  },
  {
    code: "RETO 03 · HUEVOS Y MERMAS",
    pain: "Huevos nuevos saliendo antes que los viejos y rotos que descuadran caja",
    reality:
      "Sin control por tamaño ni orden de salida (PEPS), las cubetas más antiguas pierden frescura en bodega y los descartes nunca se reflejan en el rendimiento real del lote.",
    solution:
      "Clasificación NTC 1240 de Jumbo a C en cubetas de 30 unidades, descuento de rotos antes de entrar a bodega y salida PEPS obligatoria al vender.",
    moduleLink: "/guia#mod-produccion",
    moduleLabel: "Ver postura NTC 1240",
  },
  {
    code: "RETO 04 · INOCUIDAD Y SANIDAD",
    pain: "Olvidar fechas de vacuna o despachar lotes en tiempo de retiro",
    reality:
      "Un descuido tras aplicar un antibiótico o antiparasitario pone en riesgo al consumidor, al comprador institucional y la certificación sanitaria de toda la granja.",
    solution:
      "Calendario sanitario ICA precargado y bloqueo preventivo automático: mientras un lote esté en tiempo de retiro, la app impide registrar ventas de huevo o carne de ese lote.",
    moduleLink: "/guia#mod-sanidad",
    moduleLabel: "Ver sanidad y bloqueos",
  },
  {
    code: "RETO 05 · ALIMENTO Y BODEGA",
    pain: "Quedarse sin bultos de concentrado a mitad de semana",
    reality:
      "Calcular al ojo cuántos bultos quedan para 400 aves o 60 conejos genera compras de urgencia más caras o cambios bruscos de dieta.",
    solution:
      "Inventario por bultos de 40 kg con descuento automático al alimentar, cálculo de días de cobertura restantes y alerta temprana de reposición.",
    moduleLink: "/guia#mod-almacen",
    moduleLabel: "Ver alimento y bodega",
  },
  {
    code: "RETO 06 · ADOPCIÓN DEL EQUIPO",
    pain: "Sistemas complejos que el operario abandona a la primera semana",
    reality:
      "La mayoría del software agropecuario muestra decenas de menús contables y configuraciones históricas el primer día, abrumando al equipo.",
    solution:
      "Arranque Día 1 sin deuda histórica: cargas solo tus animales vivos hoy y ves los frentes esenciales. El resto de los 8 módulos reales y herramientas avanzadas se activan gradualmente cuando tu escala lo pide.",
    moduleLink: "/guia#mod-configuracion",
    moduleLabel: "Ver activación progresiva",
  },
] as const;

export default function RealidadCampoPage() {
  return (
    <PublicPageShell
      title="Retos de campo"
      intro="Del registro sin señal al control de inventario y costos. Elige el reto que quieres resolver en tu granja."
      path="/realidad-campo"
      description={DESCRIPTION}
    >
      <div className="space-y-6">
        <IllustratedFieldStory kind="offline" />
        <div className="divide-y divide-[var(--iw-semantic-border-default)] border-y border-[var(--iw-semantic-border-default)]">
          {FIELD_PAINS.map((item) => (
            <details key={item.code} className="py-2">
              <summary className="min-h-12 cursor-pointer py-3 font-display text-lg font-bold">{item.pain}</summary>
              <div className="max-w-2xl pb-2">
                <p className="mb-2 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">{item.reality}</p>
                <p className="text-sm leading-relaxed text-[var(--iw-semantic-text-primary)]">{item.solution}</p>
                <Link href={item.moduleLink} className="inline-flex min-h-12 items-center text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4">
                  {item.moduleLabel} →
                </Link>
              </div>
            </details>
          ))}
        </div>

        <section className="rounded-2xl bg-[var(--iw-color-forest-dark)] p-6 text-[var(--iw-color-paper)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-white">
              ¿Tienes otro reto puntual en tu granja?
            </h2>
            <p className="mt-1 text-sm text-[var(--iw-color-sage)]">
              Explora un ejemplo de registro, inventario y cuentas o cuéntanos qué necesitas resolver.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <Link
              href="/#como-funciona"
              className="inline-flex min-h-11 items-center rounded-[var(--iw-radius-control)] bg-[var(--iw-color-paper)] px-4 py-2.5 text-sm font-bold text-[var(--iw-color-ink-strong)] hover:bg-[var(--iw-color-white)] transition"
            >
              Probar un día en la granja →
            </Link>
            <Link
              href="/contacto"
              className="inline-flex min-h-11 items-center rounded-[var(--iw-radius-control)] border border-white/25 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/10 transition"
            >
              Contar mi caso
            </Link>
          </div>
        </section>
      </div>
    </PublicPageShell>
  );
}
