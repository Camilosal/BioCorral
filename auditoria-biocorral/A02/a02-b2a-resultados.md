# Resultados de Ejecución Controlada — `A02-B2A` (Integración Multi-Tenant y Aislamiento RLS)

> **Compatibilidad de marca (2026-12-03):** BioCorral es el nombre editorial del producto; Iwagé sigue siendo el ecosistema matriz. Se conservan literales técnicos heredados (`IWAGRANJA_*`, `app_gallinero`, `el_gallinero*`, bases, caché, rutas y dominios como `gallinero.iwage.co` y `biocorral.iwage.co`). Este cambio documental no implica que DNS o servicios externos hayan migrado.

- **Fecha / Hora UTC:** `2026-11-23T04:42:00Z`
- **SHA auditado:** `d6cbd80239da00f14147ac57be30f2d07e1677a3` (worktree `/home/ubuntu/iwagranja-audit-lab-a01/worktree`)
- **Ejecutor:** `/home/ubuntu/iwagranja-audit-lab-a01/launchers/run-audit.sh` (`vitest-runner` en red `Internal=true`)
- **Base conectada:** `iwagranja_audit_lab` (`audit_lab_user`)
- **Alcance ejecutado:** Exclusivamente las **`2` suites** autorizadas en `A02-B2A` (`tests/multi-tenancy-isolation.test.ts` y `tests/farm-short-code-and-user-scoping.test.ts`). No se ejecutaron las otras `13` suites de `B2`, `B3`, `B4` ni Playwright.

> [!NOTE]
> **Resumen General y Dictamen:**
> - **Suites ejecutadas:** `2 / 2` aprobadas (`5 / 5` tests aprobados, `0` fallos, `0` omitidos).
> - **Limpieza e integridad de BD:** `COUNTS_DIFF = 0` en las `75` tablas, `MD5_DIFF = 0` bit a bit en las `75` tablas, y `DEFAULT_FARM_ID` (`JBTK37`) + `247` catálogos del seed **100 % intactos** tras ambas suites.
> - **Dictamen **`H-A07-04`** (aislamiento con contexto válido):** Cobertura parcial aprobada para RLS (`SELECT`/`UPDATE`) y scoping de usuarios/códigos/IoT; quedan brechas específicas sin cubrir.
> - **Dictamen **`H-A07-07`** (P0):** **`ABIERTO`** — Subcaso **A** validado en los alcances probados; subcasos **B** (fallback sin contexto hacia `DEFAULT_FARM_ID` / rol privilegiado) y **C** (alcanzabilidad desde endpoints) permanecen **NO RESUELTOS / ABIERTOS**.

---

## 1. Controles Previos y Aislamiento (`00_prechecks.txt`)

- **Worktree y repositorio principal:** `HEAD = d6cbd80239da00f14147ac57be30f2d07e1677a3`, worktree limpio (`0` cambios), repositorio principal intacto con los mismos `8` archivos locales respaldados.
- **Red y contenedor DB:** `iwagranja-audit-a01-net` (`Internal=true`, sin gateway externo), `iwagranja-audit-a01-db` (`healthy`, `PortBindings={}`), montajes `:ro` sin `docker.sock` ni secretos productivos, `audit-guard.mjs --check-env` en `PASS`.
- **Línea base previa (`01_db_baseline_before.json`):** `75` tablas medidas (`schema_migrations=23`, `catalogos=247`, `farms=1` `[code=JBTK37]`, `farm_subscriptions=1`), huellas `md5` y contadores `pg_stat_*` capturados; `/dev/sda1` con `4.0G` disponibles.

---

## 2. Resultado por Suite y Test (`vitest run --reporter=verbose`)

### Suite 1 — `tests/multi-tenancy-isolation.test.ts`
- **Comando:** `/home/ubuntu/iwagranja-audit-lab-a01/launchers/run-audit.sh vitest run tests/multi-tenancy-isolation.test.ts --reporter=verbose`
- **Resultado:** `1/1 passed` (`exit = 0`, duración `7.78 s`)
- **Test ejecutado:**
  - `✓` *aisla completamente ubicaciones, transacciones y catálogos propios entre dos granjas vía RLS*
- **Compuerta de limpieza post-Suite 1 (`02_db_after_suite1.json`):**
  - `COUNTS_DIFF = {}` (`0` diferencias en las `75` tablas)
  - `MD5_DIFF = {}` (`0` cambios de contenido respecto a línea base)
  - `FARMS_CHANGED = False` (`DEFAULT_FARM_ID` intacto) → compuerta aprobada para continuar con Suite 2.

### Suite 2 — `tests/farm-short-code-and-user-scoping.test.ts`
- **Comando:** `/home/ubuntu/iwagranja-audit-lab-a01/launchers/run-audit.sh vitest run tests/farm-short-code-and-user-scoping.test.ts --reporter=verbose`
- **Resultado:** `4/4 passed` (`exit = 0`, duración `18.43 s`)
- **Tests ejecutados:**
  1. `✓` *genera códigos Mod-31 de 6 caracteres sin 0/O/1/I/L y detecta sustituciones o transposiciones* (`152 ms`)
  2. `✓` *permite el mismo username en distintas granjas, exige código en colisión y aísla login/recover* (`3569 ms`)
  3. `✓` *redirecciona cámara nativa en /escanear?f=...&qr=... preservando código y destino en /login* (`7 ms`)
  4. `✓` *autentica hardware IoT por Granja (x-farm-code + x-sensor-token), verifica renovación y respaldo con code* (`1028 ms`)

---

## 3. Datos Creados, Modificados y Eliminados en `iwagranja_audit_lab`

Los contadores `pg_stat_user_tables` demuestran exactamente qué operaciones DML ocurrieron y confirman limpieza 100 % simétrica (`INSERT === DELETE`) al término de cada suite:

| Suite | Tabla afectada | `INSERT` | `UPDATE` | `DELETE` | Residuo final (`COUNTS_DIFF` / `MD5_DIFF`) |
|---|---|---:|---:|---:|---|
| **Suite 1** (`multi-tenancy-isolation`) | `farms` | 2 | 0 | 2 | `0` / `0` (Finca Alfa y Finca Beta eliminadas) |
| **Suite 1** | `farm_locations` | 2 | 0* | 2 | `0` / `0` (*intento `UPDATE` cross-tenant bloqueado por RLS = `0` filas) |
| **Suite 1** | `transactions` | 1 | 0 | 1 | `0` / `0` |
| **Suite 1** | `catalogos` | 1 | 0 | 1 | `0` / `0` |
| **Suite 2** (`farm-short-code...`) | `farms` | 4 | 3 | 4 | `0` / `0` (2 registradas + 2 IoT; 2 `ownerUserId` + 1 `sensorTokenHash`) |
| **Suite 2** | `farm_subscriptions` | 4 | 2 | 4 | `0` / `0` |
| **Suite 2** | `users` | 5 | 1 | 5 | `0` / `0` (2 propietarios + 3 operarios; 1 `passwordHash` recuperado) |
| **Suite 2** | `sessions` | 6 | 0 | 6 | `0` / `0` (2 creadas en `register` + 4 en `login`) |
| **Suite 2** | `app_settings` | 8 | 0 | 8 | `0` / `0` |
| **Suite 2** | `catalogos` | 30 | 0 | 30 | `0` / `0` |
| **Suite 2** | `feed_inventory` | 38 | 0 | 38 | `0` / `0` (`19` alimentos starter × `2` granjas registradas) |
| **Suite 2** | `feed_programs` | 108 | 0 | 108 | `0` / `0` (`54` reglas starter × `2` granjas registradas) |
| **Suite 2** | `sensor_readings` | 1 | 0 | 1 | `0` / `0` |

- **Diferencias totales post-Suite 2 vs Línea Base Inicial:** **`COUNTS_DIFF = {}` (`0` de `75` tablas)**, **`MD5_DIFF = {}` (`0` de `75` tablas)**, **`DEFAULT_FARM_ID` (`JBTK37`) y `247` catálogos del seed intactos**.
- **Estado final:** red `Internal=true`, `PortBindings={}`, contenedor DB `healthy`, disco `/dev/sda1` con `4.0G` libres, worktree y repo principal intactos.

---

## 4. Evidencia de RLS, Roles Efectivos y Cobertura Real de Autenticación / RBAC

### 4.1 Qué rol PostgreSQL y cuándo se establece `app.current_farm_id` (observado en `src/db/index.ts` + suites)
1. **Dentro de `runWithFarmContext(farmId, fn)` (`hasActiveFarmContext() === true`):** `instrumentPoolForRls()` en [src/db/index.ts](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/db/index.ts#L25-L79) ejecuta por cada conexión/consulta:
   - `SELECT set_config('app.current_farm_id', $1, false)` con `farmId`
   - `SET ROLE gallinero_tenant_role` (rol `NOSUPERUSER NOBYPASSRLS`)
   - Al liberar el cliente (`client.release()`), ejecuta `RESET ROLE; SELECT set_config('app.current_farm_id', '', false);`.
2. **Fuera de `runWithFarmContext()` (`hasActiveFarmContext() === false`):** `src/db/index.ts:47,70` **retorna el cliente/pool sin cambiar rol ni fijar `app.current_farm_id`**, ejecutando todas las consultas con el usuario administrativo de `DATABASE_URL` (**`audit_lab_user`**, `rolsuper=t, rolbypassrls=t`).
   - En **Suite 1**: ocurren fuera de `runWithFarmContext()` el `db.insert(farms)` inicial y todo el `afterEach` (`db.delete` sobre `transactions`, `farm_locations`, `catalogos`, `farms`). Solo las operaciones de prueba corren bajo `gallinero_tenant_role`.
   - En **Suite 2**: ocurren fuera de `runWithFarmContext()` la transacción inicial de `POST /api/auth/register` (porque `/api/auth/register` está en `PUBLIC_PREFIXES` de `withApiHandler`, lines 86/317 de `api-handler.ts`), los `db.update(farmSubscriptions)` del test, `POST /api/auth/login`, `POST /api/auth/recover`, `POST /api/operaciones/sensores` en su validación inicial de `farms`, y la parte final del `afterEach` (`sessions`, `users`, `farmSubscriptions`, `farms`). Sí usan `runWithFarmContext()` los bloques explícitos del test, `seedStarterFeedsAndPrograms` + `createSession` en `register`, y el `db.insert(sensorReadings)` al final de `POST /api/operaciones/sensores`.

### 4.2 Sesiones reales vs. autenticación simulada y cobertura RBAC
- **Sesiones reales en BD:** `POST /api/auth/register` y `POST /api/auth/login` sí crean registros reales en `sessions` (`6` filas insertadas), validan contraseñas con `scrypt` (`verifyPassword`), validan códigos `Mod-31` (`farms.code`) y exigen código de granja (`409 FARM_CODE_REQUIRED`) ante colisión de `username` entre granjas; `POST /api/auth/recover` valida `recovery_code_hash` SHA-256 sin cruzar de granja; `POST /api/operaciones/sensores` valida `x-farm-code` + `x-sensor-token` hash real sin mock.
- **Autenticación simulada (`mock`) heredada de `tests/setup.ts`:** En `createFarmUser` (`POST /api/configuracion/usuarios`), `rotateIotToken`/`getIotTokenStatus`, `getSensorReadings` y `GET /api/auth/me`, el test **no** envía cookies de sesión reales sino que sobrescribe el mock global `vi.mocked(authMod.getSessionUser).mockResolvedValue(...)` con rol `"propietario"`. Además, el test **envuelve manualmente** las llamadas a estos endpoints en `runWithFarmContext(farmId, ...)` en lugar de depender únicamente de `withApiHandler`.
- **Cobertura RBAC en B2A:** **Mínima / parcial.** Solo verifica creación de usuarios como `propietario` y lectura/rotación de token IoT como `propietario`. **No** se probaron roles restringidos (`operario`, `encargado`, `veterinario`, `directivo`) intentando crear usuarios, rotar tokens IoT o acceder a endpoints administrativos, ni la lectura real de cookie `galli_session` mediante `getSessionUser()` real sin mock.

---

## 5. Estado Actualizado de `H-A07-04` y `H-A07-07` (Separación Explícita A / B / C)

### Estado de `H-A07-04` (Seguridad entre tenants en endpoints y BD)
- **Estado:** **`PARCIAL`** (en progreso de verificación). Validado en BD para `farm_locations`, `transactions` y `catalogos` en `SELECT`/`UPDATE` con contexto activo, y validado para scoping de `users`, `farms.code`, `/api/auth/login`, `/api/auth/recover` y token IoT `/api/operaciones/sensores`. Pendiente cobertura del resto de las 66 tablas RLS, `DELETE`/`INSERT` cross-tenant, RBAC por rol en endpoints y rutas sin `withApiHandler`.

### Estado de `H-A07-07` (`P0`) — Separación Obligatoria A / B / C
1. **A. Aislamiento entre granjas con contexto correcto (`runWithFarmContext(farmA / farmB)`):**
   - **Estado:** **`VERIFICADO_PARCIALMENTE`** en laboratorio.
   - *Evidencia observada:* En `multi-tenancy-isolation.test.ts`, Finca B (`gallinero_tenant_role`, `app.current_farm_id = farmBId`) no pudo leer `farm_locations`, `transactions` ni `catalogos` propios de Finca A, pudo crear un código duplicado `GALP-RLS-*` aislado a su granja, y un `UPDATE` dirigido al `id` de Finca A devolvió `0` filas (`UPD=0`). En `farm-short-code...`, `sensor_readings` y `loadCompleteFarmBackup` tampoco mezclaron datos entre Finca A y Finca B cuando el contexto estaba activo.
   - *Faltante en A:* No se probó `DELETE` ni `INSERT` falsificado (`farmId: farmAId`) desde el contexto de Finca B (`WITH CHECK`), ni las restantes 62 tablas con RLS.
2. **B. Comportamiento cuando falta contexto tenant (`app.current_farm_id` ausente o `hasActiveFarmContext() === false`):**
   - **Estado:** **`ABIERTO — DEFECTO/RIESGO CONFIRMADO EN ESQUEMA Y POOL`** (NO resuelto por aprobar A).
   - *Evidencia observada:* (1) Bajo `gallinero_tenant_role` sin `app.current_farm_id`, `0001_roles_constraints_and_rls.sql:130` (`COALESCE(..., DEFAULT_FARM_ID)`) retorna filas de la granja predeterminada (`92` `app_settings`, `19` `feed_inventory`) en lugar de `0` filas. (2) Fuera de `runWithFarmContext()`, `src/db/index.ts:47,70` omite `SET ROLE gallinero_tenant_role` y ejecuta con el superusuario privilegiado de conexión (`audit_lab_user` / `admin`, `rolbypassrls=t`).
3. **C. Posibilidad de alcanzar una consulta sin contexto desde un endpoint autorizado o no autorizado:**
   - **Estado:** **`ABIERTO / PENDIENTE_DE_VERIFICACION_DINAMICA`** (NO resuelto por aprobar A).
   - *Puntos críticos identificados estáticamente para diseño de pruebas futuras en laboratorio:*
     - `withApiHandler` en `src/lib/api-handler.ts:115,317-319` no aplica `runWithFarmContext` a rutas en `PUBLIC_PREFIXES` (`/api/billing/webhook`, `/api/billing/reservas`, `/api/auth/register`, `/api/contacto`), y para rutas protegidas usa `user.farmId || DEFAULT_FARM_ID` (fallback silencioso a la granja predeterminada si `user.farmId` viniera vacío).
     - `POST /api/operaciones/sensores` (`src/app/api/operaciones/sensores/route.ts:76-84`) usa `withErrorHandler` y arranca con `getCurrentFarmId() || DEFAULT_FARM_ID` fuera de `runWithFarmContext`.
     - Las rutas `/api/cron/suscripciones-vencidas`, `/api/v1/integrations/*` (lookup previo en `auth-guard.ts`), `resolveFarmContext` en `/api/configuracion/usuarios` (`getCurrentFarmId() || DEFAULT_FARM_ID`), y los `35` módulos que invocan `getCurrentFarmId()` requieren verificación empírica sobre `DEFAULT_FARM_ID`.

---

## 6. Brechas que Exigen Pruebas Nuevas (Propuestas Solo para el Laboratorio)

Sin ejecutarlas ni crear archivos todavía, se proponen estas nuevas pruebas aisladas para fases posteriores:
1. **Prueba RLS negativa de `DELETE` e `INSERT` falsificado (`WITH CHECK`):** verificar en `iwagranja_audit_lab` que desde `runWithFarmContext(farmB)` un `DELETE ... WHERE id = locA.id` afecta `0` filas y un `INSERT` forzando `{ farmId: farmAId }` es rechazado por PostgreSQL RLS (`42501`).
2. **Prueba dinámica de ausencia de contexto (`H-A07-07` B y C):** invocar endpoints reales que llaman a helpers con `getCurrentFarmId()` o `withErrorHandler` / `PUBLIC_PREFIXES` sin `runWithFarmContext`, verificando con un registro semilla trazable en `DEFAULT_FARM_ID` si alguna petición anónima, webhook malformado, token revocado o sesión corrupta (`farmId: ""` / `null`) logra leer o modificar datos de `DEFAULT_FARM_ID`.
3. **Prueba con cookie de sesión real (`galli_session`) sin mock de `getSessionUser()`:** validar `createSession` → `GET /api/auth/me` y endpoints `withApiHandler` comprobando intercambio de sesión cross-farm y rechazo RBAC (`403`) con roles `operario`, `directivo` y `veterinario`.

---

## 7. Actualización de `a01-safe-suites.csv` y Recomendación para `A02-B2B`

### Actualización aplicada en `auditoria-biocorral/A01/a01-safe-suites.csv`
- `tests/db-migrations-runner.test.ts`: reclasificada `escrituras_db` a `SI (DDL/schema_migrations vía runPendingMigrations)` advirtiendo que ejecuta `runPendingMigrations(pool)` y no es solo lectura.
- `tests/tenant-starter-feeding.test.ts`: explicitado que modifica/limpia registros en `DEFAULT_FARM_ID` y queda reservada para fase controlada posterior (no ejecutar en subbaterías limpias).

### Recomendación para la siguiente subbatería (`A02-B2B`)
Se recomienda aprobar **`A02-B2B`** ejecutando secuencialmente en `vitest-runner` con línea base DML/MD5 antes y después únicamente las suites de `BATERIA_2_DB_AISLADA` que **NO** invocan migraciones ni `DEFAULT_FARM_ID` ni tráfico externo sin mock:
1. Subgrupo **B2B (Dominio Flujo B acotado por `farmId` / ID, sin `DEFAULT_FARM_ID` ni `wave1/2` activos):**
   - `tests/p0-offline-domain-autoconsumo.test.ts` *(ya incluye `mockFetch` propio)*
   - `tests/p1-kpis-habits-reconciliation.test.ts`
   - `tests/onboarding-purposes-nudges-school.test.ts` *(solo llama `GET/PATCH` onboarding bajo fetch guard)*
   - `tests/soberania.test.ts`
   - `tests/offline-and-quick-capture.test.ts`
   - `tests/offline-batch-extended.test.ts`
   - `tests/batch-qr-sheet.test.ts`
   - `tests/contacts.test.ts`
   - `tests/agent-delegation.test.ts`
   - `tests/standard-feed-catalog-validation.test.ts`
   - `tests/subscription-billing.test.ts` *(ya incluye `mockFetch` propio)*
2. Dejar para una subbatería controlada separada (`A02-B2C`): `tests/tenant-starter-feeding.test.ts` (por tocar `DEFAULT_FARM_ID`) y `tests/db-migrations-runner.test.ts` (por correr `runPendingMigrations(pool)`).

- **Evidencias guardadas en `/home/ubuntu/iwagranja-audit-lab-a01/evidence/a02-b2a/`:** `00_prechecks.txt`, `01_db_baseline_before.json`, `02_db_after_suite1.json`, `03_db_after_suite2.json`, `04_post_verification.txt`, `suite_01_multi-tenancy-isolation.log`, `suite_02_farm-short-code-and-user-scoping.log`.
