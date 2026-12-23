import type { ModulePage } from "@/lib/module-pages";
import type { FarmPurposeKey } from "@/lib/onboarding";

export interface BuyerProfilePage extends ModulePage {
  /** Propósito del catálogo de onboarding al que responde este perfil. */
  purposeKey: FarmPurposeKey;
  /** Página de módulo que documenta la pantalla capturada. */
  modulo?: { href: string; label: string };
}

/**
 * Superficie A del plan de contenido: una página por perfil de comprador.
 * Los perfiles no se inventan — salen de FARM_PURPOSE_CATALOG (`src/lib/onboarding.ts`),
 * el mismo catálogo que el onboarding pregunta y que cambia los micro-insights.
 * Cada afirmación numérica se leyó de la pantalla capturada en la granja demo
 * (Granja Iwagé, 2026-12-23); donde la pantalla mostraba cero o un campo vacío,
 * la copia lo declara como límite en vez de estimarlo.
 */
export const BUYER_PROFILES: BuyerProfilePage[] = [
  {
    slug: "hogar",
    purposeKey: "hogar",
    title: "Alimentar a la familia con la granja",
    summary:
      "Autoconsumo por especie: carne, huevos y raciones que se quedan en casa, valorados como ahorro en la canasta familiar.",
    queResuelve:
      "La pantalla de Soberanía Alimentaria, bajo «Nutrición · Raciones y grano», entrega cuatro contadores: Ahorro en Canasta Familiar, Carne para el Hogar, Huevos para la Mesa y Raciones Registradas. Debajo hay una tarjeta por línea — Gallinas y Pollos, Codornices, Patos de Engorde, Conejos de Engorde y Cuyes / Curíes — y cada una reporta carne canal, huevos y ahorro generado, con su rasgo propio en el rótulo: los patos muestran rendimiento ~70 % en canal, y conejos y cuyes declaran su subproducto (conejaza para huerta, cuyaza para compostaje).",
    captura: {
      src: "/images/guia/perfil-hogar.webp",
      alt:
        "Pantalla Soberanía Alimentaria y Autoconsumo de BioCorral con los contadores de ahorro en canasta, carne, huevos y raciones y las cinco tarjetas por especie con su destino de subproducto",
      dims: { width: 1200, height: 750 },
    },
    flujo: [
      {
        paso: "Faena o cosecha con destino casa",
        detalle:
          "Al registrar la faenada o la cosecha con destino autoconsumo, el movimiento entra al historial de consumo familiar; la pantalla lo dice explícitamente cuando aún no hay registros.",
      },
      {
        paso: "Separa por línea productiva",
        detalle:
          "Cada especie tiene su tarjeta con carne canal y huevos, y las de conejos y cuyes muestran además el subproducto que sale del lote (conejaza y cuyaza).",
      },
      {
        paso: "Mira el ahorro, no la intuición",
        detalle:
          "El contador de Ahorro en Canasta Familiar acumula lo que la granja dejó de comprar; en la granja capturada marcaba $ 0 porque todavía no había consumo familiar registrado.",
      },
    ],
    guiaSlug: "soberania-alimentaria",
    modulo: { href: "/funcionalidades/inventarios-y-peps", label: "Ver existencias y cobertura" },
    herramienta: { href: "/recursos/herramientas/costo-por-huevo", label: "Calcular el costo por huevo y por cubeta" },
    queNoHace: [
      "No proyecta ni fija metas: la pantalla acumula lo registrado y no muestra cuánto falta para cubrir la canasta del mes.",
      "No valora lo que no declaras: mientras el destino de la faenada o la cosecha no sea autoconsumo, el ahorro sigue en cero.",
      "No reemplaza la venta: lo que se queda en la casa sale del inventario disponible para vender, y esa cuenta se revisa en el módulo de inventarios.",
    ],
  },
  {
    slug: "ingresos",
    purposeKey: "ingresos",
    title: "Vender y saber cuánto quedó",
    summary:
      "Ventas por línea de producto con precio promedio, inventario disponible y la serie de ingresos, para cerrar el mes sabiendo el margen.",
    queResuelve:
      "La pantalla de Ventas, bajo «Tesorería · Finanzas de granja», maneja cinco líneas — Huevos, Animales en pie, Carne, Gallinaza y Otras ventas — y grafica los ingresos de todas ellas por fecha. En la granja capturada el tablero marcaba $21.000 en Ingresos Huevos, 30 Huevos Vendidos, $700 de Precio Prom./Huevo y 1 Total Ventas; el detalle mostraba una venta del 21/12/2026 de «30 Mediano» por $21.000 al comprador «Mostrador», y al lado el Inventario Disponible por calibre: Jumbo 1 uds a $1000/u, Extra 1 uds a $900/u y Mediano 25 uds a $700/u.",
    captura: {
      src: "/images/guia/perfil-ingresos.webp",
      alt:
        "Pantalla Ventas de BioCorral con la gráfica de ingresos por línea de producto, los contadores de $21.000 en huevos, 30 huevos vendidos y precio promedio de $700, y el inventario disponible por calibre",
      dims: { width: 1200, height: 750 },
    },
    flujo: [
      {
        paso: "Registra la venta con su calibre",
        detalle:
          "«+ Nueva Venta de Huevos» toma del inventario los calibres disponibles y su precio unitario, así el detalle de la venta queda atado a lo que realmente salió de la granja.",
      },
      {
        paso: "Separa la línea de producto",
        detalle:
          "Huevos, animales en pie, carne, gallinaza y otras ventas tienen su propia pestaña, para que el ingreso de la semana no mezcle conceptos con precios distintos.",
      },
      {
        paso: "Contrasta con el costo",
        detalle:
          "El recordatorio conductual de la pantalla —rotulado «Finanzas y punto de equilibrio»— trajo el aviso de que cal, empaques, bombillos y acarreos pequeños pueden sumar hasta 8 % del costo mensual, con botón para registrar el egreso.",
      },
    ],
    guiaSlug: "registrar-venta",
    modulo: { href: "/funcionalidades/finanzas-contabilidad-analitica", label: "Ver contabilidad analítica" },
    herramienta: { href: "/recursos/herramientas/punto-de-equilibrio", label: "Calcular el punto de equilibrio por unidad" },
    queNoHace: [
      "No factura electrónicamente ni gestiona cartera: en la captura el comprador es un texto («Mostrador»), no una ficha con condiciones de pago.",
      "No cierra el margen solo con esta pantalla: el ingreso aparece aquí, el costo por huevo se calcula en la calculadora y el costo real por lote está en contabilidad analítica.",
      "No desglosa por cliente en la gráfica: la serie agrupa por línea de producto y fecha, no por comprador.",
    ],
  },
  {
    slug: "diversificacion",
    purposeKey: "diversificacion",
    title: "Arrancar una línea nueva sin perder el rastro",
    summary:
      "Entradas de animales con origen, linaje, lugar inicial e identificación, para probar una especie nueva sin empezar con deuda de información.",
    queResuelve:
      "La pantalla de Adquisiciones y entradas, bajo «Parvada y genética · Animales», registra el origen y el linaje junto con cada ficha individual o lote. Sus contadores separan el histórico por origen: la granja capturada marcaba 14 Animales ingresados, 2 de Cría propia y $0 de Inversión total. El detalle trae catorce columnas, de la familia de origen y el criador a la identificación y el costo unitario, con dos entradas reales: nueve Gallinas Hy-Line Brown a «Patio Ponedoras» con ficha individual y un lote de 5 codornices Japónica para postura.",
    captura: {
      src: "/images/guia/perfil-diversificacion.webp",
      alt:
        "Pantalla Adquisiciones y entradas de animales de BioCorral con los contadores de 14 animales ingresados y dos de cría propia y la tabla de entradas con raza, lugar inicial e identificación",
      dims: { width: 1200, height: 750 },
    },
    flujo: [
      {
        paso: "Abre la entrada con su origen",
        detalle:
          "«Nueva entrada y trazabilidad» registra si el animal entró por compra, donación o cría propia y con qué propósito: en la captura, ficha individual para las gallinas y postura de huevos para el lote de codornices.",
      },
      {
        paso: "Amarra linaje y lugar",
        detalle:
          "La misma fila guarda raza o línea, familia de origen, criador o proveedor y el lugar inicial donde quedó el lote, que es lo que después permite separar resultados por espacio.",
      },
      {
        paso: "Sigue el inventario vigente",
        detalle:
          "El bloque de debajo concilia el histórico con lo que sigue en pie: la granja capturada mostraba 14 animales vigentes (5 gallinas, 5 en postura, 4 gallos y 1 lote).",
      },
    ],
    guiaSlug: "trazabilidad-genetica",
    modulo: { href: "/funcionalidades/registros-por-especie", label: "Ver registros por especie" },
    herramienta: { href: "/recursos/herramientas/presupuesto-seguimiento", label: "Preparar el presupuesto de arranque" },
    queNoHace: [
      "No valoró lo que entró: las dos filas de cría propia quedaron con costo unitario y total vacíos, y la inversión total en $0.",
      "No emite documentos sanitarios ni guías de movilización: la columna de documentos marcaba «Sin referencia».",
      "No dibuja el pedigree: guarda familia de origen por entrada, pero el árbol y el aviso de consanguinidad se revisan en reproducción.",
    ],
  },
  {
    slug: "sanidad-bienestar",
    purposeKey: "sanidad_bienestar",
    title: "Sanidad al día y retiros respetados",
    summary:
      "Calendario sanitario con frecuencias, aves objetivo y días de retiro por evento, con los vencidos en rojo antes de que se conviertan en pérdida.",
    queResuelve:
      "El Calendario Sanitario, bajo «Bioseguridad · Sanidad aviar», trae cuatro contadores — Total eventos, Vencidos, Próximos (7 días) y Al día — y la granja capturada marcaba 5 eventos, todos vencidos. La lista nombra cada actividad con sus días: Vacunación Newcastle (26), Inspección Sanitaria General, Desparasitación Interna, Control postura y ración codorniz (23–25 g/ave/día) (22) y Refuerzo Newcastle + Bronquitis (15). Cada fila trae tipo, aves, frecuencia y retiro: Newcastle cada 90 días con 7 de carencia, desparasitación cada 180 con 3.",
    captura: {
      src: "/images/guia/perfil-sanidad-bienestar.webp",
      alt:
        "Pantalla Calendario Sanitario de BioCorral con cinco eventos todos vencidos, la franja de revisión del manejo sanitario inicial y la lista de vacunación, inspección, desparasitación y manejo de codorniz con sus días de vencimiento",
      dims: { width: 1200, height: 750 },
    },
    flujo: [
      {
        paso: "Revisa qué aplica a tus animales",
        detalle:
          "La franja «Revisa el manejo sanitario inicial» pide verificar actividades, fechas, frecuencias y tiempos de retiro antes de confirmar, y deja el botón «Confirmar revisión» en la misma pantalla.",
      },
      {
        paso: "Ajusta frecuencia y retiro por evento",
        detalle:
          "Cada evento lleva su intervalo (cada 90, 30 o 180 días) y, si aplica, sus días de retiro; editar la fila cambia cuándo vuelve a vencer y qué se bloquea mientras tanto.",
      },
      {
        paso: "Marca hecho antes de que se acumule",
        detalle:
          "Las acciones Editar, Marcar hecho y Eliminar están por fila, así el conteo de vencidos baja al registrar la actividad real en lugar de borrarla.",
      },
    ],
    guiaSlug: "calendario-vacunacion",
    modulo: { href: "/funcionalidades/sanidad-bloqueos-retiro", label: "Ver sanidad y bloqueos de retiro" },
    queNoHace: [
      "No calcula el bloqueo en esta pantalla: la columna de retiro muestra los días configurados (7 y 3 en la captura) y el bloqueo de venta se aplica al vender o beneficiar.",
      "No certifica ni reporta a la autoridad sanitaria: es bitácora de manejo, no documento oficial.",
      "No decide por ti: las frecuencias sugeridas son editables y la confirmación del plan la hace la persona, con criterio veterinario detrás.",
    ],
  },
  {
    slug: "aprender-en-campo",
    purposeKey: "aprendizaje",
    title: "Aprender el sistema y acompañar a otros",
    summary:
      "Cincuenta y cuatro guías ilustradas dentro del panel, agrupadas por módulo y con recorridos listos para la rutina de galpón o la visita de campo.",
    queResuelve:
      "El manual dentro del panel se anuncia con «8 módulos de la app + 2 complementarios · 54 guías ilustradas» y promete recorrer cada pantalla con capturas reales y flujos alineados a la interfaz. El buscador marca «54 de 54 guías» y los filtros reparten el acervo por área: Animales 6, Producción 5, Inventarios 3, Almacén 7, Planeación 3, Sanidad 5 y Finanzas 8. Debajo, «Recorridos recomendados según tu labor» agrupa rutas con duración estimada, como «Arranque, rutina diaria y cierre» (Diario · 5 min) y «Trabajo de campo sin señal con Gina y QR».",
    captura: {
      src: "/images/guia/perfil-aprender-en-campo.webp",
      alt:
        "Pantalla Guía completa de uso del sistema de BioCorral con el filtro de 54 guías por área y los recorridos recomendados según la labor de cada persona",
      dims: { width: 1200, height: 750 },
    },
    flujo: [
      {
        paso: "Busca por lo que tienes enfrente",
        detalle:
          "El filtro acepta temas y funciones — QR, offline, voz, peso, CxC, incubación, soberanía — para llegar a la guía sin saber cómo se llama el módulo.",
      },
      {
        paso: "Toma un recorrido, no una página",
        detalle:
          "Los recorridos enlazan las pantallas clave de cada rutina: configurar la escala en Día 1, seguir las tareas de Inicio, registrar recolección o ración y ejecutar el cierre diario auditado.",
      },
      {
        paso: "Lleva la norma al galpón",
        detalle:
          "Entre los avisos rotativos de la pantalla, uno recuerda que las normas ICA y los estándares NTC 1240 se abren desde Análisis → Normas y guías aplicables con adjuntos en PDF.",
      },
    ],
    guiaSlug: "primeros-pasos",
    modulo: { href: "/funcionalidades/escuela-biocorral", label: "Ver la Escuela BioCorral" },
    herramienta: { href: "/recursos/herramientas/p1", label: "Diseñar un proyecto rural con producción animal" },
    queNoHace: [
      "No es un curso con certificación ni seguimiento de notas: son guías de uso dentro del panel operativo.",
      "No sustituye la fuente oficial: enlaza las referencias ICA y NTC, pero la vigencia de la norma la confirma la entidad.",
      "No vive fuera de la cuenta: el manual está en /manual, dentro del panel, y cada guía se puede abrir en hoja aparte.",
    ],
  },
  {
    slug: "grupo-asociacion",
    purposeKey: "proyecto",
    title: "Compras y entregas de un grupo",
    summary:
      "Un solo directorio de clientes y proveedores con rol, localización, plazos de crédito y saldos pendientes para negociar en nombre del grupo.",
    queResuelve:
      "La pantalla de Clientes y Proveedores, bajo «Tesorería · Finanzas de granja», reúne contacto directo, localización, plazos de crédito y resumen operativo. Cuatro contadores separan lo que se debe de lo que deben: Contactos activos, CxC pendiente de clientes, CxP pendiente de proveedores y fichas por completar. Los filtros parten el directorio por rol (Todos, Clientes, Proveedores, Ambos) y por estado. Y uno de sus avisos rotativos fija la regla de precio: «Nunca cierres una venta sin contrastarla contra tu punto de equilibrio unitario».",
    captura: {
      src: "/images/guia/perfil-grupo-asociacion.webp",
      alt:
        "Pantalla Clientes y Proveedores de BioCorral con los contadores de contactos activos, cuentas por cobrar y por pagar pendientes y los filtros por rol y estado",
      dims: { width: 1200, height: 750 },
    },
    flujo: [
      {
        paso: "Crea la ficha con rol claro",
        detalle:
          "«Nuevo cliente / proveedor» admite los tres roles — cliente, proveedor o ambos — así una misma contraparte del grupo no se duplica cuando también le compras.",
      },
      {
        paso: "Define condiciones al negociar",
        detalle:
          "La ficha guarda contacto, localización y plazo de crédito, que es lo que después precarga el vencimiento al registrar la venta o el egreso.",
      },
      {
        paso: "Cierra con precio, no con costumbre",
        detalle:
          "Un aviso de la pantalla recuerda no cerrar la venta sin contrastarla contra el punto de equilibrio unitario, que reparte el gasto entre huevo, cubeta y kilo de canal.",
      },
    ],
    guiaSlug: "clientes-proveedores",
    modulo: { href: "/funcionalidades/usuarios-y-permisos", label: "Ver usuarios y permisos" },
    herramienta: { href: "/recursos/herramientas/punto-de-equilibrio", label: "Calcular el punto de equilibrio por unidad" },
    queNoHace: [
      "No administra la asociación como entidad: no hay socios, actas ni reparto por integrante; el registro es de contrapartes comerciales.",
      "No lleva el plan de cobros: resume cuánto queda pendiente en CxC y CxP, no fecha, recordatorio ni gestión de mora.",
      "No decide quién puede entrar: aquí se registra con quién se negocia; los accesos se controlan en usuarios y permisos.",
    ],
  },
];

/** Perfil de comprador por slug, para la ruta dinámica y el sitemap. */
export function getBuyerProfile(slug: string): BuyerProfilePage | undefined {
  return BUYER_PROFILES.find((p) => p.slug === slug);
}
