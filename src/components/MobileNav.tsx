"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import type { PublicNavigationAction } from "./PublicNavigation";

export default function MobileNav({ links, action }: {
  links: readonly PublicNavigationAction[];
  action: PublicNavigationAction | null;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = () => setOpen(false);

  return (
    <div className="lg:hidden" onKeyDown={(event) => {
      if (event.key !== "Escape" || !open) return;
      close();
      trigger.current?.focus();
    }}>
      <button
        ref={trigger}
        type="button"
        onClick={() => setOpen(!open)}
        aria-label={open ? "Cerrar menú" : "Abrir menú"}
        aria-expanded={open}
        aria-controls="landing-mobile-navigation"
        className="inline-flex size-12 items-center justify-center rounded-[var(--iw-radius-control)] border border-white/30"
      >
        {open ? <X size={21} aria-hidden="true" /> : <Menu size={21} aria-hidden="true" />}
      </button>
      <nav
        id="landing-mobile-navigation"
        hidden={!open}
        aria-label="Navegación principal móvil"
        className="absolute inset-x-0 top-full max-h-[75dvh] overflow-y-auto border-b border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] px-5 py-3 text-[var(--iw-semantic-text-primary)] shadow-[var(--iw-shadow-popover)]"
      >
        {links.map(({ href, label }) => (
          <Link key={href} href={href} onClick={close} className="flex min-h-12 items-center border-b border-[var(--iw-semantic-border-default)] font-semibold">{label}</Link>
        ))}
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
          <Link href="/login" onClick={close} className="inline-flex min-h-12 items-center font-semibold">Entrar</Link>
          {action && (
            <Link href={action.href} onClick={close} className="inline-flex min-h-12 items-center rounded-[var(--iw-radius-control)] bg-[var(--iw-semantic-action-primary)] px-4 text-sm font-semibold text-[var(--iw-semantic-action-primary-text)]">
              {action.label}
            </Link>
          )}
        </div>
      </nav>
    </div>
  );
}
