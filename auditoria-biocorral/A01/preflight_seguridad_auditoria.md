# Verificación de Seguridad del Entorno (Preflight) — Auditoría Flujo B (`v2.3`)

> **Compatibilidad de marca (2026-12-03):** BioCorral es el nombre editorial del producto; Iwagé sigue siendo el ecosistema matriz. Se conservan literales técnicos heredados (`IWAGRANJA_*`, `app_gallinero`, `el_gallinero*`, bases, caché, rutas y dominios como `gallinero.iwage.co` y `biocorral.iwage.co`). Este cambio documental no implica que DNS o servicios externos hayan migrado.

- **Fecha / Hora UTC:** `2026-11-23T02:19:00Z` *(saneado en `A01-SAFE-02`: `2026-11-23T03:10:00Z`)*
- **Versión original preservada:** `/home/ubuntu/iwagranja-audit-lab-a01/evidence/originals/preflight_seguridad_auditoria.orig.md`
- **Repositorio:** `/home/ubuntu/negocio/data/app_gallinero`
- **Rama / SHA:** `main` @ `d6cbd80239da00f14147ac57be30f2d07e1677a3`
- **Modo de ejecución:** Estricto solo lectura (ningún archivo rastreado, configuración ni registro de base de datos productivo fue modificado; no se ejecutó ningún test).

> [!CAUTION]
> **VEREDICTO GLOBAL: `NO-GO` (BLOQUEADO PARA EJECUCIÓN POR DEFECTO)**
>
> De acuerdo con la regla de seguridad (*"Si algún script puede escribir sobre producción o no se puede demostrar el aislamiento, declara NO-GO"*), se declara **NO-GO** hasta resolver o autorizar el protocolo de mitigación sobre **4 hallazgos críticos**:
> 1. **`.env.local` apunta a la base de datos de producción (`el_gallinero`)**: cualquier comando que cargue `.env.local` sin el guard de `vitest.config.ts` (`npm run db:push`, `npm run db:migrate`, `npm run db:seed`, `npm run db:seed-config`, `npm run db:bootstrap`, o Playwright E2E) operará directamente sobre `el_gallinero` a menos que se inyecte explícitamente `DATABASE_URL` hacia `el_gallinero_test` en el entorno del comando.
> 2. **Ausencia de guard anti-producción en `src/db/index.ts`, `src/db/seed.ts`, `drizzle.config.ts` y `playwright.config.ts`**: solo `vitest.config.ts` bloquea `configuredDatabase === "el_gallinero"`. Además, en `playwright.config.ts`, con `CI=true` el puerto objetivo pasa a ser `4327` (donde escucha el contenedor productivo `gallinero_web`).
> 3. **Árbol de código sucio en 8 archivos rastreados**: entre las `02:16:16Z` y `02:16:24Z` (segundos antes de iniciar el preflight), un formateador externo/IDE guardó cambios de formato en 8 archivos (`git diff --stat`: `8 files changed, 552 insertions(+), 568 deletions(-)`). Por la restricción de no modificar archivos, no se revirtieron.
> 4. **Llamadas HTTP externas reales en `POST /api/onboarding`**: la ruta `src/app/api/onboarding/route.ts` dispara sincronizaciones con `forceRefresh: true` hacia DANE DIVIPOLA (`datos.gov.co`), Open-Meteo (`api.open-meteo.com`), DANE SIPSA (`appweb.dane.gov.co`) y TRM (`datos.gov.co`) si `globalThis.fetch` no está interceptado o `syncEnabled` está activo.

---

## Resumen de Estado por Punto

| # | Dimensión | Estado | Hallazgo Principal |
|---|---|---|---|
| **1** | **Repositorio** | **`BLOQUEADO`** | `main` @ `d6cbd80239da00f14147ac57be30f2d07e1677a3`, pero con **8 archivos rastreados modificados** por auto-save del IDE (`02:16:16Z–02:16:24Z`) y `?? auditoria-biocorral/` sin rastrear. |
| **2** | **Base de pruebas** | **`BLOQUEADO`** | `el_gallinero_test` existe y responde en `127.0.0.1:5432`, pero `.env.local` apunta por defecto a **`el_gallinero` (producción)** en la misma instancia PostgreSQL y con el mismo usuario `admin`. |
| **3** | **Configuración** | **`APROBADO`** | Mapeado el origen exacto de `DATABASE_URL` en `.env`, `.env.local`, `.env.staging`, `vitest.config.ts`, `src/db/index.ts`, `drizzle.config.ts` y scripts de DB sin exponer secretos. |
| **4** | **Aislamiento** | **`BLOQUEADO`** | `vitest.config.ts` bloquea `el_gallinero`, pero `src/db/index.ts`, `src/db/seed.ts`, `drizzle.config.ts` y `playwright.config.ts` **no tienen bloqueo** y pueden escribir sobre `el_gallinero` si no se sobreescribe `DATABASE_URL`. |
| **5** | **Servicios externos** | **`PENDIENTE`** | Sin riesgo en Cloudflare/Wompi/SMTP por defecto, pero `POST /api/onboarding` realiza `fetch` real a DANE/Open-Meteo/TRM (`forceRefresh: true`) si no se mockea `globalThis.fetch`. `.env` y `.env.staging` contienen `TELEGRAM_BOT_TOKEN` real. |
| **6** | **Archivos temporales** | **`APROBADO`** | `.next/`, `tsconfig.tsbuildinfo`, `test-results/`, `playwright-report/` y `tests/e2e/.auth/` están en `.gitignore`. `auditoria-biocorral/` no está ignorado. |
| **7** | **Pruebas disponibles** | **`APROBADO`** | Inventariados todos los scripts reales de `package.json` (`lint`, `typecheck`, `build`, `test` con 82 suites Vitest, `e2e` con Playwright y scripts Python de diseño). |
| **8** | **Reversibilidad** | **`PENDIENTE`** | 6 suites de Vitest ejecutan `db.delete(tabla)` **sin cláusula `WHERE`**, vaciando tablas completas en `el_gallinero_test` y alterando el seed base (`DEFAULT_FARM_ID`). |

---

## 1. Repositorio — Estado: `BLOQUEADO`

### Evidencia recolectada
- **Rama activa (`git rev-parse --abbrev-ref HEAD`):** `main`
- **Commit SHA (`git rev-parse HEAD`):** `d6cbd80239da00f14147ac57be30f2d07e1677a3` (coincide con el SHA base documentado en `REF-AUD-00`).
- **Archivos no rastreados:**
  - `?? auditoria-biocorral/` (directorio con el manual y referencias de auditoría).
- **Archivos rastreados con modificaciones locales (`git status --short` + `stat -c '%y %n'`):**
  Durante la primera lectura del plan (`01:56:53Z`), el árbol de archivos rastreados estaba limpio. Entre las `02:16:16Z` y `02:16:24Z` (antes de la solicitud de preflight), un proceso externo (formateador del editor/IDE) tocó 8 archivos rastreados:
  1. [AlimentacionInventoryClient.tsx](file:///home/ubuntu/negocio/data/app_gallinero/src/app/(app)/inventarios/alimentacion/_components/AlimentacionInventoryClient.tsx) (`mtime: 2026-11-23 02:16:24 UTC`)
  2. [AlimentacionTab.tsx](file:///home/ubuntu/negocio/data/app_gallinero/src/app/(app)/produccion/_components/AlimentacionTab.tsx) (`mtime: 2026-11-23 02:16:23 UTC`)
  3. [OfflineSyncStatus.tsx](file:///home/ubuntu/negocio/data/app_gallinero/src/components/OfflineSyncStatus.tsx) (`mtime: 2026-11-23 02:16:21 UTC`)
  4. [ScaleModeControl.tsx](file:///home/ubuntu/negocio/data/app_gallinero/src/components/ScaleModeControl.tsx) (`mtime: 2026-11-23 02:16:20 UTC`)
  5. [ContactFormModal.tsx](file:///home/ubuntu/negocio/data/app_gallinero/src/components/contacts/ContactFormModal.tsx) (`mtime: 2026-11-23 02:16:20 UTC`)
  6. [ui.tsx](file:///home/ubuntu/negocio/data/app_gallinero/src/components/ui.tsx) (`mtime: 2026-11-23 02:16:20 UTC`)
  7. [catalog-alignment.ts](file:///home/ubuntu/negocio/data/app_gallinero/src/lib/feeding/catalog-alignment.ts) (`mtime: 2026-11-23 02:16:19 UTC`)
  8. [default-tenant-seed.ts](file:///home/ubuntu/negocio/data/app_gallinero/src/lib/feeding/default-tenant-seed.ts) (`mtime: 2026-11-23 02:16:16 UTC`)
- **Magnitud del diff:**
  - `git diff --stat`: `8 files changed, 552 insertions(+), 568 deletions(-)`
  - `git diff --ignore-all-space --stat`: `6 files changed, 16 insertions(+), 32 deletions(-)` (saltos de línea en atributos JSX/Tailwind generados por el formateador).

### Motivo del estado `BLOQUEADO`
El árbol de código **no está limpio** respecto a `HEAD` (`d6cbd80239da00f14147ac57be30f2d07e1677a3`). Cumpliendo la orden de no modificar archivos durante el preflight, no se ejecutó `git checkout -- .`. Antes de iniciar la auditoría A02 debe decidirse si se restauran estos 8 archivos al estado exacto del commit `d6cbd80239da00f14147ac57be30f2d07e1677a3`.

---

## 2. Base de Pruebas — Estado: `BLOQUEADO`

### Evidencia de consultas de solo lectura (`readonly=True`)
Se verificó la configuración de `.env.local` y la conectividad en modo estricto de solo lectura (`conn.set_session(readonly=True, autocommit=True)` en `psycopg2`) sin imprimir credenciales:

1. **Destino configurado actualmente en `.env.local`:**
   - `host=127.0.0.1:5432`
   - `db=el_gallinero` (**BASE DE DATOS DE PRODUCCIÓN**)
2. **Consulta de solo lectura a `el_gallinero_test`:**
   - `SELECT current_database(), current_user, inet_server_addr(), inet_server_port(), pg_is_in_recovery();`
     - Resultado: `('el_gallinero_test', 'admin', '172.18.0.13', 5432, False)`
   - `SELECT datname FROM pg_database WHERE datistemplate = false ORDER BY datname;`
     - Resultado: `['el_gallinero', 'el_gallinero_test', 'postgres']`
   - `SELECT count(*) FROM farms;` (en `el_gallinero_test`)
     - Resultado: `1`

### Motivo del estado `BLOQUEADO`
- La conexión configurada en `.env.local` apunta a **`el_gallinero` (producción)**, NO a `el_gallinero_test`.
- Ambas bases (`el_gallinero` y `el_gallinero_test`) residen en el **mismo servidor PostgreSQL (`127.0.0.1:5432` / contenedor `172.18.0.13:5432`)** bajo el **mismo usuario con privilegios completos (`admin`)**.
- Si se ejecuta `npm test` sin variables adicionales en el entorno, [vitest.config.ts](file:///home/ubuntu/negocio/data/app_gallinero/vitest.config.ts#L5-L12) lee `.env.local`, detecta `el_gallinero` y aborta con `Error: Vitest blocked: DATABASE_URL points to the production database`.
- Para apuntar a `el_gallinero_test`, todo comando de prueba debe ejecutarse inyectando explícitamente `DATABASE_URL` hacia `el_gallinero_test` en el entorno del proceso (o cambiando `.env.local`, lo cual afectaría a otros comandos locales).

---

## 3. Configuración y Cadena de Carga de `DATABASE_URL` — Estado: `APROBADO`

### Inventario de archivos `.env*` (sin valores secretos)

| Archivo | Variables definidas (solo nombres) | Destino de `DATABASE_URL` |
|---|---|---|
| `.env.local` | `DATABASE_URL`, `AUTH_SECRET` | `127.0.0.1:5432` → **`el_gallinero` (PRODUCCIÓN)** |
| `.env` | `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `AUTH_SECRET`, `CRON_SECRET`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_WEBHOOK_SECRET`, `SIPSA_SOAP_URL`, `APP_URL`, `NEXT_PUBLIC_SWETRIX_PID` | N/A (`POSTGRES_DB=el_gallinero` para Docker Compose) |
| `.env.staging` | `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `AUTH_SECRET`, `CRON_SECRET`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_WEBHOOK_SECRET`, `SIPSA_SOAP_URL`, `APP_URL`, `NEXT_PUBLIC_SWETRIX_PID` | N/A (configuración de contenedor staging) |
| `.env.example` | Plantilla documentada de variables | `localhost:5432` → `el_gallinero` |

### Cómo resuelven `DATABASE_URL` los módulos del proyecto

1. **[vitest.config.ts](file:///home/ubuntu/negocio/data/app_gallinero/vitest.config.ts#L1-L13):**
   - Ejecuta `loadEnv({ path: ".env.local" })` (`dotenv.config`).
   - Como `dotenv` por defecto usa `override: false`, si `DATABASE_URL` ya existe en `process.env` (por ejemplo, pasado en línea de comandos `DATABASE_URL=... npx vitest run`), **respeta el valor de `process.env`**. Si no existe en `process.env`, carga el valor de `.env.local` (`el_gallinero`).
2. **[src/db/index.ts](file:///home/ubuntu/negocio/data/app_gallinero/src/db/index.ts#L1-L26):**
   - Ejecuta `config({ path: ".env.local" })` al importarse y crea el pool `pg.Pool({ connectionString: process.env.DATABASE_URL })`.
   - Tampoco usa `override: true`, por lo que respeta `process.env.DATABASE_URL` si fue exportado en el shell.
3. **[drizzle.config.ts](file:///home/ubuntu/negocio/data/app_gallinero/drizzle.config.ts#L1-L13):**
   - Ejecuta `config({ path: ".env.local" })` y pasa `process.env.DATABASE_URL!` a `drizzle-kit`.
4. **[src/db/seed.ts](file:///home/ubuntu/negocio/data/app_gallinero/src/db/seed.ts#L1-L29):**
   - Ejecuta `config({ path: ".env.local" })` e importa `db` desde `./index`.
5. **[src/db/migrate-prod.ts](file:///home/ubuntu/negocio/data/app_gallinero/src/db/migrate-prod.ts), [src/db/bootstrap.ts](file:///home/ubuntu/negocio/data/app_gallinero/src/db/bootstrap.ts) y [src/db/seed-config.ts](file:///home/ubuntu/negocio/data/app_gallinero/src/db/seed-config.ts):**
   - Importan `db` desde `./index`, heredando la carga de `.env.local` de `src/db/index.ts`.
6. **[.github/workflows/ci.yml](file:///home/ubuntu/negocio/data/app_gallinero/.github/workflows/ci.yml#L51-L82):**
   - En GitHub Actions, antes de `db:push`, `db:seed-config` y `npm test`, el workflow sobreescribe `.env.local` con `<CI_TEST_DATABASE_URL definido en .github/workflows/ci.yml>`. En el servidor local actual, en cambio, `.env.local` apunta a `el_gallinero`.

---

## 4. Aislamiento — Estado: `BLOQUEADO`

### Análisis de barreras contra escritura en Producción (`el_gallinero`)

| Componente / Script | Comando | ¿Tiene guard contra `el_gallinero`? | Comportamiento si se ejecuta sin `DATABASE_URL` explícito en shell |
|---|---|---|---|
| [vitest.config.ts](file:///home/ubuntu/negocio/data/app_gallinero/vitest.config.ts#L7-L12) | `npm test` / `npx vitest` | **SÍ** (`configuredDatabase === "el_gallinero"`) | Lanza excepción antes de iniciar los tests y aborta. |
| [src/db/index.ts](file:///home/ubuntu/negocio/data/app_gallinero/src/db/index.ts#L1-L30) | Importado por toda la app y scripts `tsx` | **NO** | Se conecta silenciosamente a `el_gallinero` (de `.env.local`). |
| [drizzle.config.ts](file:///home/ubuntu/negocio/data/app_gallinero/drizzle.config.ts#L1-L13) | `npm run db:push` | **NO** | Aplica cambios de schema directamente sobre `el_gallinero` (producción). |
| [src/db/migrate-prod.ts](file:///home/ubuntu/negocio/data/app_gallinero/src/db/migrate-prod.ts#L1-L80) | `npm run db:migrate` | **NO** | Ejecuta migraciones sobre `el_gallinero` (producción). |
| [src/db/seed-config.ts](file:///home/ubuntu/negocio/data/app_gallinero/src/db/seed-config.ts#L1-L50) | `npm run db:seed-config` | **NO** | Inserta/actualiza configuración y catálogos en `el_gallinero` (producción). |
| [src/db/bootstrap.ts](file:///home/ubuntu/negocio/data/app_gallinero/src/db/bootstrap.ts#L1-L115) | `npm run db:bootstrap` | **NO** | Crea tablas/bootstrap en `el_gallinero` (producción). |
| [src/db/seed.ts](file:///home/ubuntu/negocio/data/app_gallinero/src/db/seed.ts#L18-L69) | `npm run db:seed` | **PARCIAL** (requiere `--allow-destructive` y `NODE_ENV !== "production"`) | **PELIGRO CRÍTICO:** Si se invoca con `--allow-destructive` en shell local (donde `NODE_ENV` no es `"production"`), carga `.env.local` y ejecuta **`db.delete()` masivo sobre todas las tablas de `el_gallinero` (producción)**. |
| [playwright.config.ts](file:///home/ubuntu/negocio/data/app_gallinero/playwright.config.ts#L16-L44) | `npm run e2e` / `npm run e2e:ci` | **NO** | En modo local (`!process.env.CI`) levanta `npm run dev` en puerto `3001` usando `.env.local` (`el_gallinero`). En modo `CI=true`, se conecta al puerto **`4327`** (`127.0.0.1:4327`), que en este servidor es el **contenedor Docker de producción `gallinero_web`**. |

### Motivo del estado `BLOQUEADO`
No está demostrado el aislamiento por defecto para scripts fuera de `vitest.config.ts`. En particular:
1. Ejecutar cualquier script `tsx` (`npx tsx ...`), `npm run db:*` o Playwright E2E sin sobreescribir `DATABASE_URL` en el comando impactará la base de datos de producción `el_gallinero`.
2. Ejecutar Playwright con `CI=true` impactará directamente el contenedor productivo en el puerto `4327`.

---

## 5. Servicios Externos — Estado: `PENDIENTE`

### Hallazgos de integraciones externas durante las pruebas

1. **APIs Públicas Gubernamentales y Meteorológicas (`fetch` real en código de aplicación):**
   - En [src/app/api/onboarding/route.ts](file:///home/ubuntu/negocio/data/app_gallinero/src/app/api/onboarding/route.ts#L172-L177), al completar `POST /api/onboarding` se invocan con `forceRefresh: true`:
     - `syncDivipolaSnapshot(db, farmId, { forceRefresh: true })` → hace `fetch` real a `https://www.datos.gov.co/resource/gdxc-w37w.json` ([wave1-territory-weather-market.ts](file:///home/ubuntu/negocio/data/app_gallinero/src/lib/external-sources/wave1-territory-weather-market.ts#L285-L296)).
     - `syncWeatherSnapshot(db, farmId, { forceRefresh: true })` → hace `fetch` real a `https://api.open-meteo.com/v1/forecast` ([wave1-territory-weather-market.ts](file:///home/ubuntu/negocio/data/app_gallinero/src/lib/external-sources/wave1-territory-weather-market.ts#L387-L398)).
     - `syncMarketPricesSnapshot(db, farmId, { forceRefresh: true })` → hace `fetch` real a `http://appweb.dane.gov.co:9001/sipsaWS/SrvSipsaUpraBeanService`, portal DANE SIPSA XLSX y TRM `https://www.datos.gov.co/resource/32sa-8pi3.json` ([wave1-territory-weather-market.ts](file:///home/ubuntu/negocio/data/app_gallinero/src/lib/external-sources/wave1-territory-weather-market.ts#L502-L580)).
     - `syncIcaVademecumAndAlertsSnapshot(db, farmId, { forceRefresh: true })` ([wave2-standards-sanitary-ica.ts](file:///home/ubuntu/negocio/data/app_gallinero/src/lib/external-sources/wave2-standards-sanitary-ica.ts)).
   - En `tests/wave1-territory-weather-market.test.ts` y `tests/onboarding-territory-climate.test.ts`, los tests reemplazan `globalThis.fetch` por un `mockFetch` local. Sin embargo, si en la auditoría se invoca `POST /api/onboarding` desde un test nuevo sin interceptar `globalThis.fetch` (o sin desactivar `syncEnabled`), **se realizarán llamadas HTTP salientes reales** hacia DANE y Open-Meteo.

2. **Telegram Bot API (`api.telegram.org`):**
   - [src/lib/telegram.ts](file:///home/ubuntu/negocio/data/app_gallinero/src/lib/telegram.ts#L45-L69) envía mensajes reales a `https://api.telegram.org/bot${token}/sendMessage` si `process.env.TELEGRAM_BOT_TOKEN` está definido.
   - Además, [src/app/api/sync/batch/route.ts](file:///home/ubuntu/negocio/data/app_gallinero/src/app/api/sync/batch/route.ts#L195-L200) dispara `maybeTriggerMortalityAnomalyBriefing()`, que puede invocar `deliverBriefingViaTelegram()`.
   - **Mitigación actual:** `.env.local` **no** define `TELEGRAM_BOT_TOKEN` (está definido únicamente en `.env` y `.env.staging`, los cuales Vitest no carga). Además, `tests/telegram-agent-channel.test.ts` y `tests/agent-briefings-delivery.test.ts` mockean `globalThis.fetch`.
   - **Precaución:** Nunca cargar `.env` ni `.env.staging` al ejecutar tests (`TELEGRAM_BOT_TOKEN` debe permanecer vacío o mockeado en el entorno de Vitest).

3. **Correo SMTP (`nodemailer`):**
   - En [tests/launch-legal.test.ts](file:///home/ubuntu/negocio/data/app_gallinero/tests/launch-legal.test.ts#L54-L66), el envío SMTP real está protegido por la guarda `const runLiveSmtp = process.env.SMTP_LIVE_TEST === "1" && Boolean(process.env.SMTP_PASS);` (`it.skipIf(!runLiveSmtp)`). Ni `.env.local` ni `.env` tienen `SMTP_LIVE_TEST=1`.

4. **Cloudflare / Wompi / OpenAI / Anthropic:**
   - No existen llamadas a la API de Cloudflare ni credenciales `CLOUDFLARE_*`, `WOMPI_*`, `OPENAI_*` o `ANTHROPIC_*` en `.env*`, `src/` ni `tests/`.

---

## 6. Archivos Temporales y Artefactos — Estado: `APROBADO`

### Comportamiento de comandos y cobertura en `.gitignore`

| Comando / Herramienta | Archivos que crea o modifica en disco | ¿Excluido en `.gitignore`? | Observación |
|---|---|---|---|
| `npm run typecheck` (`tsc --noEmit`) | `tsconfig.tsbuildinfo` | **SÍ** ([.gitignore](file:///home/ubuntu/negocio/data/app_gallinero/.gitignore#L18): `*.tsbuildinfo`) | Existe en disco pero Git lo ignora. |
| `npm run build` (`next build`) | `.next/`, `tsconfig.tsbuildinfo`, potencialmente `next-env.d.ts` y `AGENTS.md` | `.next/` **SÍ** ([.gitignore](file:///home/ubuntu/negocio/data/app_gallinero/.gitignore#L5)); `next-env.d.ts` y `AGENTS.md` **NO** (son rastreados) | `next build` / `next dev` puede tocar `AGENTS.md` o `next-env.d.ts`. |
| `npm test` (`vitest run`) | No escribe archivos en el repositorio | N/A | Todo el output es por consola (`stdout`/`stderr`). |
| `npm run e2e` (`playwright test`) | `test-results/`, `playwright-report/`, `tests/e2e/.auth/user.json` | **SÍ** ([.gitignore](file:///home/ubuntu/negocio/data/app_gallinero/.gitignore#L25-L28)) | Ignorados por Git. |
| Reportes y logs de esta auditoría | `/home/ubuntu/.gemini/antigravity/brain/18181e58-b435-4ee9-88da-7d2d6578f708/` | **SÍ** (fuera del repositorio Git) | No ensucian el árbol del repositorio. |
| Carpeta `auditoria-biocorral/` | `/home/ubuntu/negocio/data/app_gallinero/auditoria-biocorral/` | **NO** (actualmente aparece como `?? auditoria-biocorral/`) | Creada previamente con los insumos de la auditoría. |

---

## 7. Pruebas Disponibles — Estado: `APROBADO`

### Comandos reales verificados en [package.json](file:///home/ubuntu/negocio/data/app_gallinero/package.json#L5-L24)

1. **Linter estático:**
   - `npm run lint` → ejecuta `eslint .`
2. **Verificación de tipos TypeScript:**
   - `npm run typecheck` → ejecuta `tsc --noEmit`
3. **Compilación de producción:**
   - `npm run build` → ejecuta `next build`
4. **Tests unitarios y de integración (Vitest):**
   - `npm test` → ejecuta `vitest run` (configurado en [vitest.config.ts](file:///home/ubuntu/negocio/data/app_gallinero/vitest.config.ts#L14-L27) con `include: ["tests/**/*.test.ts"]`, `setupFiles: ["tests/setup.ts"]`, `fileParallelism: false`, `sequence.concurrent: false`, `testTimeout: 30000`).
   - Total de suites disponibles: **82 archivos `tests/*.test.ts`** (incluyendo `p0-offline-domain-autoconsumo.test.ts`, `p1-kpis-habits-reconciliation.test.ts`, `onboarding-purposes-nudges-school.test.ts`, `farm-short-code-and-user-scoping.test.ts`, `feeding-species-isolation.test.ts`, `wave1-territory-weather-market.test.ts`, `wave2-standards-sanitary-ica.test.ts`, etc.).
   - Ejecución de una suite individual aislada *(actualizado en `A01-SAFE-02`: usar exclusivamente el contenedor del laboratorio con `$AUDIT_DATABASE_URL` hacia `iwagranja_audit_lab`, definida en `/home/ubuntu/iwagranja-audit-lab-a01/config/.env.audit`)*:
     `/home/ubuntu/iwagranja-audit-lab-a01/launchers/run-audit.sh vitest run tests/<archivo>.test.ts`
5. **Tests End-to-End (Playwright):**
   - `npm run e2e` / `npm run e2e:ci` → ejecuta `playwright test` ([playwright.config.ts](file:///home/ubuntu/negocio/data/app_gallinero/playwright.config.ts): `tests/e2e/auth.setup.ts` y `tests/e2e/dashboard.spec.ts`). **Nota:** Requiere servidor levantado contra `el_gallinero_test` en puerto dedicado; no debe ejecutarse con la configuración actual.
6. **Scripts de auditoría visual / tokens (Python):**
   - `python3 scripts/audit_styles.py`
   - `python3 scripts/check_contrast.py`
   - `python3 scripts/build_tokens.py`

---

## 8. Reversibilidad y Limpieza Post-Suite — Estado: `PENDIENTE`

### Mecanismo de limpieza en `tests/helpers.ts`
- [tests/helpers.ts](file:///home/ubuntu/negocio/data/app_gallinero/tests/helpers.ts#L12-L120) provee `createCleanup()` y `cleanup(data)` que registran los IDs creados por cada test y los eliminan selectivamente con `inArray(table.id, data.ids)` en bloques `afterEach` / `afterAll`, preservando `DEFAULT_FARM_ID` (`00000000-0000-0000-0000-000000000001`).

### Brecha de reversibilidad detectada (Deletes sin cláusula `WHERE`)
Se identificaron **6 archivos en `tests/`** que ejecutan `db.delete(tabla)` **sin filtro `.where(...)`**, vaciando tablas enteras de `el_gallinero_test` (incluyendo filas del seed base `DEFAULT_FARM_ID`):

1. [tests/helpers.ts](file:///home/ubuntu/negocio/data/app_gallinero/tests/helpers.ts#L122-L126) (`purgeManureData()`, invocado desde `tests/flows.test.ts`):
   - `await db.delete(manureSales);`
   - `await db.delete(manureAdjustments);`
   - `await db.delete(manureProduction);`
2. [tests/agent-proactive.test.ts](file:///home/ubuntu/negocio/data/app_gallinero/tests/agent-proactive.test.ts#L25-L34):
   - `await db.delete(feedInventory);`
   - `await db.delete(sanitaryCalendar);`
   - `await db.delete(mortalityRecords);`
   - `await db.delete(transactions);`
   - `await db.delete(budgetItems);`
   - `await db.delete(budgets);`
   - `await db.delete(agentBriefings);`
3. [tests/micro-insights-and-adoption-kpis.test.ts](file:///home/ubuntu/negocio/data/app_gallinero/tests/micro-insights-and-adoption-kpis.test.ts#L50-L53):
   - `await db.delete(broilerBatches);`
   - `await db.delete(farmLocations);`
4. [tests/adaptive-curves-and-nudge-feedback.test.ts](file:///home/ubuntu/negocio/data/app_gallinero/tests/adaptive-curves-and-nudge-feedback.test.ts#L31-L32):
   - `await db.delete(agentMemories);`
   - `await db.delete(weightLogs);`
5. [tests/agent-briefings-delivery.test.ts](file:///home/ubuntu/negocio/data/app_gallinero/tests/agent-briefings-delivery.test.ts#L30) y [tests/telegram-agent-channel.test.ts](file:///home/ubuntu/negocio/data/app_gallinero/tests/telegram-agent-channel.test.ts#L42):
   - `await db.delete(agentBriefings);`

### Cómo se restaura la base de laboratorio tras una suite destructiva
Si se ejecuta alguna de las 6 suites anteriores, en el laboratorio efímero (`iwagranja-audit-a01-db`, almacenamiento `tmpfs`) basta recrear el contenedor desechable o rehidratar los catálogos con `DATABASE_URL="${AUDIT_DATABASE_URL}"` *(definida en `.env.audit` fuera del repositorio)*:
```bash
/home/ubuntu/iwagranja-audit-lab-a01/launchers/run-audit.sh tsx src/db/seed-config.ts
```
*(Para las suites focalizadas en Flujo B —`p0-offline-domain-autoconsumo.test.ts`, `p1-kpis-habits-reconciliation.test.ts`, `onboarding-purposes-nudges-school.test.ts`, `farm-short-code-and-user-scoping.test.ts`, `feeding-species-isolation.test.ts`— todas limpian por `farmId` o mediante `cleanup(cleanupData)` sin vaciar tablas globales).*

---

## Protocolo de Desbloqueo Requerido para pasar de `NO-GO` a `GO`

Para autorizar el inicio de la auditoría `A02` y la ejecución de tests de integración con riesgo cero sobre producción, se solicita tu confirmación sobre los siguientes **4 puntos de control**:

1. **Restauración del árbol Git (Punto 1):**
   - ¿Autorizas ejecutar `git checkout -- src/` para revertir el re-formateo automático que el IDE aplicó a las `02:16 UTC` sobre los 8 archivos rastreados y dejar `HEAD` (`d6cbd80239da00f14147ac57be30f2d07e1677a3`) 100 % limpio?
2. **Aislamiento estricto de `DATABASE_URL` hacia `el_gallinero_test` (Puntos 2 y 4):**
   - Todas las ejecuciones de Vitest o scripts de verificación se lanzarán **exclusivamente** inyectando `DATABASE_URL` con destino a `el_gallinero_test` en el comando y verificando previamente en un pre-check de una línea que `current_database() === 'el_gallinero_test'`.
   - Queda **prohibido** ejecutar `npm run db:seed`, `npm run db:push`, `npm run db:migrate` o Playwright E2E (`npm run e2e`) contra `.env.local` o el puerto `4327`.
3. **Bloqueo de llamadas HTTP externas (Punto 5):**
   - Cualquier prueba o reproducción sobre `POST /api/onboarding` o conectores `wave1`/`wave2` deberá ejecutarse con `globalThis.fetch` interceptado (mock) o con `TELEGRAM_BOT_TOKEN=""` para garantizar cero tráfico hacia DANE, Open-Meteo o Telegram.
4. **Exclusión de suites con `DELETE` global sin `WHERE` (Punto 8):**
   - Durante la verificación de las hipótesis `H-A02` a `H-A07`, ejecutar únicamente las suites específicas vinculadas a la matriz de trazabilidad (que limpian por `farmId`), evitando las 6 suites que hacen `db.delete()` sin `WHERE` o re-ejecutando `db:seed-config` (con `DATABASE_URL` apuntando a `el_gallinero_test`) al finalizar.
