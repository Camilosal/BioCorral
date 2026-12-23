// Inventario de las superficies abiertas de BioCorral para la página pública
// /open-source. Ninguna afirmación se sostiene a sí misma: cada una cita el
// archivo del repositorio que contiene el literal invocado, y los conteos se
// recalculan contra el código en tests/open-core.test.ts.

export interface Evidencia {
  archivo: string;
  texto: string;
}

export interface Afirmacion {
  titulo: string;
  texto: string;
  evidencia: Evidencia;
}

export const APERTURA_VERIFICADO = "23 de diciembre de 2026";

/** Capas del esquema abierto: qué cubre cada licencia y dónde está escrito. */
export interface CapaAbierta {
  capa: string;
  alcance: string;
  licencia: string;
  evidencia: Evidencia;
}

export const CAPAS_ABIERTAS: CapaAbierta[] = [
  {
    capa: "Código de la plataforma",
    alcance:
      "Aplicación web, modelo multi-especie, API, servidor MCP, exportaciones, migraciones y tareas programadas.",
    licencia: "GNU AGPLv3",
    evidencia: { archivo: "LICENSE", texto: "GNU AFFERO GENERAL PUBLIC LICENSE" },
  },
  {
    capa: "Estándar zootécnico y normativo",
    alcance:
      "Parámetros productivos de las seis especies, calibres de huevo, reglas de retiro sanitario, bienestar y compostaje.",
    licencia: "CC BY-SA 4.0",
    evidencia: {
      archivo: "COMMERCIAL-LICENSE.md",
      texto: "Creative Commons Atribución-CompartirIgual 4.0 Internacional (CC-BY-SA 4.0)",
    },
  },
  {
    capa: "Contribuciones que recibe el proyecto",
    alcance:
      "El código y las mejoras que se aceptan por Pull Request se distribuyen con la misma licencia del núcleo.",
    licencia: "GNU AGPLv3",
    evidencia: {
      archivo: "CONTRIBUTING.md",
      texto: "Todo código o mejora publicada en el repositorio público se distribuye bajo **GNU AGPLv3**",
    },
  },
  {
    capa: "Documentación de arquitectura y cálculo",
    alcance:
      "Metodología de cálculo, normativa aplicada y documentos de estrategia publicados junto al código.",
    licencia: "CC BY-SA 4.0",
    evidencia: { archivo: "docs/estrategia-open-core.md", texto: "conocimiento técnico abierto bajo **CC-BY-SA 4.0**" },
  },
];

/** Las dos vías legales de uso, tal como las define el documento de licencia. */
export const VIA_COMUNITARIA: Afirmacion[] = [
  {
    titulo: "Uso libre sin regalías",
    texto:
      "Puedes estudiar, ejecutar, adaptar y desplegar el sistema sin pago para uso individual en granja, docencia, validación técnica o investigación.",
    evidencia: {
      archivo: "COMMERCIAL-LICENSE.md",
      texto: "sin pago de regalías para uso individual en granja, docencia, validación técnica o investigación académica",
    },
  },
  {
    titulo: "Si lo ofreces por red, publicas lo derivado",
    texto:
      "La obligación de copyleft en red del Artículo 13 alcanza a quien use el software modificado para dar un servicio a terceros: la solución derivada se publica bajo la misma licencia.",
    evidencia: { archivo: "COMMERCIAL-LICENSE.md", texto: "Obligación de Copyleft en Red (Artículo 13 de GNU AGPLv3)" },
  },
  {
    titulo: "Los créditos de autoría se mantienen",
    texto:
      "Toda distribución o despliegue debe conservar visibles los créditos de autoría originaria y una copia íntegra de la licencia.",
    evidencia: { archivo: "COMMERCIAL-LICENSE.md", texto: "mantener visibles los créditos de autoría originaria" },
  },
];

export const VIA_COMERCIAL: Afirmacion[] = [
  {
    titulo: "Módulos institucionales multi-predio",
    texto:
      "Consolidación regional y monitoreo de cohortes de granjas para organizaciones que necesitan reportar a donantes.",
    evidencia: { archivo: "COMMERCIAL-LICENSE.md", texto: "Torre de Control Multi-Predio (M&E)" },
  },
  {
    titulo: "Omnicanal gestionado",
    texto: "Mensajería automatizada, alertas SMS/IVR y servicios de IA gestionados configurados llave en mano.",
    evidencia: { archivo: "COMMERCIAL-LICENSE.md", texto: "Integraciones Omnicanal Gestionadas" },
  },
  {
    titulo: "Despliegue con marca propia y nivel de servicio",
    texto:
      "Instalaciones dedicadas con marca institucional, acuerdo de nivel de servicio y garantía de actualización normativa.",
    evidencia: { archivo: "COMMERCIAL-LICENSE.md", texto: "Despliegues Soberanos White-Label y SLA" },
  },
  {
    titulo: "Implementación acompañada",
    texto: "Parametrización inicial, capacitación en campo y kits físicos de placas QR.",
    evidencia: { archivo: "COMMERCIAL-LICENSE.md", texto: "Implementación Llave en Mano en Granja" },
  },
];

/** Las tres formas de conectar software externo, cada una con su puerta verificable. */
export interface Puerta {
  id: string;
  nombre: string;
  ruta: string;
  protocolo: string;
  texto: string;
  evidencia: Evidencia;
}

export const PUERTAS_ABIERTAS: Puerta[] = [
  {
    id: "api-v1",
    nombre: "API v1 de integraciones y herramientas",
    ruta: "/api/v1/…",
    protocolo: "HTTPS + token con alcances",
    texto:
      "El manifiesto declara los endpoints, los alcances que exige cada uno y el mapeo contable, para que un ERP o un agente se conecte sin adivinar.",
    evidencia: { archivo: "src/app/api/v1/integrations/manifest/route.ts", texto: 'path: "/api/v1/integrations/manifest"' },
  },
  {
    id: "mcp",
    nombre: "Servidor MCP",
    ruta: "/api/mcp",
    protocolo: "JSON-RPC 2.0",
    texto:
      "Un cliente MCP (Claude u otro agente compatible) ve las mismas herramientas del asistente, con los mismos candados, el mismo aislamiento por granja y la misma auditoría que la API.",
    evidencia: {
      archivo: "src/app/llms.txt/route.ts",
      texto: "JSON-RPC 2.0: initialize, tools/list, tools/call",
    },
  },
  {
    id: "export",
    nombre: "Exportación y respaldo",
    ruta: "/api/export",
    protocolo: "JSON, CSV o XLSX con cursor",
    texto:
      "Los datasets analíticos se descargan de forma incremental; el respaldo cubre las tablas completas de la granja, incluidas las funciones agregadas después del conector.",
    evidencia: { archivo: "src/lib/export/datasets.ts", texto: "Todas las consultas corren dentro del contexto de granja (RLS por farm_id)" },
  },
];

/** Inventario del manifiesto v1. Cada ruta se verifica literal contra su archivo. */
export interface EndpointAbierto {
  grupo: "Integración" | "Datos propios" | "Agente";
  metodo: "GET" | "POST";
  ruta: string;
  alcance: string;
  descripcion: string;
  evidencia: Evidencia;
}

export const ENDPOINTS_ABIERTOS: EndpointAbierto[] = [
  {
    grupo: "Integración",
    metodo: "GET",
    ruta: "/api/v1/integrations/manifest",
    alcance: "ninguno",
    descripcion: "Endpoints disponibles, perfiles ERP y mapeo contable de la granja.",
    evidencia: { archivo: "src/app/api/v1/integrations/manifest/route.ts", texto: 'path: "/api/v1/integrations/manifest"' },
  },
  {
    grupo: "Integración",
    metodo: "GET",
    ruta: "/api/v1/integrations/transactions",
    alcance: "read:finance",
    descripcion: "Ventas, gastos e ingresos con cursor incremental; historial en línea de 180 días.",
    evidencia: { archivo: "src/app/api/v1/integrations/manifest/route.ts", texto: 'path: "/api/v1/integrations/transactions"' },
  },
  {
    grupo: "Integración",
    metodo: "GET",
    ruta: "/api/v1/integrations/inventory",
    alcance: "read:inventory",
    descripcion: "Catálogo y saldos actuales de alimentos e insumos.",
    evidencia: { archivo: "src/app/api/v1/integrations/manifest/route.ts", texto: 'path: "/api/v1/integrations/inventory"' },
  },
  {
    grupo: "Integración",
    metodo: "GET",
    ruta: "/api/v1/integrations/inventory/movements",
    alcance: "read:inventory",
    descripcion: "Entradas, compras, consumos y ajustes de inventario.",
    evidencia: { archivo: "src/app/api/v1/integrations/manifest/route.ts", texto: 'path: "/api/v1/integrations/inventory/movements"' },
  },
  {
    grupo: "Integración",
    metodo: "GET",
    ruta: "/api/v1/integrations/contacts",
    alcance: "read:contacts",
    descripcion: "Terceros: clientes, proveedores y plazos de crédito.",
    evidencia: { archivo: "src/app/api/v1/integrations/manifest/route.ts", texto: 'path: "/api/v1/integrations/contacts"' },
  },
  {
    grupo: "Integración",
    metodo: "GET",
    ruta: "/api/v1/integrations/cost-centers",
    alcance: "read:finance o read:production",
    descripcion: "Centros de costo por especie y ubicaciones productivas.",
    evidencia: { archivo: "src/app/api/v1/integrations/manifest/route.ts", texto: 'path: "/api/v1/integrations/cost-centers"' },
  },
  {
    grupo: "Datos propios",
    metodo: "GET",
    ruta: "/api/export?dataset={dataset}&format=json",
    alcance: "según dataset",
    descripcion: "Descarga incremental de los datasets analíticos del catálogo.",
    evidencia: { archivo: "src/app/api/v1/integrations/manifest/route.ts", texto: 'path: "/api/export?dataset={dataset}&format=json"' },
  },
  {
    grupo: "Datos propios",
    metodo: "GET",
    ruta: "/api/export?dataset=respaldo-completo&format=json",
    alcance: "read:backup",
    descripcion: "Respaldo completo de las tablas de la granja, sin paginación incremental.",
    evidencia: { archivo: "src/app/api/v1/integrations/manifest/route.ts", texto: "Respaldo completo JSON de las tablas de la granja" },
  },
  {
    grupo: "Datos propios",
    metodo: "GET",
    ruta: "/api/export?dataset=tabla:{tabla}&format=json",
    alcance: "read:backup",
    descripcion: "Consulta paginada por tabla, para sincronizar módulos presentes y futuros.",
    evidencia: { archivo: "src/app/api/v1/integrations/manifest/route.ts", texto: 'path: "/api/export?dataset=tabla:{table}&format=json"' },
  },
  {
    grupo: "Agente",
    metodo: "GET",
    ruta: "/api/v1/agent/tools",
    alcance: "agent:read o agent:write",
    descripcion: "Manifiesto de herramientas del asistente con sus esquemas, filtrado por alcances.",
    evidencia: { archivo: "src/app/api/v1/integrations/manifest/route.ts", texto: 'path: "/api/v1/agent/tools"' },
  },
  {
    grupo: "Agente",
    metodo: "POST",
    ruta: "/api/v1/agent/tools/{herramienta}",
    alcance: "agent:read o agent:write",
    descripcion: "Ejecuta una herramienta como el usuario delegante del token. Las sensibles devuelven una acción pendiente.",
    evidencia: { archivo: "src/app/api/v1/integrations/manifest/route.ts", texto: 'path: "/api/v1/agent/tools/{name}"' },
  },
  {
    grupo: "Agente",
    metodo: "POST",
    ruta: "/api/asistente/acciones/{actionId}/confirmar",
    alcance: "agent:write",
    descripcion: "Confirma y ejecuta la acción pendiente creada por un agente externo, con el mismo token.",
    evidencia: { archivo: "src/app/api/v1/integrations/manifest/route.ts", texto: 'path: "/api/asistente/acciones/{actionId}/confirmar"' },
  },
  {
    grupo: "Agente",
    metodo: "POST",
    ruta: "/api/asistente/acciones/{actionId}/cancelar",
    alcance: "agent:write",
    descripcion: "Cancela la acción pendiente sin ejecutarla.",
    evidencia: { archivo: "src/app/api/v1/integrations/manifest/route.ts", texto: 'path: "/api/asistente/acciones/{actionId}/cancelar"' },
  },
];

export interface Alcance {
  nombre: string;
  permite: string;
}

/** Los siete alcances que un token puede declarar; el literal se verifica en auth.ts. */
export const ALCANCES: Alcance[] = [
  { nombre: "read:finance", permite: "Ventas, gastos, ingresos y centros de costo." },
  { nombre: "read:inventory", permite: "Alimentos, insumos, saldos y movimientos." },
  { nombre: "read:contacts", permite: "Clientes, proveedores y condiciones de crédito." },
  { nombre: "read:production", permite: "Lotes, producción y centros de costo por especie." },
  { nombre: "read:backup", permite: "Respaldo completo y consulta por tabla." },
  { nombre: "agent:read", permite: "Consultar el inventario de herramientas y ejecutar las de lectura." },
  { nombre: "agent:write", permite: "Ejecutar escrituras y confirmar o cancelar acciones pendientes." },
];

export const REGLAS_DE_TOKEN: Afirmacion[] = [
  {
    titulo: "Un token nace sin permisos de escritura",
    texto:
      "Los alcances que se otorgan por defecto son de solo lectura; los del agente hay que pedirlos explícitamente al crear el token.",
    evidencia: { archivo: "src/lib/export/auth.ts", texto: "SOLO LECTURA: los alcances del agente nunca se otorgan por defecto." },
  },
  {
    titulo: "Quien puede escribir, caduca",
    texto:
      "Un token con alcance de escritura exige fecha de expiración y no puede superar los noventa días; se revoca desde la app cuando se quiera.",
    evidencia: { archivo: "src/lib/export/auth.ts", texto: "export const WRITE_SCOPE_MAX_DAYS = 90;" },
  },
  {
    titulo: "Toque de queda por token",
    texto:
      "Las llamadas externas comparten un límite de sesenta solicitudes por minuto por token, medido en el almacén de claves compartido.",
    evidencia: { archivo: "src/lib/agent/external-api.ts", texto: "export const EXTERNAL_RATE_LIMIT_PER_MINUTE = 60;" },
  },
  {
    titulo: "El agente actúa como un usuario, no como administrador",
    texto:
      "Cada llamada externa corre con una sesión efímera del usuario delegante del token, dentro del contexto de su granja: nunca con permisos de administrador.",
    evidencia: { archivo: "src/lib/agent/external-api.ts", texto: "nunca superusuario" },
  },
  {
    titulo: "Token inválido, revocado o vencido corta en seco",
    texto: "La solicitud devuelve 401 y no llega a leer ni una fila de la base de datos.",
    evidencia: { archivo: "src/lib/agent/external-api.ts", texto: "Token de integración inválido, expirado o revocado" },
  },
  {
    titulo: "Sin usuario delegante no hay escritura",
    texto:
      "Un token que no tenga un usuario vigente asignado queda bloqueado para acciones, aunque declare el alcance.",
    evidencia: { archivo: "src/lib/agent/external-api.ts", texto: "El token no tiene usuario delegante." },
  },
];

/** Escrituras que ningún canal puede automatizar. La lista se verifica contra delegation.ts. */
export const PISO_DURO = [
  {
    grupo: "Ventas",
    herramientas: ["registrar_venta_huevos", "registrar_venta_animales", "registrar_venta_carne", "registrar_venta_gallinaza"],
  },
  {
    grupo: "Dinero",
    herramientas: ["registrar_gasto", "registrar_ingreso", "registrar_pago_cuenta", "registrar_pago_personal", "registrar_prorrateo", "registrar_adquisicion"],
  },
  {
    grupo: "Animales y lugares",
    herramientas: ["gestionar_lugar", "trasladar_animales", "registrar_sacrificio_carne"],
  },
  {
    grupo: "Insumos y cierre",
    herramientas: ["ajustar_gallinaza", "gestionar_alimento", "registrar_cierre_diario"],
  },
] as const;

export const PISO_DURO_REGLAS: Afirmacion[] = [
  {
    titulo: "El piso duro es código, no configuración",
    texto:
      "Estas herramientas siempre piden confirmación humana, aunque el propietario deje la delegación en automático.",
    evidencia: { archivo: "src/lib/agent/delegation.ts", texto: "esas herramientas SIEMPRE requieren" },
  },
  {
    titulo: "Aplica por igual en todos los canales",
    texto:
      "La misma restricción corre en la app, en la voz, en Telegram, en la API v1 y en el servidor MCP: no existe un canal con privilegios.",
    evidencia: { archivo: "src/lib/agent/delegation.ts", texto: "en cualquier canal" },
  },
  {
    titulo: "La llamada no ejecuta: deja una acción pendiente",
    texto:
      "Una escritura sensible devuelve un identificador de acción que debe confirmarse o cancelarse con el mismo token; sola, no se ejecuta.",
    evidencia: { archivo: "src/lib/agent/mcp.ts", texto: "nunca se ejecuta sola." },
  },
  {
    titulo: "Todo queda auditado con su origen",
    texto:
      "Cada acción guarda el canal que la originó y el token o usuario que la pidió, incluidos los ejecutados por delegación automática.",
    evidencia: { archivo: "src/lib/agent/delegation.ts", texto: 'origin "delegated_auto"' },
  },
  {
    titulo: "El asistente comparte el ejecutor con la API",
    texto:
      "No hay dos motores: las herramientas del agente, la API v1 y el MCP usan el mismo ejecutor, con los mismos candados y la misma auditoría.",
    evidencia: { archivo: "src/lib/agent/mcp.ts", texto: "con los mismos candados, RBAC/RLS, piso duro," },
  },
];

export interface PasoAutoHospedaje {
  titulo: string;
  comando?: string;
  texto: string;
  evidencia: Evidencia;
}

export const PASOS_AUTOHOSPEDAJE: PasoAutoHospedaje[] = [
  {
    titulo: "Copiar el archivo de variables y llenarlo",
    comando: "cp .env.example .env.local",
    texto:
      "El repositorio publica un .env.example con las variables documentadas y valores de ejemplo; los secretos locales quedan fuera de Git.",
    evidencia: { archivo: "README.md", texto: "cp .env.example .env.local" },
  },
  {
    titulo: "Levantar la base y la app con Docker",
    comando: "docker compose up -d",
    texto:
      "PostgreSQL, el almacén de claves, la aplicación y las tareas programadas suben juntos; el perfil de migraciones aplica el esquema antes de la primera corrida si se prefiere explícito.",
    evidencia: { archivo: "docker-compose.yml", texto: "migrate:" },
  },
  {
    titulo: "O correr en desarrollo sin contenedores",
    comando: "npm run dev",
    texto: "La aplicación sube en local contra la base que declares en la variable de conexión.",
    evidencia: { archivo: "README.md", texto: "npm run dev" },
  },
];

export const SERVICIOS_AUTOHOSPEDAJE = [
  { servicio: "app", rol: "Aplicación Next.js (interfaz y API)." },
  { servicio: "db", rol: "PostgreSQL donde viven los datos de la granja." },
  { servicio: "valkey", rol: "Caché, límite de solicitud y colas cortas." },
  { servicio: "migrate", rol: "Aplica el esquema de base de datos y termina." },
  { servicio: "external-sources-scheduler", rol: "Trae las fuentes externas programadas." },
  { servicio: "integration-feed-retention-scheduler", rol: "Depura el historial de conectores." },
  { servicio: "farm-lifecycle-purge-scheduler", rol: "Purga datos según el ciclo de vida acordado." },
  { servicio: "agent-proactivo-scheduler", rol: "Prepara el informe diario del asistente." },
  { servicio: "subscription-expiry-scheduler", rol: "Cierra suscripciones vencidas." },
] as const;

export const LO_QUE_NO_SE_ABRE: Afirmacion[] = [
  {
    titulo: "Los datos de cada granja",
    texto:
      "El código es abierto; los registros de una granja no se publican ni se comparten entre granjas. Toda lectura corre aislada por identidad de granja.",
    evidencia: { archivo: "src/lib/export/datasets.ts", texto: "Todas las consultas corren dentro del contexto de granja (RLS por farm_id)" },
  },
  {
    titulo: "Los costos internos y el margen institucional",
    texto:
      "El archivo que describe esa política está en el repositorio, pero solo declara su forma: los números se inyectan por variable de entorno y, sin ellos, el cotizador institucional responde un error en lugar de inventar una cifra.",
    evidencia: {
      archivo: "src/lib/pricing/financial-policy.ts",
      texto: "const PRIVATE_POLICY_ENV = \"IWAGRANJA_PRICING_FINANCIAL_POLICY_JSON\";",
    },
  },
  {
    titulo: "Las llaves de los proveedores",
    texto:
      "Modelos de lenguaje, voz, visión, pasarela de pagos y correo se conectan con credenciales propias: el proyecto no presta sus llaves a quien se auto-hospeda.",
    evidencia: { archivo: ".env.example", texto: "ASSISTANT_AI_API_KEY=" },
  },
  {
    titulo: "Los módulos institucionales del plan empresarial",
    texto:
      "Torre de Control multi-predio, omnicanal gestionado y despliegues con marca propia se acuerdan por contrato, no por licencia abierta.",
    evidencia: { archivo: "COMMERCIAL-LICENSE.md", texto: "Módulos Institucionales Multi-Predio (Capa Enterprise)" },
  },
];

/** Diferencias conocidas que preferimos decir antes de que alguien las encuentre. */
export const PENDIENTES_DECLARADOS: Afirmacion[] = [
  {
    titulo: "La licencia de los datos está declarada, no etiquetada",
    texto:
      "CC BY-SA 4.0 aparece en los documentos de política del proyecto; todavía no figura como cabecera en cada archivo de parámetros, así que quien reutilice los datos debe remitirse a esos documentos.",
    evidencia: { archivo: "README.md", texto: "Capa 1 · Estándar Zootécnico y Normativo Abierto" },
  },
  {
    titulo: "Un cliente MCP todavía ve el nombre antiguo del producto",
    texto:
      "El título del servidor ya dice BioCorral, pero el identificador interno sigue siendo el nombre histórico: los clientes ya conectados lo usan para reconocer la fuente.",
    evidencia: { archivo: "src/lib/agent/mcp.ts", texto: 'name: "iwagranja",' },
  },
  {
    titulo: "Las versiones de política conservan el nombre histórico",
    texto:
      "Las tarifas y varios identificadores internos nacieron con el nombre anterior del proyecto y siguen ahí a propósito: nombran contratos y datos en producción, no marcas.",
    evidencia: { archivo: "src/lib/pricing/iwagranja-pricing-v2.3.2.json", texto: "iwagranja-v2.3.2-2026-11-20" },
  },
];

export interface EnlaceAbierto {
  href: string;
  label: string;
  descripcion: string;
}

export const ENLACES_ABIERTOS: EnlaceAbierto[] = [
  {
    href: "/guia/integraciones-erp-agentes",
    label: "Guía de integraciones ERP y agentes",
    descripcion: "Cómo crear el token, qué alcances pedir y cómo confirmar una acción pendiente.",
  },
  {
    href: "/metodologia",
    label: "Cómo calcula BioCorral",
    descripcion: "Las fichas de cálculo con su fórmula, su fuente y su límite.",
  },
  {
    href: "/normativa",
    label: "Normativa aplicada",
    descripcion: "ICA, INVIMA, DIAN y NTC con la verificación real de cada referencia.",
  },
  {
    href: "/transparencia",
    label: "Transparencia comercial",
    descripcion: "Tarifas por tramo, cómo se cobra de verdad y qué no publicamos.",
  },
  {
    href: "/contacto",
    label: "Contacto y acompañamiento",
    descripcion: "Para implementaciones acompañadas o licencia institucional.",
  },
];

export const REPOSITORIO = "https://github.com/Camilosal/BioCorral";
export const VERSION_API = "v1";
