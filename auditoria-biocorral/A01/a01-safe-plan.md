# A01-SAFE — Plan y Arquitectura del Laboratorio Aislado (`A01-SAFE-02`)

> **Compatibilidad de marca (2026-12-03):** BioCorral es el nombre editorial del producto; Iwagé sigue siendo el ecosistema matriz. Se conservan literales técnicos heredados (`IWAGRANJA_*`, `app_gallinero`, `el_gallinero*`, bases, caché, rutas y dominios como `gallinero.iwage.co` y `biocorral.iwage.co`). Este cambio documental no implica que DNS o servicios externos hayan migrado.

- **Etapa:** `A01-SAFE-02` (Preparación controlada del laboratorio — **NO-GO vigente** para inicializar DB o ejecutar pruebas)
- **Repositorio origen:** `/home/ubuntu/negocio/data/app_gallinero` (intacto; 8 cambios locales preservados sin descartar)
- **Directorio externo del laboratorio:** `/home/ubuntu/iwagranja-audit-lab-a01/`
- **Rama / SHA auditado:** `main` @ `d6cbd80239da00f14147ac57be30f2d07e1677a3`
- **Actualizado UTC:** `2026-11-23T03:12:00Z`

> [!CAUTION]
> **ESTADO DE EJECUCIÓN: `NO-GO` MANTENIDO PARA `A02` / MIGRACIONES / SEEDS / PRUEBAS.**
> Se preparó y verificó de forma no destructiva la infraestructura aislada del laboratorio conforme a los 10 ajustes obligatorios de `A01-SAFE-02`. No se ejecutaron migraciones (`db:migrate`, `db:push`), `db:seed`, `db:seed-config`, Vitest, Playwright ni pruebas HTTP.

---

## 1. Arquitectura Implementada (`A01-SAFE-02`)

```mermaid
flowchart LR
  subgraph PROD["Entorno Productivo (INTOCALBE / AISLADO)"]
    REPO_MAIN["/home/ubuntu/negocio/data/app_gallinero<br/>8 cambios IDE preservados"]
    PG_PROD["PostgreSQL Prod 127.0.0.1:5432<br/>BioCorral / el_gallinero_test"]
    WEB_PROD["gallinero_web 127.0.0.1:4327"]
  end

  subgraph LAB["Laboratorio Externo /home/ubuntu/iwagranja-audit-lab-a01"]
    WT["worktree/ (detached HEAD d6cbd80)<br/>sin .env* ni node_modules propio"]
    DEPS["deps/node_modules/ (835M real, sin symlink)<br/>npm ci --ignore-scripts en node:22-alpine"]
    ENV["config/.env.audit (chmod 0600)<br/>credenciales efímeras; secretos externos vacíos"]
    LAUNCH["launchers/<br/>run-audit.sh + audit-preload.mjs + audit-guard.mjs"]
    NET["Red Docker: iwagranja-audit-a01-net<br/>driver=bridge, Internal=true (sin gateway)"]
    PG_LAB["iwagranja-audit-a01-db (postgres:16-alpine)<br/>tmpfs 512M, PortBindings={}<br/>db=iwagranja_audit_lab, user=audit_lab_user"]
    RUNNER["iwagranja-audit-a01-runner (vitest-runner)<br/>worktree:/workspace:ro, deps:/node_modules:ro"]
  end

  WT --> RUNNER
  DEPS --> RUNNER
  LAUNCH --> RUNNER
  ENV --> RUNNER
  ENV --> PG_LAB
  RUNNER --- NET
  PG_LAB --- NET
```

---

## 2. Cumplimiento de los 10 Ajustes Obligatorios de `A01-SAFE-02`

### Ajuste 1 — `git worktree` independiente fijado exactamente al SHA auditado
- Creado en `/home/ubuntu/iwagranja-audit-lab-a01/worktree` en modo `--detach` exactamente en `d6cbd80239da00f14147ac57be30f2d07e1677a3`.
- Respaldo íntegro de los 8 diffs locales guardado fuera del repositorio en `/home/ubuntu/iwagranja-audit-lab-a01/evidence/diffs/` (además de la copia en scratch del agente).
- El repositorio principal `/home/ubuntu/negocio/data/app_gallinero` conservó intactos los 8 archivos modificados y su árbol de trabajo.
- El worktree no contiene `.env`, `.env.local`, `.env.staging` ni `node_modules`.

### Ajuste 2 — Dependencias independientes SIN symlink al `node_modules` principal
- **No** se creó symlink hacia `/home/ubuntu/negocio/data/app_gallinero/node_modules`.
- Se copiaron únicamente `package.json` y `package-lock.json` a `/home/ubuntu/iwagranja-audit-lab-a01/deps/` y se ejecutó `npm ci --ignore-scripts --no-audit --fund=false` dentro de un contenedor efímero `node:22-alpine`.
- Resultado: `620` paquetes instalados en `/home/ubuntu/iwagranja-audit-lab-a01/deps/node_modules` (`835 MB`, directorio real para `linux-arm64` musl).
- Montaje dentro de `vitest-runner`: inicialmente se evaluó montarlo en `/workspace/node_modules:ro`, pero Linux `runc` rechaza crear un mountpoint inexistente sobre un bind-mount padre `:ro` (`/workspace:ro`). Por ello, `./deps/node_modules` se monta en **`/node_modules:ro`** con `PATH="/node_modules/.bin:..."`, manteniendo `/workspace` 100 % limpio y `:ro`, y resolviendo nativamente ESM/CJS (`vitest/4.1.10`, `tsx`, `tsc`) desde `/workspace`.

### Ajuste 3 — Laboratorio PostgreSQL efímero sin redes productivas
- **Archivo:** `/home/ubuntu/iwagranja-audit-lab-a01/docker-compose.audit.yml`.
- **Contenedor:** `iwagranja-audit-a01-db` (`postgres:16-alpine`), almacenamiento `tmpfs` (`512m`), estado `healthy`.
- **Credenciales propias:** usuario `audit_lab_user`, base `iwagranja_audit_lab`, contraseña aleatoria `openssl` de 48 caracteres hex guardada exclusivamente en `/home/ubuntu/iwagranja-audit-lab-a01/config/.env.audit` (`chmod 0600`).
- **Exposición al host:** `PortBindings={}` (cero puertos publicados al host). Solo accesible vía DNS interno `iwagranja-audit-a01-db:5432` dentro de la red del laboratorio.
- **Estado actual de tablas:** `public_tables = 0` (verificado por consulta de solo lectura dentro del propio contenedor efímero).

### Ajuste 4 — Contenedores ejecutores aislados y red `--internal`
- Red dedicada `iwagranja-audit-a01-net` creada con **`internal: true`**, driver `bridge`. Confirmado mediante `ip route` dentro del contenedor `vitest-runner`: no existe `default gateway` ni ruta externa.
- Servicios definidos en `docker-compose.audit.yml`:
  - `db` (`iwagranja-audit-a01-db`): único servicio levantado actualmente.
  - `vitest-runner` (`iwagranja-audit-a01-runner`, perfil `vitest`): `node:22-alpine`, mounts `:ro` (`worktree`, `node_modules`, `launchers`), `tmpfs` en `/tmp`, sin Docker socket, sin `.env*` del repo principal.
  - `next-app` (`iwagranja-audit-a01-web`, perfil `e2e`) y `playwright` (`iwagranja-audit-a01-playwright`, perfil `e2e`): declarados en red `iwagranja-audit-a01-net` usando puerto interno `4399` (`http://next-app:4399`), bloqueados con comando placeholder hasta autorización explícita (`G6 = NO_APLICA_EN_ESTA_FASE`).

### Ajuste 5 — Guards anti-producción mediante lanzador externo (sin tocar el commit auditado)
Se implementaron fuera del árbol original en `/home/ubuntu/iwagranja-audit-lab-a01/launchers/`:
- `run-audit.sh` (`chmod 0750`): antes de lanzar el contenedor `vitest-runner`, verifica con `docker network inspect` y `docker inspect` que `Internal=true`, que `iwagranja-audit-a01-db` pertenece únicamente a `iwagranja-audit-a01-net` y que `PortBindings={}`.
- `audit-preload.mjs`: inyectado mediante `NODE_OPTIONS="--import /audit-launchers/audit-preload.mjs"` para ejecutarse antes de cualquier import de Vitest/tsx/Next.js.
- `audit-guard.mjs`: implementa `assertSafeAuditEnvironment()` (lista blanca estricta: host `iwagranja-audit-a01-db`, puerto `5432`, base `iwagranja_audit_lab`, usuario `audit_lab_user`, `IWAGRANJA_AUDIT_LAB=1`, rechazo explícito de `el_gallinero`, `el_gallinero_test`, `admin`, `127.0.0.1`, secretos externos vacíos) e `installAuditFetchGuard()` (rechazo fail-closed de peticiones salientes hacia dominios externos).

### Ajuste 6 — Verificación de aislamiento sin interactuar con producción
- **No** se realizó ningún intento de conexión ni consulta contra `127.0.0.1:5432` ni contra `el_gallinero`.
- El aislamiento se demostró mediante:
  1. Inspección de red Docker (`Internal=true`) y de `iwagranja-audit-a01-db` (`Networks=iwagranja-audit-a01-net`, `PortBindings={}`).
  2. Tabla de enrutamiento del kernel en `vitest-runner` (`ip route`: únicamente `172.23.0.0/16 dev eth0`, sin gateway).
  3. Prueba unitaria negativa en memoria (`audit-guard.mjs --self-test`): 7 casos de entorno + 3 casos `fetch` bloqueados (`www.datos.gov.co`, `api.open-meteo.com`, `api.telegram.org`) sin abrir sockets.

### Ajuste 7 — Corrección de `G6` para Playwright
- El gate **`G6`** en [a01-safe-gates.md](file:///home/ubuntu/negocio/data/app_gallinero/auditoria-biocorral/A01/a01-safe-gates.md) quedó formalmente establecido como **`NO_APLICA_EN_ESTA_FASE`** hasta que se autorice explícitamente Playwright. Nunca reutilizará `4327` ni `3001`.

### Ajuste 8 — Saneamiento documental preservando originales
- Copias originales preservadas con SHA-256 en `/home/ubuntu/iwagranja-audit-lab-a01/evidence/originals/`.
- `preflight_seguridad_auditoria.md` y `plan_auditoria_trazabilidad_flujo_b_v23.md` saneados: **0** cadenas de conexión PostgreSQL, **0** estados `CONFIRMADO_POR_PRUEBA` sin ejecución real, y Sección 4 expandida a **120 filas individuales (`AC-01`..`AC-120`)**.

### Ajuste 9 — Revisión transitiva de las 37 entradas en `a01-safe-suites.csv`
- Se trazaron los grafos completos de importaciones locales (`@/` y relativas) y el efecto de `tests/setup.ts`.
- **Hallazgo:** `tests/setup.ts` importa `@/lib/auth` → `src/db/index.ts`, por lo que **toda suite de Vitest** carga el pool PostgreSQL al arrancar y debe correr únicamente dentro de `vitest-runner`.
- **Reclasificación aplicada:** `tests/agent-capabilities.test.ts`, `tests/pricing-entitlements.test.ts` y `tests/sec-access-control.test.ts` se movieron de `BATERIA_1_PURA` a `BATERIA_1B_SIN_ESCRITURA_CON_IMPORT_DB` por importar transitivamente `src/db/index.ts` (y `telegram.ts` en `sec-access-control.test.ts`) desde el código bajo prueba.
- **Alcance exacto de `G8`:** las **37 entradas** clasificadas en `a01-safe-suites.csv` cubren las `32` suites citadas en el plan `v2.3`, `4` suites destructivas globales detectadas en preflight y `1` entrada E2E; **no** representan la totalidad de las `96` suites `*.test.ts` (`101` archivos en `tests/`) del repositorio. Cualquier suite externa a esas 37 requiere análisis transitivo previo antes de ejecutarse.

### Ajuste 10 — Configuraciones y evidencias externas y cero secretos
- Todas las configuraciones, credenciales efímeras, `deps/node_modules`, `worktree` y evidencias viven fuera del repositorio en `/home/ubuntu/iwagranja-audit-lab-a01/`.
- Escaneo de credenciales en `auditoria-biocorral/A01/` y `/home/ubuntu/iwagranja-audit-lab-a01/evidence/`: **0 secretos o URIs literales expuestos**.

---

## 3. Presupuesto de Disco Registrado

- Antes de instalar `deps/node_modules`: `/dev/sda1` `4.9G` disponibles (`98%` usado).
- Tamaño de `/home/ubuntu/iwagranja-audit-lab-a01/deps/node_modules`: `835M`.
- Después de preparar `deps/`, `worktree/` y levantar `iwagranja-audit-a01-db` (`postgres:16-alpine` con `tmpfs`): `/dev/sda1` mantiene **`4.1G` disponibles** (por encima del umbral mínimo de seguridad `2.5G`, sin afectar espacio en disco; se recomienda no descargar imágenes Docker adicionales de Playwright hasta evaluar el espacio disponible antes de E2E).
