# Resultados de Ejecución Controlada — `A02-B1B` (`BATERIA_1B_SIN_ESCRITURA_CON_IMPORT_DB`)

> **Compatibilidad de marca (2026-12-03):** BioCorral es el nombre editorial del producto; Iwagé sigue siendo el ecosistema matriz. Se conservan literales técnicos heredados (`IWAGRANJA_*`, `app_gallinero`, `el_gallinero*`, bases, caché, rutas y dominios como `gallinero.iwage.co` y `biocorral.iwage.co`). Este cambio documental no implica que DNS o servicios externos hayan migrado.

- **Fecha / Hora UTC:** `2026-11-23T04:13:00Z`
- **SHA auditado:** `d6cbd80239da00f14147ac57be30f2d07e1677a3` (worktree `/home/ubuntu/iwagranja-audit-lab-a01/worktree`)
- **Ejecutor:** `/home/ubuntu/iwagranja-audit-lab-a01/launchers/run-audit.sh` (`vitest-runner` en red `Internal=true`)
- **Base conectada:** `iwagranja_audit_lab` (`audit_lab_user`)
- **Alcance:** Exclusivamente las **`3` suites** clasificadas como `BATERIA_1B_SIN_ESCRITURA_CON_IMPORT_DB` en [a01-safe-suites.csv](file:///home/ubuntu/negocio/data/app_gallinero/auditoria-biocorral/A01/a01-safe-suites.csv). No se ejecutaron `BATERIA_2`, `BATERIA_3`, suites destructivas ni Playwright.

> [!NOTE]
> **Resumen y Dictamen para `A02-B2`:** **`APTO_PARA_AUTORIZACION_A02_B2`**
> Las **`3/3` suites (`20/20` tests)** finalizaron con código `0`, `0` fallos, `0` omitidos y **`0` operaciones `INSERT`, `UPDATE`, `DELETE` ni cambios de huella `md5`** en las `75` tablas de `iwagranja_audit_lab`. El hallazgo **`H-A07-07` (P0)** se mantiene **ABIERTO** (ver Sección 6). El `NO-GO` para `BATERIA_2` y siguientes sigue vigente hasta nueva autorización explícita.

---

## 1. Verificaciones Previas y Aislamiento (`00_prechecks.txt`)

| # | Verificación | Evidencia observada | Estado |
|---|---|---|---|
| **1** | **Gates `G1–G5, G7, G8`** (`G6 = NO_APLICA_EN_ESTA_FASE`) | Worktree en `d6cbd80239da00f14147ac57be30f2d07e1677a3` (`status` vacío); repo principal conserva los `8` archivos locales intactos. | **`PASS`** |
| **2** | **Red, montajes `:ro` y guard de entorno** | Red `iwagranja-audit-a01-net` (`Internal=true`, sin default gateway), `PortBindings={}`, `/workspace`, `/node_modules` y `/audit-launchers` montados `:ro`, sin `docker.sock` ni `.env*` productivos, `audit-guard.mjs --check-env` en `PASS`. | **`PASS`** |
| **3** | **Clasificación y chequeo estático de las 3 suites** | Confirmadas en `a01-safe-suites.csv` con `escrituras_db = NO`; verificación estática en worktree: `0` llamadas directas a `db.insert/update/delete/execute` ni URLs de red externa. | **`PASS`** |
| **4** | **Línea base enriquecida (`01_db_baseline_before.json`)** | Capturados: conteos de `75` tablas, `pg_stat_database` (`tup_inserted=7266`, `tup_updated=979`, `tup_deleted=13`), `pg_stat_user_tables` por tabla y **huellas `md5` de contenido** de todas las tablas. | **`PASS`** |
| **5** | **Disco** | `/dev/sda1` con `4.0G` disponibles (`98%` usado). | **`PASS`** |

---

## 2. Resultados Individuales de las 3 Suites (`BATERIA_1B`)

Ejecución secuencial individual mediante `/home/ubuntu/iwagranja-audit-lab-a01/launchers/run-audit.sh vitest run <suite> --reporter=verbose`:

| # | Archivo de suite | Comando exacto | Duración | Ejec. | Aprob. | Fall. | Omit. | Exit | Escritura BD / DML / MD5 | Log |
|---|---|---|---|---:|---:|---:|---:|---:|---|---|
| **1** | `tests/agent-capabilities.test.ts` | `run-audit.sh vitest run tests/agent-capabilities.test.ts --reporter=verbose` | `8.20 s` | 12 | 12 | 0 | 0 | `0` | **`0`** (`any_write=False`) | `suite_01_agent-capabilities.log` |
| **2** | `tests/pricing-entitlements.test.ts` | `run-audit.sh vitest run tests/pricing-entitlements.test.ts --reporter=verbose` | `8.02 s` | 5 | 5 | 0 | 0 | `0` | **`0`** (`any_write=False`) | `suite_02_pricing-entitlements.log` |
| **3** | `tests/sec-access-control.test.ts` | `run-audit.sh vitest run tests/sec-access-control.test.ts --reporter=verbose` | `9.23 s` | 3 | 3 | 0 | 0 | `0` | **`0`** (`any_write=False`) | `suite_03_sec-access-control.log` |

- **Totales `BATERIA_1B`:** `3/3` suites aprobadas (`20/20` tests, `0` fallos, `0` omitidos, duración acumulada `25.45 s`).
- **Fallos y causas:** **`0`** fallos. Tampoco se produjeron bloqueos ni intentos de salida a red externa ni reclasificaciones necesarias.

---

## 3. Cambios Detectados en la Base de Datos (Conteos + DML Counters + Huellas `md5`)

Comparación exacta entre `01_db_baseline_before.json` y `02_db_baseline_after.json` (verificado tras cada suite individual y al cierre):

| Control de integridad | Antes de B1B | Después de B1B | Diferencia detectada |
|---|---|---|---|
| **Conteo de filas (`75` tablas en `public`)** | `10` tablas pobladas (`catalogos=247`, `breed_weight_standards=171`, `app_settings=92`, `feed_programs=54`, `vaccination_templates=36`, `schema_migrations=23`, `feed_inventory=19`, `manure_factors=6`, `farms=1`, `farm_subscriptions=1`) + `65` vacías | Idéntico | **`0` cambios (`COUNTS_DIFF=0`)** |
| **Huellas criptográficas de contenido (`md5`) en `75` tablas** | `75` hashes `md5` registrados | `75` hashes idénticos | **`0` cambios (`MD5_DIFF=0`)** |
| **`pg_stat_user_tables` (`n_tup_ins`, `n_tup_upd`, `n_tup_del`, `n_tup_hot_upd`)** | Baseline capturado por tabla | Idéntico en las `75` tablas | **`0` cambios (`TABLE_DML_DIFF=0`)** |
| **`pg_stat_database` (`iwagranja_audit_lab`)** | `tup_inserted=7266`, `tup_updated=979`, `tup_deleted=13` | `tup_inserted=7266`, `tup_updated=979`, `tup_deleted=13` | **`0` tuplas insertadas/actualizadas/eliminadas (`DB_DML_DIFF=0`)** |

*(Nota: `xact_commit` pasó de `3288` a `3344` únicamente por las consultas de solo lectura ejecutadas en el muestreo `BEGIN READ ONLY; ... COMMIT;` entre suites).*

---

## 4. Evidencia de Aislamiento Antes y Después (`02_post_verification.txt`)

- **Red Docker:** `iwagranja-audit-a01-net` (`Internal=true`, sin gateway por defecto); `iwagranja-audit-a01-db` en estado `healthy` con `PortBindings={}` y red exclusiva del laboratorio.
- **Secretos y tráfico externo:** `TELEGRAM_BOT_TOKEN` y credenciales externas vacías en `.env.audit`; `audit-preload.mjs` con `installAuditFetchGuard()` activo durante todas las corridas; `0` llamadas externas ni acceso a bases/redes productivas.
- **Árbol de código y disco:** worktree limpio en `d6cbd80239da00f14147ac57be30f2d07e1677a3`; repositorio principal conserva intactos los mismos `8` archivos locales; `/dev/sda1` mantiene `4.0G` libres.

---

## 5. Hipótesis Cubiertas (Nivel Unitario/Estático en B1B) vs. Pendientes

- **Cobertura parcial observada en `B1B` (sin acceso dinámico a BD ni sesión multi-tenant):**
  - **`H-A07-04` (parcial en Edge proxy y credenciales estáticas):** `tests/sec-access-control.test.ts` (`3/3`) validó ausencia de contraseñas demo/débiles en fuentes/docs, comportamiento de `proxy()` sin cookie (redirección `307` en `/finanzas`, `/dashboard/finanzas`, `/admin`; `401` en `/api/superadmin/granjas`; `200` en rutas públicas; `308` legacy) y `noindex`+`canonical` en `/manual`.
  - **`AC-08`, `AC-09`, `AC-18`, `AC-46`, `AC-47`, `AC-93`, `AC-109` (parcial en lógica pura de planes y cupos de Gina):** `tests/pricing-entitlements.test.ts` (`5/5`) validó en memoria la separación entre planes comerciales (`free`, `producer`, `aggregator`), límites de asientos/lotes y consumo de cupo de Gina (`canConsumeGinaQuota`), confirmando que los roles no se mezclan con los límites del plan y que `aggregatorControlAvailable` es `false`.
  - **Herramientas del agente (`agent-capabilities.test.ts`, `12/12`):** validó `AGENT_TOOLS` (`navegar_app`, `consultar_ubicaciones`, `consultar_activos`, `consultar_trazabilidad_genetica`, `registrar_produccion_huevos`, `registrar_peso`, `registrar_mortalidad`, ventas multiespecie, reproducción/compostaje/sensores, `registrar_prorrateo` y `registrar_cierre_diario` con `requiresConfirmation: true`) usando un `ctx` sintético mockeado y `@/lib/species-db` mockeado.
- **Hipótesis que siguen `PENDIENTE` para `BATERIA_2`..`BATERIA_5`:**
  - Toda evaluación dinámica con PostgreSQL real, sesiones reales multi-rol/multi-granja, `withApiHandler`, `withIntegrationContext`, RLS real con dos granjas, `H-A02-*`, `H-A03-*`, `H-A04-*`, `H-A05-*`, `H-A06-*`, `H-A07-01..04` (en rutas API/BD) y **`H-A07-07`**.

---

## 6. Estado Actualizado del Hallazgo `H-A07-07` (`P0`)

- **Estado general:** **`ABIERTO`** (Prioridad **`P0`**).
  - Comportamiento de RLS en BD sin `app.current_farm_id` (fallback a `DEFAULT_FARM_ID`): **`CONFIRMADO_POR_CONSULTA_EN_LABORATORIO`**.
  - Posibilidad de explotación vía API o procesos internos: **`PENDIENTE_DE_VERIFICACION`**.
- **Qué aportó cada suite de `BATERIA_1B` sobre autorización, RBAC o aislamiento:**
  1. `tests/sec-access-control.test.ts`: **solo verifica** higiene de secretos en texto fuente y la compuerta superficial de cookie en `src/proxy.ts` (Edge middleware). **No** ejecuta rutas `/api/*`, **no** verifica `withApiHandler` ni roles RBAC por operación, **no** toca PostgreSQL ni valida `runWithFarmContext` o RLS entre granjas. **No cierra ni mitiga `H-A07-07`**.
  2. `tests/pricing-entitlements.test.ts`: **solo verifica** cálculo en memoria de límites comerciales y cuotas de Gina; aunque importa `@/lib/pricing/gina-quota` (que importa `@/db`), los tests no invocan las funciones con BD ni evalúan aislamiento multi-tenant.
  3. `tests/agent-capabilities.test.ts`: **solo verifica** preparación/ejecución de herramientas con un cliente HTTP mockeado y mock de `@/lib/species-db`; no valida autorización real del endpoint `/api/v1/agent/tools/[name]`, ni la consulta delegada en `users`, ni el contexto RLS en ejecución.
- **Plan para `BATERIA_2`:** evaluar dinámicamente en `iwagranja_audit_lab` las suites reales multi-tenant y RBAC (`tests/multi-tenancy-isolation.test.ts`, `tests/farm-short-code-and-user-scoping.test.ts`, `tests/agent-delegation.test.ts`), además de auditar empíricamente rutas autenticadas, integraciones y operaciones sin `runWithFarmContext`.

---

## 7. Evidencias Externas y Dictamen para `A02-B2`

- **Evidencias en `/home/ubuntu/iwagranja-audit-lab-a01/evidence/a02-b1b/`:**
  - `00_prechecks.txt`, `01_db_baseline_before.json`, `02_db_baseline_after.json`, `02_post_verification.txt`, `b1b_suites_list.json`, `suites_summary.json`, `suite_01_agent-capabilities.log`, `suite_02_pricing-entitlements.log`, `suite_03_sec-access-control.log`.
- **Dictamen para `A02-B2`:** **`APTO_PARA_AUTORIZACION_A02_B2`**
- **Parada obligatoria:** Me detengo al concluir `BATERIA_1B`. Quedo a la espera de tu autorización explícita para ejecutar **`BATERIA_2_DB_AISLADA`** (`15` suites con escritura acotada/limpieza por ID/farmId contra `iwagranja_audit_lab`).
