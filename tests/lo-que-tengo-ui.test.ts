// tests/lo-que-tengo-ui.test.ts
/**
 * Contrato de fuente de las dos pantallas de la calculadora (spec §5 y §6): las cadenas que la copia promete,
 * el orden herramienta→lectura y el dinero de rebaño por helper, nunca por cifra fija.
 */
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const racionSource = readFileSync("src/app/recursos/herramientas/calculadora-de-raciones/RacionCalculator.tsx", "utf8");
const panelSource = readFileSync("src/app/recursos/herramientas/calculadora-de-raciones/PanelResultado.tsx", "utf8");
const pageSource = readFileSync("src/app/recursos/herramientas/calculadora-de-raciones/page.tsx", "utf8");
const modalSource = readFileSync("src/components/racion/AlimentosModal.tsx", "utf8");
const entradaSource = readFileSync("src/components/racion/AlimentosEntrada.tsx", "utf8");
const opcionesSource = readFileSync("src/app/recursos/herramientas/calculadora-de-raciones/OpcionesPanel.tsx", "utf8");
const tarjetasSource = readFileSync("src/components/racion/TarjetasResumen.tsx", "utf8");
const barraSource = readFileSync("src/components/racion/BarraPromedios.tsx", "utf8");
const perfilSource = readFileSync("src/components/racion/PerfilMezcla.tsx", "utf8");
const listaSource = readFileSync("src/components/racion/ListaIngredientes.tsx", "utf8");
const franjaSource = readFileSync("src/components/racion/FranjaMetodo.tsx", "utf8");
const fichaSource = readFileSync("src/components/racion/FichaAlimento.tsx", "utf8");
const ventanaSource = readFileSync("src/components/racion/OpcionesModal.tsx", "utf8");
const dtoSource = readFileSync("src/lib/feeding/public-ration.ts", "utf8");
const campoSource = readFileSync("src/components/racion/Campo.tsx", "utf8");
const shellSource = readFileSync("src/components/LegalPage.tsx", "utf8");
const clienteSource = readFileSync("src/lib/feeding/catalogo-alimentos-client.ts", "utf8");
const rebanoSource = readFileSync("src/lib/feeding/racion-rebano.ts", "utf8");
const especiesSource = readFileSync("src/lib/species.ts", "utf8");
const animalesSource = readFileSync(
  "src/app/recursos/herramientas/calculadora-de-raciones/iconos-animales.tsx",
  "utf8",
);

/** Archivo que puede no existir todavía: el rojo debe nombrar qué falta, no tumbar la colección del archivo. */
const leer = (p: string) => (existsSync(p) ? readFileSync(p, "utf8") : "");

describe("pantalla pública: los 5 campos y su copia", () => {
  it("el camino feliz son cinco pasos a la vista, en orden, sin ajustes escondidos", () => {
    const pasos = [
      "¿Qué crías?",
      "¿En qué etapa está?",
      "Alimentos y precios",
      "¿Cuántos y cuánto comen?",
      "Topes de tu finca",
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

    // Mejora de uso 1: los gramos viven con la cantidad —el paso 4 son los dos números del plato— y el paso 5 se
    // queda solo con los topes. Se pesa por posición, no por ausencia de la cadena: la etiqueta tiene que seguir
    // existiendo una sola vez en toda la pantalla.
    expect(racionSource.match(/Ración por animal/g)?.length).toBe(1);
    const paso4 = racionSource.slice(racionSource.indexOf("Paso n={4}"), racionSource.indexOf("Paso n={5}"));
    const gramos = paso4.indexOf("Ración por animal (g/día)");
    const conteo = paso4.indexOf("Cantidad de ${unidad.plural}");
    expect(gramos, "los gramos salieron del paso 4").toBeGreaterThanOrEqual(0);
    expect(conteo, "la cantidad salió del paso 4").toBeGreaterThanOrEqual(0);
    expect(gramos, "los gramos no van al frente de la cantidad").toBeLessThan(conteo);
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

  it("el cuerpo va en orden: los pasos, la herramienta y UN solo bloque de método", () => {
    // Item 1 y 5 del pedido sobre lo ya publicado: la franja de pasos salió del encabezado (se peleaba con la
    // descripción), el cuerpo quedó en orden de lectura y el método se dijo una sola vez.
    const posPasos = pageSource.indexOf("<PasosVisibles />");
    const posHerramienta = pageSource.indexOf("<RacionCalculator />");
    const posMetodo = pageSource.indexOf('id="metodo-titulo"');
    const posLimites = pageSource.indexOf('id="limites-titulo"');
    expect(posPasos).toBeGreaterThan(-1);
    expect(posHerramienta).toBeGreaterThan(posPasos);
    expect(posMetodo).toBeGreaterThan(posHerramienta);
    expect(posLimites).toBeGreaterThan(posMetodo);
    // Los tres bloques que contaban lo mismo: el del cuerpo, el disclosure técnico y el del pie del resultado.
    // Ninguno vuelve; la página no puede volver a tener dos métodos.
    for (const prohibido of ["Cómo se llega a la mezcla", "Cómo se calcula (versión técnica)", "¿Cómo se calculó?"]) {
      expect(pageSource, prohibido).not.toContain(prohibido);
    }
    expect(pageSource).toContain("Cómo se calcula");
    expect(pageSource).not.toContain("Cuatro datos y una mezcla");
    expect(pageSource).not.toContain("Cinco datos y una mezcla");
    expect(pageSource).toContain("STEPS.map");
    // La lectura acompaña la semántica nueva: lo que agregas entra y el catálogo completa.
    expect(pageSource).not.toContain("lo que no marcas no entra");
  });

  it("las capas nuevas existen: ver opciones y el sello a veces; el remedio no se fuerza con «agregar»", () => {
    // «Agregar y recalcular» era la acción equivocada: bajo la nueva semántica agregar un remedio lo vuelve a
    // obligar dentro de la mezcla. Los botones de un toque llegan con la captura de la Task C.
    expect(opcionesSource).not.toContain("Agregar y recalcular");
    expect(opcionesSource).toContain("Ver mezclas alternativas");
    expect(modalSource).toContain("a veces");
  });

  it("el buscador agrega uno por uno y la lista siempre está a la vista, sin listado gigante", () => {
    // El buscador y la ventana son las dos capas de la misma regla: «Ver mi lista (n)» es la prueba de que lo
    // agregado quedó en la sesión, y la ventana es donde se administra. El picker de la app ya no existe.
    expect(entradaSource).toContain("Ver mi lista");
    expect(modalSource).toContain("Escribe");
    // Máximo ocho resultados a la vez: el buscador no vuelve a ser el listado gigante de siempre. El tope vive
    // en el cliente compartido del catálogo, que es lo que recorta a las dos pantallas, y no es un argumento que
    // la interfaz pueda subir: una sola fuente para las dos.
    expect(entradaSource).toContain("filtrarAlimentos");
    expect(clienteSource).toContain("slice(0, RESULTADOS_A_LA_VISTA)");
    expect(clienteSource).toContain("RESULTADOS_A_LA_VISTA = 8");
    // Quitar y el sello viven por producto, sobre la lista que no se va al buscar otra palabra.
    expect(modalSource).toContain("Quitar");
    // La copia vieja mentía: con el pool abierto el catálogo también entra a la mezcla.
    expect(entradaSource + modalSource).not.toContain("Lo demás no entra a la mezcla");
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
    expect(listaSource).toContain("g por {unidad.singular}");
    expect(listaSource).toContain("lote son ${entero(fila.gramos * animales)} g");
    expect(listaSource).not.toContain("overflow-x-auto");
    // Sin cifra no se afirma un cero: la tarjeta dice «Sin dato» y por qué.
    expect(tarjetasSource).toContain("Sin dato");
  });

  /**
   * Items 3 y 4 del pedido sobre lo ya publicado: una sola línea por alimento y el precio fuera de la mezcla.
   *
   * Se comprueba sobre el fuente porque no hay arnés de render en la repo. Lo que se protege no es el grosor de la
   * fila sino las dos decisiones que lo producen: que el precio editable sea opt-in (la pública no lo usa porque ya
   * lo captura en el paso 3) y que la fila quepan sin envolver en dos columnas.
   */
  it("cada ingrediente es UNA línea y su precio solo se edita donde no hay paso 3", () => {
    // Una fila `flex` por alimento, sin rejilla de dos ni de tres columnas: a diez renglones la grilla duplicaba
    // la altura de la tarjeta.
    expect(listaSource).toContain('className="flex items-center gap-2 py-1"');
    expect(listaSource).not.toMatch(/grid gap-2 @xl:grid-cols-2/);
    // El nombre, el porcentaje, el origen y el precio van en la misma línea; en 360 px solo sobra el nombre y los
    // gramos, así que el resto depende del contenedor, no de la ventana.
    expect(listaSource).toContain("@md:inline");
    expect(listaSource).toContain("truncate");
    // El precio de la fila sigue dicho (es el que usó el motor) pero ya no es un campo en la pública.
    expect(listaSource).toContain("· ${moneda(fila.precioKg)}/kg");
    expect(listaSource).toContain("editarPrecio?: boolean");
    expect(listaSource).toContain("editarPrecio = false");
    expect(racionSource).not.toContain("editarPrecio");
    expect(panelSource).not.toMatch(/<ListaIngredientes[\s\S]{0,400}editarPrecio/);
    // Quitar es un icono con etiqueta accesible, no un botón de texto que ensanchaba la fila.
    expect(listaSource).toContain("<Trash2");
    expect(listaSource).toContain("Quitar ${fila.nombre} de la mezcla");
    // Las notas del renglón siguen vivas, dentro del tooltip y con su número.
    expect(listaSource).not.toContain("NotasDelRenglón");
    expect(listaSource).toContain("notaDelRenglón");
    expect(listaSource).toMatch(/1 \$\{unidad\.singular\} por día/);
    expect(listaSource).toContain("<Tooltip");
  });

  /**
   * Item 2 del pedido: la casilla de cantidad y su promesa de «te dice cuántos días alcanzan» salieron de la
   * ventana. No se arregló la cifra, se cortó —los gramos por ave de hoy cambian con cada tecla, así que un
   * «alcanza para 7 716 días» no era una lectura errónea del dato sino un dato sin sentido. Se prueba que no
   * queda ni el campo ni su estado ni su aritmética, para que nadie los reviva a medias.
   */
  it("«Mis alimentos» no promete cobertura: solo precio, frecuencia y quitar", () => {
    expect(modalSource).not.toContain("Alcanza");
    expect(modalSource).not.toContain("Cantidad");
    expect(modalSource).not.toContain("diasDeCobertura");
    expect(modalSource).not.toContain("onKg");
    expect(modalSource).not.toContain("animales");
    expect(modalSource).not.toContain("kg:");
    expect(racionSource).not.toMatch(/useState<Record<string, number \| null>>\(\{\}\)/);
    // Lo que sí cambia la mezcla sigue acá: el precio por kilo y cada cuánto se da.
    expect(modalSource).toContain("Precio por kilo");
    expect(modalSource).toContain("¿Cada cuánto se lo da?");
    // Quitar es un icono y baja hasta el pie de la fila, alineado con los otros tres controles.
    expect(modalSource).toContain("sm:items-end");
    expect(modalSource).toContain("<Trash2");
    expect(modalSource).toContain("Quitar ${item.nombre} de mi lista");
    expect(modalSource).not.toContain(">Quitar<");
  });

  it("las tres tarjetas van en una sola fila en PC y son compactas", () => {
    // Fila de tres dentro de la columna del resultado: se ordena por el ancho de la columna, no por la ventana,
    // porque en el escritorio la columna es media pantalla y ahí tres tarjetas por viewport no caben legibles.
    // Un elemento nunca es su propio contenedor: si `@container` y la rejilla van en el mismo `div`, el
    // `@md:grid-cols-3` no coincide jamás y la fila de tres se cae silenciosamente en una columna.
    expect(tarjetasSource).toMatch(/className="@container">\s*<div className="grid gap-2 @md:grid-cols-3">/);
    // Item 6: se veían bien pero ocupaban media pantalla. La fila entera bajó de tamaño —relleno, título, cifra y
    // notas— y la explicación larga se fue al tooltip; si alguien vuelve a inflarla, este par lo atrapa.
    expect(tarjetasSource).toContain('rounded-[var(--iw-radius-card)] p-3');
    expect(tarjetasSource).toContain("text-lg font-bold tabular-nums");
    expect(tarjetasSource).not.toMatch(/text-2xl|text-3xl/);
    // El título se llama «Origen»: «De tu finca / comprado» era un título de dos palabras ajenas.
    expect(tarjetasSource).toContain('const TITULO_ORIGEN = "Origen"');
    expect(tarjetasSource).not.toContain("De tu finca / comprado");
    // El kilo comprado al mes salió de «Todo el lote»: esa tarjeta ya no habla de origen.
    expect(tarjetasSource).not.toMatch(/Todo el lote[\s\S]{0,300}kg comprados/);
    // La pantalla no reconstruye el reparto dividiendo cifras redondeadas: escala la cuota del perfil.
    expect(panelSource).toContain("cuotaFincaCosto");
    expect(panelSource).toContain("resumenRebano({");
    expect(tarjetasSource).toContain("plataFincaMes");
  });

  /** Item 4: debajo de las tres tarjetas, los dos promedios con los que se decide el negocio. */
  it("la barra de promedios dice qué cuesta el kilo que entra y el que sale", () => {
    expect(panelSource).toContain("<BarraPromedios");
    expect(barraSource).toContain("Precio del kilo de alimento");
    expect(barraSource).toContain("kg de alimento por");
    // La cifra del producto no se rellena: sin curva hay «Sin dato» con su motivo, no un margen inventado.
    expect(barraSource).toContain("Sin dato");
    expect(barraSource).toContain("motivoSinProducto");
    // Y viaja con su aritmética y su fuente, porque es la raza promedio y no la medición del lote.
    expect(barraSource).toContain("producto.formula");
    expect(barraSource).toContain("producto.fuente");
  });

  it("la franja del pie dice ESTA consulta, no repite el método", () => {
    // La columna del resultado ya no esconde nada tras un disclosure: esa marca es lo que se fue a la franja.
    expect(panelSource).not.toMatch(/<details|<summary/);
    expect(racionSource).toContain("<FranjaMetodo");
    // La franja describe los precios que produjeron la mezcla mostrada, no los que se están digitando.
    expect(racionSource).toContain("kiloDe(confirmado.precioComprado");
    // Item 5: el método genérico vive en la página. La franja se queda con lo que solo puede decir la respuesta —
    // a cuánto se tasó, cuántos gramos del plato son secos y cuántos alimentos del maestro competían.
    expect(franjaSource).toContain("De dónde sale este número:");
    expect(franjaSource).toContain("g alimentan: el resto es agua del forraje");
    expect(franjaSource).not.toContain("¿Cómo se calculó?");
    expect(franjaSource).not.toContain("programador lineal");
    // Item 7 del pedido anterior: las notas eran un bloque sin título y con viñetas invisibles.
    expect(franjaSource).toContain("Lo que se tuvo en cuenta");
    expect(franjaSource).toContain("h-1.5 w-1.5 shrink-0 rounded-full");
    // Mejora de uso 5: la lista larga se pliega. Lo que NO se pliega es la línea de origen, que es la que evita
    // que la cifra quede huérfana: por eso sigue afirmada arriba, fuera del `<details>`.
    expect(franjaSource).toContain("<details");
    expect(franjaSource).toContain("<summary");
    expect(franjaSource).not.toContain('<span aria-hidden="true" className="text-[var(--iw-semantic-accent-ochre)]">');
    expect(racionSource).not.toContain("mb-5 flex flex-wrap items-center gap-3");
  });

  it("el precio por fila y las exclusiones viajan en la consulta, con la gramática de la ruta", () => {
    expect(racionSource).toContain('q.set("precios"');
    expect(racionSource).toContain('q.set("excluidos"');
    // `PRECIO_MIN = 1`: el motor lee 0 como «sin precio registrado», no como «gratis». No se manda.
    expect(racionSource).toContain("v >= 1");
    // Por fila: el precio se edita y la fila se quita sin salir de la tarjeta. «Reemplazar por…» se retiró:
    // elegía un alimento a ciegas, sin decir precio ni qué cambia, y dejaba la exclusión detrás —confundía más
    // de lo que aportaba. Quitar + agregar desde el buscador cubre el mismo caso con lo que ya se ve.
    expect(listaSource).toContain("Quitar");
    expect(listaSource).not.toContain("Reemplazar");
    expect(listaSource).not.toContain("onReemplazar");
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

/**
 * Limpieza de la pantalla, pedida sobre lo ya publicado: que la interfaz quede limpia pero entregue los datos de
 * una sola vista. No hay arnés de render en la repo, así que el contrato se lee sobre el fuente —lo que se
 * protege es que la explicación siga existiendo (y accessible) y de que ya no ocupe pantalla.
 */
describe("notas en tooltip, pasos al inicio y gancho legible", () => {
  const excluidosFuente = readFileSync("src/components/racion/ListaExcluidos.tsx", "utf8");

  it("cada campo dice lo que es en un tooltip, no escrito debajo", () => {
    // El `?` compartido trae la misma frase en `aria-label`: la nota sigue accessible y los cinco pasos se ven
    // parejos. `Paso` conserva su ayuda escrita porque es la instrucción del paso, no una nota del campo.
    expect(campoSource).toContain("<Tooltip text={ayuda} />");
    expect(campoSource).not.toMatch(/text-xs[^"]*">\{ayuda\}/);
    // Las otras tres superficies de captura, igual.
    expect(entradaSource).toContain("<Tooltip");
    expect(modalSource).toContain("<Tooltip");
    expect(excluidosFuente).toContain("<Tooltip");
  });

  it("las nueve cifras del perfil se explican solas, en una nota corta", () => {
    // «Fósforo disponible» o «Metionina + cistina» no se leen solos: la etiqueta es el disparador del tooltip y
    // el subrayado punteado avisa que ahí hay nota, sin llenar la fila de `?`.
    expect(perfilSource).toContain("<Tooltip text={nota}>");
    expect(perfilSource).toContain("decoration-dotted");
    expect(perfilSource).toContain("sin lisina no hay músculo ni pluma");
    expect(perfilSource).toContain("no el que trae el grano");
    // Y el bloque tiene de qué colgar: sin título eran nueve cifras sueltas pegadas a la lista.
    expect(panelSource).toContain("Cómo quedó el plato");
  });

  it("las notas largas volvieron a su tamaño: se acortó la copia, no se borró", () => {
    // Item 7 del pedido: varios tooltips decían lo mismo dos veces y ocupaban más que la cifra que explicaban.
    // No hay arnés de render, así que se fija la frase que quedó —corta y suficiente— y se prohíben las dos
    // redundancias que se cortaron. El `whitespace-pre-line` de la burbuja sigue permitiendo el segundo párrafo
    // cuando aporta un dato distinto (la rama de la tarjeta de origen, la fórmula del producto).
    expect(tarjetasSource).toContain("Lo que hay que echarle a un solo animal cada día");
    expect(tarjetasSource).toContain("un kilo de hoja es 80 % agua");
    expect(tarjetasSource).not.toContain("y no lo que dice la tienda");
    expect(barraSource).toContain("El promedio de TU mezcla");
    // La repetición cortada: el precio del kilo ya se explica en su propia tarjeta, no dentro del FCR.
    expect(barraSource).not.toContain("Ese kilo de alimento vale");
    // El buscador prometía adminitrar tres cosas en «Mis alimentos»; la de cantidad ya no existe.
    expect(entradaSource).not.toContain("cuánto te queda");
    expect(entradaSource).toContain("la mezcla la arma solo el catálogo");
  });

  it("los pasos van en una fila debajo de la descripción, no en el encabezado", () => {
    // Item 1 del pedido: los cinco renglones competían con la promesa de la página desde la columna del
    // encabezado. Ahora el hueco lo llena la ilustración y los pasos son un índice de una sola fila: cinco
    // columnas desde 1024 px, apilados uno debajo del otro en el celular. Que sea índice y no contenido se
    // comprueba por clases, porque el orden `1-2-3-4-5` es la promesa de la pantalla.
    expect(pageSource).toContain("headerAside={<FiguraIntro />}");
    expect(pageSource).toContain("Cinco pasos, en orden");
    expect(pageSource).toContain("grid gap-2 sm:grid-cols-2 lg:grid-cols-5");
    expect(pageSource).not.toContain("headerAside={<PasosVisibles />}");
    expect(pageSource).toContain("{step.corto}");
    // La figura no es adorno mudo: dice qué hace la herramienta antes del primer campo.
    expect(pageSource).toContain("<figcaption");
    expect(pageSource).toContain("se recalcula sola");
    for (const paso of [
      "¿Qué crías?",
      "¿En qué etapa está?",
      "Alimentos y precios",
      "¿Cuántos y cuánto comen?",
      "Topes de tu finca",
    ]) {
      expect(pageSource, paso).toContain(paso);
      expect(racionSource, paso).toContain(paso);
    }
  });

  it("la invitación dice qué hace la cuenta, sin adivinanzas ni diccionario", () => {
    expect(racionSource).toContain("¿Y esto con tus números?");
    expect(racionSource).not.toContain("Lo que falta aquí es lo que hace la cuenta");
    expect(racionSource).toContain("Crear mi granja gratis");
    // Viñetas reales, no el punto medio que casi no se veía.
    expect(racionSource).toContain("h-1.5 w-1.5 shrink-0 rounded-full");
  });

  it("una mezcla alternativa se puede quedar como la principal", () => {
    // Mejora de uso 2: la ventana no puede ser solo un comparador que se lee y se cierra.
    expect(ventanaSource).toContain("Usar esta mezcla");
    expect(ventanaSource).toContain("onAplicar?: (id: string) => void");
    expect(ventanaSource).toContain("key={o.id}");
    expect(opcionesSource).toContain("onAplicar");
    expect(racionSource).toContain("const aplicarVariante = (id: string) =>");
    // Se aplica por seña y no por clase: hay un plan B por fila de la mezcla, todos con `clave: "plan_b"`.
    expect(opcionesSource).toContain("id: o.id");
    expect(dtoSource).toContain("id: v.id");
    // El formulario escribe las tres listas que el motor usó —no una instrucción tipo «úsala» que el motor ignore—.
    expect(racionSource).toContain("const { disponibles, estacionales, excluidos } = variante.aplicar");
    expect(racionSource).toContain("escribir({ marcados, estacionales, excluidos }, true)");
    // Medido en producción: la ventana se abría al llegar los datos, así que el remontaje del panel después de
    // aplicar la devolvía encima del plato recién elegido. La ventana es controlada —el panel no tiene estado
    // propio, solo recibe `abierto`— y quien la abre es el callback que resuelve la consulta, no un efecto.
    expect(opcionesSource).toContain("abierto: boolean;");
    expect(opcionesSource).toContain("onAbrir: () => void;");
    expect(opcionesSource).toContain("onCerrar: () => void;");
    expect(opcionesSource).not.toContain("useState");
    expect(opcionesSource).not.toContain("useEffect");
    expect(opcionesSource).not.toContain("anteriores.current");
    // Se cierra antes de aplicar: las tarjetas que se ven son las de la consulta nueva, no las de la anterior.
    expect(opcionesSource).toContain("onCerrar();");
    expect(panelSource).toContain("abierto={opcionesAbiertas}");
    expect(racionSource).toContain("const [opcionesAbiertas, setOpcionesAbiertas] = useState(false);");
    expect(racionSource).toContain("const pedidasPendientes = useRef(false);");
    expect(racionSource).toContain("pedidasPendientes.current = true;");
    expect(racionSource).toContain("if ((r.opciones?.length ?? 0) > 0) setOpcionesAbiertas(true);");
  });

  it("el aviso de que nada se guarda se dice una sola vez, y invita sin gritar", () => {
    // Mejora de uso 4: estaba en el pie de la ilustración, en la nota del formulario y en la lista de límites.
    expect(racionSource.match(/Nada se guarda/g)?.length).toBe(1);
    expect(racionSource).not.toContain("Nada de lo que escribes se guarda");
    expect(pageSource).not.toContain("Nada se guarda");
    expect(pageSource).not.toContain("no se guarda ni se asocia");
    // La invitación indirecta: decir que la cuenta es lo que asocia los datos, no un botón de «regístrate».
    expect(racionSource).toContain("hace falta una cuenta");
    expect(racionSource).toContain("donde viven el inventario, los lotes y el historial");
  });

  it("el encabezado presenta la herramienta, no solo la tira de pasos", () => {
    // Mejora de uso 3: la columna ancha del `<h1>` llevaba una frase y la tarjeta ilustrada colgaba más abajo.
    expect(pageSource).toContain("intro={<IntroCalculadora />}");
    expect(pageSource).toContain("No es una receta guardada");
    expect(pageSource).toContain("Cuánto sale tu kilo de ración");
    expect(pageSource).toContain("Qué pasa si te falta uno");
    expect(pageSource).toContain("Cuánto tienes que comprar");
    // El meta/JSON-LD sigue con su frase: la presentación larga es solo de pantalla, y el shell toma la cadena de
    // `description` (una intro armada no sirve para el objeto estructurado).
    expect(pageSource).toContain("buildPageMetadata({ title, description, path })");
    expect(pageSource).toContain("description={description}");
    expect(shellSource).toContain('typeof intro === "string" ? intro : undefined');
  });

  it("el bloque de límites tiene título, términos en negrita y cero siglas", () => {
    expect(pageSource).toContain("Lo que hay que saber antes de usar la cifra");
    expect(pageSource).toContain("<b>{titulo}</b> — {detalle}");
    // Las siglas del oficio no le dicen nada a quien llega: el FCR salió del texto abierto.
    expect(pageSource).not.toContain("FCR");
    // Item 5 del rediseño: el disclosure técnico se unificó con el método de la página, así que no queda ninguna
    // lista de términos escondida tras un `<details>`.
    expect(pageSource).not.toContain("<details");
    expect(pageSource).not.toContain("<summary");
  });

  it("el título es un gancho y el hueco del encabezado se llena", () => {
    const heading = pageSource.match(/const heading = "([^"]*)";/)?.[1] ?? "";
    // La palabra con la que se busca sigue al frente; lo que se le agregó es la promesa, no la descripción.
    expect(heading.startsWith("Calculadora de raciones")).toBe(true);
    expect(heading).not.toContain("abierta y sin cuenta");
    expect(pageSource).toMatch(/title=\{heading\}/);
    // La introducción es una columna de lectura y la franja se toma el resto del contenedor: topar la segunda
    // columna dejaba una banda vacía a la derecha cuando el cuerpo de la página va a todo el ancho.
    expect(shellSource).toContain("headerAside");
    expect(shellSource).toContain("xl:grid-cols-[minmax(0,44rem)_minmax(0,1fr)]");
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

  it("la ventana de alternativas del lado de la cuenta distingue una tarjeta de otra", () => {
    // `clave` repite entre planes B —hay uno por fila de la mezcla—, así que la lista usaba la clase como clave de
    // React: dos tarjetas hermanas compartían seña y la ventana no las separaba.
    expect(appSource).toContain("id: o.id");
    // Y la ventana también ofrece quedarse con la alternativa, con la misma tripleta que la pantalla pública.
    expect(appSource).toContain("const aplicarVariante = (id: string) =>");
    expect(appSource).toContain("lanzarCon({ marcados: disponibles ?? [], estacionales, excluidos })");
    expect(appSource).toContain("onAplicar={aplicarVariante}");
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
    expect(appSource).toMatch(/cuotaFincaCosto: perfil\.cuotaFincaCosto/);
    // El lote del que habla el rol sin permiso de finanzas se escala igual: el helper acepta `costoAnimalDia: null`.
    expect(rebanoSource).toContain("costoAnimalDia: number | null");
    // La palabra «ave» / «animal» la dice una sola tabla, compartida con la pública (no vive junto a los SVG).
    expect(appSource).toContain('unidadDe');
    expect(especiesSource).toContain("export const unidadDe");
    expect(animalesSource).not.toContain("unidadDe");
    // El precio por fila y el quitar también llegaron a la cuenta.
    expect(appSource).toContain('q.set("precios"');
    expect(appSource).toContain('q.set("excluidos"');
    // Editable lo deciden el rol y que la fila tenga clase del maestro, que es lo que da saco donde escribir. La
    // regla vieja apagaba el campo en las filas de bodega «porque el precio no se usa» y ese era el defecto: el
    // número del saco ya le ganaba al escrito (`diet-calculator`: `fila.precioKgTalCual ?? sinBodega`), así que la
    // pantalla mostraba una cifra que nadie podía corregir. Ahora se corrige en su sitio.
    expect(appSource).toMatch(/editable: puedeVerCostos && l\.clase !== null/);
    // Y el destino es el saco, por la misma autoridad que usa inventarios —no un precio paralelo que solo viviría
    // en la URL—: `PUT` con el id, refresco de página (el sello «en tu bodega» depende del precio) y de mezcla.
    expect(appSource).toContain('apiFetch("/api/produccion/alimentacion"');
    expect(appSource).toContain('method: "PUT"');
    expect(appSource).toContain("router.refresh()");
    // Vaciar el campo NO borra el número de la finca: eso solo se hace en la ficha, donde se ve qué se tira.
    expect(appSource).toContain("if (valor === null) delete precios[clase];");
    // El método vive en la franja del pie: la cuenta ya no repite los supuestos en su propia card.
    expect(appSource).not.toContain("Supuestos que usamos");
    // Y el mes de 30 días sigue teniendo una sola fuente también del lado de la cuenta.
    expect(appSource).not.toMatch(/\*\s*30\b/);
  });

  it("el puente en fresco y los datos prestados llegan a las dos pantallas", () => {
    // El requisito del productor fue explícito: el cálculo puede seguir usando la versión seca de un alimento,
    // pero la pantalla tiene que decir a cuánto corresponde en fresco y qué número viene prestado de la hermana
    // de familia. Va dicho sobre las tres fuentes porque la nota vive en la espina compartida y se alimenta desde
    // cada superficie —si una deja de proyectar el campo, la tarjeta se queda muda sin romperse nada más.
    for (const campo of ["frescoKgPorKgTalCual", "nombreFresco", "requiereProceso", "camposEstimados"]) {
      expect(listaSource, campo).toContain(campo);
      expect(panelSource, campo).toContain(`${campo}:`);
      expect(appSource, campo).toContain(`${campo}:`);
    }
    // El factor se dice solo cuando convierte: si la fila que entró ya es la fresca, «≈ lo mismo» es ruido.
    expect(listaSource).toContain("factor !== null && factor > 1");
    expect(listaSource).toContain("dan la misma materia seca");
    // Y el caso que el productor no hace en finca —secar— sube de tono y nombra el remedio que está al lado.
    expect(listaSource).toContain("secar cuesta tiempo y riesgo de molde");
    expect(listaSource).toContain("iw-semantic-status-warning");
    // El plato se cuenta en alimentos, no en filas: lo que se paga en trabajo son los costales que hay que abrir.
    expect(listaSource).toContain(")} alimentos · ");
    expect(listaSource).toContain("de tu finca · ");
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

/**
 * «Lo que quité, ¿dónde está?» — el requisito del productor sobre las dos interfaces: en «Alimentos que sí uso»
 * se podía quitar pero no volver a agregar ni reactivar. Hasta acá, `excluidos` era estado escribible y legible
 * solo por la URL: el productor veía desaparecer la fila del plato sin ninguna pantalla donde deshacerlo, y
 * re-agregar desde el buscador no servía porque la fila ya estaba marcada.
 */
describe("devolver un alimento quitado: las dos pantallas", () => {
  const appSource = readFileSync("src/app/(app)/formulador/_components/FormuladorRacionClient.tsx", "utf8");
  const excluidosSource = readFileSync("src/components/racion/ListaExcluidos.tsx", "utf8");

  it("la lista compartida se renderiza en la pública y en la cuenta", () => {
    expect(excluidosSource).toContain("Quitados de la mezcla");
    // La vuelta es por fila y en bloque: el productor pidió explícitamente el toggle de «todos».
    expect(excluidosSource).toContain("onDevolver(f.id)");
    expect(excluidosSource).toContain("onDevolverTodos");
    expect(excluidosSource).toContain("Devolver todos");
    // Vacía, no ocupa pantalla: si no hay quite no hay sección que leer.
    expect(excluidosSource).toContain("if (filas.length === 0) return null;");
    // No la reimplementa ninguna de las dos: la espina compartida es `src/components/racion` y la monta UNA vez
    // el buscador (`AlimentosEntrada`), que es lo que consumen las dos pantallas. Duplicarla en la cuenta volvía
    // a dar dos listas de quitados en la misma pantalla.
    expect(entradaSource).toContain('from "@/components/racion/ListaExcluidos"');
    expect(entradaSource).toContain("<ListaExcluidos");
    // La cuenta le pasa los dos mandos: por fila y en bloque. Sin ellos la lista compartida no tendría cómo
    // deshacer el quite desde el formulador.
    expect(appSource).toContain('from "@/components/racion/AlimentosEntrada"');
    expect(appSource).toContain("onDevolver={devolverFila}");
    expect(appSource).toContain("onDevolverTodos={devolverTodas}");
    // La cuenta tampoco ofrece ya el reemplazo: la tarjeta se quedó con precio y quitar, como la pública.
    expect(appSource).not.toContain("Reemplazar");
  });

  it("una sola calculadora: la copia privada de la pantalla pública ya no existe", () => {
    // Pedido del 31-dic: los seleccionados van en modal, se puede abrir la ficha de cada alimento y el precio se
    // escribe en la cuenta. Eso son tres señales más en la MISMA ventana, no una ventana paralela. Si vuelve a
    // haber un archivo a medida —en la carpeta de la herramienta o un buscador propio de la cuenta—, la regla
    // del alimento (precio, origen, frecuencia) queda escrita dos veces y se desincroniza al cambio de copia.
    expect(existsSync("src/app/recursos/herramientas/calculadora-de-raciones/PasoAlimentos.tsx")).toBe(false);
    expect(existsSync("src/app/recursos/herramientas/calculadora-de-raciones/MisAlimentosModal.tsx")).toBe(false);
    expect(existsSync("src/components/FeedPicker.tsx")).toBe(false);
    expect(racionSource).toContain('from "@/components/racion/AlimentosEntrada"');
    expect(racionSource).toContain('from "@/components/racion/AlimentosModal"');
    // La cuenta consume las mismas tres piezas, no una versión suya de cada una.
    expect(appSource).toContain('from "@/components/racion/AlimentosEntrada"');
    expect(appSource).toContain('from "@/components/racion/AlimentosModal"');
    expect(appSource).toContain('from "@/components/racion/FichaAlimento"');
    // Lo que solo tiene la cuenta entra por prop opcional: la calculadora abierta no pasa ficha ni bodega y no ve
    // esas filas, así que no hay necesidad de un segundo componente.
    expect(modalSource).toContain("onAbrirFicha?: (id: string) => void");
    expect(modalSource).toContain("guardandoPrecio?: boolean");
    expect(entradaSource).toContain("enBodega?: string[]");
    // Y no solo desde el modal: el nombre de la fila en el plato abre la misma ficha, que es donde se hace la
    // pregunta «este número de dónde salió». En la pantalla pública el prop no se pasa, así que su renglón sigue
    // siendo texto —no hay saco de la finca que corregir fuera de la cuenta.
    expect(listaSource).toContain("onAbrirFicha?: (clase: string) => void");
    expect(appSource).toContain("onAbrirFicha={(clase) => setFichaDe(clase)}");
    expect(panelSource).not.toContain("onAbrirFicha");
  });

  it("la ficha escribe el saco por la autoridad de inventarios y vaciar una cifra no miente", () => {
    // `feed_inventory.cost_per_unit/current_stock/min_stock` son `notNull().default("0")` y la ruta los lee con
    // `?? existente`: mandarle `null` no borra nada. Si la ficha enviara `null`, su subtítulo prometería un
    // borrado que nunca ocurre y el productor seguiría viendo el precio viejo.
    expect(fichaSource).toContain('const CERO_AL_BORRAR = new Set(["costPerUnit", "currentStock", "minStock"])');
    expect(fichaSource).toContain("CERO_AL_BORRAR.has(clave) ? 0 : null");
    // Los ocho nutrientes sí admiten vacío: ahí `null` es de veras «devuelve el número al maestro».
    expect(fichaSource).toContain('"dryMatterPct" | "crudeProteinPct"');
    // No hay un segundo motor de escritura ni una segunda ficha: la hoja llama al `PUT` de inventarios, manda
    // SOLO lo tocado y reutiliza `FeedFichaModal` para la lectura con su procedencia por cifra.
    expect(fichaSource).toContain("onGuardar: (id: string, cambios: CambiosSaco) => Promise<string | null>");
    expect(fichaSource).toContain('from "@/components/feeding/FeedFichaModal"');
    expect(fichaSource).toContain("<FeedFichaModal");
    // El maestro se enlaza con la clase buscada: curar IG-013 no debería exigir escribirlo otra vez.
    expect(fichaSource).toContain("/configuracion/maestro-alimentos?q=");
  });

  it("devolver es escribir `excluidos` sin esa clave, no re-agregar desde el buscador", () => {
    expect(racionSource).toContain("excluidos: ultimo.current.excluidos.filter((x) => x !== id)");
    expect(racionSource).toContain("excluidos: []");
    expect(appSource).toContain("excluidos: form.excluidos.filter((x) => x !== clave)");
    expect(appSource).toContain("excluidos: []");
    // Y el nombre sale de lo que el motor ya nombró: si la pantalla lo inventara, diría «devolviste X» de una fila
    // que el productor no quitó.
    for (const lista of ["datos?.descartes", "formulacion?.excluidas", "formulacion?.lineas"]) {
      expect(appSource, lista).toContain(lista);
    }
  });

  it("la ventana «Mis alimentos» también deja agregar, no solo quitar", () => {
    expect(modalSource).toContain("onAgregarOtro");
    expect(modalSource).toContain("Agregar alimento");
    expect(modalSource).toContain("Agregar otro alimento");
    // El buscador es el contrato: el id lo publica el paso 3, la calculadora no lo vuelve a escribir a mano.
    expect(entradaSource).toContain('export const ID_BUSCADOR = "calculadora-buscar"');
    expect(racionSource).toContain("document.getElementById(ID_BUSCADOR)?.focus()");
    expect(racionSource).not.toContain('getElementById("calculadora-buscar")');
  });
});

/**
 * Lo que el productor pidió el 30-dic sobre la calculadora de la cuenta, dicho como contrato de fuente: la
 * mezcla se busca en TODO el catálogo (la bodega es referencia, no candado), el lote vivo trae la etapa y el
 * conteo, el kilo de producto llega al resultado y la mezcla devuelve fichas al inventario. Una pantalla puede
 * seguir mostrando lo mismo con el código roto, así que se exige la llamada con sus argumentos.
 */
describe("formulador de la cuenta: la calculadora manda sobre el inventario, no al revés", () => {
  const appSource = readFileSync("src/app/(app)/formulador/_components/FormuladorRacionClient.tsx", "utf8");
  const pageAppSource = readFileSync("src/app/(app)/formulador/page.tsx", "utf8");
  const motorSource = readFileSync("src/lib/feeding/diet-calculator.ts", "utf8");
  const publicSource = readFileSync("src/lib/feeding/public-ration.ts", "utf8");
  const redaccionSource = readFileSync("src/lib/api-handler.ts", "utf8");
  const loteSource = readFileSync("src/lib/feeding/lote-etapa.ts", "utf8");

  it("la bodega no precarga marcas: marcar obliga, así que el pool parte abierto", () => {
    // `disponibles` es la lista de FORZADOS del LP. Pre-cargarla con los sacos de la despensa obligaba a mezclar
    // todo lo registrado y dejaba fuera el grano más barato que cumple la etapa.
    expect(appSource).toMatch(/marcados: listaDeIds\(params\.get\("disponibles"\)\)\s*\?\? \[\]/);
    // El arranque del formulario no conoce la bodega: la única vía es el botón explícito de abajo. Se recorta el
    // inicializador porque `alternarSoloBodega` sí escribe `marcados: idsDeBodega`, y esa es la que se pidió.
    const arranque = appSource.slice(
      appSource.indexOf("useState<Formulario>"),
      appSource.indexOf("const [verOpciones"),
    );
    expect(arranque.length).toBeGreaterThan(100);
    expect(arranque).not.toContain("idsDeBodega");
    // La bodega sigue llegando, pero como sello y como atajo explícito, no como candado.
    expect(appSource).toContain("enBodega={idsDeBodega}");
    expect(appSource).toContain("alternarSoloBodega");
    expect(appSource).toContain("Abrir al catálogo completo");
    expect(appSource).toContain("Usar solo mis");
    // La copia vieja prometía que la lista vacía no mezclaba nada; ahora dice lo contrario, que es lo cierto.
    expect(modalSource).toContain("Lista vacía: la mezcla se busca en todo el catálogo");
    expect(entradaSource + modalSource).toContain("en tu bodega");
  });

  it("el lote vivo trae la etapa y cuántos animales hay, en vez de pedirlos de memoria", () => {
    expect(pageAppSource).toContain("leerLotesVivos");
    expect(pageAppSource).toContain("lotes={lotes}");
    expect(appSource).toContain("elegirLote");
    expect(appSource).toMatch(/q\.set\("lote", f\.lote\)/);
    // El resolutor es el mismo ciclo de vida de siempre: ninguna regla de semanas nueva se escribió acá.
    expect(loteSource).toContain('from "@/lib/lifecycle"');
    expect(loteSource).toContain("stageForAge");
    expect(loteSource).toContain('"activo", "listo_sacrificio"');
  });

  it("el costo por huevo y por kilo de carne se deriva en el motor y se pinta en las dos pantallas", () => {
    // Una sola resolución: la pública consume lo que el motor ya calculó, en vez de volver a resolver la ventana.
    expect(motorSource).toContain("costoPorKgDeProducto({");
    expect(motorSource).toMatch(/producto: kiloProducto\.producto,\s*\n\s*motivoSinProducto: kiloProducto\.motivo,/);
    expect(publicSource).not.toContain("costoPorKgDeProducto(");
    expect(publicSource).toContain("r.producto");
    expect(appSource).toContain("<BarraPromedios");
    expect(appSource).toContain("datos.producto");
  });

  it("la mezcla devuelve fichas al inventario: «por conseguir» se registra desde acá", () => {
    expect(appSource).toContain("Registrar en mi inventario");
    expect(appSource).toContain('"/api/produccion/alimentacion"');
    // La clase del maestro, en kilos y con stock cero: el precio es lo que la calculadora sabe, el patio no.
    expect(appSource).toContain("standardCatalogId: clase");
    expect(appSource).toMatch(/unit: "kg"/);
    expect(appSource).toMatch(/currentStock: 0/);
    // Escrito el saco, hay que volver a leer la bodega y re-arrañar la mezcla; si falta uno de los dos, la
    // pantalla queda afirmando que el alimento «no está en tu bodega» teniendo ficha nueva.
    expect(appSource).toContain("router.refresh()");
    expect(appSource).toContain("refrescar()");
    // Y el alta la pide quien puede escribirla: sin `production:write` no hay botón que falle en el servidor.
    expect(appSource).toMatch(/puedeRegistrar = puedeVerCostos && canPerformAction\(role, "production:write"\)/);
  });

  it("el kilo de derivado no le llega a un rol que no lee finanzas", () => {
    // `producto` no es un nombre genérico: sale de la mezcla con el precio de compra adentro, así que el redactor
    // lo quita entero (la clave anidada `costoKg` no está en la lista de campos financieros).
    expect(redaccionSource).toMatch(/FINANCE_ONLY_FIELDS = new Set\(\[[\s\S]*"producto",\s*\]\)/);
  });
});

describe("guardar y activar la mezcla desde /formulador", () => {
  const appFuente = leer("src/app/(app)/formulador/_components/FormuladorRacionClient.tsx");
  const confirmarFuente = leer("src/app/(app)/formulador/_components/ConfirmarGuardado.tsx");
  const listaFuente = leer("src/app/(app)/formulador/_components/DietasGuardadas.tsx");

  it("el botón lo ve quien escribe producción, no quien ve finanzas", () => {
    // Predicado propio: `puedeRegistrar` ya existe en la pantalla y mezcla `finance:read`, con lo que el rol que
    // lee finanzas sin escribir producción vería un botón que le responde 403.
    expect(appFuente).toContain('const puedeGuardar = canPerformAction(role, "production:write")');
    expect(appFuente).toMatch(/\{puedeGuardar && \(/);
    expect(appFuente).not.toContain("puedeRegistrar && <ConfirmarGuardado");
    expect(appFuente).toContain("<ConfirmarGuardado");
    // La lista se recoloca con `key` porque el componente es el único que sabe recargar su propio `GET`.
    expect(appFuente).toContain("<DietasGuardadas");
    expect(appFuente).toContain("key={listaKey}");
  });

  it("guardar habla con la ruta que activa y promete el día antes del clic", () => {
    expect(appFuente).toContain('"/api/formulador/dietas"');
    expect(appFuente).toContain('method: "POST"');
    // El día sale del GET, no de un «mañana» inventado en la pantalla: es el mismo que va a cumplir el catch-up.
    expect(appFuente).toContain("useDescontaraDesde");
    expect(appFuente).toContain("descontaraDesde");
    // `animales` llega nulo cuando la etapa se escribió a mano: la ruta lo rechaza con un mensaje técnico, así que
    // la pantalla no deja llegar al clic.
    expect(appFuente).toMatch(/disabled=\{!hayAnimales\}/);
  });

  it("la confirmación nombra los tres riesgos y no se destraba sin nombre", () => {
    expect(confirmarFuente).toContain("Guardar y activar");
    expect(confirmarFuente).toContain("todos los lotes de esa etapa");
    expect(confirmarFuente).toContain("puede quedar en negativo");
    expect(confirmarFuente).toContain("consumo manual");
    // `<dialog>` nativo (patrón `OpcionesModal`): encuadre de foco, bloqueo de página y Esc los hace el navegador.
    expect(confirmarFuente).toContain("<dialog");
    expect(confirmarFuente).toContain("showModal()");
    expect(confirmarFuente).toMatch(/disabled=\{cargando \|\| nombre\.trim\(\)\.length === 0\}/);
  });

  it("la lista carga en un efecto y reactiva por la ruta que degrada la activa", () => {
    expect(listaFuente).toMatch(/useEffect\(\(\) => \{[\s\S]*?apiFetch\(/);
    // Fuera de pantalla no hay derecho a escribir estado: el cleanup corta la promesa que llegue tarde.
    expect(listaFuente).toContain("vivo = false");
    expect(listaFuente).toContain('import type { DietaResumen } from "@/lib/feeding/saved-diets"');
    expect(listaFuente).toContain("/activar");
  });

  it("sin cuenta no hay programa que activar: la pública no ofrece este botón", () => {
    expect(racionSource).not.toContain("Guardar y activar");
  });
});

describe("la mezcla pública se enlaza y llega rellena a la app", () => {
  const guardarFuente = leer("src/app/recursos/herramientas/calculadora-de-raciones/GuardarBorrador.tsx");
  const appFuente = leer("src/app/(app)/formulador/_components/FormuladorRacionClient.tsx");
  const paginaFuente = leer("src/app/(app)/formulador/page.tsx");

  it("el enlace se muestra una sola vez y la pública no promete activar", () => {
    expect(guardarFuente).toContain("Guardar mi mezcla");
    expect(guardarFuente).toContain("90 días");
    expect(guardarFuente).not.toContain("Guardar y activar");   // sin cuenta no hay programa que activar
    expect(guardarFuente).toContain('"/api/public/racion/guardar"');
    // El servidor nunca repite el token: lo que se pinta es un campo de solo lectura, seleccionable de un toque.
    expect(guardarFuente).toContain("readOnly");
    expect(racionSource).toContain("<GuardarBorrador");
    expect(racionSource).toContain("consulta={consulta}");
  });

  it("el borrador entra al formulario recalculado, no autoguardado", () => {
    expect(appFuente).toContain('searchParams.get("borrador")');
    expect(appFuente).toContain("/api/public/racion/guardar/");
    // La cadena guardada se traduce por el mismo `desdeUrl` que lee la URL al arrancar: una sola gramática de
    // formulario, no un segundo traductor que se separe del primero.
    expect(appFuente).toMatch(/desdeUrl\(new URLSearchParams\(/);
    expect(appFuente).toContain("Trajimos la mezcla");
    const efecto = appFuente.match(/useEffect\(\(\) => \{\s*if \(!tokenBorrador[\s\S]*?\}, \[tokenBorrador, lanzar, verOpciones\]\);/)?.[0] ?? "";
    expect(efecto, "no se encontró el efecto que importa el borrador").not.toBe("");
    // Importar no es activar: el efecto no escribe dietas, solo rellena y recalcula.
    expect(efecto).not.toContain("/api/formulador/dietas");
    // Idempotente: `lanzar` cambia de identidad con cada consulta y sin el candado el enlace se releería en bucle.
    expect(efecto).toContain("borradorTraido.current");
  });

  it("crear cuenta desde el enlace no cae en /inicio", () => {
    // El portero de `/formulador` es la página, no `src/proxy.ts`: la ruta no está en `APP_ROUTE_PREFIXES` y el
    // proxy la deja pasar. Un `next` puesto en el proxy sería código muerto y el token se perdería igual.
    expect(paginaFuente, "la página no reenvía el enlace tras el login").toMatch(
      /if \(!user\) \{[\s\S]{0,700}encodeURIComponent\(`\/formulador\?borrador=/,
    );
    expect(paginaFuente).toContain("/login?next=");
  });
});

describe("el inventario dice de qué mezcla viene el programa servido", () => {
  const apply = leer("src/app/(app)/inventarios/alimentacion/_components/ApplyFeedingProgram.tsx");

  it("nombra la mezcla de origen y declara qué hace «Deshacer»", () => {
    expect(apply).toContain("viene de la mezcla");
    expect(apply).toContain("Deshacer");
    expect(apply).toContain("no borra los consumos ya registrados");   // no promete borrar el pasado
    expect(apply).toContain('"/api/formulador/dietas"');
    expect(apply).toContain("/activar");
    expect(apply).toContain("/produccion?tab=alimentacion");           // sin mezcla anterior: a escribir a mano
  });

  it("no inventa un origen cuando no lo hay", () => {
    // La nota solo se pinta con una dieta activa leída; sin sesión de datos no hay nombre que mostrar.
    expect(apply).toMatch(/dietas !== null &&/);
    expect(apply).toMatch(/estado === "activa"/);
  });
});
