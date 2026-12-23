"use client";

import { useEffect, useState } from "react";

// Fail-closed: mientras no se resuelve /api/auth/me la pantalla es de solo lectura. El servidor
// ya rechaza la escritura (requirePlatformCurator); esto solo evita ofrecer acciones que fallan.
export function usePlatformCurator(): boolean {
  const [isCurator, setIsCurator] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { credentials: "same-origin", cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((user: { isPlatformCurator?: boolean } | null) => {
        if (active) setIsCurator(user?.isPlatformCurator === true);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  return isCurator;
}
