# Informe de Inicialización Controlada del Laboratorio — `A02-INIT-DB`

> **Compatibilidad de marca (2026-12-03):** BioCorral es el nombre editorial del producto; Iwagé sigue siendo el ecosistema matriz. Se conservan literales técnicos heredados (`IWAGRANJA_*`, `app_gallinero`, `el_gallinero*`, bases, caché, rutas y dominios como `gallinero.iwage.co` y `biocorral.iwage.co`). Este cambio documental no implica que DNS o servicios externos hayan migrado.

- **Fecha / Hora UTC:** `2026-11-23T03:38:00Z`
- **SHA auditado:** `d6cbd80239da00f14147ac57be30f2d07e1677a3`
- **Alcance ejecutado:** Exclusivamente `tsx src/db/migrate-prod.ts` y `tsx src/db/seed-config.ts` mediante `/home/ubuntu/iwagranja-audit-lab-a01/launchers/run-audit.sh` contra `iwagranja_audit_lab`.
- **Estado posterior:** Detenido antes de ejecutar Vitest, Playwright o baterías `1–5`. **Se mantiene `NO-GO` hasta nueva autorización.**

> [!NOTE]
> **Dictamen de Preparación para Batería 1:** **`APTO_PARA_AUTORIZACION_BATERIA_1`**
> Todas las comprobaciones previas (7/7), las 23 migraciones (`0000`–`0022`), el seed de configuración base (`seed-config.ts`) y las verificaciones posteriores de esquema, RLS e integridad referencial pasaron en **`PASS`**, observando además dos hallazgos técnicos relevantes en `RLS` y columna `farms.code` que quedan documentados en la Sección 5.

---

## 1. Verificaciones Previas Obligatorias (`00_prechecks.txt`)

| # | Comprobación | Resultado observado | Estado |
|---|---|---|---|
| **1** | **Worktree limpio en SHA exacto** | `HEAD = d6cbd80239da00f14147ac57be30f2d07e1677a3`, `status --short` vacío (`0` cambios). | **`PASS`** |
| **2** | **Repo principal intacto y respaldos** | Exactamente los mismos `8` archivos locales modificados (`M`); existen `full_working_tree.patch` y `evidence/originals/SHA256SUMS.txt`. | **`PASS`** |
| **3** | **Aislamiento de `iwagranja-audit-a01-db`** | Red única `iwagranja-audit-a01-net` (`Internal=true`), `PortBindings={}`, estado `healthy`. | **`PASS`** |
| **4** | **Ejecutor sin gateway ni `docker.sock`** | `ip route`: `172.23.0.0/16 dev eth0 scope link`; `/proc/mounts`: `/workspace`, `/node_modules`, `/audit-launchers` en `ro`; sin `docker.sock` ni `.env*`. | **`PASS`** |
| **5** | **Guard de entorno (`audit-guard.mjs`)** | `CHECK_ENV_PASS` validó `iwagranja-audit-a01-db:5432/iwagranja_audit_lab`, usuario `audit_lab_user`, `mode=test`, secretos externos vacíos. | **`PASS`** |
| **6** | **Base vacía antes de inicializar** | `information_schema.tables` (`public`) devolvió `0` tablas antes de correr migraciones. | **`PASS`** |
| **7** | **Lanzador exclusivo del laboratorio** | `/home/ubuntu/iwagranja-audit-lab-a01/launchers/run-audit.sh` con permisos `0o750` y verificaciones de red/puertos activas. | **`PASS`** |

---

## 2. Comandos Autorizados Ejecutados y Resultados

### 2.1 Migraciones (`01_migrate_prod.log`)
```bash
/home/ubuntu/iwagranja-audit-lab-a01/launchers/run-audit.sh tsx src/db/migrate-prod.ts
```
- **Código de salida:** `0`
- **Comportamiento de `.env*`:** `[dotenv@17.3.1] injecting env (0) from .env.local` e `injecting env (0) from .env` (cero variables productivas cargadas; solo las del entorno aislado).
- **Resultado reportado:** `[db:migrate] Completado. Aplicadas: 23, Omitidas (sin cambios): 0.`

### 2.2 Configuración y Catálogos Base (`02_seed_config.log`)
```bash
/home/ubuntu/iwagranja-audit-lab-a01/launchers/run-audit.sh tsx src/db/seed-config.ts
```
- **Código de salida:** `0`
- **Resultado reportado:**
  - Parámetros globales creados: `91`
  - Parámetros por especie agregados: `10` (`category = params_especie` en `catalogos`)
  - Plantillas de vacunación creadas: `36`
  - Estados de gallina agregados: `8`
  - Razas agregadas: `19` (`asociadas: 0`)
  - Catálogos maestros agregados: `199`
  - Estándares de peso agregados: `171`
  - Factores base de gallinaza agregados: `6`
  - Planes iniciales de alimentación: `19` alimentos, `11` etapas, `15` programas *(nota: en `feed_programs` se registran 54 filas totales tras los cruces de etapas/alimentos de los planes; ver Sección 3.5)*
  - Contactos migrados desde catálogos: `0`
  - Paquete normativo ICA/NTC: `2026.11-ICA-NTC1240`

---

## 3. Verificación Posterior de Solo Lectura (`03_post_readonly_checks.txt`)

| # | Aspecto verificado | Evidencia observada en `iwagranja_audit_lab` | Estado |
|---|---|---|---|
| **3.1** | **Base y usuario efectivos** | `current_database = iwagranja_audit_lab`, `current_user = audit_lab_user`, `PostgreSQL 16.16 on aarch64-unknown-linux-musl`. | **`PASS`** |
| **3.2** | **Migraciones registradas vs `drizzle/*.sql`** | `23` archivos en `worktree/drizzle/*.sql` (`0000` a `0022`) = `23` filas en `schema_migrations`. `MISSING = []`, `EXTRA = []`. Todas con checksum SHA-256 registrado. | **`PASS`** |
| **3.3** | **Tablas, claves y restricciones** | `75` tablas en `public` (`74` de dominio + `schema_migrations`), `75 PRIMARY KEY`, `108 FOREIGN KEY` (`0 unvalidated`), `6 UNIQUE` (`0 unvalidated`), `40 CHECK` (`0 unvalidated`). Columnas de `0021` verificadas en `feed_inventory` (`allowed_species jsonb`, `image_url text`, `description text`, `regional_names jsonb`, `standard_catalog_id varchar`). | **`PASS`** |
| **3.4** | **Rol tenant y configuración RLS** | `gallinero_tenant_role` existe con `rolsuper=f, rolbypassrls=f, rolcreatedb=f, rolcreaterole=f`. `66` tablas tienen `relrowsecurity=t` y `relforcerowsecurity=t` con `69` políticas en `pg_policies`. Las `9` tablas sin RLS (`billing_payments`, `breed_weight_standards`, `export_tokens`, `farm_subscriptions`, `farms`, `schema_migrations`, `sessions`, `users`, `vaccination_templates`) coinciden con la excepción de login/tokens/catálogos globales/superadmin documentada en `0001`. | **`PASS`** *(ver hallazgo 5.1)* |
| **3.5** | **Granja base y catálogos sembrados** | `farms`: `1` fila (`id = 00000000-0000-0000-0000-000000000001`, `slug = default`, `name = Granja Principal`, `code = JBTK37`, `plan_code = COMERCIAL_MEDIANO`). `farm_subscriptions`: `1` fila (`COMERCIAL_MEDIANO`, `active`). Conteos: `app_settings=92`, `breed_weight_standards=171`, `catalogos=247` (`27` categorías), `vaccination_templates=36`, `feed_inventory=19`, `feed_programs=54`, `manure_factors=6`. | **`PASS`** |
| **3.6** | **Integridad referencial (`FK` y huérfanos)** | `108/108` FKs convalidadas (`unvalidated = 0`). Conteo de filas huérfanas = `0` en `app_settings`, `catalogos`, `feed_inventory`, `feed_programs` (tanto `farm_id`, `feed_id` y `stage_catalogo_id`), `farm_subscriptions` y `manure_factors`. | **`PASS`** |
| **3.7** | **Aislamiento externo, contenedor y disco** | Repo principal mantiene exactamente los 8 archivos modificados; worktree limpio (`status --short` vacío); `iwagranja-audit-a01-db` `healthy` sin puertos al host; `pg_stat_activity` de `iwagranja_audit_lab = 1`; disco `/dev/sda1` con `4.0G` disponibles (`98%` usado). | **`PASS`** |

### Detalle completo de las 23 migraciones verificadas (`0000`–`0022`)
1. `drizzle/0000_baseline.sql` (`6a82da31d69c`)
2. `drizzle/0001_roles_constraints_and_rls.sql` (`81d12bb1fae6`)
3. `drizzle/0002_personal_impuestos_insumos.sql` (`2983393ac003`)
4. `drizzle/0003_staff_document_unique.sql` (`ce3fd8cd2157`)
5. `drizzle/0004_payroll_master_snapshots.sql` (`6645fdceaedf`)
6. `drizzle/0005_species_valuation_prices.sql` (`900b9d95d863`)
7. `drizzle/0006_external_source_observations.sql` (`80ee2011ff9f`)
8. `drizzle/0007_ai_actions_origin.sql` (`dbfb0c0dff11`)
9. `drizzle/0008_agent_briefings.sql` (`bbb51b0e9955`)
10. `drizzle/0009_telegram_chats.sql` (`ab0e6c821f7d`)
11. `drizzle/0010_ai_actions_chat_id.sql` (`30e526ef5f1f`)
12. `drizzle/0011_ai_actions_token_id.sql` (`6ae7958a89a5`)
13. `drizzle/0012_default_user_role_operario.sql` (`5089e8799d96`)
14. `drizzle/0013_gina_usage_events.sql` (`96b453be54db`)
15. `drizzle/0014_billing_provider_tx_unique.sql` (`e636d5d9189d`)
16. `drizzle/0015_farm_subscription_events.sql` (`de59511513ab`)
17. `drizzle/0016_feed_standard_catalog.sql` (`04a28f8a0e2e`)
18. `drizzle/0017_expense_standard_catalog.sql` (`597aae3c6456`)
19. `drizzle/0018_catalog_enums_alignment.sql` (`9ef5565fb5fc`)
20. `drizzle/0019_capex_standard_catalog.sql` (`1c49d5742f8d`)
21. `drizzle/0020_farm_short_code_and_scoped_users.sql` (`036baa747aa7`)
22. `drizzle/0021_feed_species_image_description.sql` (`e652891f063d`)
23. `drizzle/0022_feed_species_alignment_backfill.sql` (`e923b5074531`)

---

## 4. Actualización Documental Ejecutada (`A01`)

1. [a01-safe-worktree.md](file:///home/ubuntu/negocio/data/app_gallinero/auditoria-biocorral/A01/a01-safe-worktree.md): versión previa archivada en `/home/ubuntu/iwagranja-audit-lab-a01/evidence/originals/a01-safe-worktree.orig.md` (SHA-256 en `SHA256SUMS.txt`) y sustituida reflejando la configuración real (`/home/ubuntu/iwagranja-audit-lab-a01/worktree`, `deps/node_modules` sin symlink en `/node_modules:ro`), marcando como **OBSOLETA** la propuesta anterior en `/tmp` con symlink.
2. [a01-safe-gates.md](file:///home/ubuntu/negocio/data/app_gallinero/auditoria-biocorral/A01/a01-safe-gates.md) y [a01-safe-plan.md](file:///home/ubuntu/negocio/data/app_gallinero/auditoria-biocorral/A01/a01-safe-plan.md): aclarado explícitamente que **`G8` certifica únicamente la clasificación de las 37 suites seleccionadas** en `a01-safe-suites.csv` y **no** la totalidad de las `96` suites `*.test.ts` (`101` archivos) existentes en `tests/`.

---

## 5. Incidencias y Riesgos Observados Durante la Verificación

1. **Comportamiento de RLS ante ausencia de `app.current_farm_id` (Hallazgo de diseño relevante para `H-A07-04`):**
   - Al probar bajo `SET LOCAL ROLE gallinero_tenant_role` con `app.current_farm_id = '11111111-1111-1111-1111-111111111111'` (otra granja), RLS filtró correctamente devolviendo `0` filas en `app_settings`, `feed_inventory`, `feed_programs` y `manure_factors` (y `247` catálogos base compartidos en `catalogos`).
   - **Sin embargo**, al probar bajo `SET LOCAL ROLE gallinero_tenant_role` **sin configurar `app.current_farm_id`**, devolvió `app_settings = 92` y `feed_inventory = 19` (`DEFAULT_FARM_ID`). Causa confirmada en `drizzle/0001_roles_constraints_and_rls.sql:130`: `rls_expr` utiliza `COALESCE(NULLIF(current_setting('app.current_farm_id', true), '')::uuid, '00000000-0000-0000-0000-000000000001'::uuid)` en lugar de fallar cerrado (`0` filas). Esto significa que, si alguna ruta de API olvidara envolver la consulta con `runWithFarmContext()`, PostgreSQL no rechazaría ni ocultaría las filas de la granja por defecto, sino que las expondría como fallback. Queda registrado para verificación detallada en `BATERIA_2` / `H-A07-04`.
2. **Nombre de columna en tabla `farms` (`code` vs `short_code`):**
   - La migración `0020_farm_short_code_and_scoped_users.sql` y el esquema físico en PostgreSQL nombran la columna del código corto Mod-31 como **`farms.code`** (`character varying NOT NULL`, valor sembrado `JBTK37`), no `short_code`. Al auditar consultas SQL directas o reportes usar `farms.code`.
3. **Diferencia aparente en conteo de `seed-config.ts` (`app_settings` `91` vs `92`, `feed_programs` `15` vs `54`):**
   - `seed-config.ts` reportó `91` parámetros globales creados (`DEFAULT_SETTINGS`) más `1` clave adicional `normative_pack_version` (`92` filas en `app_settings`), e informó `15` planes lógicos agrupados por archivo/especie que materializan `54` filas de reglas en `feed_programs` y `19` alimentos en `feed_inventory` (con `catalogos = 247` repartidos en `27` categorías). No constituye error de integridad.
4. **Espacio en disco (`/dev/sda1`):**
   - Se mantiene estable en `4.0G` disponibles (`98%` usado). No ejecutar descargas pesadas (Playwright) sin revisar espacio antes de la fase E2E.

---

## 6. Evidencias Externas Guardadas (Sin Secretos)

Todas en `/home/ubuntu/iwagranja-audit-lab-a01/evidence/a02-init-db/`:
- `00_prechecks.txt` — Resultado de las 7 comprobaciones previas.
- `01_migrate_prod.log` — Salida completa de `tsx src/db/migrate-prod.ts` (`exit 0`, 23 migraciones).
- `02_seed_config.log` — Salida completa de `tsx src/db/seed-config.ts` (`exit 0`).
- `03_post_readonly_checks.txt` — Consultas SQL de solo lectura (esquema, migraciones, restricciones, RLS, granja base, catálogos, FKs, disco).

---

## 7. Dictamen Final y Solicitud de Autorización

- **Dictamen para Batería 1:** **`APTO_PARA_AUTORIZACION_BATERIA_1`**
- **Estado actual:** **`NO-GO` vigente** respecto a ejecución de suites de prueba hasta recibir tu autorización explícita.

### Próxima autorización solicitada
¿Autorizas ejecutar **`A02-BATERIA-1`** mediante `/home/ubuntu/iwagranja-audit-lab-a01/launchers/run-audit.sh vitest run` para las **`11` suites de `BATERIA_1_PURA`** *(y opcionalmente las **`3` suites de `BATERIA_1B_SIN_ESCRITURA_CON_IMPORT_DB`**)* descritas en [a01-safe-suites.csv](file:///home/ubuntu/negocio/data/app_gallinero/auditoria-biocorral/A01/a01-safe-suites.csv)?
