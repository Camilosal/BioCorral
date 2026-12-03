# Resultados de Ejecución Controlada — `A02-B2B2` (Integración QR y Aislamiento entre Granjas)

> **Compatibilidad de marca (2026-12-03):** BioCorral es el nombre editorial del producto; Iwagé sigue siendo el ecosistema matriz. Se conservan literales técnicos heredados (`IWAGRANJA_*`, `app_gallinero`, `el_gallinero*`, bases, caché, rutas y dominios como `gallinero.iwage.co` y `biocorral.iwage.co`). Este cambio documental no implica que DNS o servicios externos hayan migrado.

- **Fecha / Hora UTC:** `2026-11-23T12:22:30Z`
- **SHA auditado:** `d6cbd80239da00f14147ac57be30f2d07e1677a3` (worktree [/home/ubuntu/iwagranja-audit-lab-a01/worktree](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree))
- **Ejecutor:** [/home/ubuntu/iwagranja-audit-lab-a01/launchers/run-audit.sh](file:///home/ubuntu/iwagranja-audit-lab-a01/launchers/run-audit.sh) (`vitest-runner` en red `Internal=true`)
- **Base conectada:** `iwagranja_audit_lab` (`audit_lab_user`)
- **Alcance ejecutado:** Exclusivamente **`tests/batch-qr-sheet.test.ts`**. No se ejecutaron otras suites de B2, B3, B4 ni Playwright, ni se realizaron cambios en código, tests, esquema o producción.

> [!NOTE]
> **Resumen General y Dictamen:**
> - **Suite ejecutada:** `1 / 1` aprobada (`1 / 1` test aprobado, `0` fallos, `0` omitidos, `exit = 0`, duración `6.57 s` Vitest / `10.86 s` pared).
> - **Integridad posterior de BD:** **`COUNTS_DIFF = {}` (`0` de `75` tablas)**, **`MD5_DIFF = {}` (`0` de `75` tablas)**, **`FARMS_CHANGED = false`**, `DEFAULT_FARM_ID` (`H495UM`) + `247` catálogos intactos, y **`0` filas residuales** para granjas distintas a `DEFAULT_FARM_ID` en las **`71` tablas con `farm_id`**.
> - **Dictamen de hallazgos:** **`H-A07-07` (`P0`)** y **`H-A07-08` (`P1`)** permanecen **ABIERTOS**; **`H-A07-04`** y **`H-A06-06`** avanzan en cobertura parcial acotada a generación/parseo QR y lectura de `/api/operaciones/kit-campo/placas-qr` con sesión mockeada.

---

## 1. Verificaciones Previas (`00_prechecks.txt`, `01_db_before.json`, `01_diff_vs_06_baseline.json`)

1. **G1 (Repo principal y worktree):** `HEAD = d6cbd80239da00f14147ac57be30f2d07e1677a3`, worktree limpio (`0` cambios), repositorio principal intacto con los mismos `8` archivos locales respaldados.
2. **G2–G5 (Red, BD, montajes y tráfico externo):**
   - `iwagranja-audit-a01-net` con `Internal=true`; `ip route` en `vitest-runner` muestra únicamente `172.23.0.0/16 dev eth0`, sin gateway externo.
   - `iwagranja-audit-a01-db` `healthy`, conectado solo a `iwagranja-audit-a01-net`, con `PortBindings={}`.
   - Montajes `:ro` (`/workspace`, `/node_modules`, `/audit-launchers`), sin `docker.sock`.
   - `audit-guard.mjs --check-env` en `PASS` (`iwagranja_audit_lab`, `audit_lab_user`, `mode: "test"`); `IWAGRANJA_AUDIT_LAB=1`, `AUDIT_FETCH_ALLOWED_HOSTS=""`, `TELEGRAM_BOT_TOKEN` vacío.
3. **G7 y G8:** `0` cadenas `postgres(ql)?://` en `A01/` y `A02/`.
4. **Baseline vigente y limpieza previa:** Comparación de `01_db_before.json` contra [06_new_baseline.json](file:///home/ubuntu/iwagranja-audit-lab-a01/evidence/a02-recover-b2b1/06_new_baseline.json) arrojó **`COUNTS_DIFF = {}`**, **`MD5_DIFF = {}`**, **`FARMS_CHANGED = false`** (`DEFAULT_FARM_ID` `H495UM`, `catalogos=247`, `schema_migrations=23`).
5. **Inspección de `afterEach` y dependencias de [batch-qr-sheet.test.ts](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/tests/batch-qr-sheet.test.ts#L1-L32):**
   - `12` archivos en cadena de dependencias (`src/db/index.ts`, `tenant-context.ts`, `schema.ts`, `auth.ts`, `api-handler.ts`, `qr.ts`, `farm-code.ts`, `date-validation.ts`, `placas-qr/route.ts`); sin llamadas a servicios externos.
   - `afterEach` (L15–L31) restaura el mock global `authMod.getSessionUser` hacia `DEFAULT_FARM_ID` (`admin`) y elimina **explícitamente** por `farmId` en orden inverso: `hens`, `farmAssets`, `broilerBatches`, `farmLocations` y `farms` (sin depender de `ON DELETE CASCADE`).
6. **Espacio en disco:** `/dev/sda1` con `4.0G` disponibles antes de la corrida (`98%` usado).

---

## 2. Ejecución Autorizada (`02_suite_batch_qr_sheet.log`)

- **Comando exacto:** `/home/ubuntu/iwagranja-audit-lab-a01/launchers/run-audit.sh vitest run tests/batch-qr-sheet.test.ts --reporter=verbose`
- **Código de salida:** `0`
- **Duración:** `6.57 s` reportados por Vitest (`10.86 s` de tiempo real de contenedor)
- **Totales:** `1 / 1` suite, `1 / 1` test aprobado (`0` fallidos, `0` omitidos):
  - `✓` *Ruta 2 — Plancha de Impresión QR en Lote (GET /api/operaciones/kit-campo/placas-qr) > retorna placas enriquecidas con zoneType, payloads parseables y aislamiento estricto por finca* (`824 ms`)

---

## 3. Verificaciones Funcionales Observadas

### 3.1 Flujo ejercitado en el test
1. **Creación temporal de granjas:** Inserta `Granja QR Alfa` (`farmAId = randomUUID()`) y `Granja QR Beta` (`farmBId = randomUUID()`) en `farms` (generando automáticamente su `farms.code` Mod-31 de `6` caracteres).
2. **Registro de entidades por finca:**
   - En **Finca Alfa**: ubicación `GALP-ALFA-01` (`type: "galpon"`, `zoneType: "limpia"`, `allowedSpecies: ["gallina"]`, `isQuarantine: false`), lote `LOTE-ALFA-01` (`pollo`, `engorde_carne`, `Ross 308`, `250/245`), activo `INC-ALFA-01` (`Incubadora Digital 200 H`, `equipo`) y gallina individual `GAL-ALFA-007` (`Lohmann Brown`).
   - En **Finca Beta**: ubicación `CUAR-BETA-99` (`type: "cuarentena"`, `zoneType: "cuarentena"`, `isQuarantine: true`, `allowedSpecies: ["cuy"]`).
3. **Generación e interpretación de códigos QR ([placas-qr/route.ts](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/app/api/operaciones/kit-campo/placas-qr/route.ts#L107-L210), [qr.ts](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/lib/qr.ts#L39-L203)):**
   - Para cada entidad devuelta, `generateEntityQrPayload` produce el formato con espacio de finca `IWG:<farmCode>:<TYPE>:<entityId>` (`LOC`, `LOTE`, `ACT`, `AVE`) y `generateEntityQrUrl` produce `/escanear?f=<farmCode>&qr=<TOKEN>`.
   - `parseQrTarget(plate.payload)` y `parseQrTarget(plate.scannerUrl)` extraen de vuelta exactamente `type`, `id` (`entityId`) y `farmCode` (de `6` caracteres Mod-31).
4. **Separación entre granjas y exclusión de datos ajenos en `/api/operaciones/kit-campo/placas-qr`:**
   - Con `getSessionUser` apuntando a **Finca Alfa** y `?types=ubicacion,lote,activo,gallina`: devuelve `4` placas (`counts: { ubicacion: 1, lote: 1, activo: 1, gallina: 1 }`), todas con `farmCode === body.farmCode` de Alfa, incluyendo `GALP-ALFA-01` (`zoneType: "limpia"`, `allowedSpecies: ["gallina"]`), `LOTE-ALFA-01`, `INC-ALFA-01` y `GAL-ALFA-007`, y **excluyendo** `CUAR-BETA-99`.
   - Con `getSessionUser` apuntando a **Finca Beta** y `?types=ubicacion,lote`: devuelve únicamente `CUAR-BETA-99` (`counts.ubicacion === 1`, `isQuarantine === true`), sin exponer ninguna entidad de Alfa ni de `DEFAULT_FARM_ID`.

### 3.2 Rol PostgreSQL efectivo y contexto `app.current_farm_id`
- **Setup inicial (`db.insert(farms)`, L38–L41) y limpieza (`afterEach` `db.delete(...)`, L24–L30):** Se ejecutan **fuera** de `runWithFarmContext()`, por lo que [src/db/index.ts:47,70](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/db/index.ts#L47) usa el usuario privilegiado de conexión (`audit_lab_user`, `rolsuper=t, rolbypassrls=t`).
- **Inserción de entidades en Alfa y Beta (L43–L93):** Se ejecuta **dentro** de `runWithFarmContext(farmAId / farmBId, ...)`; `instrumentPoolForRls()` ejecuta `SELECT set_config('app.current_farm_id', $1, false)` + `SET ROLE gallinero_tenant_role` (`NOSUPERUSER NOBYPASSRLS`) antes de las consultas y `RESET ROLE; SELECT set_config('app.current_farm_id', '', false)` al liberar el cliente.
- **Consultas de `GET /api/operaciones/kit-campo/placas-qr`:** El handler está envuelto con `withApiHandler` ([api-handler.ts:108-116,319](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/lib/api-handler.ts#L108-L116)), el cual invoca `getSessionUser()`, asigna `sessionFarmId = user.farmId || DEFAULT_FARM_ID` y ejecuta la ruta dentro de `runWithFarmContext(sessionFarmId, ...)`. Por tanto, las lecturas de `farm_locations`, `broiler_batches`, `farm_assets` y `hens` corren bajo **`gallinero_tenant_role`** + `app.current_farm_id` + política RLS `tenant_isolation_policy` (mientras la lectura de `farms.code` se filtra por `where(eq(farms.id, farmId))`, pues `farms` no tiene RLS).

### 3.3 Autenticación mockeada vs. sesión real y limitaciones físicas/UI
- **Autenticación simulada:** El test sobrescribe `vi.mocked(authMod.getSessionUser)` (proveniente de `tests/setup.ts`) con `{ role: "propietario", farmId: farmAId / farmBId }`. **No** crea filas en `sessions`, **no** envía cookies `galli_session`, **no** prueba rechazo `401` sin sesión ni comportamiento con roles restringidos (`operario`, `veterinario`, `directivo`) o un `user.farmId` vacío/manipulado.
- **Limitaciones físicas y de interfaz móvil:**
  - No prueba renderizado, impresión o descarga PDF/HTML en [/configuracion/kit-campo](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/app/(app)/configuracion/kit-campo/page.tsx), ni generación visual del código QR (`QrGenerator`), ni lectura por cámara móvil (`Html5Qrcode` en [/escanear/page.tsx](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/app/(app)/escanear/page.tsx)).
  - No ejecuta la validación de cruce de finca implementada en la UI (`/escanear/page.tsx:287-305`), ni códigos manipulados/revocados/inexistentes, ni lectura en modo offline, ni hardware físico NFC/IwaTags.
  - No prueba entidades `roosters`, estados inactivos/`retirado`, parámetro `hensLimit` (>80 aves) ni mutaciones `INSERT`/`UPDATE`/`DELETE` cross-tenant sobre esas tablas.

---

## 4. Integridad Posterior y Limpieza (`03_db_after.json`, `04_diff_after.json`, `05_post_verification.txt`)

### 4.1 Operaciones DML y comparación vs. baseline (`01_db_before.json`)

| Tabla afectada | Antes | Después | `INSERT` | `UPDATE` | `DELETE` | Residuo final | Cambio `md5` |
|---|---:|---:|---:|---:|---:|---:|---|
| `farms` | 1 | 1 | 2 | 0 | 2 | **0** (`Alfa` y `Beta` eliminadas) | No |
| `farm_locations` | 0 | 0 | 2 | 0 | 2 | **0** | No |
| `broiler_batches` | 0 | 0 | 1 | 0 | 1 | **0** | No |
| `farm_assets` | 0 | 0 | 1 | 0 | 1 | **0** | No |
| `hens` | 0 | 0 | 1 | 0 | 1 | **0** | No |
| Resto de `70` tablas | — | — | 0 | 0 | 0 | **0** | No |

- **`COUNTS_DIFF = {}` (`0` de `75` tablas)** · **`MD5_DIFF = {}` (`0` de `75` tablas)** · **`FARMS_CHANGED = false`**.
- **`DB_DML_DIFF`:** `xact_commit=+99, xact_rollback=0, tup_inserted=+7, tup_updated=0, tup_deleted=+7`.
- **`DEFAULT_FARM_ID` y catálogos:** `farms` mantiene exclusivamente `00000000-0000-0000-0000-000000000001` (`code=H495UM`, `COMERCIAL_MEDIANO`), `catalogos=247`, `schema_migrations=23`.
- **Barrido explícito sobre las `71` tablas con columna `farm_id`:** `tables_with_farm_id_checked=71, non_default_nonzero=[]` (**cero registros** de Finca Alfa o Finca Beta en toda la base).
- **Estado final del entorno:** Red `Internal=true`, `PortBindings={}`, `iwagranja-audit-a01-db` `healthy`, worktree limpio en `d6cbd80239da00f14147ac57be30f2d07e1677a3`, repo principal con los mismos `8` archivos locales, disco `/dev/sda1` con `3.9G` disponibles (`98%` usado).

---

## 5. Estado de Hallazgos

- **`H-A07-07` (`P0` — Fallback RLS sin contexto y bypass de pool):** **`ABIERTO`**. Aprobar esta suite bajo `getSessionUser` mockeado con `farmId` explícito no valida el comportamiento sin contexto tenant ni los endpoints sin `withApiHandler` ni sesiones reales.
- **`H-A07-08` (`P1` — Integridad referencial y eliminación de granjas):** **`ABIERTO`**. `batch-qr-sheet.test.ts` evitó dejar huérfanos porque borró explícitamente sus `4` tablas hijas en `afterEach`, pero la ausencia de FKs en `66` tablas hacia `farms` sigue presente en `schema.ts`.
- **`H-A07-04` (`P0` — Seguridad multi-tenant en endpoints y BD):** **`PARCIAL`** *(cobertura ampliada)*. Aporta verificación de aislamiento de lectura en `GET /api/operaciones/kit-campo/placas-qr` (via `withApiHandler` + `runWithFarmContext` + `gallinero_tenant_role`) para `farm_locations`, `broiler_batches`, `farm_assets` y `hens` entre `2` granjas, con `getSessionUser` simulado como `propietario`. Siguen pendientes las restantes `62` tablas RLS, `INSERT`/`DELETE` cross-tenant, sesiones reales por cookie y RBAC por rol.
- **`H-A06-06` (`P2` — QR e IwaTags):** **`PARCIAL`**. Aporta validación de generación e interpretación de payloads `IWG:<farmCode>:<TYPE>:<id>` y URLs `/escanear?f=...&qr=...` contra `parseQrTarget()` y el endpoint de plancha de impresión; no cubre escaneo físico/cámara móvil en `/escanear`, códigos inválidos/revocados ni piloto NFC/IwaTags (diferido).

---

## 6. Propuesta de Siguiente Subbatería (En Espera de Autorización)

Con `tests/batch-qr-sheet.test.ts` completada, todas las suites limpias con `farmId` propio y sin fugas de `afterAll` de `B2` ya fueron ejecutadas. Para continuar `B2` de forma controlada se sugiere autorizar por separado:

1. **`A02-B2C1` (Subbatería controlada sobre `DEFAULT_FARM_ID`, sin migraciones ni red externa):**
   - `tests/soberania.test.ts` y `tests/contacts.test.ts` *(ejecutadas secuencialmente con verificación de restauración de `DEFAULT_FARM_ID` tras cada suite; ambas limpian por IDs/nombres sin depender de `ON DELETE CASCADE`)*.
2. Posteriormente, en etapas independientes:
   - Resto de suites `DEFAULT_FARM_ID` (`offline-and-quick-capture`, `offline-batch-extended`, `p0-offline-domain-autoconsumo`, `agent-delegation`, `tenant-starter-feeding`).
   - `tests/subscription-billing.test.ts` *(con reset `tmpfs` posterior o limpieza controlada por `H-A07-08`)*.
   - Suites de esquema con `runPendingMigrations(pool)` (`db-migrations-runner`, `standard-feed-catalog-validation`).

---

- **Evidencias guardadas en [/home/ubuntu/iwagranja-audit-lab-a01/evidence/a02-b2b2/](file:///home/ubuntu/iwagranja-audit-lab-a01/evidence/a02-b2b2/):**
  `00_prechecks.txt`, `01_db_before.json`, `01_diff_vs_06_baseline.json`, `02_suite_batch_qr_sheet.log`, `03_db_after.json`, `04_diff_after.json`, `05_post_verification.txt`, `a02-b2b2-resultados.md`.
