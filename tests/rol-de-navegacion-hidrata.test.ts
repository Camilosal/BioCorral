import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { readCachedAppRole, useAppRole } from "@/lib/useAppRole";

const ROLE_STORAGE_KEY = "galli-user-role";

function RolBadge({ recoveryRole }: { recoveryRole?: string }) {
  const role = useAppRole(recoveryRole);
  return createElement("span", { "data-rol": role }, role);
}

/** Renderiza como lo haría el navegador: `window` existe y los efectos todavía no corrieron. */
function enElNavegador<T>(rolCacheado: string | null, correr: () => T): T {
  const almacenamiento = new Map<string, string>();
  if (rolCacheado !== null) almacenamiento.set(ROLE_STORAGE_KEY, rolCacheado);
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (clave: string) => almacenamiento.get(clave) ?? null,
      setItem: (clave: string, valor: string) => void almacenamiento.set(clave, valor),
      removeItem: (clave: string) => void almacenamiento.delete(clave),
    },
  };
  try {
    return correr();
  } finally {
    delete (globalThis as { window?: unknown }).window;
  }
}

afterEach(() => {
  delete (globalThis as { window?: unknown }).window;
});

describe("useAppRole no diverge entre el servidor y la primera render del cliente", () => {
  it("el HTML del servidor y la primera render del cliente son idénticos aunque el rol esté en caché", () => {
    const servidor = renderToStaticMarkup(createElement(RolBadge));
    const cliente = enElNavegador("propietario", () => renderToStaticMarkup(createElement(RolBadge)));

    expect(cliente).toBe(servidor);
    expect(servidor).toContain('data-rol="operario"');
  });

  it("el rol que llega por prop pinta igual en los dos lados", () => {
    const servidor = renderToStaticMarkup(createElement(RolBadge, { recoveryRole: "propietario" }));
    const cliente = enElNavegador("gerente", () =>
      renderToStaticMarkup(createElement(RolBadge, { recoveryRole: "propietario" })),
    );

    expect(cliente).toBe(servidor);
    expect(servidor).toContain('data-rol="propietario"');
  });
});

describe("la caché local sigue llegando al usuario después de montar", () => {
  it("readCachedAppRole devuelve el rol guardado y no rompe sin ventana", () => {
    expect(readCachedAppRole()).toBe("operario");
    expect(enElNavegador("propietario", () => readCachedAppRole())).toBe("propietario");
    expect(enElNavegador("superadmin", () => readCachedAppRole())).toBe("admin");
    expect(enElNavegador("role-inventado", () => readCachedAppRole())).toBe("operario");
  });

  it("la caché se aplica después del primer render, no durante", () => {
    const archivos: Array<[string, RegExp]> = [
      ["src/lib/useAppRole.ts", /useSyncExternalStore\([\s\S]{0,120}readCachedAppRole[,)]/],
      ["src/components/NormativeCatalogBrowser.tsx", /useEffect\([\s\S]{0,320}leerNormChecksCacheados\(\)/],
    ];
    for (const [ruta, patron] of archivos) {
      const fuente = readFileSync(path.join(process.cwd(), ruta), "utf8");
      expect(patron.test(fuente), `${ruta} debe aplicar la caché después de montar`).toBe(true);
    }
  });
});

describe("ningún estado inicial se lee del navegador", () => {
  const GANCHO = /use(?:State|Memo|Reducer)(?:<[^=;]{0,90}>)?\s*\(/g;
  const LEE_NAVEGADOR = /typeof window|localStorage|document\.|navigator\.|matchMedia/;

  function fuentes(dir: string): string[] {
    return readdirSync(dir).flatMap((entrada) => {
      const ruta = path.join(dir, entrada);
      if (statSync(ruta).isDirectory()) return fuentes(ruta);
      return /\.(ts|tsx)$/.test(entrada) ? [ruta] : [];
    });
  }

  function bloqueBalanceado(fuente: string, desdePar: number): string {
    let profundidad = 0;
    for (let i = desdePar; i < fuente.length; i += 1) {
      const caracter = fuente[i];
      if (caracter === "(") profundidad += 1;
      else if (caracter === ")") {
        profundidad -= 1;
        if (profundidad === 0) return fuente.slice(desdePar, i + 1);
      }
    }
    return fuente.slice(desdePar);
  }

  it("los inicializadores de useState/useMemo/useReducer no tocan window ni localStorage", () => {
    const ofensores: string[] = [];
    for (const archivo of fuentes(path.join(process.cwd(), "src"))) {
      const fuente = readFileSync(archivo, "utf8");
      for (const m of fuente.matchAll(GANCHO)) {
        const inicio = (m.index ?? 0) + m[0].length - 1;
        if (!LEE_NAVEGADOR.test(bloqueBalanceado(fuente, inicio))) continue;
        ofensores.push(`${path.relative(process.cwd(), archivo)}:${fuente.slice(0, m.index).split("\n").length}`);
      }
    }

    expect(ofensores).toEqual([]);
  });
});
