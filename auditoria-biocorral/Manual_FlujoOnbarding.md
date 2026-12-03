**BIOCORRAL  ·  PRODUCTO, CAMPO Y ADOPCIÓN**

# **BioCorral Flujo Onbarding**

## *Manual maestro de adopción por valor, offline-first, objetivos personalizados, Escuela, Mi Red e IwaTags*

Cuenta segura → Preparación offline → Mis propósitos → Misión pertinente → MicroInsight → Aprender / Conectar → Repetir y medir progreso

Diseño estratégico, funcional, editorial y técnico para productores, técnicos de campo, agregadores y equipos de implementación.

**Especificación de producto · Versión 2.3 · 22 de noviembre de 2026**

| TESIS DE DISEÑOEl productor debe obtener valor antes de que la plataforma le exija esfuerzo; cada esfuerzo posterior debe devolver un beneficio reconocible. El aprendizaje se incorpora al trabajo cotidiano y no constituye una barrera de entrada. |
| :---- |

Aplicación: BioCorral (ecosistema Iwagé). Base documental: Manual Maestro v2.2; amplia con personalización por objetivos. Código consultado de forma estática: main, 22-11-2026, con soporte existente de autoconsumo y destinos de producción. Los perfiles de objetivos, su motor de reglas y las rutas S41–S51 son PROPUESTOS, no funcionalidades ya desplegadas.

Estado del documento: ESPECIFICACIÓN DE PRODUCTO v2.3. Integra la v2.2 completa (offline-first, wizard Día 1, MicroInsightCard, Escuela, Mi Red e IwaTags) y añade personalización declarativa y evolutiva por objetivos de cada productor, granja y proyecto agregador. No cambia permisos por suscripción ni sustituye las decisiones ya aprobadas.

# **Ficha de control y decisiones**

CONTROL DE CAMBIOS v2.3: se conserva todo el alcance v2.2; aparece una capa transversal «Mis propósitos» tras la preparación offline; misiones y cápsulas se priorizan por objetivos combinables; se conectan autoconsumo, comercialización y operaciones mixtas; se distinguen metas individuales y metas de proyectos/cohortes; nuevos recorridos R10–R15, pantallas S41–S51, contrato MOA, eventos y QA AC-89–AC-120; capítulo XIX y Anexo B para enlazar las historias de usuario reales cuando se suministre su catalogación.

| Atributo | Valor |
| :---- | :---- |
| Producto | BioCorral, plataforma de gestión rural multiespecie de Iwagé |
| Objeto | Activación offline; misiones Día 1 por valor; microcápsulas; Escuela; Mi Red; identificación física IwaTags y futuro IoT conectado. |
| Públicos | Productores, operarios, técnicos/extensionistas, coordinadores de cohortes y equipo de producto |
| Cobertura | 6 especies y 7 puertas; P2 identifica por QR/NFC/código; cuenta, PWA, wizard, guías, Gina, registros, MicroInsight, Escuela, Mi Red y sensores posteriores. |
| Dominio | Experiencia de producto; NO modifica tarifas, beneficios contratados ni permisos vigentes |
| Dependencias | Skill comercial de planes y suscripciones v2.4; políticas y reglas realmente activas en backend |
| Referencia técnica | Inspección adicional de main d319c8f (22-11-2026) para QR, escáner, placas y offline; NFC/IwaTags unificado: propuesta no ejecutada. |
| Aprobaciones pendientes | Persistencia offline Día 1; revisión técnica de cápsulas; derechos Escuela; catálogo Mi Red; soporte NFC por móvil; identidad/seguridad de IwaTags; política comercial del kit. |

## **Cómo leer este documento**

* EXISTENTE EN CÓDIGO: componente o función observada en la rama inspeccionada; su comportamiento en producción debe verificarse.  
* PROPUESTO: funcionalidad, copy, ruta, evento, diseño o política que aún requiere implementación o aprobación.  
* HIPÓTESIS: supuesto causal o objetivo cuantitativo sujeto a pruebas con productores.  
* REGLA DE SEGURIDAD: condición que debe respetarse aun antes de completar el diseño visual.  
* NO CONFIRMADO: nunca dar por hecho en el producto o en la comunicación pública.

| ORDEN DE PRECEDENCIA1\) Decisiones explícitas más recientes del proyecto; 2\) reglas comerciales y controles vigentes en la skill v2.4; 3\) comportamiento comprobado en el repositorio; 4\) documentos maestros históricos; 5\) propuestas de este manual. Los conflictos deben documentarse y no ocultarse. |
| :---- |

## **Mapa de lectura**

| Parte | Contenido |
| :---- | :---- |
| I–II. Estrategia y puertas | Principios, públicos, 7 puertas, secuencia tras seguridad offline, momentos |
| III–IV. Pantallas y recorridos | S00–S15 originales (con S14 y R2 actualizados a IwaTags), R1–R6 y pantallas S32–S40 propuestas |
| V–VI. Cápsulas y campo | Guías, microformación, kit e incentivos |
| VII–VIII. Protección y arquitectura | Offline/Gina, permisos, datos, estados, eventos, integraciones |
| IX–XI. Evaluación e implementación | Hipótesis, indicadores, releases, criterios, riesgos y fuentes |
| XII. Activación previa | Cuenta, instalación, descargas, test en modo avión, reanudación |
| XIII. Día 1 por valor | Misiones Predio, Animales y Bodega; entrega de cápsulas |
| XIV. Mi Red | Aliados, recursos, matching, privacidad, offline y pantallas |
| XV. Auditoría MicroInsightCard | 8 generadores existentes, 12 riesgos, contrato evolutivo y pruebas |
| XVI \+ Anexo. Validación | XVI. Validación v2.0 y Anexo; XVII. Escuela integrada; XVIII. IwaTags, pilotos y criterios AC-61–AC-88 |
| XVIII. IwaTags e IoT progresivo | NFC/QR/código, datos, seguridad, offline, pantallas, recorridos, kit, roadmap y pruebas de campo |
| XIX. Personalización por objetivos (v2.3) | Objetivos combinables y evolutivos; MOA; perfiles familiar/comercial/mixto; proyecto agregador; pantalla S41–S51; recorridos R10–R15; AC-89–AC-120. |

# **Resumen ejecutivo**

BioCorral debe ofrecer herramientas que las personas quieran seguir usando: primero activa una identidad y prepara el dispositivo para el trabajo offline; luego pregunta qué resultado quieren alcanzar —alimentar el hogar, vender, combinar destinos u otros propósitos— y propone microacciones pertinentes. Cada dato útil obtiene una respuesta verificable mediante MicroInsightCard; la Escuela, Mi Red y los IwaTags se descubren progresivamente. El perfil de objetivos se puede revisar sin perder la historia productiva. Una meta del agregador nunca reemplaza automáticamente el objetivo del productor.

El sistema inspeccionado ya cuenta con wizard Día 1, captura rápida, MicroInsightCard, QR/escáner contextual, Gina, PWA, almacenamiento local y sincronización. También registra datos de autoconsumo de huevos y destinos de sacrificio; estos son recursos existentes para una personalización inicial, no evidencia de que el motor de objetivos ya exista. Esta versión conserva las siete puertas y la capa IwaTags de v2.2 y especifica una capa de orquestación contextual sin aplicaciones separadas por perfil.

| DECISIÓN DE PRODUCTO CENTRALConservar el asistente de configuración inicial como herramienta posterior y opcional según tarea. Crear una capa de “Experiencias BioCorral” que orqueste recursos existentes sin duplicar motores de datos, planes, contenido ni IA. |
| :---- |

# **I. Estrategia y fundamentos del Flujo B**

## **1\. Problema de adopción y oportunidad**

Una cuenta y un curso no garantizan apropiación. En el contexto rural de conectividad intermitente, el problema comienza incluso antes de la motivación: las personas pueden perder trabajo si el flujo crea datos sin app preparada ni persistencia comprobada. Por eso el onboarding productivo solo inicia tras autenticación inicial online, instalación/acceso preparado y prueba offline; el valor se obtiene durante la configuración incremental, no al terminarla.

El kit físico reduce la abstracción: QR, guía plastificada o sensor visible pueden incentivar el comienzo, pero se entregan junto con una activación segura y una tarea concreta. No justifican una promesa de continuidad offline no probada. El valor permanece cuando el objeto físico mejora trabajo real y Mi Red conecta necesidades del productor con recursos verificables.

## **2\. Hipótesis causal**

| H-ADP-01 — INCENTIVOS TANGIBLES Y APROPIACIÓN TECNOLÓGICA La entrega de herramientas físicas de utilidad inmediata, conectadas a servicios digitales comprensibles y resilientes a la conectividad, aumenta la probabilidad de una primera activación útil frente al acceso al software más capacitación. La integración de guías, datos e IA podría aumentar uso recurrente y permanencia; estos efectos requieren medición comparativa. |
| :---- |

## **3\. Objetivos de producto y de programa**

| Dimensión | Objetivo |
| :---- | :---- |
| Productor | Recibir utilidad concreta en su primera visita y repetir una acción sin depender de un tercero |
| Técnico | Acompañar una primera acción real y no limitarse a impartir una capacitación extensa |
| Agregador | Distinguir beneficiarios inscritos de beneficiarios activados y con uso productivo |
| Negocio | Mejorar activación, percepción de valor, retención y aprendizaje del costo por usuario activo |
| Producto | Usar una arquitectura común de contexto, contenido, permisos y eventos para distintas puertas |

## **4\. Principios no negociables**

* Objetivos configurables sin encasillar: autoconsumo y comercialización son finalidades combinables; «mixto» es una composición de objetivos, no un tipo fijo de usuario. La prioridad puede cambiar; los derechos del plan siguen independientes.  
* Primero seguridad operativa y luego utilidad: identidad validada una vez con conexión, app preparada en el dispositivo, descarga selectiva y prueba de lectura/escritura offline antes de capturar datos productivos.  
* Preguntar lo mínimo para la tarea y el objetivo: un propósito inicial combinable y una prioridad opcional, seguidos de una decisión o dato por microacción; cada pregunta debe traducirse en utilidad observable. Permitir «Prefiero decidir después» y «No sé» cuando sea seguro; nunca bloquear la operación por no fijar una meta cuantitativa.  
* Configuración progresiva por valor: aprovechar los tres bloques del wizard Día 1 y convertir cada dato de predio, animales y bodega en una ficha, cálculo, guía o capacidad habilitada.  
* Una microacción, una cápsula verificable: diferenciar dato confirmado, estimación, advertencia e información educativa; nunca atribuir beneficios no calculados o cambios externos no verificados.  
* Aprendizaje progresivo: pista de uso → cápsula breve → microlección aplicada opcional → ruta de la Escuela según plan → práctica de campo; nunca hacer obligatorio un curso para completar una operación.  
* Offline-first comprobable: instalación no equivale a disponibilidad offline; verificar cachés, IndexedDB, identidad local, cola y lectura de datos. Guardado local no equivale a respaldo remoto.  
* Libre de presión: sin puntos engañosos, urgencias artificiales ni notificaciones reiterativas.  
* Seguridad: observaciones no sustituyen veterinaria; los QR no conceden acceso privado; los datos se aíslan por granja.  
* Descubrimiento público sin capturas productivas: fichas públicas de aliados y explicaciones pueden consultarse sin cuenta, pero el onboarding operativo exige identidad inicial y preparación local; los planes se aplican según política vigente.

AMPLIACIÓN v2.3 · Diferenciar rol (productor, técnico, agregador), contexto de uso (dispositivo, especie, territorio) y finalidad declarada (hogar, ingresos, aprendizaje y otras). No inferir la finalidad a partir del plan, del tamaño de la granja ni del acto de vender ocasionalmente.

## **5\. Personas, trabajos y contextos de uso**

| Perfil | Necesidad al llegar | Fricción probable | Primer valor idóneo |
| :---- | :---- | :---- | :---- |
| Productor nuevo, Android compartido | ¿Qué revisar hoy? | Pocos datos, poco tiempo, señal irregular | Ficha de cuidados con 3 acciones |
| Productora con gallinas en postura | Registrar recolección o consumo | No quiere configurar todo el sistema | Registro rápido y cálculo contextual |
| Operario de campo | Actuar frente al galpón correcto | Manos ocupadas, guantes, sol | Placa QR \+ acción preseleccionada |
| Productor sin internet continuo | Conservar registros y guías | Falla de señal | Guía descargada y cola offline |
| Técnico/extensionista | Mostrar utilidad en visita breve | Fatiga de capacitaciones | Una actividad ejecutada en presencia del productor |
| Coordinador institucional | Saber quién usa realmente | Indicadores de cobertura sin valor | Activación y repetición verificables |

## **6\. Modelo de valor: del objetivo a la apropiación**

AMPLIACIÓN v2.1 · La unidad básica del descubrimiento no es un módulo ni un curso, sino una NECESIDAD productiva. Desde ella se recorre la cadena: tarea → capacidad del módulo → cápsula de resultado → microlección pertinente → práctica de campo → recurso/aliado cuando aporta valor. Estas conexiones están especificadas en las matrices del capítulo XVII.

| Etapa | Pregunta del productor | Señal de éxito |
| :---- | :---- | :---- |
| Beneficio inmediato | ¿Esto me sirve hoy? | Recibe orientación, cálculo, lectura o acceso útil |
| Curiosidad | ¿Qué más puedo hacer? | Explora una segunda acción, de forma voluntaria |
| Primera interacción | ¿Puedo hacerlo yo? | Completa una tarea con 0–3 entradas esenciales |
| Aprendizaje integrado | ¿Cómo mejoro esto? | Consulta una microguía contextual |
| Mayor beneficio | ¿Qué gano si vuelvo? | Ve historial, tendencia, ahorro, aviso o decisión documentada |

AMPLIACIÓN v2.3 · «Mis propósitos» es una capa de orientación tras la activación, no una octava puerta ni un requisito para consultar una guía o usar QR, NFC o código. Todas las puertas se personalizan cuando existe un objetivo autorizado.

# **II. Puertas, momentos y secuencia universal**

## **7\. Siete puertas de entrada, precedidas por activación offline segura**

DECISIÓN v2.2: IwaTags no crea una octava puerta ni sustituye QR. La puerta P2 evoluciona a «Identificación física»: QR \+ NFC \+ código legible con un único resolver y las mismas acciones autorizadas. La Escuela no constituye una puerta aislada, sino una capa formativa opcional; Mi Red sí conserva su puerta P7 y la conexión contextual con las demás. Los sensores de P6 son evolución de medición automática, no condición de la primera adopción.

| ID / puerta | Disparador | Primer valor tras activación offline | Continuidad y Mi Red |
| :---- | :---- | :---- | :---- |
| P1 Cuidados | ¿Qué debo revisar hoy? | Guía local por especie/etapa y revisión breve | Guardar observación; Gina online; técnicos aliados |
| P2 Identificación física IwaTags | Tag NFC, QR impreso o código visible en área/lote/equipo | Abrir la misma ficha o tarea local desde la PWA preparada | Captura contextual → MicroInsight → Escuela o Mi Red según necesidad y plan |
| P3 Gina | Pregunta contextual | Consulta generativa cuando hay conexión; guías descargadas sin señal | Vincular fuente y acción, nunca prometer IA offline sin modelo local |
| P4 Cálculo rápido | ¿Cuánto alimento me alcanza? | Cálculo local con datos conocidos y estimación señalada | Guardar escenario; buscar proveedores o financiación |
| P5 Registro rápido | Recolecté, alimenté, gasté, vendí | Registro en dispositivo y micro-reporte contextual | Hábito pertinente y oportunidad comercial |
| P6 Sensores / IoT conectado (futuro) | Existe medición ambiental con hardware compatible | Lectura física o dato con fecha y procedencia, tras validación del dispositivo | Historial, análisis y acciones del mismo objeto físico; no requerido para IwaTags |
| P7 Mi Red | Necesito insumo, trabajo, formación, apoyo o comprador | Directorio/región descargados o ficha pública de descubrimiento | Guardar necesidad, contactar con consentimiento y registrar resultado |

Capa transversal: identidad, instalación PWA/acceso seguro, diagnóstico offline, accesibilidad, progresión Día 1, guardado local por granja, sincronización, cápsulas veraces, fuentes y métricas de apropiación.

## **8\. Contextos de acceso y derechos**

| Estado de persona | Puede recibir | Requisito antes de escribir datos privados |
| :---- | :---- | :---- |
| Visitante público | Landing, descripción de valor y fichas públicas mínimas de aliados/oportunidades | Debe crear/iniciar sesión, instalar/preparar la app y confirmar almacenamiento local antes del onboarding productivo |
| Cuenta Gratis | Herramientas básicas, cápsulas, guías y formación introductoria autoguiada según plan; sin obligación de comprar para recibir alertas esenciales. | Activación offline inicial y permisos de su granja |
| Productor pagado | Módulos, Gina, Escuela ampliada, acompañamiento y kit según contrato vigente; microlecciones descargables elegibles. | Preparación offline, roles y límites contractuales |
| Beneficiario institucional | Acceso aprovisionado, recursos por su territorio | Activar identidad propia, no compartir credenciales ni perder autonomía |
| Técnico autorizado | Acompañamiento, verificación de instalación y apoyo contextual | Solo modificar con autorización y permisos explícitos; no apropiarse de la cuenta |

| ATENCIÓN COMERCIAL El documento no crea un nuevo plan. La capa pública gratuita no modifica Gina: según la política actual, el plan Gratis tiene 10 consultas/usuario/mes (con sublímites de audio y adjuntos); el pagado 100\. El hardware IoT sigue siendo experimental y no está incluido automáticamente. Los kits QR del Productor dependen de la vigencia elegible. |
| :---- |

## **9\. Secuencia universal en once decisiones**

## **01\. Activación identificada**

| Actor | Acción / regla |
| :---- | :---- |
| Productor | Se registra o inicia sesión una vez mientras tiene señal. |
| BioCorral | Valida identidad y crea contexto de granja; el visitante puede explorar fichas públicas sin escritura. |
| Beneficio observable | Su espacio y derechos quedan asociados a su identidad. |
| Bifurcación | Si no hay señal, explicar activación requerida; no fingir alta offline. |

## **02\. Instalación y preparación offline**

| Actor | Acción / regla |
| :---- | :---- |
| Productor | Instala o añade a inicio, acepta descarga selectiva y prueba modo avión. |
| BioCorral | Descarga shell, datos iniciales/guías y verifica lectura y escritura en IndexedDB, cola y claves por cuenta. |
| Beneficio observable | Puede continuar tareas críticas sin señal. |
| Bifurcación | Si falla, mostrar reparación y no autorizar captura productiva como segura. |

## **03\. Declarar propósito opcional y elegir necesidad o primera misión**

| Actor | Acción / regla |
| :---- | :---- |
| Productor | Puede indicar uno o varios propósitos (p. ej., autoconsumo y venta), priorizar uno u omitirlo y elegir la primera necesidad o misión del wizard Día 1\. |
| BioCorral | Propone una tarea pequeña ligada al objetivo prioritario declarado y a datos existentes; si no hay objetivo, presenta una ruta neutral por necesidad. |
| Beneficio observable | Sabe exactamente qué resolver y para qué. |
| Bifurcación | Omitir preguntas no esenciales; el objetivo no desbloquea funciones ni obliga a definir porcentajes o metas cuantitativas. |

## **04\. Microacción contextual**

| Actor | Acción / regla |
| :---- | :---- |
| Productor | Registra un dato de predio, animales, área o bodega; o completa un cuidado. |
| BioCorral | Persiste borrador por paso en dispositivo antes de mostrar confirmación; no exige historial pasado. |
| Beneficio observable | Construye su granja y realiza trabajo real. |
| Bifurcación | Puede suspender y retomar; no pierde contexto. |

## **05\. Estado de guardado inequívoco**

| Actor | Acción / regla |
| :---- | :---- |
| Productor | Ve estado: borrador local, pendiente, sincronizando, confirmado o conflicto. |
| BioCorral | No confunde dato persistido localmente con sincronizado; presenta recuperación. |
| Beneficio observable | Confianza y continuidad. |
| Bifurcación | No borrar datos pendientes al cerrar sesión o cambiar cuenta sin protección. |

## **06\. MicroInsight verificable**

| Actor | Acción / regla |
| :---- | :---- |
| Productor | Entiende qué cambió con lo que aportó. |
| BioCorral | Reutiliza MicroInsightCard cuando es adecuado y ofrece versión compacta para onboarding. |
| Beneficio observable | Cálculo, orientación o ficha a partir de datos reales. |
| Bifurcación | Si falta base, etiquetar estimación o explicar que no puede calcularse. |

## **07\. Puente a siguiente acción o Mi Red**

| Actor | Acción / regla |
| :---- | :---- |
| Productor | Elige seguir construyendo, resolver otra necesidad o explorar apoyo. |
| BioCorral | Sugiere máximo una acción principal y una secundaria; la oportunidad depende de intención/contexto autorizado. |
| Beneficio observable | Percibe continuidad y ayuda sin presión. |
| Bifurcación | No lanzar contacto ni enviar datos a terceros automáticamente. |

## **08\. Configuración en capas**

| Actor | Acción / regla |
| :---- | :---- |
| Productor | Completa paso siguiente solo cuando tenga sentido. |
| BioCorral | Integra el wizard de Predio/Escala, Animales/Áreas y Bodega; cada paso genera resultado parcial. |
| Beneficio observable | Sistema productivo utilizable antes de completar todo. |
| Bifurcación | Si requiere conexión para creación definitiva, conservar borrador local y esperar sync. |

## **09\. Consolidación y sincronización**

| Actor | Acción / regla |
| :---- | :---- |
| Productor | Recupera señal y consulta pendientes. |
| BioCorral | Sincroniza con idempotencia, resuelve dependencias local→servidor y valida permisos. |
| Beneficio observable | La granja en nube coincide con los datos del campo. |
| Bifurcación | Si hay conflicto, no sobrescribe silenciosamente. |

## **10\. Retorno con contexto**

| Actor | Acción / regla |
| :---- | :---- |
| Productor | Regresa por rutina relevante, QR o necesidad, sin reinstalar siempre. |
| BioCorral | Recuerda última tarea, especie/área, recursos descargados y estado de sync. |
| Beneficio observable | Menos pasos y mayor apropiación. |
| Bifurcación | No imponer rachas diarias universales. |

## **11\. Uso autónomo y aprendizaje**

| Actor | Acción / regla |
| :---- | :---- |
| Productor | Usa cápsulas, guías, técnicos y aliados cuando lo necesita. |
| BioCorral | Mide acciones útiles, retención, sincronización y enlaces a oportunidades. |
| Beneficio observable | Decisiones productivas más informadas. |
| Bifurcación | No confundir actividad en pantalla con impacto productivo. |

## **10\. Momentos del servicio — antes, durante y después**

| Momento | Activador | Acción equipo/app | Resultado esperado |
| :---- | :---- | :---- | :---- |
| Descubrimiento público | Aliado, técnico, QR informativo, landing | Presentar utilidad y fichas públicas sin datos privados | Interés sin riesgo de perder datos productivos |
| Activación en punto con señal | Primera visita / jornada asistida | Crear cuenta, código recuperación, instalar PWA o acceso y validar dispositivo | Identidad bajo control del productor |
| Prepara sin señal | Antes de pasar al corral | Cachear shell, guías/especies y verificar escritura/lectura, reconexión y espacio | Dispositivo listo o reparación clara |
| Primer dato útil | Predio/animales/bodega según necesidad | Microacción con borrador local y cápsula | Primera utilidad operativa |
| Kit en mano | Entrega física | Instalar QR y realizar tarea real autorizada | Objeto tangible relacionado a uso |
| Necesidad de apoyo | Se agota alimento, busca vender o capacitarse | Mostrar Mi Red relevante, última actualización y opción guardar | Conexión con recurso pertinente |
| Vuelve la señal | Ventana conectada | Sync idempotente, confirmaciones y actualización de recursos | Datos respaldados en servidor |
| Semanas 1–4 | Rutina real por especie | Recomendar una siguiente acción relevante; medir uso autónomo | Repetición voluntaria y aprendizaje |

# **III. Inventario detallado de pantallas y microcopy**

El código de pantalla identifica una responsabilidad UX, no obliga a crear una ruta independiente. En móvil, usar una sola columna, objetivos táctiles de 44–48 px o mayores, textos cortos, alto contraste y lectura viable a la intemperie.

## **S00 · Entrada pública por valor**

| Campo | Especificación |
| :---- | :---- |
| Objetivo | Descubrimiento y acceso a registro/login; ninguna captura privada antes de seguridad offline. |
| Disparador/entrada | Landing / enlace QR / campaña / guía |
| Acción visible del usuario | Explorar recursos públicos o elegir “Activar mi granja”. |
| Respuesta de BioCorral | Mostrar la propuesta, información pública y CTA a activación con conexión. |
| Microcopy principal | Organiza tu granja y úsala también cuando no tengas señal. Primero preparemos tu teléfono. |
| Sin conexión | Una primera visita sin precarga no está garantizada. No ofrecer escritura privada. |
| Salida y próximo paso | Selección de puerta |

## **S01 · Selector de especies**

| Campo | Especificación |
| :---- | :---- |
| Objetivo | Seleccionar contexto de especies dentro de la primera microacción después de readiness offline. |
| Disparador/entrada | Wizard Día 1 / cuidados, con sesión inicial y app preparada. |
| Acción visible del usuario | Elegir gallinas, pollos, codornices, patos, conejos o cuyes |
| Respuesta de BioCorral | Guardar selección/borrador local y mostrar recomendaciones pertinentes. |
| Microcopy principal | ¿Qué animales cuidas hoy? Con una elección ya podemos ayudarte. |
| Sin conexión | Seleccionar y conservar en borrador de la cuenta local. |
| Salida y próximo paso | S02 |

## **S02 · Selector de necesidad**

| Campo | Especificación |
| :---- | :---- |
| Objetivo | Traducir módulos a problemas cotidianos |
| Disparador/entrada | S01 o QR contextual |
| Acción visible del usuario | Elegir agua, alimentación, alojamiento, salud u otro tema disponible |
| Respuesta de BioCorral | Mostrar etapa opcional, con aclaración si afecta seguridad |
| Microcopy principal | ¿Qué quieres revisar hoy? |
| Sin conexión | Precache |
| Salida y próximo paso | S03 |

## **S03 · Guía breve de cuidados**

| Campo | Especificación |
| :---- | :---- |
| Objetivo | Entregar valor antes de pedir cuenta |
| Disparador/entrada | S02 / recomendación de Gina / QR |
| Acción visible del usuario | Leer 3 comprobaciones y señal de alerta |
| Respuesta de BioCorral | Presentar guía técnica revisada, versión y límite de aplicación |
| Microcopy principal | Tres cosas que puedes revisar hoy |
| Sin conexión | Guía disponible si descargada |
| Salida y próximo paso | S04 |

## **S04 · Lista de comprobación**

| Campo | Especificación |
| :---- | :---- |
| Objetivo | Convertir lectura en acción visible |
| Disparador/entrada | S03 |
| Acción visible del usuario | Marcar solo lo efectivamente comprobado |
| Respuesta de BioCorral | Progresión local y confirmación sin simular una intervención |
| Microcopy principal | Marca lo que ya revisaste. Puedes continuar luego. |
| Sin conexión | Checks efímeros/locales |
| Salida y próximo paso | S05 |

## **S05 · Resultado y próxima acción**

| Campo | Especificación |
| :---- | :---- |
| Objetivo | Mostrar recompensa útil y bifurcar |
| Disparador/entrada | S04 / captura rápida |
| Acción visible del usuario | Leer resumen; elegir guardar, Gina o profundizar |
| Respuesta de BioCorral | Cápsula compacta o MicroInsightCard, estado de guardado explícito y CTA útil. |
| Microcopy principal | Esto te aportó el dato que acabas de registrar. ¿Continuamos o lo dejamos aquí? |
| Sin conexión | Diferenciar confirmado local, pendiente de envío y sincronizado. |
| Salida y próximo paso | S06 / otra guía |

## **S06 · Guardar sin perder contexto**

| Campo | Especificación |
| :---- | :---- |
| Objetivo | Guardar y reanudar los avances dentro de la sesión/granja ya activada. |
| Disparador/entrada | Microacción del wizard o revisión útil; sesión inicial previamente validada. |
| Acción visible del usuario | Confirmar el dato, pausar o seguir; no requiere volver a registrarse. |
| Respuesta de BioCorral | Borrador versionado por granja/dispositivo, cola idempotente y recuperación. |
| Microcopy principal | Guardado en este teléfono. Aún falta sincronizarlo. |
| Sin conexión | Disponible tras preparación y prueba offline; nunca afirmar respaldo cloud. |
| Salida y próximo paso | S07 / cápsula / Mi Red |

## **S07 · Vinculación incremental**

| Campo | Especificación |
| :---- | :---- |
| Objetivo | Asociar revisión al predio, área o lote existente |
| Disparador/entrada | Microacción confirmada localmente o entidad ya existente. |
| Acción visible del usuario | Seleccionar ubicación, lote o “lo haré después” |
| Respuesta de BioCorral | Reutilizar dato del wizard, mantener IDs temporales y resolver relaciones tras sync. |
| Microcopy principal | ¿Dónde hiciste esta revisión? |
| Sin conexión | La vinculación queda pendiente de consolidación en servidor. |
| Salida y próximo paso | S08 |

## **S08 · Ficha contextual del área**

| Campo | Especificación |
| :---- | :---- |
| Objetivo | Unificar QR, cuidados, registros y Gina |
| Disparador/entrada | Escaneo autorizado / selección de área |
| Acción visible del usuario | Consultar ficha o tarea de su área |
| Respuesta de BioCorral | Mostrar acciones por especie, etapa, rol y disponibilidad |
| Microcopy principal | Estás en Área de postura. ¿Qué necesitas hacer? |
| Sin conexión | Ficha cacheada cuando exista permiso |
| Salida y próximo paso | Captura / Gina / guía |

## **S09 · Captura rápida**

| Campo | Especificación |
| :---- | :---- |
| Objetivo | Registrar en pocos pasos |
| Disparador/entrada | Inicio / QR / ficha / Gina |
| Acción visible del usuario | Registrar huevos, alimento, mortalidad, venta o gasto |
| Respuesta de BioCorral | Usar modal y validaciones del dominio; cola offline si aplica |
| Microcopy principal | Registra lo que hiciste hoy. |
| Sin conexión | Outbox con indicador claro |
| Salida y próximo paso | S10 |

## **S10 · Microcápsula de valor**

| Campo | Especificación |
| :---- | :---- |
| Objetivo | Mostrar beneficio probado de la tarea, señalando cálculo real/estimado y guardado local/cloud. |
| Disparador/entrada | S09 guardado / revisión útil |
| Acción visible del usuario | Leer cálculo o recomendación y elegir siguiente acción |
| Respuesta de BioCorral | Reutilizar tipo MicroInsightPayload para capturas confirmadas y nueva variante compacta para pasos del onboarding. |
| Microcopy principal | Esto cambió con tu registro. ¿Quieres continuar o consultar apoyo? |
| Sin conexión | Generación determinista local cuando haya insumos; sin Gina generativa. |
| Salida y próximo paso | Historial / nueva acción |

## **S11 · Gina contextual**

| Campo | Especificación |
| :---- | :---- |
| Objetivo | Responder una pregunta puntual y orientar acción |
| Disparador/entrada | Guía / ficha / botón / voz |
| Acción visible del usuario | Formular pregunta o aceptar sugerencia |
| Respuesta de BioCorral | Pasar contexto autorizado y fuentes; descontar cuota según plan |
| Microcopy principal | ¿Quieres preguntarme algo sobre esta situación? |
| Sin conexión | Gina generativa no disponible sin internet |
| Salida y próximo paso | Guía / acción con confirmación |

## **S12 · Mi primer historial**

| Campo | Especificación |
| :---- | :---- |
| Objetivo | Hacer visible el valor acumulativo |
| Disparador/entrada | Segunda acción o registro guardado |
| Acción visible del usuario | Comparar hoy/semana o revisar lista |
| Respuesta de BioCorral | Mostrar evolución y transparencia sobre completitud de datos |
| Microcopy principal | Mira lo que ya sabes de tu granja. |
| Sin conexión | Última copia si está disponible |
| Salida y próximo paso | Retorno / pregunta relacionada |

## **S13 · Estado offline**

| Campo | Especificación |
| :---- | :---- |
| Objetivo | Seguridad de datos desde la activación y durante todas las operaciones. |
| Disparador/entrada | Primer inicio, descarga, prueba offline o cambio de red. |
| Acción visible del usuario | Instalar, descargar, comprobar, consultar pendientes y reintentar. |
| Respuesta de BioCorral | Diagnóstico de readiness (shell, catálogo, lectura/escritura local), errores recuperables y estado de sync. |
| Microcopy principal | Listo para trabajar sin señal / Guardado aquí, pendiente de respaldo (según estado real). |
| Sin conexión | El estado local es fuente de verdad de pendientes; nunca mostrar “respaldado” antes del ACK servidor. |
| Salida y próximo paso | Continuar tarea |

## **S14 · Activación de IwaTag (QR / NFC / código)**

| Campo | Especificación |
| :---- | :---- |
| Objetivo | Activar y asociar un identificador físico híbrido sin exponer datos privados; una identidad lógica para QR, NFC y código. |
| Disparador/entrada | Entrega de kit, primera lectura, configuración de área o reemplazo de etiqueta. |
| Acción visible del usuario | Escanear QR dentro de PWA, tocar NFC compatible o digitar código; confirmar objeto vinculado. |
| Respuesta de BioCorral | Resolver token opaco; verificar granja, rol, vínculo vigente y caché local; guiar activación o reemplazo. |
| Microcopy principal | Tu etiqueta conecta esta área con sus tareas. Prueba el QR; si tu teléfono admite NFC, también puedes acercarlo. |
| Sin conexión | Solo resolver tags preparados y almacenados localmente; no prometer primera activación offline. |
| Salida y próximo paso | Ficha autorizada → tarea breve → MicroInsightCard → Escuela/Mi Red opcional. |

## **S15 · Sensores ambientales — evolución posterior, no puerta obligatoria**

| Campo | Especificación |
| :---- | :---- |
| Objetivo | Evolución experimental: registrar mediciones ambientales reales, separadas de la identificación física. |
| Disparador/entrada | Hardware ambiental probado e incorporado a un área o activo existente. |
| Acción visible del usuario | Consultar último dato real y comprobar fecha, dispositivo y unidades. |
| Respuesta de BioCorral | Mostrar lectura con procedencia y antigüedad; nunca inferir sensor a partir del NFC. |
| Microcopy principal | Este equipo reportó una última lectura en \[fecha/hora\]. |
| Sin conexión | Mostrar última lectura cacheada como histórica; sin falsas alertas remotas. |
| Salida y próximo paso | Historial y guía contextual; sujeto a estudio posterior de IoT conectado. |

# **IV. Recorridos verticales de extremo a extremo**

## **11\. Recorrido completo R1 — “Consultar cuidados de mis animales”**

Objetivo: tras identidad y preparación offline, entregar en menos de dos minutos una orientación validada, una comprobación y un guardado local recuperable, utilizando especie/etapa si ya están disponibles. La activación inicial puede realizarse antes en un punto con conectividad; no se considera parte del tiempo de la microacción.

### **R1.1 Accede**

**Usuario:** La persona llega desde la landing, una placa o una invitación de un técnico.  **\|  App:** Se abre /cuidados o una experiencia equivalente, sin pedir registro.  **\|  Valor:** Ya tiene una entrada clara.

### **R1.2 Selecciona especie**

**Usuario:** Elige “Gallinas” o cualquiera de las seis opciones.  **\|  App:** Prepara etiquetas pertinentes sin asumir raza o etapa.  **\|  Valor:** La herramienta se adapta.

### **R1.3 Selecciona necesidad**

**Usuario:** Marca “Agua”. Puede omitir la etapa.  **\|  App:** Filtra una ficha revisada y presenta su alcance.  **\|  Valor:** Recibe respuesta pertinente.

### **R1.4 Lee una guía de tres acciones**

**Usuario:** Revisa disponibilidad, limpieza y funcionamiento de bebederos; observa consumo habitual.  **\|  App:** Presenta texto breve, imágenes opcionales y aviso de buscar ayuda cuando hay signos preocupantes.  **\|  Valor:** Sabe qué verificar.

### **R1.5 Hace una comprobación**

**Usuario:** Marca “Ya comprobé bebederos”.  **\|  App:** Confirma un hecho declarado por el usuario, no un diagnóstico.  **\|  Valor:** Primera acción útil.

### **R1.6 Recibe cápsula**

**Usuario:** Ve “Comprobaste un aspecto importante del suministro de agua”.  **\|  App:** Ofrece guardar la revisión o consultar otra necesidad.  **\|  Valor:** Comprende valor sin curso.

### **R1.7 Decide guardar**

Usuario: Toca “Guardar revisión” dentro de su cuenta.  \|  App: Persiste con ID local, marca pendiente de sincronización y conserva contexto.  \|  Valor: El esfuerzo se conserva para reanudar incluso sin señal.

### **R1.8 Asocia opcionalmente**

Usuario: Selecciona galpón existente o “Después”.  \|  App: Vincula provisionalmente la revisión y resuelve la referencia al sincronizar.  \|  Valor: El historial crece sin requerir completar toda la configuración.

### **R1.9 Profundiza voluntariamente**

Usuario: Abre microguía descargada o consulta Gina cuando haya conexión.  \|  App: Da contexto autorizado, señala costos/cupo de IA y ofrece un recurso pertinente de Mi Red.  \|  Valor: Aprende lo que necesita y encuentra apoyo.

| R1: DEFINICIÓN DE “PRIMERA UTILIDAD” Un usuario recibe una guía revisada y completa voluntariamente al menos una comprobación registrada de forma local o declarada. “Abrió guía” y “guardó revisión” son eventos distintos. No confundir checks con acciones físicas verificadas por terceros. |
| :---- |

## **R1 — Copy listo para diseñar**

| Momento | Texto principal | Texto auxiliar / CTA |
| :---- | :---- | :---- |
| Entrada | ¿Qué necesitas resolver hoy? | Tu cuenta está activa y las herramientas esenciales están listas sin señal. Empecemos por algo útil. |
| Especie | ¿Qué animales cuidas? | Gallinas · Pollos · Codornices · Patos · Conejos · Cuyes |
| Etapa | ¿En qué etapa están? | Crías / Crecimiento / Adultos / No sé |
| Necesidad | ¿Qué quieres revisar? | Agua · Alimento · Alojamiento · Salud |
| Guía | Tres cosas que puedes revisar hoy | Orientación general. Las necesidades varían por especie y etapa. |
| Checks | Marca solo lo que realmente comprobaste. | No hace falta completar todo de inmediato. |
| Resultado | Ya hiciste una revisión útil. | Guardar revisión / Consultar otra guía |
| Guardar revisión | Tu revisión está guardada en este teléfono. | Pendiente de sincronización; no necesitas volver a crear cuenta. |
| Gina | ¿Quieres preguntarle algo más a Gina? | Requiere conexión y usa una consulta de tu cupo. |

## **12\. Recorrido R2 — “Leí un IwaTag (QR, NFC o código)”**

Un IwaTag no es un cartel decorativo ni un sensor: identifica una entidad y abre acciones autorizadas. QR, NFC pasivo y código manual comparten identidad, permisos y relación contextual con la granja. La lectura sin conexión depende de que la PWA y el catálogo local estén preparados. En iOS una lectura NFC que abra URL del sistema puede quedar en Safari y fallar sin señal; el QR leído dentro de la PWA es la alternativa prioritaria. La posesión física no otorga permisos.

| Etapa | Usuario | App | Regla |
| :---- | :---- | :---- | :---- |
| Instalar | Fija placa QR/NFC/código en superficie apta y fuera del alcance animal. | La app vincula etiqueta con objeto y comprueba las 3 formas de lectura. | Confirmar material, antimetal y resistencia ambiental; no bloquear NFC antes del piloto. |
| Escanear | Acerca NFC compatible, abre escáner QR dentro de PWA o digita código. | Normaliza todas las entradas al mismo tagId lógico. | NFC de sistema puede abrir navegador externo; QR PWA es vía offline preferente. |
| Primera vez | Tag sin vincular o móvil no preparado. | Muestra instrucciones de activación online y fallback seguro. | Ni URL pública ni NFC conceden acceso a datos privados. |
| Sesión autorizada | Accede con su identidad local habilitada. | Resuelve tenant, objeto vinculado y acciones permitidas. | Permisos y aislamiento de granja siempre prevalecen. |
| Primera acción | Registra alimento, revisión de limpieza o huevos según especie. | Prellena ubicación/lote sin inventar valores. | No crear registros ni evidencias por simple lectura. |
| Recompensa | Ve MicroInsight y decide profundizar. | Propone una acción, Escuela o Mi Red según contexto. | Mostrar confirmado/local/pendiente por estado real de sincronización. |

Copy sugerido de placa híbrida: «Acerca tu celular o escanea el QR. Si no puedes, ingresa el código». Nota técnica: la opción NFC depende del equipo y del modo de apertura; usar QR dentro de la PWA descargada para la ruta offline compatible. Nunca prometer que el escaneo desde la cámara del sistema o la URL NFC funcionará sin conexión en cualquier dispositivo.

## **13\. Recorrido R3 — “Preguntarle a Gina”**

| Momento | Comportamiento diseñado |
| :---- | :---- |
| Pregunta | El productor escribe “¿Qué debo revisar en mis pollitos?” o dicta una nota. |
| Contexto | Si existe, pasar especie, etapa, lote y fuente de entrada; sin crear inferencias de datos faltantes. |
| Respuesta | Proponer 2–4 acciones verificables, fuentes y banderas sanitarias. Texto claro, sin diagnóstico automático. |
| Acción | CTA relevante: Abrir ficha de cuidado / Registrar algo / Consultar historial. |
| Registro | Toda modificación propuesta por IA necesita confirmación humana y permisos del servidor. |
| Offline | Ofrecer guía cacheada o nota de voz pendiente; no simular respuesta generativa offline. |
| Consumo | Explicar cuotas IA por usuario y no bloquear la gestión al agotarse. |

## **14\. Recorrido R4 — “Calcula algo útil ahora”**

Ofrecer herramientas deterministas sin IA cuando los datos sean suficientes: costo aproximado de una ración, días de cobertura del alimento, valor de producción registrado o balance simple. Cada cálculo debe aclarar qué conoce, qué supone y qué le falta. No presentar rentabilidad neta si no se conocen todos los costos.

| Herramienta | Datos mínimos | Resultado inmediato | Valor posterior |
| :---- | :---- | :---- | :---- |
| Costo de ración | Cantidad × precio conocido | Costo directo de esa ración | Guardar en movimientos de alimento |
| Cobertura de bodega | Saldo / consumo medio válido | Días estimados de alimento | Alerta de reposición |
| Valor de huevos | Cantidad y precio unitario | Valor bruto estimado | Guardar producción / venta |
| Ficha práctica | Especie \+ necesidad | 3 comprobaciones | Guardar revisión |
| Lectura sensor piloto | Temperatura y humedad reales | Lectura con fecha y lugar | Historial y recomendaciones revisadas |

## **15\. Recorrido R5 — “Registré algo del día”**

El registro rápido actual es uno de los activos más maduros del proyecto. El cambio principal es permitir llegar con el contexto correcto y devolver una cápsula útil. Asegurar que las opciones se adapten a especie, rol y etapa; no mostrar “Recoger huevos” en contextos donde no corresponde.

| Registro | Cápsula inicial | Próximo paso sugerido |
| :---- | :---- | :---- |
| Huevos | Cantidad de hoy; diferencia frente a un histórico suficiente | Ver tendencia o clasificar inventario |
| Alimentación | Kg registrados, costo directo si conocido, saldo si existe | Calcular cobertura de bodega |
| Mortalidad | Confirmación del registro y observación de cambios | Abrir guía sobre señales de alerta / contactar veterinario |
| Gasto | Valor y categoría del egreso | Ver gastos de la semana |
| Venta | Ingreso bruto; aclarar que no es utilidad neta | Comparar costos si hay información suficiente |

## **16\. Recorrido R6 — “Usé un IwaTag en mi granja” (prioritario)**

La primera interfaz física de BioCorral se concibe como identificador contextual de bajo costo: el productor toca o escanea una etiqueta de un corral, lote, bodega o equipo, abre una tarea autorizada, guarda el resultado y recibe una MicroInsightCard. No hay medición automática ni comunicación en tiempo real. La captura debe poder operar con la PWA precargada y la identidad del tag disponible localmente; los sensores ambientales se conservan como una capa futura de medición, independiente del flujo de identificación.

| Paso | Experiencia | Dependencia |
| :---- | :---- | :---- |
| Identificar | Un QR, toque NFC o código legible identifica el área/lote/equipo | Tag asociado y catálogo local preparado; compatibilidad validada |
| Abrir | La app muestra ficha y acciones para el objeto autorizado | Sesión/rol/tenant y ruta en caché; URL NFC no garantiza offline |
| Elegir tarea | El productor decide registrar, inspeccionar o leer guía | Catálogo por especie y etapa; sin autogenerar observaciones |
| Guardar | La microacción persiste en el dispositivo y pasa a cola | UUID idempotente, estado local y recuperación tras cierre |
| Valorar | MicroInsight muestra un resultado cierto y su procedencia | Cálculo determinista, validación editorial, sin falsas confirmaciones |
| Continuar | Escuela o Mi Red cuando corresponde; o seguir trabajando | Plan, permiso, material descargado y conectividad real |

AMPLIACIÓN v2.3 · La microcápsula distingue resultado observado, destino de la producción y contribución potencial al objetivo. Si faltan datos, jamás anunciar ahorro, margen, suficiencia alimentaria o impacto nutricional como logrado. Véase contrato MOA y sección 113\.

| LÍMITE DE PROMESA IOT (v2.2)IwaTag NFC/QR identifica un objeto y abre actividades; NO mide temperatura, humedad, ubicación en tiempo real ni evidencia presencia humana. Una lectura NFC o QR no confirma que una tarea se realizó. Los sensores ambientales requieren hardware y validación independientes. Tampoco se prometen alertas remotas en tiempo real sin conectividad, pasarela y arquitectura verificadas. |
| :---- |

# **V. Microcápsulas, contenido y formación contextual**

## **17\. Contrato de una microcápsula de valor**

Una cápsula aparece después de una acción confirmada localmente o de una lectura verificada; debe representar datos reales, hipótesis explícitas o guías revisadas. Para el onboarding, usar variante compacta de MicroInsightCard; reservar la tarjeta completa para resultados con múltiples métricas. Su CTA es una opción, nunca una obligación de mantener una racha diaria.

| Campo | Ejemplo / condición |
| :---- | :---- |
| Disparador | registro\_confirmado, check\_completado, sensor\_sincronizado o resumen\_disponible |
| Fuente | Evento validado \+ datos disponibles; citar origen y fecha si es relevante |
| Mensaje principal | “Registraste 2 kg de alimento en el área de postura”. |
| Métrica | “Costo directo calculado: \$4.400” SOLO si el precio \$2.200/kg existe |
| Nudge | “Con varios registros podrás estimar el consumo semanal”. |
| CTA | “Ver consumo de esta semana” |
| Estado | confirmado\_servidor, guardado\_local, pendiente\_sync o estimado |
| Caducidad | Evitar recomendar acciones basadas en una lectura desactualizada |

## **18\. Tipología de cápsulas**

| ID | Tipo | Ejemplo de copy |
| :---- | :---- | :---- |
| CAP-01 | Confirmación concreta | “Guardaste la recolección de hoy: 28 huevos”. |
| CAP-02 | Costo directo | “Esos 2 kg costaron \$4.400 con el precio que ingresaste”. |
| CAP-03 | Cobertura de insumo | “Con el consumo registrado, el alimento podría alcanzar para 6 días”. |
| CAP-04 | Comparación | “Hoy registraste 4 huevos más que en tu última recolección”. |
| CAP-05 | Riesgo razonable | “Observaste menos consumo: compara con el día anterior y busca ayuda si persiste”. |
| CAP-06 | Progreso real | “Ya tienes 3 registros esta semana; ahora puedes ver una tendencia”. |
| CAP-07 | Integridad | “Tu revisión quedó guardada localmente y espera sincronización”. |
| CAP-08 | Habilidad nueva | “Ya revisaste el agua. ¿Quieres guardar esta comprobación?”. |
| CAP-09 | Lectura ambiental | “Última temperatura: 29,4 °C, registrada a las 16:00” (ejemplo). |
| CAP-10 | Contexto de ciclo | “Tu lote llegó a una etapa donde conviene revisar el plan de alimentación”. |

## **19\. Algoritmo editorial y guardarraíles**

* Priorizar mensajes de seguridad y cambios relevantes frente a mensajes promocionales.  
* No inventar costos, márgenes, producción esperada ni cumplimiento normativo.  
* No enviar la misma cápsula en cada visita si no hay información nueva.  
* Variar sugerencia por especie, ciclo y disponibilidad de datos; no imponer registros diarios a todas las especies.  
* Mostrar etiqueta “estimación” para cálculos incompletos y “última sincronización” cuando corresponda.  
* Ofrecer cerrar la cápsula, silenciar recordatorios y revisar preferencias.  
* Nunca recomendar medicamentos o dosificaciones automáticamente sin protocolo validado y rol profesional.

## **20\. Arquitectura de contenidos**

Distinguir contenido de CUIDADO ANIMAL (qué hacer en la granja) de contenido de USO DE LA APP (cómo operar un módulo). La guía existente del repositorio contiene principalmente manuales de producto y capturas. Se propone un catálogo de fichas técnicas de manejo con metadatos y versionado.

| Campo mínimo de ficha | Ejemplo o regla |
| :---- | :---- |
| guide\_id / slug | care.gallina.agua.basico.v1 |
| species | gallina; compatible con otras especies solo si editorial lo valida |
| stage | general; cria; crecimiento; adulta; reproductiva según pertinencia |
| need | agua / alimento / alojamiento / salud |
| purpose | Acción concreta que el productor podrá realizar |
| checks | 2–4 comprobaciones simples, positivas y observables |
| red\_flags | Señales que aconsejan buscar asistencia profesional |
| contraindications | Qué no hacer o cuándo detener la actividad |
| sources | Referencia técnica rastreable y última fecha de revisión |
| reviewed\_by | Responsable con competencia técnica y aprobación editorial |
| version/status | borrador / validación / publicado / retirado |
| available\_offline | Manifest de recursos y vigencia de la copia |
| related\_actions | CTA a QR, captura, Gina o ficha de área con permisos |
| reading\_time | Meta 30–120 s; imágenes ligeras y texto legible |

## **21\. Primera entrega editorial: 24 fichas iniciales**

| Especie | Agua | Alimentación | Alojamiento | Salud / observación |
| :---- | :---- | :---- | :---- | :---- |
| Gallinas | Revisión de bebederos | Calidad y ajuste por etapa | Limpieza y ventilación | Signos de cambio y derivación |
| Pollos | Disponibilidad y acceso | Ración por fase validada | Temperatura y cama | Observación de comportamiento |
| Codornices | Acceso a bebederos | Tamaño y calidad del alimento | Espacio y estrés | Cambios de postura y conducta |
| Patos | Agua y humedad | Alimentación y manejo | Drenaje y cama | Cambios visibles y aislamiento |
| Conejos | Bebederos y consumo | Fibra/forraje y balance | Calor y limpieza | Actividad y señales de alarma |
| Cuyes | Agua y hábitos | Forraje y vitamina C según validación | Pozas y confort | Observaciones y derivación |

Las 24 entradas anteriores son títulos editoriales y NO constituyen 24 guías zootécnicas aprobadas. Cada ficha debe redactarse desde fuentes verificables, con revisión de un profesional competente antes de publicación. La guía general nunca reemplaza una indicación veterinaria.

## **22\. Plantilla editorial lista para producción**

| Bloque | Contenido del patrón |
| :---- | :---- |
| Título | “Revisa el agua de tus \[especie\]” |
| Promesa | “En menos de 2 minutos puedes comprobar tres cosas importantes”. |
| Contexto mínimo | Especie, etapa opcional, condición particular si relevante |
| Lista de 3 checks | Observaciones verificables y sin inferencias médicas |
| Señales de alerta | “Busca asesoría veterinaria si observas…” con criterios revisados |
| Resultado | “Comprobaste \[n\] aspectos; esto no equivale a diagnóstico”. |
| Acción siguiente | Guardar revisión / Consultar microguía / Preguntar a Gina |
| Trazabilidad | Fuente, versión, revisión, fecha, idioma, aptitud offline |

## **23\. Formación integrada, no obligatoria**

DECISIÓN v2.1 · Distinguir tres niveles: (A) cápsula de valor / guía esencial, disponible según funcionalidad base; (B) microlección aplicada dentro del portal de la Escuela para suscriptores elegibles; (C) ruta formativa con actividad y seguimiento. Productor incluye portal y acompañamiento virtual base; Agregador incluye portal y componente por cohorte; Gratis conserva formación introductoria autoguiada. No bloquear registros por falta de acceso a nivel B o C.

La formación no es un paso obligatorio previo ni una biblioteca aislada: cada acción de un módulo puede generar una cápsula gratuita y, si tiene pertinencia, ofrecer una microlección de la Escuela. La formación introductoria autoguiada permanece en Gratis; el portal ampliado y el acompañamiento base corresponden al plan Productor y al acceso institucional según contrato. Una ruta combina microlecciones, práctica y verificación contextual sin impedir operar la granja; los recursos descargados se mantienen utilizables sin conexión conforme a los derechos autorizados y a la política de almacenamiento seguro. Consultar el capítulo XVII para el contrato completo.

| Modalidad | Momento | Duración objetivo | Ejemplo |
| :---- | :---- | :---- | :---- |
| Pista in situ | Antes de tocar un campo | 5–15 s | “Si no sabes la etapa, elige «No sé»”. |
| Microguía | Después de una primera utilidad | 30–120 s | Cómo revisar bebederos correctamente |
| Tutorial contextual | Al guardar la primera revisión | 1–3 min | Cómo asociar una ficha a un área |
| Sesión grupal | Tras experiencias básicas reales | Según cohorte | Dudas surgidas en la práctica |
| Material de campo | Durante trabajo sin señal | Lectura rápida | Guía plastificada y código manual |

# **VI. Kit físico, estrategia de incentivos y uso rural**

## **24\. Kit de campo como palanca, no como adorno**

El kit físico debe provocar una primera acción autónoma y verificable. La placa híbrida IwaTag (QR \+ NFC pasivo \+ código visible) permite abrir una ficha o tarea con la app preparada. El QR imprimible conserva una entrada gratuita en el software; las etiquetas NFC/placas físicas corresponden al kit o a la oferta comercial que se apruebe, sin prometer distribución universal. Los sensores ambientales quedan como una evolución técnica opcional y no se necesitan para comenzar.

| Elemento | Utilidad física inmediata | Puente digital | Condición |
| :---- | :---- | :---- | :---- |
| Placa IwaTag QR | Identificación visual de área/lote | Escáner contextual y ficha autorizada | QR digital imprimible en app; placa física según plan/contrato |
| Código manual visible | Alternativa con cámara dañada o sin NFC | Mismo tagId lógico y acciones | Debe estar impreso y ser legible en el terreno |
| Guía plastificada | Recordatorio de acción concreta | Pasos que se ejecutan en app | Lenguaje simple e ilustraciones validadas |
| NFC pasivo opcional | Acercar celular sin batería ni sensores | Abrir contexto cuando el equipo y el modo lo permiten | Componente comercial/hardware propuesto; antimetal e impermeabilidad a probar |
| Empaque/entrega | Percibir producto listo para usar | Instrucción de “primera acción” | No confundir entrega con activación |
| Sensores futuros | Medición autónoma de variables reales | API sensores, históricos y reglas revisadas | Fuera del kit IwaTags inicial; piloto aparte |

## **25\. Momento de entrega y guion del técnico**

El técnico no presenta todos los módulos. Presenta el objeto, realiza una acción y pide a la persona que la repita por su cuenta. Para verificar apropiación, debe retirarse de la interacción y observar si el productor puede completar el paso siguiente de manera autónoma.

| Minuto | Técnico | Productor | Evidencia |
| :---- | :---- | :---- | :---- |
| 0–1 | “¿Qué revisas hoy normalmente?” | Describe tarea real | Necesidad identificada |
| 1–2 | Instala o ubica la placa | Elige dónde fijarla | QR físicamente funcional |
| 2–3 | Muestra un escaneo | Repite escaneo | Acceso contextual conseguido |
| 3–4 | Propone una única tarea | Hace registro o revisión | Primer beneficio observado |
| 4–5 | Explica guardar / offline | Repite sin ayuda | Autonomía básica |
| Posterior | Regresa solo ante necesidad | Usa la herramienta cuando corresponde | Uso no inducido por obligación |

## **26\. Lo que NO debe hacer el incentivo**

* Condicionar la entrega de un bien útil a completar formularios innecesarios.  
* Exigir que el usuario realice registros ficticios para acceder a un beneficio físico.  
* Diseñar una placa imposible de leer con el teléfono disponible.  
* Prometer envío, número de placas o sensor fuera de la política comercial aprobada.  
* Usar un dispositivo caro sin evidencia de uso, compatibilidad y retorno comercial.  
* Declarar “adoptado” al beneficiario que solo recibió un objeto o asistió a una charla.

# **VII. Offline-first, Gina, confianza y protección**

## **27\. Matriz de funcionamiento por conectividad**

| Capacidad | Antes de activar con señal | Tras preparación offline verificada | Cuándo necesita conexión |
| :---- | :---- | :---- | :---- |
| Crear cuenta y validar identidad | Necesaria una vez, conectada | Sesión local autorizada según política de expiración | Alta, recuperación, verificación nueva |
| Instalar y descargar | PWA/acceso \+ cachés y datos iniciales | Abrir recursos que pasaron diagnóstico | Nueva instalación y actualización |
| Wizard progresivo | Sin escritura productiva hasta readiness | Borradores locales por paso; sincronizar después | Confirmación definitiva de entidades/IDs y permisos |
| Guías y cálculos | Descargar paquete validado | Lectura/cálculo local con datos suficientes | Contenido no descargado o actualización |
| Captura rápida y QR | Requiere contexto y caché inicial | Registros idempotentes \+ entidades guardadas | Resolver QR no local y confirmar cambios |
| Gina generativa | No se afirma disponible | No disponible salvo modelo local implementado | Consultas al servidor |
| Mi Red | Vista pública y catálogos por región | Directorio descargado, obsolescencia visible, guardar intereses | Actualizar vigencia y contactar con autorización |
| Sensor con pantalla | Hardware puede operar autónomo | Consultar medición local si dispositivo lo permite | Integración remota, mapas y análisis online |

## **28\. Estados comprensibles de datos**

| Estado | Copy exacto propuesto | Acción |
| :---- | :---- | :---- |
| No preparado | Tu teléfono todavía no está listo para trabajar sin señal. | Descargar y comprobar |
| Preparando | Estamos guardando herramientas y datos esenciales. No cierres todavía. | Ver avance/reintentar |
| Offline listo | Prueba sin señal completada. Puedes comenzar. | Iniciar mi granja |
| Borrador local | Guardado como borrador en este teléfono. | Seguir / revisar |
| Pendiente de envío | Guardado aquí, pendiente de respaldo en servidor. | Continuar / ver pendientes |
| Sincronizando | Estamos enviando tus registros. | Consultar estado sin bloquear |
| Confirmado en servidor | Registrado y respaldado. Última sincronización: \[fecha\]. | Ver historial |
| Error/conflicto | Necesitamos revisar este registro. No lo hemos descartado. | Reintentar / resolver |
| Almacenamiento en riesgo | Hay poco espacio o no puede comprobarse el guardado local. | Liberar espacio / asistencia técnica |

## **29\. Gina y seguridad sanitaria**

Gina es una guía contextual y una interfaz de consulta, no un profesional clínico ni un permiso para ejecutar movimientos sensibles de forma silenciosa. Debe separar guías revisadas, hipótesis y datos propios de la granja. Si detecta señales de urgencia sanitaria, prioriza la derivación a atención veterinaria y limita recomendaciones peligrosas.

* Pedir consentimiento si requiere enviar datos propios de la granja al modelo o procesador externo.  
* Respetar cuotas por usuario; mostrar consumo y alternativas sin IA.  
* No crear registros por el usuario sin vista previa y confirmación explícita.  
* Incluir fuente, versión y fecha en respuestas tomadas de fichas técnicas revisadas.  
* No mencionar resultados o alertas provenientes de sensores si no hay lectura real y reciente.

## **30\. Privacidad, consentimiento y permisos**

* La ruta pública puede conservar selección temporal mínima; no guardar identidad sin consentimiento o base legítima.  
* No exponer información de predios, producción o ubicación por la mera posesión de una placa QR.  
* Aplicar autenticación, RBAC y aislamiento por finca en toda lectura/escritura privada.  
* Usar IDs efímeros de sesiones públicas y no registrar datos de salud humana innecesarios.  
* Permitir borrar historial local efímero; explicar alcance real del almacenamiento y sincronización.  
* Configurar analítica mínima y agregada para evaluación de adopción, sin vigilancia invasiva del productor.

# **VIII. Arquitectura, datos y estados de implementación**

## **31\. Arquitectura propuesta: orquestar, no duplicar**

| ESTRUCTURA DE PRODUCTO v2.0Descubrimiento público → Autenticación inicial → Preparación PWA \+ offline y test → Necesidad/microacción Día 1 → Guardado local → MicroInsight/Cápsula → Siguiente paso o Mi Red → Sincronización → Hábito. El sistema de datos productivos sigue siendo la fuente única del dominio. |
| :---- |

| Capa | Reutilizar del código inspeccionado | Nuevo/adaptar |
| :---- | :---- | :---- |
| Identidad | /registro, /api/auth, RBAC por tenant | Pantalla de activación en punto con señal, recuperación, dispositivos compartidos |
| Readiness offline | OfflineSyncStatus, offlineMirror, db, syncManager, service worker | Checklist instalado/cache/prueba escritura/lectura, estado durable, aviso riesgo de evicción |
| Onboarding Día 1 | onboarding.ts, wizard, onboarding-server, /api/onboarding | Borradores por paso, persistencia local y sync idempotente/relacional |
| Guías | guide-data, /guia, recursos descargables | Biblioteca de cuidados por especie y etapa, editorial validada |
| Gina | AssistantWidget, assistant-events, knowledge | Puente a guías y Mi Red, selección de contextos autorizados |
| QR/captura | qr.ts, QuickCaptureModal, kit-campo | Prefill de contexto e IDs temporales, lectura offline con cache |
| Microcápsulas | micro-insights.ts, MicroInsightCard | Variante compacta, honestidad estimaciones, CTA a Mi Red, hábito por especie |
| Mi Red | Contactos privados y origen aliado en registro (puntos de integración potenciales) | Catálogo territorial distinto del CRM, necesidades, matching explicable, solicitudes |
| IoT | API sensores, métricas | Vinculación de equipo, validación de hardware, interfaz y medición piloto |

Referencia de inspección: rama feat/jev-app-capabilities, commit b7e06efa (20 de noviembre de 2026). Se inspeccionaron rutas, componentes y APIs pertinentes, pero no se ejecutaron tests ni se verificó la experiencia desplegada. Después de consolidar main se debe repetir el inventario.

## **32\. Máquina de estados propuesta del usuario**

| Estado | Entrada | Salida exitosa | Error/recuperación |
| :---- | :---- | :---- | :---- |
| discovery | Landing pública o vínculo aliado | account\_created/login | No escribir datos productivos |
| authenticated\_online | Sesión verificada | install\_started | Código recuperación y permisos claros |
| offline\_preparing | Shell/catálogos/guías y test local | offline\_ready | Fallo: no declarar listo |
| offline\_ready | Prueba lectura+escritura superada | task\_selected | Si se detecta evicción, rehacer preparación |
| task\_draft | Pregunta de valor respondida | locally\_persisted | Reanudar sin repetir; datos por granja |
| first\_value | Cápsula derivada de dato real | next\_action/red\_interest | No exigir nueva pantalla por racha |
| sync\_pending | Registro o entidad local en cola | cloud\_confirmed | Conflicto sin sobreescritura silenciosa |
| repeat\_use | Retorno a trabajo habitual | next\_value | Frecuencia por ciclo productivo, no universal |

## **33\. Datos mínimos de la revisión de cuidados**

| Atributo | Tipo propuesto | Regla |
| :---- | :---- | :---- |
| review\_id | UUID | Idempotente y sin datos personales embebidos |
| guide\_id / version | string | Nunca perder referencia editorial exacta |
| species / stage / need | enum | No inventar etapa |
| checked\_items | string\[\] | Declarados explícitamente por el usuario |
| completed\_at | timestamp | Distinguir local y servidor |
| user\_id / farm\_id | UUID nullable | Solo después de autenticación y permisos |
| location\_id / batch\_id | UUID nullable | Asociación opcional posterior |
| sync\_status | enum | local, queued, synced, error, conflict |
| source\_channel | enum | landing, QR, Gina, técnico, inicio, otro |
| consent\_version | string nullable | Cuando exista almacenamiento/telemetría aplicable |

## **34\. Esquema de eventos de adopción**

Los eventos se proponen como contrato semántico, no como implementación vigente. No registrar texto libre de salud o datos productivos sensibles en analítica de producto. Separar eventos públicos agregados de datos privados del negocio.

| Evento | Cuándo se emite | Valor analítico |
| :---- | :---- | :---- |
| value\_entry\_viewed | Se abre una puerta de valor | Visitas con intención |
| species\_selected | Se escoge especie | Relevancia de los contenidos |
| need\_selected | Se escoge necesidad | Problemas frecuentes |
| guide\_viewed | Guía visible al usuario | Acceso, NO utilidad |
| guide\_check\_completed | Marca comprobación real | Acción útil declarada |
| first\_value\_achieved | Primera acción útil válida | Tiempo al primer valor |
| next\_action\_clicked | Acepta siguiente paso | Continuidad |
| save\_intent | Decide guardar | Valor percibido |
| account\_created\_after\_value | Alta posterior a utilidad | Conversión por valor |
| qr\_scanned | QR resuelto o error | Uso físico y fallas |
| quick\_capture\_saved | Registro confirmado/local | Uso operativo |
| capsule\_seen | Cápsula realmente visible | Entrega de recompensa |
| return\_useful\_action | Nueva acción en otro momento | Uso recurrente |
| offline\_content\_ready | Paquete cacheado y validado | Preparación de campo |
| sync\_completed | Outbox confirmada | Resiliencia |
| sensor\_reading\_consumed | Lectura consultada con fecha | Valor IoT, solo piloto |

## **35\. Propiedades de evento obligatorias**

event\_id, event\_name, occurred\_at, anonymous\_session\_id o user\_id con criterio de minimización, source\_channel, flow\_id, surface\_id, species si se eligió, topic\_id, network\_state, outcome\_status, experiment\_variant si aplica, version del flujo y tiempo transcurrido. No registrar ubicación precisa, nombres de granja, conversación de Gina ni contenidos clínicos en telemetría genérica.

# **IX. Métricas, pruebas e hipótesis de adopción**

## **36\. KPI de valor frente a KPI de configuración**

| Indicador | Definición propuesta | Interpretación |
| :---- | :---- | :---- |
| TTFV real | Tiempo entre entrada a puerta y primera acción útil completada | Beneficio antes de setup |
| TTFS | Tiempo desde primer acceso hasta configuración operativa | Eficiencia del wizard, independiente de valor |
| Activation 7d | Personas que completan al menos una acción útil en 7 días | Activación funcional |
| Repeat 7d | Activados que vuelven a completar una tarea útil en otro día | Retorno no solo visita |
| Meaningful use 30/90d | Acciones relevantes según ciclo productivo | Apropiación |
| QR activation | Placas entregadas con primera interacción autorizada | Gancho físico efectivo |
| Offline success | Acciones locales posteriormente sincronizadas sin pérdida | Resiliencia |
| Gina to action | Consultas que terminan en recurso o tarea útil | IA como herramienta y no chat vacío |
| Autonomy index | Acciones realizadas sin intervención del técnico | Dependencia del acompañamiento |
| Renewal impact | Retención y contribución según variante de kit | Justificación económica |

El KPI \`timeToValueMinutes\` de la implementación observada mide principalmente culminación del wizard; no constituye primer valor. Separar TTFV por tarea, tiempo de activación/descarga, test offline satisfactorio, TTFS de setup, eventos de guardado local, ACK cloud y retorno autónomo. Mantener series heredadas identificadas para no atribuirles cambios retrospectivos.

## **37\. Objetivos para un piloto (no resultados probados)**

| Indicador | Meta exploratoria | Condición de éxito |
| :---- | :---- | :---- |
| Primera orientación tras readiness | \< 60 segundos | Desde una tarea con la app ya activada y preparada |
| Primera acción útil | \< 2 minutos | Sin configuración completa |
| Entradas obligatorias previas | 0 datos personales y ≤3 decisiones simples | Especie, necesidad, etapa si realmente necesaria |
| Check completado | ≥60% de quienes abren la guía | Piloto; ajustar según realidad |
| Guardar/profundizar | ≥25% de quienes obtienen valor | Sin presión de registro |
| Acción repetida 7 días | ≥30% de primeros activados | Según ciclo productivo |
| Uso autónomo | ≥70% después de acompañamiento inicial | Observación de campo |
| Errores de sincronización sin resolver | Tendencia decreciente | Sin pérdidas ni duplicidades |

## **38\. Diseño experimental de incentivo físico**

Hipótesis aún por verificar. Se puede comparar A) app \+ QR \+ onboarding por valor; B) lo anterior \+ sensor autónomo; C) B \+ integración de históricos/Gina. En la conversación se propuso un piloto de 20–30 granjas por grupo durante 90 días, como ensayo exploratorio sin poder estadístico garantizado. Asignar grupos comparables cuando sea posible.

| Comparación | Pregunta que permite investigar | Qué NO prueba por sí sola |
| :---- | :---- | :---- |
| B frente a A | ¿El objeto tangible aumenta activación y repetición? | Que la integración digital sea causal |
| C frente a B | ¿La conexión con BioCorral añade utilidad sostenible? | Que haya retorno financiero positivo |
| Antes / después | ¿Mejora la frecuencia de tareas útiles? | Causalidad sin grupo comparable |
| Retención vs coste | ¿La contribución adicional compensa el dispositivo? | Que deba incluirse universalmente |

## **39\. Riesgos conductuales, operativos y de confianza**

| Riesgo | Señal temprana | Cortafuegos |
| :---- | :---- | :---- |
| Regalo sin hábito | QR instalado sin segundo escaneo | Primera tarea útil y retorno medido |
| Fatiga de nudge | Ignorar o cerrar cápsulas reiteradas | Variedad contextual y silencio configurable |
| Confusión por métricas | Tomar ingreso bruto como utilidad neta | Fórmulas y etiquetas exactas |
| Guía sanitaria engañosa | Consejo general leído como diagnóstico | Fuentes revisadas y derivación profesional |
| QR deteriorado | Escaneos fallidos por suciedad o mordedura | Fijación fuera del alcance y código manual |
| Offline mal explicado | Creer que datos locales están respaldados | Estados explícitos y respaldo/sync |
| Pérdida de dispositivo | Outbox sin sincronizar durante semanas | Alertas de respaldo sin falsas promesas |
| Falta de compatibilidad IoT | No vincula sensor desde móvil real | Matriz de dispositivos y prueba en campo |
| Exceso de permisos | QR abre datos de terceros | Auth \+ RBAC \+ tenant en backend |
| Doble sistema | Múltiples fuentes de guía o registro | Reuso de los servicios de dominio existentes |

# **X. Programa de implementación y entregables**

## **40\. Paquetes de entrega por prioridad**

| Release | Resultado verificable | Entregables principales |
| :---- | :---- | :---- |
| R0 Seguridad de activación | Inicio de sesión, instalación y prueba offline | Diagnóstico PWA, cache selectiva, lectura/escritura, alerta baja persistencia, ruta de soporte |
| R1 Wizard recuperable | Predio, animales/áreas y bodega por pasos guardados | Borradores tenant scoped, sync idempotente, mapa local→UUID y reanudación |
| R2 Cápsulas por microacción | Valor antes de configuración total | MicroInsightCard compacta, adaptador payload, fuentes y calidad de datos; QA cálculos |
| R3 Cuidados/QR/Gina | Ayuda contextual sin depender de conectividad para lo esencial | Fichas técnicas, precarga, QR contextual y Gina online |
| R4 Mi Red | Catálogo territorial y necesidades conectadas | Portal público descubrimiento, área privada, matching explicable y solicitud autorizada |
| R5 Piloto IoT/institucional | Valor del incentivo tangible cuantificado | Hardware, controles, costos, capacitación contextual y medición |

## **41\. Entregables de diseño**

* DI-01 Mapa de experiencia omnicanal con preactivación pública, cuenta, instalación, readiness offline, necesidad, Mi Red e institucional.  
* DI-02 Inventario de superficies S00–S15 actualizadas y S16 (instalación/diagnóstico), S17 (Mi Red), S18 (necesidad/recurso) y S19 (sincronización del wizard) con wireframes móvil/escritorio.  
* DI-03 Librería de copy aprobada y patrones de mensajes de éxito, error, espera y seguridad.  
* DI-04 Mapa de decisiones y rutas de navegación sin callejones sin salida.  
* DI-05 Sistema de accesibilidad para bajo nivel de alfabetización digital, sol, guantes y navegación por teclado.  
* DI-06 Protocolo de prueba de usabilidad con tareas reales de granja.

## **42\. Entregables funcionales y técnicos**

* FE-01 Experiencia pública de cuidados y enlace desde landing.  
* FE-02 Catálogo versionado de fichas técnicas \+ proceso de publicación y retiro.  
* FE-03 Motor de contexto simple: especie, etapa, necesidad, ubicación si existe y estado de sesión.  
* FE-04 Puente de CTA a Gina, captura rápida, QR y fichas privadas existentes.  
* FE-05 Borradores de onboarding por sesión/granja en IndexedDB, recuperación tras cerrar y sincronización idempotente; registrar claramente guardado local/cloud.  
* FE-06 Paquete de guías descargables y estados offline diferenciados.  
* FE-07 Instrumentación de primera utilidad, repetición, errores y abandono.  
* FE-08 Política de eventos y pruebas de seguridad/aislamiento.  
* FE-09 Vistas para técnicos y agregadores: incorporación vs uso real.  
* FE-10 Protocolo IoT experimental: hardware, compatibilidad, datos, alertas y responsabilidad.

## **43\. Entregables editoriales y de campo**

* CO-01 Taxonomía de 6 especies × 4 necesidades; etapas y límites de cada ficha.  
* CO-02 24 borradores de guía revisados por especialistas antes de publicar.  
* CO-03 Microguías de formación integradas al recorrido, no cursos obligatorios.  
* CO-04 Guía QR plastificada de una página con primera acción y código manual.  
* CO-05 Guion de visita del técnico, hoja de observación y protocolo de consentimiento.  
* CO-06 Banco de microcápsulas con fórmula, trigger, audiencia y guardarraíl.  
* CO-07 Material accesible sin conectividad y prueba de legibilidad en campo.

## **44\. Dependencias y responsables propuestos**

| Frente | Responsabilidad | Aprobación crítica |
| :---- | :---- | :---- |
| Producto/UX | Orden, pantallas, lenguaje y medición | Dueño de producto |
| Zootecnia/veterinaria | Guías, umbrales, alertas y rutas de derivación | Profesional con competencia según contenido |
| Ingeniería | Rutas, offline, auth, QR, datos, idempotencia | Líder técnico \+ QA |
| Seguridad/privacidad | Tenancy, consentimiento, datos públicos | Responsable de datos |
| Operaciones rurales | Kit, ubicación de placas y visita | Coordinación de campo |
| Comercial | Alcance real de plan, kits y cuotas | Política vigente de suscripción |
| M\&E | Métricas, calidad de dato, evaluación | Responsable de proyecto/agregador |

## **45\. Criterios de aceptación y QA**

AC-01  El onboarding productivo exige cuenta iniciada y diagnóstico offline aprobado; la landing pública solo permite descubrimiento sin crear registros privados.

AC-02  Especie \+ tema bastan para una guía general; etapa “No sé” no bloquea salvo condición técnica documentada.

AC-03  La primera orientación es una ficha aprobada y fechada, no texto generativo inventado.

AC-04  Los checks reflejan declaraciones de usuario y no crean diagnóstico o certificación.

AC-05  Un dato de onboarding se guarda localmente por cuenta antes de mostrar éxito; cerrar/reabrir no elimina el borrador.

AC-06  Ningún QR concede acceso a datos privados; se verifican sesión, tenant y permisos.

AC-07  Un escaneo autorizado de área preselecciona contexto en la captura rápida.

AC-08  Gina recibe solo contexto permitido; sus modificaciones requieren confirmación.

AC-09  Una consulta de Gina aplica el cupo vigente; la biblioteca no consume cuota.

AC-10  En offline, todo registro identifica claramente si está local o sincronizado.

AC-11  No se promete una primera visita offline a URL nunca descargada.

AC-12  El motor de sincronización evita duplicados y expone fallas reparables.

AC-13  Microcápsulas económicas no confunden ingreso, costo directo, utilidad bruta y utilidad neta.

AC-14  Las cápsulas se adaptan a especie, etapa y cantidad de datos disponibles.

AC-15  El primer TTFV se mide separado del tiempo de configuración.

AC-16  La repetición se define por acción útil, no por número de sesiones abiertas.

AC-17  El sistema conserva el comportamiento actual para usuarios registrados preexistentes.

AC-18  Los cambios no rompen planes, permisos, facturación o políticas de Gina.

AC-19  La implementación no añade hardware ni cobros no aprobados.

AC-20  Los avisos de sanidad grave priorizan atención profesional y no se presentan como diagnóstico.

AC-21  La interfaz funciona con lectores de pantalla, teclado, alto contraste y objetivos táctiles amplios.

AC-22  R0–R3 incluyen prueba en dispositivos Android reales y evaluación de iOS donde corresponda.

AC-23  El primer QR no filtra datos productivos a buscadores ni a terceros.

AC-24  Existe una ruta clara de regreso, error y continuidad en cada S00–S15.

AC-25  Contenido y fichas de Mi Red están versionados, con última comprobación; se puede retirar información obsoleta sin borrar evidencia histórica.

## **46\. Escenarios de prueba con productores**

| Escenario | Tarea observable | Qué registrar |
| :---- | :---- | :---- |
| Nuevo con app preparada | Recibir guía, completar microacción y comprobar guardado local | TTFV real y pérdida de datos en modo avión |
| Android con señal intermitente | Abrir guía, perder señal, continuar | Preparación local y recuperación |
| Productor veterano | Escanear placa y alimentar en área correcta | Número de pasos y precisión |
| Cuyes o conejos | Consultar cuidado y evitar opciones avícolas | Pertinencia por especie |
| Operario con guantes | Hacer un registro al sol | Tamaño/contraste/dificultad |
| Técnico en visita | Instalar QR y lograr acción autónoma | Intervenciones del técnico |
| Gina sin señal | Encontrar alternativa honesta y útil | Mensajes, fallback y frustración |
| Usuario que no quiere registrarse | Leer y salir sin bloqueo | Respeto de decisión |
| Invitado que decide guardar | Crear cuenta sin repetir elección | Persistencia de contexto |
| Sensor no compatible | Obtener lectura física sin promesas falsas | Comprensión de limitaciones |

# **XI. Decisiones pendientes y asuntos fuera de alcance**

| ID | Decisión necesaria | Criterio para aprobar |
| :---- | :---- | :---- |
| DEC-01 | Qué cuidados son públicos y cuáles requieren cuenta | Valor público, revisión técnica y permisos |
| DEC-02 | Plazo y forma de retención de selección efímera | Privacidad \+ persistencia mínima |
| DEC-03 | Qué constituye primera acción útil | Definición de evento por puerta |
| DEC-04 | Quién revisa y actualiza cada ficha sanitaria | Gobernanza editorial con fuentes |
| DEC-05 | Si se permite guardar una revisión sin tener área/lote | No forzar configuración innecesaria |
| DEC-06 | Si una placa QR no vinculada abre una ayuda pública | Riesgos de seguridad y utilidad |
| DEC-07 | Hasta qué punto se precargan guías offline | Espacio del dispositivo, fecha y acceso |
| DEC-08 | Cadencia de comunicación por especie/ciclo | Evitar fatiga y notificaciones invasivas |
| DEC-09 | Métrica institucional de “usuario activo” | Acciones con valor real verificable |
| DEC-10 | Viabilidad técnica/comercial del IoT piloto | Compatibilidad, adopción, costo y soporte |
| DEC-11 | Cómo incorporar políticas vigentes de suscripciones | Compatibilidad con backend y skill v2.4 |

## **47\. No forma parte de esta especificación**

* Recalcular tarifas, márgenes institucionales, fidelidad, impuestos o condiciones contractuales.  
* Anunciar el sensor incluido en planes de Productor o Agregador.  
* Reemplazar los módulos actuales por una aplicación nueva.  
* Implementar asistencia clínica automática o prescripciones veterinarias.  
* Dar por disponible conectividad offline total en la primera visita sin descargar la PWA.  
* Desplegar código, ejecutar migraciones de producción o alterar ramas de GitHub.  
* Certificar impacto causal del incentivo físico sin un experimento evaluado.

## **48\. Glosario operativo**

| Concepto | Definición |
| :---- | :---- |
| Beneficio inmediato | Resultado útil observable antes de completar una configuración extensa |
| Puerta de valor | Punto de entrada a una tarea relevante (cuidados, QR, Gina, etc.) |
| Primera utilidad / TTFV | Primera acción que produce beneficio definido, no primer clic ni alta |
| Microcápsula | Recompensa informativa exacta después de una acción |
| Configuración progresiva | Pedir información estructural en el momento necesario |
| Guía práctica | Contenido de manejo de animales, no tutorial del software |
| Guía operativa | Contenido sobre uso de BioCorral |
| Estado local | Dato guardado únicamente en el dispositivo |
| Outbox | Cola de operaciones pendientes de sincronizar |
| Uso recurrente | Repetición de acciones útiles en momentos apropiados al ciclo |
| Apropiación | El productor usa la herramienta por su utilidad, sin depender de obligación externa |
| Habilitación institucional | Cuenta de un beneficiario con permisos asignados; diferente de uso real |

## **49\. Fuentes y trazabilidad de decisiones**

Fuentes del proyecto consultadas para esta especificación:

* Plan Maestro de Implementación y Adopción.docx — Ruta 1, Arranque Día 1, micro-reportes días 1–21, kit, extensionistas y KPIs.  
* Anexo Técnico y Presupuestal M\&E para Convocatorias.docx — registro offline, microcápsulas, store-and-forward y seguimiento institucional.  
* Documento Maestro — Plataforma Iwage.docx — ergonomía rural, nudges, multi-rol y adopción progresiva.  
* Análisis Premortem y Matriz de Cortafuegos.docx — fatiga conductual, deterioro QR, pérdida del teléfono y riesgos offline.  
* biocorral-pricing-and-billing v2.4 / SKILL.md — reglas comerciales actuales, cuotas de Gina, kits y contratos.  
* Repositorio GitHub Camilosal/BioCorral, rama feat/jev-app-capabilities, commit b7e06efa (20 nov 2026\) — revisión estática de componentes, rutas y APIs.  
* Conversación de producto BioCorral, noviembre 2026 — hipótesis H-ADP-01 y diseño del recorrido de consulta de cuidados.

Notas de compatibilidad: los documentos maestros históricos incluyen políticas de kit, alojamiento, monetización y alcance de software formuladas en etapas previas. Este manual conserva su lógica de adopción y no sustituye la política comercial más reciente ni presupone que capacidades experimentales estén implementadas.

# **XII. Activación offline-first antes de la experiencia productiva**

## **50\. Contrato de activación segura y prueba de disponibilidad**

DECISIÓN v2.0. Toda operación que genere información privada comienza después de una autenticación inicial con conectividad y un diagnóstico afirmativo de almacenamiento local. Consultar páginas públicas, aliados y oferta informativa no equivale a iniciar el onboarding productivo. La PWA puede ofrecer instalación o “Añadir a inicio” según navegador; si el sistema no soporta instalación, debe presentar ruta alternativa segura y explicar sus límites. Ninguna opción habilita capturas offline hasta validar recursos y escritura.

| Fase / estado | Usuario | Sistema | Criterio verificable |
| :---- | :---- | :---- | :---- |
| A0 Identidad | Crear/iniciar cuenta y guardar recuperación | Asociar granja \+ permisos; no compartir credenciales | Usuario puede reabrir sesión y sabe recuperar acceso |
| A1 Acceso instalado | Añadir app al teléfono | Guía por plataforma e indicación de acceso | El ícono abre la ruta prevista en el dispositivo |
| A2 Preparación | Descargar recursos esenciales | Cache app, guías elegidas, catálogos y datos autorizados | Manifest de recursos y hash/versión comprobados |
| A3 Escritura local | Realizar registro de prueba descartable | Abrir IndexedDB, escribir, cerrar, reabrir y leer; crear outbox simulada | La misma prueba se conserva luego de recargar |
| A4 Sin señal | Activar modo avión para prueba | Abrir rutas y leer datos sin red; conservar acciones de prueba | El productor puede repetir una tarea sin internet |
| A5 Ready | Aceptar “Listo para el campo” | Persistir el diagnóstico, fecha, dispositivo y versión | Estado \`offline\_ready\` solo tras A2–A4 |
| A6 Recuperación | Consultar pendientes al recuperar señal | Sync idempotente y mostrar ACK cloud | Registros confirmados o errores reparables |

## **51\. Pantallas S16–S19 y copy de activación**

| Pantalla | Meta / contenido mínimo | Copy principal | Error/CTA |
| :---- | :---- | :---- | :---- |
| S16 Acceso seguro | Login/registro, recuperación y explicación de uso sin señal | Primero aseguremos tu granja en este teléfono. | “Para crear tu cuenta necesitamos conexión”. |
| S17 Preparar offline | Instalación PWA o alternativa, descargas por especie, almacenamiento, progreso | Guarda tus herramientas ahora para usarlas cuando no haya señal. | “Faltan recursos; reintentar descarga”. |
| S18 Comprobar campo | Test de lectura, escritura y navegación con modo avión | Hagamos una prueba corta antes de ir al corral. | “Todavía no podemos garantizar la continuidad offline”. |
| S19 Estado y pendientes | Borrador, local confirmado, en cola, enviado, conflicto | Guardado aquí; se respaldará al recuperar señal. | “Revisar 2 pendientes” / “No borrar sin resolver”. |

## **52\. Riesgos de pérdida, seguridad y reanudación**

* El servidor no respalda un dato solo por estar en IndexedDB. Estados de guardado local, pendiente, ACK y conflicto deben quedar diferenciados en todas las pantallas.  
* Revisar persistencia y cuotas: el navegador puede evictar cachés por presión de espacio, borrar datos en modo privado o al desinstalar. Se debe informar de limitaciones y priorizar sincronización cuando exista señal.  
* Persistir borradores del wizard por \`farmId\`, \`userId\`, dispositivo, versión de esquema y paso; evitar que cuentas distintas compartan información en el mismo teléfono. Permitir exportación de rescate cuando sea factible.  
* Auditar el código de cifrado local: usa Web Crypto, pero almacena material de clave en el mismo origen \`localStorage\` bajo un ámbito. No afirmar protección absoluta ante XSS, dispositivo abierto o pérdida de almacenamiento.  
* No cerrar ni borrar registros pendientes al salir de sesión sin advertencia; tras un cambio de cuenta, aislar y proteger la cola, sin abrir datos del anterior propietario.  
* No prometer Gina generativa offline. Guías, reglas deterministas y microcálculos sí pueden funcionar sin red tras descarga; servicios vivos y consultas de terceros requieren verificación conectada.

## **53\. Persistencia propuesta del asistente de tres pasos**

Antes de las tres misiones, ofrecer un selector opcional y recuperable de propósitos. Conservar M1 Predio, M2 Animales/Áreas y M3 Alimento; adaptar orden de profundización, preguntas complementarias, métricas y siguiente acción. No duplicar el wizard por perfiles.

El asistente actual crea unidades e inventario con POST /api/onboarding y exige permiso settings:manage. Para trabajar sin señal con seguridad, se necesita un contrato de borradores y sincronización que NO duplique lugares, lotes o movimientos al reintentar. Este diseño requiere una revisión profunda de transacciones, RLS y dependencias; no se obtiene solo cambiando textos.

| Operación | Persistencia local propuesta | Sync/servidor | Beneficio |
| :---- | :---- | :---- | :---- |
| Paso 1 Predio/Escala | \`onboardingDraft.predio\`, validaciones locales, resumen | Actualizar configuración idempotente por identidad de granja | Ficha inicial y contexto territorial |
| Paso 2 Animales/Áreas | Unidades locales con UUID estable y relaciones provisionales | Crear/actualizar entidad con mapeo UUID local→ID servidor | Inventario vivo y guías relevantes |
| Paso 3 Bodega | Alimento/stock/costo con procedencia y moneda | Movimiento único por mutationId, control de doble contabilización | Cantidad y autonomía si consumo es conocido |
| Cierre parcial | Checkpoint por bloque; localAck en estado independiente | Servidor devuelve ACK y reconciliación | No se pierden los avances |
| Conflictos | Mantener payload \+ causa \+ timestamp | Revisión con permiso; no descartar silenciosamente | Confianza y recuperabilidad |

# **XIII. Configuración progresiva por valor y viajes reales**

## **54\. Tres misiones Día 1 adaptadas por objetivos: los datos como resultado, no como formulario**

| Misión | Pregunta única inicial | Dato mínimo | Cápsula inmediata | Puente a Mi Red |
| :---- | :---- | :---- | :---- | :---- |
| M1 Mi granja | ¿Dónde cuidas tus animales? | Nombre/municipio, datos que ya existen reutilizados | “Ya tienes tu ficha inicial”; contexto de zona si hay datos verificados | Programas, técnicos y formación territorial |
| M2 Mis animales | ¿Qué animales tienes hoy y dónde viven? | Especie, cantidad, etapa/área cuando se conozca | Inventario vivo y primera revisión de manejo; QR disponible al vincular | Técnicos, otras granjas, servicios especializados |
| M3 Mi alimento | ¿Con cuánto alimento cuentas? | Producto, saldo, consumo conocido si aplica, costo opcional | Stock; autonomía solo si hay consumo representativo | Proveedores y abastecimiento |

Cada misión se presenta como una tarea real que el productor puede terminar o pausar. La escala, genealogía, reportes y presupuestos avanzados aparecen solo cuando la necesidad los justifique; la falta de historial anterior nunca es una barrera. Una “racha” no deberá exigir venta o mortalidad diaria a quien no realiza esas actividades.

## **55\. Recorrido de ejemplo con señal inicial y trabajo de campo offline**

| Momento | Productor | App / estado | Valor verificable |
| :---- | :---- | :---- | :---- |
| Con señal, punto de entrada | Inicia sesión, instala y descarga | Comprueba disponibilidad de rutas y escritura | Dispositivo preparado para operar |
| Sin señal, corral | Indica gallinas y número actual | Guarda unidad local, guía aplicable y vínculo provisional | Inventario inicial usable |
| Sin señal, bodega | Anota cantidad de alimento disponible | Guarda checkpoint y genera métricas posibles | Inventario concreto y autonomía condicional |
| Acción cotidiana | Registra alimento entregado | Persiste en outbox y genera MicroInsightCard marcado offline | Sabe qué registró y qué falta sincronizar |
| Oportunidad | Selecciona “Buscar alimento” | Mi Red muestra catálogo regional previamente descargado, con fecha | Opciones plausibles sin falsa disponibilidad |
| Vuelve señal | Consulta pendientes y confirma sync | Recibe ACK y actualiza fichas de aliados | Datos respaldados y recursos actualizados |

AMPLIACIÓN v2.3 · Las oportunidades se ordenarán por finalidad declarada y necesidad específica; un productor mixto podrá consultar intercambio/consumo familiar y compradores/proveedores en la misma cuenta, con relevancia explicable y sin compartir sus datos privados.

## **56\. Guías y microformación bajo esta lógica**

La biblioteca \`guide-data.ts\` enseña predominantemente el uso del software. Se añade un catálogo de cuidados revisado por especie/etapa y, como tercera capa, el catálogo versionado de la Escuela BioCorral. Las guías de cuidado y los avisos críticos son parte del valor esencial; las microlecciones y rutas ampliadas dependen de derechos de plan. Desde una misma microacción deben poder enlazarse: guía breve, MicroInsightCard, microlección descargada, actividad verificable y recurso de Mi Red, sin obligar a ver todo.

| Contenido | Momento de entrega | Condición de calidad | Acción siguiente |
| :---- | :---- | :---- | :---- |
| Ficha cuidado (agua, alimento, espacio, salud) | Al elegir especie/etapa y necesidad | Revisión técnica; advertencias; actualización/versionado | Guardar revisión o contactar técnico |
| Microguía para registrar | Solo si la primera captura genera duda | Máximo 30–120 s; tarea contextual | Completar registro |
| Guía de kit QR | Al instalar placa física | Seguridad de permisos y uso sin señal comprobado | Abrir área y registrar |
| Guía de aprovisionamiento | Cuando hay riesgo de baja cobertura documentado | Supuestos explícitos y fecha de stock | Mi Red → proveedores |
| Ficha convocatoria | Al mostrar oportunidad territorial | Vigencia, requisitos, URL fuente, estado de verificación | Guardar interés, revisar con conexión |

# **XIV. Mi Red — puerta P7 y red de oportunidades**

## **57\. Propósito y límites del portal**

Mi Red es un catálogo territorial de recursos y relaciones útiles: proveedores, granjas, técnicos, trabajadores, financiación, formación externa, programas, compradores y canales. Se vincula con necesidades inferidas prudentemente o declaradas y con las misiones de la Escuela; no reemplaza la formación propia de BioCorral ni mezcla el CRM privado con fichas públicas. Ofrece recursos pertinentes, verificados y fechados, con contacto solo mediante consentimiento.

## **58\. Siete familias de recursos y relación con módulos**

| Familia Mi Red | Disparador desde BioCorral | Registro o contexto | Resultado esperado |
| :---- | :---- | :---- | :---- |
| Proveedores e insumos | Cobertura baja, alimentación, mantenimiento | Stock, especie, municipio (autorizado) | Lista pertinente de proveedores sin promesa de stock real |
| Otras granjas/redes | Cooperación, reproducción, intercambio | Actividad y zona general compartida voluntariamente | Aprendizaje o conexión aceptada |
| Personas y servicios | Faltan operarios o apoyo técnico | Necesidad/rol; no exponer datos privados | Candidatos/servicios y solicitud consentida |
| Financiación | Mejora de instalaciones, flujo de caja | Perfil de proyecto suministrado voluntariamente | Opciones potenciales, no aprobación crediticia |
| Capacitación | Dudas de cuidado, innovación y calidad | Especies, tema, ubicación general | Microformación, SENA, universidades o aliados curados |
| Programas y proyectos | Convocatoria territorial o institucional | Requisitos explícitos y vigencia | Fichas y lista de elegibilidad por verificar |
| Mercados y canales | Producción y ventas | Disponibilidad declarada, capacidad, permisos | Posibles compradores o articuladores |

## **59\. Recorridos del portal: desde fuera y desde dentro**

| Ruta | Comienzo | Interacción clave | Destino |
| :---- | :---- | :---- | :---- |
| Pública: descubrir programa | Visitante llega a ficha pública | Ve objetivo, fuente, vigencia, cobertura y requisitos | CTA crear cuenta y preparar offline para guardar interés; no capturar antes |
| Privada: proveedor de alimento | M3 bodega o alerta de cobertura | Revisa tres proveedores cercanos del snapshot y fecha de actualización | Guardar oportunidad; solicitar contacto al reconectar |
| Privada: comercialización | Registrar huevos o venta | Explora canales con condiciones declaradas | Guardar posible comprador y resultado comercial |
| Privada: atención técnica | Guía de salud/bioseguridad | Orientación de urgencia y contacto profesional autorizado | Pedir apoyo, registrar gestión; sin diagnóstico automático |
| Institucional: aliados del proyecto | Técnico autorizado durante visita | Entrega catálogo curado por zona y cohorte | Apropiación y resultados medibles, sin coerción |

## **60\. Modelo de datos del portal y privacidad**

| Entidad propuesta | Campos mínimos | Criterio de privacidad/actualización |
| :---- | :---- | :---- |
| Ally | id, tipo, nombre público, municipio/área cobertura, estado verificación, contacto autorizado | Consentimiento del aliado; no trasladar contactos privados al portal |
| Resource | id, allyId, clase, descripción, especie, zonas, condiciones, fuente, vigencia, costo declarado | Fecha de revisión; estado vencido/no confirmado |
| Need | id, farmId, clase, prioridad, fecha, estado y contexto mínimo | Privado por tenant, no público automáticamente |
| Match | needId/resourceId, razón, score determinista, versión catálogo | Explicación clara y fuente; no elegibilidad asegurada |
| Interest/Referral | id, intención, consentimiento, actor, canal, estado cola/ACK | No compartir datos ni contactar sin acción explícita |
| Outcome | recurso visto/contactado/aceptado/resultado | No equiparar clic con resultado económico |

## **61\. Experiencia offline de Mi Red**

* Descargar paquetes regionales pequeños con fecha \`lastVerifiedAt\`, vigencia, idioma, categoría y procedencia de cada recurso. Permitir búsqueda local y marcar “Esta información puede haber cambiado”.  
* Guardar intereses en IndexedDB por granja y dispositivo. Contactar, verificar disponibilidad o tramitar solicitudes requiere conexión, autorización y confirmación; nunca afirmar que se entregó una postulación mientras está en cola.

AMPLIACIÓN v2.3 · Los ocho generadores deterministas se conservan; se propone una capa de presentación que seleccione métricas y CTA según objetivos, disponibilidad de datos y derechos. Las cifras de venta, autoconsumo, ahorro bruto y utilidad deben tener proveniencia distinta.

* Priorizar enlaces a fuentes oficiales de programas públicos y financiación. Mostrar prerequisitos y advertir que pertinencia no equivale a elegibilidad.  
* Gina puede interpretar fichas curadas cuando esté conectada, no convertirse en origen no verificado de convocatorias. El motor local ofrece coincidencias explicables basadas en necesidad, especie, zona y vigencia.

## **62\. Copy y pantallas S20–S23**

| Pantalla | Microcopy | Acción / resultado |
| :---- | :---- | :---- |
| S20 Mi Red inicio | ¿Qué necesitas conseguir o resolver para tu granja? | Elige suministros, compradores, personas, apoyo, formación o programas |
| S21 Resultados locales | Encontramos recursos que podrían servirte en \[zona\]. Última actualización: \[fecha\]. | Filtrar; ver fuente y distancia solo cuando verificadas |
| S22 Ficha recurso | Esta oportunidad parece pertinente. Revisa requisitos y vigencia antes de decidir. | Guardar; abrir fuente; contactar con consentimiento |
| S23 Necesidad guardada | Guardamos tu interés en este teléfono. Todavía no enviamos ninguna solicitud. | Ver pendientes; reintentar con señal |

# **XV. Auditoría de MicroInsightCard y evolución necesaria**

## **63\. Alcance y contrato técnico observado**

INSPECCIÓN DE CÓDIGO. Referencia \`src/components/MicroInsightCard.tsx\` (306 líneas), \`src/lib/micro-insights.ts\` (1262 líneas), \`src/components/QuickCaptureModal.tsx\` (2410 líneas) y pruebas \`tests/micro-insights.test.ts\` y \`tests/micro-insights-and-adoption-kpis.test.ts\`, rama feat/jev-app-capabilities, SHA b7e06efa. La existencia de código y tests no demuestra ejecución correcta en dispositivos rurales ni contenido técnico validado.

| Capa actual | Qué hace | Valor para Flujo B | Límite detectado |
| :---- | :---- | :---- | :---- |
| Componente visual | Tarjeta responsive, \`role=status\`, tonos positive/warning/critical/info | Recompensa visible tras una tarea | Tarjeta extensa para microacciones de onboarding |
| Payload | id, categoryLabel, tone, title, subtitle, metrics, nudgeTitle/Body | Contrato reutilizable | No define estado de fuente, estimación, sync granular ni \`farmId\` |
| Recompensa | Métricas 2–3 columnas y bloque “Cápsula de Valor” | Resultado antes del siguiente módulo | Texto normativo y supuestos mezclados con cálculo |
| Acciones | Compartir nativo/clipboard, siguiente acción, otra captura, cerrar | Enlaza capturas cotidianas | \`href\` posible en tipo, pero QuickCapture atiende solo \`mode\` |
| Persistencia | \`offline\` boolean muestra aviso | Señal de borrador local | No distingue ACK, conflicto, error y evicción |
| Hábitos | Racha/progreso en localStorage | Refuerzo de continuidad | Racha no representa siempre hábito pertinente, ni está aislada por granja |

## **64\. Inventario de ocho generadores y su conexión con misiones y Mi Red**

AMPLIACIÓN v2.1 · Las ocho familias existentes tienen un puente propuesto a la Escuela, pero ninguna debe asumir que todo usuario es elegible. El CTA «Aprender más» resuelve contenido por necesidad/especie/etapa y permiso, sin alterar los cálculos existentes de la tarjeta. Las cápsulas críticas priorizan acción inmediata y asistencia profesional antes que formación o recursos comerciales.

| Generador actual | Evento / métricas o mensaje | Momento Flujo B | Conexión Mi Red propuesta |
| :---- | :---- | :---- | :---- |
| buildEggMicroInsight | Recolección, empaque, valor estimado, HD%/merma y posible margen parcial | Primera captura de postura y hábito posterior | Compradores/canales solo si hay producción disponible declarada |
| buildFeedMicroInsight | Consumo/entrada, equivalencia bultos, autonomía condicionada, gramos/ave | M3 bodega y primera alimentación | Proveedor si cobertura real y fecha conocida |
| buildMortalityMicroInsight | Bajas, viabilidad y alerta de observación | Registro de novedad sanitaria | Técnicos/veterinarios pertinentes; priorizar urgencias |
| buildSaleMicroInsight | Ingreso, margen estimado, tipo de producto | Primera venta y análisis | Canales comerciales, cooperativas, ferias |
| buildExpenseMicroInsight | Egreso, costo/kg, centro de costo | Ingreso de costo de alimento o equipo | Proveedores/financiación si interés explícito |
| buildHealthMicroInsight | Sanidad, retiro, cadena de frío y agenda | Cuidado técnico tras dato validado | Asistencia profesional y material oficial |
| buildReproductionMicroInsight | Gestación, camada/destete, genética y crecimiento | Crías y reproducción cuando aplica | Expertos/otros criadores y formación |
| buildIncubationMicroInsight | Ciclo, volteo, eclosión y altas | Incubación por especie | Asistencia técnica y recursos incubación |

Integración observada: QuickCaptureModal importa y llama directamente cinco builders (huevos, alimento, mortalidad, gasto y venta), presenta \`MicroInsightCard\` con \`successInfo\` y atiende \`onNextAction\` solo cuando \`action.mode\` existe. Los otros tres builders están en la librería y cubiertos por pruebas, pero no se constató su consumo específico en esa ventana. Antes de afirmar cobertura productiva universal se debe rastrear cada consumidor real.

## **65\. Riesgos funcionales prioritarios encontrados en el código**

| ID / gravedad | Evidencia / problema | Recomendación de cambio |
| :---- | :---- | :---- |
| MI-01 Alta | ESSENTIAL\_DAILY\_STEPS exige huevos, alimento, mortalidad, finanzas; no aplica igual a conejos/cuyes ni a todos los días. | Definir \`habitProfile\` por especie, escala, ciclo y acciones realmente pertinentes; nunca inducir un evento de mortalidad ficticio |
| MI-02 Alta | getDailyHabitProgress fuerza mínimo 1 completado y racha 1 aun sin evidencia; estado en localStorage \`gallinero\_daily\_habit\_v1\` no está segmentado por granja. | Derivar hábito de eventos realmente guardados/ACK; separar por cuenta/tenant y declarar confirmación provisional offline |
| MI-03 Alta | Los builders \`recordDailyHabitStep\` como efecto colateral; un recomputo puede escribir hábito, y no guardan mutationId. | Hacer builders puros; registrar hábito tras persistencia exitosa con idempotencia por evento |
| MI-04 Alta | \`offline\` boolean se anuncia como “se sincronizará automáticamente” sin estado de error o conflicto. | Introducir \`syncStatus\` (local/pending/syncing/confirmed/failed/conflict), sin promesas sin ACK |
| MI-05 Alta | \`buildEggMicroInsight\` llama “Utilidad Neta Hoy” a valor comercial menos alimento; omite otros costos. | Renombrar “Margen parcial estimado (valor de huevos − alimento)” y mostrar supuestos/completitud |
| MI-06 Alta | Merma proyecta ahorro mensual con piso artificial de \$15.000; ventas pueden usar costo estimado y afirmar punto de equilibrio confirmado. | Eliminar pisos/garantías; etiqueta de escenario y provenance de costos; no afirmar rentabilidad sin costo completo |
| MI-07 Alta | Textos fijos afirman valores generales (\~70% costo alimento, caída 15%/48h, mejora incubación hasta 20%) y etiquetas normativas sin fuente validada en tarjeta. | Validación zootécnica/legal editorial por regla, especie y jurisdicción; eliminar cifras no sustentadas |
| MI-08 Media | Equivalencia unidad \`lb\` usa factor 0.5 y bultos de 40 kg como estándar universal. | Usar conversiones exactas y empaque configurable, con denominador y fecha de datos |
| MI-09 Media | MicroInsightNextAction admite \`href\`, pero QuickCapture atiende solo \`mode\`. | Unificar action dispatcher seguro para guía, QR, registrar y Mi Red, con permisos y confirmación |
| MI-10 Alta | \`whatsappText\` puede incluir ubicación, comprador y valores. \`share\` y clipboard son acciones del productor. | Mantener compartición opt-in; vista previa, minimización y control de información sensible |
| MI-11 Media | Las tarjetas muestran varias métricas/texto en contexto de primer uso. | Crear \`MicroInsightCard\` variant=compact/full; mostrar 1 resultado \+ CTA en onboarding |
| MI-12 Media | No hay contrato \`sourceId/version\`, \`assumption\`, \`confidence\`, \`expiresAt\`, \`nextAction.reason\`. | Ampliar payload con proveniencia y limitaciones verificables; no inventar precisión |

## **66\. Contrato de microcápsula v2 (propuesta compatible)**

| Campo | Estado | Regla |
| :---- | :---- | :---- |
| id / eventId / mutationId | id existente \+ ampliar | ID determinista o vinculado a registro, idempotencia y enlace de auditoría |
| categoryLabel, tone, title, subtitle, metrics, nudgeTitle, nudgeBody | conservar | Retener interfaz actual para no romper consumidores |
| valueKind | nuevo | confirmed / calculated / estimate / educational / alert |
| sourceRefs | nuevo | Entidades, fechas, guías y citas verificadas; no incluir datos innecesarios |
| assumptions, missingData | nuevo | Exponer supuestos de costo, especie, fase, consumo o margen |
| syncStatus | nuevo | local\_draft / queued / syncing / confirmed / failed / conflict |
| habitProfile | nuevo | Pertinente por especie, edad y frecuencia operativa |
| nextActions | nuevo gradual | Primary y secondary; action type \`open-guide\`, \`capture\`, \`find-resource\`, \`resume-setup\` |
| cta context | nuevo | Un paso recomendado con razón específica y consentimiento si implica compartir |
| normativeTag | conservar con revisión | Mostrar solo si catálogo normativo verificó vigencia y pertinencia |

## **67\. Ejemplos de cápsulas por los tres pasos Día 1**

| Disparador | Cápsula propuesta | CTA contextual | Prohibición de copy |
| :---- | :---- | :---- | :---- |
| Predio \+ municipio | “Ya tienes el perfil básico de tu granja. Cuando tengas conexión podemos mostrar recursos de tu zona.” | “Ver oportunidades cerca” | No inferir precisión GPS ni elegibilidad |
| 18 gallinas registradas | “Tu inventario inicial incluye 18 gallinas. Consulta qué revisar según su etapa.” | “Ver cuidados de postura” | No decir productividad prevista sin edad/datos |
| Galpón creado | “Ya tienes una ficha para este espacio. Puedes identificarlo con una placa QR.” | “Preparar mi placa” | No afirmar QR físico entregado |
| 20 kg alimento en bodega | “Tienes registrados 20 kg. Para estimar autonomía necesitamos conocer el consumo diario.” | “Añadir consumo” / “Ver proveedores” | No estimar días de cobertura sin denominador |
| 2 kg consumo \+ precio vigente | “Registraste 2 kg; costo \= precio/kg × cantidad, si el precio es válido.” | “Ver historial del alimento” | No confundir precio con costo final integral |
| Guía de agua comprobada | “Revisaste el estado del agua. Guarda tu observación para compararla.” | “Guardar revisión” | No afirmar diagnóstico de hidratación |
| Recurso Mi Red guardado | “Guardamos esta opción en tu teléfono. Confirma vigencia antes de contactar.” | “Ver oportunidad cuando haya señal” | No decir “contactado” sin envío real |

## **68\. Pruebas unitarias y de experiencia prioritarias para cápsulas**

* MI-T01: construir cápsula es puro; no incrementa hábitos ni eventos al renderizar dos veces.  
* MI-T02: un registro queued y uno ACK tienen mensajes distintos; rechazo/conflicto nunca muestra “respaldado”.  
* MI-T03: perfiles de cuyes/conejos no exigen huevos; mortalidad no es una tarea obligatoria diaria.  
* MI-T04: cambiar de granja/dispositivo/usuario aísla hábitos y resúmenes de datos privados.  
* MI-T05: fórmulas monetarias con datos faltantes indican “estimado” o “sin datos”; no inventan ahorro mínimo ni “utilidad neta”.  
* MI-T06: conversiones de unidades y empaques configurables; pruebas de conteo, redondeo y moneda.  
* MI-T07: chips normativos sin fuente validada o vigencia se omiten o identifican como orientación general.  
* MI-T08: CTA Mi Red abre catálogo filtrado con razón, pero nunca envía información a aliado sin consentimiento.  
* MI-T09: voz, accesibilidad, foco, 320 px, contraste, offline y cierre/reanudación sin repetir captura.

# **XVI. Matriz de decisión, entregables y verificación de la versión 2.0**

## **69\. Decisiones v1→v2 que sustituyen el enfoque anterior**

| Tema | Decisión v1.0 que queda reemplazada | Decisión v2.0 vigente |
| :---- | :---- | :---- |
| Registro | Login diferido hasta guardar | Identidad online inicial ANTES del onboarding operativo |
| Offline | Valor público inicial, después copiar recursos | Preparar app y probar offline antes de capturas; descubrimiento público informativo opcional |
| Wizard | Segundo paso tras primera orientación pública | Núcleo de tres misiones que generan valor durante la captura |
| Microcápsulas | Nuevas cápsulas para entrada pública | Reutilizar MicroInsightCard, corregir semántica, hábitos y estado sync |
| Red | No era una puerta formal | P7 Mi Red, contexto de necesidades y catálogo territorial |
| Métricas | TTFV desde primera puerta pública | TTFV desde primera tarea tras readiness \+ KPI propio de activación/descarga |
| Piloto | R1 cuidado público sin cuenta | Primero seguridad offline y wizard recuperable; luego cuidados y portal |

## **70\. Plan de trabajo secuencial y evidencia exigible**

| Orden / entrega | Responsable sugerido | Evidencia para aprobar | Dependencia |
| :---- | :---- | :---- | :---- |
| R0: contrato de activación | UX \+ ingeniería cliente | Prueba instalada y sin señal (Android/iOS compatibles) \+ capturas de estado | Identidad y offline actual |
| R1: drafts Día 1 | Backend \+ offline \+ QA | Reanudación, ACK, no duplicación, tenant-safe y contingencia de cierre | R0 |
| R2: MicroInsightCard v2 | Producto \+ datos \+ editorial | Tests de pureza, cálculo, perfiles de hábito y copy sensible | R1 para casos offline |
| R3: cuidados/QR/Gina | Zootecnia \+ frontend \+ IA | Fichas aprobadas, guía offline, QR seguro y Gina contextual | R0–R2 |
| R4: Mi Red | Alianzas \+ producto \+ backend | Catálogo de prueba regional, vigencia, consentimiento y contacto | Reglas privacidad \+ R0 |
| R5: piloto de productores | Campo \+ M\&E | Medición activación, utilidad, repetición y resultados de conexión | R0–R4 |

## **71\. Criterios de aceptación complementarios (AC-26 a AC-40)**

AC-26 Registro/Login y recuperación iniciales concluidos con conexión antes de crear registros productivos locales.

AC-27 Diagnóstico \`offline\_ready\` prueba rutas, catálogos elegidos, lectura y escritura de datos; la instalación sola no lo habilita.

AC-28 El wizard Día 1 se cierra y reabre offline sin perder predio, unidades ni bodega ya guardados.

AC-29 Envíos repetidos con el mismo mutationId no duplican animales, movimientos, configuraciones ni inventario.

AC-30 Identidad y datos offline quedan aislados entre cuentas y granjas en un dispositivo compartido.

AC-31 \`MicroInsightCard\` distingue valor confirmado, estimado y educativo, con origen y fecha de datos.

AC-32 Las rachas se basan en acciones relevantes por especie y no requieren mortalidad o ventas diarias.

AC-33 Una MicroInsightCard puede abrir una guía, registro o ficha Mi Red mediante dispatcher seguro.

AC-34 Los cálculos financieros no se titulan utilidad neta salvo que contemplen costos exigibles.

AC-35 Las referencias normativas solo se muestran si están revisadas, pertinentes y vigentes.

AC-36 Los recursos Mi Red cuentan con fuente, fecha de revisión, cobertura y estado de vigencia.

AC-37 Las solicitudes de contacto y el envío de datos a aliados exigen consentimiento explícito y red.

AC-38 Las fichas regionales descargadas funcionan offline e indican obsolescencia posible.

AC-39 Cuando el almacenamiento falla, la app no afirma que el dato se ha guardado.

AC-40 Se reportan por separado activación de dispositivo, primer valor, completitud de setup, sync exitoso y uso autónomo.

## **72\. Paquete de decisiones abierto y trazabilidad técnica**

* Consolidar primero \`main\` y comparar con feat/jev-app-capabilities antes de programar. En la inspección de esta sesión \`main\` b36fb58f y rama de trabajo b7e06efa divergen (dos commits solo en main, 44 en feature), por lo que la auditoría debe fijar la revisión exacta del código real.  
* Definir política oficial de instalación PWA, compatibilidad iOS/Android y continuidad offline de la sesión, incluyendo pérdida de dispositivo y recuperación en nuevos equipos.  
* Aprobar esquema de datos Mi Red, categorías, verificación de aliados y política de publicación de datos y consentimiento.  
* Aprobar revisión técnico-científica de fichas zootécnicas, claims y referencias normativas. El presente análisis identifica riesgos, no certifica reglas veterinarias ni legales.

AMPLIACIÓN v2.3 · En el grafo de descubrimiento, el objetivo declarado orienta la recomendación antes de la necesidad concreta: objetivo → necesidad → microacción → resultado → formación/práctica/red. Cambiar objetivo no borra aprendizajes ni evidencias anteriores.

* Validar métricas económicas completas para cápsulas de margen/cobertura; separar valores demostrables, escenarios y proyecciones.

## **73\. Fuentes del análisis y cambios respecto al v1.0**

Fuente primaria del diseño: BioCorral\_Flujo\_B\_Manual\_Maestro\_de\_Adopcion\_por\_Valor\_v1\_0.docx (documento de partida), preservado y revisado. Fuente para código: \`Camilosal/BioCorral\` rama \`feat/jev-app-capabilities\` SHA b7e06efa. Rutas relevantes: \`src/components/MicroInsightCard.tsx\`; \`src/lib/micro-insights.ts\`; \`src/components/QuickCaptureModal.tsx\`; \`src/components/OnboardingWizardModal.tsx\`; \`src/app/api/onboarding/route.ts\`; \`src/lib/offline/{db,offlineMirror,syncManager,crypto,telemetry}.ts\`; \`src/components/OfflineSyncStatus.tsx\`; \`src/lib/qr.ts\`; \`src/app/registro/page.tsx\`; \`src/app/api/analisis/kpis-adopcion/route.ts\`; \`tests/micro-insights.test.ts\`; \`tests/micro-insights-and-adoption-kpis.test.ts\`. Información de Mi Red: especificación propuesta a partir del enfoque y categorías expuestos por el equipo, aún no validada en producción.

# **XVII. Escuela BioCorral y descubrimiento progresivo del ecosistema (v2.1)**

DECISIÓN DE PRODUCTO. La Escuela no es un módulo separado que el productor debe recorrer para aprender la aplicación. Es la capa formativa que se revela gradualmente a partir de sus necesidades y de resultados concretos obtenidos en BioCorral. Su acceso ampliado constituye un beneficio de los planes pagos; el plan Gratis conserva formación introductoria autoguiada, guías esenciales y cápsulas pertinentes.

Esta sección es transversal y complementa, sin sustituir, los capítulos II (puertas), III (pantallas), V (cápsulas y contenidos), VII (offline y confianza), XIV (Mi Red), XV (MicroInsightCard) y XVI (desarrollo y QA). Se distinguen los elementos observados en código de los nuevos contratos PROPUESTOS.

## **74\. Modelo de descubrimiento: necesidad → capacidad → resultado → aprendizaje → red**

El eje de navegación es la necesidad del productor. BioCorral reconoce una necesidad declarada (“quiero reducir desperdicio”) o un disparador operacional verificable (una captura de alimento con autonomía calculable). El sistema selecciona una acción pequeña y una herramienta existente; después comunica el resultado mediante una cápsula y ofrece exactamente una continuación principal. La Escuela aparece cuando profundizar aporta valor, no antes.

| Etapa de descubrimiento | Pregunta que resuelve | Respuesta del producto / regla de avance |
| :---- | :---- | :---- |
| N0 · Activar y proteger | ¿Puedo trabajar aquí sin señal? | Login inicial, preparar PWA, comprobar lectura/escritura y paquete offline; impedir afirmaciones falsas de guardado. |
| N1 · Necesidad | ¿Qué necesito hacer hoy? | Tarea elegida por el productor o recomendación explicable; nunca inferir diagnósticos. |
| N2 · Capacidad | ¿Qué herramienta me ayuda? | Abrir módulo o microacción contextual con datos mínimos y permisos actuales. |
| N3 · Valor | ¿Qué gané al hacerlo? | MicroInsightCard con resultado concreto, estimación explícita, estado local/cloud y fuente cuando corresponda. |
| N4 · Aprender | ¿Cómo puedo hacerlo mejor? | Sugerir pista gratuita, microlección elegible de Escuela o ruta voluntaria, según interés y tiempo. |
| N5 · Practicar | ¿Puedo aplicarlo en mi granja? | Actividad mínima vinculada al módulo; persistir evidencia/observación sin inventar mejora. |
| N6 · Conectar | ¿Qué apoyo necesito fuera de mi granja? | Mi Red filtra por necesidad, territorio y pertinencia, mostrando vigencia de aliados y consentimiento. |
| N7 · Regresar | ¿Cuál es la siguiente acción útil? | Retomar donde quedó, consultar historial y sugerir una nueva acción relevante según ciclo real. |

Las etapas N4, N5 y N6 son optativas y no necesariamente secuenciales en una sesión. El productor puede cerrar, repetir, omitir o volver más tarde. Ninguna ruta exige completar un curso para utilizar registros críticos de producción, sanidad o finanzas.

## **75\. Mapa semántico común: necesidades, módulos, MicroInsightCard, Escuela y Mi Red**

Se propone un catálogo de relaciones versionadas. La misma necesidad puede conectar varias herramientas; una herramienta puede apoyar varias necesidades. En la interfaz siempre se presenta primero la relación más pertinente, no todos los enlaces al mismo tiempo.

| Necesidad del productor | Módulo / microacción y cápsula | Escuela: profundización pagada y práctica | Mi Red / oportunidad relacionada |
| :---- | :---- | :---- | :---- |
| Conocer qué animales tengo | Animales, lotes y ubicación → ficha \+ resumen de inventario inicial | Ruta Manejo animal: observar etapa, espacio y bienestar; comprobar ficha del lote | Técnicos y otras granjas que compartan buenas prácticas |
| Mejorar alimentación | Alimentación e inventario → consumo, bodega, autonomía estimada | Ruta Nutrición: revisar comederos, conservación, pérdidas y registrar una observación | Proveedores locales; alternativas de abastecimiento |
| Cuidar sanidad y bienestar | Sanidad / cuidados → guía validada, registro y alerta proporcionada | Ruta Sanidad: prevención, observaciones y uso del calendario; práctica documentada | Veterinarios y extensionistas verificados; formación externa |
| Registrar producción | Huevos, carne y pesajes → registro, tendencia, microreporte | Ruta Producción: identificar variación y calidad de datos | Compradores, cooperativas y canales comerciales |
| Saber si gano o pierdo | Ventas, gastos y costos → resultado confirmado o estimación etiquetada | Ruta Gestión económica: costos y lectura correcta de indicadores | Asesorías, financiación y herramientas para comercializar |
| Reproducir o incubar | Reproducción e incubación → eventos, hitos y seguimientos | Ruta Manejo reproductivo: observar etapas y registrar evidencias | Asistencia técnica, centros especializados y programas |
| Organizar personas y tareas | Personal, tareas y operación → actividades y recordatorios pertinentes | Ruta Gestión de la granja: roles, bioseguridad y protocolos de trabajo | Personal disponible y formación por aliados |
| Usar QR, sensores y offline | QR, IoT y sincronización → ficha, lectura y estado seguro | Ruta Tecnología de campo: instalar, verificar, interpretar y resolver incidencias | Técnicos de equipos y proveedores de repuestos |
| Mejorar sostenibilidad | Recursos, residuos y costos → datos de manejo y evidencias | Ruta Sostenibilidad: prácticas de mejora y registro verificable | Programas, proyectos públicos y organizaciones territoriales |
| Buscar apoyo o crecer | Planeación y Mi Red → necesidad guardada y opciones verificables | Ruta Comercialización y proyectos: preparar requisitos y documentación | Financiación, convocatorias, formación externa y nuevos aliados |

Las rutas formativas de esta matriz son propuestas curriculares, no cursos ya publicados. Los aliados, requisitos y disponibilidades necesitan catalogación y verificación territorial. No se presentan como oportunidades vigentes por el mero hecho de figurar en el mapa.

## **76\. Escuela: niveles de profundidad y derechos de acceso**

| Nivel | Propósito y formato | Derecho / restricción |
| :---- | :---- | :---- |
| L0 · Ayuda y seguridad esencial | Microcopy, señales de alerta, guías básicas revisadas y uso seguro de la app. | Accesible en funcionalidades elegibles; nunca ocultar alertas veterinarias urgentes o estado de sincronización tras un muro de pago. |
| L1 · MicroInsightCard | Resultado de una operación, breve interpretación, fuente/datos y siguiente acción. | Integrada al uso de herramientas en Gratis o pago según módulos; no consumir cupo de Gina para cálculos deterministas. |
| L2 · Formación introductoria | Pistas y lecciones básicas autoguiadas de activación y uso. | Plan Gratis según política v2.4; no sustituir el valor del producto por un curso obligatorio. |
| L3 · Microlección aplicada de Escuela | 3–7 min orientativos: objetivo, explicación, ejemplo, práctica breve y recurso descargable. | Portal ampliado para Productor y Agregador, y A medida según contrato. Duración estimada editorial, no promesa comercial. |
| L4 · Ruta formativa | Conjunto de microlecciones, actividades y evidencias vinculadas a un objetivo productivo. | Derecho del portal de Escuela según contrato; actividades posibles offline tras descarga y sincronización posterior. |
| L5 · Acompañamiento y cohorte | Bienvenida virtual, sesiones y formación colectiva vinculadas a proyectos. | Productor: acompañamiento virtual base incluido. Agregador: 20 h por cohorte según skill comercial (6 virtual \+ 8 autoguiadas \+ 6 presenciales), no por beneficiario. A medida: contrato. |

No vender la Escuela como “acceso ilimitado”, “certificación oficial” ni “formación acreditada” hasta aprobar esos alcances. Los recursos de formación de Mi Red pertenecen a aliados externos y pueden tener requisitos o costos propios; una ficha del directorio no concede automáticamente matrícula ni acceso.

## **77\. Qué significa que el usuario descubra gradualmente las capacidades**

Las funcionalidades se revelan cuando existe contexto productivo. Se evita enseñar veinte módulos en la primera sesión, pero tampoco se ocultan rutas esenciales. El productor conserva un mapa accesible de herramientas y puede explorarlas libremente; las recomendaciones contextuales son una ayuda, no una restricción.

| Señal de contexto | Sugerencia primaria | Profundización y alternativa |
| :---- | :---- | :---- |
| Cuenta activada y app offline verificada; sin datos | “Empecemos por los animales que cuidas” → misión Día 1 | Guía breve de especie; opción “Explorar herramientas” sin configurar toda la granja. |
| Especie, cantidad y primera área creadas | “Esta es la ficha de tu área” → guardar/QR | Microlección de cuidados del alojamiento, si hay interés y derecho. |
| Primer consumo alimentario registrado | “Ya sabes cuánto registraste” → MicroInsightCard | Microlección Nutrición o proveedor, solo si los datos sostienen la recomendación. |
| Varias capturas útiles con contexto suficiente | “Mira cómo cambió tu producción” → historial | Ruta Producción, sin forzar cursos ni recompensas artificiales. |
| Usuario consulta repetidamente cuidados | “¿Quieres aprender a revisar esto?” → recurso formativo | Guía básica primero; L3/L4 si tiene plan, oferta de plan sin interrumpir. |
| Solicitud expresa “quiero vender” | “Busquemos compradores por zona” → Mi Red | Microlección de preparación comercial si está disponible. |
| Pérdida de conexión o sync pendiente | “Tus registros siguen guardados aquí” → verificar outbox | No mostrar curso ni promociones; priorizar recuperación y protección de datos. |
| Riesgo sanitario relevante | “Busca asistencia profesional” → atención segura | Ficha de emergencia y contactos verificables; ninguna invitación comercial compite con la alerta. |

Motor propuesto de selección: riesgo y seguridad \> intención explícita \> tarea actual \> disponibilidad offline \> permisos \> relevancia por especie/etapa/territorio \> frecuencia/cansancio de sugerencias. Máximo un CTA principal y uno secundario; permitir “Ahora no” y recordar esa elección. Registrar la explicación de por qué se sugirió algo.

## **78\. Evolución de MicroInsightCard: de microreporte a nodo de aprendizaje**

EXISTENTE EN CÓDIGO INSPECCIONADO: src/components/MicroInsightCard.tsx representa título, tono, métricas, cápsula, estado offline, compartir/copiar y siguiente acción. src/lib/micro-insights.ts define ocho generadores: huevos, alimento, mortalidad, ventas, egresos, sanidad, reproducción e incubación. QuickCaptureModal integra principalmente huevos, alimento, mortalidad, gastos y ventas. No se verificó una asociación directa y productiva con rutas de la Escuela.

PROPUESTA: conservar el generador determinista y añadir un componente de enriquecimiento contextual que resuelva contenido educativo y oportunidades mediante IDs, evitando incrustar lógica comercial y curatorial en cada cálculo. MicroInsightCard solo debe renderizar lo que la capa de recomendación resuelva; la app debe poder mostrarla también en variante compacta.

| Campo adicional propuesto | Ejemplo / uso | Regla |
| :---- | :---- | :---- |
| valueEventId \+ mutationId | Identificar acción o captura de origen | Idempotencia; trazabilidad y relación con estado guardado local/cloud. |
| valueStatus / evidenceLevel | confirmed\_local, synced, estimated, educational | No presentar como resultado demostrado una simulación o dato incompleto. |
| contextRef | species, stage, areaId, batchId, needId | Mínimo necesario y respetar permisos por granja. |
| learningAction | lessonId, pathId, reasonCode, durationHint | Solo ofrecer tras verificar existencia y derechos; no calcular con Gina. |
| networkAction | category, region, needId, reasonCode | Mostrar vigencia de recursos; contacto con consentimiento. |
| suggestionState | shown, dismissed, deferred, opened, applied | Control de fatiga; evitar misma invitación en cada captura. |
| offlineAvailability | cached, download\_required, online\_only | Mostrar si podrá abrir recurso sin señal antes de hacer clic. |
| provenance | dataVersion, contentVersion, source/date | Vincular cálculo, fuente y fecha de revisión si aplica. |
| **Generador observado** | **Microlección Escuela que podría ofrecer** | **Práctica / puente a red** |
| buildEggMicroInsight | Medición de postura, mermas e interpretación de variaciones | Anotar causas observables; conectar con compradores o apoyo técnico, sin afirmar causalidad. |
| buildFeedMicroInsight | Reducción de desperdicio, cobertura de bodega y conservación | Inspeccionar comederos y registrar revisión; proveedores si se acerca el agotamiento. |
| buildMortalityMicroInsight | Observación sanitaria y bioseguridad básica | Recopilar información para técnico; prioridad alta a asistencia, no a venta de cursos. |
| buildSaleMicroInsight | Lectura de margen, precios y evidencia comercial | Comprobar costos incluidos; buscar canales y compradores. |
| buildExpenseMicroInsight | Costos directos/indirectos e imputación por lote | Clasificar un gasto con soporte; relacionar financiación/asesoría cuando aplique. |
| buildHealthMicroInsight | Calendario, retiros y documentación de eventos | Verificar plan revisado y derivar a profesional para decisiones sensibles. |
| buildReproductionMicroInsight | Registro de servicios, gestación, partos y destetes | Comprobar calendario y observaciones; asistencia especializada. |
| buildIncubationMicroInsight | Etapas de incubación, controles y registro de eclosión | Realizar lista de control; soporte de equipos y proveedores cuando se requiera. |

La auditoría v2.0 identifica afirmaciones económicas, normativas y umbrales que requieren revisión por expertos. Vincular Escuela no legitima automáticamente esos textos. Toda lección asociada a salud o sanidad debe pasar revisión técnica y ninguna tarjeta debe convertir un cálculo parcial en beneficio económico probado.

## **79\. Arquitectura editorial de la Escuela: unidades, práctica y trazabilidad**

Cada contenido formativo se vincula con una necesidad y una acción de BioCorral. El objetivo no es consumir videos, sino aprender una práctica que pueda aplicarse y documentarse. El material debe mantenerse ligero y permitir texto/imagen offline; el video es recurso complementario y se descarga solo a petición y con espacio suficiente.

| Entidad / bloque | Campos o componentes sugeridos | Relación con la plataforma |
| :---- | :---- | :---- |
| LearningPath | pathId, título, objetivo, perfiles, especie/etapa, prerequisitos | Agrupa microlecciones para resolver necesidad, no para explicar menús. |
| MicroLesson | lessonId, versión, derechos, duración, guion, fuentes, descarga | Se sugiere desde MicroInsightCard, guía, Gina o Mi Red según contexto. |
| PracticeTask | practiceId, instrucción breve, evidencia aceptable, riesgo | Dispara microacción/registro del módulo, no un formulario duplicado. |
| Completion / progreso | userId, tenantId, contentVersion, estados, timestamps | Guardado local y sincronizado; reanudable en dispositivo preparado. |
| ContextualLink | needId, moduleAction, insightFamily, lessonId, resourceCategory | Grafo curado, versionado y testeable; permite explicaciones del enlace. |
| ExternalTrainingResource | allyResourceId, emisor, vigencia, modalidad, cobertura, requisitos | Vive en Mi Red; no confundir con Escuela ni con derechos de suscripción. |
| EditorialReview | autor, revisor, evidencia, validez, fecha de última revisión | Obligatorio para contenidos veterinarios, nutricionales y normativos. |

Plantilla estándar de microlección: (1) pregunta de campo; (2) beneficio de aprender; (3) explicación en lenguaje sencillo; (4) ejemplo por especie/etapa; (5) demostración o lista aplicable; (6) práctica “Hazlo en tu granja”; (7) registro o comprobación opcional en el módulo; (8) cápsula de seguimiento; (9) recurso de Mi Red si existe; (10) fuentes y versión. Debe existir una salida “Volver a mi tarea” en todo momento.

## **80\. Ocho rutas curriculares iniciales y política de publicación**

| Ruta propuesta | Módulos conectados | Primer entregable editorial verificable |
| :---- | :---- | :---- |
| Manejo animal y bienestar | Animales, áreas, cuidados, QR | Microlección “Cómo revisar el espacio donde viven mis animales” \+ lista práctica. |
| Nutrición y bodega | Alimentación, inventario y costos | Microlección “Cómo identificar desperdicio en comederos” \+ registro de observación. |
| Sanidad y bioseguridad | Sanidad, calendario y registros | Microlección “Qué observar y cómo documentar cambios” revisada por especialista. |
| Producción y calidad | Huevos, carne, peso y análisis | Microlección “Cómo leer un resultado de producción” sin umbrales universales. |
| Gestión económica | Ventas, gastos y reportes | Microlección “Ingreso, costo y margen: qué sabemos y qué falta”. |
| Comercialización y red | Ventas, contactos y Mi Red | Microlección “Preparar una oferta para un comprador”. |
| Tecnología de campo | PWA, offline, QR, sensores y Gina | Microlección “Trabajar sin señal y revisar pendientes de sincronización”. |
| Sostenibilidad y mejora | Inventarios, recursos y planeación | Microlección “Detectar una oportunidad de mejora con tus registros”. |

Publicación incremental propuesta: primero una microlección válida y una práctica por ruta prioritaria, luego ampliación por especie, etapa, rol y nivel. Antes de prometer “Escuela completa” se debe aprobar el catálogo real de contenidos, su cobertura y los derechos aplicables; la matriz anterior es backlog inicial.

## **81\. Pantallas y microcopy de descubrimiento S24–S31**

| Pantalla propuesta | Momento / objetivo | Copy principal y opciones |
| :---- | :---- | :---- |
| S24 · Siguiente descubrimiento | Tras cápsula relevante, sin tapar tarea | “Ya registraste tu alimento. ¿Quieres aprender a aprovecharlo mejor?” · Ver microlección / Seguir trabajando. |
| S25 · Vista previa Escuela | Cuando el usuario desea profundizar | “En unos minutos aprenderás a revisar tus comederos. Después puedes registrar lo que observes”. · Empezar / Descargar / Ahora no. |
| S26 · Escuela según plan | Al verificar derechos | Plan habilitado: “Esta lección está incluida”. Gratis: “La guía básica sigue disponible; la formación ampliada forma parte del plan Productor”. · Ver plan / Volver a mi granja. |
| S27 · Lección offline | Durante sesión sin red con contenido descargado | “Puedes continuar sin señal. Guardaremos tu avance aquí y lo sincronizaremos después”. · Continuar / Volver. |
| S28 · Práctica de campo | Al terminar contenido breve | “Revisa tus comederos y anota lo que observaste. No necesitas terminar una clase para seguir trabajando”. · Registrar observación / Hacerlo después. |
| S29 · Aprendizaje aplicado | Tras práctica verificada, resultado prudente | “Registraste una revisión. Cuando tengas nuevas observaciones podrás compararlas”. · Ver historial / Volver a tarea. |
| S30 · Enlace Mi Red | Cuando exista necesidad concreta | “¿Quieres ver proveedores que atiendan tu zona? La información se actualizó por última vez el \[fecha\]”. · Ver opciones / Guardar para después. |
| S31 · Mi aprendizaje | Pantalla optativa de continuidad | “Continúa donde quedaste, sin perder tus actividades guardadas”. · Seguir mi ruta / Ver tareas / Cerrar. |

Regla de UX: S26 nunca bloquea una acción ya iniciada. Una oferta comercial de formación aparece después de completar la tarea o desde la biblioteca, nunca ante una urgencia sanitaria, un dato pendiente de guardar o un error de sincronización. El copy de duración del curso solo se muestra cuando el contenido está realmente publicado y medido.

## **82\. Recorridos integrados: del trabajo a la Escuela y de la Escuela a Mi Red**

### **82.1 Caso A: primera alimentación en el wizard Día 1**

1\) El productor activa cuenta, prepara teléfono y comienza M3 “Mi alimentación”. 2\) Ingresa la cantidad disponible y, si la conoce, una referencia de consumo. 3\) BioCorral guarda el borrador local y calcula autonomía solo cuando hay datos suficientes; de lo contrario muestra la cantidad inventariada sin inventar días. 4\) MicroInsightCard explica lo obtenido. 5\) Propone, si la persona lo desea, microlección Nutrición: conservación y desperdicio. 6\) La práctica invita a revisar comederos y guardar observación. 7\) Si existe necesidad de reposición, se sugiere Mi Red “Proveedores”, mostrando fecha de información y posibilidad de guardarla offline. 8\) En la próxima visita se retoma la tarea sin exigir repetir el wizard.

### **82.2 Caso B: consulta de cuidados a través de una placa QR**

1\) Con la app ya preparada, el productor escanea una placa asociada a un área autorizada. 2\) Abre la ficha del área y elige “Revisar condiciones”. 3\) Consulta guía esencial descargada (Gratis o pago) y anota un cambio observable. 4\) Recibe cápsula de verificación, no diagnóstico. 5\) Si quiere profundizar, encuentra Escuela “Manejo y bienestar” según derechos, o formación introductoria. 6\) Si necesita ayuda externa, abre técnicos de Mi Red; nunca se revelan datos privados al poseedor del QR. 7\) Registros, progreso y recursos guardados se sincronizan al volver la señal.

### **82.3 Caso C: comercialización y aprendizaje**

1\) El productor registra producción o una venta. 2\) La tarjeta muestra cantidad/ingreso y clasifica como estimación cualquier margen incompleto. 3\) Elige “Aprender a poner precio” (microlección Escuela) o “Buscar compradores” (Mi Red). 4\) La microlección enseña a reconocer costos que faltan y ofrece una práctica en el módulo financiero. 5\) Mi Red presenta canales con cobertura, condiciones y última verificación. 6\) Solo con autorización expresa se comparte información para contacto; la participación del aliado no se confunde con una venta efectuada.

### **82.4 Caso D: programa institucional y formación de cohorte**

Un extensionista apoya activación offline, observa la primera acción autónoma y registra solo evidencia pertinente. El productor puede estudiar rutas descargadas en campo; la cohorte del Agregador combina material autoguiado, sesión virtual y encuentro grupal según el convenio. La Torre de Control distingue personas activadas, que realizaron prácticas, lecciones recorridas, registros útiles y continuidad. Las 20 horas por cohorte son una condición comercial de referencia y no deben interpretarse como 20 horas exigibles a cada beneficiario.

## **83\. Política offline de la Escuela y del progreso de aprendizaje**

| Situación | Comportamiento seguro esperado | Estado / mensaje |
| :---- | :---- | :---- |
| Instalación y preparación inicial | Descargar shell, catálogo elegible y paquetes seleccionados tras autenticación. Probar lectura/escritura. | “Herramientas y lecciones preparadas para este teléfono”. Solo si readiness comprobado. |
| Usuario suscriptor sin señal | Permitir lecciones ya descargadas con permiso offline previamente validado, política de expiración razonable y límite de datos. | “Contenido disponible sin señal; avance guardado aquí”. |
| Progreso o práctica local | IDs idempotentes por usuario/granja/lección/versión y mutationId; cola de sincronización. | “Actividad guardada en este teléfono; pendiente de respaldo”. |
| Pérdida de sesión / usuario distinto | Aislar contenidos privados y progreso por cuenta/granja, bloquear acceso no autorizado y ofrecer recuperación online. | “Necesitas verificar tu cuenta al volver a tener señal”. |
| Suscripción vencida o permiso incierto | No fingir validación continua offline; usar autorización local limitada y política de gracia explícita aprobada. | “Verificaremos tu acceso al recuperar conexión”; no eliminar progreso. |
| Recurso Mi Red obsoleto | Mantener ficha descargada con fecha y advertir necesidad de verificación antes de contactar. | “La disponibilidad puede haber cambiado”. |
| Sin espacio / pérdida de IndexedDB | No afirmar que se guardó; ofrecer recuperación y diagnóstico. | “No pudimos guardar el avance; revisa el espacio antes de continuar”. |

La autorización offline de contenido pagado es PROPUESTA: token o comprobante de derecho firmado y con vigencia limitada, almacenado de forma segura y vinculado a la cuenta/granja, sujeto a revisión de arquitectura. No equivale a verificar un pago en tiempo real sin conexión. Los derechos deben reconciliarse al volver la señal; el historial de aprendizaje y las evidencias no se borran automáticamente por cambio de plan.

## **84\. Motor de sugerencias: objetivos, reglas, privacidad y gobernanza**

| Regla | Comportamiento verificable |
| :---- | :---- |
| Una sugerencia principal | Máximo un CTA recomendado después del resultado, con alternativa “Seguir trabajando”. |
| Justificar pertinencia | Guardar reasonCode: necesidad expresa, especie, etapa, módulo, datos, riesgo y territorio cuando sea consentido. |
| No multiplicar interrupciones | No repetir microlección rechazada en cada captura; cadencia y preferencias configurables. |
| No sobreinterpretar datos | Cálculos incompletos o muestras escasas se marcan “estimación” o “aún no hay datos suficientes”. |
| No usar urgencias falsas | Las invitaciones a suscripción no usan presiones, escasez inventada ni beneficios imposibles de demostrar. |
| Seguridad primero | Ante alertas veterinarias, pérdida de datos, conflicto de sync o falla crítica, suspender promociones y CTA de Escuela. |
| Consentimiento territorial | La app no comparte de forma automática datos productivos con aliados, instituciones o compradores. |
| Gina complementaria | Puede explicar y contextualizar una ruta online; sin conexión funcionan reglas y contenidos precargados, no IA generativa. |
| Perfiles heterogéneos | No penalizar por no registrar huevos, ventas o mortalidad diariamente; misión y formación se adaptan a actividad real. |

## **85\. Medición de apropiación: de ver contenido a mejorar la práctica**

| Indicador / evento propuesto | Qué representa | Qué NO permite concluir |
| :---- | :---- | :---- |
| school\_lesson\_suggested / opened | Interés en aprender tras una cápsula | No demuestra aprendizaje, progreso ni retorno. |
| school\_lesson\_downloaded | Preparación del material offline | No indica que el contenido se consumió. |
| school\_lesson\_progress / completed | Avance del contenido con versión y tiempo razonable | No demuestra que haya cambiado una práctica productiva. |
| school\_practice\_saved\_local / synced | Actividad o evidencia guardada y luego confirmada | No demuestra causalidad de mejora productiva. |
| value\_card\_viewed / next\_action\_used | Relevancia de cápsula y continuación | Clics no equivalen a apropiación autónoma. |
| network\_resource\_saved / contact\_requested | Interés y solicitud contextual al aliado | No equivale a compra, crédito aprobado, empleo ni asistencia recibida. |
| network\_connection\_outcome | Resultado declarado/verificado del contacto | Debe diferenciar autoinforme y verificación independiente. |
| independent\_repeat\_action | Segunda actividad útil voluntaria sin guía directa | Mejor proxy de apropiación, no prueba de mejora económica. |
| offline\_readiness\_verified / sync\_ack | Capacidad real de operar y respaldar | La instalación de la PWA por sí sola no demuestra disponibilidad. |

Reporte recomendado por productor y por cohorte: activación segura; primera tarea útil; primera cápsula; microlección sugerida/abierta; práctica documentada; recurso de Mi Red encontrado; contacto efectivo; repetición autónoma; sincronización exitosa. Los eventos deben limitar datos personales, respetar permisos y deduplicar el envío offline.

## **86\. Implementación incremental con reutilización del código existente**

| Orden | Reutilizar / ampliar | Entregable verificable |
| :---- | :---- | :---- |
| R0 · Derechos \+ seguridad | PWA, IndexedDB, outbox, auth y pricing v2.4 | Matriz de permisos, política de contenidos offline y readiness; no tocar producción sin revisión. |
| R1 · MicroInsight confiable | MicroInsightCard, ocho generadores, QuickCaptureModal | Separación de valores confirmados/estimados, guardado local/cloud, CTA contextual opcional. |
| R2 · Grafo de descubrimiento | OnboardingWizard, especies, módulos, guías, eventos de Gina | Catálogo need→capability→card→lesson→resource versionado y probado. |
| R3 · Escuela mínima | Biblioteca de guías, patrones editoriales, estados de cuenta | Microlecciones publicables, lector descargable, progreso local idempotente y permisos por plan. |
| R4 · Práctica y continuidad | Registros de campo, historial y telemetry | Actividad de la Escuela enlazada a módulo, sin duplicar entidades. |
| R5 · Mi Red integrada | Catálogo territorial y relaciones de necesidades | CTA desde módulo, tarjeta y lección; vigencia y consentimiento. |
| R6 · Piloto rural | QA móvil y equipo de extensión | Pruebas en modo avión, teléfono compartido, baja conectividad y evaluación de uso autónomo. |

Dependencia comercial: la Escuela pagada debe reflejar exactamente los alcances aprobados en la matriz de planes, contrato y página pública. La política v2.4 consultada diferencia Gratis \= introductoria autoguiada; Productor \= portal \+ acompañamiento virtual base; Agregador \= portal \+ 20 h/cohorte; A medida \= contrato. No inventar niveles “Premium”, certificados ni costos no aprobados.

## **87\. Criterios de aceptación adicionales AC-41 a AC-60**

AC-41 El catálogo vincula cada necesidad publicada con al menos una acción real de un módulo o guía elegible.

AC-42 La tarjeta muestra el valor de una acción sin exigir curso, red, compra o acceso a Gina.

AC-43 La microlección se propone solo si su relación con especie/etapa/necesidad existe y tiene versión aprobada.

AC-44 El motor muestra como máximo un CTA principal y registra el motivo de la sugerencia.

AC-45 Rechazar una microlección no impide operar ni produce repetición invasiva en cada captura.

AC-46 Gratis mantiene introducción autoguiada y alertas esenciales; no accede al portal ampliado sin derecho.

AC-47 Productor/Agregador pueden abrir una lección ampliada si su permiso está vigente; A medida sigue contrato.

AC-48 La aplicación no promete acceso ilimitado ni certificación externa no aprobada.

AC-49 Los materiales descargados elegibles pueden abrirse offline tras preparación y autorización válidas.

AC-50 El progreso de lectura y la práctica guardados localmente sobreviven cierre/reapertura sin señal.

AC-51 El progreso offline sincroniza de manera idempotente y no se pierde por reintentos.

AC-52 Dos cuentas/granjas del mismo equipo no comparten contenidos privados ni avances de la Escuela.

AC-53 No se afirma “respaldado” antes de confirmación del servidor; se diferencia guardado local.

AC-54 Una práctica formativa vinculada al módulo utiliza el dato registrado y no genera un registro duplicado.

AC-55 Las cápsulas críticas priorizan atención profesional/seguridad, no venta de cursos o aliados.

AC-56 Toda afirmación técnica sensible tiene fuente, versión y responsable de revisión.

AC-57 Desde una lección se puede abrir un recurso de Mi Red con filtro explicado, vigencia y zona.

AC-58 Contactar aliados requiere consentimiento y conectividad; la cola no implica envío ya realizado.

AC-59 Analítica distingue lección vista, práctica realizada y acción autónoma posterior.

AC-60 El piloto comprueba uso del recorrido completo en móvil de gama baja con cortes de señal y guardado recuperable.

## **88\. Decisiones abiertas, trazabilidad y fuentes para la v2.1**

* DEC-E01 · Aprobar el nombre, catálogo inaugural, cobertura por especie y responsables editoriales de la Escuela antes de anunciar su disponibilidad completa.  
* DEC-E02 · Aprobar contrato de contenidos por plan, acompañamiento Productor e institucional por cohorte; sincronizar pricing v2.4, landing, app y servicio de autorizaciones.  
* DEC-E03 · Definir autorización offline segura, vigencia de derechos, renovación y dispositivo compartido, sin prometer continuidad indefinida.  
* DEC-E04 · Definir quién puede producir, aprobar y retirar contenidos técnicos; integrar fuentes de veterinaria, bioseguridad, nutrición y finanzas.

AMPLIACIÓN v2.3 · El mismo IwaTag conserva identidad física estable para todas las finalidades. La tarea destacada al abrir una ficha puede variar por objetivo declarado y por rol, sin modificar lo que almacena el tag ni elevar privilegios.

* DEC-E05 · Establecer instrumento de medición de prácticas aplicadas y criterios para “aprendizaje completado” sin prometer mejoras automáticas.  
* DEC-E06 · Publicar solo recursos territoriales de Mi Red con procedencia, fecha y consentimiento. Separar contenidos propios de oportunidades externas.  
* DEC-E07 · Verificar en la rama consolidada y en staging los contratos y pantallas antes de estimar desarrollo o anunciar lanzamiento.

Fuentes de esta revisión: Manual Maestro Flujo B v2.0 (archivo de partida); skill biocorral-pricing-and-billing v2.4, references/pricing-policy.md y benefit-disclosure-contract.md (matriz de derechos de formación y condiciones institucionales); inspección estática del código \`src/components/MicroInsightCard.tsx\`, \`src/lib/micro-insights.ts\`, \`src/components/QuickCaptureModal.tsx\`, \`src/components/OnboardingWizardModal.tsx\`, \`src/lib/offline/{db,syncManager,offlineMirror,telemetry}.ts\`, rama feat/jev-app-capabilities, SHA b7e06efa. Los nombres de rutas curriculares, pantallas S24–S31, eventos y datos adicionales son propuestas, no código desplegado.

# **XVIII. IwaTags — interfaz física e IoT progresivo (ampliación v2.2)**

DECISIÓN v2.2 · Incorporar tags físicos de identificación como la primera capa tangible de interacción con BioCorral. Se utilizarán QR \+ NFC pasivo opcional \+ código visible asociados a una misma identidad lógica. No sustituyen las microcápsulas, los registros ni la Escuela: son accesos desde objetos reales a esos recursos. Los sensores de temperatura/humedad no desaparecen; pasan a la hoja de ruta de medición automática, después de validar adopción y compatibilidad.

ESTADO: propuesta de producto basada en las rutas QR, escáner, kit de campo, captura y offline inspeccionadas en main. No se verificó soporte NFC implementado ni pruebas de funcionamiento NFC en equipos reales. Esta sección prevalece sobre textos anteriores que trataban el sensor ambiental como primera tecnología física.

## **89\. Propósito, límites y criterios de decisión**

Una etiqueta física no es un sensor. En su forma pasiva, el NFC recibe energía del lector, entrega su contenido y carece de medición o telemetría automática. Un evento de lectura significa solo que se leyó un identificador; no equivale a revisar realmente animales, alimentar, limpiar ni visitar el predio. Una tarea solo se considera realizada después de una acción explícita guardada por un usuario autorizado.

Criterios de adopción: costo y facilidad de instalación bajos; sin batería ni pasarela; reutilización del QR y escáner existentes; redundancia de lectura; funcionamiento offline probado en la PWA; valor inmediato desde la ficha física; permisos multi-granja; reemplazo del tag sin pérdida del historial; posibilidad de vincular posteriormente sensores al mismo objeto digital.

## **90\. Modalidades de lectura y compatibilidad real**

| Entrada | Qué permite | Limitación y decisión UX |
| :---- | :---- | :---- |
| QR dentro de PWA | Cámara de la app → identificador → caché local → ficha y acciones. | Ruta primaria offline cuando PWA y catálogo estén preparados; verificar permisos de cámara. |
| NFC NDEF URL | Acercar teléfono y abrir un enlace corto del tag. | El sistema operativo puede abrir el navegador externo; no garantizar modo avión ni retorno a PWA. |
| NFC Web NFC | Lectura programática NDEF dentro de una web compatible. | Soporte limitado, principalmente Chrome Android compatible, con HTTPS/permiso/gesto; no depender de Safari iOS. |
| Código alfanumérico | Ingreso manual de código corto impreso en la placa. | Ruta de contingencia cuando cámara/NFC no funcionan; resolver en caché local. |
| Sensor conectado futuro | Medir temperatura, humedad, masa o consumo con su dispositivo. | Requiere hardware, protocolo, fecha/calidad de datos y ensayos propios; no lo realiza un tag pasivo. |

Regla Android/iPhone: no asumir experiencia idéntica. En iOS, una URL activada por NFC puede abrir Safari y no el almacenamiento aislado de la PWA instalada. Para el campo, ofrecer lectura QR desde la PWA ya abierta y código manual como alternativa confiable, incluso si el teléfono incorpora NFC.

## **91\. Secuencia de incorporación en el Flujo B 2.2**

| Etapa | Usuario | App y resultado |
| :---- | :---- | :---- |
| A. Cuenta y PWA | Se identifica, instala y descarga recursos donde hay señal. | Verifica estado local, permisos y descarga del catálogo mínimo. |
| B. Primera entidad | Completa la misión de área/lote o selecciona una entidad existente. | Crea o identifica el objeto digital y devuelve ficha y primer valor. |
| C. Ofrecimiento no obligatorio | Elige identificar físicamente el objeto o seguir con QR digital. | Muestra qué resuelve el tag y si el plan incluye placa física. |
| D. Vinculación | Escanea el QR, toca NFC compatible o introduce código. | Propone asociación; requiere confirmación autorizada, evitando reasignaciones accidentales. |
| E. Prueba física | Repite la lectura con el teléfono que usará en el campo. | Confirma apertura de ficha y acciones; prueba modalidad sin señal preparada. |
| F. Primera microacción | Registra alimento, huevos o revisión, según especie y rol. | Guarda dato localmente con identificador idempotente; sin duplicar ni inventar. |
| G. Cápsula y continuación | Ve MicroInsight y elige seguir, aprender o buscar apoyo. | Abre guía/Escuela según plan o Mi Red según pertinencia y conectividad. |
| H. Sincronización | Recupera señal. | Distingue pendiente/confirmado/fallido; conserva historial físico y productivo. |

La activación de una placa nueva y el primer emparejamiento con granja se realizan preferentemente en línea. Sin conexión solamente se habilita lectura de los tags ya autorizados, sincronizados y disponibles en el catálogo local del dispositivo.

## **92\. Inventario inicial de objetos etiquetables**

| Objeto | Acción útil inmediata | Puente formativo y red |
| :---- | :---- | :---- |
| Galpón / corral | Registrar alimento, huevos cuando aplique, bajas o revisión. | Cuidados específicos → Escuela manejo animal → técnicos/insumos. |
| Lote / grupo | Pesaje, sanidad, observación o historial. | Microcápsula por especie/etapa → Escuela reproducción/producción. |
| Bodega / alimento | Entrada, salida, inventario y cobertura calculable. | MicroInsight nutricional → Escuela desperdicios → proveedores Mi Red. |
| Equipo / activo | Inspección, mantenimiento, avería o fecha de revisión. | Guía técnica → práctica → servicios/repuestos. |
| Punto de bioseguridad | Checklist de ingreso, limpieza u observación. | Guía esencial gratuita → Escuela bioseguridad → técnico validado. |
| Compostaje / circularidad | Registro de manejo, evento y observación. | Práctica de sostenibilidad → aliados territoriales. |
| Estación Escuela | Abrir práctica descargada o material físico-digital. | Microlección elegible por plan y seguimiento de práctica. |
| Producto / empaque | Ficha pública de trazabilidad mínima permitida. | Canales de comercialización; separar estrictamente vista pública/privada. |

Prioridad recomendada: identificar primero recintos, grupos y puntos de trabajo; no implantar tags en animales individuales pequeños salvo estudio específico de bienestar, manejo, costos y pertinencia.

## **93\. Modelo de datos: identidad única con tres medios físicos**

PROPUESTA ARQUITECTÓNICA: crear una entidad física separada de la entidad productiva. El tag físico puede perderse o cambiarse, mientras el historial pertenece al área, lote, activo o registro de la granja; así se conserva trazabilidad al reemplazar una etiqueta.

| Entidad propuesta | Campos mínimos | Regla de integridad |
| :---- | :---- | :---- |
| physical\_tags | tag\_id opaco, código público corto, tecnología/capacidades, estado, fecha, versión. | El identificador no incluye nombre de propietario, FarmID, inventario ni datos personales. |
| physical\_tag\_bindings | tag\_id, farm\_id, target\_type, target\_id, vigencia desde/hasta, actor autorizado. | Una etiqueta tiene como máximo una vinculación activa; guardar historial de reasignaciones. |
| physical\_tag\_events | event\_id, tag\_id, tipo (read/activate/revoke), canal, device\_id seudónimo, fecha. | Lectura se mide aparte; no equivale a actividad productiva ni presencia comprobada. |
| physical\_tag\_cache | tag\_id, vínculo permitido, versión, metadatos mínimos, fecha de actualización. | Caché cifrada/segregada por granja y usuario; revocaciones se aplican al sincronizar. |
| context\_actions | target\_type, species, stage, role, action\_id, route, requisitos, prioridad. | Resolver por permisos y relevancia; no presentar huevo a cuyes o conejos. |
| capture\_mutations | mutation\_uuid, target\_id, actor, payload, estado local/ACK, timestamp. | Guardar idempotentemente; no generar una captura por solo leer la etiqueta. |
| sensor\_bindings (futuro) | sensor\_id, target\_id, protocolo, unidad, fecha, calidad. | No mezclar medición con datos de identificación ni inferir lecturas inexistentes. |

Decisión de compatibilidad: conservar el esquema \`GALLINERO:\*\` para etiquetas QR previamente emitidas, añadiendo un resolvedor v2 compatible. Los IwaTags nuevos podrán almacenar una URL breve o un payload NDEF de identificador opaco; el QR y el código impreso deben representar la misma identidad lógica. No cambiar identificadores de entidades existentes por motivos comerciales de marca.

## **94\. Activación, reemplazo y revocación del IwaTag**

* Precondición: sesión autenticada, granja activa y rol con permiso de gestionar identificaciones. Requerir confirmación explícita de la entidad destino.  
* Generar código opaco no adivinable para acceso privado, construir URL corta cuando sea apropiado, registrar estado «sin vincular» y emitir QR/código físico con la misma clave lógica.  
* Grabar NFC NDEF solo tras validar chip, longitud, lectura y comportamiento del sistema operativo. En el piloto, evitar el bloqueo irreversible de escritura; después aplicar la política antifraude que se apruebe.  
* Verificar superficie: etiquetas antimetal sobre jaulas o puertas metálicas; materiales resistentes a agua, polvo, sol y limpieza. Documentar tolerancia real y vida útil observada.  
* Probar con modo avión: primero QR leído dentro de PWA preparada y código manual; NFC solamente donde la lectura de ese dispositivo haya sido validada como offline. Registrar resultados por modelo de teléfono.  
* Reemplazo: revocar la etiqueta vieja, asignar una nueva a la misma entidad, conservar historial; mostrar advertencia si la caché offline aún no conoce la revocación.  
* No permitir que una URL pública ni un tag clonado creen una sesión ni salten autorizaciones de la API; el backend valida tenant y rol en cada operación.

## **95\. Motor contextual: de IwaTag y objetivo a módulo, MicroInsight, Escuela y Mi Red**

| Contexto de lectura | Acción de módulo | MicroInsight | Descubrimiento opcional |
| :---- | :---- | :---- | :---- |
| Galpón de ponedoras | Captura de huevos o alimento. | Cantidad/merma/valor solo con datos existentes; estado local real. | Microlección de recolección o nutrición; proveedores o compradores de Mi Red. |
| Área de cuyes | Revisión sanitaria, alimento o pesaje. | Registro pertinente, sin hábito de huevos ni obligación de reportar bajas ficticias. | Escuela manejo de cuyes; técnicos o proveedores de la zona. |
| Bodega | Salida o entrada de concentrado. | Inventario actualizado; autonomía solo con consumo verificable. | Escuela de conservación; buscar proveedores. |
| Equipo de bombeo | Observación, mantenimiento o falla. | Tarea registrada, no medición automática de consumo ni temperatura. | Guía de inspección; servicio técnico. |
| Estación Escuela | Abrir actividad descargada. | Cápsula de práctica aplicada, si se guardó evidencia. | Lección ampliada según plan; taller externo en Mi Red. |

Orden de prioridad: seguridad y fallos de sincronización \> tarea explícita \> objetivo declarado o prioritario \> necesidad reconocida \> capacidad disponible offline \> especie/etapa/rol \> elegibilidad comercial \> contenido formativo \> oferta de Mi Red. La finalidad no da permisos ni inventa datos. Máximo un llamado principal y la alternativa «Seguir trabajando»; ofrecer siempre el acceso manual a herramientas.

MicroInsightCard debe usar sus generadores deterministas actuales solo cuando los insumos de cálculo sean suficientes; debe representar el estado real de persistencia («guardado en teléfono», «pendiente», «sincronizado», «requiere atención»). Un IwaTag no cambia la fuente de la cifra y jamás convierte una estimación en resultado confirmado.

## **96\. Nuevas pantallas S32–S40 y copy listo para diseño**

| Pantalla | Momento | Microcopy / decisiones |
| :---- | :---- | :---- |
| S32 · Tu primer IwaTag | Al terminar misión Mis animales y espacios. | «Tu área ya tiene una ficha. ¿Quieres identificarla para acceder más rápido desde el corral?» → Activar etiqueta / Usar QR digital / Ahora no. |
| S33 · Elegir medio de lectura | Antes de vincular o consultar. | «Escanea el QR, acerca tu celular si admite NFC o escribe el código.» Mostrar modalidad compatible, sin falsas garantías offline. |
| S34 · Vincular a mi granja | Identificador nuevo con sesión autorizada. | «Esta etiqueta se vinculará al Galpón G-001 de \[granja\]. Confirma antes de colocarla.» → Vincular / Cancelar. |
| S35 · Prueba de campo | Al terminar vinculación. | «Prueba esta placa en el lugar donde la usarás. Después activa modo avión y vuelve a abrir la ficha desde la PWA.» → Probar / Ver ayuda. |
| S36 · Acciones del objeto | Tras lectura local autorizada. | «Estás en \[área\]. ¿Qué necesitas hacer?» Mostrar acción prioritaria, secundaria y acceso a ficha. |
| S37 · Resultado de lectura | Identificador desconocido/revocado. | «No podemos verificar esta etiqueta en este dispositivo. Conéctate para actualizarla o ingresa otro código.» No crear entidad a ciegas. |
| S38 · Registro contextual | Al escoger tarea. | «Registrando alimentación en \[área\].» Permitir corregir objeto; guardar en dispositivo con confirmación real. |
| S39 · MicroInsight y siguiente paso | Tras guardar. | «Tu registro quedó guardado en este teléfono.» → Continuar trabajo / Ver guía (o Escuela/Mi Red pertinente). |
| S40 · Reemplazar etiqueta | Cuando se pierde o se deteriora. | «Reemplazarás la placa, no el historial de esta área.» → Revocar anterior / Vincular nueva / Más tarde. |

Diseño de interacción: botones grandes, nombres locales de áreas, contraste al sol, iconografía explicable y código impreso legible. El usuario debe poder volver al contexto sin repetir especie, ubicación ni lote, pero siempre puede corregir el destino antes de guardar.

## **97\. Tres recorridos completos de campo (R7–R9)**

### **97.1 R7 — Galpón identificado y primera alimentación**

1\) Un productor activa su cuenta y prepara la PWA y catálogos con señal. 2\) En misión «Mis animales», crea el Galpón G-001. 3\) Si dispone del kit, vincula IwaTag y prueba QR/código; NFC si su móvil lo admite. 4\) En el galpón sin señal, abre escáner dentro de la PWA, lee el QR y ve la ficha. 5\) Pulsa «Registrar alimento», corrige la cantidad y guarda. 6\) Se crea mutación local UUID; la tarjeta informa el estado verdadero y el resumen seguro. 7\) Puede abrir una guía esencial, una microlección de Escuela elegible o ver en Mi Red proveedores descargados; continúa sin perder contexto. 8\) Al recuperar red verifica ACK idempotente y reconoce el cierre de su tarea.

### **97.2 R8 — Bodega, autonomía y oportunidad de abastecimiento**

1\) La bodega tiene IwaTag vinculado. 2\) El operario escanea y registra una salida real de alimento. 3\) La app actualiza el stock local; calcula días de autonomía únicamente con consumo conocido y vigente. 4\) Si la cobertura es baja, MicroInsightCard muestra un aviso prudente. 5\) La alternativa formativa ofrece Escuela «Manejo del alimento» según plan; Mi Red presenta proveedores territoriales descargados con fecha de verificación. 6\) La solicitud de contacto queda guardada como pendiente y solo se envía con señal y confirmación; no se afirma «contactado» antes del envío.

### **97.3 R9 — Estación Escuela y práctica de bioseguridad**

1\) Una etiqueta en el punto de higiene abre una guía básica descargada; el acceso esencial no depende del plan. 2\) Un productor Productor/Agregador habilitado puede abrir la lección ampliada y realizar una práctica. 3\) La app ofrece checklist y permite registrar lo observado; la simple lectura NFC no da por cumplida la práctica. 4\) MicroInsight devuelve una confirmación del registro, no una declaración clínica. 5\) Mi Red puede mostrar técnicos o capacitaciones pertinentes con vigencia. 6\) El progreso se guarda localmente y se sincroniza después de recuperar la conexión.

## **98\. Contrato offline y resolución local segura**

| Estado | Qué debe decir BioCorral | Qué debe hacer realmente |
| :---- | :---- | :---- |
| TAG\_LISTO\_LOCAL | «Esta etiqueta está preparada para uso sin señal en este dispositivo». | El vínculo local coincide con granja, permisos y ruta/catálogo descargados. |
| TAG\_NO\_DESCARGADO | «Necesitas conexión para preparar esta etiqueta por primera vez». | No resolver datos privados por suposición ni registrar entidad sin validar. |
| REGISTRO\_LOCAL | «Guardado en este teléfono. Aún no está respaldado en el servidor». | Escribir IndexedDB, emitir UUID y permitir recuperación/reintento. |
| PENDIENTE\_SYNC | «Tienes registros pendientes de sincronizar». | Mantener outbox y aplicar reintentos idempotentes. |
| CONFIRMADO | «Sincronizado con el servidor». | Mostrar solo tras ACK verificable; no por navigator.onLine. |
| REVOCACION\_NO\_VISTA | «Este dispositivo puede tener información antigua». | Al sincronizar, actualizar cache de tags y bloquear acciones revocadas. |
| NFC\_ABRE\_BROWSER | «Abre BioCorral y usa el QR o código si no tienes señal». | Mostrar alternativa robusta, especialmente en iOS. |

La prioridad offline es el flujo de QR/código dentro de la PWA ya preparada. El service worker y el caché no garantizan por sí solos que una URL NFC lanzada por el sistema operativo use el almacenamiento de esa PWA: esto se ensaya por teléfono, navegador y modo de instalación. En dispositivos compartidos deben segregarse o purgarse vínculos privados al cambiar de sesión y gestionarse cuidadosamente las llaves de cifrado local.

## **99\. Seguridad, privacidad, bienestar y cumplimiento**

* Usar IDs opacos y URLs mínimas: no escribir FarmID, inventario, nombre de trabajadores, coordenadas precisas, costos ni datos sanitarios en la memoria del tag.  
* Aplicar RBAC, tenant, estado de tag, relación vigente y permisos al abrir ficha y en cada POST: un código legible, una URL o una copia NFC nunca son credenciales.  
* Diferenciar recursos de visualización pública, como trazabilidad autorizada de producto, de paneles privados de operación; pedir consentimiento antes de exponer datos o compartir un parte.  
* Prevenir clonación/suplantación: tags NTAG básicos y QR son copiables; si se requiere autenticidad física fuerte, evaluar tecnología criptográfica específica. Nunca usarlos como prueba única de asistencia o ejecución.  
* No fijar tag al animal pequeño como práctica por defecto; preferir corral, jaula, lote o estación de trabajo, respetando bienestar animal.  
* Incluir reciclaje/reemplazo y materiales resistentes a humedad y limpieza; probar etiquetas «on-metal» en malla y equipos metálicos. Mantener prueba de lectura de campo obligatoria antes de declarar compatibilidad.  
* Si se detecta una alerta sanitaria crítica, mostrar guía segura y profesional pertinente; no priorizar venta de Escuela, kit o contacto comercial.

## **100\. Especificación del kit físico y política comercial**

| Componente | Piloto recomendado | Condición de oferta |
| :---- | :---- | :---- |
| QR digital de la entidad | Generable e imprimible desde la app. | La funcionalidad digital no debe depender de comprar un tag NFC. |
| IwaTag híbrido | QR impreso \+ código alfanumérico \+ NFC NTAG213/NDEF opcional. | Placa física incluida o vendida solo si los términos del plan/kit lo contemplan. |
| Formato de placa | Adhesivo plástico para superficies aptas, antimetal para puertas/equipos metálicos. | Homologar materiales y resistencia; no asumir un SKU universal. |
| Guía de colocación | Instrucciones legibles, prueba de lectura, reemplazo y uso offline. | El extensionista verifica el éxito de la primera acción real, no solo entrega la placa. |
| Sensor futuro | No forma parte del paquete inicial de IwaTags. | Cotización y factibilidad separadas; no prometer temperatura/humedad sin hardware. |

Tecnología candidata: NTAG213 de 13,56 MHz, NFC Forum Type 2, memoria de usuario de 144 bytes según NXP, suficiente para una URL corta o identificador NDEF. Es referencia de piloto, NO una compra aprobada ni una garantía de lectura universal. Antes de adquirir volumen: verificar proveedores, autenticidad de chip, materiales antimetal, codificación y distancia de lectura en los equipos reales.

## **101\. Hoja de ruta: del identificador al gemelo digital enriquecido**

| Fase | Función / dependencia | Criterio de salida |
| :---- | :---- | :---- |
| T0 · QR actual | Mantener \`qr.ts\`, resolver y escáner actual compatibles. | No romper códigos emitidos ni permisos existentes. |
| T1 · IwaTags v1 | Tag lógico, kit híbrido, catálogo local, asociación, reemplazo, acciones contextuales. | Funcionamiento offline de QR/código y tarea real guardada. |
| T2 · NFC progresivo | NDEF, pruebas Web NFC donde aplica, fallback iPhone/otros. | Matriz de equipos/OS y experiencia verificada; sin promesas universales. |
| T3 · Automatización contextual | Checklists, microcápsulas, Escuela y Mi Red según entidad. | Valor observado por productores; recomendaciones sin ruido. |
| T4 · Sensores conectados | Sensores ambientales, pesaje o agua con telemetría y origen de datos. | Integración validada con mismas entidades; medidas fiables. |
| T5 · Gemelo digital | Combinar registros humanos y mediciones con procedencia y calidad. | Historial trazable y diagnósticos prudentes; sin atribución automática. |

## **102\. Piloto de 12 IwaTags en Iwagé y matriz de pruebas**

HIPÓTESIS DE PILOTO, no resultado: 12 puntos físicos. Distribución inicial: 4 corrales/áreas, 2 bodega/almacenamiento, 2 equipos, 1 punto de bioseguridad, 1 compostaje, 1 estación de Escuela y 1 estación de demostración. La distribución puede ajustarse tras recorrido real y condiciones de superficie.

| Prueba | Escenario | Evidencia requerida |
| :---- | :---- | :---- |
| P1 Lectura QR offline | PWA preparada, modo avión, cámara interna de la app. | Abre entidad correcta y presenta acciones disponibles. |
| P2 Código manual | Cámara denegada o dañada; modo avión. | Resuelve mismo objeto sin pedir nueva conexión. |
| P3 NFC Android | Chrome Android compatible, permiso Web NFC o URL NDEF. | Registrar versión, modo de apertura y si conserva contexto de PWA. |
| P4 NFC iPhone | Tag NDEF y teléfono compatible. | Comprobar si abre Safari; ofrecer QR dentro de PWA para offline. |
| P5 Metal/humedad | Etiqueta en malla, puerta metálica, superficies lavadas. | Distancia de lectura, resistencia física y tasas de falla. |
| P6 Seguridad | Tag de otra granja, clonado o revocado. | No muestra datos privados ni concede acciones sin permiso. |
| P7 Outbox | Registrar sin conexión; cortar/reanudar red varias veces. | Dato recuperable; única mutación de negocio y ACK final. |
| P8 Curso/Red | Tras guardar acción, abrir guía o Escuela y Mi Red. | Sugerencia pertinente por especie, plan y estado offline. |
| P9 Pérdida/reemplazo | Extraviar tag y vincular uno nuevo. | Historial permanece en entidad; identificador antiguo revocado. |
| P10 Apropiación | Productor usa tag sin intervención de técnico en segunda visita. | Tiempo/errores/pasos y uso espontáneo con consentimiento. |

Métricas propuestas: éxito de lectura por medio y teléfono; segundos desde acercar/escanear hasta registro confirmado local; intentos fallidos; diferencia de pasos frente a navegación manual; porcentaje de uso sin técnico; duplicaciones de sincronización; prevalencia de QR frente a NFC; confusión entre guardado local y servidor; asociación entre tag, acción, cápsula y retorno en días posteriores. Ninguna meta se presenta como observada hasta hacer el piloto.

## **103\. Criterios de aceptación IwaTags (AC-61 a AC-88)**

AC-61 El onboarding ofrece IwaTag solo después de crear o seleccionar entidad productiva útil; nunca bloquea una misión por falta de hardware.

AC-62 El QR imprimible digital permanece disponible según funcionalidades base sin exigir comprar placa NFC.

AC-63 NFC, QR y código manual resuelven la misma identidad lógica y la misma entidad vinculada.

AC-64 La lectura de etiqueta no crea registros, eventos sanitarios ni evidencia de presencia por sí sola.

AC-65 El identificador físico no contiene datos productivos sensibles ni credenciales.

AC-66 El resolver comprueba tenant, usuario, rol, estado de tag y vínculo antes de cada operación privada.

AC-67 Un usuario sin permisos recibe vista pública segura o un rechazo sin revelar datos privados.

AC-68 Los QR históricos \`GALLINERO:\*\` siguen resolviendo tras incorporar IwaTags.

AC-69 PWA preparada \+ QR dentro de la app abre ficha y acción correcta en modo avión.

AC-70 La alternativa por código visible funciona offline cuando el tag estaba autorizado y cacheado.

AC-71 No se promete NFC offline universal; iPhone/Safari ofrece fallback comprobable.

AC-72 Una primera etiqueta desconocida solicita validación online, nunca crea asociación local ciega.

AC-73 La app valida que el tag está vinculado a la entidad elegida y permite corregir antes de guardar.

AC-74 Las acciones presentadas respetan especie, etapa, rol, plan y contexto de riesgo.

AC-75 El registro iniciado desde tag conserva ubicación y lote sin duplicar selección manual innecesaria.

AC-76 La captura local genera UUID idempotente y sobrevive cierre/reapertura en el mismo dispositivo.

AC-77 El estado de MicroInsight refleja confirmación local, cola, ACK o error real.

AC-78 MicroInsight no infiere sensor, diagnóstico ni ahorro económico por haber leído un NFC/QR.

AC-79 Tras una microacción se ofrece una sola siguiente acción relevante y salida «Seguir trabajando».

AC-80 Escuela ampliada se muestra según derechos; guías esenciales siguen disponibles cuando corresponde.

AC-81 Mi Red presenta vigencia y fuente y no confirma contacto sin conexión/autorización.

AC-82 El mismo dispositivo no mezcla catálogos/credenciales privados entre dos granjas.

AC-83 Se puede reemplazar o revocar un tag sin perder la historia de su entidad productiva.

AC-84 Un NFC/QR clonado no puede realizar una operación privilegiada sin sesión y rol autorizados.

AC-85 Las etiquetas piloto se ensayan en metal, humedad y al menos un dispositivo Android e iOS.

AC-86 La documentación distingue funcionalidad de identificación de futuras lecturas ambientales reales.

AC-87 Las métricas distinguen lectura física, tarea ejecutada y registro sincronizado.

AC-88 Se evalúa uso autónomo en segunda visita de campo y fallos de apertura offline sin ocultarlos.

## **104\. Decisiones abiertas y trazabilidad v2.2**

* DEC-T01 · Aprobar IwaTags como nombre de trabajo y la identidad visual del kit híbrido (QR/NFC/código).  
* DEC-T02 · Definir si la primera versión permite grabación NFC dentro de la PWA o mediante una herramienta de provisioning controlada; registrar compatibilidad.  
* DEC-T03 · Aprobar la política de vinculación, permisos, caducidad de caché, revocación y reemisión en dispositivos offline.  
* DEC-T04 · Definir nombres y materiales de etiquetas, pruebas antimetal, sellado, limpieza, costo unitario y proveedor antes de compra de volumen.  
* DEC-T05 · Confirmar qué planes incluyen hardware, a qué precio y en qué condiciones, en matriz comercial autorizada; mantener QR digital separado de la placa paga.  
* DEC-T06 · Aprobar el catálogo inicial de acciones por tipo de objeto/especie y el límite de recomendaciones de Escuela y Mi Red.  
* DEC-T07 · Verificar nuevas rutas, catálogos y esquemas contra la main vigente en staging antes de programar migraciones; no modificar producción durante esta especificación.  
* DEC-T08 · Validar consentimientos, retención, seguridad de los eventos de lectura y una definición no engañosa de «visita» o «tarea realizada».  
* DEC-T09 · Mantener la integración con sensores y gateways como backlog separado, con pruebas de telemetría y protocolos verificables.

FUENTES DEL DOCUMENTO: Manual Maestro Flujo B v2.1 (archivo base); decisión conversacional del proyecto de integrar tags físicos e IoT progresivo (22-11-2026); inspección estática del repositorio Camilosal/BioCorral, main d319c8f, de \`src/lib/qr.ts\`, \`src/app/(app)/escanear/page.tsx\`, \`src/components/EntityQrModal.tsx\`, \`src/app/api/operaciones/kit-campo/placas-qr/route.ts\`, \`src/lib/offline/offlineMirror.ts\`, \`src/lib/offline/syncManager.ts\` y \`src/components/MicroInsightCard.tsx\` (22-11-2026).

REFERENCIAS EXTERNAS DE ALCANCE TÉCNICO (consultadas 22-11-2026): NXP, NTAG213/215/216: https\://docs.nxp.com/bundle/NTAG213\_215\_216/page/topics/data\_pages.html; MDN, Web NFC API: https\://developer.mozilla.org/en-US/docs/Web/API/Web\_NFC\_API; Web Platform DX compatibilidad: https\://web-platform-dx.github.io/web-features-explorer/features/web-nfc/; web.dev, integración PWA con el SO: https\://web.dev/learn/pwa/os-integration; web.dev, instalación y almacenamiento aislado iOS: https\://web.dev/learn/pwa/detection/. Compatibilidad debe verificarse en dispositivos reales.

# **XIX. Personalización por objetivos y apropiación diferenciada (v2.3)**

DECISIÓN DE PRODUCTO · El valor depende de la finalidad declarada por la persona y, cuando aplica, de las metas que persigue un proyecto agregador. BioCorral personaliza orden, lenguaje, indicadores, cápsulas, formación y red sin cambiar los hechos registrados ni ocultar herramientas esenciales. La selección es combinable, editable y no confiere permisos; el onboarding seguro/offline de las versiones anteriores permanece intacto.

ESTADO: esta sección es una especificación propuesta. Los casos de autoconsumo y venta tienen soporte parcial observable en el esquema y endpoints actuales; el Motor de Objetivos y Apropiación (MOA), sus pantallas y sus reglas no están acreditados como implementados. La matriz final con historias de usuario requiere los IDs y categorías reales del equipo, que no estaban presentes en el documento fuente consultado.

## **105\. Razón de la personalización y reglas de diseño**

El perfil de productor, su plan comercial, las especies que maneja, el tamaño de su granja y su objetivo NO son equivalentes. Una familia puede vender excedentes; un emprendimiento puede reservar productos para el hogar; un participante de cohorte puede tener metas distintas a las del financiador. La app debe reconocer estas combinaciones sin crear menús, tablas de producción o aplicaciones paralelas.

* Primero, identidad y preparación offline comprobada. Después, propuesta breve «¿Para qué quieres criar tus animales?». Si no quiere responder, continuar con recomendaciones neutrales.  
* Finalidades múltiples con prioridad modificable. «Mixto» se deriva de seleccionar, por ejemplo, alimentación del hogar y venta, no es una categoría excluyente que impida cambios.  
* El objetivo guía recomendaciones; la tarea elegida expresamente por el usuario tiene prioridad sobre cualquier objetivo. La seguridad sanitaria, permisos y datos disponibles tienen prioridad superior.  
* Los objetivos sirven para decidir QUÉ destacar, no QUÉ permitir. La política de planes y autorizaciones de cada granja/proyecto se aplica por separado.  
* Una intención no equivale a un resultado: registró 30 huevos ≠ comió 30 huevos ≠ generó ahorro o renta neta. Toda afirmación debe referirse a evidencia apropiada.  
* Progresividad sin presión: no pedir metas numéricas, presupuesto, composición del hogar ni ventas durante el primer minuto; ofrecerlos cuando aporten valor.  
* El perfil de objetivos se versiona, se puede suspender o cambiar sin eliminar el historial ni mezclar objetivos de proyectos con preferencias personales.  
* No imponer ciclos de racha universales; diseñar hábitos por objetivo, especie, etapa, frecuencia de la actividad y rol operativo.

## **106\. Taxonomía inicial de propósitos y objetivos operativos**

Propuesta inicial (para validar con las historias de usuario categorizadas). La taxonomía será versionada y ampliable: no deducir que estas son las etiquetas finales aprobadas por el equipo. La opción «Mixto» es una vista calculada a partir de múltiples objetivos activos.

| Propósito seleccionable | Resultado esperado | Primer beneficio recomendable | Datos que se preguntan después |
| :---- | :---- | :---- | :---- |
| Alimentar a mi familia / autoconsumo | Registrar qué parte de la producción llega al hogar y apoyar continuidad alimentaria | Registro de destino y cantidad; resumen del aporte del predio | Destino, cantidad, frecuencia; demanda familiar solo si el productor desea medir cobertura |
| Vender y generar ingresos | Conocer lo producido, vendido y gastado | Producción e inventario disponibles; venta y costo real cuando haya datos | Producto, precio, comprador, costos; diferenciados de proyecciones |
| Aprender y mejorar prácticas | Aplicar técnicas útiles de manejo y registrar aprendizaje | Guía breve, cápsula y primera práctica de campo | Especie, etapa y necesidad; evidencia opcional de práctica |
| Reproducir, conservar o mejorar animales | Seguir eventos reproductivos y trazabilidad | Ficha de lote, incubación o evento con hitos | Raza, finalidad, eventos, fechas y seguimiento si aplican |
| Reducir desperdicios y mejorar sostenibilidad | Gestionar insumos, residuos y recursos | Registro de alimento, merma o residuo; interpretación prudente | Pesos, cantidades y condiciones reales |
| Organizar el trabajo o un proyecto colectivo | Coordinar roles, tareas y evidencia autorizada | Primera tarea asignada y confirmada; vista de proyecto | Roles, participantes, metas e indicadores según consentimiento |

Los objetivos de proyecto pueden utilizar categorías análogas, pero no deben sobreescribir sin consentimiento los objetivos de cada granja o persona. El catálogo visible debe caber en una pantalla; las finalidades adicionales se ofrecen en «Otro propósito».

## **107\. Descubrimiento «Mis propósitos»: preguntas, copy y bifurcaciones**

Secuencia luego del login, instalación y prueba offline (N0), antes de las misiones Día 1\. No añadir una carga extensa al momento de activación: una pantalla inicial con selección múltiple, una prioridad opcional si hay más de una, un botón para continuar y una salida para decidir luego.

| Elemento | Copy propuesto | Regla funcional |
| :---- | :---- | :---- |
| Título | ¿Para qué quieres criar tus animales? | Enunciar propósito humano, no categoría técnica |
| Ayuda | Puedes elegir varias opciones y cambiarlas más adelante. | No encasillar; persistir selección local |
| Opción A | Alimentar a mi familia | Autoconsumo / suficiencia alimentaria como intención, no logro |
| Opción B | Vender y generar ingresos | No exigir ingresos o registros de venta en ese momento |
| Opción C | Aprender y mejorar mi manejo | Habilitar guías esenciales, profundizar según plan |
| Opción adicional | Tengo otro propósito | Desplegar catálogo ampliado; texto abierto opcional |
| Prioridad, si hay varias | ¿Qué te gustaría lograr primero? | Una sola prioridad, editable; ninguna obligación de porcentajes |
| Continuar | Preparar mi primera misión | Pasa a M1/M2/M3 contextualizadas |
| Alternativa | Prefiero decidir después | Usar ruta neutral por necesidad; no bloquear captura |
| Revisión | Cambiar mis propósitos | Disponible desde configuración y ficha de objetivos |

Estados especiales: si no existe señal pero el dispositivo ya fue activado y verificado, la selección se guarda en la base local con estado «pendiente». Si alguien entra por un IwaTag, retener el contexto físico y ofrecer el selector solo si no interrumpe una acción crítica. En un teléfono compartido, el perfil se delimita por usuario y granja.

## **108\. Personalización de las tres misiones Día 1 sin duplicar el wizard**

| Misión actual | Base común que se conserva | Autoconsumo | Negocio / combinación |
| :---- | :---- | :---- | :---- |
| M1 · Mi granja | Nombre y ubicación aproximada; perfil territorial editable | Priorizar ficha del hogar y cuidados; sin pedir tamaño familiar | Contexto comercial y de territorio solo si aporta; no pedir registro formal antes de tiempo |
| M2 · Mis animales | Especie, cantidad, etapa y espacio | Mostrar inventario vivo y revisiones de bienestar; futura asignación de destino | Mostrar lotes y trazabilidad; posible diferenciación por destino hogar/venta |
| M3 · Mi alimento | Tipo y existencias actuales, consumo si se conoce | Autonomía y continuidad del suministro; costo opcional | Autonomía, costo por alimento y eficiencia cuando la base sea suficiente |
| Primera operación | Recolección, pesaje, consumo u observación contextual | Registrar destino al hogar en operaciones compatibles | Separar producción, venta efectiva y excedentes; no contar dos veces |
| Resultado | Cápsula veraz y siguiente acción | Aporte registrado al hogar, nunca suficiencia inferida | Inventario comercial, ingresos/costos confirmados o estimación etiquetada |

El mismo esquema productivo debe servir a los tres casos. Si el productor cambia de objetivo, las entidades no se recrean y la aplicación solo ajusta selección de métricas, orden de pantallas, copys y sugerencias. Los datos opcionales se solicitan contextual y gradualmente; la ausencia de un dato no se convierte en cero.

## **109\. Motor de Objetivos y Apropiación (MOA): contrato y jerarquía de decisiones**

MOA es una capa de orquestación propuesta entre el contexto autorizado del usuario/granja/proyecto y las funcionalidades existentes. No calcula producción ni sustituye los generadores. Propone qué mostrar y por qué. Puede operar offline mediante reglas y catálogo precargados, sin invocar necesariamente a Gina.

| Prioridad | Criterio de decisión | Ejemplo y efecto |
| :---- | :---- | :---- |
| 0 | Seguridad/consentimiento/privacidad/estado de sincronización | Si hay conflicto de datos o riesgo sanitario, no sugerir un curso o proveedor antes de resolverlo |
| 1 | Acción explícita del usuario | Si busca registrar venta, abrir venta aunque su meta principal sea autoconsumo |
| 2 | Elegibilidad real de acción | Permisos RBAC, estado del plan y recurso offline disponible |
| 3 | Objetivo(s) declarados y prioridad | Destacar destino hogar si el usuario así lo eligió |
| 4 | Especie, etapa, lote, contexto del área y datos confiables | No recomendar postura en corral de cuyes; no calcular margen sin costos |
| 5 | Historial de utilidad, preferencias y último rechazo | No repetir un curso rechazado en cada captura |
| 6 | Formación, práctica y red | Una propuesta principal y «Seguir trabajando» como alternativa |

Cada sugerencia se explica con un \`reasonCode\` auditable: \`objetivo\_declarado\`, \`necesidad\_explicita\`, \`evento\_operativo\`, \`especie\_etapa\`, \`territorio\_consensuado\`, \`recomendacion\_institucional\_aceptada\` o \`seguridad\`. En conflicto entre objetivos equivalentes, prevalece la prioridad elegida; de no existir, escoger tarea neutral y permitir cambiarla.

## **110\. Modelo de datos propuesto: objetivos, alcance y metas medibles**

| Entidad lógica | Campos esenciales | Reglas de gobierno |
| :---- | :---- | :---- |
| goal\_catalog | goalKey, versión, nombre, finalidad, estatus, metadatos | Catálogo versionado; no cambiar semántica retroactivamente |
| goal\_assignment | id UUID, goalKey, scopeType: farm/user/project/cohort, scopeId, prioridad, estado, origen, createdAt, updatedAt | Un objetivo puede tener varios alcances; separar declaración individual de oferta institucional |
| goal\_target | assignmentId, metricKey, meta, unidad, periodo, método, fuente, consentimiento | Opcional; jamás exigir en Día 1; distinguir intención de meta cuantificada |
| user\_story\_goal\_link | storyId real, version, goalKey, needKey, capabilityId, rol, frecuencia y condiciones | No inventar IDs; enlazar el catálogo oficial cuando el equipo lo entregue |
| goal\_evidence\_link | assignmentId, evento o registro fuente, fecha, estado local/cloud, confidence/provenance | Progreso basado en registros verificables; no doble contabilización |
| recommendation\_log | reasonCode, source, proposedAction, resultado, dismissedAt, schemaVersion | Auditoría, límites de notificación y reversibilidad sin vigilancia invasiva |
| project\_goal\_enrollment | projectId, beneficiaryFarmId, scope/consent, agreedAt, revokedAt | No usar inscripción como permiso automático para ver datos privados |

Persistencia: borradores localmente con UUID estable, \`userId\` y \`farmId\` aislados, versión de esquema y marca de última modificación. En sincronización usar idempotencia y control de conflictos; las metas del proyecto y del usuario tienen repositorios lógicos independientes. No mezclar plan comercial, rol y finalidad en una sola columna o enumeración.

Ejemplo orientativo de un perfil: \`{farmId, goals:\[{key:"hogar",priority:1},{key:"ingresos",priority:2}\], version:1, savedLocally:true}\`. Este objeto es ilustrativo: el DTO final debe alinearse con los tipos y esquemas existentes, y no almacenar información personal innecesaria.

## **111\. Integración de las historias de usuario categorizadas**

La categorización de historias realizada por el equipo es la fuente que debería alimentar la configuración final de MOA. No está incorporada de forma verificable en el documento fuente recibido, por lo que este manual NO atribuye IDs, categorías ni prioridad oficial a historias que no se pudieron inspeccionar. La matriz siguiente es el contrato requerido para importarlas, no una reconstrucción ficticia.

| Campo de la historia | Cómo debe completarse | Uso de la plataforma |
| :---- | :---- | :---- |
| storyId \+ versión | ID y versión original del inventario oficial del equipo | Trazabilidad y pruebas de aceptación |
| Actor y alcance | Productor, operario, técnico, agregador; granja o cohorte | Permisos, copy y ámbito de tarea |
| Objetivos vinculados | Uno o más goalKeys, prioridad opcional | Orden de descubrimiento |
| Necesidad y disparador | Frase propia del usuario, evento, etapa o IwaTag | Puerta y momento oportunos |
| Microacción y datos mínimos | Operación sobre módulo existente y datos suficientes | Reutilización de formularios y entidades |
| Resultado y métrica | Qué puede afirmarse con registros reales | MicroInsightCard y tablero |
| Escuela / Mi Red / Gina | Recursos con derecho, vigencia y contexto | Continuación voluntaria |
| Offline, seguridad y evidencia | Qué se ejecuta offline, permisos, ACK, idempotencia | QA, auditoría y monitoreo |

Proceso de conciliación: (1) importar catálogo oficial sin renombrar IDs; (2) mapear historias a objetivos con relaciones muchos-a-muchos; (3) marcar casos sin correspondencia en vez de forzarlos; (4) revisión por equipo de producto y de campo; (5) validar 5–10 casos reales por objetivo; (6) versionar cambios y conservar historial del catálogo.

## **112\. Evidencia actual reutilizable y límites de inferencia**

Hallazgos de lectura estática del repositorio \`Camilosal/BioCorral\`, rama \`main\`, consultada el 22-11-2026. La existencia de campos o endpoints NO certifica los flujos desplegados ni su sincronización offline específica; deben probarse en staging.

| Ruta / entidad existente | Soporte observado | Extensión propuesta v2.3 |
| :---- | :---- | :---- |
| src/db/schema.ts: eggProduction | quantityAutoconsumo y referenceUnitPrice; detalle de recolección | Cápsula de hogar con cantidad real y ahorro bruto solo si hay precio de referencia |
| src/db/schema.ts: autoconsumoLogs | Registros de autoconsumo vinculables a producción | Evidencia diferenciada de destino familiar, evitar duplicación |
| src/db/schema.ts: slaughter | destination: consumo\_propio, venta, mixto, donacion; cantidades asociadas | Resumen de destino para carne y control de no doble contabilización |
| src/app/api/produccion/huevos/route.ts | Entrada de quantityAutoconsumo, registros asociados | UX contextual de destino y validación de reconciliación al editar |
| src/app/api/produccion/sacrificio/route.ts | Distribución de destino y valor de referencia condicionado | Mostrar consumo/ventas separados sin equipararlos a flujo de caja |
| src/lib/onboarding.ts y OnboardingWizardModal | Escala, especies, unidades, wizard Día 1 | Objetivos aparte de escala; pantalla opcional antes de misiones |
| src/components/MicroInsightCard.tsx / src/lib/micro-insights.ts | Cápsulas y ocho generadores de actividad | Enriquecedor de presentación por objetivos, sin duplicar cálculo |
| src/lib/offline/\* | Datos/catálogos y outbox | Persistir perfil y cambios de meta localmente; sincronización y aislamiento |

Diferenciar con rigor: cantidad cosechada ≠ cantidad destinada ≠ cantidad consumida; venta planeada ≠ venta efectiva; ahorro bruto frente al precio de referencia ≠ utilidad; beneficio alimentario ≠ logro nutricional/suficiencia sin datos sobre necesidades y consumo del hogar.

## **113\. MicroInsightCard adaptada a objetivos: contrato de visualización y ocho generadores**

Evolucionar la tarjeta mediante un \`presentationAdapter\` separado del generador determinista. El motor recibe resultado base, objetivo(s), destino de producción, estado de datos y permisos; selecciona métricas existentes o construye métricas derivadas únicamente con insumos confirmados. No convierte una hipótesis en un dato medido ni modifica montos de registros.

| Generador actual | Autoconsumo: valor pertinente | Negocio: valor pertinente | Mixto / regla |
| :---- | :---- | :---- | :---- |
| Huevos | Cantidad destinada al hogar; tendencia de recolección | Inventario comercial y valor de referencia etiquetado | Hogar \+ disponible/venta sin sumar dos veces |
| Alimentación | Stock y autonomía conocida; continuidad del cuidado | Costo y eficiencia con insumos suficientes | Mostrar cobertura y gasto por separado |
| Mortalidad | Inventario vivo y alerta de bienestar | Pérdida productiva sin rentabilidad ficticia | Prioridad sanitaria para todos |
| Venta | Evento comercial si se produjo, aun cuando priorice hogar | Ingreso real y estimación de margen etiquetada | No penalizar al que no vende a diario |
| Gasto | Costo de sostener animales y necesidades de abastecimiento | Centros de costo, efectivo invertido | Separar costo hogar, comercial y compartido si la imputación existe |
| Sanidad | Cuidado esencial, advertencia y seguimiento | Igual protección de retiro y bioseguridad | No cambiar reglas críticas según objetivo |
| Reproducción | Renovación de parvada, bienestar y calendario | Planificación de lotes, reemplazos y reposición | Actividad pertinente por especie y finalidad |
| Incubación | Calendario y crías para uso familiar | Calendarización y alta en inventario para venta | La incubación no implica destino de venta |

Contrato adicional propuesto: \`goalContext\` (goalIds y prioridad); \`metricProvenance\` (confirmado/estimado/no disponible); \`destinationBreakdown\` cuando exista; \`recommendedAction\` (máximo una); \`reasonCode\`; \`goalContribution\` (ninguna, evidencia de actividad o avance medido); \`storageState\` (borrador local, pendiente, ACK, conflicto); \`schoolResourceId\` y \`networkResourceId\` opcionales. La capa original puede conservar \`metrics\`, \`nudgeTitle\`, \`nudgeBody\` y \`nextAction\` para compatibilidad.

Rachas/hábitos: sustituir checklist universal por \`habitProfile\` por especie, ciclo y propósito. El gesto de registrar bajas solo es pertinente si hay un evento, no una tarea que deba suceder diariamente; tampoco exigir postura a cuyes o ventas al productor de autoconsumo.

## **114\. Tres versiones de una misma cápsula: ejemplo de 30 huevos**

| Contexto declarado y dato real | Texto principal propuesto | Lo que NO se afirma |
| :---- | :---- | :---- |
| Hogar: 30 huevos recolectados; 30 asignados explícitamente al hogar | Registraste 30 huevos para el hogar. Tu historial puede ayudarte a observar el aporte de cada recolección. | No afirmar consumo efectivo, cobertura nutricional ni ahorro monetario sin precio/consumo |
| Negocio: 30 huevos recolectados; cantidad disponible para comercializar registrada | Registraste 30 huevos. Consulta cuántos tienes disponibles y registra una venta cuando ocurra. | No tratarlos como ingreso, venta efectuada ni utilidad neta |
| Mixto: 30 huevos recolectados; 12 al hogar y 18 para venta en este ejemplo | Asignaste 12 huevos al hogar y 18 para comercializar. Puedes consultar cada destino sin duplicar producción. | No sumar 30 \+ 12 \+ 18 como 60 ni inferir ingresos de la reserva |

Ejemplo editorial ficticio, no dato de una granja. Si no existe un registro confiable de distribución, la tarjeta debe preguntar el destino opcionalmente o limitarse a la producción total; no asumir el destino por el objetivo declarado.

## **115\. Escuela: rutas formativas derivadas de objetivos, no de planes como finalidad**

La Escuela mantiene tres niveles: guía/cápsula esencial; formación introductoria autoguiada en Gratis según política; Escuela aplicada ampliada y rutas para Productor/Agregador según contrato. La finalidad declarada determina el orden de descubrimiento de contenido elegible, nunca la concesión de derechos de acceso.

| Objetivo | Formación que se sugiere después del primer valor | Práctica vinculada | Salida opcional hacia Mi Red |
| :---- | :---- | :---- | :---- |
| Alimentar el hogar | Calidad y conservación de huevos, manejo animal familiar, continuidad de abastecimiento | Registrar destino de una recolección y observar una práctica de higiene | Intercambio permitido, extensión y capacitación local |
| Generar ingresos | Costeo básico, inventario comercial, presentación y canales de venta | Registrar una venta real y comprobar precio/costos cuando existan | Compradores, asociaciones, servicios y financiación verificable |
| Combinado | Separación de autoconsumo y excedentes, asignación de gastos compartidos | Registrar destinos distintos en una misma jornada | Recursos familiares y comerciales sin duplicación |
| Aprender/experimentar | Ruta específica de especie, observación y validación de hipótesis | Bitácora o práctica vinculada a un registro | Universidad, extensionista o centro de formación |
| Proyecto/cohorte | Buenas prácticas por proyecto, capacitación técnica y evidencias permitidas | Ejecutar práctica con consentimiento y registrar estado | Aliados territoriales del proyecto con requisitos propios |

Ninguna microlección es un prerrequisito para operar la granja; no se requiere ver videos para registrar producción. Descargas selectivas y progreso local con ACK posterior. Rechazar/posponer un curso no reduce el derecho a recibir alertas de seguridad.

## **116\. Mi Red: oportunidades según necesidad y objetivo, con consentimiento**

Un objetivo puede elevar la relevancia de una familia de recursos, pero no debe ocultar categorías accesibles ni crear resultados comerciales ficticios. Las fichas siguen indicando fuente, fecha de verificación, cobertura territorial, requisitos y disponibilidad de contacto.

| Objetivo / señal | Sugerencia posible | Limitación / advertencia |
| :---- | :---- | :---- |
| Autoconsumo \+ pregunta sobre manejo | Extensionistas, redes de intercambio, formación y proveedores | No equiparar intercambio informal con oferta comercial formal |
| Negocio \+ producción disponible para vender | Compradores y canales de venta por especie y territorio | Mostrar condiciones; no asegurar compra ni precio |
| Mixto \+ escasez de alimento real | Proveedores que cubran zona, programas de apoyo | No compartir inventarios privados sin consentimiento |
| Proyecto institucional \+ interés de productor | Recursos vinculados al convenio y programas externos | La afiliación no garantiza elegibilidad ni acceso a datos personales |
| Cambio de finalidad a comercial | Ruta de preparación de oferta, asesoría y mercado | No activar cobros ni contacto externo automáticamente |

Si no hay conexión, mostrar solo directorio precargado con fecha y advertencia de vigencia no confirmada. Guardar interés localmente. Enviar mensajes o solicitudes a un tercero requiere acción explícita del productor y estado de confirmación separado del guardado local.

## **117\. IwaTags y Gina: misma entrada, recomendaciones contextualizadas**

El QR/NFC/código sigue resolviendo una identidad física estable; el objetivo se consulta en el contexto autorizado de la app, no se escribe en el tag. El Galpón G-001 puede mostrar «Registrar recolección destinada al hogar» a quien así lo prioriza y «Registrar disponibilidad comercial» a quien vende, siempre con acceso completo a acciones compatibles y sin inventar tipo de lote.

Gina, si existe conexión y cupo, puede explicar en lenguaje sencillo por qué una actividad contribuye a un objetivo o cómo una persona podría modificar su ruta; sin conexión, el motor usa reglas deterministas, guías y datos descargados. Ningún objetivo permite que Gina diagnostique una enfermedad, garantice una convocatoria o comparta datos sin consentimiento.

## **118\. Agregadores: separar objetivos institucionales, personales y compartidos**

El gestor de proyecto puede declarar metas de cobertura, formación, producción, adopción o comercialización para una cohorte, pero cada granja conserva su autonomía y sus propios objetivos. El agregador puede proponer una ruta de actividades o formación; la aceptación de un objetivo compartido debe ser explícita, y el acceso a registros depende del contrato, rol y consentimiento específico.

| Nivel | Quién lo declara | Qué se puede mostrar | Qué NO debe ocurrir |
| :---- | :---- | :---- | :---- |
| Proyecto agregador | Gestor autorizado / contrato | Metas, plazos, requisitos, actividades y tableros de cohorte | Imponer automáticamente ventas, autoconsumo o prácticas a todos |
| Beneficiario/granja | Productor titular o autorizado | Propósitos y prioridades de su operación | Convertir rol/plan en finalidad sin preguntar |
| Objetivo compartido | Acuerdo documentado por ambas partes | Indicadores permitidos para la intervención | Exponer costos, hogar o producción privada sin permiso |
| Reporte de cohorte | Sistema bajo reglas de acceso y anonimización pertinente | Avance agregado con denominadores y cobertura explícitos | Inferir éxito de seguridad alimentaria por número de logins |

Ejemplo ilustrativo: un programa de 100 familias busca mejorar acceso a alimentos e ingresos. Una familia elige hogar, otra negocio, otra ambos. El proyecto puede reportar participación y resultados documentados por finalidad, sin afirmar que todos deben vender ni tomar el enrolamiento como equivalencia de logro. Las metas de proyecto y las metas personales se conservan en registros separados.

Recomendación de diseño: \`projectGoals\` (propuestos), \`farmGoals\` (declarados), \`acceptedSharedGoals\` (subconjunto aceptado). Los tableros del agregador distinguen usuarios inscritos, activados offline, primera utilidad, repetición autónoma y avances con evidencia, cada uno con denominador y cobertura válidos.

## **119\. Pantallas S41–S51 y microcopy de objetivos**

| Pantalla | Qué resuelve | Microcopy y salida principal |
| :---- | :---- | :---- |
| S41 · Mis propósitos | Selección múltiple tras readiness | «¿Para qué quieres criar tus animales?» · «Continuar» / «Prefiero decidir después» |
| S42 · Prioridad flexible | Orden para múltiples objetivos | «¿Qué te gustaría lograr primero?» · «Podrás cambiarlo» |
| S43 · Primera misión recomendada | Puente a wizard Día 1 | «Para ese propósito, empecemos por...» · «Hacer mi primera tarea» |
| S44 · Inicio orientado | Inicio sin menús saturados | «Hoy puedes avanzar con...» · «Explorar herramientas» |
| S45 · MicroInsight por finalidad | Interpretar resultado sin confusión | «Esto registraste» \+ «Así se relaciona con tu propósito» |
| S46 · Destino de producción | Separar hogar, disponible y venta real | «¿Qué parte irá al hogar?» · «Dejar por definir» |
| S47 · Mis avances | Metas opcionales y evidencia | «Tu objetivo está en progreso» · diferenciar datos y metas |
| S48 · Proyecto del agregador | Definir metas y rutas grupales | «Qué busca el proyecto» \+ «Qué datos se requerirían» |
| S49 · Objetivo compartido | Aceptar o rechazar participación | «Esta meta es una invitación del proyecto» · «Aceptar» / «No participar» |
| S50 · Cambiar mis propósitos | Transición sin pérdida de historial | «Tus registros anteriores se conservarán» |
| S51 · Resumen de cohorte | Monitorear cobertura y resultados autorizados | «Activación» distinto de «Uso autónomo» y «Resultado documentado» |

Todas las pantallas deben tener alternativa accesible, uso con conectividad limitada, textos de confianza en sincronización, tamaño táctil adecuado, y CTA único principal. Los permisos del rol y la política de planes se validan antes de mostrar una acción ejecutable.

## **120\. Recorridos R10–R15: seis viajes representativos**

### **120.1 R10 — Hogar / suficiencia alimentaria como propósito**

1. Con señal, la persona crea cuenta, prepara PWA y verifica una tarea en modo avión. Selecciona «Alimentar a mi familia» (o decide después).  
2. M2: registra 12 gallinas ponedoras y la ubicación. BioCorral crea ficha/inventario y ofrece una revisión de manejo, no una calculadora de rentabilidad obligatoria.  
3. En el galpón escanea IwaTag/QR; abre recolección y registra 20 huevos. Si conoce la distribución, asigna 15 al hogar, 5 quedan con destino pendiente u otro destino válido.  
4. MicroInsight informa «15 huevos destinados al hogar» y distingue producción total de consumo efectivo. Si no hay precio de referencia, no muestra ahorro monetario.  
5. Escuela ofrece conservación de huevos; Mi Red muestra asistencia o formación territorial. La próxima tarea es un registro pertinente, no ventas forzadas.

### **120.2 R11 — Comercialización y rentabilidad**

6. El productor selecciona «Vender y generar ingresos»; conserva las mismas M1/M2/M3, priorizando lotes y disponibilidad comercial.  
7. Registra recolección de 30 huevos; la app muestra disponibilidad, no ingreso. Cuando ocurre una venta, captura cantidad, precio y comprador si corresponde.  
8. MicroInsight de venta informa monto cobrado/registrado y margen únicamente si hay costos suficientes y su calidad es conocida; si no, lo etiqueta como estimación o no lo calcula.  
9. Escuela sugiere costeo y comercialización; Mi Red lista compradores con vigencia explícita, sin garantizar compra.

### **120.3 R12 — Destinos mixtos en una misma jornada**

10. La persona elige hogar e ingresos; selecciona una prioridad pero ambas finalidades permanecen activas.  
11. Registra 30 huevos, 12 destinados al hogar y 18 al circuito comercial como ejemplo. La suma de destinos debe coincidir con la producción disponible, sin doble conteo.  
12. La tarjeta muestra 12 para el hogar \+ 18 para comercialización; no presenta 18 como venta confirmada.  
13. Desde Mi Red puede encontrar comprador; desde Escuela puede estudiar distribución, almacenamiento o costos. Cambia prioridad sin volver a crear los lotes.

### **120.4 R13 — Agregador y objetivos no idénticos**

14. Gestor configura proyecto y posibles objetivos de cohorte; declara qué indicadores puede solicitar de manera justificada.  
15. Cada beneficiario activa identidad propia, prepara su dispositivo y elige su finalidad. Ve sugerencias del proyecto como invitaciones, no como imposiciones.  
16. Quien acepta un objetivo compartido recibe misiones relacionadas; la app limita datos visibles al agregador por acuerdos y RBAC.  
17. El gestor observa indicadores agregados: activación, primera utilidad, uso independiente y evidencia disponible. Las familias sin ventas no aparecen como «incumplidas» por ese hecho.

### **120.5 R14 — Cambiar de autoconsumo a comercialización**

18. Tras varias semanas, la familia desea vender excedentes. Entra a «Mis propósitos» y añade «Generar ingresos».  
19. La app conserva producción, ubicaciones y autoconsumo histórico; no reescribe destinos pasados ni crea nuevo wizard.  
20. Propone, voluntariamente, configurar precio/costo, mostrar existencias vendibles y consultar canales comerciales.  
21. Cuando haya transacciones reales, agrega indicadores de ventas. Lo anterior sigue en el historial y es trazable por periodo/objetivo.

### **120.6 R15 — El mismo IwaTag con dos objetivos distintos**

22. Dos personas autorizadas leen el mismo IwaTag de la bodega. El tag resuelve una sola ubicación/entidad.  
23. Quien prioriza autoconsumo ve autonomía alimentaria si hay consumo conocido; quien prioriza negocio ve existencias y costos pertinentes.  
24. Ambos conservan acceso a las tareas permitidas, se aplican los mismos permisos de la granja y se distingue registro guardado local de ACK del servidor.

## **121\. Offline-first del perfil de objetivos y resolución de conflictos**

| Situación | Comportamiento obligatorio |
| :---- | :---- |
| App activada y sin señal | Permitir modificar objetivos locales y continuar misiones con perfil cacheado; guardado local ≠ respaldo en servidor |
| Dispositivo aún no preparado | No afirmar que el selector y el perfil sobrevivirán desconexión; ofrecer preparación/reparación |
| Cambio de objetivo y varias cuentas | Separar almacenamiento, claves y colas por usuario/granja; no mostrar perfil ajeno |
| Dos cambios concurrentes | Resolver por versión/updatedAt y revisión explícita de conflicto; no sobrescribir en silencio |
| Migración de catálogo | Mapear goalKey antiguos a nuevas versiones sin romper registro histórico |
| Borrar app o perder teléfono | Informar límites del almacenamiento local; reconciliar con servidor tras autenticación cuando sea posible |
| Recursos Escuela/Mi Red offline | Mostrar copia y fecha de vigencia; no confirmar cupos/contactos mientras esté offline |

Las reglas de MOA, el catálogo básico, especies, guías y objetivos autorizados deben descargarse selectivamente durante readiness. La primera operación con propósito nuevo puede guardarse como borrador; si depende de entidades aún no sincronizadas, resolver dependencias local→servidor de forma idempotente.

## **122\. Métricas de objetivos y medición de apropiación, sin causalidad ficticia**

| Indicador posible | Evidencia válida | Advertencia |
| :---- | :---- | :---- |
| Aporte al hogar | Cantidad asignada explícitamente al hogar y periodo | No equivale automáticamente a cantidad ingerida |
| Cobertura alimentaria | Producción disponible \+ necesidad familiar explícita validada \+ periodo | No inferir nutrición o seguridad alimentaria por contar animales |
| Ahorro bruto de autoconsumo | Cantidad destinada x precio de referencia trazable | No es utilidad; no omitir costo del alimento ni usar valor inventado |
| Venta efectiva | Registro de venta real y monto/fecha | Disponibilidad comercial no es venta |
| Margen / rentabilidad | Ingresos y costos imputados suficientes, método publicado | Señalar margen parcial o estimación |
| Progreso de aprendizaje | Lección \+ actividad real completada | Consumo de contenido no prueba cambio de práctica |
| Objetivo compartido alcanzado | Meta cuantificada \+ registros verificables \+ consentimiento | Inscripción no es logro |
| Apropiación | Segunda tarea útil voluntaria, sin guía directa | No equivale por sí sola a mayor producción |
| Preparación offline | Prueba de lectura/escritura y sincronización posterior | Instalar PWA ≠ funcionar offline |

Eventos adicionales propuestos: \`goals\_prompt\_shown\`, \`goals\_selected\_local\`, \`goals\_priority\_changed\`, \`goals\_synced\_ack\`, \`goals\_skipped\`, \`goal\_revised\`, \`goal\_recommendation\_seen\`, \`goal\_recommendation\_accepted/dismissed\`, \`goal\_evidence\_linked\`, \`goal\_progress\_viewed\`, \`project\_goal\_proposed/accepted/rejected\`, \`goal\_conflict\_detected\`. Adjuntar \`schemaVersion\`, \`scopeType\`, \`reasonCode\`, flags de offline, y datos mínimos; nunca enviar composición del hogar o detalles financieros sensibles en analítica genérica.

## **123\. Riesgos de producto, campo y evaluación**

| Riesgo | Consecuencia | Cortafuego propuesto |
| :---- | :---- | :---- |
| Encasillar al productor en autoconsumo/comercio | Misiones irrelevantes, abandono | Selección múltiple, prioridad opcional, edición sin pérdida |
| Confundir meta del agregador con interés del hogar | Pérdida de confianza, presión indebida | Objetivos separados y consentimiento explícito de compartidos |
| No distinguir producción y destino | Doble conteo, indicadores engañosos | Validaciones de cantidad, trazabilidad de flujos |
| Presentar «ahorro» como utilidad | Decisiones económicas equivocadas | Proveniencia, precios de referencia y costos visibles |
| Prometer suficiencia sin evidencia | Impacto ficticio | Necesidad familiar validada y métricas de cobertura explícitas |
| Personalizar sin datos o offline incompleto | Interrupción y pérdida de confianza | Ruta neutral, borrador local y prueba real |
| Demasiados CTAs y cursos | Cansancio o rechazo | Una sugerencia principal, control de frecuencia, «Seguir trabajando» |
| Objetivos como permisos | Bloqueos o divulgaciones impropias | Separar goals de RBAC y plan de suscripción |
| Perfil antiguo en móvil compartido | Exposición de datos | Scope por usuario/granja y revisión de logout |
| Historias de usuario sin mapeo oficial | Reglas inventadas difíciles de validar | Importar IDs y decisiones reales; trazar pendientes sin rellenar |

## **124\. Hoja de ruta, responsables y entregables para implementación**

| Fase | Alcance y reutilización | Evidencia exigida |
| :---- | :---- | :---- |
| P0 · Modelo y objetivos | Validar taxonomía con historias reales; esquema goals y permisos; UX S41–S43; persistencia local | ADR/contrato, mapeo oficial, pruebas de cambio y aislamiento |
| P0 · Wizard por objetivos | Conservar M1–M3; adaptar prioridad, copy y siguientes pasos; ruta neutral | Prueba de 3 recorridos completos offline con reanudación |
| P1 · MicroInsight y destinos | Adaptador del resultado; autoconsumo, venta y mixto, procedencia de métricas | Unit/integration QA, no doble conteo, origen de cifras |
| P1 · Hábitos y panel | Metas optativas, hábitos por especies y objetivos, historial | Misma entidad con distintos objetivos sin regresión |
| P2 · Escuela y Mi Red | Relaciones goal→necesidad→contenido/aliado, recursos offline | Una propuesta pertinente, consentimientos, vigencia |
| P2 · Proyectos agregadores | Metas proyecto y opt-in compartido, tableros por cohorte | RBAC, reportes con denominadores válidos |
| P3 · Gina/IwaTags y piloto | Contexto mínimo autorizado, reglas offline y experiencias de campo | Prueba real de teléfonos, conectividad y apropiación autónoma |

Responsables sugeridos: producto y campo aprueban taxonomía y lenguaje; técnico revisa bienestar por especie; diseño valida comprensión; backend define scope, idempotencia y relaciones; frontend integra wizard/card; datos valida indicadores; legal/comercial valida permisos y alcance de formación y proyectos. No migrar producción sin aprobación.

## **125\. Criterios de aceptación AC-89 a AC-120**

AC-89  El selector «Mis propósitos» aparece tras readiness y no bloquea la primera misión si se omite.

AC-90  La persona selecciona varios objetivos y puede indicar una prioridad sin porcentajes obligatorios.

AC-91  «Mixto» emerge de combinaciones y no obliga a migrar a otra aplicación o cuenta.

AC-92  Los objetivos pueden editarse posteriormente conservando todas las operaciones anteriores.

AC-93  Rol, plan, especie, escala, objetivo y estado de permiso son atributos diferentes.

AC-94  Selección y cambios se guardan localmente, con estados explícitos de sync y reanudación.

AC-95  La selección local se aísla por usuario/granja en dispositivos compartidos.

AC-96  La sincronización de objetivos es idempotente y no duplica asignaciones.

AC-97  Conflictos de prioridades concurrentes no sobrescriben silenciosamente.

AC-98  Sin objetivos declarados, la aplicación conserva una ruta neutral útil por necesidad.

AC-99  M1, M2 y M3 permanecen y aprovechan sus entidades; solo cambia el énfasis y profundización.

AC-100  El usuario puede abrir cualquier módulo permitido aunque su objetivo no lo recomiende.

AC-101  El mismo IwaTag conserva identidad física y permisos bajo distintos propósitos.

AC-102  MicroInsight destaca métricas pertinentes sin modificar registros productivos base.

AC-103  Una cantidad recolectada no se presenta como cantidad consumida sin destino/evidencia.

AC-104  La cantidad comercializable no se presenta como venta ni ingreso efectivos.

AC-105  La suma de destinos no excede disponibilidad, sin doble contabilización.

AC-106  Un ahorro bruto usa cantidad y precio de referencia reales o queda como no calculable.

AC-107  Una utilidad/margen solo se muestra cuando existen costos y método suficientes; las estimaciones se etiquetan.

AC-108  El perfil de hábito por especie y objetivo no exige ventas ni mortalidad diaria.

AC-109  Escuela se recomienda según objetivo, pero los derechos los determina el plan y el contrato.

AC-110  Una guía esencial y una alerta crítica no se ocultan por objetivo o paywall.

AC-111  Mi Red filtra por finalidad y territorio consentido, con fuente y vigencia de cada recurso.

AC-112  No se envían solicitudes ni datos productivos a terceros sin acción y consentimiento explícitos.

AC-113  Gina no es necesaria para que las reglas mínimas funcionen offline.

AC-114  Agregador puede definir objetivos de proyecto sin forzar los individuales.

AC-115  Objetivos compartidos exigen aceptación/rechazo explícitos y permisos de acceso independientes.

AC-116  El reporte de cohorte separa inscritos, preparados offline, activados, repetidores autónomos y metas con evidencia.

AC-117  Cambiar de autoconsumo a comercialización no invalida el historial ni recrea la granja.

AC-118  Los eventos nuevos distinguen finalidad declarada, acción útil y resultado real sin exponer datos sensibles.

AC-119  Las historias de usuario se enlazan por ID y versión oficial; ninguna categoría ausente se inventa.

AC-120  Una prueba rural con usuarios hogar, negocio, mixto y agregador verifica aprendizaje, reversibilidad y no pérdida de datos.

## **126\. Decisiones abiertas, trazabilidad y cambios respecto de v2.2**

* DEC-O01 · Recibir la clasificación real de historias de usuario del equipo; conservar IDs y categorías originales antes de aprobar el mapeo.  
* DEC-O02 · Aprobar las etiquetas del selector, su orden, traducciones rurales y si se muestra una selección inicial recomendada por proyecto.  
* DEC-O03 · Acordar la unidad de personalización: intención del usuario, propósito de cada granja y objetivos de cada proyecto; validar escenarios multi-granja.  
* DEC-O04 · Definir metas opcionales y sus unidades: consumo destinado al hogar, kilos/huevos, ingresos o periodos, sin equivalencia nutricional inventada.  
* DEC-O05 · Validar campo por campo el soporte real de autoconsumo, venta, destinos y edición en las seis especies.  
* DEC-O06 · Aprobar el mecanismo de aceptación de objetivos institucionales y qué evidencia puede agregarse o publicarse.  
* DEC-O07 · Determinar tratamiento de cambio de objetivos offline y política de conflicto si hay varios dispositivos.  
* DEC-O08 · Acordar reglas por objetivo y cadencia de recomendaciones/Escuela/Mi Red; conservar capacidad de opt-out.  
* DEC-O09 · Verificar en staging todas las rutas, control de roles, planes y almacenamiento antes de escribir migraciones o desplegar.  
* DEC-O10 · Validar con productores reales la comprensión de «hogar», «venta», «excedentes» y «avance de objetivo» para evitar sesgos o expectativas engañosas.

TRAZABILIDAD. Base documental: Manual Maestro de Adopción por Valor v2.2 (22-11-2026), que preserva capítulos I–XVIII, sus derechos comerciales y su estudio de IwaTags. Contexto de producto: conversación del equipo sobre categorización de historias y objetivos del productor/agregador (22-11-2026). Verificación estática adicional del repositorio BioCorral en main: \`src/db/schema.ts\`, \`src/app/api/produccion/huevos/route.ts\`, \`src/app/api/produccion/sacrificio/route.ts\` y \`src/lib/onboarding.ts\`. El documento Google Docs cargado por el usuario corresponde a v2.1; no sustituye las ampliaciones v2.2. El catálogo oficial de historias no fue adjuntado: queda requisito explícito para especificación final.

# **Anexo A. Instrucción de implementación para Codex (consolidada v2.3)**

CODEX v2.3. Revisa el Documento Maestro completo; preserva el alcance v2.2 y ejecuta el capítulo XIX de objetivos sin crear tres aplicaciones ni perfiles mutuamente excluyentes. Verifica main y staging antes de cambiar código. Extiende wizard Día 1 con «Mis propósitos» opcional, guardado local/reanudación e interoperabilidad de objetivos individuales y de proyecto; adapta MicroInsightCard, Escuela, Mi Red, Gina e IwaTags mediante reglas con explicabilidad. No prometas nutrición, ahorro o rentabilidad sin datos. Preserva permisos RBAC/tenant, política de planes, compatibilidad QR, offline e idempotencia. Implementa pruebas AC-89–AC-120 y presenta PR, evidencias y riesgos; no despliegues ni migres producción sin autorización.

| DEFINITION OF DONE v2.3Una cuenta activada y PWA preparada permiten abrir un IwaTag mediante QR dentro de la app o código manual sin señal; cuando el equipo lo permita, NFC abre el mismo objeto. La microacción se guarda localmente, genera una MicroInsightCard veraz y sincroniza sin duplicarse. Escuela y Mi Red aparecen como opciones pertinentes según permisos y conectividad. Ni la simple lectura ni la posesión de la etiqueta otorgan permisos ni simulan registros o mediciones. Además, el usuario puede seleccionar, combinar, omitir o modificar objetivos sin pérdida de datos; las misiones y MicroInsight se personalizan sin inventar resultados; los objetivos de proyectos se gestionan por separado y se respetan consentimiento, tenant y RBAC. |
| :---- |

# **Anexo B. Plantilla para catalogar y vincular historias de usuario reales**

Propósito: importar la categorización existente sin alterar su nomenclatura. Solo deben registrarse IDs oficiales, narrativas y criterios que el equipo haya confirmado; los ejemplos de este manual son recorridos editoriales y no reemplazan las historias fuente.

| ID oficial | Rol y narrativa original | Objetivo(s) asociado(s) | Misión \+ cápsula \+ evidencia |
| :---- | :---- | :---- | :---- |
| PENDIENTE DE FUENTE | Importar la historia y su versión exacta | Mapear goalKey(s) según revisión de producto | Definir microacción y métrica validada |
| PENDIENTE DE FUENTE | Importar próxima historia sin fabricar código | Identificar objetivo personal o de proyecto | Validar datos mínimos, offline y permisos |
| PENDIENTE DE FUENTE | Mantener las categorías existentes del equipo | Permitir varios objetivos y prioridad | Relacionar Escuela, Mi Red, Gina e IwaTags si corresponden |

Checklist de importación: cotejar corpus completo de historias; mapear objetivo principal y complementarios; revisar que ninguna tarea obligatoria surja solo de un supuesto; convertir el mapeo en pruebas de aceptación; documentar divergencias en un ADR; publicar una versión nueva de la taxonomía sin reescribir el historial previo.