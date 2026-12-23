import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, KeyRound, Mail, UserX } from "lucide-react";
import { PublicPageShell } from "@/components/LegalPage";
import { LEGAL } from "@/lib/legal";
import { buildPageMetadata } from "@/lib/seo";

const TITLE = "Borrado de cuenta y datos";
const DESCRIPTION =
  "Cómo ejercer tu derecho de supresión en BioCorral: qué puedes eliminar hoy desde la app, cómo solicitar el borrado de la cuenta y qué pasa con tus datos.";

export const metadata: Metadata = buildPageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/borrar-cuenta",
});

const PASOS = [
  {
    icon: UserX,
    titulo: "Lo que puedes hacer tú mismo, hoy",
    cuerpo: [
      "Eliminar usuarios de tu granja desde Configuración › Usuarios: el usuario desaparece de la granja y sus sesiones abiertas se cierran.",
      "Restablecer accesos desde la pantalla de recuperación (/login/recuperar): el código de recuperación caduca a los 15 minutos y, al cambiar la contraseña, se cierran todas las sesiones abiertas en cualquier dispositivo.",
    ],
  },
  {
    icon: Mail,
    titulo: "Cómo solicitar el borrado de la cuenta",
    cuerpo: [
      "No hay botón de auto-borrado en la app: la solicitud la atiende una persona del equipo por el canal de soporte. Escríbenos desde Contacto o al correo " + LEGAL.email + ", identifica tu granja con su Código de Granja y pide la supresión de tu cuenta y tus datos.",
      "Atendemos el derecho de supresión que reconoce la Ley 1581 de 2012, junto con los demás derechos del titular: conocer, actualizar y rectificar tus datos y revocar la autorización.",
    ],
  },
  {
    icon: KeyRound,
    titulo: "Qué pasa cuando atendemos la solicitud",
    cuerpo: [
      "Damos de baja la cuenta de acceso y sus datos personales de identificación, y te confirmamos por escrito qué se elimina. Si algún registro debemos conservarlo por obligación legal (por ejemplo, facturación), te decimos cuál y por cuánto tiempo.",
      "Mientras se atiende, puedes seguir exportando tus reportes e inventarios en Excel o PDF desde Análisis → Reportes: tus datos son tuyos y el producto no te bloquea el acceso a tu propia información.",
    ],
  },
];

export default function BorrarCuentaPage() {
  return (
    <PublicPageShell
      title="Borrado de cuenta y tratamiento de datos"
      intro="Tus datos son tuyos. Aquí está, sin rodeos, cómo pedir que se borren —con los mecanismos que existen hoy en la app— y qué pasa con tu información en el proceso."
      path="/borrar-cuenta"
      description={DESCRIPTION}
    >
      <div className="space-y-8">
        {PASOS.map((paso, index) => (
          <section key={paso.titulo} aria-labelledby={`borrado-${index}`} className="rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-5">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--iw-semantic-bg-feature)] font-mono text-xs font-bold text-[var(--iw-semantic-text-primary)]">
                {String(index + 1).padStart(2, "0")}
              </span>
              <paso.icon className="h-5 w-5 text-[var(--iw-semantic-action-primary)]" aria-hidden="true" />
              <h2 id={`borrado-${index}`} className="font-display text-xl font-bold text-[var(--iw-semantic-text-primary)]">
                {paso.titulo}
              </h2>
            </div>
            <div className="mt-3 grid gap-3">
              {paso.cuerpo.map((parrafo) => (
                <p key={parrafo.slice(0, 40)} className="max-w-prose text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
                  {parrafo}
                </p>
              ))}
            </div>
          </section>
        ))}

        <section aria-labelledby="borrado-datos" className="rounded-2xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-feature)] p-5 sm:p-7">
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--iw-semantic-action-primary)]">Tratamiento de datos</p>
          <h2 id="borrado-datos" className="mt-1 font-display text-2xl font-bold text-[var(--iw-semantic-text-primary)]">Qué hacemos con tu información</h2>
          <p className="mt-3 max-w-prose leading-relaxed text-[var(--iw-semantic-text-secondary)]">
            La política completa —derechos del titular, seguridad, analítica y el marco de la Ley 1581 con el Decreto 090— está en Tratamiento de datos. Esta página solo cubre el borrado: si buscas cómo se usan tus datos día a día, empieza por allá.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link href="/privacidad" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4">
              Leer el tratamiento de datos <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <Link href="/contacto" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4">
              Solicitar la supresión por Contacto <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <Link href="/ayuda" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4">
              Ir al centro de ayuda <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </section>
      </div>
    </PublicPageShell>
  );
}
