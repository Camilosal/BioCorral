# Inventario de Características, Funcionalidades y Herramientas de `app_formacion` (Iwagé Conocimiento)

> **Compatibilidad de marca (2026-12-03):** BioCorral es el nombre editorial del producto; Iwagé sigue siendo el ecosistema matriz. Se conservan literales técnicos heredados (`IWAGRANJA_*`, `app_gallinero`, `el_gallinero*`, bases, caché, rutas y dominios como `gallinero.iwage.co` y `biocorral.iwage.co`). Este cambio documental no implica que DNS o servicios externos hayan migrado.

> **Alcance y trazabilidad:** Este inventario fue levantado directamente sobre el código fuente, esquemas Strapi, bibliotecas de dominio y bitácoras de despliegue vigentes en [`app_formacion`](../../../app_formacion), contrastado contra las necesidades detectadas en el [inventario de módulos de BioCorral](./inventario-modulos-formacion-app-biocorral.md).

---

## 1. Resumen Arquitectónico y Estado Actual de Despliegue

**Iwagé Conocimiento (`app_formacion`)** es un hub transversal de conocimiento, aprendizaje aplicado, evaluación por desempeño y transferencia al campo/taller para todo el ecosistema (incluyendo **BioCorral / `App_Gallinero`**, **Espacios Plus**, **Iwagé**, aliados y colectivos rurales).

### 1.1. Stack Técnico e Inventario Cuantitativo en Código

| Capa | Tecnología / Métrica verificada | Fuente verificada |
| :--- | :--- | :--- |
| **Frontend / BFF SSR** | **Astro `7.1.3`** (`@astrojs/node`), **React `19.0.0`**, **Tailwind CSS `4.3.3`**, Node `>= 26.0.0` | [`package.json`](../../../app_formacion/package.json) |
| **Superficie Web / API** | **32 páginas Astro SSR** y **69 endpoints API** bajo `src/pages/` | [`src/pages`](../../../app_formacion/src/pages) |
| **Núcleo de Lógica** | **86 archivos** en `src/lib/` (módulos puros `.mjs` con tipos `.d.mts` + adaptadores `.ts`) | [`src/lib`](../../../app_formacion/src/lib) |
| **CMS y Modelo de Datos** | **Strapi v5** + **PostgreSQL 16** con **25 Content Types** y **7 componentes de bloque de lección** | [`strapi/src`](../../../app_formacion/strapi/src) |
| **Estado / Caché / IA / Docs** | **Redis 7**, **Qdrant** (búsqueda vectorial RAG), **PDF-Lib `1.17.1`**, **QRCode `1.5.4`**, **KaTeX `0.16.21`**, **Nodemailer `10.6.0`** | [`package.json`](../../../app_formacion/package.json) |

### 1.2. Estado Real en Producción (Gate V3 Promovido el `2026-12-02`)

Según el acta de ejecución de [`PLAN-PROMOCION-PRODUCCION-V3.md`](../../../app_formacion/docs/kh-00/PLAN-PROMOCION-PRODUCCION-V3.md):
- **Núcleo V3 (`KH-08` + `KH-09`) activo en producción:** `formacion_strapi`, `formacion_web`, `reservas_strapi`, `reservas_web`, `reservas_payment_retry_worker` y la colección vectorial aislada **`kh09_prod_conocimiento`** en Qdrant están operativos y saludables (`43` recursos publicados en `formacion_strapi`; ofertas comerciales actualmente en estado `pausada` en Sandbox Wompi, `0` ventas/matrículas reales aún).
- **Puentes externos (`KH-08.3`) en espera de ventana propia:** el código de integración de `iwagranja_app` (`App_Gallinero`) y `espacios_plus` ya existe en `app_formacion`, pero `gallinero_web` y `espacios_plus_web` no fueron reconstruidos en ese pase de producción debido a migraciones/WIP propios pendientes de cierre.

---

## 2. Arquitectura Pedagógica y Modelo de Datos (25 Colecciones + 7 Bloques)

### 2.1. Principios Pedagógicos Codificados ([`README.md`](../../../app_formacion/docs/kh-ped-01/README.md) y [`kh-domain-core.mjs`](../../../app_formacion/src/lib/kh-domain-core.mjs))

La plataforma impone en código (no solo en documentación) un diseño instruccional de alto rigor:
- **8 Principios (`P1`–`P8`):** Action Mapping (problema operativo antes que teoría), diseño por los **5 Momentos de Necesidad** (`nuevo`, `mas`, `aplicar`, `cambiar`, `resolver`), **Entrenamiento Basado en Errores (EMT)**, **LTEM** (evaluación por capas reales Tiers 1–8 sin métricas de vanidad), **anti-neuromitos (anti-VAK/VARK)** y diseño phygital accesible desde móvil `360px` en español colombiano claro.
- **Taxonomía multi-formato (`RESOURCE_TYPES`, 11 tipos):** `curso`, `programa_ruta`, `microleccion`, `guia`, `protocolo`, `formato`, `plano`, `kit_tecnico`, `taller`, `evento`, `actividad`.
- **Contextos y Ayuda Inmediata:** **6 contextos de uso** (`campo`, `taller`, `hogar_espacio`, `oficina_gestion`, `aula_digital`, `visita_fisica`) y **7 modalidades de ayuda inmediata** (`ficha_visual`, `checklist_interactivo`, `microvideo_90s`, `guia_diagnostico`, `consulta_whatsapp`, `qr_estacion`, `no_aplica`).
- **Control de Acceso `N:1` Versionado:** separa la identidad unificada (`subject_key`), la compra (`oferta-comercial`), el derecho de acceso (`concesion-acceso` / `AccessGrant` con `version_scope` semver) y la ejecución académica (`matricula` + `edicion-cohorte`).

### 2.2. Las 25 Colecciones en Strapi ([`strapi/src/api`](../../../app_formacion/strapi/src/api))

1. **Catálogo y Estructura Curricular (10):** `recurso-conocimiento`, `version-recurso`, `activo-conocimiento` (archivos/entregables protegidos por versión), `relacion-recurso` (grafo DAG curricular), `programa`, `modulo`, `leccion`, `marca-origen`, `perfil-productor`, `registro-editorial` (auditoría inmutable).
2. **Comercio, Matrículas y Eventos (8):** `oferta-comercial`, `concesion-acceso`, `matricula`, `edicion-cohorte`, `licencia-institucional`, `estudiante`, `coleccion-usuario` (listas personales/favoritos), `evento-inbox` (idempotencia HMAC).
3. **Aprendizaje, Práctica, Transferencia y Certificación (7):** `progreso-leccion`, `entrega-practica`, `proyecto-usuario`, `hito-proyecto`, `evento-aprendizaje` (xAPI), `contribucion-comunidad`, `certificado`.

---

## 3. Catálogo de Funcionalidades y Herramientas por Área

### 3.1. Portal Público, Descubrimiento y Estaciones Phygitales QR

| Funcionalidad / Herramienta | Ruta / Archivo | Qué hace y qué permite |
| :--- | :--- | :--- |
| **Catálogo Facetado y Vitrinas** | [`explorar.astro`](../../../app_formacion/src/pages/explorar.astro), `/p/[slug]`, `/marca/[marca]`, [`categorias-marketplace.mjs`](../../../app_formacion/src/lib/categorias-marketplace.mjs) | 6 categorías temáticas (incluyendo `agroecologia-meliponicultura`), filtros por búsqueda libre, marca, tipo de recurso, modalidad, nivel de acceso, disponibilidad, momento de necesidad, contexto de uso y objetivo. |
| **Estaciones Físicas QR (`/r/[slug]` y `/go/[slug]`)** | [`r/[slug].astro`](../../../app_formacion/src/pages/r/%5Bslug%5D.astro), [`go/[slug].astro`](../../../app_formacion/src/pages/go/%5Bslug%5D.astro), [`kh-ecosistema-core.mjs`](../../../app_formacion/src/lib/kh-ecosistema-core.mjs) | Pensadas para imprimir en placas QR de galpón, compostera, botiquín o taller (`?ctx=qr&estacion=...`): muestran guía rápida pública sin login y bloquean activos `solo_grant` salvo que el usuario tenga concesión activa; registran traza xAPI por canal `qr_estacion`. |
| **API Pública de Guías Contextuales** | [`contextual-guides.ts`](../../../app_formacion/src/pages/api/public/contextual-guides.ts) | Expone `GET /api/public/contextual-guides` filtrable por `marca`, `contexto`, `slugs` y `limit` para incrustar microguías de `app_formacion` dentro de apps externas del ecosistema. |
| **Verificador Público de Credenciales** | `/verificar/[codigo]` + `GET /api/public/certificados/[codigo]/badge.json` | Permite a cualquier tercero (cliente, empleador, entidad sanitaria o financiador) validar autenticidad por código o QR y consumir la aserción Open Badges 3.0. |

### 3.2. Aula Digital y los 7 Bloques de Lección

El aula ([`aula/[programa]/[leccion].astro`](../../../app_formacion/src/pages/aula/%5Bprograma%5D/%5Bleccion%5D.astro)) y el validador [`bloques-builder-core.mjs`](../../../app_formacion/src/lib/bloques-builder-core.mjs) soportan **7 tipos de bloque componibles** por lección, además de previews gratuitos (`es_preview_gratis`):

1. **`leccion.texto-enriquecido`:** HTML sanitizado con soporte matemático **KaTeX** para fórmulas productivas o financieras.
2. **`leccion.video-externo`:** integración con `youtube`, `vimeo`, `bunny` y `cloudflare_stream`, duración en segundos y **transcripción textual** (accesibilidad rural / baja conectividad).
3. **`leccion.recurso-descargable`:** formatos `pdf`, `dxf`, `plantilla`, `guia`, `zip`, `otro`, almacenados en almacenamiento privado (`/app/private-files`) y servidos con ACL en `/api/assets/[assetKey]/download` y `/api/descargas/[leccionId]/[bloqueIndex]`.
4. **`leccion.checklist`:** listas de comprobación interactivas persistidas por lección.
5. **`leccion.quiz`:** preguntas de opción múltiple con puntaje mínimo aprobatorio configurable y **explicación formativa** por pregunta.
6. **`leccion.campo-10-pasos`:** componente nativo diseñado junto con la Ruta de Formación de **BioCorral**, con:
   - Metadatos de enrutamiento: `lesson_key`, `purposes_json`, `species_json`, `marca_contexto`.
   - Campos de seguridad y error: **`error_frecuente_emt`** y **`advertencia_seguridad`**.
   - Bloques 1–7 pedagógicos: pregunta de campo, beneficio, explicación en lenguaje claro, ejemplo por especie/etapa, checklist accionable, tarea práctica y enlace profundo (`block7_practice_module_href`) hacia el módulo operativo real en `app_gallinero` o `espacios_plus`.
   - Bloques 8–10: `block8_follow_up_insight_family` (**16 familias** soportadas: las 8 de BioCorral —`huevos`, `alimentacion`, `mortalidad`, `venta`, `gasto`, `sanidad`, `reproduccion`, `incubacion`— más 8 transversales —`taller_obra`, `acabados`, `mantenimiento`, `bioseguridad`, `campo_general`, `trazabilidad`, `energia_agua`, `cosecha`—), `block9_network_category` (**9 categorías** de red) y metadatos editoriales.
7. **`leccion.referencia-externa`:** enlaces contextualizados a fuentes `jardin_digital`, `bitacora_iwage`, `bitacora_espacios`, `guia_iwagranja` u `otro`.

Además, desde el aula el estudiante dispone de:
- **Entrega de evidencias prácticas (`/api/aula/entregas`):** adjuntos de hasta **10 MB** (`pdf`, `jpg/png/webp`, `docx`, `xlsx`, `txt`, `csv`, `zip`), texto o URL de práctica externa ([`entregas-core.mjs`](../../../app_formacion/src/lib/entregas-core.mjs)).
- **Revisión entre pares (`/api/aula/peer-review`):** coevaluación estructurada entre aprendices.

### 3.3. Laboratorio Aplicado V3 (`30/60/90 días`), LTEM y Portafolio Abierto

| Funcionalidad / Herramienta | Archivo(s) | Capacidad implementada |
| :--- | :--- | :--- |
| **Proyectos de Transferencia Real** | [`proyectos.astro`](../../../app_formacion/src/pages/mi-aprendizaje/proyectos.astro), [`kh-projects-core.mjs`](../../../app_formacion/src/lib/kh-projects-core.mjs) | Crea proyectos privados vinculados a un recurso y con **3 horizontes configurables de seguimiento**: `estandar_30_60_90` (30/60/90d), **`ciclo_biologico_15_45_90`** (15/45/90d, pensado para ciclos pecuarios/avícolas) y `obra_mobiliario_30_60_120`. |
| **Hitos y Clasificación de Transferencia** | [`kh-projects-core.mjs`](../../../app_formacion/src/lib/kh-projects-core.mjs) | Seguimiento de hitos (`hito-proyecto`), clasificación en `autonoma`, `asistida` o `no_transferida`, y documentación de impacto real (**Tier 8**). |
| **Tablero LTEM Anti-Vanidad** | [`proyectos.astro`](../../../app_formacion/src/pages/mi-aprendizaje/proyectos.astro) | Separa visual y métricamente Capa 1 Participación (Tiers 1–2, con advertencia explícita *"No valida competencia por sí sola"*), Capa 2 Comprensión (Quizzes), Capa 4 Desempeño (Rúbrica Tier 6), Capa 5 Transferencia y Capa 6 Impacto Tier 8. |
| **Recomendador Acotado École 42** | `buildNextStepRecommendations` en [`kh-projects-core.mjs`](../../../app_formacion/src/lib/kh-projects-core.mjs) | Propone **máximo 3 próximos pasos** al estudiante derivados del grafo `relacion-recurso` o del dominio de su proyecto, evitando saturación cognitiva. |
| **Portafolio Abierto con Consentimiento Revocable** | [`portafolio/index.astro`](../../../app_formacion/src/pages/portafolio/index.astro), [`kh-portfolio-core.mjs`](../../../app_formacion/src/lib/kh-portfolio-core.mjs) | Todas las entregas nacen privadas; solo si el autor da consentimiento revocable (`compartible_anonimizada` o `publicable_autorizada`, Ley 1581) se exhiben con su reflexión metacognitiva y error EMT resuelto. |

### 3.4. Evaluación por Rúbrica de 4 Niveles, Certificados PDF y Open Badges 3.0

- **Rúbrica 4 Niveles LTEM Tier 6 ([`kh-competencias-rubrica.mjs`](../../../app_formacion/src/lib/kh-competencias-rubrica.mjs)):** evalúa `1` (*Incipiente*), `2` (*Básico / Asistido*), `3` (*Sólido / Autónomo*), `4` (*Destacado / Transfiere*) en 4 dimensiones: `A_diagnostico`, `B_ejecucion`, `C_gestion_errores`, `D_documentacion`, con bloqueo automático si existe **`faltaSeguridadCritica`** y exigencia opcional de **reflexión metacognitiva**.
- **Elegibilidad y Conciliación Horaria D-06 ([`certificados-core.mjs`](../../../app_formacion/src/lib/certificados-core.mjs)):** verifica `%` de avance, asistencia presencial QR, práctica aprobada, umbral de rúbrica y que las horas certificadas declaradas coincidan (`<= 30` minutos de desfase) con los minutos digitales + práctica de campo verificables.
- **Certificado PDF con QR y Hash SHA-256 (`pdf-lib`):** emisión individual (`/api/operacion/certificados/emitir`) y masiva por lote (`/api/operacion/cursos/certificados-lote`), descarga en `/api/certificados/[codigo]/pdf`.
- **Open Badges 3.0 JSON-LD ([`kh-openbadges-core.mjs`](../../../app_formacion/src/lib/kh-openbadges-core.mjs)):** emite credenciales digitales verificables estándar `OB 3.0` solo cuando el certificado no está revocado y la ejecución Tier 6 alcanza nivel `>= 3`.

### 3.5. IA Soberana (RAG Qdrant), Telemetría IoT (`Home Assistant`) y Bus `xAPI`

| Capacidad | Endpoints / Módulos | Guardrails y Funcionalidad |
| :--- | :--- | :--- |
| **Tutor IA del Estudiante** | [`asistente.ts`](../../../app_formacion/src/pages/api/aula/asistente.ts), [`kh-rag-core.mjs`](../../../app_formacion/src/lib/kh-rag-core.mjs) | Dos modos: **`tutor_socratico`** (guía con preguntas sin resolver la entrega) y **`resistencia_calibrada`** (cuestiona supuestos del aprendiz para probar comprensión). **Aislamiento estricto por `AccessGrant` (`buildQdrantAccessFilter`)**: jamás recupera chunks de recursos que el estudiante no tenga autorizados. |
| **Copiloto de Cohorte para Instructores** | [`asistente-cohorte.ts`](../../../app_formacion/src/pages/api/operacion/asistente-cohorte.ts) | Modo **`copiloto_aumentacion`**: agrupa patrones de errores EMT repetidos en entregas de una cohorte y sugiere mediaciones al instructor con base en documentos de su marca (`autoGradingDisabled: true`, `nonResolutive: true`). |
| **Indexador RAG + Limpieza PII** | `/api/operacion/qdrant/indexar`, [`kh-rag-core.mjs`](../../../app_formacion/src/lib/kh-rag-core.mjs) | Vectoriza en Qdrant (`kh09_prod_conocimiento`) limpiando emails y teléfonos antes de indexar. |
| **Telemetría Home Assistant (Read-Only)** | [`kh-ha-core.mjs`](../../../app_formacion/src/lib/kh-ha-core.mjs), `/api/mi-aprendizaje/telemetria` | Conector **únicamente `GET`** con allowlist por prefijos (`sensor.iwage_*`, **`sensor.granja_*`**, `sensor.meliponario_*`, `sensor.compost_*`, `sensor.vivero_*`) y bloqueo de entidades personales (`person.*`, `device_tracker.*`) para dar lecturas agregadas al aula/tutor. |
| **Eventos `xAPI-ready`** | [`kh-xapi-core.mjs`](../../../app_formacion/src/lib/kh-xapi-core.mjs), `/api/mi-aprendizaje/eventos` | Registra **10 verbos** (`accessed`, `attempted`, `completed`, `diagnosed`, `logged_error`, `submitted_artifact`, `peer_reviewed`, `verified_field_check`, `transferred_followup`, `awarded_credential`) desde **6 canales** (incluyendo `iwagranja_app` y `qr_estacion`), sanitizando llaves PII. |

### 3.6. Studio Operativo, Herramientas de Autoría y Gobernanza Editorial (`/operacion/*`)

El panel administrativo ([`OperacionSidebar.astro`](../../../app_formacion/src/components/OperacionSidebar.astro)) entrega un estudio completo de producción de contenido y operación académica:
- **Autoría Rápida — Importador Markdown ([`curso-markdown-importer.mjs`](../../../app_formacion/src/lib/curso-markdown-importer.mjs) + `/api/operacion/cursos/importar-md`):** permite redactar un curso completo en un único archivo `.md` usando `## Módulo`, `### Lección (X min) [preview]`, `:::quiz`, `video:`, `referencia:`, checklists `- [ ]` y texto enriquecido, validando e importando toda la estructura en un clic.
- **Constructor Visual de Bloques y Ficha (`22` campos):** editor bloque a bloque, carga de archivos privados, vista previa en vivo antes de publicar y gestor del **Árbol Curricular DAG** (`part_of`, `requires`, `supersedes`, `complements`, etc., con prevención automática de ciclos).
- **Motor de Gobernanza y Compuerta Pedagógica ([`kh-governance-core.mjs`](../../../app_formacion/src/lib/kh-governance-core.mjs)):**
  - **9 roles diferenciados:** `superadmin`, `director_marca`, `autor_productor`, `coautor`, `revisor_tecnico`, `revisor_editorial`, `curador_catalogo`, `facilitador_mediador`, `auditor_lectura` con matriz de **17 capacidades** y bitácora inmutable `registro-editorial`.
  - **Compuerta Pedagógica Automatizada (8 criterios):** exige Action Mapping, clasificación de momento de necesidad, carga cognitiva (`<= 7` ítems por bloque), anticipación EMT, lenguaje claro móvil `360px`, seguridad/bioseguridad, verificación LTEM mínima y **bloqueo automático mediante regex (`VAK_FORBIDDEN_PATTERNS`)** contra neuromitos tipo VAK/VARK o estilos de aprendizaje.
  - **Evaluador `evaluateReleaseReadiness`:** bloquea publicación comercial o de vitrina si faltan prerrequisitos editoriales/técnicos.
- **Gestión de Cohortes, Asistencia y Eventos ([`kh-events-core.mjs`](../../../app_formacion/src/lib/kh-events-core.mjs)):** ediciones con cupo, agendas de sesiones, check-in presencial por QR (`MAT-`/`CON-`/`QR-`), exportación **`.ics`** (`/api/agenda/[codigo].ics`), gradebook unificado y sincronización bidireccional con `app_reservas`.

### 3.7. Red de Aliados, Licencias Institucionales y Comunidad (`90-9-1`)

- **Marcas Aliadas y Productores ([`kh-aliados-core.mjs`](../../../app_formacion/src/lib/kh-aliados-core.mjs)):** onboarding de expertos, colectivos, instituciones y maestros de campo (`curado` o `verificado_autonomo`), vinculados con `app_reservas` (`reservas_aliado_id`) e ingreso directo a Studio por SSO (`resolveAllyGovernanceAccess`).
- **Licencias Institucionales B2B / Gremiales ([`kh-licencias-core.mjs`](../../../app_formacion/src/lib/kh-licencias-core.mjs)):** emisión de convenios para entidades `educativa`, `sena_gremio`, `empresa` o `colectivo_rural` con control de `cupo_maximo`, fechas de vigencia, asignación nominal o mediante **códigos canjeables `INST-XXXX-XXXX-XXXX`** (almacenados con hash SHA-256).
- **Comunidad Constructiva `90-9-1` ([`kh-comunidad-core.mjs`](../../../app_formacion/src/lib/kh-comunidad-core.mjs)):** foro contextualizado por recurso (`pregunta`, `aporte`, `reporte_campo`, `respuesta`), roles (`aprendiz`, `peer_mentor`, `mediador`, `aliado`), convocatorias a colaboradores y moderación en `/operacion/comunidad`.

### 3.8. Puentes de Integración Ecosistema y SSO

| Contrato / Endpoint | Propósito | Estado con `App_Gallinero` |
| :--- | :--- | :--- |
| `GET /auth/sso` ([`sso.astro`](../../../app_formacion/src/pages/auth/sso.astro)) | Inicio de sesión firmado HMAC entre apps del ecosistema | Listo (`formacion-sso.ts` en `app_gallinero` ya firma SSO). |
| `POST /api/integrations/ecosistema/iwagranja-commitment` ([`iwagranja-commitment.ts`](../../../app_formacion/src/pages/api/integrations/ecosistema/iwagranja-commitment.ts)) | Acciones `status`, `accept`, `preview`, `share`, `revoke` ligando una finca (`iwagranjaFarmId`), actividades y compromiso de cohorte | Implementado en `app_formacion`; puente en `gallinero_web` pendiente de ventana de despliegue `KH-08.3`. |
| `POST /api/integrations/ecosistema/practice-event` ([`practice-event.ts`](../../../app_formacion/src/pages/api/integrations/ecosistema/practice-event.ts)) | Recibe hitos operativos reales desde `iwagranja_app` o `espacios_plus` (idempotente vía `eventos-inbox`), cierra `hito-proyecto` y adjunta evidencia en matrícula | Implementado en `app_formacion`; conectado a `formacion-practice-bridge.ts` en `app_gallinero`. |
| `seed-escuela-iwagranja-fase2.mjs` ([`seed-escuela-iwagranja-fase2.mjs`](../../../app_formacion/strapi/scripts/seed-escuela-iwagranja-fase2.mjs)) | Carga en Strapi el programa `escuela-operacion-iwagranja` (8 módulos/lecciones) + los 8 programas individuales `iwg-ruta-<ruta>` con bloques `campo-10-pasos`, `checklist` y `referencia-externa` | Script idempotente listo en `app_formacion/strapi/scripts/`. |

---

## 4. Cómo Usar `app_formacion` para Potenciar la Ruta de Formación de `App_Gallinero`

Mapeo directo entre los recursos ya disponibles en `app_formacion` y las **7 brechas** identificadas en el [inventario de BioCorral](./inventario-modulos-formacion-app-biocorral.md):

| Brecha detectada en `App_Gallinero` | Herramienta / Capacidad de `app_formacion` a utilizar | Cómo aplicarla concretamente |
| :--- | :--- | :--- |
| **1. Solo 8 microlecciones vs. 54 guías operativas** | **Importador Markdown** (`importar-md`) + **Árbol Curricular DAG** (`relacion-recurso`) + **11 `RESOURCE_TYPES`** | Redactar las lecciones faltantes (reproducción cunícola, incubación, peso/CV%, sacrificio/canal, cierre diario `ITH`/`NH3`, nómina rural, SIPSA/TRM) en Markdown estándar para ingesta rápida a Strapi, enlazando los `54` temas de `/guia/*` mediante `leccion.referencia-externa` (`fuente: guia_iwagranja`) y relaciones `requires`/`complements`. |
| **2. 24 fichas iniciales de manejo (`6 especies × 4 necesidades`) sin implementar** | **Taxonomía `momento_necesidad` + `contexto_uso: campo` + `modalidad_ayuda_inmediata: ficha_visual / checklist_interactivo` + `leccion.recurso-descargable`** | Publicarlas en `app_formacion` como recursos tipo `guia` / `protocolo` (sin saturar la UI móvil de la PWA operativa), accesibles vía `GET /api/public/contextual-guides` o desde tarjetas de alerta en `App_Gallinero`. |
| **3. Sin variantes por especie, etapa productiva ni rol (`operario` / `veterinario` / `gerente`)** | **`campo-10-pasos`** (`species_json`, `purposes_json`, `block4_species_stage_example`) + **Recomendador École 42** + **Proyectos (`ciclo_biologico_15_45_90`)** | Desdoblar lecciones clave por etapa (ej. levante vs. postura, lactancia vs. ceba) y rol operativo usando `relacion-recurso`, dejando que el Laboratorio muestre máximo `3` próximos pasos pertinentes al dominio de cada granja. |
| **4. 7 de 8 microlecciones con `reviewedBy` pendiente y mapeos provisionales** | **Gobernanza Editorial** (`revisor_tecnico`, `revisor_editorial`) + **Compuerta Pedagógica 8 criterios** + **`registro-editorial`** | Formalizar el flujo de revisión zootécnica/veterinaria dentro de `/operacion/gobernanza`, usando la validación automática EMT, seguridad/bioseguridad y anti-VAK antes de promover a `publicado`. |
| **5. Bloque 9 ("Mi Red") sin directorio conectado** | **Red de Aliados (`perfil-productor` + `marca-origen`) + Comunidad `90-9-1` + `booking` en `app_reservas`** | Registrar veterinarios, técnicos territoriales, proveedores y maestros avícolas/cunícolas como `perfil-productor` (`maestro_campo` / `experto`) e incluso integrarlos a asesorías agendables vía `app_reservas`. |
| **6. Flujo parcial de práctica en campo -> evidencia -> certificación** | **Webhook `practice-event` + `iwagranja-commitment` + Estaciones QR `/r/[slug]` + Telemetría `sensor.granja_*` / `sensor.compost_*`** | 1) Imprimir placas QR (`/r/[slug]?ctx=qr&estacion=galpon-1`) para galpones, bodega y compostera vinculadas a protocolos.<br>2) Cerrar y promover `KH-08.3` en `gallinero_web` para que el registro real de alimento, mortalidad, sanidad o compostaje en `App_Gallinero` dispare `practice-event` y marque automáticamente el `hito-proyecto` a 15/45/90 días.<br>3) Conectar sensores ambientales del galpón/compostera vía `HOME_ASSISTANT_*` (`GET` read-only) para enriquecer diagnósticos del tutor IA. |
| **7. Gating comercial, cohortes rurales y acreditación verificable** | **`licencia-institucional` + `AccessGrant` (`es_preview_gratis` + `version_scope`) + Rúbrica 4N + PDF/Open Badges 3.0 + Tutor RAG `tutor_socratico`** | Mantener gratuitas (`es_preview_gratis` / `L0`-`L2`) las fichas esenciales y bioseguridad; monetizar rutas especializadas (`L3`-`L5`), cohortes presenciales/híbridas y **convenios institucionales (`colectivo_rural`, `sena_gremio`, `empresa`)** mediante códigos `INST-*`, evaluando desempeño Tier 6 real (no clics) y otorgando certificados PDF + **Open Badges 3.0** + soporte de **Tutor RAG Socrático** sobre los estándares ICA/NTC 1240 indexados en `kh09_prod_conocimiento`. |
