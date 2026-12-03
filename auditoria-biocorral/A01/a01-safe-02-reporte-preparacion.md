# Informe de Preparación Controlada del Laboratorio — `A01-SAFE-02`

> **Compatibilidad de marca (2026-12-03):** BioCorral es el nombre editorial del producto; Iwagé sigue siendo el ecosistema matriz. Se conservan literales técnicos heredados (`IWAGRANJA_*`, `app_gallinero`, `el_gallinero*`, bases, caché, rutas y dominios como `gallinero.iwage.co` y `biocorral.iwage.co`). Este cambio documental no implica que DNS o servicios externos hayan migrado.

- **Fecha / Hora UTC:** `2026-11-23T03:12:00Z`
- **SHA auditado:** `d6cbd80239da00f14147ac57be30f2d07e1677a3`
- **Veredicto operativo:** **Infraestructura preparada y verificada (`G1–G5, G7–G8 = PASS`, `G6 = NO_APLICA_EN_ESTA_FASE`). `NO-GO` vigente para migraciones, seeds y pruebas hasta nueva autorización.**

---

## 1. Inventario de Recursos Creados (Fuera del Repositorio Principal)

Todos los recursos del laboratorio residen en `/home/ubuntu/iwagranja-audit-lab-a01/`:

| Tipo | Ruta / Nombre | Propósito y Estado |
|---|---|---|
| **Git worktree** | `/home/ubuntu/iwagranja-audit-lab-a01/worktree` | Worktree `detached HEAD` fijado en `d6cbd80239da00f14147ac57be30f2d07e1677a3`; árbol limpio, sin `.env*` ni `node_modules`. |
| **Dependencias independientes** | `/home/ubuntu/iwagranja-audit-lab-a01/deps/node_modules` (`835M`) | `620` paquetes instalados vía `node:22-alpine` (`npm ci --ignore-scripts --no-audit --fund=false`). **Sin symlink** al `node_modules` principal. |
| **Configuración efímera** | `/home/ubuntu/iwagranja-audit-lab-a01/config/.env.audit` (`0600`) | Credenciales aleatorias exclusivas de `iwagranja_audit_lab` (`audit_lab_user`), `IWAGRANJA_AUDIT_LAB=1`, `NODE_ENV=test`, secretos externos vacíos. |
| **Compose aislado** | `/home/ubuntu/iwagranja-audit-lab-a01/docker-compose.audit.yml` | Define red `Internal=true`, servicios `db`, `vitest-runner` (`vitest`) y placeholders bloqueados `next-app`/`playwright` (`e2e`). |
| **Lanzador y guards externos** | `/home/ubuntu/iwagranja-audit-lab-a01/launchers/` (`run-audit.sh`, `audit-preload.mjs`, `audit-guard.mjs`) | Validación fail-closed de red/puertos/entorno/URL de DB y bloqueo `globalThis.fetch` sin modificar ningún archivo fuente del commit `d6cbd802`. |
| **Red Docker** | `iwagranja-audit-a01-net` (`driver=bridge`, `Internal=true`) | Red aislada sin puerta de enlace a Internet ni conexión a `negocio_negocio_default`. |
| **Contenedor PostgreSQL** | `iwagranja-audit-a01-db` (`postgres:16-alpine`) | `Up` / `healthy`, `tmpfs` (`512m`), `PortBindings={}` (cero puertos expuestos al host), `0` tablas en `public`. |
| **Respaldos y evidencias** | `/home/ubuntu/iwagranja-audit-lab-a01/evidence/` | `diffs/` (parches de los 8 cambios locales), `originals/` (`*.orig.md` + `SHA256SUMS.txt`), `docker_network_inspect.json`, `docker_db_inspect.json`, `db_readonly_check.txt`, `runner_isolation_check.txt`. |

---

## 2. Verificación del Aislamiento Efectivo (Comprobaciones No Destructivas)

1. **Repositorio principal intacto:**
   - `git -C /home/ubuntu/negocio/data/app_gallinero status --short` conserva exactamente los mismos 8 archivos locales modificados y `?? auditoria-biocorral/`. No se descartó ni editó código fuente.
2. **Red y base de datos del laboratorio (`evidence/docker_network_inspect.json`, `evidence/docker_db_inspect.json`, `evidence/db_readonly_check.txt`):**
   - `iwagranja-audit-a01-net`: `Driver=bridge`, `Internal=true`.
   - `iwagranja-audit-a01-db`: conectado únicamente a `iwagranja-audit-a01-net`, `PortBindings={}`, `Tmpfs={"/var/lib/postgresql/data":"rw,size=512m"}`.
   - Consulta SQL interna dentro de `iwagranja-audit-a01-db`: `current_database = iwagranja_audit_lab`, `current_user = audit_lab_user`, `public_tables = 0`.
   - **Cero intentos de conexión contra `127.0.0.1:5432` o `el_gallinero`.**
3. **Contenedor ejecutor `vitest-runner` (`evidence/runner_isolation_check.txt`):**
   - `run-audit.sh` validó `Internal=true` y `PortBindings={}` antes de iniciar el runner.
   - `audit-guard.mjs --check-env --self-test` ejecutado vía `NODE_OPTIONS="--import /audit-launchers/audit-preload.mjs"`:
     - `CHECK_ENV_PASS`: aprobó `iwagranja-audit-a01-db:5432/iwagranja_audit_lab` con `audit_lab_user`.
     - `SELF_TEST_PASS`: rechazó en memoria las 6 configuraciones prohibidas (`el_gallinero`, `el_gallinero_test`, `127.0.0.1`, `admin`, `IWAGRANJA_AUDIT_LAB=0`, `TELEGRAM_BOT_TOKEN` no vacío) y bloqueó `fetch` saliente a `www.datos.gov.co`, `api.open-meteo.com` y `api.telegram.org`.
   - Sonda de escritura en `/workspace`: falló con `Read-only file system` (`WORKTREE_RO_CONFIRMED`).
   - Montajes verificados en `/proc/mounts`: `/workspace`, `/node_modules` y `/audit-launchers` montados en `ro`, sin `docker.sock` ni `.env*` del repo principal.
   - Tabla de rutas del kernel (`ip route`): `172.23.0.0/16 dev eth0 scope link src 172.23.0.3` — **sin gateway por defecto**.
   - Resolución de módulos desde `/workspace`: `import("vitest/config")` OK y `vitest/4.1.10`, `tsx`, `tsc` disponibles en `/node_modules/.bin`.
4. **Saneamiento documental y auditoría transitiva:**
   - `plan_auditoria_trazabilidad_flujo_b_v23.md`: expandido a **120 criterios individuales (`AC-01`..`AC-120`)**, eliminadas las 8 etiquetas prematuras `CONFIRMADO_POR_PRUEBA` y eliminadas las cadenas de conexión PostgreSQL literales.
   - `preflight_seguridad_auditoria.md`: eliminadas las cadenas de conexión PostgreSQL literales y plantillas.
   - `a01-safe-suites.csv`: **37 entradas** auditadas por grafo de importación transitivo.

---

## 3. Incidencias y Observaciones Detectadas Durante `A01-SAFE-02`

1. **Mountpoint `:ro` en Linux `runc` (`/workspace/node_modules` vs `/node_modules`):**
   - *Incidencia:* Al intentar montar `./deps/node_modules` dentro de `/workspace/node_modules` sobre un `./worktree:/workspace:ro` que no contiene carpeta `node_modules`, Docker/`runc` falla al crear el mountpoint sobre el FS `:ro`.
   - *Resolución sin tocar el worktree:* Se montó `./deps/node_modules` en **`/node_modules:ro`** con `PATH="/node_modules/.bin:..."`, manteniendo el worktree 100 % limpio (`0` archivos/directorios extra) y verificando que `node` y `vitest/4.1.10` resuelven correctamente por escalado de directorios padre. *(Observación para A02: al ejecutar `vitest run` real, verificar si Vite requiere `--cacheDir /tmp/.vite` o si usa `node_modules/.vite`, dado que `/node_modules` es `:ro`).*
2. **Impacto global de `tests/setup.ts` y dependencias transitivas ocultas:**
   - *Incidencia:* `tests/setup.ts` importa `@/lib/auth`, el cual importa `@/db` (`src/db/index.ts`), haciendo que **toda** suite Vitest cargue el pool de base de datos al iniciar. Además, 3 suites aparentemente puras (`agent-capabilities`, `pricing-entitlements`, `sec-access-control`) importan `src/db/index.ts` (y `telegram.ts` en `sec-access-control`) desde el código bajo prueba.
   - *Resolución:* Se reclasificaron esas 3 suites a `BATERIA_1B_SIN_ESCRITURA_CON_IMPORT_DB` en `a01-safe-suites.csv`, y todas las suites correrán exclusivamente dentro de `vitest-runner` con `audit-preload.mjs`.
3. **Presupuesto de disco del host (`/dev/sda1`):**
   - *Observación:* El disco raíz tenía `4.9G` libres al iniciar y quedó con `4.1G` libres tras instalar `deps/node_modules` (`835M`). Es suficiente para Vitest y el servidor Next.js, pero **antes de autorizar Playwright (`G6`)** deberá vigilarse el espacio si se requiere descargar navegadores o una imagen Playwright adicional (~1.5–2 GB).

---

## 4. Solicitud de Nueva Autorización

De acuerdo con tus instrucciones, me detengo en este punto sin inicializar la base de datos ni ejecutar pruebas. Por favor indica si autorizas la siguiente etapa:
1. **`A02-INIT-DB`:** ejecutar `tsx src/db/migrate-prod.ts` y `tsx src/db/seed-config.ts` **exclusivamente** vía `/home/ubuntu/iwagranja-audit-lab-a01/launchers/run-audit.sh` contra `iwagranja_audit_lab`.
2. **`A02-BATERIA-1`:** ejecutar las 11 suites de `BATERIA_1_PURA` y las 3 de `BATERIA_1B_SIN_ESCRITURA_CON_IMPORT_DB` dentro de `vitest-runner`.
3. Opcionalmente, autorizar también **`A02-BATERIA-2-Y-3`** (`15` suites de `BATERIA_2_DB_AISLADA` + `progressive-onboarding.test.ts` bajo fetch guard).
