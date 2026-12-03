# Inventario de variables y KPI de BioCorral

> **Compatibilidad de marca (2026-12-03):** BioCorral es el nombre editorial del producto; Iwagé sigue siendo el ecosistema matriz. Se conservan literales técnicos heredados (`IWAGRANJA_*`, `app_gallinero`, `el_gallinero*`, bases, caché, rutas y dominios como `gallinero.iwage.co` y `biocorral.iwage.co`). Este cambio documental no implica que DNS o servicios externos hayan migrado.

## Qué falta definir

El alta de cualquier granja precarga **382 referencias maestras** y **10 fichas productivas de seis especies**. De las 382 referencias, 378 se muestran en las pantallas de parámetros y cuatro se administran desde su módulo. El administrador puede revisar el valor propuesto o ajustarlo antes de confirmar. El catálogo de claves viene definido con el producto.

| Valor por definir | Aplica cuando | Dónde se diligencia |
|---|---|---|
| Costo de referencia del alimento (COP/kg) y costo inicial (COP/animal) | Se proyecta el costo de una especie o se valora su inventario vivo | Catálogos → Costos y precios → Editar especie |
| Precio de carne (COP/kg en canal) | Se proyectan ingresos de carne | Catálogos → Costos y precios → Editar especie |
| Precio de huevo (COP/unidad) y valor del animal al inicio de postura (COP/animal) | Se aprovecha o valora la postura de gallinas, codornices o patos | Catálogos → Costos y precios → Editar especie |
| Valor de reproductor (COP/animal) | Se valora el pie de cría | Catálogos → Costos y precios → Editar especie |
| Actividad principal, descripción, ubicación general, teléfono, correo y fecha de registro cuando exista | Se completa el perfil de la granja local revisada | Catálogos → Datos de la granja → Mostrar parámetros → Por diligenciar |

Para una granja nueva, el alta captura nombre y responsable. También se completa el país, departamento, municipio, código DANE cuando aplica, coordenadas, altitud y fecha de inicio operativo. En Colombia, elegir el municipio puede completar los campos geográficos de referencia.

En la única granja de la base local revisada el **27 de noviembre de 2026**, falta el costo inicial en las **9 fichas activas**. El valor al inicio de postura falta en las fichas de codorniz y pato si se destinan a postura. El valor del reproductor falta en todas salvo Gallina ponedora y Pollo de engorde Cobb 500 / Ross 308. Las 9 fichas tienen costo de alimento y precio de carne guardados. Las 4 fichas de gallina, codorniz y pato tienen precio de huevo. La base local aún usa el esquema anterior a las migraciones que registran la confirmación. Los valores guardados requieren revisión de vigencia y aplicabilidad.

En **Datos de la granja**, el filtro **Por diligenciar** muestra los campos sin valor y **Referencias por revisar** muestra los valores listos para confirmar. En **Costos y precios**, la tabla marca **Por definir** junto a los importes vacíos. Animales, saldos, compras, movimientos, pesajes, producción y ventas se capturan en la operación de cada granja.

## Dónde ajustar los catálogos y qué registros faltan

En **Configuración → Catálogos** se puede buscar una pantalla o entrar por **Granja y cálculo**, **Listas y contactos**, **Costos y finanzas** y **Sanidad y fuentes**. En **Datos de la granja** se pueden combinar los filtros de estado y tema. Los listados iniciales se precargan al abrir una granja. Las ediciones de cada granja quedan en su propio catálogo.

| Qué ajustar | Dónde |
|---|---|
| Rangos de ración, proteína, energía, calcio, fósforo y fibra según la etapa | **Granja y cálculo → Referencias nutricionales**. Se precargan 165 referencias para 15 etapas. Se aplican al confirmar. |
| Fichas locales de ingredientes y raciones de cada grupo | **Granja y cálculo → Fichas de alimentos / Programas de alimentación**. El saldo se registra por los flujos de inventario y movimientos. |
| Listas de razas, estados, causas, presentaciones, unidades y categorías | **Listas y contactos → Listas maestras**. Selecciona el área y luego la lista. |
| Nombres y notas de conceptos de egresos e inversiones | **Costos y finanzas → Catálogo de egresos / Catálogo CapEx**. Los formularios de selección muestran el nombre local y usan el identificador de clasificación del concepto. |
| Consumo medido o descuento automático por ración | **Granja y cálculo → Datos de la granja → Tema Alimentación**. El descuento por programa se aplica desde la confirmación de la opción activada. |

| Resultado | Registros necesarios |
|---|---|
| ICA de engorde y EPEF | Peso vivo total al ingreso del lote, peso vivo promedio actual, peso total de las bajas y consumo medido diario atribuido al mismo lote. Si las bajas y existencias dejan cantidades sin explicar, el ICA queda pendiente. |
| Conversión de alimento en huevo | Peso medio del huevo y consumo medido de postura que coincidan en fecha, especie, ubicación y lote cuando aplica. |
| Postura HD y HAA | Para HD, registra el conteo de aves que iniciaron cada día junto a la recolección del lugar o lote. Para HAA, selecciona un lote de postura con cantidad inicial y recolecciones vinculadas. |
| Costo unitario y autonomía | Registra el costo de las salidas y el destino de los huevos. El cálculo unitario vendible descuenta rotos, descartes, autoconsumo e incubación. Los días de cobertura con filtro de especie o lugar quedan pendientes mientras el inventario de alimento tenga saldo común para toda la granja. |

La conversión de pollitos continúa pendiente de registrar consumo atribuible al ciclo reproductivo. Los precios de compra y venta, costos de la granja e inventarios de apertura se diligencian con sus propios datos. Las tablas externas conservan su fuente oficial y las referencias normativas propias se administran desde **Normas, estándares y guías**.

## Auditoría histórica

**Corte del 23 de noviembre de 2026.** El código y PostgreSQL local se revisaron por separado. En la base local de una granja, los datos maestros y el inventario inicial ya permiten usar referencias y proyecciones. La postura, el pesaje, las ventas, los costos, los prorrateos y la mortalidad aún carecen de registros. El motor también tiene brechas de trazabilidad que seguirían afectando algunos KPI aunque se diligenciaran todos los formularios actuales.

El corte original de la [matriz filtrable en CSV](inventario-variables-biocorral.csv) tiene **1.927 filas**. Se añadieron **67 referencias maestras** identificadas durante la migración de supuestos operativos. Incluye **74 tablas y sus 1.078 campos**, **91 parámetros maestros**, **13 claves dinámicas identificadas de las cuales 10 tienen fila local**, **76 fichas del catálogo de fórmulas**, contratos de KPI, metas y umbrales del tablero, referencias por especie y raza, constantes de cálculo, política comercial y variables de entorno. La columna `fuente` permite volver al código. Las filas de tipo **Brecha** y **Estimación** identifican variables ausentes, sustituciones y conexiones parciales.

## Confirmación de datos maestros

Las filas históricas del CSV conservan el corte de la auditoría. Las filas añadidas muestran la referencia disponible y separan ese estado de la confirmación de cada granja. El flujo de confirmación vigente muestra en **Configuración → Catálogos** los valores confirmados, las propuestas por revisar y los campos pendientes de diligenciar. Los cálculos consultan el valor confirmado de la granja. Una propuesta se puede corregir antes de confirmar. Los datos propios del predio se conservan a partir de los registros existentes y requieren captura cuando están ausentes.

Las referencias iniciales de los parámetros de granja están en el [catálogo de referencias](../src/lib/configuration/master-references.json). Para el cálculo operativo se usa `app_settings`. La fecha de confirmación se conserva cuando se retira la cuenta que confirmó. [Confirmación de parámetros](../drizzle/0039_master_setting_confirmation.sql). Los parámetros por especie también tienen revisión explícita. Las filas existentes conservan sus valores y quedan pendientes de confirmar cuando se aplica la [migración de confirmación](../drizzle/0037_master_catalog_confirmation.sql).

Los KPI integrados pueden mostrar valores observados aunque falte una meta. El EPEF de pollo de engorde usa el mismo ICA medido por lote del comparativo de alimentación. Las operaciones que requieren un maestro responden con las claves faltantes y la ruta a Catálogos. El pesaje conserva los valores medidos cuando la tolerancia de uniformidad está pendiente.

Para completar el perfil de la granja de la auditoría se requieren sus datos reales de actividad, descripción, ubicación general, fecha de registro cuando exista, teléfono y correo. Los costos iniciales y demás precios por especie requieren respaldo de la granja. La política comercial corresponde a una fase posterior.

La valoración biológica y la depreciación también consultan valores confirmados. El grupo **Valoración biológica y activos** reúne los días de ciclo, las edades de postura, los porcentajes de avance y valor residual, los límites de extrapolación de pesos y la duración y vida útil de activos. Si faltan datos para una proyección, el motor conserva el costo comprobado y marca la valoración pendiente. En contabilidad analítica se informa el costo compartido que quedó sin asignar. La cobertura crítica de alimento y las referencias de biomasa para prorrateo también se ajustan desde Catálogos.

La calibración empírica, los ajustes de ración por clima, la antigüedad del huevo, las alertas de mortalidad, la reproducción, la incubación y la proporción de carbono en mezclas personalizadas consultan los parámetros confirmados. Sin lecturas de clima, el sistema conserva la ración base y deja pendiente el ITH. Los formularios de compostaje y faena esperan las mediciones de cada operación. La edad y el peso objetivo de nuevos lotes se toman de la ficha de especie o raza confirmada y pueden quedar vacíos mientras se revisa. La [migración de metas de lote](../drizzle/0038_batch_production_targets.sql) conserva los datos históricos y elimina los valores iniciales de la base para nuevas altas.

## Cómo interpretar el inventario

| Estado | Significado |
|---|---|
| Con dato / Parcial / Campo vacío | Cobertura en las filas existentes de la tabla local. Cuenta valores no nulos y no vacíos. Un cero o un falso cuentan como dato y pueden venir de un valor inicial. |
| Tabla sin registros | El campo existe y su tabla local tiene cero filas. No informa qué sucede en granjas de producción. |
| Igual al default / Distinto del default | El valor persistido coincide con el inicial del código o difiere de él. La diferencia puede venir de una edición, del onboarding o de una sincronización. |
| Campo sin definir | El dato requerido carece de una columna o una captura dedicada en el flujo revisado. |
| Editable | La matriz identifica la pantalla o ruta cuando se verificó. «Edición directa sin verificar» significa que el campo existe y falta validar su flujo de edición específico. |
| Hardcode / Respaldo fijo | El coeficiente, umbral o referencia está escrito en código o en un JSON versionado. Un respaldo fijo puede coexistir con un maestro editable que tiene prioridad. |

La cobertura SQL se obtuvo en una transacción de solo lectura. Excluye valores de secretos, datos personales, credenciales y contenidos de configuración persistidos. Las variables de entorno muestran presencia en archivos locales. Las 76 fichas de fórmulas se indexaron desde la [referencia del repositorio](formulas-y-calculos.md), y la tabla de brechas indica dónde la implementación merece una lectura distinta o más precisa. El alcance cubre datos persistidos y variables de negocio o configuración inventariadas. Los temporales de funciones, los literales de interfaz y las propiedades internas de documentos JSON libres quedan fuera del conteo de campos.

## Qué está diligenciado

| Bloque | Estado en la base local | Edición o procedencia |
|---|---|---|
| Parámetros maestros | **91/91** tienen fila. **67** conservan el valor inicial, **16** difieren y **8** están vacíos. | **87** se muestran en Catálogos → Parámetros. **4** se ocultan en esa pantalla y se administran según su ruta o módulo. [Definiciones y carga](../src/lib/settings.ts) · [API](../src/app/api/configuracion/parametros/route.ts) |
| Datos generales | Nombre, responsable, fecha de inicio operativo, país, departamento, municipio, código DANE, altitud y coordenadas tienen valores distintos del inicial. Faltan actividad principal, descripción, referencia general de ubicación, fecha de registro, teléfono y correo del responsable. | Configuración de granja. La selección de municipio puede completar datos geográficos. [API de parámetros](../src/app/api/configuracion/parametros/route.ts) |
| Otros maestros vacíos | Personalizaciones del catálogo normativo y mapeos manuales de productos SIPSA están vacíos. | Configuración especializada. Son campos opcionales. [Definiciones](../src/lib/settings.ts) |
| Animales y ubicaciones | **9 gallinas**, **1 lote**, **2 adquisiciones**, **10 traslados** y **3 ubicaciones**. El lote tiene cantidades y metas, con peso promedio y meta FCR vacíos. Hay altitud en **2/3** ubicaciones y área en **1/3**. Piso y temperatura de ubicación están vacíos. | Inventario inicial, adquisición, traslados y formularios de lote/ubicación. [Edición de lotes](../src/app/api/produccion/pollos/route.ts) · [Ubicaciones](../src/app/api/ubicaciones/route.ts) |
| Alimentación e insumos | **23 alimentos**, **57 líneas de programa**, **7 movimientos de alimento** y **4 insumos**. En los movimientos hay especie, lugar y costo unitario en **2/7** por atributo. Hay lisina y metionina+cistina digestibles en **2/23** alimentos por atributo. | Catálogo editable, movimientos manuales y rutina automática. [Programas](../src/app/api/configuracion/programas-alimentacion/route.ts) · [Movimientos](../src/app/api/produccion/alimentacion/movimientos/route.ts) |
| Producción y sanidad | **0** recolecciones, pesajes, bajas, incubaciones, sacrificios o eventos reproductivos. Hay **5** eventos de calendario sanitario, **36** plantillas, **171** puntos de estándar de peso y **0** lecturas IoT o tratamientos. | Formularios de producción y sanidad, catálogos de referencia e ingestión IoT. [Pesajes](../src/app/api/produccion/peso/route.ts) · [Sensores](../src/app/api/operaciones/sensores/route.ts) |
| Finanzas e inversiones | **0** transacciones, ventas de huevos/carne/animales/gallinaza, autoconsumos, prorrateos, activos, presupuestos y liquidaciones. Hay **1** perfil de personal. | Registro operativo, asientos vinculados y formularios de finanzas. [Libro financiero](../src/app/api/finanzas/finanzas/route.ts) · [Activos](../src/app/api/operaciones/activos/route.ts) |
| Gallinaza, planeación y fuentes | **26** factores y **2** registros de producción de gallinaza, **0** pilas de compostaje, **2** planes de parvada y **11** hitos. Hay **13** instantáneas y **4.545** observaciones externas. | Factores editables, generación operativa, importación o sincronización. [Factores](../src/app/api/configuracion/factores-gallinaza/route.ts) · [Plan de parvada](../src/app/api/produccion/plan-parvada/route.ts) · [Sincronización](../src/lib/external-sources/sync-orchestrator.ts) |

En los **9 registros activos** del catálogo por especie hay costo de referencia de alimento y precio de canal positivos. Las **4 filas de gallina, codorniz y pato** también tienen precio de huevo positivo. El **costo inicial por animal** no tiene valor positivo en ninguna de las 9 filas. El **valor al inicio de puesta** está en 1 fila y el **valor de reproductor** en 2. Esas referencias editables son distintas de los costos y precios de cada operación. [Carga de parámetros por especie](../src/lib/species-db.ts) · [Edición de especies](<../src/app/(app)/configuracion/catalogos/_components/EspeciesTab.tsx>)

## Brechas del corte histórico del 23 de noviembre de 2026

| Cálculo | Insumos que ya se pueden capturar | Brecha o sustitución vigente |
|---|---|---|
| **ICA/FCR real de engorde y EPEF** | Cantidades inicial y actual, fecha de inicio, peso del lote, pesajes, bajas y salidas de alimento. El lote admite una meta FCR. | Las salidas de alimento carecen de identificador de lote. Las bajas carecen de peso y el lote carece de un dato dedicado de biomasa inicial. El comparativo calcula alimento con ración × animales × días. El EPEF usa FCR de la especie/raza y respaldo **1,75**. Diligenciar la meta del lote por sí sola no alimenta ese cálculo. [KPI](../src/app/api/analisis/kpis/route.ts#L400) · [Comparativo](../src/app/api/produccion/alimentacion/comparativo/route.ts#L157) |
| **FCR de huevo y de pollitos en Inicio** | Recolección por calibre, movimientos de alimento, huevos cargados y nacimientos. | El huevo usa kg agregados de alimento por **unidad**. Para kg/kg se necesita masa de huevo medida y consumo atribuible a postura. La producción de huevo carece de captura dedicada de peso promedio. El indicador de pollitos cruza alimento de 30 días con nacimientos acumulados. [Inicio](../src/app/api/dashboard/route.ts#L201) · [Producción de huevo](../src/db/schema.ts#L425) |
| **Postura HD y HAA** | Recolección, fecha, especie, lugar y lote cuando aplica. Inventario actual, bajas, traslados y cantidad inicial en lotes. | HD usa la población elegible al momento de consultar multiplicada por los días. HAA combina gallinas presentes con cantidades iniciales de lotes elegibles y también divide por días. Para una serie histórica se necesita reconstruir aves al inicio de cada día y fijar la cohorte inicial del lote para HAA. El `batchId` llega al enriquecimiento, pero los KPI base de postura, mortalidad y EPEF no lo aplican. [KPI base](../src/app/api/analisis/kpis/route.ts#L225) |
| **CV, uniformidad y ganancia diaria** | El formulario de pesaje admite pesos individuales, muestra, fecha, lote y promedio. | Cero pesajes locales. CV y uniformidad requieren datos individuales y la ganancia requiere un pesaje previo comparable. La media del KPI descarta valores iguales a cero y la consulta limita los pesajes a **50** antes de filtrar. [Pesajes](../src/app/api/produccion/peso/route.ts#L97) · [Agregación](../src/app/api/analisis/kpis/route.ts#L390) |
| **Ventana de beneficio y curva de peso** | Metas por lote, curvas editables y altitud y tipo de piso por ubicación. | La alerta de beneficio usa edad y peso, con bandas fijas. La curva ambiental usa altitud y piso de la ubicación seleccionada. La ventilación forzada carece de una variable dedicada conectada a la curva. [Ventana de beneficio](../src/app/api/analisis/kpis/route.ts#L409) · [Calibración](../src/app/api/analisis/curvas/route.ts#L63) |
| **Costo y margen por huevo o kg** | Compras, salidas valorizadas, egresos, nómina, activos, prorrateos, recolección, sacrificio, ventas y destinos. | Parte del costo de alimento, insumos y prorrateo sigue agregándose sin la dimensión de lote aun con el filtro de lote. La contabilidad analítica de huevo descuenta rotos y descartes del denominador, pero no retiro a incubación o autoconsumo. Si falta peso vivo en sacrificio, la ruta de carne lo estima desde el peso canal con rendimiento fijo de **72 %**. [Contabilidad analítica](../src/lib/analytics/contabilidad-analitica.ts#L452) |
| **Autonomía de alimento** | Saldo, unidad de inventario, salidas fechadas, especie y ubicación. | Si hay salidas en el periodo, usa el consumo registrado. De lo contrario, estima con animales × ración maestra y respaldo de **110 g/día** si falta la especie. El numerador de stock es global en la granja, incluso al filtrar consumos. [Cálculo y origen del resultado](../src/lib/kpi-dashboard-server.ts#L800) |
| **ROI, payback y patrimonio** | CAPEX, costo, fecha, vida útil, valor residual, ingresos, egresos, movimientos biológicos y referencias de valoración. | Cero activos y transacciones locales. ROI requiere inversión computable. Payback requiere además utilidad positiva. El valor biológico puede usar precios maestros o referencias según el dato disponible. [ROI](../src/app/api/analisis/kpis/route.ts#L443) · [Valoración biológica](../src/lib/analytics/biological-valuation.ts#L703) |
| **Reproducción e incubación** | Monta/empadre, códigos de madre y padre, parto, crías vivas, destete, huevos cargados y eclosión. | Cero eventos locales. Los eventos de cuyes registran hembras y destetes, pero no se identificó una salida para crías destetadas por hembra empadrada del ciclo. [Reproducción](../src/app/api/produccion/reproduccion/route.ts) · [Incubación](../src/app/api/produccion/incubacion/route.ts) |

## Edición y valores fijos en el corte histórico

| Editable desde la aplicación | Valor fijo en el despliegue |
|---|---|
| Parámetros de incubación y retiro aplicables al flujo, días de vacío sanitario, horizonte de alimento, tolerancia de uniformidad, temperaturas de bodega y supuestos de nómina. | Clasificación de calibres NTC, fórmula y umbrales ITH, amoníaco, límites generales de sensores y coeficientes de ajuste ambiental. [Parámetros](../src/lib/settings.ts) · [Calibres](../src/lib/ntc1240.ts) · [Sensores](../src/lib/sensor-metrics.ts) |
| Parámetros por raza, FCR de referencia, peso y edad objetivo, precios, raciones, estándares de peso, vacunas y factores de gallinaza. | Referencias biológicas de respaldo, requisitos nutricionales fijos por especie/etapa, pesos y raciones de respaldo del comparativo y parte de los plazos y umbrales de compostaje. [Especies](../src/lib/species-params.ts) · [Nutrición](../src/lib/feeding/nutrition-validator.ts) · [Compostaje](../src/app/api/operaciones/compostaje/route.ts) |
| Preferencias del tablero y metas personales en los widgets que las admiten. La base local tiene una configuración de granja y una personal. | Metas iniciales del catálogo de widgets, umbrales de aviso y crítico, bandas derivadas de la meta y lógica de selección. Una meta personalizada cambia la evaluación visual. [Catálogo KPI](../src/lib/kpi-dashboard.ts) · [Preferencias](../src/lib/kpi-dashboard-server.ts#L271) |
| Credenciales y configuración por entorno a cargo del operador. | Tarifas, escalas, cuotas y límites procedentes del JSON comercial versionado. [Plantilla de entorno](../.env.example) · [Catálogo comercial](../src/lib/pricing/iwagranja-pricing-v2.3.2.json) |

Para usar el CSV en operación, filtra `tipo = Parámetro maestro` y `estado_local = vacío` para ver la configuración pendiente. Filtra `tipo = Campo SQL` por dominio y estado para ver qué se puede capturar hoy. Las filas **Brecha** muestran qué datos o conexiones necesita el motor. Prioriza la trazabilidad del consumo y costo por lote junto con los pesajes de ingreso y bajas para ICA/EPEF. Para postura y costo por huevo, prioriza el inventario histórico diario y el uso consistente de los destinos de recolección.
