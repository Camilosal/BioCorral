import { POE_ITEMS } from "@/lib/bioseguridad-poe";
import { buildXlsxBytes, rowsToCsv, type ExportSheet } from "@/lib/export/xlsx";

/**
 * Descargables públicos de BioCorral. Cada columna y cada ítem existen porque el
 * producto ya los registra en alguna pantalla: este módulo describe esa realidad y
 * genera los archivos, y tests/recursos-descargables.test.ts verifica que ni la
 * planilla ni el checklist se adelanten a lo que el código sostiene.
 *
 * Los cuatro archivos de public/descargables/ son salida de estos builders: el test
 * compara los bytes en disco contra lo que devuelven, así que cambiar este módulo sin
 * regenerarlos rompe la prueba.
 */

export const VERIFICADO_DESCARGABLES = "2026-12-23";

export interface Evidencia {
  archivo: string;
  texto: string;
}

export interface ColumnaPlanilla {
  titulo: string;
  seAnota: string;
  /** Ruta del menú real de la app, escrita como "Grupo → Ítem" con las etiquetas de navigationGroups. */
  donde: string;
}

export interface FichaDescargable {
  id: string;
  titulo: string;
  resumen: string;
  paraQuien: string;
  archivos: { nombre: string; formato: "csv" | "xlsx"; nota: string }[];
  limite: string;
  fuentes: { que: string; evidencia: Evidencia }[];
}

/** Espejo de RESUMEN_HEADERS (src/lib/export/datasets.ts): el orden y los títulos son los mismos. */
export const PLANILLA_COLUMNAS: readonly ColumnaPlanilla[] = [
  { titulo: "Fecha", seAnota: "Día del registro, en formato AAAA-MM-DD.", donde: "Cualquier captura del día" },
  { titulo: "Huevos recolectados", seAnota: "Total de unidades sacadas del galpón, buenas y malas.", donde: "Producción → Huevos" },
  { titulo: "Huevos rotos", seAnota: "Unidades rotas durante la recolección o el manejo.", donde: "Producción → Huevos" },
  { titulo: "Huevos descartados", seAnota: "Unidades que no salen a venta: sucias, con cáscara defectuosa o reventadas.", donde: "Producción → Huevos" },
  { titulo: "Huevos para incubación", seAnota: "Unidades separadas para la incubadora.", donde: "Producción → Huevos" },
  { titulo: "Huevos autoconsumo", seAnota: "Unidades consumidas en la casa o en la finca.", donde: "Producción → Huevos" },
  { titulo: "Huevos excedente", seAnota: "Unidades que quedan sin destino ese día.", donde: "Producción → Huevos" },
  { titulo: "Huevos vendidos", seAnota: "Unidades que salieron a venta, no lo que quedó pendiente de cobrar.", donde: "Finanzas → Ventas" },
  { titulo: "Ingreso por huevos", seAnota: "Lo efectivamente pagado por esas unidades el mismo día.", donde: "Finanzas → Ventas" },
  { titulo: "Alimento consumido (kg)", seAnota: "Kilos bajados al comedero, no kilos comprados.", donde: "Almacén → Gestión de alimentación" },
  { titulo: "Costo alimento consumido", seAnota: "Kilos bajados por el costo unitario vigente del alimento.", donde: "Almacén → Gestión de alimentación" },
  { titulo: "Alimento comprado (kg)", seAnota: "Kilos que entraron a bodega, incluyendo bultos de 40 kg.", donde: "Almacén → Inventario de alimentos" },
  { titulo: "Mortalidad (aves)", seAnota: "Cabezas perdidas, por lote y por lugar si se sabe.", donde: "Animales → Mortalidad" },
  { titulo: "Eventos sanitarios", seAnota: "Aplicaciones de vacuna o medicamento, con lote y laboratorio.", donde: "Sanidad → Control" },
  { titulo: "Costo sanidad", seAnota: "Valor de los productos usados, no el saldo pendiente.", donde: "Sanidad → Control" },
  { titulo: "Ingresos totales", seAnota: "Suma de todo lo que entró en caja ese día.", donde: "Finanzas → Ventas" },
  { titulo: "Egresos totales", seAnota: "Suma de todo lo que salió de caja ese día.", donde: "Finanzas → Egresos" },
  { titulo: "Balance del día", seAnota: "Ingresos menos egresos; si sale en rojo, se anota igual.", donde: "Finanzas → Balance" },
  { titulo: "Carne vendida (kg)", seAnota: "Kilos faenados y entregados, con el peso en caliente o en frío definido.", donde: "Producción → Carne" },
  { titulo: "Ingreso por carne", seAnota: "Lo pagado por esos kilos.", donde: "Producción → Carne" },
  { titulo: "Gallinaza producida (kg)", seAnota: "Kilos retirados del galpón hacia compostaje.", donde: "Almacén → Compostaje" },
  { titulo: "Gallinaza vendida (kg)", seAnota: "Kilos que salieron a venta.", donde: "Almacén → Compostaje" },
  { titulo: "Ingreso por gallinaza", seAnota: "Lo pagado por esa gallinaza.", donde: "Almacén → Compostaje" },
] as const;

export const PLANILLA_NOTAS: readonly (readonly [string, string])[] = [
  ["Una fila por día", "La planilla está pensada para cerrarse cada noche, no para llenarse el fin de semana con la memoria."],
  ["Vacío no es cero", "Si un dato no se midió, deja la celda vacía. Un cero afirma que hubo cero, y eso cambia el costo por huevo."],
  ["Huevos que salen", "Recolectados = rotos + descartados + incubación + autoconsumo + excedente + vendidos. Si no cuadra, falta una categoría."],
  ["Alimento", "Anota lo que bajaste al comedero. Lo comprado va aparte: comprar no es consumir."],
  ["Medicamentos", "Si aplicaste un producto con tiempo de retiro, anótalo en Eventos sanitarios y no cuentes ese huevo ni ese animal como vendible hasta que venza."],
  ["Lo que la planilla no hace", "Estas celdas no bloquean una venta, no impiden editar un día ya cerrado y no avisan cuando el retiro sigue vigente. En BioCorral esas reglas las aplica el sistema."],
] as const;

export interface FilaChecklist {
  grupo: string;
  texto: string;
  frecuencia: string;
  /** Pantalla donde se registra, con las mismas etiquetas de navigationGroups, más el tipo de bitácora. */
  registro: string;
  evidencia: Evidencia;
}

const POE_EVIDENCIA: Evidencia = {
  archivo: "src/lib/bioseguridad-poe.ts",
  texto: '{ key: "pediluvio_activo", label: "Pediluvio / arco sanitario con solución vigente" }',
};

const NORMA_EVIDENCIA: Evidencia = {
  archivo: "db/seed/normative-catalog-canonical.sql",
  texto: '"Llenar chequeo diario de pediluvios, agua tratada y control de roedores."',
};

const POE_SIGLA_EVIDENCIA: Evidencia = {
  archivo: "db/seed/normative-catalog-canonical.sql",
  texto: "Establece los Procedimientos Operativos Estandarizados (POE GAB)",
};

const ENFRIADO_EVIDENCIA: Evidencia = {
  archivo: "db/seed/normative-catalog-canonical.sql",
  texto: '"Registrar lote de vacuna, laboratorio y temperatura de nevera (2–8 °C)."',
};

const BITACORAS_EVIDENCIA: Evidencia = {
  archivo: "db/seed/normative-catalog-canonical.sql",
  texto: '"Mantener al día las bitácoras de visitantes y capacitación POE del personal."',
};

const FRIO_EVIDENCIA: Evidencia = {
  archivo: "db/seed/normative-catalog-canonical.sql",
  texto: "mantenimiento continuo de cadena de frío vacunal entre 2 °C y 8 °C",
};

const ZONAS_EVIDENCIA: Evidencia = {
  archivo: "db/seed/normative-catalog-canonical.sql",
  texto: "Separación de zona limpia, producción y zona sucia; vacío sanitario documentado entre lotes antes de repoblar.",
};

export const CHECKLIST_BIOSEGURIDAD: readonly FilaChecklist[] = [
  ...POE_ITEMS.map((item): FilaChecklist => ({
    grupo: "Chequeo diario del galpón",
    texto: item.label,
    frecuencia: "Diario",
    registro: "Sanidad → Bioseguridad y Bienestar, tipo POE GAB",
    evidencia: POE_EVIDENCIA,
  })),
  {
    grupo: "Vacunación y cadena de frío",
    texto: "Registrar lote de vacuna, laboratorio y temperatura de nevera (2–8 °C).",
    frecuencia: "Cada aplicación",
    registro: "Sanidad → Control",
    evidencia: ENFRIADO_EVIDENCIA,
  },
  {
    grupo: "Vacunación y cadena de frío",
    texto: "Verificar que la nevera mantuvo la cadena de frío vacunal entre 2 °C y 8 °C.",
    frecuencia: "Diario",
    registro: "Sanidad → Control",
    evidencia: FRIO_EVIDENCIA,
  },
  {
    grupo: "Ingreso de personas",
    texto: "Registro de ingreso de personas y vehículos con desinfección en arco sanitario.",
    frecuencia: "Cada ingreso",
    registro: "Sanidad → Bioseguridad y Bienestar, tipo Ingreso Visitantes / Cuarentena 72h",
    evidencia: ZONAS_EVIDENCIA,
  },
  {
    grupo: "Ingreso de personas",
    texto: "Mantener al día las bitácoras de visitantes y capacitación POE del personal.",
    frecuencia: "Cada evento",
    registro: "Sanidad → Bioseguridad y Bienestar",
    evidencia: BITACORAS_EVIDENCIA,
  },
  {
    grupo: "Circulación y vacíos",
    texto: "Separar zona limpia, zona de producción y zona sucia, y recambiar los pediluvios documentadamente.",
    frecuencia: "Permanente",
    registro: "Animales → Lugares de manejo",
    evidencia: ZONAS_EVIDENCIA,
  },
  {
    grupo: "Circulación y vacíos",
    texto: "Documentar el vacío sanitario entre lotes antes de repoblar un lugar.",
    frecuencia: "Entre lotes",
    registro: "Sanidad → Bioseguridad y Bienestar, tipo Desinfección / Vacío Sanitario",
    evidencia: ZONAS_EVIDENCIA,
  },
  {
    grupo: "Bienestar animal",
    texto: "Aplicar la póliza de bienestar con puntaje y guardar el certificado de capacitación vigente.",
    frecuencia: "Según programación",
    registro: "Sanidad → Bioseguridad y Bienestar, tipos Bienestar Animal y Capacitación",
    evidencia: {
      archivo: "src/app/api/sanidad/bioseguridad/route.ts",
      texto: "const VALID_WELFARE_SCORES = new Set([0, 20, 55, 100]);",
    },
  },
] as const;

export const DESCARGABLES: readonly FichaDescargable[] = [
  {
    id: "registro-diario",
    titulo: "Planilla de registro diario de granja",
    resumen:
      "Veintitrés columnas, una fila por día: huevos por destino, alimento bajado y comprado, mortalidad, sanidad, ingresos, egresos, carne y gallinaza.",
    paraQuien:
      "Para quien cierra el día en la puerta del galpón y necesita que la hoja de mañana no dependa de la memoria de mañana. Es la misma estructura con la que BioCorral arma su resumen diario.",
    archivos: [
      { nombre: "planilla-registro-diario-biocorral.xlsx", formato: "xlsx", nota: "Dos hojas: registro y cómo llenarla." },
      { nombre: "planilla-registro-diario-biocorral.csv", formato: "csv", nota: "UTF-8 con BOM, abre directo en Excel y Google Sheets." },
    ],
    limite:
      "La planilla no bloquea nada: nadie le impide vender huevo con retiro activo ni reescribir un día cerrado. Sirve para capturar; las reglas viven en el sistema que las aplica.",
    fuentes: [
      {
        que: "Las veintitrés columnas son las mismas del resumen diario que BioCorral exporta",
        evidencia: {
          archivo: "src/lib/export/datasets.ts",
          texto: "const RESUMEN_HEADERS = [\n  \"Fecha\",",
        },
      },
      {
        que: "Una fila por día, con huevos, alimento, mortalidad, sanidad, ventas e ingresos",
        evidencia: {
          archivo: "src/lib/export/datasets.ts",
          texto: "Una fila por día: huevos, alimento, mortalidad, sanidad, ventas, ingresos, egresos y balance.",
        },
      },
      {
        que: "El alimento se anota por lo bajado al comedero, con el precio que le toca congelado en cada movimiento",
        evidencia: {
          archivo: "src/lib/feeding/feed-movement-service.ts",
          texto: "feedCost: Number(feed.costPerUnit) > 0 ? feed.costPerUnit : null",
        },
      },
    ],
  },
  {
    id: "checklist-bioseguridad",
    titulo: "Checklist de bioseguridad POE (granja avícola)",
    resumen:
      "Trece controles con su frecuencia y su registro: pediluvios, malla antipájaros, roedores, aislamiento por especie, agua, bodega, cadena de frío, visitantes, vacíos sanitarios y bienestar.",
    paraQuien:
      "Para quien tiene que evidenciar bioseguridad ante una compra institucional o una visita, y para quien quiere el chequeo en la pared del cuarto de insumos en vez de en la pantalla. POE son los Procedimientos Operativos Estandarizados que el ICA pide a una Granja Avícola Biosegura; en la app los ves como «POE GAB» dentro de Sanidad.",
    archivos: [
      { nombre: "checklist-bioseguridad-poe-biocorral.xlsx", formato: "xlsx", nota: "Columna de verificación, fecha y responsable por fila." },
      { nombre: "checklist-bioseguridad-poe-biocorral.csv", formato: "csv", nota: "UTF-8 con BOM, para imprimir o importar." },
    ],
    limite:
      "La app lleva los registros que una Granja Avícola Biosegura exige; la visita, la evaluación y el certificado los resuelve el ICA. Ninguna pantalla de BioCorral otorga la certificación, y la ficha normativa del propio producto está marcada como verificación pendiente.",
    fuentes: [
      {
        que: "Los seis ítems del chequeo diario son los de la pantalla de Bioseguridad",
        evidencia: POE_EVIDENCIA,
      },
      {
        que: "POE son los Procedimientos Operativos Estandarizados que el ICA pide a una Granja Avícola Biosegura",
        evidencia: POE_SIGLA_EVIDENCIA,
      },
      {
        que: "Las medidas de vacunación, visitantes y vacíos salen de las Resoluciones ICA 3650, 3651 y 3652",
        evidencia: NORMA_EVIDENCIA,
      },
      {
        que: "Los días de vacío sanitario los define cada granja en su configuración",
        evidencia: { archivo: "src/lib/settings.ts", texto: 'key: "sanitary.empty_days"' },
      },
    ],
  },
] as const;

const CHECKLIST_CABECERA = ["Grupo", "Control", "Frecuencia", "Dónde se registra", "Verificado (sí/no)", "Fecha", "Responsable", "Observaciones"];

export function planillaSheets(): ExportSheet[] {
  return [
    { name: "Registro diario", rows: [PLANILLA_COLUMNAS.map((c) => c.titulo)] },
    { name: "Cómo llenarla", rows: [["Regla", "Detalle"], ...PLANILLA_NOTAS.map(([regla, detalle]) => [regla, detalle])] },
  ];
}

export function checklistSheets(): ExportSheet[] {
  return [
    {
      name: "Checklist POE",
      rows: [
        CHECKLIST_CABECERA,
        ...CHECKLIST_BIOSEGURIDAD.map((fila) => [fila.grupo, fila.texto, fila.frecuencia, fila.registro, "", "", "", ""]),
      ],
    },
  ];
}

export function planillaCsv(): string {
  return rowsToCsv(PLANILLA_COLUMNAS.map((c) => c.titulo), []);
}

export function checklistCsv(): string {
  return rowsToCsv(
    CHECKLIST_CABECERA,
    CHECKLIST_BIOSEGURIDAD.map((fila) => [fila.grupo, fila.texto, fila.frecuencia, fila.registro, "", "", "", ""]),
  );
}

export function planillaXlsx(): Uint8Array {
  return buildXlsxBytes(planillaSheets());
}

export function checklistXlsx(): Uint8Array {
  return buildXlsxBytes(checklistSheets());
}
