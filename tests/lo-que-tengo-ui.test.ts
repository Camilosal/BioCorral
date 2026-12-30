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
const modalSource = readFileSync("src/app/recursos/herramientas/calculadora-de-raciones/MisAlimentosModal.tsx", "utf8");
const opcionesSource = readFileSync("src/app/recursos/herramientas/calculadora-de-raciones/OpcionesPanel.tsx", "utf8");
const pickerSource = readFileSync("src/components/FeedPicker.tsx", "utf8");
const tarjetasSource = readFileSync("src/components/racion/TarjetasResumen.tsx", "utf8");
const listaSource = readFileSync("src/components/racion/ListaIngredientes.tsx", "utf8");
const franjaSource = readFileSync("src/components/racion/FranjaMetodo.tsx", "utf8");
const campoSource = readFileSync("src/components/racion/Campo.tsx", "utf8");
const clienteSource = readFileSync("src/lib/feeding/catalogo-alimentos-client.ts", "utf8");
const rebanoSource = readFileSync("src/lib/feeding/racion-rebano.ts", "utf8");
const especiesSource = readFileSync("src/lib/species.ts", "utf8");
const animalesSource = readFileSync(
  "src/app/recursos/herramientas/calculadora-de-raciones/iconos-animales.tsx",
  "utf8",
);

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
    // Los cinco pasos ya no se repiten en la página: están numerados dentro de la calculadora y, acá, solo en el
    // JSON-LD, que es donde le sirven a quien busca y no son un muro de texto antes del resultado.
    expect(pageSource).not.toContain("Cinco datos y una mezcla");
    expect(pageSource).toContain("STEPS.map");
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
    expect(listaSource).toContain("Ingrediente");
    expect(listaSource).toContain("1 {unidad.singular}");
    expect(listaSource).toContain("lote:");
    expect(listaSource).not.toContain("overflow-x-auto");
    // Sin cifra no se afirma un cero: la tarjeta dice «Sin dato» y por qué.
    expect(tarjetasSource).toContain("Sin dato");
  });

  it("tres tarjetas en fila, y el reparto de la plata lo afirma el motor", () => {
    // Fila de tres dentro de la columna del resultado: se ordena por el ancho de la columna, no por la ventana,
    // porque en el escritorio la columna es media pantalla y ahí tres tarjetas por viewport no caben legibles.
    expect(tarjetasSource).toContain("@container");
    expect(tarjetasSource).toContain("@md:grid-cols-3");
    expect(tarjetasSource).toContain('"De tu finca / comprado"');
    // El kilo comprado al mes salió de «Todo el lote»: esa tarjeta ya no habla de origen.
    expect(tarjetasSource).not.toMatch(/Todo el lote[\s\S]{0,300}kg comprados/);
    // La pantalla no reconstruye el reparto dividiendo cifras redondeadas: escala la cuota del perfil.
    expect(panelSource).toContain("cuotaFrescaCosto");
    expect(panelSource).toContain("resumenRebano({");
    expect(tarjetasSource).toContain("plataFincaMes");
  });

  it("el método dejó la columna del resultado y es una franja al pie", () => {
    // La columna del resultado ya no esconde nada tras un disclosure: esa marca es lo que se fue a la franja.
    expect(panelSource).not.toMatch(/<details|<summary/);
    expect(franjaSource).toContain("¿Cómo se calculó?");
    expect(racionSource).toContain("<FranjaMetodo");
    // La franja describe los precios que produjeron la mezcla mostrada, no los que se están digitando.
    expect(racionSource).toContain("kiloDe(confirmado.precioComprado");
    // Corte duro aprobado: una nota arriba, no una caja de dos párrafos.
    expect(racionSource).not.toContain("mb-5 flex flex-wrap items-center gap-3");
  });

  it("el precio por fila y las exclusiones viajan en la consulta, con la gramática de la ruta", () => {
    expect(racionSource).toContain('q.set("precios"');
    expect(racionSource).toContain('q.set("excluidos"');
    // `PRECIO_MIN = 1`: el motor lee 0 como «sin precio registrado», no como «gratis». No se manda.
    expect(racionSource).toContain("v >= 1");
    // Por fila: quitar y reemplazar sin salir de la tarjeta.
    expect(listaSource).toContain("Quitar");
    expect(listaSource).toContain("Reemplazar");
  });

  it("la digitación de un número se escribe una sola vez", () => {
    expect(campoSource).toContain("export function CampoCifra");
    expect(listaSource).toContain("<CampoCifra");
    expect(modalSource).toContain("<CampoCifra");
    // Ninguna fila vuelve a implementar su propio campo: si lo hiciera, perdería el separador de miles o el aviso.
    expect(listaSource).not.toContain("<input");
    expect(modalSource).not.toContain("<input");
    expect(campoSource).toContain("text-center");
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
    // El remedio de un toque también vive en esta pantalla, con la misma redacción que en la pública.
    expect(appSource).toContain("aplicarRemedio");
    expect(appSource).toContain("Darlo solo a veces");
  });

  it("el resultado de la cuenta se arma con la espina compartida, no con una tabla propia", () => {
    for (const compartida of ["<TarjetasResumen", "<BarraMezcla", "<ListaIngredientes", "<FranjaMetodo", "<SelloMezcla"]) {
      expect(appSource, compartida).toContain(compartida);
    }
    // La `<Table>` de la mezcla se fue; la que queda es la comparación contra la etapa, que sí es de números.
    expect(appSource).not.toContain("encabezados");
    // Ninguna pantalla vuelve a armarse su propio formateador ni a multiplicar el día de costo por su lado.
    // Se exige la llamada con sus argumentos: el `import` por sí solo pasa con la cifra calculada por otro lado.
    expect(appSource).not.toContain("Intl.NumberFormat");
    expect(appSource).toMatch(/costoAnimalDia\(kilo, gramos\)/);
    expect(appSource).toMatch(/resumenRebano\(\{[\s\S]{0,320}costoAnimalDia: costo\?\.animalDia \?\? null/);
    expect(appSource).toMatch(/gramos: \{ compra: gramosDe\(false\), finca: gramosDe\(true\) \}/);
    expect(appSource).toMatch(/cuotaFrescaCosto: perfil\.cuotaFrescaCosto/);
    // El lote del que habla el rol sin permiso de finanzas se escala igual: el helper acepta `costoAnimalDia: null`.
    expect(rebanoSource).toContain("costoAnimalDia: number | null");
    // La palabra «ave» / «animal» la dice una sola tabla, compartida con la pública (no vive junto a los SVG).
    expect(appSource).toContain('unidadDe');
    expect(especiesSource).toContain("export const unidadDe");
    expect(animalesSource).not.toContain("unidadDe");
    // El precio por fila y el quitar/reemplazar también llegaron a la cuenta.
    expect(appSource).toContain('q.set("precios"');
    expect(appSource).toContain('q.set("excluidos"');
    // Editable lo decide el rol, la clase y si el saco ya tiene precio de bodega: cualquiera de las tres que se
    // pierda vuelve a ofrecer editar un número que el motor no va a usar.
    expect(appSource).toMatch(/editable: puedeVerCostos && l\.clase !== null && origenes\[l\.ig\]\?\.precioDeBodega !== true/);
    // El método vive en la franja del pie: la cuenta ya no repite los supuestos en su propia card.
    expect(appSource).not.toContain("Supuestos que usamos");
    // Y el mes de 30 días sigue teniendo una sola fuente también del lado de la cuenta.
    expect(appSource).not.toMatch(/\*\s*30\b/);
  });

  /**
   * Las dos mitades del contrato de la despensa, dichas sobre el código de la pantalla:
   *
   * - La gramática de `precios=` se lee con la misma función de la ruta. Un parser propio en el cliente podía
   *   pintar un precio que la ruta rechazó, o aceptar una forma que el servidor no admite.
   * - Levantar una exclusión usa las tres listas de la respuesta. `levantarExclusiones` tiene sus propios casos
   *   en `tests/diet-query.test.ts`; acá se prueba que la pantalla le pasa los descartes, que es justo lo que
   *   faltaba para que «Quitar» fuera perpetuo sobre un saco de la bodega.
   */
  it("la cuenta comparte la gramática de precios y cruza los descartes al re-marcar", () => {
    expect(appSource).toContain("leerParesDePrecio");
    expect(appSource).not.toMatch(/\.split\(":"\)/);
    expect(appSource).toContain("levantarExclusiones({");
    expect(appSource).toContain("descartes: datos?.descartes");
    expect(appSource).toContain("excluidas: datos?.formulacion.excluidas");
  });

  /**
   * El botón «Quitar de mi lista» de la pública se aplica sobre la id que el motor nombró, no sobre un cruce por
   * nombre: dos filas homónimas empataban y el remedio caía sobre la primera, que no es la que la pantalla nombró.
   */
  it("la pública aplica el remedio por id, no por nombre", () => {
    expect(racionSource + panelSource).not.toContain("idDeMarca");
    expect(panelSource).toContain('onRemedio(n.id, "quitar")');
    expect(panelSource).toContain("noEntraron: Array<{ id: string; nombre: string; motivo: string }>;");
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
