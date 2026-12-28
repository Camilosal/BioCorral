// tests/lo-que-tengo-ui.test.ts
/**
 * Contrato de fuente de las dos pantallas de la calculadora (spec §5 y §6): las cadenas que la copia promete,
 * el orden herramienta→lectura y el dinero de rebaño por helper, nunca por cifra fija.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const racionSource = readFileSync("src/app/recursos/herramientas/calculadora-de-raciones/RacionCalculator.tsx", "utf8");
const pageSource = readFileSync("src/app/recursos/herramientas/calculadora-de-raciones/page.tsx", "utf8");
const opcionesSource = readFileSync("src/app/recursos/herramientas/calculadora-de-raciones/OpcionesPanel.tsx", "utf8");
const pickerSource = readFileSync("src/components/FeedPicker.tsx", "utf8");

describe("pantalla pública: los 5 campos y su copia", () => {
  it("los cinco campos primarios, con su copia literal", () => {
    for (const campo of ["¿Qué crías?", "¿Para qué las tienes o qué edad tienen?", "¿Cuántos tienes?",
      "¿Qué les das?", "¿Cuánto te cuesta el kilo?"]) {
      expect(racionSource, campo).toContain(campo);
    }
  });

  it("el precio se captura por kilo sin aritmética de bulto, y el dinero del rebaño usa el helper", () => {
    expect(racionSource).toContain('from "@/lib/feeding/racion-rebano"');
    expect(racionSource).toContain("resumenRebano");
    // La cifra de ejemplo estática de dinero quedó prohibida: la cabecera se calcula con las aves.
    expect(racionSource).not.toContain("40_000");
    // No todo se compra en saco de 40 kg: ni la constante del bulto ni su aritmética viven en el cliente.
    expect(racionSource).not.toContain("KILOS_POR_BULTO");
    // La FAQ de la lectura acompaña al campo: el saco de 40 kg dejó de ser la unidad de captura.
    expect(pageSource).toContain("¿Cuánto te cuesta el kilo?");
    expect(pageSource).not.toContain("saco de 40 kg");
  });

  it("el paywall se mantiene en la pantalla pública: sin nombres de columnas nutricionales", () => {
    for (const prohibida of ["proteinaDmPct", "energiaKcalKgDm", "calcioDmPct", "fosforoDisponibleDmPct"]) {
      expect(racionSource, prohibida).not.toContain(prohibida);
    }
  });

  it("herramienta arriba, lectura abajo; el texto técnico va tras un disclosure", () => {
    const posHerramienta = pageSource.indexOf("<RacionCalculator />");
    const posLectura = pageSource.indexOf("Cómo se llega a la mezcla");
    expect(posHerramienta).toBeGreaterThan(-1);
    expect(posLectura).toBeGreaterThan(posHerramienta);
    expect(pageSource).toContain("Cómo se calcula (versión técnica)");
    expect(pageSource).not.toContain("Cuatro datos y una mezcla");
  });

  it("las capas nuevas existen: ver opciones y el sello a veces; el remedio no se fuerza con «agregar»", () => {
    // «Agregar y recalcular» era la acción equivocada: bajo la nueva semántica agregar un remedio lo vuelve a
    // obligar dentro de la mezcla. Los botones de un toque llegan con la captura de la Task C.
    expect(opcionesSource).not.toContain("Agregar y recalcular");
    expect(opcionesSource).toContain("Ver opciones");
    expect(pickerSource).toContain("a veces");
  });

  it("lo del equipo no se cae: la tabla de la mezcla conserva sus literales", () => {
    expect(racionSource).toContain('headers={["Ingrediente", "% mezcla", "g/día"]} densa');
    expect(racionSource).toMatch(/<td className="px-2 py-2\.5 font-medium sm:px-4">/);
  });
});

describe("formulador autenticado: la despensa del lado de la cuenta", () => {
  const appSource = readFileSync("src/app/(app)/formulador/_components/FormuladorRacionClient.tsx", "utf8");
  const pageAppSource = readFileSync("src/app/(app)/formulador/page.tsx", "utf8");

  it("el formulario acepta la despensa y muestra qué no entró y con qué motivo", () => {
    expect(appSource).toContain("disponibles");
    expect(appSource).toContain("noEntraron");
    expect(appSource).toContain("motivo");
    // La tercera cesta («fuera de tu lista») y el diagnóstico de brechas se fueron con el pool abierto.
    expect(appSource).not.toContain("fueraDeTuLista");
    expect(appSource).not.toContain("brechas");
    expect(appSource).not.toContain("no la marcaste");
    // «Agregar y recalcular» era la acción equivocada también acá: agregar un remedio lo vuelve a obligar dentro.
    expect(appSource).not.toContain("Agregar y recalcular");
  });

  it("la página es servidor y precarga lo de la bodega, y el título no se renombra", () => {
    expect(pageAppSource).toContain("getSessionUser");
    expect(pageAppSource).toContain("runWithFarmContext");
    expect(pageAppSource).toContain("idsDeBodega");
    expect(appSource).toContain('title="Calculadora de raciones"');
  });

  it("ningún cliente importa con valor el módulo que toca la BD", () => {
    expect(appSource).toContain('import type { BloqueConversion, ResultadoCalculadora } from "@/lib/feeding/diet-calculator";');
    // Un import de valor de diet-calculator empaqueta `pg` en el navegador (dns/fs/net/tls) y rompe `next build`.
    expect(appSource).not.toMatch(/import \{[^}]*\} from "@\/lib\/feeding\/diet-calculator"/);
    expect(racionSource).not.toMatch(/import \{[^}]*\} from "@\/lib\/feeding\/diet-calculator"/);
  });
});
