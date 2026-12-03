# A01-SAFE — Gates de Seguridad del Laboratorio (`A01-SAFE-02`)

> **Compatibilidad de marca (2026-12-03):** BioCorral es el nombre editorial del producto; Iwagé sigue siendo el ecosistema matriz. Se conservan literales técnicos heredados (`IWAGRANJA_*`, `app_gallinero`, `el_gallinero*`, bases, caché, rutas y dominios como `gallinero.iwage.co` y `biocorral.iwage.co`). Este cambio documental no implica que DNS o servicios externos hayan migrado.

- **Estado de autorización global de pruebas:** **`NO-GO` MANTENIDO para Vitest, Playwright y Baterías 1–5** (`A02-INIT-DB` autorizado y completado en `iwagranja_audit_lab`; ejecución de pruebas sigue pendiente de nueva autorización explícita).
- **Actualizado UTC:** `2026-11-23T03:38:00Z`

---

## 1. Matriz Actualizada de Gates (`G1`–`G8`)

| Gate | Nombre | Evidencia verificada en `A01-SAFE-02` | Estado actual | Regla de vigencia |
|---|---|---|---|---|
| **G1** | **Integridad del árbol principal y respaldo externo** | `full_working_tree.patch` y `non_whitespace.patch` preservados en `/home/ubuntu/iwagranja-audit-lab-a01/evidence/diffs/`; originales en `evidence/originals/` con `SHA256SUMS.txt`. `git status --short` en `/home/ubuntu/negocio/data/app_gallinero` conserva intactos los 8 archivos locales. | **`PASS`** | Re-verificar antes de cada batería en `A02`. |
| **G2** | **Worktree aislado al SHA exacto** | `/home/ubuntu/iwagranja-audit-lab-a01/worktree` en `detached HEAD` `d6cbd80239da00f14147ac57be30f2d07e1677a3`, árbol limpio, sin `.env*` ni `node_modules` dentro, montado `:ro` en `vitest-runner`. `deps/node_modules` (`835M`) instalado sin symlink. | **`PASS`** | No montar worktree como `:rw` ni copiar `.env*` del repo principal. |
| **G3** | **PostgreSQL independiente y desechable** | Contenedor `iwagranja-audit-a01-db` (`postgres:16-alpine`, `tmpfs` `512m`) `healthy`; red `iwagranja-audit-a01-net` (`Internal=true`); `PortBindings={}`; consulta en laboratorio devolvió `iwagranja_audit_lab`, `audit_lab_user`, `public_tables = 0`. | **`PASS`** | Usar exclusivamente desde `vitest-runner` dentro de `iwagranja-audit-a01-net`. |
| **G4** | **Aislamiento y protecciones anti-producción (no intrusivo)** | Verificado **sin intentos de conexión contra producción**: `Internal=true`, `ip route` del runner sin gateway por defecto (`172.23.0.0/16 dev eth0`), `PortBindings={}` en DB, `audit-guard.mjs --check-env --self-test` rechazó en memoria 6 configuraciones inválidas (`el_gallinero`, `el_gallinero_test`, `127.0.0.1`, `admin`, flag `0`, token no vacío) y bloqueó `fetch` saliente. | **`PASS`** | Lanzador `run-audit.sh` re-valida red y puertos en cada invocación. |
| **G5** | **Bloqueo de servicios externos y cero secretos** | `.env.audit` (`0600`) con `TELEGRAM_BOT_TOKEN`, `SMTP_PASS`, `WOMPI_PRIVATE_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY` vacíos y `SMTP_LIVE_TEST=0`. Interceptor `installAuditFetchGuard()` validado contra `datos.gov.co`, `open-meteo.com`, `api.telegram.org`. Red Docker `Internal=true`. | **`PASS`** | Mantener `AUDIT_FETCH_ALLOWED_HOSTS=""` para Vitest. |
| **G6** | **Aislamiento de Playwright (Fase E2E)** | Servicios `next-app` (`PORT=4399`) y `playwright` declarados en perfil `e2e` en red `iwagranja-audit-a01-net` con comandos bloqueados hasta aprobación. Prohibidos puertos `4327` y `3001`. | **`NO_APLICA_EN_ESTA_FASE`** | No levantar ni descargar Playwright hasta autorización explícita posterior. |
| **G7** | **Saneamiento documental y de credenciales** | Versiones originales preservadas en `evidence/originals/`; `preflight_seguridad_auditoria.md` y `plan_auditoria_trazabilidad_flujo_b_v23.md` saneados (**0** cadenas de conexión PostgreSQL, **0** `CONFIRMADO_POR_PRUEBA` sin ejecución, **120** criterios `AC-01`..`AC-120` individualizados). | **`PASS`** | Mantener regla de cero credenciales/URIs en Markdown/CSV/logs. |
| **G8** | **Clasificación transitiva de las 37 suites seleccionadas (`a01-safe-suites.csv`)** | **Alcance exacto:** certifica únicamente la clasificación de las **37 entradas seleccionadas** (`32` del plan `v2.3` + `4` destructivas globales + `1` E2E), **no la totalidad de las `96` suites `*.test.ts` (`101` archivos) del repositorio**. Distribución: `11` `BATERIA_1_PURA`, `3` `BATERIA_1B_SIN_ESCRITURA_CON_IMPORT_DB`, `15` `BATERIA_2_DB_AISLADA`, `1` `BATERIA_3_CON_MOCK_RED`, `6` `BATERIA_4_DESTRUCTIVA_RETIRADA`, `1` `BATERIA_5_E2E_AISLADA`. | **`PASS`** | Cualquier suite adicional fuera de estas 37 requiere auditoría transitiva previa. Prohibido correr `BATERIA_4` sin reset `tmpfs`. |

---

## 2. Estado de Autorizaciones por Fase (`A02`)

1. **`A02-INIT-DB` (`tsx src/db/migrate-prod.ts` + `tsx src/db/seed-config.ts` vía `run-audit.sh`):** **COMPLETADA Y VERIFICADA** (ver [a02-init-db-reporte.md](file:///home/ubuntu/negocio/data/app_gallinero/auditoria-biocorral/A02/a02-init-db-reporte.md)).
2. **Autorización Fase Siguiente B (`A02-BATERIA-1`):** autorizar ejecución de las 11 suites de `BATERIA_1_PURA` (y opcionalmente las 3 suites de `BATERIA_1B_SIN_ESCRITURA_CON_IMPORT_DB`) dentro de `vitest-runner`. *(Sigue en `NO-GO` hasta nueva autorización).*
3. **Autorización Fase Siguiente C (`A02-BATERIA-2-Y-3`):** autorizar ejecución de las 15 suites de `BATERIA_2_DB_AISLADA` y `progressive-onboarding.test.ts` (`BATERIA_3_CON_MOCK_RED`, con interceptor `fetch` activo) contra `iwagranja_audit_lab`.
4. **Autorización Fase Siguiente D (`A02-BATERIA-4`, opcional):** ejecutar una a una las 6 suites destructivas con recreación limpia de `iwagranja-audit-a01-db`.
5. **Autorización Fase Siguiente E (`A02-E2E`, posterior):** habilitar `G6`, evaluar espacio en disco (`4.0G` actuales) y definir la estrategia de navegador/Playwright para ejecutar pruebas UI contra `next-app:4399`.
