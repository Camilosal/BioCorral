/**
 * Contenido de /metodologia: cómo calcula BioCorral, contra qué documento y
 * con qué límites. Cada cifra y cada cita se recalculan contra
 * docs/formulas-y-calculos.md, db/seed/reference-settings-canonical.sql y el
 * código citado en tests/metodologia-normativa.test.ts.
 */

export const METODOLOGIA_DOC = {
  ruta: "docs/formulas-y-calculos.md",
  repoUrl: "https://github.com/Camilosal/BioCorral/blob/main/docs/formulas-y-calculos.md",
  fechaVerificacion: "14 de noviembre de 2026",
  fichas: 77,
  secciones: 16,
  camposFicha: ["Variable", "Definición", "Fórmula", "Cálculo", "Origen", "Destino"],
  citas: {
    seisCampos:
      "Cada cálculo tiene un código estable por dominio (`HUE-03`, `FIN-05`, …) y una ficha con seis campos:",
    noInventa: "No inventa fórmulas: cada ficha cita el archivo y la función que la ejecuta.",
    moneda:
      "Los montos están en pesos colombianos (COP) y se redondean a 2 decimales salvo que la ficha indique otra cosa.",
    sinMezcla: "Ninguna fórmula mezcla datos de granjas distintas.",
    ventana:
      "«Ventana del periodo» significa `[hoy − period, hoy]` inclusive, con `period` en días (por defecto 30).",
    presente: "«Presente» significa que el animal no está vendido, faenado ni muerto.",
    configurable:
      "Los valores marcados como **configurable** se leen de `app_settings` y pueden cambiar sin desplegar código.",
    sinDefaults:
      "una clave sin valor confirmado responde `MissingMasterSettingsError` (HTTP 428)",
    referenciaNoApp: "cambiarla ahí **no** modifica `app_settings` de ninguna granja.",
    sinMotor:
      "El sistema no tiene un motor de cálculo global único: cada dominio se calcula bajo demanda (API) o en procesos por lotes",
    ordenLogico: "El orden lógico de dependencias entre cálculos es:",
    propagacion: "La propagación es un paso explícito (`npm run db:apply-reference`, dry-run por defecto)",
    dependenciaEjemplo:
      "Cambiar `lifecycle.fin_postura_weeks` afecta `CIC-01`, `CIC-03`, `PLA-01`, `PLA-02`, `PLA-03` y `KPI-02`/`KPI-03`.",
  },
};

export interface PrefijoFicha {
  codigo: string;
  nombre: string;
  fichas: number;
}

/** Cuenta de fichas por prefijo de dominio, recalculada del documento. */
export const METODOLOGIA_PREFIJOS: PrefijoFicha[] = [
  { codigo: "KPI", nombre: "KPIs y comparativos", fichas: 11 },
  { codigo: "FIN", nombre: "Finanzas y contabilidad analítica", fichas: 11 },
  { codigo: "HUE", nombre: "Producción de huevos", fichas: 8 },
  { codigo: "INV", nombre: "Inventarios", fichas: 7 },
  { codigo: "ZOO", nombre: "Zootecnia", fichas: 7 },
  { codigo: "ALI", nombre: "Alimentación", fichas: 7 },
  { codigo: "GAL", nombre: "Gallinaza y compostaje", fichas: 5 },
  { codigo: "CIC", nombre: "Ciclo de vida y parvada", fichas: 4 },
  { codigo: "SAN", nombre: "Sanidad y bioseguridad", fichas: 4 },
  { codigo: "EXP", nombre: "Reportes y exportaciones", fichas: 4 },
  { codigo: "PLA", nombre: "Plan de parvada", fichas: 3 },
  { codigo: "SEN", nombre: "Ambiente y sensores", fichas: 3 },
  { codigo: "REP", nombre: "Reproducción e incubación", fichas: 3 },
];

export const METODOLOGIA_PARAMETROS = {
  claves: 216,
  dump: "db/seed/reference-settings-canonical.sql",
  archivo: "src/lib/settings.ts",
  claseError: "MissingMasterSettingsError",
  http: 428,
  scriptPropagacion: "db:apply-reference",
};

export interface AnclaCalculo {
  codigo: string;
  que: string;
  archivo: string;
  token: string;
}

/** Muestra del vínculo ficha ↔ código: cada archivo existe y contiene el símbolo. */
export const METODOLOGIA_ANCLAS: AnclaCalculo[] = [
  { codigo: "—", que: "Qué animal cuenta como «presente» (fuente única)", archivo: "src/lib/animal-status.ts", token: "isHenPresent" },
  { codigo: "HUE-06", que: "Clasificación del huevo por calibre", archivo: "src/lib/ntc1240.ts", token: "classifyWeightNtc1240" },
  { codigo: "SAN-02", que: "Fecha de liberación y bloqueo por retiro farmacológico", archivo: "src/lib/sanitary-locks.ts", token: "assertNoActiveWithdrawal" },
  { codigo: "GAL-03", que: "Material carbonoso sugerido para compost (3:1:1 y 7:2:2)", archivo: "src/lib/compost-formula.ts", token: "suggestCarbonKg" },
  { codigo: "SEN-01", que: "Índice de Temperatura y Humedad (ITH) del galpón", archivo: "src/lib/sensor-metrics.ts", token: "0.0055" },
  { codigo: "FIN-05", que: "Costo real por huevo y precio de equilibrio", archivo: "src/lib/analytics/unit-break-even.ts", token: "computeUnitBreakEven" },
  { codigo: "ZOO-01", que: "Curvas objetivo de peso por raza, sexo y semana", archivo: "src/lib/breed-standards.ts", token: "ALL_BREED_STANDARD_DEFS" },
  { codigo: "ALI-03", que: "Requerimientos de proteína, energía y minerales por etapa", archivo: "src/lib/configuration/nutrition-master.ts", token: "NUTRITION_STAGES" },
  { codigo: "§1", que: "UVT vigente y parámetros económicos de la granja", archivo: "src/lib/settings.ts", token: "Valor UVT DIAN vigente" },
  { codigo: "§1", que: "Parámetros productivos por especie y raza", archivo: "src/lib/species-params.ts", token: "eggsPerDayPerFemale" },
];

export const METODOLOGIA_MANTENIMIENTO = {
  intro: "Cuando se agrega, modifica o elimina un cálculo en el código:",
  pasos: [
    "Leer el código real en `src/lib/` o `src/app/api/` antes de redactar (no inventar fórmulas).",
    "Agregar o actualizar la ficha correspondiente en este documento, manteniendo el formato de seis campos (variable, definición, fórmula, cálculo, origen, destino).",
    "Verificar que las tablas y columnas citadas existan en el [diccionario de datos](data-dictionary.md).",
    "Si el cálculo produce un campo derivado, indicar en el diccionario de datos la fórmula y el módulo que lo calcula.",
    "Actualizar el catálogo de alertas (sección 14) si se crea o se modifica un umbral.",
    "Ejecutar la aplicación y verificar que las pantallas y reportes relacionados sigan respondiendo.",
    "Commitear solo `docs/formulas-y-calculos.md` y, si corresponde, `docs/data-dictionary.md`.",
  ],
};

export interface LimiteMetodologia {
  titulo: string;
  texto: string;
}

export const METODOLOGIA_LIMITES: LimiteMetodologia[] = [
  {
    titulo: "No es un motor certificado",
    texto:
      "No hay un motor único validado por terceros ni una auditoría externa sobre las fórmulas: cada dominio calcula bajo demanda y su ficha describe cómo. BioCorral no certifica, no audita y no expide documentos oficiales ante el ICA, el INVIMA ni ninguna autoridad.",
  },
  {
    titulo: "La referencia curada no es medición de tu granja",
    texto:
      "Los valores de referencia (curvas de casa genética, tablas FEDNA/NRC, topes UVT, umbrales de alerta) son parámetros editables. Lo que representa a tu granja es lo que tú registras: sin pesajes, sin recolección y sin egresos, las pantallas muestran ceros o quedan vacías en vez de estimar.",
  },
  {
    titulo: "Un valor sin confirmar corta el cálculo",
    texto:
      "Cuando hace falta un parámetro que la granja no ha confirmado, la API responde 428 y la pantalla lo dice. Preferimos esa incomodidad a sacar un número plausible inventado: la fórmula existe, el insumo no.",
  },
  {
    titulo: "La trazabilidad tiene fecha",
    texto:
      "El documento de fórmulas está verificado contra el código a 14 de noviembre de 2026 y el código sigue avanzando. Si una pantalla y la ficha no coinciden, vale lo que ejecuta el código hasta que el cambio se documente con el protocolo de mantenimiento.",
  },
  {
    titulo: "No sustituye al técnico responsable",
    texto:
      "El balanceado fino, el plan sanitario, la interpretación de una norma y la declaración fiscal siguen siendo trabajo de un zootecnista, un médico veterinario y un contador. La app ordena los datos para que esa conversación sea corta y verificable.",
  },
];

export const METODOLOGIA_ENLACES = [
  { href: "/glosario", label: "Glosario técnico", descripcion: "FCR, HD%, PEPS y compañía, con su ficha de cálculo." },
  { href: "/normativa", label: "Normativa aplicada", descripcion: "Contra qué resoluciones, normas y guías trabaja cada módulo." },
  { href: "/recursos/herramientas/punto-de-equilibrio", label: "Calculadora de punto de equilibrio", descripcion: "Aplica FIN-10 con tus propios números." },
  { href: "/recursos/herramientas/costo-por-huevo", label: "Calculadora de costo por huevo", descripcion: "Prorrateo de costos indirectos por calibre." },
  { href: "/open-source", label: "Código abierto", descripcion: "BioCorral es AGPLv3: puedes leer la función que ejecuta cada ficha." },
  { href: "/manual", label: "Manual de uso", descripcion: "Dónde se registra cada dato que alimenta las fórmulas." },
];
