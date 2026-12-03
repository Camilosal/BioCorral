# Resultados de Ejecución Controlada — `A02-B1` (`BATERIA_1_PURA`)

> **Compatibilidad de marca (2026-12-03):** BioCorral es el nombre editorial del producto; Iwagé sigue siendo el ecosistema matriz. Se conservan literales técnicos heredados (`IWAGRANJA_*`, `app_gallinero`, `el_gallinero*`, bases, caché, rutas y dominios como `gallinero.iwage.co` y `biocorral.iwage.co`). Este cambio documental no implica que DNS o servicios externos hayan migrado.

- **Fecha / Hora UTC:** `2026-11-23T03:58:00Z`
- **SHA auditado:** `d6cbd80239da00f14147ac57be30f2d07e1677a3` (worktree `/home/ubuntu/iwagranja-audit-lab-a01/worktree`)
- **Ejecutor:** `/home/ubuntu/iwagranja-audit-lab-a01/launchers/run-audit.sh` (`vitest-runner` en red `Internal=true`)
- **Base conectada:** `iwagranja_audit_lab` (`audit_lab_user`)
- **Alcance:** Exclusivamente las **`11` suites** clasificadas como `BATERIA_1_PURA` en [a01-safe-suites.csv](file:///home/ubuntu/negocio/data/app_gallinero/auditoria-biocorral/A01/a01-safe-suites.csv). No se ejecutaron `BATERIA_1B`, `BATERIA_2`, `BATERIA_3`, suites destructivas ni Playwright.

> [!NOTE]
> **Resumen y Dictamen para `BATERIA_1B`:** **`APTO_PARA_AUTORIZACION_BATERIA_1B`**
> Las **`11/11` suites (`59/59` tests)** de `BATERIA_1_PURA` finalizaron con código de salida `0`, `0` fallos, `0` omitidos y **`0` modificaciones en las 75 tablas** de `iwagranja_audit_lab`. Queda formalmente registrado el hallazgo **`H-A07-07` (P0)**. El `NO-GO` para `BATERIA_1B` y siguientes permanece vigente hasta nueva autorización explícita.

---

## 1. Verificaciones Previas y Línea Base (`00_prechecks_and_baseline.txt`)

| Check | Verificación | Resultado observado | Estado |
|---|---|---|---|
| **1** | **Gates `G1–G5, G7, G8`** (`G6 = NO_APLICA_EN_ESTA_FASE`) | Confirmados activos (`Internal=true`, `PortBindings={}`, worktree `:ro`). | **`PASS`** |
| **2** | **Worktree SHA exacto y repo principal** | Worktree limpio en `d6cbd80239da00f14147ac57be30f2d07e1677a3`; repo principal conserva intactos los `8` archivos locales. | **`PASS`** |
| **3** | **BD y usuario exclusivos** | `current_database = iwagranja_audit_lab`, `current_user = audit_lab_user`. | **`PASS`** |
| **4** | **Ausencia de redes externas** | `ip route` sin gateway por defecto; `audit-guard.mjs --check-env` en `PASS` (`0` secretos). | **`PASS`** |
| **5** | **Línea base previa (`01_db_baseline_before.json`)** | `75` tablas medidas en `public`, `schema_migrations = 23`, `catalogos = 247`. | **`PASS`** |
| **6** | **Espacio en disco** | `/dev/sda1` con `4.0G` disponibles (`98%` usado). | **`PASS`** |
| **7** | **Selección de suites** | Exactamente `11` suites con `bateria_asignada = BATERIA_1_PURA`. | **`PASS`** |

---

## 2. Resultado por Suite (`BATERIA_1_PURA` — Secuencial)

Todas las suites se ejecutaron individualmente mediante `/home/ubuntu/iwagranja-audit-lab-a01/launchers/run-audit.sh vitest run <suite> --reporter=verbose`. Tras cada suite se compararon los conteos de las `75` tablas contra `01_db_baseline_before.json`.

| # | Archivo de suite | Comando exacto | Duración | Ejec. | Aprob. | Fall. | Omit. | Exit | Diffs BD | Log |
|---|---|---|---|---:|---:|---:|---:|---:|---:|---|
| **1** | `tests/biological-accounting-variability.test.ts` | `run-audit.sh vitest run tests/biological-accounting-variability.test.ts --reporter=verbose` | `8.10 s` | 3 | 3 | 0 | 0 | `0` | `0` | `suite_01_biological-accounting-variability.log` |
| **2** | `tests/feed-ficha-and-modal-portal.test.ts` | `run-audit.sh vitest run tests/feed-ficha-and-modal-portal.test.ts --reporter=verbose` | `6.23 s` | 5 | 5 | 0 | 0 | `0` | `0` | `suite_02_feed-ficha-and-modal-portal.log` |
| **3** | `tests/guide-data.test.ts` | `run-audit.sh vitest run tests/guide-data.test.ts --reporter=verbose` | `13.07 s` | 6 | 6 | 0 | 0 | `0` | `0` | `suite_03_guide-data.log` |
| **4** | `tests/landing-showcase.test.ts` | `run-audit.sh vitest run tests/landing-showcase.test.ts --reporter=verbose` | `11.58 s` | 5 | 5 | 0 | 0 | `0` | `0` | `suite_04_landing-showcase.log` |
| **5** | `tests/micro-insights.test.ts` | `run-audit.sh vitest run tests/micro-insights.test.ts --reporter=verbose` | `9.12 s` | 5 | 5 | 0 | 0 | `0` | `0` | `suite_05_micro-insights.log` |
| **6** | `tests/offline-crypto.test.ts` | `run-audit.sh vitest run tests/offline-crypto.test.ts --reporter=verbose` | `7.31 s` | 2 | 2 | 0 | 0 | `0` | `0` | `suite_06_offline-crypto.log` |
| **7** | `tests/offline-sync.test.ts` | `run-audit.sh vitest run tests/offline-sync.test.ts --reporter=verbose` | `13.72 s` | 12 | 12 | 0 | 0 | `0` | `0` | `suite_07_offline-sync.log` |
| **8** | `tests/pricing-catalog.test.ts` | `run-audit.sh vitest run tests/pricing-catalog.test.ts --reporter=verbose` | `12.33 s` | 9 | 9 | 0 | 0 | `0` | `0` | `suite_08_pricing-catalog.log` |
| **9** | `tests/proxy.test.ts` | `run-audit.sh vitest run tests/proxy.test.ts --reporter=verbose` | `7.31 s` | 7 | 7 | 0 | 0 | `0` | `0` | `suite_09_proxy.log` |
| **10** | `tests/qr.test.ts` | `run-audit.sh vitest run tests/qr.test.ts --reporter=verbose` | `4.85 s` | 3 | 3 | 0 | 0 | `0` | `0` | `suite_10_qr.log` |
| **11** | `tests/seo-sitemap-og.test.ts` | `run-audit.sh vitest run tests/seo-sitemap-og.test.ts --reporter=verbose` | `9.76 s` | 2 | 2 | 0 | 0 | `0` | `0` | `suite_11_seo-sitemap-og.log` |

*Todos los logs y `suites_summary.json` residen fuera del repositorio en `/home/ubuntu/iwagranja-audit-lab-a01/evidence/a02-b1/`.*

---

## 3. Resumen General y Fallos Agrupados

- **Suites ejecutadas:** `11 / 11` (`100 %` aprobadas)
- **Casos de prueba totales:** `59 / 59` aprobados (`0` fallidos, `0` omitidos)
- **Tiempo acumulado (con arranque aislado por contenedor):** `103.38 s`
- **Errores / fallos observados:** **`0`** (ningún fallo de infraestructura `:ro`, dependencias, `vite`/`vitest` ni de aserciones unitarias en estas 11 suites).

---

## 4. Hipótesis Verificadas (Parcialmente en B1) vs. No Verificadas Todavía

Con estricto rigor probatorio, estas 11 suites validan únicamente comportamiento unitario/estático en memoria. Ninguna hipótesis queda cerrada por completo sin las pruebas de integración de BD/API y E2E (`BATERIA_1B`, `BATERIA_2`, `BATERIA_3`, `BATERIA_4`, `BATERIA_5`):

### Hipótesis con cobertura unitaria ejecutada en `B1` (`PASS` parcial — falta integración DB/API/UI)
- **`H-A02-01`..`H-A02-06`, `H-A02-08` (capa cliente/crypto/proxy):** `offline-crypto.test.ts` (`2/2`), `offline-sync.test.ts` (`12/12`) y `proxy.test.ts` (`7/7`) aprobaron la lógica cliente de cifrado AES-GCM, cola outbox FIFO, `202` offline, exclusión de auth/health y protección de rutas proxy. **Pendiente:** pruebas de BD multi-usuario/cross-farm y `/api/sync/batch` (`B2`), más E2E offline (`B5`).
- **`H-A03-04` (contabilidad biológica pura):** `biological-accounting-variability.test.ts` (`3/3`) aprobó la separación CapEx/bodega/activo biológico de caja y alertas sin precios maestros en motor puro. **Pendiente:** consistencia real SQL/PEPS entre `/api/inventarios/*` y `runFarmReconciliationReport()` (`B2`).
- **`H-A04-01`..`H-A04-09` (motores puros de micro-cápsulas):** `micro-insights.test.ts` (`5/5`) aprobó fórmulas NTC 1240, 40 kg/bulto, alertas `<4d` y las 8 familias de micro-cápsulas. **Pendiente:** contraste contra los defectos `H-A04-01`/`02`/`03`/`07`/`08`/`09` (`"Utilidad Neta Hoy"`, efectos colaterales en `localStorage`, afirmaciones porcentuales sin soporte, coherencia de tableros) en `B2`/`B4`.
- **`H-A06-03` (estructura estática de PortalDialog y fichas de alimentos):** `feed-ficha-and-modal-portal.test.ts` (`5/5`) verificó que los botones de top-bar usan `PortalDialog`/portal y validó presets/especies/alias. **Pendiente:** prueba real en navegador con viewport reducido/teclado móvil (`B5`).
- **`H-A06-06` (formato y parseo de tokens QR):** `qr.test.ts` (`3/3`) aprobó generación/parseo multi-entidad con `farmCode` y compatibilidad `GALLINERO:*`. **Pendiente:** aislamiento real en BD, `batch-qr-sheet` y flujo `/escanear` (`B2`/`B5`).
- **`H-A07-04` (proxy público/privado y catálogo comercial vs. RBAC):** `proxy.test.ts` (`7/7`) y `pricing-catalog.test.ts` (`9/9`) aprobaron sus aserciones. **Pendiente:** `sec-access-control.test.ts` (`B1B`), `multi-tenancy-isolation.test.ts` y `farm-short-code-and-user-scoping.test.ts` (`B2`), además de la nueva **`H-A07-07`**.
- **Alcance documental/landing/SEO (`AC-23`, `AC-02`..`04` referencia guías):** `guide-data.test.ts` (`6/6`), `landing-showcase.test.ts` (`5/5`), `seo-sitemap-og.test.ts` (`2/2`) aprobaron todas sus comprobaciones estáticas.

### Hipótesis no verificadas en `B1` (`PENDIENTE` de baterías posteriores)
- `H-A02-07`, `H-A03-01`..`03`, `H-A03-05`..`08`, `H-A05-01`..`08`, `H-A06-01`, `H-A06-02`, `H-A06-04`, `H-A06-05`, `H-A07-01`..`03`, y la explotación empírica de `H-A07-07`.

---

## 5. Modificaciones Detectadas en el Laboratorio y Evidencia de Aislamiento

- **Comparación de las `75` tablas (`01_db_baseline_before.json` vs `02_db_baseline_after.json`):**
  - `DB_DIFFS_COUNT = 0` (`schema_migrations = 23`, `catalogos = 247`, `farms = 1`, resto de tablas sin una sola inserción, actualización ni eliminación tras ninguna de las 11 suites).
  - Por tanto, las 11 suites quedan **reconfirmadas en `BATERIA_1_PURA`** sin incidencias de clasificación.
- **Aislamiento y red (`02_post_verification.txt`):**
  - Red `iwagranja-audit-a01-net`: `Internal=true`; `iwagranja-audit-a01-db`: `healthy`, `PortBindings={}`, solo red del laboratorio.
  - Ejecutor protegido por `audit-preload.mjs` (`installAuditFetchGuard` + `assertSafeAuditEnvironment`); cero tráfico externo ni intentos hacia producción.
  - Repositorio principal: conserva intactos los mismos `8` archivos locales; worktree: limpio en `d6cbd80239da00f14147ac57be30f2d07e1677a3`.
  - Disco `/dev/sda1`: `4.0G` disponibles (`98%` usado).

---

## 6. Registro Formal de Seguridad: `H-A07-07` (`P0`)

- **ID:** **`H-A07-07`**
- **Título:** Fallback de RLS hacia `DEFAULT_FARM_ID` sin contexto tenant (`app.current_farm_id`) y consultas directas fuera de `runWithFarmContext`.
- **Prioridad:** **`P0`**
- **Clasificación dual obligatoria:**
  - Comportamiento de RLS en BD cuando falta `app.current_farm_id`: **`CONFIRMADO_POR_CONSULTA_EN_LABORATORIO`** *(al ejecutar bajo `ROLE gallinero_tenant_role` sin fijar `app.current_farm_id`, `iwagranja_audit_lab` devolvió `92` filas de `app_settings` y `19` de `feed_inventory` pertenecientes a `DEFAULT_FARM_ID`, en lugar de devolver `0` filas).*
  - Posibilidad de explotación a través de rutas API o procesos internos: **`PENDIENTE_DE_VERIFICACION`** *(sujeto a inspección profunda y pruebas dinámicas en `BATERIA_1B` / `BATERIA_2`).*

### Evidencia inicial verificada en código
1. [drizzle/0001_roles_constraints_and_rls.sql](file:///home/ubuntu/negocio/data/app_gallinero/drizzle/0001_roles_constraints_and_rls.sql#L130-L163): `rls_expr` evalúa `COALESCE(NULLIF(current_setting('app.current_farm_id', true), '')::uuid, '00000000-0000-0000-0000-000000000001'::uuid)` en `66` tablas con RLS forzado (`65` vía `tenant_isolation_policy` + `catalogos`). En lugar de fallar cerrado (`current_setting(...)` nulo → falso / `0` filas), cae silenciosamente en `DEFAULT_FARM_ID`.
2. [src/db/tenant-context.ts](file:///home/ubuntu/negocio/data/app_gallinero/src/db/tenant-context.ts#L12-L28): `getCurrentFarmId()` también hace fallback a `DEFAULT_FARM_ID` cuando no existe `AsyncLocalStorage` activo (`farmStorage.getStore()?.farmId ?? DEFAULT_FARM_ID`).
3. [src/db/index.ts](file:///home/ubuntu/negocio/data/app_gallinero/src/db/index.ts#L45-L80): `instrumentPoolForRls()` **únicamente** ejecuta `SELECT set_config('app.current_farm_id', $1, false)` y `SET ROLE gallinero_tenant_role` si `hasActiveFarmContext()` es `true`. Fuera de `runWithFarmContext()`, el pool consulta con el rol administrativo de conexión (`rolbypassrls=t`).

### Matriz de rutas y procesos (`h_a07_07_rls_matrix.json`)

| Categoría | Elementos observados en `worktree/src/` | Uso de contexto / riesgo estático detectado | Estado explotación |
|---|---|---|---|
| **Rutas con `withApiHandler` autenticadas (`128` rutas aprox.)** | Total `136` rutas usan `withApiHandler` (`159` rutas API en total). `src/lib/api-handler.ts:115,319` | Envuelve ejecución en `runWithFarmContext(sessionFarmId, ...)`; **riesgo estático:** si `user.farmId` viniera vacío/null en sesión, hace fallback a `DEFAULT_FARM_ID` (`api-handler.ts:115`). | `PENDIENTE_DE_VERIFICACION` |
| **Rutas en `PUBLIC_PREFIXES` dentro de `withApiHandler` (`8` rutas)** | `/api/auth/login`, `/api/auth/logout`, `/api/auth/register`, `/api/auth/me`, `/api/billing/webhook`, `/api/billing/reservas`, `/api/contacto`, `/api/health` (`api-handler.ts:83-92,317-319`) | `isPublic === true` ejecuta `executeInFarmScope()` **sin** `runWithFarmContext()`. Dependen de que cada handler invoque manualmente `runWithFarmContext`: `contacto`, `register` y `subscription.ts` (`processWompiWebhookEvent`, `processReservationsPaymentResult`) sí lo hacen; lookups previos corren sin RLS. | `PENDIENTE_DE_VERIFICACION` |
| **Integración `/api/v1/integrations/*` y `/api/v1/agent/tools/[name]` (`7` rutas sin `withApiHandler`)** | `contacts`, `cost-centers`, `inventory`, `inventory/movements`, `manifest`, `transactions`, `agent/tools/[name]` | Usan `withIntegrationContext()` (`src/lib/integrations/auth-guard.ts:91-178`): `resolveExportToken()` / `getSessionUser()` corren antes del contexto; todo el handler corre dentro de `runWithFarmContext(farmId, ...)`. | `PENDIENTE_DE_VERIFICACION` |
| **Rutas con `runWithFarmContext` explícito sin `withApiHandler` (`4` rutas)** | `/api/export`, `/api/pricing/quote`, `/api/cron/agente-proactivo`, `/api/cron/fuentes-externas` | Establecen `runWithFarmContext(farmId, ...)`. Nota: los crons iteran `farms` incluyendo explícitamente `DEFAULT_FARM_ID` primero (`agente-proactivo/route.ts:30`, `fuentes-externas/route.ts:29`). | `PENDIENTE_DE_VERIFICACION` |
| **Cron sin `runWithFarmContext` inicial (`1` ruta)** | `/api/cron/suscripciones-vencidas` | Consulta `farmSubscriptions` (tabla global sin RLS) directamente con `db` protegido por `CRON_SECRET`, y luego delega cada expiración a `expirePaidSubscriptionForFarm(farmId)` (que usa `runWithFarmContext`). | `PENDIENTE_DE_VERIFICACION` |
| **Rutas `withErrorHandler` / webhook / MCP sobre tablas globales sin RLS (`6` rutas)** | `/api/auth/login`, `/api/auth/me`, `/api/auth/recover`, `/api/health`, `/api/telegram/webhook`, `/api/mcp` | `login`/`me`/`recover` consultan `farms`/`users`/`sessions` (tablas sin RLS) y `health` ejecuta `SELECT 1`. `telegram/webhook` delega a `processTelegramUpdate()` (`runWithFarmContext`); `mcp` delega en API v1. | `PENDIENTE_DE_VERIFICACION` |
| **Rutas estáticas / delegación (`5` rutas)** | `/api/auth/logout`, `/api/pricing/matrix`, `/api/pricing/offer`, `/api/v1/agent/tools`, `/api/calendario-sanitario` | Las 4 primeras no importan `@/db`; `calendario-sanitario` delega en `/api/sanidad/calendario` (protegida por `withApiHandler`). | `NO_APLICA_DIRECTO` |
| **Módulos que llaman `getCurrentFarmId()` (`35` archivos)** | APIs de `soporte`, `billing`, `produccion`, `operaciones`, `configuracion`, `finanzas`, `analisis`, `asistente`; libs `settings.ts`, `subscription.ts`, `export/*`, `agent/memory.ts`, `external-sources/*`, `integrations/profiles.ts`, `feeding/review.ts` | Si alguno de los helpers en `src/lib/*` fuera invocado fuera de `runWithFarmContext()`, `getCurrentFarmId()` resolvería silenciosamente a `DEFAULT_FARM_ID`. | `PENDIENTE_DE_VERIFICACION` |
| **Conexiones directas `pool.connect`/`pool.query` y scripts DB (`src/db/*.ts`)** | `src/db/bootstrap.ts` (`pool.connect()`), `migrate-prod.ts` (`new Pool`), `seed.ts`, `create-admin.ts`, `rotate-admin-password.ts`, `issue-admin-recovery-code.ts`, `seed-config.ts` | Solo `seed-config.ts` envuelve operaciones de granja en `runWithFarmContext`. `bootstrap.ts` y `seed.ts` escriben directamente sobre `DEFAULT_FARM_ID` con el rol administrativo de conexión. | `PENDIENTE_DE_VERIFICACION` |

---

## 7. Evidencias Generadas y Dictamen Final

- **Evidencias en `/home/ubuntu/iwagranja-audit-lab-a01/evidence/a02-b1/`:**
  - `00_prechecks_and_baseline.txt`, `01_db_baseline_before.json`, `02_db_baseline_after.json`, `02_post_verification.txt`, `b1_suites_list.json`, `suites_summary.json`, `h_a07_07_rls_matrix.json`, `suite_01_*.log` a `suite_11_*.log`.
- **Dictamen para `BATERIA_1B`:** **`APTO_PARA_AUTORIZACION_BATERIA_1B`**
- **Parada obligatoria:** Se detiene la ejecución tras estas 11 suites. Se requiere autorización explícita para ejecutar **`BATERIA_1B_SIN_ESCRITURA_CON_IMPORT_DB`** (`tests/agent-capabilities.test.ts`, `tests/pricing-entitlements.test.ts`, `tests/sec-access-control.test.ts`) o `BATERIA_2_DB_AISLADA`.
