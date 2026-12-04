# Plan integral de BioCorral

**Resultado esperado.** Una sola marca de producto, dos recorridos públicos con una acción concreta para cada audiencia y una licencia Organización con seguimiento de campo verificable para proyectos de seis meses o más.

## Decisiones de producto

- **BioCorral** es el nombre de la aplicación y de sus superficies públicas, comerciales y operativas. Usar `biocorral` en identificadores técnicos que admitan minúsculas. Gina conserva su nombre y se presenta como la asistente de BioCorral. Actualizar las referencias a las marcas anteriores cuando designen el producto. En autorías, contratos y facturación, usar la identidad que corresponda al titular o emisor.
- **Organización** incluye la Torre de Control y los reportes de cohorte para proyectos con una duración contratada de **seis meses o más**. El configurador permite actualmente 3, 6 y 12 meses. Mantener los tres plazos. A 3 meses se muestra el alcance aplicable y el requisito para acceder al seguimiento de cohortes. La condición aplica a ambas prestaciones.
- Mantener **Gratis, Productor, Organización y A la medida**. Aplicar la nueva condición al catálogo y a la política de acceso. Conservar el tarifario y revisar el costo de prestar el nuevo alcance con Operaciones antes de ofrecerlo como disponible.

## Orden de ejecución

| Prioridad | Entrega | Responsables propuestos | Condición de salida |
| --- | --- | --- | --- |
| P0 | Inventario de marca y línea base de producción | Producto y Operaciones | Commit público identificado, mapa de superficies y enlaces, servicios activos y dependencias, respaldo y procedimiento de vuelta atrás |
| P0 | Publicar BioCorral en el origen activo y renombrar repositorio y contenedores | Ingeniería, Operaciones y Diseño | Marca visible y operativa en la infraestructura real, con cuentas, QR, sincronización y enlaces existentes funcionando |
| P1 | Ordenar los recorridos públicos y completar el lanzamiento editorial de H01 | Producto, Diseño, Ingeniería y Editorial | H14 y H16 sirven como primeras acciones. H01 funciona sin registro y recibe visitas de A1 y A3 antes de distribuir M01 |
| P1 | Conectar el formulador con la preparación del seguimiento y su presupuesto | Ingeniería, equipo de proyectos y Editorial | H11 amplía H16 con indicadores y metas. H12 reutiliza H15 para armar el presupuesto. Cada recurso tiene un destino público acorde con su disponibilidad |
| P1 | Implementar Torre de Control y reportes de cohorte | Ingeniería, Producto y equipo de proyectos | Prueba con una cohorte de ejemplo y un proyecto piloto. Acceso correcto para 3, 6 y 12 meses, exportación y aislamiento entre organizaciones |
| P1 | Publicar el alcance institucional e incorporar el anexo de seguimiento | Comercial, equipo de proyectos y Editorial | Configurador, ficha, propuesta, contrato, plan activo y soporte muestran las mismas condiciones |
| P2 | Ampliar Bitácora y conectar guías y calculadoras por especie | Editorial, Diseño y revisión técnica | Cada pieza tiene una decisión concreta, un visual cuando aporta y un siguiente paso que funciona |
| P2 | Publicar el alcance Open-Core y pasar los enlaces públicos al dominio de BioCorral | Titular, Ingeniería y Operaciones | Artefactos y licencias verificables, dominio definitivo configurado, redirecciones por URL y continuidad de accesos y datos offline |

Cerrar primero el inventario y la identidad en el sitio vigente. Avanzar en paralelo con H01 y el diseño institucional. Publicar la oferta completa al habilitar y verificar las dos prestaciones. Los seis meses son el plazo mínimo del proyecto contratado.

## 1. Cambio de marca de punta a punta

| Superficie | Trabajo |
| --- | --- |
| Web y aplicación | Actualizar textos y marca visual, portada, páginas auxiliares, acceso, ayuda, Planes, CRM y contactos públicos. Incluir título de instalación PWA, iconos, metadatos, Open Graph, JSON-LD, recursos multimedia y estados de error. Actualizar piezas que tienen el nombre incrustado en la ilustración, audio o video |
| Repositorio y automatización | Renombrar el repositorio actual `Camilosal/El-Gallinero` a `Camilosal/BioCorral` si el nombre está libre. Actualizar clonado, remotos de despliegue y worktrees, CI, referencias a acciones reutilizables, badges, paquetes, imágenes de registro y enlaces a releases. Preparar las actualizaciones de consumidores antes del cambio. Conservar el historial del repositorio |
| Infraestructura | Publicar `biocorral-app` como imagen y operar `biocorral-web` como contenedor público. Aplicar el prefijo a los servicios auxiliares del producto tras identificar sus consumidores. Documentar qué contenedor, imagen y commit atienden el túnel activo. Revisar nombres de Compose, tareas programadas, monitoreo, backups y configuración de proxy |
| Canales y documentos | Actualizar manuales, enlaces del portal de formación, cartas y plantillas, anexos, PDF, correos y notificaciones futuras, identidad visible de Gina en Telegram y referencias de soporte. Actualizar en origen los enlaces controlados y resolver los enlaces antiguos de materiales ya distribuidos, incluidas placas QR, invitaciones y descargas |
| Compatibilidad | Inventariar identificadores de datos, volúmenes, sesiones, integraciones, webhooks, caché y almacenamiento offline. Para los nombres internos que deban migrar, separar cambio de marca de cambio de identificador. Definir mapeo y retirada por identificador, validar una actualización real con registros pendientes y conservar compatibilidad con instalaciones anteriores durante la transición |

**GitHub e infraestructura.** Actualizar referencias directas al nuevo repositorio y mantener libre el nombre anterior para conservar las redirecciones. Los flujos que llaman a una acción del repositorio necesitan actualizar su referencia. En el host aparecen instancias distintas en `4327` y `4329`. Confirmar el destino del túnel en cada corte y comprobar desde la URL pública el commit servido. Vincular los recursos existentes de datos y colas al cambiar el nombre de Compose, y confirmar que solo una instancia de cada tarea programada queda activa. Probar el retorno a la imagen y al destino anteriores antes del cambio. [Guía de GitHub para renombrar un repositorio](https://docs.github.com/en/repositories/creating-and-managing-repositories/renaming-a-repository)

**Dominio y enlaces.** Mostrar BioCorral en el sitio vigente `app.iwage.co` desde el primer corte. Proponer `biocorral.iwage.co` como dominio canónico para que el nombre aparezca en los enlaces nuevos. Tras confirmar el dominio definitivo, moverlo en un corte posterior con HTTPS y redirecciones 301 o 308 desde cada enlace web antiguo a su destino equivalente. Mantener el origen anterior para QR, invitaciones y otros enlaces impresos. Probar inicio de sesión, recuperación, callbacks y webhooks con sus consumidores. La instalación offline guarda datos por origen, por lo que el paso al dominio nuevo requiere sincronizar y verificar primero los pendientes en el origen anterior. [Guía de Google para migrar URLs](https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes)

## 2. Organización, Torre de Control y reportes de cohorte

La auditoría encontró un configurador de Organización y un flujo de consulta. El catálogo marca la Torre y los reportes como no disponibles. La configuración del plan indica que falta aplicar el padrón de beneficiarios y la administración multipredio. Estas son las primeras dependencias de la entrega. [Catálogo de prestaciones](../src/lib/pricing/catalog.ts) · [Configuración del plan](../src/app/%28app%29/configuracion/plan/page.tsx)

### Alcance funcional

| Entrega | Alcance inicial |
| --- | --- |
| Activación y permisos | Vincular licencia activa, organización, proyecto, fechas, cohortes y granjas participantes. Administradores asignan supervisores a proyectos o cohortes. El equipo de granja conserva sus permisos habituales. El servidor aplica el plazo contratado y el ámbito de cada rol a la vista, los datos y las descargas |
| Torre de Control | Comparar activación y regularidad de registros entre granjas autorizadas. Mostrar última actividad y pendientes de seguimiento con filtros por proyecto, cohorte y período. Permitir que el gestor identifique a quién acompañar y que registre el seguimiento previsto para ese caso |
| Reporte de cohorte | Entregar una vista por período y un CSV verificable en la primera versión. Incluir inscritos, granjas activadas, granjas que registraron, cumplimiento de la rutina definida y cobertura del dato. Mostrar fechas de corte, definiciones, denominadores y faltantes. Incorporar PDF si el piloto lo necesita para informes formales |
| Anexo de monitoreo y evaluación | Definir línea base, metas por cohorte, fuentes, periodicidad, responsable y qué mide cada indicador. Diferenciar señales de adopción de resultados productivos. Incluir una muestra con datos sintéticos y explicar qué requiere autorización de acceso o información de campo adicional |
| Configurador | Mostrar alcance junto a la duración elegida, usando la cotización existente. A 3 meses, explicar el mínimo. A 6 y 12, mostrar ambas prestaciones incluidas cuando estén habilitadas. Si falla el cálculo, permitir reintentar y enviar la consulta con los parámetros escogidos, conservando el estado de la selección |

Usar como fuente de acceso la duración comprometida y las fechas de vigencia del proyecto registrado. Una selección en el simulador informa el alcance estimado. Si un proyecto se amplía, aplicar la condición desde la fecha efectiva de la ampliación validada. Revisar contratos en vigor con Comercial antes de cambiar accesos. En **A la medida**, documentar lo que se habilita en el contrato correspondiente.

**Criterios de aceptación.** Probar una Organización a 3, 6 y 12 meses, un proyecto vencido, una ampliación, un usuario Productor y un supervisor de otra organización. Verificar que el CSV y el tablero coinciden para el mismo filtro, que las métricas denominan sus períodos y que los datos personales se limitan a lo que requiere el rol autorizado. Validar el flujo con una cohorte piloto y un cierre de período.

**Texto para publicar al habilitar la función.** «En proyectos de 6 meses o más, la licencia Organización incluye la Torre de Control y los reportes de cohorte. Revisa qué granjas empezaron a registrar, cuáles mantienen la rutina y dónde hace falta acompañamiento».

Antes de la activación, presentar el alcance como previsto y dirigir a **Consultar la licencia Organización**. Tras validar la demostración y el anexo, incorporar **Ver la Torre de Control** y **Descargar el anexo de seguimiento** con destinos reales. Describir el acompañamiento, el kit QR y la logística según el alcance de la propuesta y las condiciones de cada proyecto.

## 3. Web pública y recorridos

| Audiencia | Recorrido | Señal de éxito |
| --- | --- | --- |
| Productor | **Tengo una granja** → ver una acción en el campo → probar una herramienta → empezar con su primer registro | Puede ver un resultado antes de abrir una cuenta y entiende cómo registrar varias especies desde la misma herramienta |
| Gestor de proyectos | **Gestiono un proyecto** → ver cómo la formación se convierte en una práctica en el predio → abrir el formulador o mirar el seguimiento → configurar Organización | Puede formular una intervención y entender cómo una práctica, su registro y su seguimiento sostienen el trabajo después de la formación |

- Conservar el hero breve y visual. Bajo él, conectar el portal de formación con una práctica de campo y mostrar la secuencia **aprender → practicar → registrar → revisar**. Presentar Gina, QR o tags, registros sin conexión, análisis, hábitos, aprendizaje, registro multiespecie y conexión con fuentes externas en dos filas de cuatro en escritorio y dos tarjetas por fila en móvil. Mostrar fuentes concretas cuando su integración esté disponible.
- Mantener la granja 3D como un momento del recorrido. Usar un título de acción como **Sigue un día de trabajo en la granja**. Los iconos abren la tarjeta correspondiente y muestran el nombre al pasar el cursor o recibir foco. En móvil, permitir tocar para abrir la tarjeta. Usar ilustraciones de las acciones en la portada.
- En Gina y en el bloque de hábitos, sumar una escena complementaria a los ejemplos de texto. Para Gina, ubicar a la persona en un predio con las manos ocupadas y mostrar cómo pasa de la nota de voz a revisar lo capturado. Para hábitos, representar cómo el equipo retoma una tarea en distintos momentos y decide qué revisar en el siguiente turno. En **Antes de empezar**, ilustrar un primer recorrido por la granja y qué conviene preparar. Mantener el CTA de práctica concreto, por ejemplo **Calcula para cuántos días alcanza el alimento**.
- Mantener el formulador P1–P7 como flujo por propósito, con una decisión por paso, guardado de avance y ayuda contextual. Los bancos de actividades, supuestos y acciones de sostenibilidad se gestionan en **Configuración de la granja → Catálogos** y se usan desde el paso correspondiente; verificar que esta versión llegue al origen público. En Herramientas mostrar únicamente las herramientas utilizables y en Bitácora conectar cada pieza a una acción relevante. Ambas cuadrículas van a cuatro columnas en escritorio y dos en móvil, con ilustración propia por tarjeta.
- En **Planes**, mantener la selección por usuarios o beneficiarios y duración con el resultado a la vista. Sustituir los bloques repetidos de cada prestación por una descripción concreta, con la condición aplicable expresada en la propia ficha. Usar **Telegram** para los flujos activos de Gina y **WhatsApp** para distribución editorial cuando se use ese canal.

## 4. Calendario editorial y herramientas

**Línea base del calendario v2, fechado el 2 de diciembre de 2026.** El libro registra 117 piezas en el árbol, 88 entradas en el calendario, 32 piezas sin fecha y 18 filas con bloqueo declarado. Sus nueve publicaciones previas son seis artículos (A1, A3, B2, B5, B8 y D1) y tres recursos (H14, H15 y H16). Conservar IDs y estados históricos y verificar las URLs al actualizar cada ficha. Usar el libro como registro de fechas, estados y responsables. Vincular desde él los hitos del plan que habilitan cada publicación.

### Secuencia de publicación propuesta

| Ventana | Entrega principal | Dependencias y derivados |
| --- | --- | --- |
| **7–11 dic. 2026 · semana 0** | Actualizar evidencia y claridad en las seis piezas existentes | Ejecutar la primera pasada de U1–U6 según la tabla de abajo. Revisar desde la portada los destinos de H14 (alimento), H15 (planes) y H16 (formulador) |
| **14–18 dic. · semana 1** | Publicar **H01** el viernes 18 como fecha objetivo | Verificar fórmula, unidades, caso de referencia, resultado sin cuenta y uso móvil tras la primera carga. Después completar los enlaces de U1/U3 y distribuir **M01** y **M04** con H01 disponible. A0 puede salir en la siguiente ventana editorial con el enlace operativo a H01 |
| **Semanas 2–8** | Ampliar a patos (**C3/H02**), cuyes (**C2/H03**), conejos (**C4/H04**) y codornices (**C5/H05**) | Programar una entrega principal por semana, según disponibilidad del revisor y de la herramienta. Dar a **D2**, la guía visual de registro sin señal, una ventana propia vinculada a D1 y H14. Mantener **B0** como guía normativa y enlazarla desde B8. Validar B4 y los autodiagnósticos antes de publicarlos |
| **Semanas 9–10** | Ampliar **H16** con **H11** y preparar **H12** sobre H15 | H11 incorpora indicadores, metas editables y medios de verificación. H12 entrega una estructura de presupuesto de monitoreo y evaluación con importes editables. E1 puede llevar al formulador H16 desde su publicación y sumar el enlace a H11 después. E0 incorpora el anexo y la demo cuando tengan destinos verificados |
| **Semanas 11–12** | Preparar la difusión de BioCorral y su alcance abierto | Publicar **SE7/SE8/T1** cuando estén verificados licencias, artefactos, repositorio y accesos de la API y MCP que documente T1. Mantener **H13** en pausa hasta resolver la política comercial. Fechar los casos **K1–K3** según la evidencia y el consentimiento |

### Ajustes por pestaña

| Pestaña | Cambio propuesto | Comprobación |
| --- | --- | --- |
| **Leyenda** | Cambiar la fecha base de la semana 1 (`B4`) del martes 15 al lunes **14/12/2026**. Añadir una fecha base independiente para semana 0, propuesta **07/12/2026**. Sustituir el supuesto de tres piezas web y tres microcápsulas semanales por **una pieza principal por semana** y derivados según capacidad | La semana 0 cae del 7 al 11 y la semana 1 comienza el lunes 14. Revisar los títulos y ejemplos con BioCorral. Retirar la promesa pública de frecuencia fija |
| **Calendario** | Hacer que la fórmula de publicación en **B** use la base independiente para semana 0 y la base semanal para 1–12. Conservar producción en **D** como plazo relativo. Cambiar H01 (fila 23) a **Vie** para conservar el día 18. Mover M01 (fila 20) a una fecha posterior a H01 y a los enlaces, por ejemplo el lunes 21 si se verifica el corte. Revisar M04 con el mismo criterio | Verificar B/C/D tras recalcular y revisar días festivos y capacidad de revisión. Mantener fijas las fechas históricas de las filas previas |
| **Calendario y Árbol** | Añadir en **R (Notas)** el entregable que debe existir para publicar y usar **S (Bloqueada por)** para IDs de decisión. Registrar D2 de *Decisiones* en H11 (fila 71), con la parte de diseño que puede avanzar descrita en R. Registrar dependencias de herramientas en el Árbol y recalcular fechas tras reordenar | Las fechas de campaña quedan después del destino. Distinguir el ID D2 de *Decisiones* del ID editorial D2 en notas y briefs |
| **Árbol de contenidos** | Alinear títulos, CTA y ejemplos con BioCorral. Precisar que **A1** es el artículo de costo por huevo y cubre parte de **A4**. A0 puede abrir H01 y añadir H06 cuando esté disponible. Mantener B8 como directorio. Usar H14 para rutinas y H16 para formulación en los enlaces que puedan publicarse ya | Cada CTA lleva a una acción que funciona. Registrar cobertura parcial y conservar los IDs de piezas y las URLs históricas |
| **Herramientas** | Revisar estados por separado para desarrollo y publicación. Priorizar **H01** y dejar **H06/H07** con fecha pendiente hasta tener responsable y validación. Actualizar **H11** como ampliación de H16 y **H12** como presupuesto de seguimiento sobre H15. Verificar títulos y enlaces de H14–H16 | Las fichas de herramientas con CTA público tienen URL comprobada. H13 conserva estado pausado y motivo. Los importes y metas usados como ejemplos se identifican como editables o referenciales |
| **Panel** | Separar inventario publicado, avances de piezas nuevas, tareas de actualización y controles internos. Revisar a los **7 y 30 días** vistas, clics, cálculos completados y solicitudes calificadas, según disponibilidad del dato. Usar los controles CTRL-1 a CTRL-3 para ajustar la carga | Una celda vacía de métricas se interpreta como dato pendiente. Revisar los 18 bloqueos actuales por ID y evitar contar dos veces filas con varias decisiones |

### Actualizaciones de las seis publicaciones previas

| Tarea | Primera pasada | Enlaces y trabajo posterior |
| --- | --- | --- |
| **U1 · A1** | Revisar el caso de costo por huevo, método, período y límites. Aplicar el criterio de cadencia de la decisión D5 | Enlazar H01 al publicarse y A0 cuando esté disponible. Registrar la cobertura parcial de A4 |
| **U2 · B2** | Incorporar evidencia verificable y revisión veterinaria con nombre y fecha cuando haya dictamen | Actualizar referencias y señalar el alcance revisado |
| **U3 · A3** | Verificar la fuente de clasificación y el ejemplo de inventario PEPS | Enlazar H01 cuando permita comparar el margen por calibre |
| **U4 · D1** | Aclarar el paso de registro offline a sincronización y aprovechar el ejemplo de H14 | Añadir la descarga D2 cuando esté lista |
| **U5 · B5** | Revisar fuente, evidencia y alcance con el especialista | Enlazar H07 tras validar y publicar la calculadora |
| **U6 · B8** | Presentar la página como directorio por especie y revisar la fecha y fuentes | Enlazar B0 y B3 cuando estén publicados |

### Decisiones del libro y condiciones de cierre

| ID en Decisiones | Ajuste |
| --- | --- |
| **D1 · Open-Core** | Confirmar alcance y licencia del núcleo, artefactos de datos y distribución institucional. Cerrar los destinos de E2, SE7/SE8 y T1 con la evidencia correspondiente |
| **D2 · Organización** | Registrar la regla ya decidida de **seis meses o más** para Torre y reportes. Ubicar la ficha de Organización en Planes y enlazarla desde el recorrido de gestores. Incorporar anexo y demo cuando se validen. Diferenciar esta entrega de H11 y H12, que preparan el proyecto |
| **D3 · Canal** | Verificar los flujos de Gina antes de publicar MG3 y otras demostraciones. Documentar Telegram para el parte y WhatsApp para distribución editorial |
| **D4 · Marca** | Registrar **BioCorral** como decisión tomada. Aplicar naming al libro, los textos nuevos y el repositorio. Sustituir URLs tras verificar cada migración y su redirección |
| **D5 · Cadencia** | Retirar la frecuencia fija de la web. Mantener una pieza principal semanal como objetivo interno y distribuir derivados con un destino disponible |
| **D6 · Sostenibilidad** | Mantener H13 en pausa. Resolver qué parámetros y cifras de acopio pueden publicarse antes de distribuir H13, E3 y M28 |
| **D7 · Casos** | Conseguir evidencia y consentimiento para K1–K3 y sus derivados. Validar también las cifras y el alcance del piloto de K0 antes de usarlo como caso |
| **D8 · Kit QR** | Confirmar el alcance comercial y el destino de consulta. Usar la guía existente para explicar la práctica. Aplicar este bloqueo a las piezas que prometan el servicio o dirijan a contratarlo |

**Cierre por pieza.** Asignar responsable y revisor antes de fijar fecha. Registrar fuentes, evidencia con período y límites, resultado de validación y URL publicada. Etiquetar ejemplos sintéticos. En el primer ciclo, medir el paso de A1/A3 a H01 y las veces que se completa el cálculo. En el institucional, medir el uso del formulador y, tras habilitar la Torre, la activación y el primer reporte de cohorte.

## 5. Apertura verificable y seguimiento del lanzamiento

- **Open-Core.** Inventariar qué se distribuye hoy y bajo qué licencia. En `/open-source`, enlazar el núcleo publicado y su AGPLv3. Publicar por separado el estándar de datos bajo CC BY-SA 4.0 cuando estén identificados los archivos, versiones y derechos correspondientes. Definir la ubicación y distribución de los módulos institucionales de acuerdo con la estrategia del proyecto, las licencias y la revisión del titular. Reflejar en la página pública el estado real de cada artefacto. [Estrategia del repositorio](estrategia-open-core.md) · [Licencia del núcleo](../LICENSE) · [Licenciamiento comercial](../COMMERCIAL-LICENSE.md)
- **Descubrimiento y rendimiento.** Actualizar metadatos, `SoftwareApplication`, `Organization`, canonicals, `sitemap.xml`, `robots.txt`, `llms.txt`, feeds y enlaces internos. Guardar el inventario del sitemap y validar URLs representativas de cada plantilla. Investigar los 403 vistos en algunos clientes automatizados antes de atribuirlos al rastreo. Comparar el rendimiento móvil con la medición previa en iguales condiciones y usar datos de campo cuando existan.
- **Verificación mínima por corte.** Comprobar la URL real y el commit servido, el acceso desde una cuenta existente, lectura de un QR anterior, registro offline y sincronización, y el flujo público de los dos perfiles. Al habilitar Organización, añadir las comprobaciones de plazo, permisos y exportación. Si falla un recorrido crítico, volver al servicio anterior y corregir la causa antes de repetir el corte.
- **Indicadores.** Seguir visitas que pasan de artículo a herramienta y completan el cálculo, primeros registros y continuidad a siete días para productores, y proyectos que activan una cohorte y consultan o descargan su primer reporte. Registrar la línea base antes de fijar metas. Revisar conversiones y errores de enlaces después de cada entrega.

**Pendientes que se resuelven durante la ejecución.** Confirmar el dominio definitivo, la disponibilidad del nombre de GitHub y quién mantiene el repositorio institucional. Validar el tratamiento de contratos en vigor, el contenido del CSV con el equipo del piloto y la relación de Iwagé con BioCorral en el portal y documentos según el rol efectivo de cada entidad.

## 6. Registro de cortes en producción

### Corte `9e68928` · 2026-12-03 23:36 UTC

Corte de la unificación de marca BioCorral con el contrato estricto de parámetros maestros, el control de ciclo de vida por granja y la colección de microlecciones. Se aplicó sobre `main` tras validar la suite completa en base de datos aislada.

- **Artefacto servido.** Imagen local `biocorral-app:9e68928` (etiqueta OCI `org.opencontainers.image.revision=9e68928`) en el contenedor `biocorral-web`, publicado solo en `127.0.0.1:4329` y expuesto por el túnel existente en `https://biocorral.iwage.co`. Reinicio `unless-stopped`; sin volúmenes ni *healthcheck*, igual que la versión anterior.
- **Red interna.** El contenedor conserva el alias `gallinero-r8-candidate` en la red compartida, del que dependen los dos *schedulers* (`gallinero_r8_farm_lifecycle_scheduler` y `gallinero_r8_retention_scheduler`). Se verificó que ambos siguen resolviendo el alias tras el corte.
- **Migraciones.** Antes del corte se respaldó la base y se ensayó la cadena completa restaurando ese respaldo en una base de pruebas. Aplicaron 10 archivos: `0037`–`0045` y `0047`. `0046` ya estaba aplicada y las restantes se omitieron por verificación de checksum.
- **Parámetros maestros.** El contrato estricto devuelve 428 mientras haya parámetros maestros sin confirmar, y la migración `0039` solo confirmó filas que ya tenían autor. Se respaldaron los valores y se ejecutó una confirmación auditada (`confirmed_at` + `updated_by`) sobre `app_settings` y sobre `catalogos` en la categoría `params_especie`, sin tocar ningún valor: pasó de 49 filas pendientes a cero en la granja activa. La justificación, el SQL exacto y el comando de reversa quedaron en la nota del despliegue, en el servidor.
- **Verificación mínima.** `/`, `/login`, `/planes`, `/ayuda` y `/privacidad` respondieron 200 por la URL pública; el *hash* servido coincide con `9e68928`; `/api/dashboard` sin sesión devuelve 401 (RBAC intacto); el sondeo con credenciales inexistentes devuelve `INVALID_FARM_CODE` en lugar de un error 5xx; sin mensajes de error en los primeros minutos de bitácora.
- **Reversa.** `biocorral-web-previous` conserva la imagen `biocorral-app:715b7d7` y el respaldo `el_gallinero-pre-9e68928-20261203.dump` (SHA-256 `1321a4d5…7941`) permite restablecer la base. El script y la nota del corte están en `backups/deploy-9e68928/` del servidor, fuera del repositorio.
- **Brecha conocida que deja este corte.** Seis parámetros del catálogo no tienen valor por defecto y corresponden al productor: `compost.harvest_days`, `compost.max_mature_moisture_pct`, `compost.max_temp_c`, `compost.turn_interval_days`, `compost.turns_to_mature` y `kpi.default_period_days`. Mientras no se registren en Configuración › Catálogos › Parámetros, `/api/operaciones/compostaje` seguirá respondiendo 428. Inventar esos valores sería fabricar datos agronómicos, por eso se dejaron pendientes. La granja de demostración residual tiene además 46 claves requeridas ausentes.
