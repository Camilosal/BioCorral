import type { Metadata } from "next";
import { EnlaceArchivoRepo, LineaFuente, TextoConRutas } from "@/components/FuenteRepo";
import Link from "next/link";
import { ArrowRight, BookOpen, Code2, GitBranch } from "lucide-react";
import { PublicPageShell } from "@/components/LegalPage";
import { buildPageMetadata, buildSoftwareNode } from "@/lib/seo";
import {
  ALCANCES,
  APERTURA_VERIFICADO,
  CAPAS_ABIERTAS,
  ENDPOINTS_ABIERTOS,
  ENLACES_ABIERTOS,
  LO_QUE_NO_SE_ABRE,
  PASOS_AUTOHOSPEDAJE,
  PENDIENTES_DECLARADOS,
  PUERTAS_ABIERTAS,
  PISO_DURO,
  PISO_DURO_REGLAS,
  REGLAS_DE_TOKEN,
  REPOSITORIO,
  SERVICIOS_AUTOHOSPEDAJE,
  VIA_COMERCIAL,
  VIA_COMUNITARIA,
  VERSION_API,
  type Afirmacion,
} from "@/lib/open-source";

const TITLE = "Código abierto y soberanía de datos · BioCorral";
const DESCRIPTION =
  "Qué es abierto en BioCorral y bajo qué licencia: cómo se conectan otros programas (API y MCP), qué puede hacer una clave de integración, qué no hace un agente sin que una persona lo confirme y cómo montar el sistema en tu propio servidor.";

export const metadata: Metadata = buildPageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/open-source",
  ogImage: "/images/guia/inicio-dashboard.webp",
  ogImageAlt: "Plataforma abierta BioCorral para granjas mixtas",
});

const MCP_PROTOCOLO = "2025-03-26";
const totalPisoDuro = PISO_DURO.reduce((suma, grupo) => suma + grupo.herramientas.length, 0);

const CONTRIBUTE_WAYS = [
  {
    role: "Productores y operarios",
    action: "Reporta casos de campo",
    summary:
      "Cuéntanos qué líneas genéticas manejas, qué tablas de peso o postura usas en tu altitud o qué flujo te quita tiempo en el galpón.",
    href: "/contacto",
    cta: "Enviar caso de campo",
  },
  {
    role: "Zootecnistas y veterinarios",
    action: "Valida normas y curvas",
    summary:
      "Ayúdanos a revisar parámetros biológicos, tiempos de retiro farmacológico, protocolos de compostaje AGROSAVIA y guías sanitarias.",
    href: "/guia",
    cta: "Revisar guía actual",
  },
  {
    role: "Desarrolladores y diseñadores",
    action: "Envía Issues y Pull Requests",
    summary:
      "Next.js (App Router), TypeScript, Drizzle ORM, PostgreSQL y Tailwind CSS, con pruebas automatizadas. Puedes aportar herramientas al agente o conectar clientes vía API y MCP.",
    href: REPOSITORIO,
    cta: "Ir al repositorio en GitHub",
    external: true,
  },
] as const;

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

function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] px-3 py-1 font-mono text-[11px] font-semibold text-[var(--iw-semantic-text-secondary)]">
      {children}
    </span>
  );
}

function Afirmaciones({ items }: { items: readonly Afirmacion[] }) {
  return (
    <ol className="space-y-3">
      {items.map((item, idx) => (
        <li
          key={item.titulo}
          className="rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-4"
        >
          <p className="flex items-start gap-2 font-semibold text-[var(--iw-semantic-text-primary)]">
            <span aria-hidden="true" className="font-mono text-[11px] font-bold text-[var(--iw-semantic-action-primary)]">
              {String(idx + 1).padStart(2, "0")}
            </span>
            {item.titulo}
          </p>
          <p className="mt-1 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">{item.texto}</p>
          <LineaFuente archivo={item.evidencia.archivo} />
        </li>
      ))}
    </ol>
  );
}

const TH =
  "p-3 text-left font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-[var(--iw-semantic-text-secondary)]";
const TD = "p-3 align-top text-sm text-[var(--iw-semantic-text-secondary)]";
const TR = "border-t border-[var(--iw-semantic-border-default)]";

function Tabla({ id, titulo, minW, encabezados, children }: {
  id: string;
  titulo: string;
  minW: string;
  encabezados: string[];
  children: React.ReactNode;
}) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)]">
      <table className={`w-full ${minW} border-collapse text-sm`} aria-describedby={id}>
        <caption className="sr-only">{titulo}</caption>
        <thead>
          <tr className="bg-[var(--iw-semantic-bg-feature)]">
            {encabezados.map((cabeza) => (
              <th key={cabeza} scope="col" className={TH}>
                {cabeza}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function TarjetaMovil({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-4">
      {children}
    </div>
  );
}

export default function OpenSourcePage() {
  return (
    <PublicPageShell
      title="Open Source y participación"
      intro="BioCorral es software abierto pensado para que las granjas pequeñas y medianas tengan control total sobre su operación y sus datos. Esta página dice qué es abierto, qué no, y dónde está escrito cada punto."
      path="/open-source"
      description={DESCRIPTION}
      extraJsonLdNodes={[buildSoftwareNode()]}
    >
      <div className="text-[var(--iw-semantic-text-primary)] leading-relaxed">
        <div className="flex flex-wrap gap-2">
          <Chip>verificado {APERTURA_VERIFICADO}</Chip>
          <Chip>API {VERSION_API}</Chip>
          <Chip>código GNU AGPLv3</Chip>
          <Chip>datos CC BY-SA 4.0 declarados</Chip>
          <Chip>
            {ENDPOINTS_ABIERTOS.length} endpoints en el manifiesto
          </Chip>
          <Chip>{ALCANCES.length} alcances de token</Chip>
          <Chip>{totalPisoDuro} escrituras no delegables</Chip>
        </div>

        <Seccion
          id="os-capas"
          numero="01"
          titulo="Qué es abierto y bajo qué licencia"
          intro="Dos licencias cubren cosas distintas: una el software, otra el conocimiento técnico. Esta tabla dice cuál aplica a cada capa y en qué archivo del repositorio está escrito."
        >
          <div className="space-y-3 md:hidden">
            {CAPAS_ABIERTAS.map((capa) => (
              <TarjetaMovil key={capa.capa}>
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-sm font-bold text-[var(--iw-semantic-text-primary)]">{capa.capa}</h3>
                  <span className="shrink-0 font-mono text-[11px] font-semibold text-[var(--iw-semantic-action-primary)]">
                    {capa.licencia}
                  </span>
                </div>
                <p className="mt-1.5 text-sm text-[var(--iw-semantic-text-secondary)]">{capa.alcance}</p>
                <LineaFuente archivo={capa.evidencia.archivo} />
              </TarjetaMovil>
            ))}
          </div>
          <div className="hidden md:block">
            <Tabla
              id="os-capas"
              titulo="Capas del esquema abierto de BioCorral y su licencia"
              minW="min-w-[720px]"
              encabezados={["Capa", "Qué cubre", "Licencia", "Dónde está escrito"]}
            >
              {CAPAS_ABIERTAS.map((capa) => (
                <tr key={capa.capa} className={TR}>
                  <th scope="row" className="p-3 text-left align-top font-semibold text-[var(--iw-semantic-text-primary)]">
                    {capa.capa}
                  </th>
                  <td className={TD}>{capa.alcance}</td>
                  <td className="p-3 align-top font-mono text-sm font-semibold text-[var(--iw-semantic-action-primary)]">
                    {capa.licencia}
                  </td>
                  <td className="p-3 align-top font-mono text-[11px] text-[var(--iw-semantic-text-secondary)] break-words">
                    <EnlaceArchivoRepo archivo={capa.evidencia.archivo} />
                  </td>
                </tr>
              ))}
            </Tabla>
          </div>
        </Seccion>

        <Seccion
          id="os-vias"
          numero="02"
          titulo="Licenciamiento dual: las dos vías de uso"
          intro="El núcleo es abierto y a la vez el proyecto ofrece una vía comercial. No es una contradicción: son dos contratos distintos para usos distintos, y ambos están escritos en el mismo documento."
        >
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-feature)] p-5">
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--iw-semantic-action-primary)]">
                Vía comunitaria
              </p>
              <h3 className="mt-1 text-lg font-bold">Sin pago, con obligaciones de reciprocidad</h3>
              <div className="mt-3">
                <Afirmaciones items={VIA_COMUNITARIA} />
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-5">
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--iw-semantic-status-warning)]">
                Vía comercial
              </p>
              <h3 className="mt-1 text-lg font-bold">Cuatro alcances que se acuerdan por contrato</h3>
              <div className="mt-3">
                <Afirmaciones items={VIA_COMERCIAL} />
              </div>
            </div>
          </div>
        </Seccion>

        <Seccion
          id="os-puertas"
          numero="03"
          titulo="Tres puertas para conectar software"
          intro="Una misma capa de permisos detrás de las tres: el aislamiento por granja y el usuario delegante no cambian según la puerta por la que entre la solicitud."
        >
          <div className="grid gap-4 md:grid-cols-3">
            {PUERTAS_ABIERTAS.map((puerta, idx) => (
              <article
                key={puerta.id}
                className="flex flex-col rounded-2xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-5"
              >
                <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--iw-semantic-action-primary)]">
                  puerta {String(idx + 1).padStart(2, "0")}
                </p>
                <p className="mt-1 font-mono text-[12px] font-semibold text-[var(--iw-semantic-text-primary)]">
                  {puerta.ruta}
                </p>
                <h3 className="mt-1.5 text-base font-bold text-[var(--iw-semantic-text-primary)]">{puerta.nombre}</h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
                  {puerta.texto}
                </p>
                <p className="mt-3 font-mono text-[11px] text-[var(--iw-semantic-text-secondary)]">{puerta.protocolo}</p>
              </article>
            ))}
          </div>
          <p className="mt-3 text-sm text-[var(--iw-semantic-text-secondary)]">
            El servidor MCP negocia la versión de protocolo <span className="font-mono">{MCP_PROTOCOLO}</span>. El
            catálogo de datos exportables y el respaldo completo viven en el mismo endpoint de exportación.
          </p>
        </Seccion>

        <Seccion
          id="os-endpoints"
          numero="04"
          titulo={`Los ${ENDPOINTS_ABIERTOS.length} endpoints que declara el manifiesto`}
          intro="Esta es la lista que devuelve el propio manifiesto de la API, no una promesa de integración. Un cliente autorizado la lee en vivo antes de conectar nada."
        >
          <div className="space-y-3 md:hidden">
            {ENDPOINTS_ABIERTOS.map((endpoint) => (
              <TarjetaMovil key={`${endpoint.metodo} ${endpoint.ruta}`}>
                <div className="flex items-center gap-2">
                  <span className="shrink-0 rounded-md border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-subtle)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[var(--iw-semantic-action-primary)]">
                    {endpoint.metodo}
                  </span>
                  <span className="font-mono text-[10px] uppercase tracking-wide text-[var(--iw-semantic-text-secondary)]">
                    alcance: {endpoint.alcance}
                  </span>
                </div>
                <p className="mt-1.5 font-mono text-[12px] font-semibold break-words text-[var(--iw-semantic-text-primary)]">
                  {endpoint.ruta}
                </p>
                <p className="mt-1.5 text-sm text-[var(--iw-semantic-text-secondary)]">{endpoint.descripcion}</p>
              </TarjetaMovil>
            ))}
          </div>
          <div className="hidden md:block">
            <Tabla
              id="os-endpoints"
              titulo="Endpoints de la API de integraciones, exportación y agente"
              minW="min-w-[640px]"
              encabezados={["Método", "Ruta", "Alcance exigido", "Qué devuelve o qué hace"]}
            >
              {ENDPOINTS_ABIERTOS.map((endpoint) => (
                <tr key={`${endpoint.metodo} ${endpoint.ruta}`} className={TR}>
                  <td className="p-3 align-top font-mono text-[11px] font-bold text-[var(--iw-semantic-action-primary)]">
                    {endpoint.metodo}
                  </td>
                  <th
                    scope="row"
                    className="p-3 text-left align-top font-mono text-[12px] font-semibold break-words text-[var(--iw-semantic-text-primary)]"
                  >
                    {endpoint.ruta}
                  </th>
                  <td className={`p-3 align-top font-mono text-[11px] ${TD}`}>{endpoint.alcance}</td>
                  <td className={TD}>{endpoint.descripcion}</td>
                </tr>
              ))}
            </Tabla>
          </div>
          <p className="mt-3 text-sm text-[var(--iw-semantic-text-secondary)]">
            El manifiesto se sirve autenticado con token y agrega el perfil ERP activo y el mapeo contable de tu
            granja. Los perfiles reconocidos son genérico, Siigo, Alegra, Odoo y Zoho.
          </p>
        </Seccion>

        <Seccion
          id="os-tokens"
          numero="05"
          titulo="Qué puede y qué no puede un token de integración"
          intro="Un token es una llave con alcance, vencimiento y dueño. Estas son las reglas que el código aplica en cada llamada externa."
        >
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
            <Tabla
              id="os-tokens"
              titulo="Alcances que puede declarar un token de integración"
              minW="min-w-[340px]"
              encabezados={["Alcance", "Qué permite"]}
            >
              {ALCANCES.map((alcance) => (
                <tr key={alcance.nombre} className={TR}>
                  <th scope="row" className="p-3 text-left align-top font-mono text-[12px] font-semibold text-[var(--iw-semantic-text-primary)]">
                    {alcance.nombre}
                  </th>
                  <td className={TD}>{alcance.permite}</td>
                </tr>
              ))}
            </Tabla>
            <Afirmaciones items={REGLAS_DE_TOKEN} />
          </div>
        </Seccion>

        <Seccion
          id="os-piso"
          numero="06"
          titulo={`Las ${totalPisoDuro} escrituras que ningún agente ejecuta solo`}
          intro="BioCorral deja delegar las rutinas, pero hay un piso duro fijado en el código: venta, dinero, animales, insumos y cierres requieren una persona que confirme."
        >
          <Tabla
            id="os-piso"
            titulo="Herramientas del asistente que siempre exigen confirmación humana"
            minW="min-w-[340px]"
            encabezados={["Grupo", "Herramientas que nunca se auto-ejecutan"]}
          >
            {PISO_DURO.map((grupo) => (
              <tr key={grupo.grupo} className={TR}>
                <th scope="row" className="p-3 text-left align-top font-semibold text-[var(--iw-semantic-text-primary)]">
                  {grupo.grupo}
                  <span className="mt-0.5 block font-mono text-[11px] font-normal text-[var(--iw-semantic-text-secondary)]">
                    {grupo.herramientas.length}
                  </span>
                </th>
                <td className="p-3 align-top">
                  <span className="flex flex-wrap gap-1.5">
                    {grupo.herramientas.map((nombre) => (
                      <span
                        key={nombre}
                        className="rounded-md border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-subtle)] px-2 py-0.5 font-mono text-[11px] text-[var(--iw-semantic-text-primary)]"
                      >
                        {nombre}
                      </span>
                    ))}
                  </span>
                </td>
              </tr>
            ))}
          </Tabla>
          <div className="mt-4">
            <Afirmaciones items={PISO_DURO_REGLAS} />
          </div>
        </Seccion>

        <Seccion
          id="os-selfhost"
          numero="07"
          titulo="Auto-hospedarlo: qué se levanta y qué tienes que poner tú"
          intro="El mismo sistema que corre en la nube de BioCorral puede correr en tu servidor. Estos son los servicios que suben y lo que el repositorio no te da hecho."
        >
          <ol className="grid gap-3 md:grid-cols-3">
            {PASOS_AUTOHOSPEDAJE.map((paso, idx) => (
              <li
                key={paso.titulo}
                className="rounded-2xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-4"
              >
                <p className="font-mono text-[11px] font-bold text-[var(--iw-semantic-action-primary)]">
                  paso {String(idx + 1).padStart(2, "0")}
                </p>
                <h3 className="mt-1 text-sm font-bold text-[var(--iw-semantic-text-primary)]">{paso.titulo}</h3>
                {paso.comando && (
                  <pre className="mt-2 overflow-x-auto rounded-lg bg-[var(--iw-semantic-bg-subtle)] px-3 py-2 font-mono text-[11px] text-[var(--iw-semantic-text-primary)]">
                    {paso.comando}
                  </pre>
                )}
                <p className="mt-2 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
                  <TextoConRutas texto={paso.texto} />
                </p>
              </li>
            ))}
          </ol>
          <div className="mt-5 grid items-start gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-feature)] p-5">
              <h3 className="text-base font-bold">Servicios que define el archivo de composición</h3>
              <dl className="mt-3 space-y-2.5 text-sm">
                {SERVICIOS_AUTOHOSPEDAJE.map((item) => (
                  <div key={item.servicio}>
                    <dt className="font-mono text-[12px] font-semibold text-[var(--iw-semantic-text-primary)] break-words">
                      {item.servicio}
                    </dt>
                    <dd className="text-[var(--iw-semantic-text-secondary)]">{item.rol}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="rounded-2xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-5">
              <h3 className="text-base font-bold">Lo que tienes que aportar</h3>
              <ul className="mt-3 space-y-2 text-sm text-[var(--iw-semantic-text-secondary)]">
                <li>
                  Tu propia base PostgreSQL y tu almacén de claves: los archivos de variables documentan cada
                  conexión con un valor de ejemplo.
                </li>
                <li>
                  Las llaves de los modelos de lenguaje, voz y visión que quieras usar. Sin ellas, el asistente no
                  responde: el resto de la app funciona.
                </li>
                <li>
                  Credenciales de pasarela si vas a cobrar suscripciones, y tu servidor de correo si quieres
                  notificaciones por email.
                </li>
                <li>Un responsable de datos que atienda las solicitudes de supresión de su propia instalación.</li>
              </ul>
              <Link
                href="/guia"
                className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4 hover:text-[var(--iw-semantic-action-primary-hover)]"
              >
                Guía de uso de la app <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </Seccion>

        <Seccion
          id="os-participar"
          numero="08"
          titulo="Cómo puedes participar, con o sin código"
          intro="No necesitas programar para aportar. Gran parte del valor de BioCorral viene de quienes trabajan todos los días con aves, conejos, cuyes y compostaje."
        >
          <div className="grid gap-4 md:grid-cols-3">
            {CONTRIBUTE_WAYS.map((way) => (
              <div
                key={way.role}
                className="flex flex-col justify-between rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-4"
              >
                <div>
                  <span className="inline-block rounded-full bg-[var(--iw-semantic-bg-feature)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--iw-semantic-text-primary)]">
                    {way.role}
                  </span>
                  <h3 className="mt-2.5 text-base font-bold text-[var(--iw-semantic-text-primary)]">{way.action}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">{way.summary}</p>
                </div>
                <div className="mt-4 border-t border-[var(--iw-semantic-border-default)] pt-3">
                  {"external" in way && way.external ? (
                    <a
                      href={way.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 items-center text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4 hover:text-[var(--iw-semantic-action-primary-hover)]"
                    >
                      {way.cta} ↗
                    </a>
                  ) : (
                    <Link
                      href={way.href}
                      className="inline-flex min-h-11 items-center text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4 hover:text-[var(--iw-semantic-action-primary-hover)]"
                    >
                      {way.cta} →
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Seccion>

        <Seccion
          id="os-limites"
          numero="09"
          titulo="Qué no está abierto y qué preferimos decir primero"
          intro="Un modelo abierto que no nombra sus límites termina pareciendo marketing. Esta es la lista completa, con su fuente."
        >
          <div className="grid gap-5 lg:grid-cols-2">
            <div>
              <h3 className="text-base font-bold">No es parte del núcleo abierto</h3>
              <div className="mt-3">
                <Afirmaciones items={LO_QUE_NO_SE_ABRE} />
              </div>
            </div>
            <div>
              <h3 className="text-base font-bold">Diferencias conocidas hoy</h3>
              <div className="mt-3">
                <Afirmaciones items={PENDIENTES_DECLARADOS} />
              </div>
            </div>
          </div>
        </Seccion>

        <Seccion id="os-rutas" numero="10" titulo="Dónde leer o probar cada cosa">
          <ul className="grid gap-3 sm:grid-cols-2">
            {ENLACES_ABIERTOS.map((enlace) => (
              <li key={enlace.href}>
                <Link
                  href={enlace.href}
                  className="flex min-h-11 flex-col justify-center rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] px-4 py-3 hover:bg-[var(--iw-semantic-bg-subtle)]"
                >
                  <span className="text-sm font-semibold text-[var(--iw-semantic-text-primary)]">{enlace.label}</span>
                  <span className="mt-0.5 text-xs leading-relaxed text-[var(--iw-semantic-text-secondary)]">
                    {enlace.descripcion}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-6 flex flex-wrap gap-3">
            <a
              href={REPOSITORIO}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-2 rounded-[var(--iw-radius-control)] bg-[var(--iw-semantic-action-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--iw-semantic-action-primary-text)] transition hover:bg-[var(--iw-semantic-action-primary-hover)]"
            >
              <Code2 className="h-4 w-4" aria-hidden="true" />
              Ver el código en GitHub
            </a>
            <a
              href={`${REPOSITORIO}/blob/main/COMMERCIAL-LICENSE.md`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-2 rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] px-4 py-2.5 text-sm font-semibold text-[var(--iw-semantic-text-primary)] transition hover:bg-[var(--iw-semantic-bg-subtle)]"
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              Leer el esquema de licenciamiento
            </a>
            <Link
              href="/registro"
              className="inline-flex min-h-11 items-center gap-2 rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] px-4 py-2.5 text-sm font-semibold text-[var(--iw-semantic-text-primary)] transition hover:bg-[var(--iw-semantic-bg-subtle)]"
            >
              <GitBranch className="h-4 w-4" aria-hidden="true" />
              Probar la granja en la nube
            </Link>
          </div>
        </Seccion>
      </div>
    </PublicPageShell>
  );
}
