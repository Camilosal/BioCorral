// tests/lo-que-tengo-ui.test.ts
/**
 * Contrato de fuente de las dos pantallas de la calculadora (spec §5 y §6): las cadenas que la copia promete,
 * el orden herramienta→lectura y el dinero de rebaño por helper, nunca por cifra fija.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const racionSource = readFileSync("src/app/recursos/herramientas/calculadora-de-raciones/RacionCalculator.tsx", "utf8");
const panelSource = readFileSync("src/app/recursos/herramientas/calculadora-de-raciones/PanelResultado.tsx", "utf8");
const pageSource = readFileSync("src/app/recursos/herramientas/calculadora-de-raciones/page.tsx", "utf8");
const opcionesSource = readFileSync("src/app/recursos/herramientas/calculadora-de-raciones/OpcionesPanel.tsx", "utf8");
const pickerSource = readFileSync("src/components/FeedPicker.tsx", "utf8");
const clienteSource = readFileSync("src/lib/feeding/catalogo-alimentos-client.ts", "utf8");

describe("pantalla pública: los 5 campos y su copia", () => {
  it("el camino feliz son cinco pasos a la vista, en orden, sin ajustes escondidos", () => {
    const pasos = [
      "¿Qué crías?",
      "¿En qué etapa está?",
      "Alimentos y precios",
      "¿Cuántos tienes?",
      "Ración y tope de tu finca",
    ];
    for (const campo of pasos) {
      expect(racionSource, campo).toContain(campo);
    }
    // El orden numerado es la promesa de la pantalla: si los pasos se reordenan, el 1-2-3-4-5 deja de ser cierto.
    const posiciones = pasos.map((p) => racionSource.indexOf(p));
    expect(posiciones).toEqual([...posiciones].sort((a, b) => a - b));
    // Ya no hay `<details>` que esconda la captura de animales ni el precio de finca: los dos están en el paso 3 y 4.
    expect(racionSource).not.toContain(">Ajustes<");
    expect(racionSource).toContain("¿Cuánto te sale el kilo de lo que crías?");
  });

  it("el precio se captura por kilo sin aritmética de bulto, y el dinero del rebaño usa el helper", () => {
    expect(panelSource).toContain('from "@/lib/feeding/racion-rebano"');
    expect(panelSource).toContain("resumenRebano");
    // El mes de 30 días tiene una sola fuente: ninguna pantalla lo vuelve a escribir como literal.
    expect(panelSource).not.toMatch(/\*\s*30\b/);
    // La cifra de ejemplo estática de dinero quedó prohibida: la cabecera se calcula con los animales.
    expect(racionSource + panelSource).not.toContain("40_000");
    // No todo se compra en saco de 40 kg: ni la constante del bulto ni su aritmética viven en el cliente.
    expect(racionSource + panelSource).not.toContain("KILOS_POR_BULTO");
    // La lectura acompaña al campo: el saco de 40 kg dejó de ser la unidad de captura.
    expect(pageSource).toContain("cuánto te cuesta el kilo comprado");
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
    // La lectura acompaña la semántica nueva: lo que agregas entra y el catálogo completa.
    expect(pageSource).not.toContain("lo que no marcas no entra");
  });

  it("las capas nuevas existen: ver opciones y el sello a veces; el remedio no se fuerza con «agregar»", () => {
    // «Agregar y recalcular» era la acción equivocada: bajo la nueva semántica agregar un remedio lo vuelve a
    // obligar dentro de la mezcla. Los botones de un toque llegan con la captura de la Task C.
    expect(opcionesSource).not.toContain("Agregar y recalcular");
    expect(opcionesSource).toContain("Ver opciones");
    expect(pickerSource).toContain("a veces");
  });

  it("el buscador agrega uno por uno y «Tu lista» siempre está a la vista, sin listado gigante", () => {
    expect(pickerSource).toContain("Tu lista");
    expect(pickerSource).toContain("Escribe");
    // Máximo ocho resultados a la vez: el buscador no vuelve a ser el listado gigante de siempre. El tope vive
    // en el cliente compartido del catálogo, que es lo que recorta tanto al picker de la app como al paso 3.
    expect(pickerSource).toContain("filtrarAlimentos");
    expect(clienteSource).toContain("slice(0, limite)");
    expect(clienteSource).toContain("limite = 8");
    // Quitar y el sello viven por producto, sobre la lista que no se va al buscar otra palabra.
    expect(pickerSource).toContain("Quitar");
    // La copia vieja mentía: con el pool abierto el catálogo también entra a la mezcla.
    expect(pickerSource).not.toContain("Lo demás no entra a la mezcla");
  });

  it("las sugerencias ofrecen el remedio probado como botón de un toque, por igualdad con el motor", () => {
    expect(panelSource).toContain("Darlo solo a veces");
    expect(panelSource).toContain("Quitar de mi lista");
    // Los textos del remedio viven en un módulo puro y se comparan por igualdad, nunca por olfato.
    expect(panelSource).toContain('from "@/lib/feeding/remedios"');
    expect(racionSource).toContain("aplicarRemedio");
  });

  it("la lista de ingredientes se pesa en el galpón sin desplazamiento horizontal", () => {
    // La columna de gramos es la que se pesa: si queda detrás de un scroll horizontal, no sirve a 360 px.
    expect(panelSource).toContain("Ingrediente");
    expect(panelSource).toContain("1 {unidad.singular}");
    expect(panelSource).toContain("Lote");
    expect(panelSource).not.toContain("overflow-x-auto");
    // Sin cifra no se afirma un cero: la tarjeta dice «Sin dato» y por qué.
    expect(panelSource).toContain("Sin dato");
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

  it("la captura mínima también acá: el buscador va en el formulario y lo fino en «Ajustes»", () => {
    // La despensa se capta antes de calcular: el usuario agrega lo que tiene y luego pide la mezcla.
    expect(appSource.indexOf("¿Qué les das?")).toBeLessThan(appSource.indexOf("Calcular ración"));
    const posAjustes = appSource.indexOf("Ajustes");
    expect(posAjustes).toBeGreaterThan(-1);
    expect(appSource.indexOf("Ración por ave (g/día)")).toBeGreaterThan(posAjustes);
    expect(appSource.indexOf("Precio de referencia (kg)")).toBeGreaterThan(posAjustes);
    // El remedio de un toque también vive en esta pantalla.
    expect(appSource).toContain("aplicarRemedio");
    expect(appSource).toContain("Marcar como «a veces»");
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
