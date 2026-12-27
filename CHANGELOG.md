# Changelog

Todos los cambios notables del Core Abierto de **BioCorral** se documentan en este archivo.

El formato está basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.0.0/), y el proyecto sigue [Versionado Semántico](https://semver.org/lang/es/).

## [Unreleased]

### Agregado
- **El maestro de alimentos se cura desde la pantalla (2026-12-26).** `/configuracion/maestro-alimentos`,
  solo para plataforma: alta y edición de las 126 filas con candado optimista doble —el `updatedAt` que leyó
  el curador se comprueba en la aplicación **y** en el `WHERE` del UPDATE, y si difiere la respuesta es 409
  con el valor vigente al lado del intentado—, historia por celda en `feed_master_edits` (valor antes, valor
  después, quién editó y la cita que respalda), regla de fuente —una celda nutricional no pasa de vacío a
  valor si `field_sources` no la cubre con su `composition_reviewed_at`; una fila puede existir sin fuente,
  una celda curada no— y baja lógica: no existe `DELETE`, la baja es un `PATCH` que pone `status='retirada'`.
  Migración `drizzle/0061_feed_master_lifecycle_and_history.sql`. Dos lecturas nuevas para el curador:
  `GET /api/superadmin/maestro-alimentos/[ig]/historial` y `GET /api/superadmin/maestro-alimentos/avisos`.
- **La enmienda del maestro llega a las bodegas y se anuncia.** Después del commit, y fuera de su
  transacción, cada granja que tiene ese `IG` en bodega recibe la corrección solo en las columnas que aún
  declara derivadas del maestro (`nutrition_profile.derivedFromMaster`) **y** cuyo número sigue casando con
  el valor anterior: doble candado, para que lo que el granjero midió no se pise nunca. Si la columna quedó
  `retirada` o en `sanitary_status='NO USAR'` no se borra nada —se deja el número y se avisa—. El aviso nace
  por granja en `feed_master_notices` y `/inicio` lo muestra con su etiqueta humana de columna y su botón
  «Entendido». Una granja que falla no detiene a las demás y la ruta nunca responde 500 después de haber
  commiteado el maestro, porque eso dejaría el número curado sin propagar y sin registro de que faltó. Un
  diff vacío no propaga ni avisa: reenviar una edición no duplica pendientes.
- **Contar antes de retirar.** `GET /api/superadmin/maestro-alimentos/avisos?medir` recorre `farms` granja
  por granja desde el pool de control y devuelve las bodegas ligadas al `IG` y las granjas afectadas; el
  recorrido va por control porque `farms` tiene RLS forzado con `id = app.current_farm_id` y con el pool de
  granja reportaría una sola. Lleva guard de plataforma, a diferencia del GET sin `medir`, que la granja
  necesita para acusar recibo.
- **La calculadora de raciones se abre al público (2026-12-27).** `/recursos/herramientas/calculadora-de-raciones`
  es la quinta tarjeta del índice abierto y la primera que formula de verdad sin cuenta: `GET /api/public/racion`
  corre el mismo `formularDieta` sobre el maestro publicado con las fuentes inyectadas vacías —sin sesión no hay
  bodega que leer, y leer por omisión filtraría precios de compra de una granja a un visitante—. La respuesta no
  es el objeto interno sino un DTO campo por campo en `src/lib/feeding/public-ration.ts`: la tabla nutricional, el
  costo por kilo de materia seca y los descartes del maestro quedan fuera por construcción, y
  `tests/public-racion-tool.test.ts` falla si alguna de esas claves reaparece en el JSON. El costo sale del precio
  que escribe quien visita (`bulto40 = precio × 40 kg`, `animalDia = precio × gramos ÷ 1000`), presentado como
  promedio de mercado declarado y no como cotización; lo que sí trae la cuenta —precios reales de bodega, perfil
  nutricional contrastado contra la etapa y conversión medida en los lotes— está dicho en la página, junto al
  enlace de registro. La ruta entra en `PUBLIC_EXACT` de `src/proxy.ts` y se limita por IP con
  `rateLimitResponse`. Entra también al sitemap (`STATIC_ROUTE_LAST_MODIFIED`) y a `llms.txt`, con su ilustración
  propia en `public/images/herramientas/calculadora-de-raciones.svg`.
- **Tanda de energía: trece forrajes y frutas dejan de estar inutilizables (2026-12-27).** La columna
  `energy_kcal_kg_dm` estaba en NULL para casi toda la hoja del productor, y el filtro de candidatas del LP
  (`MS + proteína + energía + calcio`) las dejaba fuera del plato: sin energía no hay mezcla que los incluya,
  aunque la ficha esté curada en lo demás. Se fijó el valor por **familia zootécnica** con la base declarada en
  la propia cláusula del veredicto —`fusionarVeredicto` reemplaza solo `EM:` y conserva MS, PB, Ca y lisina de
  las tandas anteriores—: *Musa* 3.129 kcal/kg MS (IG-052, IG-053, IG-098, IG-099), batata 3.463 (IG-039),
  moringa 2.205 (IG-054, IG-055), morera 1.338 (IG-056, IG-057), alfalfa 908 (IG-058), follaje de yuca tratado
  1.863 (IG-060) y azolla 1.051 (IG-064), leucaena 676 (IG-067). Doce de las trece quedan `PROXY` y una
  `TABLA PARCIAL`, porque el ensayo publicado es de harina o de otra forma y la fila es fresca: el traslado es
  legítimo **porque la columna guarda kcal por kilo de materia seca**, y eso está escrito en la cláusula, no
  supuesto. El vehículo es `src/lib/feeding/feed-master-curation-batches.ts` (los datos, con su cita y su
  fecha de sesión) más `scripts/curar-maestro-alimentos.ts --tanda=energia`, que escribe por la misma ruta
  auditada de la pantalla —`aplicarEdicionMaestro` con su regla de fuente y su fila en `feed_master_edits`— y
  propaga a bodega; DRY-RUN por omisión y `--apply` solo con `--curador=<uuid>`.
  **Efecto medido en `gallinero_ci`:** filas con energía 28 → **41** (ningún otro campo se movió: MS 65,
  proteína 66, calcio 60, fibra 59, fósforo disponible 22, lisina 24, Met+Cys 23), candidatas del formulador
  27 → **40**. Con eso la calculadora abierta formula mezcla con forraje de la finca y ya no solo con lo que
  se compra.
  **Lo que la tanda deliberadamente no hizo.** El ruling A-9 declara la columna **AMEn de gallo** y el LP la
  lee para todas las especies, así que la energía de mamífero no es proxy legítimo acá: en la única matriz con
  ambas cifras del mismo alimento (plátano deshidratado) el DE de cerdo 15,1 excede al AMEn de ave 13,1 en un
  **15 %**. Por eso **IG-061 (hojas de batata) e IG-069 (nacedero) salieron de la tanda** —su única cifra
  publicada era MEn/DE de cerdo o DE de conejo— y siguen sin energía; las citas verificadas quedan en el
  histórico del archivo para el día que aparezca un ensayo aviar. Sin dato publicado quedaron también papaya,
  mango, calabaza y su subproducto, zanahoria, lenteja de agua, larva de BSF fresca, botón de oro, matarratón,
  ramio, espinaca de agua y las hojas de remolacha y zanahoria. Dos licencias declaradas, no calladas: varias
  fichas promiscúan AMEn de broiler con el de gallo que pide A-9, y cuando la ficha publicada es del género y
  no de la especie (morera negra sobre *Morus alba*) la cláusula lo dice.
  **Aplicada sobre `gallinero_ci`; `el_gallinero` no recibió esta tanda** —medido en solo-lectura, el forraje
  fresco candidato allí es 2 filas contra 12 en CI— y sigue a la espera de la palabra para escribirse.
- **La calculadora abierta distingue lo comprado de lo criado (2026-12-27).** `/api/public/racion` acepta
  `finca` (COP/kg de lo que uno produce) y `fresco` (tope % de esa fuente en la mezcla). Antes la herramienta
  valoraba el plato a un solo precio, que es la cuenta que no se puede creer: el forraje que se corta en el
  predio no cuesta lo que cuesta el bulto. Con `finca` declarado, las filas de origen finca entran al LP a su
  precio real —el tope `maxInclusionPct` y el semáforo sanitario siguen mandando—, la pantalla marca qué fila
  es «de tu finca», la cuarta ficha dice cuánto % de la mezcla sale de lo propio, y los supuestos escriben los
  dos precios. Sin `finca` la mezcla se valora a precio único y la página **explica** por qué lee 0 % en vez de
  mostrar un cero mudo. `finca` se rechaza en 0 con `min=1` en el control y piso en el motor: declarar lo
  propio gratis convierte el forraje en ingrediente ilimitado y regala energía al LP.

### Cambiado
- **Una sola lectura de consulta para las dos calculadoras.** `src/lib/feeding/diet-query.ts`
  (`leerConsultaRacion`) es ahora lo que interpretan `/api/formulador/dieta` y `/api/public/racion`: dos
  pantallas que formulan con el mismo motor no pueden aceptar ni rechazar cosas distintas. La versión abierta
  exige el precio porque sin él no hay costo que mostrar; la de la app lo toma de la bodega y puede omitirlo.
- **El nombre deja de cubrir dos cosas distintas.** La herramienta de alimento se llama «Calculadora de
  raciones» y P1–P7 recupera «Formulador de proyectos» en landing, `/recursos`, `/recursos/herramientas` y el
  botón del shell. La pantalla autenticada `/formulador` —título y etiqueta del menú de Almacén— toma el mismo nombre
  que la herramienta abierta, porque la página pública es su puerta: decir «la calculadora de la app» y recibir a
  quien se registra con «Formulador de raciones» cortaba el hilo. La ruta, su contrato de API y sus sinónimos de
  búsqueda no se mueven, así que quien escriba «formulador» sigue llegando a la misma pantalla.
- **`Table` admite encabezado denso (`densa`).** Medido en el navegador: a 320 px la tabla de la mezcla pedía
  338 px dentro de 252 px de tarjeta, así que la columna de gramos —la que se pesa en el galpón— quedaba detrás
  de un desplazamiento horizontal, sin señal de que existiera. Con encabezados cortos y `px-2 sm:px-4` en el
  `<th>` el desborde es 0 a 320, 360, 768, 1024 y 1440 px. El prop es opcional y `false` por defecto: las otras
  164 tablas del sitio no se mueven.
- **Lo que de la calculadora abierta no se pudo tocar en el navegador local.** El entorno de desarrollo no
  tiene Redis de rate-limit y `/api/public/racion` respondería 503, así que la pasada visual (320/360/768/1024
  y 1440 px, foco visible por teclado, estados de carga y de error) se hizo interceptando la ruta con el payload
  real capturado de `calcularRacionPublica` sobre `gallinero_ci`. La pasada quedó en 24 comprobaciones sobre los
  dos controles nuevos: nombre accesible y `type=number` con `min=1`, recálculo al cambiar de etapa sin recargar,
  la fila marcada «de tu finca» solo cuando hay precio declarado, los supuestos con los dos precios, «Volver al
  ejemplo» limpiando el campo, cero errores de consola y cero desborde horizontal a 320 px. En producción el
  límite sí puede resolver la
  IP: el contenedor tiene `TRUSTED_PROXY_SHARED_SECRET` y las claves `RATE_LIMIT_*`, y el nginx del proxy estampa
  `x-iwagranja-client-ip` junto con `x-iwagranja-proxy-auth`; queda pendiente confirmarlo con tráfico real.
- **La pantalla de la calculadora habla en un solo idioma numérico.** `toFixed` escribía «62.5 %» al lado de un
  costo en «$112.000»: una pantalla no puede cambiar de separador a mitad de línea. Las dos mitades del producto
  —`RacionCalculator.tsx` y los supuestos que arman `public-ration.ts` y `diet-calculator.ts`— formatean ahora
  con `Intl.NumberFormat("es-CO")`, incluidos los precios de los supuestos, que los lee una persona y no un log.
  Los asserts de las pruebas se movieron a la forma con separador de miles (`2.800`), que es lo que se pinea.
- **Los controles de la calculadora cumplen el piso táctil del galpón.** Medido en navegador: los ocho campos y
  botones de la herramienta medían 40 px de alto, por debajo de los 48 px que pide el flujo de captura rápida.
  Se corrigió con la variante `touchSize="field"` que ya existe en el kit (`Button`, `Input`, `Select` en
  `src/components/ui.tsx`), no con CSS local: la herramienta usa la misma forma de campo que el resto del sitio,
  así que la corrección no funda una segunda manera de dibujar un input.
- **Las cifras de `/prensa` volvieron a cuadrar con el disco.** La página recalcula cada número contra el
  repositorio (`tests/prensa-novedades.test.ts`), y las herramientas nuevas las desfasaron: 184 → 185 → **186**
  archivos de prueba (la calculadora abierta primero, la tanda de energía después), 55 → **56** páginas públicas
  indexables y 4 → **5** calculadoras abiertas. No se redondeó el assert: se corrigió la cifra afirmada.
- **Conejo y cuy pasan de «no existe combinación» a ración formulada (2026-12-27).** La barrera no era la
  energía de los forrajes, era mineral: la mejor fila de calcio compatible con estas especies llegaba a 0,44 % de
  la MS contra mínimos exigidos de 0,70-0,85 %, y la de fósforo disponible a 0,41 % contra 0,42 %. El fosfato
  dicálcico (`IG-117`: Ca 24,5 %, fósforo disponible 13,7 %) sí cubre el hueco; lo que le faltaba era la
  autorización de especie, que venía del nombre comercial («apto para aves») y no de una ficha. Curada por el
  `PATCH` de edición del maestro —la misma ruta que usa la pantalla, con candado optimista e historia por celda:
  tres celdas escritas, cero números de composición tocados, cero bodegas pisadas, cero avisos— y respaldada en
  FEDIAF, *Nutritional Guidelines for Feeding Pet Rabbits* (nov 2024) §6.3.2 y en dos
  tesis de producción de cuy (UNJBG 2018, UNamba 2022). Las cuatro etapas (`conejo_gazapo`, `conejo_engorde`,
  `cuy_cria`, `cuy_engorde`) otimzan sobre el maestro sembrado, y eso queda pineado en la suite. La mezcla cerraba
  el mineral solo con concentrado porque la energía de los forrajes no estaba curada —la columna es AMEn de gallo
  y ninguna de esas filas la tenía publicada—; la tanda de energía del mismo 2026-12-27 (arriba) les puso número,
  y hoy la etapa de cuy formula con hoja de moringa dentro del plato. Dos filas de esas forrajeras siguen sin
  energía a propósito: IG-061 (hojas de batata) e IG-069 (nacedero), cuya única cifra publicada es de cerdo o
  conejo y A-9 no la admite como proxy.
- **Marca del producto:** se adopta **BioCorral** en documentación, recursos de agentes, interfaz, logotipos y metadatos (2026-12-03), manteniendo Iwagé como ecosistema matriz. El repositorio remoto se renombra a `Camilosal/BioCorral`. Identificadores técnicos heredados, rutas y dominios actuales se conservan por compatibilidad. El cambio visible en el sitio sigue pendiente de despliegue y verificación; las entradas históricas conservan sus fechas y nombres originales.
- **Catálogo de alimentos agrupado y con procedencia.** Las 126 filas del maestro se
  agrupan en 84 alimentos que la interfaz ofrece —86 etiquetas de padre, dos de ellas solo
  advertencia sanitaria— por padre, fracción y estado: la interfaz muestra el alimento
  primero y la presentación después, y las filas que son una advertencia sanitaria
  (papa cruda verde, yuca sin tratar, soya cruda) dejan de ofrecerse como alimento y
  pasan a ser nota del padre. Cada valor nutricional curado lleva su fuente, su fecha de
  consulta y su veredicto por campo (`tabla`, `rango` o `no_generalizable`); los 12
  concentrados comerciales quedan sin perfil generalizable porque su composición es del
  fabricante. Migración `drizzle/0060_feed_master_grouping_and_provenance.sql`.
- **La composición curada empieza a llegar a las granjas.** `catalog-alignment` ya llenaba
  la composición del inventario cuando la granja tenía el valor en NULL: al enriquecer el
  catálogo, esos NULL empiezan a recibir datos reales con su fuente. Lo confirmado a mano
  por la granja se respeta y sigue mandando. La ficha dice de dónde sale cada número: los que
  escribió el catálogo se citan con su `IG-xxx`, su fuente y su fecha de consulta, y los que la
  granja midió quedan marcados como propios. Las bodegas creadas antes de esta marca no tienen
  registrado su origen: los números que ya traían llenos siguen citados como propios, y
  reatribuirlos queda pendiente.
- **El CSV pasa a ser semilla congelada, no fuente de verdad.** `scripts/load-feed-master-csv.ts` aborta si
  la tabla `feed_master_items` ya tiene filas y el parche puntual `apply-feed-master-curation.ts` sale del
  repositorio: la curación desde B0 se hace por la pantalla y queda auditada celda a celda. `db/seed/feed-master-canonical.sql`
  sigue siendo el dump que siembra un ambiente nuevo; se regenera desde la BD, no se edita a mano.
- **Tres celdas con su cita medida, no con su valor inventado.** `IG-114` (`dry_matter` 99,6 %), `IG-117`
  (`dry_matter` 97,4 %) e `IG-117` (`available_phosphorus` 13,7 %) ya traían el número correcto; lo que
  faltaba era la cita textual de la ficha INRAE/CIRAD-AFZ publicada en feedtables, y ahora está en
  `field_sources` con su `composition_reviewed_at`. Se escribieron por el `PATCH` real de la ruta —con su
  candado, su regla de fuente y su fila en `feed_master_edits`—, no con un `UPDATE` directo a la tabla; el
  recorrido fue el handler invocado desde una prueba sobre `gallinero_ci`, no un clic en la pantalla. Verificado en solo-lectura sobre `el_gallinero` el 2026-12-26: **37 bodegas
  ligadas al maestro (`standard_catalog_id` puesto) y 0 con la marca `nutrition_profile ? 'derivedFromMaster'`**
  —las bodegas creadas antes de la marca no se reatribuyen, así que la propagación estrena sin filas vivas que
  tocar y ninguna bodega real cambia de número con este cambio. La prueba de que la propagación funciona vive
  en `gallinero_ci` con una bodega sembrada dentro del test.
- **Lo que no se verificó en navegador.** La pantalla de curación y el bloque de aviso de `/inicio` están
  probados contra `gallinero_ci` por las rutas y los componentes —44 casos entre
  `tests/feed-master-curation-screen.test.ts` y `tests/feed-master-notices-ui.test.ts`—, no recorridos a mano
  en un navegador: el contrato, la historia, el candado y el acuse están medidos; la apariencia y la ergonomía
  del clic quedan pendientes de una pasada visual.

### Corregido
- **`fusionarVeredicto` rompía la prosa de auditoría que juraba proteger (2026-12-27).** El veredicto es una
  lista de cláusulas separadas por `;`, y cada cláusula larga explica su base **dentro del paréntesis**, donde
  ese mismo carácter vuelve a aparecer («EM: no_generalizable (feedipedia.org/node/683; solo DE de cerdo)»).
  La función cortaba por `;` sin mirar el paréntesis —aunque su propio docstring afirmaba que ninguna cláusula
  lo contenía—, así que al aplicar la tanda de energía la segunda mitad de la cláusula vieja quedaba convertida
  en cláusula huérfana: paréntesis colgando y una salvedad leyéndose como afirmación independiente. Medido en
  `gallinero_ci`: **7 de las 13 filas** desbalanceadas (IG-039, IG-052, IG-053, IG-060, IG-067, IG-098, IG-099)
  y las **13** sin ser idempotentes, porque re-aplicar la tanda volvía a cambiar el texto. Los números guardados
  no estaban dañados; lo dañado es la frase que explica de dónde salió el número, que es justamente lo que la
  regla de procedencia existe para cuidar.
  Arreglo en la función, no en los datos: `dividirClausulas` lleva profundidad de paréntesis y corta solo fuera
  de él. Tres pruebas nuevas cierran el contrato (reemplazar entera una cláusula con `;` interno, idempotencia
  cuando la cláusula nueva también lo lleva, y balance de paréntesis en la cláusula y en el rango de las 13
  filas). La cláusula de IG-067 perdía además su `)` de cierre en el propio dato curado: cerrado, y ahora es el
  tercer pin el que no deja volver a escribirlo.
  Las 7 filas se repararon **desde `feed_master_edits.value_before`** —el veredicto íntegro de antes de la
  tanda— y no editando a ciegas sobre el texto corrupto, escritas por `aplicarEdicionMaestro` +
  `propagarCambioAlMaestro` para que la corrección tenga su propia fila de historia con su curador: 7 celdas,
  **0 bodegas pisadas y 0 avisos**, porque CI no tiene existencias de ninguno de estos forrajes. Evidencia
  medida después de reparar: DRY-RUN de la tanda = `filas 0 · celdas 0` con 13 «sin cambio»; 0 filas de
  `field_verdict` con paréntesis desbalanceado; y el control que un dry-run no puede dar —que la reparación no
  perdió ninguna cláusula— se cerró comparando la BD contra `fusionarVeredicto(veredicto de la foto previa del
  dump canónico, cláusula EM)`: **13 de 13 idénticos byte a byte**, o sea que lo único que cambió en cada fila
  fue su cláusula de energía. `db/seed/feed-master-canonical.sql` regenerado desde CI (15 filas movidas: las 13
  de la tanda más IG-061 e IG-069, donde el retiro de energía quedó reflejado; siguen siendo 126). La
  herramienta puntual de reparación **no queda en el repositorio**: no es idempotente por construcción —su ancla
  es la última edición de la celda, que tras reparar ya es la reparación misma— y su guard lo hace ruido en vez
  de silencio, que es lo que se buscaba; el rastro de quién y cuándo queda en `feed_master_edits`.

## [1.2.0] - 2026-11-17

Cierre de Rutas 1 y 2 + armonización transversal del agente, la navegación y la documentación (plan [2026-11-17-cierre-rutas-1-2-armonizacion-agente-navegacion.md](docs/superpowers/plans/2026-11-17-cierre-rutas-1-2-armonizacion-agente-navegacion.md)). Ruta 3 (institucional) permanece congelada.

### Agregado
- **Telemetría de adopción persistida:** captura de tiempo de activación y velocidad de registro (incluido offline) con `GET /api/analisis/adopcion`, tablero `/analisis/adopcion` con los 5 KPIs del Plan Maestro y kit-campo de Semana 4.
- **Gina proactiva:** briefing diario (cron `scripts/agent-proactive-scheduler.mjs` → `/api/cron/agente-proactivo`, 06:00 America/Bogota) con entrega en inbox, push y Telegram saliente; tabla `agent_briefings`.
- **Telegram bidireccional:** webhook `/api/telegram/webhook` con secreto, emparejamiento por `/start CODIGO` (TTL 10 min), comandos `/resumen /parte /estado /ayuda`, confirmaciones de escritura auditadas con `origin=telegram` y `chat_id`; setup con `scripts/telegram-setup.mjs`.
- **API v1 de herramientas del agente:** `GET /api/v1/agent/tools` y `POST /api/v1/agent/tools/{nombre}` con tokens de scopes `agent:read`/`agent:write` (write con expiración obligatoria ≤90 días), rate limit y auditoría `origin=external_agent`.
- **Servidor MCP:** `POST /api/mcp` (Streamable HTTP, JSON-RPC 2.0: `initialize`, `tools/list`, `tools/call`) sobre el mismo ejecutor de herramientas.
- **Política de delegación configurable** (`assistant.delegation_policy.v1`, valores `confirm`/`auto`) con piso duro de seguridad inviolable desde UI, voz, Telegram, API y MCP.
- **Herramienta `navegar_app`** con deep-links desde el widget y routing Jev ampliado; corpus de conocimiento del agente actualizado.
- **6 guías nuevas** en `/guia` (asistente avanzado, integraciones ERP/agentes, Telegram, análisis de adopción, kit de campo y nómina) con navegación y buscador armonizados.
- **Protocolo de pilotos** ([docs/pilotos-adopcion-protocolo.md](docs/pilotos-adopcion-protocolo.md)) con criterios operativos de aceptación (≥3 pilotos, ≥21 días, adherencia ≥85%).

### Cambiado
- **Navegación y buscador:** cobertura completa de módulos en menús, sinónimos de campo en el buscador global y prueba anti-regresión de anclas.
- **Documentación viva:** diccionario de datos verificado contra `el_gallinero_test` (72 tablas de dominio, 1013 columnas, fichas de nómina, fuentes externas, briefings y Telegram), features, development (arquitectura del agente + guía de contribución de herramientas), deployment (Telegram, cron, MCP) y `docker-compose.yml` con `TELEGRAM_WEBHOOK_SECRET` y `APP_URL`.
- **SEO/GEO:** `llms.txt` con sección de capacidades agénticas verificables, landing y páginas públicas actualizadas, fechas de sitemap reales y exclusión de rutas privadas garantizada por pruebas.
- **Anexo B de marcha blanca (G2):** checklists manuales de aceptación de los dos extremos (baja apropiación, remoto por Telegram y agéntico/MCP) en el protocolo de pilotos, con registro de resultados y regla de bloqueo ante cualquier fallo.

### Corregido
- **Cuentas por cobrar y pagar por el valor bruto de la factura:** las ventas a crédito (huevos, animales vivos, carne, gallinaza, ingresos generales) registraban el neto tributario como deuda del comprador, restando ICA/retenciones que no descuentan el valor facturado. La deuda vuelve al bruto; el snapshot tributario permanece en la transacción.
- **Sincronización manual del catálogo normativo:** `sync_source` rechazaba `standards_normative_feed` (y vademécum/puente IoT) tras sacarlos del auto-sync, rompiendo el botón de sincronizar de Catálogos → Normas y Guías. Ahora se aceptan todas las fuentes sincronizables bajo demanda.
- **Auto-sync por vencimiento de fuentes externas:** un snapshot expirado (p. ej. clima) ya no se quedaba stale con `external.sync_enabled=false`; el GET vuelve a sanarlo y cada conector sigue respetando el toggle antes de tocar la red.
- **Gating del briefing proactivo:** los hallazgos con rutas bloqueadas para la escala de la granja se filtran antes de narrar y entregar (PEQUENO nunca recibe recomendaciones de módulos no desbloqueados).
- **Descubribilidad de `/finanzas/personal`:** sinónimos de campo (nómina, jornal, salario, prestaciones…) agregados al buscador global; la matriz de armonización de G1 queda sin huecos.
- **Auditoría de confirmaciones remotas por Telegram:** las acciones pendientes creadas por otro canal (API v1 / MCP) y confirmadas con el teclado inline de Telegram quedaban con `origin: telegram` pero `chat_id` en null. Ahora el callback estampa el chat que resuelve la acción (confirmación y cancelación), completando la trazabilidad exigida por C3 paso 8. Detectado en el ensayo técnico B.2; cubierto por prueba de regresión.
- **Aislamiento de la suite de fuentes externas (tests):** la norma personalizada creada en `external-sources-waves.test.ts` se limpiaba solo dentro del `try`; si la prueba fallaba a mitad (p. ej. timeout), el residuo en `normative.custom_items_json` contaminaba la siguiente corrida contra el mismo DB de test. La limpieza ahora va en el `finally`; verificado con dos corridas consecutivas en verde.

## [1.1.0] - 2026-11-13

### Agregado
- **Plataforma Multi-Especie (6 especies):** modelo polimórfico Lote + Individuo para gallinas ponedoras, pollos de engorde, codornices, patos, conejos y cuyes/curíes con trazabilidad genética de 3 generaciones y control de consanguinidad.
- **PWA Offline-First e IndexedDB:** copia completa navegable en dispositivo, cola de sincronización idempotente (`Outbox`) y notas de voz grabadas en campo sin cobertura.
- **Gina (Asistente Operativa):** personaje cercano (gallina con gafas) con consulta de datos en tiempo real, lectura OCR de facturas/etiquetas con cámara, memoria persistente por finca, dictado por voz y tarjeta de confirmación obligatoria antes de escribir.
- **Onboarding Progresivo (Pequeño vs. Mediano):** Asistente inicial Día 1 en 3 pasos (con importación CSV), selector de escala en tiempo real, 4 módulos core siempre activos y 5 módulos progresivos desbloqueables por crecimiento o manualmente.
- **Estándares Técnicos y Normativos:** clasificación NTC 1240 (Jumbo a C) en stock PEPS, listas POE GAB y bienestar animal (ICA Res. 3651/3652, 205/2022 y 8452/2025), compostaje térmico AGROSAVIA, cierre diario auditable con hash e integración IoT (ITH, NH3, báscula), contabilidad analítica con prorrateo de indirectos y soberanía alimentaria.
- **Guía de Usuario Completa (45+ artículos):** manual público (`/guia`) e interno (`/manual`) actualizado con capturas reales, diagramas de flujo y buscador completo.
- **Formalización Open-Core y Licenciamiento Dual:** incorporación de [COMMERCIAL-LICENSE.md](COMMERCIAL-LICENSE.md) y [docs/estrategia-open-core.md](docs/estrategia-open-core.md) junto a la licencia base [GNU AGPLv3](LICENSE), actualizando [README.md](README.md), [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md) y [docs/features.md](docs/features.md).

### Cambiado
- **Tablero Inicio refinado:** grupos visuales enmarcados sin numeración (`Resumen del día`, `Tareas de hoy`, `Accesos directos`), paneles plegables estándar (`Resumen del mes` y `Completar configuración`), barra lateral depurada, accesos de **`+ Crear`** abriendo formularios/modales directamente y sección **`Escanear`** unificada multiespecie.
- **Atribución y divulgación:** canalización web oficial mediante [camilosaldarriaga.com](https://camilosaldarriaga.com) y GitHub Security Advisories, eliminando placeholders y correos directos de interfaz pública/interna.

## [1.0.0] - 2026-08-08
### Agregado
- Lanzamiento inicial de IwaGranja.
- Sistema de gestión avícola completo (producción, inventarios, sanidad, operaciones, finanzas, análisis y configuración).
- Integración automática de finanzas con todas las operaciones y diccionario de datos inicial.
- Licencia GNU AGPLv3.
