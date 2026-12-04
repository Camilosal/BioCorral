# Piloto de onboarding y seguimiento

El piloto personal se habilita en el runtime de IwaGranja con `IWAGRANJA_ONBOARDING_PILOT_FARMS`, una lista de identificadores de granja separados por comas. Aplicar la migración 0037 antes de habilitar escrituras de inventario con edad desconocida. Para retirar la experiencia piloto, quitar los identificadores de la lista. Conservar la migración aplicada y los borradores.

Aplicar la migración 0038 al publicar esta versión. Habilita el registro de cambios de Finanzas con el mismo alcance de granja que la transacción y conserva las restricciones del ciclo de vida.

El piloto de proyectos usa `IWAGRANJA_PROJECT_PILOT_FARMS`, `FORMACION_API_URL` e `IWAGRANJA_PROJECT_HMAC_SECRET`. Ambas listas `*_PILOT_FARMS` aceptan `*` para apertura general a todas las granjas reales y nuevas (en proyectos sigue siendo seguro porque Formación solo devuelve compromisos cuando existe vinculación explícita en Strapi y `/inicio` oculta la tarjeta cuando `commitments` llega vacío). Configurar el mismo secreto de integración en Formación. La matrícula activa en Formación incluye `metadata.iwagranjaFarmId` y está vinculada a una edición vigente y a la identidad IwaGranja del estudiante. El hito incluye `metadata_json.iwagranjaVersion` y `metadata_json.iwagranjaActivities`, una lista de rutas de actividades aceptadas. Crear y revisar estas vinculaciones con el responsable del piloto antes de habilitar la granja.

La API de Formación recibe una solicitud firmada para consultar, aceptar, revisar evidencia, compartirla o retirar la aceptación. Cada versión tiene su propio consentimiento. El envío transmite el tipo de actividad y la fecha de confirmación mostrados en la vista previa. Formación guarda una referencia idempotente en su inbox. Cambiar versión, desvincular la matrícula o retirar la aceptación impide nuevos envíos para ese compromiso.

En Formación, el panel de convenios muestra a sus coordinadores el agregado de evidencias compartidas por cohorte. Los conteos excluyen eventos de otros convenios y no exponen nombres ni datos productivos. El seguimiento individual de activación continúa en IwaGranja.

Para reproducir la prueba de persistencia, usa una base sintética con la migración aplicada y ejecuta `IWAGRANJA_RUN_ONBOARDING_PILOT_TESTS=1 npx vitest run tests/onboarding-evolution-db.test.ts`. El caso deja su granja de prueba en esa base. Comprueba fecha de nacimiento desconocida, exclusión del saldo inicial en el KPI, primera jornada, segunda jornada y reenvío idempotente.
