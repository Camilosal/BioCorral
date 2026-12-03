# Recuperación Controlada y Continuación de Onboarding — `A02-RECOVER-B2B1`

> **Compatibilidad de marca (2026-12-03):** BioCorral es el nombre editorial del producto; Iwagé sigue siendo el ecosistema matriz. Se conservan literales técnicos heredados (`IWAGRANJA_*`, `app_gallinero`, `el_gallinero*`, bases, caché, rutas y dominios como `gallinero.iwage.co` y `biocorral.iwage.co`). Este cambio documental no implica que DNS o servicios externos hayan migrado.

- **Fecha / Hora UTC:** `2026-11-23T05:47:00Z`
- **SHA auditado:** `d6cbd80239da00f14147ac57be30f2d07e1677a3` (worktree [/home/ubuntu/iwagranja-audit-lab-a01/worktree](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree))
- **Ejecutor:** [/home/ubuntu/iwagranja-audit-lab-a01/launchers/run-audit.sh](file:///home/ubuntu/iwagranja-audit-lab-a01/launchers/run-audit.sh) (`vitest-runner` en red `Internal=true`)
- **Base conectada:** `iwagranja_audit_lab` (`audit_lab_user`)
- **Alcance ejecutado:** Preservación de evidencias de `A02-B2B1`, registro formal de `H-A07-08`, reconstrucción controlada exclusiva de `iwagranja-audit-a01-db` (`migrate-prod.ts` + `seed-config.ts`), captura de nuevo baseline y ejecución exclusiva de **`tests/onboarding-purposes-nudges-school.test.ts`**. No se re-ejecutó `tests/p1-kpis-habits-reconciliation.test.ts`, no se ejecutaron otras suites y no se modificó código fuente, esquema ni base productiva.

> [!NOTE]
> **Resumen Ejecutivo:**
> - **Fase 1 (Preservación + Manifiesto + `H-A07-08`):** Todos los artefactos de `A02-B2B1` verificados sin alteración (`SHA-256` intactos), manifiesto exacto de las `14` filas residuales guardado antes de reconstruir, y **`H-A07-08`** registrado formalmente separando limpieza defectuosa de tests vs. ausencia de integridad referencial en el esquema.
> - **Fase 2 (Reconstrucción controlada):** `iwagranja-audit-a01-db` recreado desde cero sobre `tmpfs` (`0` tablas iniciales), `23/23` migraciones aplicadas (`exit = 0`), `seed-config.ts` completado (`exit = 0`, paquete `2026.11-ICA-NTC1240`), `orphan_096ab515_check = 0`, nuevo baseline capturado (`DEFAULT_FARM_ID` con nuevo código `H495UM`, `catalogos = 247`, `schema_migrations = 23`).
> - **Fase 3 (`tests/onboarding-purposes-nudges-school.test.ts`):** **`5 / 5` tests aprobados** (`exit = 0`, `9.34 s` Vitest / `13.45 s` pared). Limpieza post-suite **100 % simétrica**: `COUNTS_DIFF = {}`, `MD5_DIFF = {}`, `FARMS_CHANGED = false`, `DEFAULT_FARM_ID` (`H495UM`) y `247` catálogos intactos.
> - **Fase 4 (Evaluación y Dictamen):** **`H-A05-01`..`H-A05-08`** actualizadas distinguiendo evidencia dinámica y brechas estáticas; **`H-A07-07`** y **`H-A07-08`** permanecen **ABIERTOS**. El laboratorio queda limpio y apto para continuar `B2` tras nueva autorización explícita.

---

## 1. Fase 1 — Preservación de Evidencias, Manifiesto de 14 Filas Residuales y Registro de `H-A07-08`

### 1.1 Preservación de `A02-B2B1`
- Los `9` archivos de evidencia en `/home/ubuntu/iwagranja-audit-lab-a01/evidence/a02-b2b1/` se conservaron sin modificación; sus huellas `SHA-256` se registraron antes de la reconstrucción en `00_a02_b2b1_sha256.txt` y se revalidaron con `sha256sum -c` al cierre (`9/9 OK`).

### 1.2 Manifiesto de las `14` filas residuales (`01_manifest_14_orphan_rows.json`)
Capturado directamente desde `iwagranja_audit_lab` inmediatamente antes de destruir el contenedor DB contaminado por `p1-kpis-habits-reconciliation.test.ts` (`orphaned_farm_id = 096ab515-c301-404d-ab73-e6e70e21971f`):

| # | Tabla | ID registro (`id`) | `farm_id` huérfano | Descriptor |
|---:|---|---|---|---|
| 1 | `app_settings` | `3e58981e-2426-48f3-b3c1-a452f1b4a4a2` | `096ab515-c301-404d-ab73-e6e70e21971f` | `telemetry.adoption_metrics` |
| 2 | `autoconsumo_logs` | `f290cb44-0afb-4970-9886-16f8d2beccee` | `096ab515-c301-404d-ab73-e6e70e21971f` | `huevo:12.00` |
| 3 | `budget_items` | `5d1631a2-9e8a-4d5a-8e43-1a1299e148b6` | `096ab515-c301-404d-ab73-e6e70e21971f` | `Control sanitario` |
| 4 | `budget_items` | `c4a847e7-b9b7-4d5a-9eb1-670173098647` | `096ab515-c301-404d-ab73-e6e70e21971f` | `01 Sanidad preventiva` |
| 5 | `budgets` | `f22d5d36-d897-43e7-a3ea-574e81f878cf` | `096ab515-c301-404d-ab73-e6e70e21971f` | `Presupuesto Solapado P1` |
| 6 | `egg_production` | `017abcf4-951a-40e8-a4eb-a2d774fc7e11` | `096ab515-c301-404d-ab73-e6e70e21971f` | `2026-11-23` |
| 7 | `egg_production` | `595d3796-1c42-46b1-a780-558c56d521b9` | `096ab515-c301-404d-ab73-e6e70e21971f` | `2026-11-23` |
| 8 | `egg_production_details` | `1968d254-3f03-4eec-bf30-779a8c38c0ed` | `096ab515-c301-404d-ab73-e6e70e21971f` | `AA:30` |
| 9 | `egg_production_details` | `274bf3b4-5b5c-41de-a88d-54160c65e6d4` | `096ab515-c301-404d-ab73-e6e70e21971f` | `AA:10` |
| 10 | `farm_locations` | `be59e444-601e-4d6f-b768-6d854052271c` | `096ab515-c301-404d-ab73-e6e70e21971f` | `Galpón Conciliación P1` |
| 11 | `feed_inventory` | `9f8dd98e-411d-4961-ac35-096ad33d4b0d` | `096ab515-c301-404d-ab73-e6e70e21971f` | `Suero Líquido P1` |
| 12 | `feed_inventory` | `a60011a2-effc-4486-8231-0f3a143d03de` | `096ab515-c301-404d-ab73-e6e70e21971f` | `Concentrado Bultos P1` |
| 13 | `transactions` | `1049ea24-8226-487f-a082-994255b994da` | `096ab515-c301-404d-ab73-e6e70e21971f` | `Vacuna CST-001 P1` |
| 14 | `users` | `2ed13975-e8bd-4e11-a9d1-77052f1ce016` | `096ab515-c301-404d-ab73-e6e70e21971f` | `p1_2ed13975` |

### 1.3 Registro Formal del Nuevo Hallazgo: **`H-A07-08` — Ciclo de vida e integridad referencial de tenants**
- **ID:** **`H-A07-08`** · **Prioridad:** **`P1` (Integridad de esquema / ciclo de vida multi-tenant)** · **Estado:** **`ABIERTO (CONFIRMADO EMPÍRICAMENTE EN LABORATORIO)`**.
- **Separación obligatoria de causas (sin mezclarlas):**
  1. **Causa 1 — Limpieza defectuosa en suites de prueba:** [p1-kpis-habits-reconciliation.test.ts](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/tests/p1-kpis-habits-reconciliation.test.ts#L73-L82) (`afterAll` L74) ejecuta únicamente `db.delete(farms).where(eq(farms.id, farmId))` asumiendo eliminación en cascada, sin borrar explícitamente las tablas hijas (`users`, `app_settings`, `farm_locations`, `egg_production`, `egg_production_details`, `autoconsumo_logs`, `budgets`, `budget_items`, `transactions`, `feed_inventory`). El mismo patrón defectuoso está presente estáticamente en [subscription-billing.test.ts](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/tests/subscription-billing.test.ts#L210-L211) (`L211`).
  2. **Causa 2 — Ausencia de integridad referencial en el esquema PostgreSQL/Drizzle:** En [src/db/schema.ts](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/db/schema.ts#L111-L116), `farmIdCol()` define `farm_id` con `.default(...).notNull()` pero **sin `.references(() => farms.id, { onDelete: "cascade" })`**. En PostgreSQL (`pg_constraint`), de las `71` tablas con `farm_id`, solo `5` tienen `FOREIGN KEY (farm_id) REFERENCES farms(id) ON DELETE CASCADE` (`billing_payments`, `export_tokens`, `farm_subscriptions`, `payroll_entries`, `staff_profiles`), mientras **`66` tablas operativas y de auth (`users`, `sessions`, `app_settings`, etc.) carecen de FK hacia `farms`**, permitiendo que cualquier `DELETE` sobre `farms` deje registros huérfanos silenciosos sin error de BD ni limpieza en cascada.
- **Restricción mantenida:** No se modificó `schema.ts`, migraciones ni hooks de limpieza en esta etapa.

---

## 2. Fase 2 — Reconstrucción Controlada de `iwagranja-audit-a01-db` y Nuevo Baseline

### 2.1 Revalidación de gates y alcance Docker (`00_prechecks_phase1.txt` / `02_db_recreate.txt`)
- **Gates `G1`–`G5`, `G7`, `G8`:** Todos **`PASS`**. Worktree limpio en SHA `d6cbd80239da00f14147ac57be30f2d07e1677a3`, repo principal con los mismos `8` archivos locales, `0` coincidencias `postgres(ql)?://` en `A01/` y `A02/`, `/dev/sda1` con `4.0G` disponibles.
- **Inspección previa del contenedor objetivo:** Proyecto Compose `iwagranja-audit-lab-a01`, servicio `db`, contenedor único `iwagranja-audit-a01-db`, red `iwagranja-audit-a01-net` (`Internal=true`), `Mounts=[]`, almacenamiento `tmpfs` `/var/lib/postgresql/data:rw,size=512m`, `PortBindings={}`.
- **Operación ejecutada (exclusivamente sobre `db` del laboratorio):**
  `docker compose -f /home/ubuntu/iwagranja-audit-lab-a01/docker-compose.audit.yml stop db && rm -f db && up -d --wait db` (sin comandos globales de limpieza Docker ni afectación a otros contenedores/volúmenes).
- **Verificación tras recrear:** `net_internal=true`, `db_ports={}`, `db_health=healthy`, `public_tables_before_migrate=0`.

### 2.2 Migraciones y Seed dentro del runner aislado
1. **`run-audit.sh tsx src/db/migrate-prod.ts` (`03_migrate_prod.log`):**
   - **Código de salida:** `0` (`0` variables cargadas desde `.env`/`.env.local`).
   - **Resultado:** `[db:migrate] Completado. Aplicadas: 23, Omitidas (sin cambios): 0.` (`0000_baseline.sql` a `0022_feed_species_alignment_backfill.sql`).
2. **`run-audit.sh tsx src/db/seed-config.ts` (`04_seed_config.log`):**
   - **Código de salida:** `0`.
   - **Resultado:** `Parámetros globales creados: 91`, `Parámetros por especie: 10`, `Plantillas de vacunación: 36`, `Estados de gallina: 8`, `Razas: 19`, `Catálogos maestros: 199`, `Estándares de peso: 171`, `Factores base de gallinaza: 6`, `Planes iniciales: 19 alimentos, 11 etapas, 15 programas`, `Paquete normativo ICA/NTC: 2026.11-ICA-NTC1240`.

### 2.3 Verificación de esquema, RLS, ausencia de huérfanos y Nuevo Baseline (`05_phase2_verify.txt`, `06_new_baseline.json`)
- **Esquema e integridad:** `75` tablas en `public`, `23` filas en `schema_migrations`, `108` FKs (`0` no validadas), rol `gallinero_tenant_role` (`rolsuper=f, rolbypassrls=f, rolcreatedb=f, rolcreaterole=f`), `66` tablas con `relrowsecurity=t & relforcerowsecurity=t` y `69` políticas (`9` tablas globales/auth sin RLS).
- **Nuevo seed:** `farms=1` (`00000000-0000-0000-0000-000000000001`, `slug=default`, `name=Granja Principal`, **`code=H495UM`** [código regenerado en esta reconstrucción], `plan_code=COMERCIAL_MEDIANO`), `farm_subscriptions=1`, `catalogos=247` (`27` categorías), `app_settings=92`, `feed_inventory=19`, `feed_programs=54`, `breed_weight_standards=171`, `vaccination_templates=36`, `manure_factors=6`.
- **Ausencia de la granja temporal previa:** `orphan_096ab515_check = 0` en `farms` y en las `10` tablas afectadas previamente.
- **Nuevo Baseline (`06_new_baseline.json`):** Conteos, hashes `md5` de contenido de las `75` tablas y estadísticas `pg_stat_database` (`xact_commit=1293, xact_rollback=0, tup_inserted=7273, tup_updated=979, tup_deleted=13`) capturados limpiamente.

---

## 3. Fase 3 — Ejecución de `tests/onboarding-purposes-nudges-school.test.ts` y Verificación de Limpieza

### 3.1 Revalidación previa de hooks y red (`07_suite_onboarding.log`)
- Confirmado dentro de `vitest-runner`: `audit_lab: '1'`, `fetch_allowed: ''`, `telegram_set: false`.
- Hooks verificados en [onboarding-purposes-nudges-school.test.ts](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/tests/onboarding-purposes-nudges-school.test.ts#L56-L88): crea `testFarmId` (`randomUUID`) y usuario `admin`; en `afterAll` borra explícitamente `app_settings` (dentro de `runWithFarmContext(testFarmId)` + `invalidateSettingsCache()`), `users` y `farms`. No se ejecutó `p1-kpis-habits-reconciliation.test.ts`.

### 3.2 Resultados individuales
- **Comando exacto:** `/home/ubuntu/iwagranja-audit-lab-a01/launchers/run-audit.sh vitest run tests/onboarding-purposes-nudges-school.test.ts --reporter=verbose`
- **Código de salida:** `0` · **Duración:** `9.34 s` Vitest (`13.45 s` pared) · **Totales:** `5 / 5` aprobados (`0` fallidos, `0` omitidos):
  1. `✓` *normaliza propósitos combinables, resuelve el modo de perfil y sanea la configuración progresiva* (`23 ms`)
  2. `✓` *persiste propósitos combinables y prioridad vía PATCH y GET /api/onboarding en el_gallinero_test* (`597 ms`) *(nota: ejecutado contra `iwagranja_audit_lab`, el string `"el_gallinero_test"` es solo texto literal histórico del título del test)*
  3. `✓` *audita los 17 grupos / 69 nudges, preserva secuencia base 0->1 y prioriza según propósito y especie* (`36 ms`)
  4. `✓` *evita doble conteo de autoconsumo, adapta hábitos por especie/propósito y adjunta puente a Escuela en MicroInsights* (`47 ms`)
  5. `✓` *mantiene el contrato desacoplado de la Escuela (8 rutas x plantilla de 10 bloques) separado de /guia sin enlaces rotos* (`13 ms`)

### 3.3 Limpieza e integridad posterior (`08_db_after_onboarding.json` vs `06_new_baseline.json`)

| Tabla afectada | Antes | Después | `INSERT` | `UPDATE` | `DELETE` | Residuo final | Cambio `md5` |
|---|---:|---:|---:|---:|---:|---:|---|
| `farms` | 1 | 1 | 1 | 0 | 1 | **0** (`testFarmId` eliminado) | No |
| `users` | 0 | 0 | 1 | 0 | 1 | **0** (`purp_admin_*` eliminado) | No |
| `app_settings` | 92 | 92 | 2 | 4 | 2 | **0** (`progressive_config` + `activation_history` eliminados) | No |
| Resto de `72` tablas | — | — | 0 | 0 | 0 | **0** | No |

- **Comparación total contra el nuevo baseline (`09_diff_after_onboarding.json`):** **`COUNTS_DIFF = {}` (`0` de `75` tablas)**, **`MD5_DIFF = {}` (`0` de `75` tablas)**, **`FARMS_CHANGED = false`**, `DB_DML_DIFF`: `xact_commit=+244, xact_rollback=0, tup_inserted=+4, tup_updated=+4, tup_deleted=+4`.
- **`DEFAULT_FARM_ID` (`H495UM`) y los `247` catálogos iniciales permanecen 100 % intactos.** Al cierre (`10_post_verification.txt`), red `Internal=true`, `PortBindings={}`, DB `healthy`, worktree y repositorio principal sin alteraciones, `/dev/sda1` con `4.0G` disponibles.

---

## 4. Fase 4 — Evaluación Actualizada de Hipótesis (`H-A05-01` a `H-A05-08`, `H-A07-07`, `H-A07-08`)

> [!IMPORTANT]
> Todos los tests de `onboarding-purposes-nudges-school.test.ts` pasaron (`5/5`), pero **ninguna hipótesis `H-A05-01`..`H-A05-08` queda cerrada** porque la suite solo prueba un subconjunto unitario y dos llamadas `PATCH`/`GET` bajo `getSessionUser` mockeado como `admin`, dejando fuera alcance multi-usuario, RBAC, consentimiento auditable, wizard M1–M3 y `offline_ready`.

### 4.1 Propósitos, permisos y consentimiento (`H-A05-01` a `H-A05-03`)

| Hipótesis | Aprobado por prueba ejecutada | Observaciones estáticas y brechas NO cubiertas | Estado |
|---|---|---|---|
| **`H-A05-01`** Propósitos por alcance | Tests 1 y 2 verificaron normalización (`6` propósitos válidos), `resolvePurposeProfileMode`, fallback de `primaryPurpose` al removerse de `purposes`, y persistencia en BD vía `PATCH` y `GET /api/onboarding`. | **Almacenamiento por granja, no personal:** `purposes`, `primaryPurpose`, `projectPurposes` y `acceptedSharedPurposes` viven dentro del JSON único por `farm_id` en `app_settings` (`PROGRESSIVE_CONFIG_SETTING_KEY`, [onboarding-server.ts:292](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/lib/onboarding-server.ts#L292)). Dos usuarios en la misma granja se sobrescriben el objetivo mutuo; no existe scoping por `userId` ni tabla independiente. *(Nota: además `GET /api/onboarding` escribe en `app_settings` en la primera lectura si falta config o hay triggers activos).* | **`PARCIAL / DEFECTO DE ALCANCE`** |
| **`H-A05-02`** Permisos para editar propósitos | Test 2 invocó `PATCH /api/onboarding` con éxito usando `vi.mocked(getSessionUser)` como **`role: "admin"`** (`L126`). | **Sin pruebas de roles ni sesión real:** No prueba `propietario`, `operario`, `encargado`, `veterinario` ni `directivo`, ni lectura real de cookie `galli_session`. Estáticamente, [PATCH /api/onboarding:43](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/app/api/onboarding/route.ts#L43) exige `requirePermission("settings:manage")`: un operario no puede declarar objetivos propios sin permisos administrativos de configuración global de granja. | **`ABIERTO / RESTRICCIÓN EN CODE`** |
| **`H-A05-03`** Objetivos institucionales y consentimiento (`AC-114`–`AC-116`) | Test 1 y Test 2 verificaron sanitización y guardado de `projectPurposes` y `acceptedSharedPurposes` como listas filtradas contra `VALID_FARM_PURPOSES`. | **Sin versionado ni consentimiento auditable:** [onboarding.ts:137-138](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/lib/onboarding.ts#L137-L138) modela ambos campos como arrays planos `FarmPurposeKey[]`. No hay registro por usuario beneficiario, actor que propone, versión del acuerdo, timestamp de aceptación, rechazo explícito ni flujo de revocación auditable. | **`PARCIAL / INSUFICIENTE PARA AGREGADORES`** |

### 4.2 Preparación offline, misiones del wizard y metas (`H-A05-04`, `H-A05-05`, `H-A05-07`, `H-A05-08`)

| Hipótesis | Aprobado por prueba ejecutada | Limitaciones de la prueba y observaciones estáticas | Estado |
|---|---|---|---|
| **`H-A05-04`** Preparación antes del wizard (`AC-26`–`28`, `89`) | **Ninguno** en esta suite. | **Limitación total:** No prueba PWA instalada, Service Worker, caché lista ni IndexedDB bloqueado. En [OnboardingWizardModal.tsx](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/components/OnboardingWizardModal.tsx) y `inicio/page.tsx:466-467`, el wizard se habilita según `!onboardingCompleted && !wizardDismissed` sin compuerta `offline_ready` previa verificada; `handleQuickDescribe` (`L377`) hace `fetch("/api/onboarding/sugerir")` directo sin `apiFetch`. | **`NO CUBIERTO / ABIERTO`** |
| **`H-A05-05`** Tres misiones con valor incremental (`AC-99`) | **Ninguno** en esta suite (`POST /api/onboarding` no fue ejecutado; solo `PATCH`/`GET`). | **Limitación total:** No ejerce el flujo M1 (`1. Predio y Escala`) → M2 (`2. Animales Hoy`) → M3 (`3. Bodega y Listo`) de [OnboardingWizardModal.tsx:856-861](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/components/OnboardingWizardModal.tsx#L856-L861), ni abandono/recarga de borrador `localStorage`, ni encolado `HTTP 202`, ni recuperación tras reconexión. | **`NO CUBIERTO / ABIERTO`** |
| **`H-A05-07`** Objetivo, meta y evidencia (`AC-102`, `117`–`119`) | **Ninguno.** | No existe en `ProgressiveConfig` ni en BD ningún modelo de metas cuantificables asociadas al propósito ni comparación intención → meta → evidencia operativa. | **`AUSENTE / ABIERTO`** |
| **`H-A05-08`** Primera utilidad y apropiación autónoma (`AC-40`, `118`–`120`) | En `onboarding-purposes-nudges-school` no se prueba `kpis-adopcion` ni persistencia operativa. *(En `A02-B2B1`, Suite 1 solo validó `firstValueAchieved` por evento de telemetría `POST capture`, sin registro productivo real en BD).* | No verifica primera operación real confirmada en BD, ni repetición autónoma sin ayuda, ni separación entre borrador/cola offline y confirmación en servidor. Además [OnboardingWizardModal.tsx:779](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/components/OnboardingWizardModal.tsx#L779) promete *"actualizará tu bodega y tu utilidad neta del día"*. | **`ABIERTO`** |

### 4.3 Nudges, MicroInsights, Escuela y aserciones económicas cuestionables (`H-A05-06`, `H-A06-04`, `H-A04-01`, `H-A04-09`)

1. **`H-A05-06` — Personalización real de nudges y MicroInsight (`Estado: PARCIAL`):**
   - *Aprobado por prueba ejecutada (Tests 3 y 4):*
     - Los `17` grupos (`69` nudges) tienen `purposes`, `appGuideSlug` válido en `guide-data.ts` y `schoolRouteId` válido en `SCHOOL_CURRICULUM_ROUTES`.
     - Sin contexto ni historial, `pickAdaptiveNudge` conserva la rotación `0 -> 1` (`rotacion_base`); con `purposes: ["ingresos"]`, devuelve `reasonCode: "objetivo_declarado"`; con `activeSpecies: ["cuy"]`, penaliza huevos (`utilityScore < 0`) y excluye `ani-3`/`ani-4` (`especie_etapa`).
     - En `MicroInsight`: `resolveEssentialHabitSteps` excluye `"huevos"` para `["cuy", "conejo"]` y excluye `"finanzas"` para perfil 100 % `"hogar"`; `buildEggMicroInsight` evita doble conteo (`120 - 6 - 10 = 104 = 24 hogar + 80 comercial`); `adaptMicroInsightForPurpose` ajusta `purposeMode` (`"mixto"`), `habit.essentialTotal` (`2`) y `nextAction.mode` (`"venta"` para `cuy + ingresos`, `"alimentacion"` para `gallina + hogar`), e infiere las `8` familias desde `id`.
   - *Limitaciones y defectos estáticos no cubiertos:*
     - **Aislamiento de historial/cursor en `pickAdaptiveNudge`:** En [behavioral-nudges.ts:1016,1041](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/lib/behavioral-nudges.ts#L1016), `pickAdaptiveNudge` **no acepta `farmId`** en `options`, lee `getNudgeFeedbackMap(storage)` sin `farmId` (dependiendo de caché cliente global) y guarda el cursor `CURSOR_PREFIX + pageKey` sin `farmId`. Lo mismo ocurre en `recordDailyHabitStep` dentro de `build*MicroInsight` (`micro-insights.ts:379,583,724,836...`).
     - **Rama muerta en puente de Escuela:** En [resolveSchoolLearningBridge:484-489](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/lib/school-curriculum.ts#L484-L489), el ajuste especial para `purpose === "hogar" && insightFamily === "mortalidad"` asigna `"sanidad_bioseguridad"`, que es idéntico al valor por defecto de `FAMILY_TO_ROUTE.mortalidad` (`no-op`). Para las `8` familias de eventos operativos, el `purpose` no altera la ruta curricular devuelta ni el `targetHref`.
     - **Alcance de prueba:** El test 3 no demuestra que ante el **mismo estado productivo real de una granja** (stock, bajas, huevos pendientes), cambiar de `"hogar"` a `"ingresos"` produzca recomendaciones accionables distintas más allá de reordenar el grupo de nudges u ocultar el paso diario `"finanzas"`.

2. **Promesas y enlaces de Escuela con módulo desactivado (`H-A06-04` — `Estado: PARCIAL / RIESGO DE EXPECTATIVA EN UI`):**
   - *Aprobado por Test 5:* Confirmó `SCHOOL_MODULE_MOUNTED === false`, `SCHOOL_BASE_ROUTE === "/escuela"`, `8` rutas curriculares y `8` microlecciones válidas con `10` bloques no vacíos y `appGuideSlug` existente en `/guia`; `resolveSchoolLearningBridge` nunca apunta a `/escuela/...` (`targetHref` cae a `/analisis/normas` o `/guia/...`).
   - *Observaciones estáticas críticas:*
     - En [school-curriculum.ts:505-507](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/lib/school-curriculum.ts#L505-L507), **`4` de las `8` microlecciones** (`manejo_bienestar`, `sanidad_bioseguridad`, `produccion_calidad`, `gestion_economica`) poseen `normCode`, por lo que `targetHref` resuelve indistintamente a **`"/analisis/normas"`** (página normativa general), ignorando la lección y la guía práctica aunque la `MicroInsightCard` muestra el título de la microlección específica (las otras `4` caen a `/guia/[slug]`).
     - En [MicroInsightCard.tsx:298-316](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/components/MicroInsightCard.tsx#L298-L316), la tarjeta despliega el encabezado *"Microlección Escuela (contrato preparado): [título]"*, su pregunta de campo y un enlace *"Ver referencia y práctica"* hacia `targetHref` (`/analisis/normas`), lo que puede inducir al usuario a esperar una lección paso a paso donde solo encuentra referencias normativas.
     - Además `7` de `8` microlecciones conservan `reviewedBy: "Pendiente validación ..."`.

3. **Aserciones existentes en `onboarding-purposes-nudges-school.test.ts` que validan etiquetas económicas inadecuadas:**
   - **Línea `268` (`H-A04-01`):** `expect(insight.metrics[3]?.label).toBe("Utilidad Neta Hoy")` **aprueba explícitamente la etiqueta `"Utilidad Neta Hoy"`** en `buildEggMicroInsight` para un cálculo parcial (`120` huevos con `24` al hogar, descontando solo `todayFeedCostCOP = 42000` sobre el valor bruto total de los `104` huevos útiles `$62.400`, dando `+$20.400` cuando el valor comercializable neto de hogar es `$48.000` y el margen parcial sobre alimento comercial es `$6.000` — discrepancia idéntica a la hallada en Suite 1). Además [OnboardingWizardModal.tsx:779](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/components/OnboardingWizardModal.tsx#L779) repite `"tu utilidad neta del día"`.
   - **Línea `329` (`H-A04-09`):** `expect(calculatedInsight.valueKind).toBe("calculated")` **aprueba que `buildEggMicroInsight` sin costo de alimento marque `valueKind: "calculated"`**, pese a que su valoración económica usa `unitPrice` de referencia y no una venta efectiva (en contradicción con `KPI_CONTRACT_DICTIONARY.egg_saleable_value_cop`), y [MicroInsightCard.tsx](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/components/MicroInsightCard.tsx) nunca renderiza `valueKind` ni `economicContract`.

### 4.4 Estado de Hallazgos de Seguridad y Esquema
- **`H-A07-07` (`P0` — RLS sin contexto tenant y bypass de pool):** **`ABIERTO`**. Esta prueba usa `vi.mocked(getSessionUser)` (`admin`) y ejecuta `beforeAll`/`afterAll` fuera de `runWithFarmContext`; no valida RLS ni RBAC.
- **`H-A07-08` (`P1` — Ciclo de vida e integridad referencial de tenants):** **`ABIERTO`** (causas A y B documentadas en Sección 1.3; esquema y tests sin modificar).

---

## 5. Dictamen de Continuación y Próxima Autorización Solicitada

- **Dictamen:** **`RECUPERACION_Y_ONBOARDING_COMPLETADOS_CON_LIMPIEZA_VERIFICADA`**. El laboratorio `iwagranja_audit_lab` se encuentra reconstruido, verificado y bit-a-bit idéntico al nuevo baseline (`06_new_baseline.json`).
- **Estado:** **Detenido tras `tests/onboarding-purposes-nudges-school.test.ts`** en espera de nueva autorización explícita.

### Siguiente autorización sugerida (`A02-B2B2`)
1. **Candidata limpia sin `DEFAULT_FARM_ID` ni fuga `afterAll`:**
   - **`tests/batch-qr-sheet.test.ts`** *(crea `farmA`/`farmB` propias y elimina explícitamente `hens`, `farmAssets`, `broilerBatches`, `farmLocations` y `farms` en `afterEach`)*.
2. **Mantener separadas en subbaterías controladas posteriores (con reset `tmpfs` o verificación dedicada):**
   - `tests/subscription-billing.test.ts` *(por el patrón `db.delete(farms)` en `afterAll` cubierto por `H-A07-08`)*.
   - Bloque `DEFAULT_FARM_ID` (`p0-offline-domain-autoconsumo`, `offline-batch-extended`, `soberania`, `contacts`, `offline-and-quick-capture`, `agent-delegation`, `tenant-starter-feeding`).
   - Bloque `Esquema / runPendingMigrations(pool)` (`db-migrations-runner`, `standard-feed-catalog-validation`).

---

- **Evidencias guardadas en [/home/ubuntu/iwagranja-audit-lab-a01/evidence/a02-recover-b2b1/](file:///home/ubuntu/iwagranja-audit-lab-a01/evidence/a02-recover-b2b1/):**
  `00_a02_b2b1_sha256.txt`, `00_prechecks_phase1.txt`, `01_manifest_14_orphan_rows.json`, `02_db_recreate.txt`, `03_migrate_prod.log`, `04_seed_config.log`, `05_phase2_verify.txt`, `06_new_baseline.json`, `07_suite_onboarding.log`, `08_db_after_onboarding.json`, `09_diff_after_onboarding.json`, `10_post_verification.txt`, `a02-recover-b2b1-resultados.md`.
