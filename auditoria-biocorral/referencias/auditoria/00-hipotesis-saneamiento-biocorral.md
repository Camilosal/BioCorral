# BioCorral — Hipótesis de saneamiento para auditoría de código

**Referencia:** REF-AUD-00  
**Versión:** 1.0  
**Fecha de corte:** 22 de noviembre de 2026, Colombia  
**Repositorio:** `Camilosal/BioCorral`  
**SHA de referencia:** `d6cbd80239da00f14147ac57be30f2d07e1677a3`  
**Especificación:** Documento Maestro Flujo B 2.3  
**Propósito:** Orientar seis auditorías especializadas dentro de Antigravity.

---

## 1. Alcance y reglas de verificación

Este documento recopila hipótesis de auditoría derivadas de la inspección estática previa de BioCorral y de los criterios del Manual Maestro 2.3.

**Ninguna hipótesis constituye por sí sola un defecto confirmado en ejecución.**

El auditor debe verificar el SHA de la rama local antes de comenzar. Si el código cambió, deberá comparar los hallazgos con la nueva implementación y registrar las diferencias.

### Estados de verificación

- `CONFIRMADO_POR_PRUEBA`: se reprodujo el comportamiento o se demostró su corrección mediante prueba ejecutada.
- `IMPLEMENTADO_NO_VALIDADO`: existe la solución en código, pero falta ejecución suficiente.
- `PARCIAL`: el comportamiento se resuelve solo en algunos caminos o contextos.
- `AUSENTE`: no se encontró la capacidad requerida después de revisar los puntos de integración.
- `BLOQUEADO`: falta entorno, información o acceso para verificar.
- `DIFERIDO_APROBADO`: funcionalidad excluida expresamente del alcance del MVP.
- `NO_APLICA`: el criterio no corresponde al caso evaluado.

### Evidencia obligatoria por hipótesis

Cada verificación debe registrar:

1. Identificador de hipótesis y hallazgo original.
2. SHA, archivos y líneas actuales.
3. Camino real de ejecución, desde interfaz hasta persistencia y resultado.
4. Prueba existente, nueva prueba propuesta o reproducción manual.
5. Datos iniciales y resultado esperado.
6. Resultado observado y logs.
7. Estado de verificación.
8. Riesgo residual y acción necesaria.

**Restricciones:** No modificar código ni producción durante la investigación. Las pruebas con escrituras deberán ejecutarse exclusivamente en una base temporal o staging autorizado.

---

# A02 — Integridad, offline y sincronización

**Objetivo:** demostrar que los registros se conservan, sincronizan correctamente y permanecen aislados por usuario y granja.

### H-A02-01 — Aislamiento de mutaciones offline heredadas

**Prioridad:** P0  
**Hallazgo original:** OFF-01  
**Observación previa:** `mutationMatchesFarm()` permite compatibilidad con mutaciones sin `farmId`.

**Hipótesis:** una mutación antigua sin granja identificada podría entrar en la cola activa de otra granja.

**Inspeccionar:** `src/lib/offline/db.ts`, `syncManager.ts` y almacenamiento IndexedDB.

**Prueba:** crear una mutación heredada sin `farmId`, cambiar de granja y ejecutar la sincronización.

**Cierre:** ninguna mutación sin origen verificable se envía automáticamente; existe una recuperación segura de registros heredados.

### H-A02-02 — Aislamiento por usuario dentro de la misma granja

**Prioridad:** P0  
**Hallazgo original:** OFF-01.

**Hipótesis:** separar los registros solamente por `farmId` podría permitir compartir borradores o preferencias privadas entre usuarios de la misma granja.

**Prueba:** dos cuentas autorizadas en un mismo dispositivo, con operaciones y borradores diferentes.

**Cierre:** cada dato respeta su alcance de usuario o granja y no se expone a quien no corresponde.

### H-A02-03 — Operaciones admitidas en la cola offline

**Prioridad:** P0  
**Observación previa:** `shouldQueueApiMutation()` admite múltiples operaciones mediante reglas generales y exclusiones.

**Hipótesis:** podrían encolarse endpoints sin idempotencia o sin procedimiento de recuperación suficientemente probado.

**Prueba:** enumerar todos los endpoints encolables y verificar la compatibilidad de cada uno con reintentos, versiones y confirmaciones.

**Cierre:** lista positiva de operaciones offline certificadas; las no compatibles requieren conexión o un procedimiento seguro específico.

### H-A02-04 — Respuesta HTTP 409 y conservación del registro

**Prioridad:** P0  
**Hallazgo original:** INT-01.  
**Observación previa:** se implementó `classifySyncHttpResponse()`.

**Hipótesis de no regresión:** la corrección debería distinguir correctamente una duplicación confirmada de un conflicto de negocio.

**Prueba:** simular stock insuficiente, versión obsoleta y mutación idempotente repetida.

**Cierre:** solamente se descartan mutaciones cuya persistencia esté confirmada; los conflictos reales permanecen recuperables.

### H-A02-05 — Identificador estable y confirmación idempotente

**Prioridad:** P0  
**Hallazgo original:** INT-03.

**Hipótesis de no regresión:** una solicitud cuyo servidor confirma la escritura, pero cuya respuesta se pierde, no debería producir duplicados al reintentarse.

**Prueba:** interrumpir la respuesta después de guardar la operación y reenviarla con el mismo `mutationId`.

**Cierre:** un único evento persistido y un recibo verificable.

### H-A02-06 — Equivalencia entre API online y batch

**Prioridad:** P0  
**Hallazgos originales:** INT-02 e INT-04.  
**Observación previa:** existen `registerEggProduction()` y `registerFeedMovement()`.

**Hipótesis de no regresión:** ambos caminos deben ejecutar exactamente las mismas reglas de dominio.

**Prueba:** repetir operaciones válidas e inválidas por API directa y sincronización batch.

**Cierre:** equivalencia de validaciones, cantidades, costos, efectos derivados y respuestas.

### H-A02-07 — Recuperación completa del wizard

**Prioridad:** P0  
**Hallazgo original:** OFF-02.

**Hipótesis:** el wizard puede conservar un borrador pendiente, pero todavía debe verificarse el ciclo completo de recuperación y confirmación.

**Prueba:** registrar parcialmente, desconectar, recargar, completar, sincronizar y reabrir.

**Cierre:** no hay pérdida, duplicación ni declaración falsa de configuración terminada.

### H-A02-08 — Disponibilidad offline realmente comprobada

**Prioridad:** P0 para Flujo B  
**Criterios:** AC-27, AC-28, AC-39.

**Hipótesis:** descargar pantallas y endpoints no garantiza que las acciones productivas funcionen en modo avión.

**Prueba:** preparar dispositivo, desactivar red, abrir rutas esenciales, leer datos, escribir un registro, cerrar y recuperar.

**Cierre:** `offline_ready` refleja pruebas efectivas de lectura/escritura y recursos disponibles, no solamente descarga de caché.

---

# A03 — Operaciones, inventarios y conciliación

**Objetivo:** comprobar que cada operación productiva tiene una fuente de verdad y que sus efectos derivados son consistentes.

### H-A03-01 — Autoconsumo sin precio

**Prioridad:** P0  
**Hallazgo:** DAT-01.  
**Observación previa:** el código fue modificado para conservar cantidades sin valoración.

**Hipótesis de no regresión:** los registros sin precio deberían aparecer correctamente en producción, Soberanía e informes.

**Prueba:** registrar huevos y carne destinados al hogar sin precio de referencia.

**Cierre:** cantidades conservadas, valoración no disponible y ausencia de cifras económicas inventadas.

### H-A03-02 — Duplicados de autoconsumo

**Prioridad:** P0  
**Hallazgo:** DAT-02.

**Hipótesis:** las comprobaciones de duplicados pueden resultar insuficientes para registros manuales, automáticos y concurrentes.

**Prueba:** registrar el mismo evento desde producción y Soberanía, así como dos peticiones simultáneas.

**Cierre:** un hecho alimentario se contabiliza una sola vez; un registro adicional legítimo puede distinguirse mediante su origen.

### H-A03-03 — Destinos ambiguos de huevos históricos

**Prioridad:** P1  
**Hallazgo:** DAT-03.

**Hipótesis:** el fallback de inventario puede interpretar registros antiguos sin asignación explícita como comercializables.

**Prueba:** crear registros históricos con destinos cero, nulos y explícitos.

**Cierre:** el sistema diferencia asignación conocida, inferencia heredada y destino pendiente, sin reinterpretar silenciosamente los datos.

### H-A03-04 — Conservación de cantidades y saldos

**Prioridad:** P0  
**Hallazgo:** DAT-05.

**Hipótesis:** la combinación de recolecciones, ventas, consumo, pérdidas, ediciones o anulaciones podría producir saldos divergentes.

**Prueba:** ejecutar secuencias completas y comprobar ecuaciones de conservación para huevos, animales, carne y alimento.

**Cierre:** saldos conciliados o diferencias identificadas con causa y registros fuente.

### H-A03-05 — Unidades y autonomía alimentaria

**Prioridad:** P1  
**Hallazgo:** DAT-06.

**Hipótesis:** la normalización a kg no garantiza que todos los registros históricos y consumos sean convertibles correctamente.

**Prueba:** alimentos registrados en kg, gramos, bultos, unidades y formatos históricos.

**Cierre:** unidades convertibles normalizadas; unidades desconocidas señaladas como no calculables.

### H-A03-06 — Edición y anulación de registros

**Prioridad:** P1  
**Hallazgo:** DAT-08.

**Hipótesis:** corregir una operación podría actualizar el registro fuente sin revertir todos los efectos derivados.

**Prueba:** editar y anular recolección, venta, consumo, sacrificio y mortalidad con movimientos relacionados.

**Cierre:** reversión transaccional completa, trazabilidad del cambio y saldos consistentes.

### H-A03-07 — Consultas con efectos secundarios

**Prioridad:** P1  
**Hallazgo:** DAT-09.  
**Observación previa:** determinadas consultas ejecutan `runFeedProgramCatchup()`.

**Hipótesis:** un GET podría materializar movimientos que modifican inventario o costos.

**Prueba:** comparar estado de la base antes y después de consultas de solo lectura, incluyendo el consolidado de inventarios.

**Cierre:** las lecturas no generan escrituras inesperadas; cualquier materialización es explícita, idempotente y auditable.

### H-A03-08 — Servicio de conciliación realmente operativo

**Prioridad:** P0 antes de ampliar adopción  
**Observación previa:** existe `runFarmReconciliationReport()`.

**Hipótesis:** el servicio puede funcionar en tests, pero no estar integrado en un proceso de control de calidad por granja.

**Prueba:** ejecutarlo sobre un dataset representativo con discrepancias conocidas.

**Cierre:** informe reproducible, por granja y periodo, que identifique diferencias sin modificar los registros.

---

# A04 — Indicadores, KPI y resultados económicos

**Objetivo:** demostrar que los resultados responden correctamente las preguntas del productor y no confunden hechos, estimaciones y proyecciones.

### H-A04-01 — «Utilidad Neta Hoy» en MicroInsight

**Prioridad:** P0  
**Hallazgo:** KPI-02.  
**Observación previa:** el generador de huevos todavía contiene esa expresión.

**Hipótesis:** se presenta como utilidad neta un cálculo que excluye costos relevantes y puede utilizar producción valorizada como si fuera ingreso.

**Prueba:** generar MicroInsight con recolecciones, alimento y costos incompletos.

**Cierre:** solo se presenta utilidad neta si el método y los datos la respaldan; en caso contrario se muestra el concepto parcial o una estimación claramente etiquetada.

### H-A04-02 — Ahorro familiar y sustitución bruta

**Prioridad:** P0  
**Hallazgo:** KPI-06.

**Hipótesis:** Soberanía continúa denominando ahorro efectivo a cantidades valorizadas mediante precios de referencia.

**Prueba:** analizar todas las etiquetas, tarjetas, gráficos, reportes y mensajes compartidos.

**Cierre:** nomenclatura coherente y separación entre cantidad, valor bruto estimado y ahorro neto demostrado.

### H-A04-03 — Márgenes de ventas con costos estimados

**Prioridad:** P1  
**Hallazgo:** KPI-03.

**Hipótesis:** algunos márgenes pueden utilizar costos de referencia no trazables al producto vendido.

**Prueba:** ventas con costo real, costo estimado y costo desconocido.

**Cierre:** fuente de costo identificada; ausencia de utilidad confirmada cuando faltan datos.

### H-A04-04 — Promedio diario de huevos

**Prioridad:** P1  
**Hallazgo:** KPI-05.  
**Observación previa:** se implementó `computeDailyEggAverage()`.

**Hipótesis de no regresión:** el promedio debe depender de los días observados, no del número de capturas.

**Prueba:** tres registros el mismo día y uno al día siguiente.

**Cierre:** fórmula, denominador, periodo y etiqueta coherentes.

### H-A04-05 — Consistencia entre tableros

**Prioridad:** P1  
**Hallazgos:** KPI-07 y KPI-11.

**Hipótesis:** disponer de `KPI_CONTRACT_DICTIONARY` no garantiza que Inicio, Producción, Finanzas, Soberanía y MicroInsight utilicen el mismo cálculo.

**Prueba:** comparar resultados para la misma granja, fecha y datos.

**Cierre:** igualdad de métricas equivalentes o diferencias de alcance explicadas.

### H-A04-06 — Time to First Value

**Prioridad:** P1  
**Hallazgo:** KPI-08.

**Hipótesis:** la métrica actual todavía aproxima el tiempo mediante duraciones del wizard y capturas, en lugar de medir timestamps de una utilidad real.

**Prueba:** simular activación, espera, primera operación y confirmación con tiempos conocidos.

**Cierre:** intervalo real basado en eventos y estados verificables.

### H-A04-07 — Hábitos y rachas pertinentes

**Prioridad:** P1  
**Hallazgo:** KPI-09.

**Hipótesis:** las nuevas reglas por especie y objetivo deben comprobarse en las ocho familias de registros y con actividad offline.

**Prueba:** granja vacía, cuyes sin ponedoras, granja comercial, autoconsumo y registros pendientes.

**Cierre:** rachas parten de cero y únicamente consideran actividades reales y pertinentes.

### H-A04-08 — Afirmaciones técnicas y económicas no sustentadas

**Prioridad:** P1  
**Hallazgos:** KPI-04 y revisión editorial de MicroInsight.

**Hipótesis:** algunas cápsulas todavía podrían presentar porcentajes de mejora, consejos técnicos o referencias normativas sin procedencia suficiente.

**Prueba:** inspeccionar los ocho generadores, identificar cifras constantes, supuestos y fuentes.

**Cierre:** afirmaciones sensibles respaldadas, revisadas o reformuladas como orientación prudente.

### H-A04-09 — Calidad y procedencia de los indicadores

**Prioridad:** P1  
**Criterios:** AC-31, AC-34, AC-102–107.

**Hipótesis:** el campo de calidad puede existir en los contratos, pero no presentarse ni propagarse consistentemente.

**Prueba:** indicadores confirmados, estimados, incompletos y pendientes de sincronizar.

**Cierre:** cada resultado conserva fuente, periodo, unidad, supuestos y estado de calidad a través de sus consumidores.

---

# A05 — Onboarding, objetivos y apropiación

**Objetivo:** validar la implementación real del Flujo B frente al Manual Maestro 2.3.

### H-A05-01 — Propósitos por alcance

**Prioridad:** P1  
**Observación previa:** `purposes` y `primaryPurpose` forman parte de la configuración progresiva de la granja.

**Hipótesis:** dos usuarios de una misma granja pueden compartir indebidamente objetivos que deberían ser personales.

**Prueba:** cuentas distintas con objetivos diferentes, incluida una relación con agregador.

**Cierre:** objetivos de usuario, granja y proyecto diferenciados y versionados.

### H-A05-02 — Permisos para editar propósitos

**Prioridad:** P1  
**Observación previa:** `PATCH /api/onboarding` exige `settings:manage`.

**Hipótesis:** un operario podría no poder declarar objetivos propios sin permisos administrativos.

**Prueba:** consultar y modificar propósitos con cada rol permitido.

**Cierre:** declarar preferencias personales no exige administrar la granja; cambiar configuraciones institucionales sí mantiene control RBAC.

### H-A05-03 — Objetivos institucionales y consentimiento

**Prioridad:** P1 para agregadores  
**Criterios:** AC-114–116.

**Hipótesis:** `projectPurposes` y `acceptedSharedPurposes` no constituyen por sí solos una inscripción individual con consentimiento, versión y revocación.

**Prueba:** gestor propone un objetivo y dos beneficiarios lo aceptan o rechazan.

**Cierre:** decisiones individuales auditables y permisos de acceso independientes.

### H-A05-04 — Preparación antes del wizard

**Prioridad:** P0 para Flujo B  
**Criterios:** AC-26–28 y AC-89.

**Hipótesis:** el wizard puede abrirse antes de una comprobación real de funcionamiento offline.

**Prueba:** usuario nuevo, PWA no preparada, instalación incompleta o almacenamiento bloqueado.

**Cierre:** existe puerta de preparación verificable o un tratamiento explícito y seguro de los estados no listos.

### H-A05-05 — Tres misiones con valor incremental

**Prioridad:** P1  
**Criterios:** AC-99 y recorridos Día 1.

**Hipótesis:** el wizard conserva tres pantallas, pero entrega su utilidad principalmente al finalizar.

**Prueba:** completar M1, abandonar, regresar, completar M2, perder conectividad y retomar M3.

**Cierre:** progreso recuperable y resultado comprensible después de cada misión, sin duplicar entidades.

### H-A05-06 — Recomendaciones realmente adaptadas

**Prioridad:** P1  
**Observación previa:** 69 nudges y adaptador por propósito/especie.

**Hipótesis:** priorizar mensajes no necesariamente cambia la siguiente acción hacia la necesidad más pertinente.

**Prueba:** mismo estado productivo con objetivos hogar, ingresos y mixto.

**Cierre:** recomendaciones diferentes cuando corresponde, explicables, accionables y sin restringir módulos autorizados.

### H-A05-07 — Objetivo, meta y evidencia

**Prioridad:** P1–P2  
**Criterios:** AC-102, AC-117–119.

**Hipótesis:** seleccionar una finalidad no permite todavía conocer cuánto se ha avanzado hacia una meta medible.

**Prueba:** configurar objetivo opcional, registrar operaciones y evaluar el resultado.

**Cierre:** la aplicación separa intención, meta, actividad y resultado con evidencia válida.

### H-A05-08 — Primera utilidad y apropiación autónoma

**Prioridad:** P1  
**Criterios:** AC-40 y AC-118–120.

**Hipótesis:** completar onboarding o abrir una cápsula podría contarse como apropiación sin una acción real posterior.

**Prueba:** usuarios que abandonan, completan wizard sin registrar y realizan una segunda operación sin ayuda.

**Cierre:** indicadores separados de activación, primera utilidad, repetición autónoma y sincronización.

---

# A06 — UX, Escuela, Mi Red e interfaces físicas

**Objetivo:** comprobar que el productor puede recorrer tareas completas sin confusión, duplicación o promesas de funcionalidades futuras.

### H-A06-01 — Formularios diferentes para una misma operación

**Prioridad:** P1  
**Hallazgo:** DAT-11 / UX-06.

**Hipótesis:** Captura Rápida y formularios especializados podrían aplicar reglas o mensajes distintos.

**Prueba:** ejecutar el mismo evento desde todas las entradas disponibles.

**Cierre:** operación y resultado consistentes, aunque la presentación sea diferente.

### H-A06-02 — Lenguaje y estados de los datos

**Prioridad:** P0–P1  
**Hallazgos:** UX-01, UX-03 y UX-10.

**Hipótesis:** algunas pantallas todavía confunden producción, reserva comercial, venta, ahorro, estimación y registro confirmado.

**Prueba:** revisar interfaces, notificaciones, mensajes compartidos y reportes.

**Cierre:** términos homogéneos y estados comprensibles en todas las vistas.

### H-A06-03 — Formularios y modales móviles

**Prioridad:** P1  
**Observación previa:** se implementó `PortalDialog` y una barra responsiva.

**Hipótesis:** las pruebas de componentes no garantizan ausencia de bloqueos con teclado táctil, scroll o cambios de orientación.

**Prueba:** navegador móvil y dispositivos reales con formularios largos.

**Cierre:** navegación, accesibilidad, foco, teclado y guardado funcionales.

### H-A06-04 — Escuela todavía no operativa

**Prioridad:** P1 para integración segura  
**Observación previa:** `SCHOOL_MODULE_MOUNTED = false`.

**Hipótesis:** la MicroInsight puede anunciar una microlección que termina en una guía o página normativa y generar expectativas equivocadas.

**Prueba:** seguir todas las acciones formativas desde las ocho familias de MicroInsight.

**Cierre MVP:** cada acción abre contenido real y autorizado, sin afirmar que la Escuela completa está operativa.

**Estado de producto:** Escuela ampliada diferida hasta lanzamiento independiente.

### H-A06-05 — Mi Red todavía en desarrollo

**Prioridad:** P1 para integración segura.

**Hipótesis:** pueden existir accesos, recomendaciones o expectativas de recursos externos que aún no están disponibles o verificados.

**Prueba:** inspeccionar rutas, enlaces, proveedores, permisos y acciones de contacto.

**Cierre MVP:** las sugerencias solo aparecen si tienen destino real; no se inventan aliados, vigencias ni contactos realizados.

**Estado de producto:** portal Mi Red diferido.

### H-A06-06 — QR e IwaTags

**Prioridad:** P2  
**Criterios:** AC-61–88.

**Hipótesis:** QR está disponible, pero no se ha comprobado una identidad física común NFC/QR/código ni sus reglas de acceso completas.

**Prueba:** escanear identificadores válidos, inválidos, revocados y ajenos a la granja.

**Cierre MVP:** conservar funcionalidad QR y seguridad existente.

**Estado de producto:** IwaTags NFC y piloto físico diferidos.

---

# A07 — Seguridad, migraciones, CI y publicación

**Objetivo:** comprobar que el código puede integrarse y desplegarse de forma segura.

### H-A07-01 — Fallos de GitHub Actions

**Prioridad:** P0  
**Observación previa:** varias ejecuciones de CI terminaron en fallo con trabajos sin pasos visibles.

**Hipótesis:** el problema podría estar en infraestructura, permisos, runners o configuración; no se ha identificado la causa.

**Prueba:** revisar logs, disponibilidad de Actions, permisos y ejecutar el pipeline completo en un ambiente controlado.

**Cierre:** ejecución verde en el SHA definitivo, con logs y resultados accesibles.

### H-A07-02 — Migraciones 0021 y 0022

**Prioridad:** P0 antes de migrar datos reales.

**Hipótesis:** la reclasificación de alimentos por códigos y coincidencias de nombres podría modificar indebidamente especies compatibles o datos del catálogo.

**Prueba:** ejecutar ambas migraciones sobre copia representativa, con diferencias antes/después.

**Cierre:** cambios esperados documentados, sin pérdidas, duplicados ni alteraciones injustificadas.

### H-A07-03 — Consistencia nutricional del catálogo

**Prioridad:** P1  
**Observación previa:** referencias como `IG-125` presentan valores distintos entre seeds y migración.

**Hipótesis:** pueden existir atributos nutricionales heterogéneos para referencias equivalentes.

**Prueba:** comparar catálogo maestro, semillas, migraciones y datos insertados.

**Cierre:** referencia única aprobada, procedencia documentada y diferenciación entre valores ilustrativos y análisis de producto comercial.

### H-A07-04 — Seguridad entre tenants en todos los endpoints

**Prioridad:** P0  
**Observación previa:** existen RLS, contexto de granja y pruebas de aislamiento.

**Hipótesis de no regresión:** rutas batch, servicios compartidos y endpoints nuevos podrían omitir accidentalmente alguna comprobación de tenant o RBAC.

**Prueba:** solicitudes con roles y granjas diferentes sobre cada operación crítica