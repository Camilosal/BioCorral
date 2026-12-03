# Resultados de Ejecución Controlada — `A02-B2B1` (Auditoría de KPI, Objetivos y Onboarding)

> **Compatibilidad de marca (2026-12-03):** BioCorral es el nombre editorial del producto; Iwagé sigue siendo el ecosistema matriz. Se conservan literales técnicos heredados (`IWAGRANJA_*`, `app_gallinero`, `el_gallinero*`, bases, caché, rutas y dominios como `gallinero.iwage.co` y `biocorral.iwage.co`). Este cambio documental no implica que DNS o servicios externos hayan migrado.

- **Fecha / Hora UTC:** `2026-11-23T05:14:00Z`
- **SHA auditado:** `d6cbd80239da00f14147ac57be30f2d07e1677a3` (worktree [/home/ubuntu/iwagranja-audit-lab-a01/worktree](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree))
- **Ejecutor:** [/home/ubuntu/iwagranja-audit-lab-a01/launchers/run-audit.sh](file:///home/ubuntu/iwagranja-audit-lab-a01/launchers/run-audit.sh) (`vitest-runner` en red `Internal=true`)
- **Base conectada:** `iwagranja_audit_lab` (`audit_lab_user`)
- **Alcance autorizado:** Únicamente `tests/p1-kpis-habits-reconciliation.test.ts` y `tests/onboarding-purposes-nudges-school.test.ts` (secuencial, con compuerta de limpieza obligatoria después de Suite 1).
- **Alcance efectivamente ejecutado:** Exclusivamente **Suite 1 (`tests/p1-kpis-habits-reconciliation.test.ts`)**. **Suite 2 (`tests/onboarding-purposes-nudges-school.test.ts`) NO FUE EJECUTADA** por activación obligatoria de la **compuerta de parada (Stop-Gate)** al detectar `14` filas huérfanas tras el `afterAll` de Suite 1. No se ejecutó ninguna otra suite de B2, B3, B4 ni Playwright.

> [!WARNING]
> **Resumen Ejecutivo y Activación de Compuerta de Parada:**
> - **Suite 1 (`tests/p1-kpis-habits-reconciliation.test.ts`):** `7 / 7` tests aprobados (`exit = 0`, `7.57 s` Vitest / `11.25 s` pared).
> - **Compuerta de Limpieza Post-Suite 1:** **`DETENIDA (STOP-GATE ACTIVADO)`**. Aunque `farms` regresó a `1` fila (`FARMS_CHANGED = false`) y `DEFAULT_FARM_ID` (`JBTK37`) + `247` catálogos del seed permanecieron **100 % intactos**, el `afterAll` de Suite 1 (`db.delete(farms)`) **no eliminó `14` registros temporales** en `10` tablas (`COUNTS_DIFF != {}` y `MD5_DIFF != {}`), todos vinculados al `farm_id` temporal `096ab515-c301-404d-ab73-e6e70e21971f`.
> - **Causa raíz empírica en el esquema:** **`66` de `71` tablas** con columna `farm_id` carecen de llave foránea hacia `farms(id)` (`farmIdCol()` sin `.references(...)` en [schema.ts](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/db/schema.ts#L111-L116)), mientras solo `5` tablas tienen `FK ON DELETE CASCADE`.
> - **Suite 2 (`tests/onboarding-purposes-nudges-school.test.ts`):** **`NO EJECUTADA`** en cumplimiento estricto de la regla de parada antes de la segunda suite. No se modificó código fuente, tests ni registros en BD (las `14` filas permanecen como evidencia verificable hasta nueva autorización).
> - **Principio de auditoría:** Ningún `PASS` global de suite cierra hipótesis por sí solo. Persisten defectos económicos y metodológicos críticos en métricas, cálculos parciales, conciliación, lecturas con efectos secundarios y alcance de propósitos.

---

## 1. Preflight, Dependencias Transitivas y Hooks (`G1`–`G5`, `G7`, `G8`)

### 1.1 Validación de aislamiento previa (`00_prechecks.txt`)
- **G1 (Árbol principal y worktree):** Worktree limpio en SHA exacto `d6cbd80239da00f14147ac57be30f2d07e1677a3` (`0` cambios); repositorio principal intacto con exactamente los mismos `8` archivos locales previamente respaldados.
- **G2 / G3 / G4 / G5 (Contenedor, red, puertos y guard):**
  - Red Docker `iwagranja-audit-a01-net` con `Internal=true`; `ip route` dentro de `vitest-runner` mostró únicamente `172.23.0.0/16 dev eth0`, sin puerta de enlace por defecto.
  - Contenedor `iwagranja-audit-a01-db` en estado `healthy`, conectado exclusivamente a `iwagranja-audit-a01-net`, con `PortBindings={}` (cero puertos publicados al host).
  - Montajes en `vitest-runner` verificados en solo lectura (`ro`): `/workspace`, `/node_modules`, `/audit-launchers`; sin `docker.sock` ni secretos productivos.
  - Guard `node /audit-launchers/audit-guard.mjs --check-env`: `exit = 0`, `{"ok":true,"host":"iwagranja-audit-a01-db","port":"5432","database":"iwagranja_audit_lab","user":"audit_lab_user","mode":"test"}`.
- **G7 / G8 y Disco:** `0` cadenas de conexión PostgreSQL en documentación auditada; clasificación de suites revisada; disco raíz `/dev/sda1` con `4.0G` disponibles (`98%` usado).
- **Línea base previa (`01_db_baseline_before.json`):** `75` tablas verificadas, coincidiendo exactamente con el cierre de `A02-B2A` (`farms=1 [JBTK37, COMERCIAL_MEDIANO]`, `catalogos=247`, `schema_migrations=23`, `app_settings=92`, `feed_inventory=19`, `pg_stat_database`: `xact_commit=5993, tup_inserted=7505, tup_updated=993, tup_deleted=223`).

### 1.2 Dependencias transitivas y hooks de preparación / limpieza
1. **Suite 1 — [p1-kpis-habits-reconciliation.test.ts](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/tests/p1-kpis-habits-reconciliation.test.ts) (`39` archivos):**
   - *Dependencias:* importa `src/db/index.ts`, helpers puros y handlers `/api/analisis/kpis-adopcion`, `/api/presupuestos/comparativo` y `/api/produccion/alimentacion`. No invoca servicios externos ni módulos `wave1`/`wave2`/`telegram`.
   - *`beforeAll` (L44–L71):* inserta una fila efímera en `farms` (`farmId = randomUUID()`), crea usuario `propietario` dentro de `runWithFarmContext(farmId, ...)` y configura `vi.mocked(authMod.getSessionUser)` apuntando a ese `farmId` (`propietario`).
   - *`afterAll` (L73–L82):* ejecuta únicamente `await db.delete(farms).where(eq(farms.id, farmId));` y restaura el mock global hacia `DEFAULT_FARM_ID` (`role: "admin"`). **Defecto de limpieza:** asume borrado en cascada por `farms.id` sobre todas las tablas hijas creadas durante los tests.
2. **Suite 2 — [onboarding-purposes-nudges-school.test.ts](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/tests/onboarding-purposes-nudges-school.test.ts) (`54` archivos) *(inspeccionada, no ejecutada)*:**
   - *Dependencias:* importa `/api/onboarding/route.ts` (que estáticamente importa `wave1`, `wave2` y `telegram`), pero únicamente llama `GET` y `PATCH /api/onboarding` (no llama `POST`). Aun así requiere fetch guard activo y red `--internal`.
   - *`beforeAll` (L56–L71):* inserta una granja efímera (`testFarmId = crypto.randomUUID()`) y un usuario `admin` en `users`. En el test 2 (L121–L168) sobrescribe `getSessionUser` con rol `"admin"` (nota menor: el título del `it` menciona literalmente `"en el_gallinero_test"`, etiqueta histórica heredada).
   - *`afterAll` (L73–L88):* limpia explícitamente `app_settings` (dentro de `runWithFarmContext(testFarmId)` con `invalidateSettingsCache()`), luego `users` y finalmente `farms`. A diferencia de Suite 1, **no depende de `ON DELETE CASCADE`**, aunque `GET`/`PATCH /api/onboarding` ejecutan `getProgressiveOnboardingState` que upserta únicamente en `app_settings`.

---

## 2. Resultado de Ejecución y Activación de la Compuerta de Parada

### 2.1 Suite 1 — `tests/p1-kpis-habits-reconciliation.test.ts` (**APROBADA**)
- **Comando exacto:** `/home/ubuntu/iwagranja-audit-lab-a01/launchers/run-audit.sh vitest run tests/p1-kpis-habits-reconciliation.test.ts --reporter=verbose`
- **Código de salida:** `0`
- **Duración:** `7.57 s` reportados por Vitest (`11.25 s` de tiempo real de contenedor)
- **Totales:** `1 / 1` archivo (`7 / 7` tests aprobados, `0` fallidos, `0` omitidos)
- **Detalle por test (`suite_01_p1-kpis-habits-reconciliation.log`):**
  1. `✓` *KPI-09: hábitos y racha parten estrictamente en 0 cuando no hay actividad registrada* (`15 ms`)
  2. `✓` *KPI-05: computeDailyEggAverage agrupa por días observados distintos y no por cantidad de capturas* (`3 ms`)
  3. `✓` *KPI-01 / KPI-02 / KPI-03: separa valorización hogar vs comercial y distingue costo trazable vs paramétrico* (`97 ms`)
  4. `✓` *KPI-08 y KPI-11: diccionario único de KPIs y Time to First Value real (false sin primera operación)* (`511 ms`)
  5. `✓` *DAT-03 + DAT-05: distingue destino pendiente vs excedente comercial y ejecuta conciliación transversal S0* (`240 ms`)
  6. `✓` *DAT-07: comparativo presupuestal imputa una sola vez transacciones con reglas superpuestas* (`103 ms`)
  7. `✓` *DAT-06 + DAT-09: normaliza unidades de alimento a kg y soporta GET ?readonly=1 sin mutar* (`62 ms`)

### 2.2 Resultado de Compuerta Post-Suite 1 y Estado de Suite 2
- **Compuerta (`02_db_after_suite1.json` vs `01_db_baseline_before.json`):** **`FALLÓ LIMPIEZA POST-SUITE (`COUNTS_DIFF` en `10` tablas, `MD5_DIFF` en `10` tablas)`**.
- **Decisión obligatoria aplicada:** En cumplimiento de la Sección 2 de `A02-B2B1` y de la compuerta de parada, se **detuvo la ejecución antes de lanzar `tests/onboarding-purposes-nudges-school.test.ts`**.
- **Suite 2 (`tests/onboarding-purposes-nudges-school.test.ts`):** **`NO EJECUTADA (DETENIDA POR COMPUERTA)`**.

---

## 3. Evidencia DML, Registros Huérfanos e Integridad Posterior (`02_db_after_suite1.json` / `03_orphan_fk_diagnosis.txt`)

### 3.1 Operaciones DML e impacto residual tras Suite 1
Los contadores de `pg_stat_user_tables` (`02_db_after_suite1.json` vs `01_db_baseline_before.json`) y las huellas `md5` muestran exactamente qué ocurrió (`DB_DML_DIFF`: `xact_commit=+288`, `tup_inserted=+15`, `tup_updated=+1`, `tup_deleted=+1`):

| Tabla afectada | Antes | Después | `INSERT` | `UPDATE` | `DELETE` | Residuo huérfano (`farm_id = 096ab515-...`) | Cambio `md5` |
|---|---:|---:|---:|---:|---:|---:|---|
| `farms` | 1 | 1 | 1 | 0 | **1** | **0** *(fila efímera eliminada)* | No (`FARMS_CHANGED=false`) |
| `users` | 0 | **1** | 1 | 0 | **0** | **+1** (`p1_2ed13975`) | Sí |
| `app_settings` | 92 | **93** | 1 | 1 | **0** | **+1** (`telemetry.adoption_metrics`) | Sí |
| `farm_locations` | 0 | **1** | 1 | 0 | **0** | **+1** (`Galpón Conciliación P1`) | Sí |
| `egg_production` | 0 | **2** | 2 | 0 | **0** | **+2** (`2026-11-23`) | Sí |
| `egg_production_details` | 0 | **2** | 2 | 0 | **0** | **+2** (`AA`) | Sí |
| `autoconsumo_logs` | 0 | **1** | 1 | 0 | **0** | **+1** (`huevo`) | Sí |
| `budgets` | 0 | **1** | 1 | 0 | **0** | **+1** (`Presupuesto Solapado P1`) | Sí |
| `budget_items` | 0 | **2** | 2 | 0 | **0** | **+2** (`01 Sanidad preventiva`, `Control sanitario`) | Sí |
| `transactions` | 0 | **1** | 1 | 0 | **0** | **+1** (`Vacuna CST-001 P1`) | Sí |
| `feed_inventory` | 19 | **21** | 2 | 0 | **0** | **+2** (`Concentrado Bultos P1`, `Suero Líquido P1`) | Sí |
| Resto de `64` tablas | — | — | 0 | 0 | 0 | **0** | No |

- **Integridad de `DEFAULT_FARM_ID` (`00000000-0000-0000-0000-000000000001`):** **`100 % INTACTO`**. Las `14` filas residuales pertenecen todas a la granja eliminada `096ab515-c301-404d-ab73-e6e70e21971f`. Los datos semilla de `DEFAULT_FARM_ID` conservan exactamente sus conteos iniciales: `farms=1` (`code=JBTK37`, `plan_code=COMERCIAL_MEDIANO`), `app_settings_default=92`, `feed_inventory_default=19`, `catalogos_default=247`, `farm_subscriptions_default=1`, `schema_migrations=23`.

### 3.2 Causa raíz verificada en PostgreSQL (`pg_constraint` y `schema.ts`)
- En [src/db/schema.ts](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/db/schema.ts#L111-L116), el helper `farmIdCol()` define la columna `farm_id` con `.default(...)` y `.notNull()`, pero **sin `.references(() => farms.id, { onDelete: "cascade" })`**.
- La consulta a `pg_constraint` en `iwagranja_audit_lab` confirma que de las **`71` tablas** de `public` que poseen columna `farm_id`:
  - Únicamente **`5` tablas** poseen llave foránea hacia `public.farms(id)` con `ON DELETE CASCADE` (`confdeltype = 'c'`): `billing_payments`, `export_tokens`, `farm_subscriptions`, `payroll_entries`, `staff_profiles`.
  - Las otras **`66` tablas** con `farm_id` **no tienen llave foránea hacia `farms`**, por lo que PostgreSQL permite borrar la fila padre en `farms` sin cascada ni error de integridad referencial, dejando las filas hijas huérfanas de forma silenciosa.

### 3.3 Estado del laboratorio al cierre (`04_post_verification.txt`)
- Red `iwagranja-audit-a01-net` (`Internal=true`), `PortBindings={}`, `iwagranja-audit-a01-db` en `healthy`, worktree limpio en `d6cbd80239da00f14147ac57be30f2d07e1677a3`, repositorio principal con los mismos `8` archivos locales, disco `/dev/sda1` con `4.0G` disponibles.

---

## 4. Evaluación Funcional Obligatoria (Mapa de Hipótesis)

> [!IMPORTANT]
> **Separación de evidencia empírica vs. inspección estática en `A02-B2B1`:**
> Únicamente `tests/p1-kpis-habits-reconciliation.test.ts` fue ejecutada. Todo lo referente a `tests/onboarding-purposes-nudges-school.test.ts` corresponde exclusivamente a **inspección estática** (suite pendiente de ejecución tras limpieza controlada de BD). Ninguna hipótesis de las solicitadas queda cerrada.

### 4.1 Operaciones, inventarios y conciliación (`H-A03-04`, `H-A03-05`, `H-A03-07`, `H-A03-08` y `DAT-07`)

#### `H-A03-04` — Conservación de cantidades y saldos (`DAT-05`) — **Estado: `PARCIAL`**
- **Aprobado por pruebas ejecutadas:** En `p1-kpis-habits-reconciliation.test.ts` (`DAT-03 + DAT-05`), sobre `40` huevos recolectados (`30` con `12` hogar + `13` excedente + `5` pendientes; `10` legado con `0/0`), `computeEggInventory()` y `runFarmReconciliationReport()` conservaron exactamente las particiones (`produced=40`, `autoconsumed=12`, `explicitSaleable=13`, `legacyInferredSaleable=10`, `pendingDestination=5`, `saleableProduced=23`, `available=23`, `bookVsAvailableDelta=0`, `headerVsDetailMismatches=0`, `missingEggAutoLogsCount=0`, `status="warnings"`).
- **No cubierto por el test:** No prueba ventas (`egg_sales`, `egg_sales_items`), pérdidas (`egg_losses`), ediciones/anulaciones (`DAT-08`), huevos rotos/descartados/incubación, conciliación de animales vivos (`hens`, `roosters`, `broiler_batches`), carne (`meat_sales`, `meat_losses` respecto a `slaughter`), gallinaza, ni cuadre entre kardex `feed_movements` y `feed_inventory.currentStock`.
- **Aserciones cuestionables:** Ninguna directa en los valores probados, aunque validar `status: "warnings"` solo sobre huevos deja sin verificar escenarios con `discrepancies`.
- **Defectos estáticos presentes:** [runFarmReconciliationReport](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/lib/reconciliation-service.ts#L58-L216) únicamente concilia huevos, `autoconsumoLogs` y signos/unidades de `feedInventory`; no verifica movimientos de alimento vs saldo ni saldos de carne o aves.

#### `H-A03-05` — Unidades y autonomía alimentaria (`DAT-06`) — **Estado: `PARCIAL`**
- **Aprobado por pruebas ejecutadas:** `normalizeFeedQuantityToKg` convirtió correctamente `10 kg -> 10 kg`, `4 lb -> 2 kg` (factor `0.5`), `2 bultos -> 80 kg` (factor `40`) y marcó `5 litros -> isConvertible: false, quantityKg: null`; `getFeedInventoryProjection(30, { materializeProgramCatchup: false })` devolvió `currentStockKg=120, unitConversionVerified=true` para `3` bultos y `null / false` para `15 litros`, reflejado en `GET /api/produccion/alimentacion?days=30&readonly=1`.
- **No cubierto por el test:** No prueba cálculo de días de cobertura (`daysRemaining`, `dailyConsumptionKg`), consumo mixto en gramos/bultos/libras históricas, formatos de texto no normalizados en registros legados ni comportamiento de `buildFeedMicroInsight` / `feedStockToKg`.
- **Aserciones cuestionables:** El test valida `4 lb === 2 kg` (`0.5 kg/lb` en [feeding/inventory.ts](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/lib/feeding/inventory.ts#L26-L28), libra colombiana), mientras el módulo de onboarding usa `0.453592` sin alinear criterio único.
- **Defectos estáticos presentes:**
  1. Divergencia interna de conversión en [feedStockToKg](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/lib/onboarding-server.ts#L163-L170): usa `lb -> 0.453592`, ignora `g` / `ton` y para unidades no másicas (ej. `"litros"` o `"unidades"`) **devuelve `qty` crudo como si fuera kg** (`return qty`).
  2. [buildFeedMicroInsight](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/lib/micro-insights.ts#L584-L587) no utiliza `normalizeFeedQuantityToKg`; solo contempla `"kg"`, `"kilogramos"` y `"lb"`, por lo que si recibe `unit = "bulto"` o `"litros"`, divide `qty` sin multiplicar por `40` ni invalidar masa (`qtyKg = input.quantity`, `bultos40Eq = qty / 40`).

#### `H-A03-07` — Consultas con efectos secundarios (`DAT-09`) — **Estado: `PARCIAL / DEFECTO PRESENTE EN RUTAS SIN ?readonly=1`**
- **Aprobado por pruebas ejecutadas:** `GET /api/produccion/alimentacion?days=30&readonly=1` retornó `200` sin generar filas en `feed_movements` (`ins=0` en `02_db_after_suite1.json`) ni modificar `app_settings` del checkpoint de alimentación.
- **No cubierto por el test:** No probó `GET /api/produccion/alimentacion` **sin** `?readonly=1`, ni verificó los demás endpoints `GET` del sistema ni la carga SSR de páginas.
- **Defectos estáticos presentes:**
  1. [GET /api/produccion/alimentacion](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/app/api/produccion/alimentacion/route.ts#L95-L99) **sigue materializando consumos por defecto** cuando no se pasa `?readonly=1` ni `?materialize=0` (`materializeProgramCatchup: !readonlyMode`).
  2. Otros endpoints `GET` siguen ejecutando `runFeedProgramCatchup()` o `getFeedInventoryProjection()` de forma incondicional en cada lectura: [consolidado/route.ts:38](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/app/api/inventarios/huevos/consolidado/route.ts#L38), [comparativo/route.ts:29](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/app/api/produccion/alimentacion/comparativo/route.ts#L29), [prediccion/route.ts:47,273](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/app/api/produccion/alimentacion/prediccion/route.ts#L47), [movimientos/route.ts:14](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/app/api/produccion/alimentacion/movimientos/route.ts#L14), [etapas/resumen/route.ts:25](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/app/api/produccion/etapas/resumen/route.ts#L25), la página SSR [inventarios/alimentacion/page.tsx:31](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/app/(app)/inventarios/alimentacion/page.tsx#L31) y [proactive.ts:230](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/lib/agent/proactive.ts#L230).
  3. [GET /api/onboarding](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/app/api/onboarding/route.ts#L32-L39) llama `getProgressiveOnboardingState({ evaluateTriggers: true })`, el cual **escribe en `app_settings`** (`upsertRawAppSetting`) durante un `GET` cada vez que falta la configuración inicial o se dispara un auto-trigger ([onboarding-server.ts:264-296](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/lib/onboarding-server.ts#L264-L296)).

#### `H-A03-08` — Servicio de conciliación realmente operativo (`S0`) — **Estado: `IMPLEMENTADO_NO_VALIDADO (SIN INTEGRACIÓN OPERATIVA)`**
- **Aprobado por pruebas ejecutadas:** `runFarmReconciliationReport()` corrió sobre los datos insertados por el test `DAT-03 + DAT-05` y devolvió reporte estructurado en solo lectura.
- **No cubierto por el test:** No existe endpoint HTTP, trabajo programado, tablero UI ni verificación sobre granjas reales/históricas con discrepancias reales (`headerVsDetailMismatches > 0`, `negativeStockFeedsCount > 0`, `missingSlaughterAutoLogsCount > 0`, etc.).
- **Defectos estáticos presentes:** La búsqueda en todo el código productivo (`src/`) confirma **cero (`0`) llamadores** de `runFarmReconciliationReport` fuera de su propia definición en [reconciliation-service.ts](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/lib/reconciliation-service.ts#L58) y del archivo de test. No está expuesto en ningún flujo operativo ni de control por granja.

*(Nota sobre prueba adicional de Suite 1 — `DAT-07`)*: El test 6 verificó que `GET /api/presupuestos/comparativo` imputó una única vez una transacción de `$50.000` (`CST-001` / familia `"01 Sanidad preventiva"`) cuando existían dos `budget_items` solapados (`totalActual=50000`, `deduplicatedOverlapCount=1`, `hasOverlappingRules=true`). No cubre múltiples presupuestos, ingresos, ni edición de reglas.

---

### 4.2 Indicadores, KPI y MicroInsight (`H-A04-01` a `H-A04-09`)

#### `H-A04-01` — «Utilidad Neta Hoy» en MicroInsight (`KPI-02`) — **Estado: `PARCIAL / DEFECTO ECONÓMICO CONFIRMADO`**
- **Aprobado por pruebas ejecutadas:** En `p1` (`KPI-01/KPI-02/KPI-03`), `buildEggMicroInsight` separó `destinationBreakdown` (`hogar: 12`, `comercial: 18`, `hogarValuationCOP: 7200`, `comercialValueCOP: 10800`) y generó `economicContract` con `resultKind: "margen_parcial_alimento"`, `costSource: "parcial_alimento"`, `saleableValueCOP: 10800`, `partialFeedMarginCOP: 2800` (`10800 - 8000`).
- **No cubierto por el test:** El test de Suite 1 **no inspeccionó** `eggInsight.metrics[1].value`, `eggInsight.metrics[3]` ni `eggInsight.whatsappText`, ni probó [MicroInsightCard.tsx](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/components/MicroInsightCard.tsx) en renderizado real.
- **Aserciones cuestionables:** *(Suite 2 — no ejecutada, inspeccionada en L268)* `onboarding-purposes-nudges-school.test.ts:268` exige literalmente `expect(insight.metrics[3]?.label).toBe("Utilidad Neta Hoy")`, validando una nomenclatura económicamente impropia.
- **Defectos estáticos presentes (y activos en el caso de Suite 1):**
  1. [buildEggMicroInsight](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/lib/micro-insights.ts#L393-L497) calcula `estimatedValue = commercialEggs * unitPrice` **antes** de descontar `quantityAutoconsumo` (`30 × 600 = $18.000`). Por ello `metrics[3]` sigue titulado **`"Utilidad Neta Hoy"`** con valor **`"+$10.000"`** (`18.000 − 8.000`) y `whatsappText:484` repite `*+$10.000*` mezclando autoconsumo familiar como ingreso de caja, mientras `economicContract.partialFeedMarginCOP` vale **`$2.800`** (`10.800 − 8.000`). Además, `MicroInsightCard.tsx` **no muestra `economicContract` en UI**, por lo que el usuario ve `+$10.000` ("Utilidad Neta Hoy") y `metrics[1]` `"Valor comercial hoy": $18.000` en lugar de `$2.800` y `$10.800`.

#### `H-A04-02` — Ahorro familiar y sustitución bruta (`KPI-06`) — **Estado: `PARCIAL / DEFECTO PRESENTE`**
- **Aprobado por pruebas ejecutadas:** `eggInsight.metrics[1].helper` en Suite 1 (`p1:152`) incluye `"Hogar (sustitución): $7.200"`, `economicContract.householdSubstitutionCOP` es `7200` y `assumptions[0]` aclara `"sustitución bruta al hogar (12 u., no ingreso de caja)"`.
- **No cubierto por el test:** No verifica etiquetas en `/soberania`, gráficos, reportes PDF/CSV, alertas ni tarjetas de resumen de `Inicio` / `Soberanía`.
- **Defectos estáticos presentes:** En [src/app/api/soberania/route.ts](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/app/api/soberania/route.ts#L52-L106), el contrato API sigue devolviendo `metrics.totalSavings`, `bySpecies.*.savings` y `savingsAmount` sin distinguir valor bruto estimado vs ahorro neto demostrado; [buildEggMicroInsight:524](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/lib/micro-insights.ts#L524) aún habla de `"proyectar ahorro mensual"`.

#### `H-A04-03` — Márgenes de ventas con costos estimados (`KPI-03`) — **Estado: `PARCIAL / DEFECTO PRESENTE`**
- **Aprobado por pruebas ejecutadas:** En `p1` (`KPI-01/KPI-02/KPI-03`), `buildSaleMicroInsight` diferenció `parametrico` (`valueKind: "estimate"`, `helper` con `"est. paramétrica"`, `assumptions` poblado) cuando falta `referenceUnitCost`, frente a `trazable` (`valueKind: "calculated"`, `helper` con `"costo trazable"`, `assumptions: undefined`) cuando se entrega `referenceUnitCost: 390`.
- **No cubierto por el test:** No prueba ventas sin costo y sin precio, `saleKind` distintos de `"huevos"` (`carne`, `animales`, `gallinaza`, `otros`), ventas bajo punto de equilibrio, ni los llamadores reales en `finanzas/ventas`.
- **Defectos estáticos presentes:** [buildSaleMicroInsight](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/lib/micro-insights.ts#L840-L958) aún muestra al productor la métrica **`"Utilidad Estimada"`** (`L921`), el título **`"¡Venta por encima del punto de equilibrio confirmada!"`** (`L936`) y el texto **`"sabes que esta venta deja ~$X libres después de cubrir el costo productivo"`** (`L957`) incluso cuando usa el supuesto paramétrico fijo (`$420`/huevo o ratios `0.72/0.35/0.65`) sin costo real trazable. Además `MicroInsightCard.tsx` no renderiza `valueKind`.

#### `H-A04-04` — Promedio diario de huevos (`KPI-05`) — **Estado: `IMPLEMENTADO_Y_PROBADO_UNITARIAMENTE`**
- **Aprobado por pruebas ejecutadas:** `p1:112-129` comprobó `computeDailyEggAverage` con `3` capturas el `2026-11-22` (`10+15+5=30`) y `1` el `2026-11-21` (`20`) → `totalEggs=50, observedDays=2, avgPerObservedDay=25`, y lista vacía → `{0, 0, 0}`. Está conectado a [HuevosTab.tsx:597](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/app/(app)/produccion/_components/HuevosTab.tsx#L597).
- **No cubierto por el test:** No verifica otros tableros (`Inicio`, `Análisis`, `Reportes`) para garantizar que ninguno siga dividiendo por `records.length`, ni fechas con zona horaria/formato mixto o días con recolección cero.

#### `H-A04-05` — Consistencia entre tableros (`KPI-07`, `KPI-11`) — **Estado: `NO VALIDADO / DIVERGENCIA ESTRUCTURAL`**
- **Aprobado por pruebas ejecutadas:** `p1:188-194` solo comprobó que `KPI_CONTRACT_DICTIONARY` tiene `>= 8` entradas (`9`), que `getKpiContract("household_eggs_allocated")` devuelve contrato con `formula` y `unit: "unidades"`, y que `evaluateKpiQuality` devuelve `"incompleto" | "estimado" | "confirmado"`.
- **No cubierto por el test:** No compara ningún indicador entre `Inicio`, `Producción`, `Finanzas`, `Soberanía` y `MicroInsight` sobre los mismos datos ni verifica uso real del diccionario.
- **Defectos estáticos presentes:** `KPI_CONTRACT_DICTIONARY`, `getKpiContract` y `evaluateKpiQuality` tienen **`0` consumidores en `src/`**. Además, la definición contractual `egg_partial_feed_margin_cop` en [kpi-dictionary.ts:62](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/lib/kpi-dictionary.ts#L62) exige `valor_comercializable_hoy − costo_alimento_registrado_hoy`, mientras [buildEggMicroInsight:449](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/lib/micro-insights.ts#L449) calcula `estimatedValue − feedCostToday` (contradicción activa).

#### `H-A04-06` — Time to First Value (`KPI-08`) — **Estado: `PARCIAL / ASERCIÓN QUE VALIDA APROXIMACIÓN SINTÉTICA`**
- **Aprobado por pruebas ejecutadas:** `p1:197-226` verificó que tras `POST /api/analisis/kpis-adopcion { type: "onboarding", durationSec: 180 }` sin captura, `firstValueAchieved === false` y `timeToFirstValueMinutes === null`; luego, tras `POST { type: "capture", mode: "huevos", durationSec: 30 }`, `firstValueAchieved === true` y `timeToFirstValueMinutes === 3.5`.
- **No cubierto por el test:** No prueba timestamps reales desde registro de usuario/granja hasta primera operación confirmada en `egg_production`/`feed_movements`, ni verifica el comportamiento ante registros en cola offline (`HTTP 202`) o sin telemetría de captura.
- **Aserción cuestionable en el test (`p1:225`):** `expect(kpisAfterCapture.timeToFirstValueMinutes).toBe(3.5)` **valida la suma sintética de duraciones declaradas** `(180 + 30) / 60 = 3.5`, no un intervalo temporal entre timestamps reales, y `firstValueAchieved` pasó a `true` sin existir **ningún** registro operativo en BD (solo porque `telemetry.captureSamples.length > 0` disparó `hasOperationalCapture = true` en [kpis-adopcion/route.ts:263-281](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/app/api/analisis/kpis-adopcion/route.ts#L263-L281)).

#### `H-A04-07` — Hábitos y rachas pertinentes (`KPI-09`) — **Estado: `PARCIAL / ASERCIÓN CUESTIONABLE`**
- **Aprobado por pruebas ejecutadas:** `p1:84-110` verificó que con `{ byDate: {} }` (`farm-zero`, `["gallina"]`, `["ingresos"]`), `completedSteps=[]`, `completedEssentialCount=0`, `streakDays=0`, `nextSuggestedMode="huevos"`; con `["reproduccion"]` solo → `completedEssentialCount=0`; con `["huevos"]` → `completedEssentialCount=1`, `streakDays=1`.
- **No cubierto por el test:** En Suite 1 no se probaron las `8` familias ni especies no ponedoras (`cuy`) ni perfil `"hogar"` (cubiertos parcialmente en Suite 2, no ejecutada) ni persistencia en `localStorage` ni registros offline/pendientes.
- **Aserción cuestionable en el test (`p1:101`):** `expect(nonEssentialOnly.streakDays).toBe(1)` **valida que un paso no pertinente/no esencial (`"reproduccion"` en una granja `["gallina"] + ["ingresos"]`) sume racha diaria (`streakDays = 1`)**, porque [getDailyHabitProgress:216-218](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/lib/micro-insights.ts#L216-L218) incrementa `streakDays` cuando `stepsOnDay.length > 0` sin filtrar por pasos pertinentes ni actividad confirmada en servidor.
- **Defecto estático adicional:** `buildEggMicroInsight`, `buildFeedMicroInsight`, `buildMortalityMicroInsight`, `buildSaleMicroInsight`, etc. llaman `recordDailyHabitStep(...)` **sin pasar `farmId`**, escribiendo en la clave global `"gallinero_daily_habit_v1"` en `localStorage` (`micro-insights.ts:132-135, 379, 583, 724, 836...`) antes de que `adaptMicroInsightForPurpose` evalúe el ámbito de granja.

#### `H-A04-08` — Afirmaciones técnicas y económicas no sustentadas (`KPI-04`) — **Estado: `ABIERTO (NO PROBADO / CIFRAS PRESENTES)`**
- **Aprobado por pruebas ejecutadas:** Ninguna prueba de Suite 1 inspecciona veracidad de consejos, porcentajes o fuentes normativas en los `8` generadores.
- **No cubierto por el test:** No valida los generadores `feed`, `mortality`, `expense`, `health`, `reproduction`, `incubation` ni las microlecciones.
- **Defectos estáticos presentes:** En [src/lib/micro-insights.ts](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/lib/micro-insights.ts) permanecen cifras fijas sin procedencia ni modelo de cálculo respaldado:
  - `0.025` (`2.5%` ahorro mensual supuesto por baja rotura, L463),
  - `"~70% del costo de producción"` (L671),
  - `"pueden tumbar la postura un 15% en 48 horas"` (L675),
  - costo paramétrico fijo `$420` y márgenes por defecto `0.72 / 0.35 / 0.65` (L840–855),
  - `"reduciendo hasta en 50% la mortalidad al parto"` y `"del ~40% a menos del 20%"` (L1239–1240),
  - `"aumenta hasta un 20% la tasa de nacimientos"` (L1404).
  Además, `7` de las `8` microlecciones de [school-curriculum.ts](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/lib/school-curriculum.ts#L204-L425) tienen `reviewedBy: "Pendiente validación ..."`.

#### `H-A04-09` — Calidad y procedencia de los indicadores — **Estado: `PARCIAL / ASERCIÓN CUESTIONABLE`**
- **Aprobado por pruebas ejecutadas:** `evaluateKpiQuality` devolvió `"incompleto" | "estimado" | "confirmado"` (`p1:192-194`); `buildEggMicroInsight` con `todayFeedCostCOP: 8000` devolvió `valueKind: "estimate"` y `assumptions`; `buildSaleMicroInsight` diferenció `"estimate"` vs `"calculated"`.
- **No cubierto por el test:** Propagación de calidad hacia `MicroInsightCard` UI y los demás tableros; casos con sincronización pendiente/fallida (`offline: true`).
- **Aserción cuestionable (Suite 2, no ejecutada, L329):** `onboarding-purposes-nudges-school.test.ts:329` valida `expect(calculatedInsight.valueKind).toBe("calculated")` para `buildEggMicroInsight` sin `todayFeedCostCOP` (`micro-insights.ts:556`), aun cuando `"Valor comercial hoy"` depende de `unitPrice` de referencia y no de una venta confirmada (en contradicción con `KPI_CONTRACT_DICTIONARY.egg_saleable_value_cop.qualityRule = "estimado hasta ejecutarse una venta efectiva"`).
- **Defectos estáticos presentes:** Los generadores `feed`, `mortality`, `expense`, `health`, `reproduction` e `incubation` (`6` de `8`) no definen `valueKind` ni `economicContract` ni `assumptions`, y [adaptMicroInsightForPurpose:1563](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/lib/micro-insights.ts#L1563) les asigna por defecto `valueKind: "calculated"`. Además [MicroInsightCard.tsx](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/components/MicroInsightCard.tsx) nunca renderiza `valueKind` ni `economicContract` en pantalla.

---

### 4.3 Onboarding, objetivos y apropiación (`H-A05-01` a `H-A05-08`)

> [!NOTE]
> Como Suite 2 (`tests/onboarding-purposes-nudges-school.test.ts`) **no se ejecutó** por activación de la compuerta tras Suite 1, **ninguno** de los comportamientos de `H-A05-01`..`H-A05-08` cuenta aún con aprobación dinámica en `A02-B2B1` (salvo lo cubierto indirectamente por `/api/analisis/kpis-adopcion` en `H-A05-08`). Se registran los resultados de la inspección estática del código y de la suite pendiente.

- **`H-A05-01` — Propósitos por alcance:**
  - *Aprobado en pruebas ejecutadas:* Ninguno en B2B1 (Suite 2 no ejecutada).
  - *No cubierto ni en Suite 2:* Separación por usuario dentro de una misma granja (`propietario` vs `operario` vs `beneficiario`), ni tabla/versionado independiente por alcance.
  - *Defecto estático presente:* Los propósitos (`purposes`, `primaryPurpose`, `projectPurposes`, `acceptedSharedPurposes`) se persisten únicamente en un registro JSON por `farm_id` dentro de `app_settings` (`PROGRESSIVE_CONFIG_SETTING_KEY`); dos usuarios de la misma granja comparten sobrescribiéndose el mismo objetivo.
- **`H-A05-02` — Permisos para editar propósitos:**
  - *Aprobado en pruebas ejecutadas:* Ninguno.
  - *No cubierto ni en Suite 2:* La Suite 2 solo usa `role: "admin"` (`onboarding-purposes-nudges-school.test.ts:126`); no prueba `operario`, `veterinario`, `encargado` ni `directivo`.
  - *Defecto estático presente:* [PATCH /api/onboarding](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/app/api/onboarding/route.ts#L42-L44) exige `requirePermission("settings:manage")`, bloqueando que roles operativos declaren objetivos propios sin permisos de administración global de la granja.
- **`H-A05-03` — Objetivos institucionales y consentimiento (`AC-114`–`AC-116`):**
  - *Aprobado en pruebas ejecutadas:* Ninguno.
  - *No cubierto ni en Suite 2:* Flujo de propuesta por gestor/agregador, aceptación/rechazo individual por beneficiario, historial con versión/timestamp/usuario y revocación sin perder operación.
  - *Defecto estático presente:* `projectPurposes` y `acceptedSharedPurposes` son únicamente arreglos planos `FarmPurposeKey[]` en `ProgressiveConfig` ([onboarding.ts:137-138](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/lib/onboarding.ts#L137-L138)), sin actor, fecha, versión de términos ni consentimiento granular individual.
- **`H-A05-04` — Preparación antes del wizard (`AC-26`–`AC-28`, `AC-89`):**
  - *Aprobado en pruebas ejecutadas:* Ninguno.
  - *No cubierto en ambas suites:* Ni Suite 1 ni Suite 2 evalúan puerta `offline_ready`, instalación PWA, Service Worker ni almacenamiento IndexedDB bloqueado. Requiere E2E / batería offline específica.
- **`H-A05-05` — Tres misiones con valor incremental (`AC-99`):**
  - *Aprobado en pruebas ejecutadas:* Ninguno.
  - *No cubierto en ambas suites:* Ni Suite 1 ni Suite 2 ejecutan `POST /api/onboarding` ni el wizard de 3 pasos ni recuperación parcial tras desconexión/recarga.
- **`H-A05-06` — Recomendaciones realmente adaptadas:**
  - *Aprobado en pruebas ejecutadas:* Ninguno en B2B1 (Suite 2 no ejecutada; y su inspección estática muestra que prueba `pickAdaptiveNudge`, los `69` nudges / `17` grupos, `SCHOOL_MODULE_MOUNTED === false` y `adaptMicroInsightForPurpose`).
  - *No cubierto ni en Suite 2:* Que para un mismo estado productivo, cambiar propósito de `"hogar"` a `"ingresos"` produzca un cambio real de acción recomendada y no solo una etiqueta/reordenamiento parcial, ni las tarjetas reales del UI.
  - *Defectos estáticos presentes:* En [resolveSchoolLearningBridge](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/lib/school-curriculum.ts#L473-L490): (a) cuando `insightFamily` está presente (`familias` 1..8), el `purpose` solo entra en la rama `L484-L489` (`purpose === "hogar" && insightFamily === "mortalidad"` -> `"sanidad_bioseguridad"`), que **es redundante/no-op** porque `FAMILY_TO_ROUTE.mortalidad` ya vale `"sanidad_bioseguridad"`; (b) con `SCHOOL_MODULE_MOUNTED = false`, `6` de las `8` lecciones tienen `normCode` y resuelven `targetHref = "/analisis/normas"` independientemente de la especie o propósito. Adicionalmente `build*MicroInsight` escribe hábitos sin `farmId` en `localStorage` antes de `adaptMicroInsightForPurpose`.
- **`H-A05-07` — Objetivo, meta y evidencia (`AC-102`, `AC-117`–`AC-119`):**
  - *Aprobado en pruebas ejecutadas:* Ninguno.
  - *No cubierto en ambas suites / ausente:* No existe entidad ni campos de meta cuantificable por objetivo (ej. huevos/semana al hogar, margen meta, fecha límite) ni evaluación de avance objetivo vs meta vs evidencia real.
- **`H-A05-08` — Primera utilidad y apropiación autónoma (`AC-40`, `AC-118`–`AC-120`):**
  - *Aprobado por pruebas ejecutadas (parcial en Suite 1):* `kpis-adopcion` diferenció `onboarding` sin captura (`firstValueAchieved: false`) de estado tras evento `capture` (`firstValueAchieved: true`).
  - *No cubierto por el test:* Que `firstValueAchieved` exija registro productivo real persistido en BD (y no solo telemetría), repetición autónoma (`2.ª+` operación sin ayuda), distinción entre borrador/cola offline vs confirmado en servidor y abandono del wizard.
  - *Defecto estático presente:* [kpis-adopcion/route.ts:263-281](file:///home/ubuntu/iwagranja-audit-lab-a01/worktree/src/app/api/analisis/kpis-adopcion/route.ts#L263-L281) activa `firstValueAchieved = true` si `telemetry.captureSamples.length > 0` sin verificar que exista fila real en `egg_production`, `feed_movements`, `mortality_records` u otras tablas operativas, ni mide repetición autónoma multi-día.

---

## 5. Resumen de Nuevos Hallazgos Detectados en `A02-B2B1`

1. **Ausencia masiva de Foreign Keys hacia `farms(id)` y fuga de `14` filas huérfanas (Empírico + Esquema):** `66` de `71` tablas con columna `farm_id` carecen de FK hacia `farms(id)` (`src/db/schema.ts:111-116`). Cualquier `DELETE` sobre `farms` (como en `tests/p1-kpis-habits-reconciliation.test.ts:74` y potencialmente en `tests/subscription-billing.test.ts:211`) deja registros huérfanos en PostgreSQL en `10+` tablas operativas.
2. **Contradicción interna y engaño visual en `buildEggMicroInsight` (`micro-insights.ts:393,449,484,537` vs `MicroInsightCard.tsx`):** En recolecciones con autoconsumo y costo de alimento, `metrics[3]` (`"Utilidad Neta Hoy": +$10.000`) y `whatsappText` contradicen a `economicContract.partialFeedMarginCOP` (`$2.800`), y `MicroInsightCard` oculta `economicContract` y `valueKind`.
3. **Contratos y servicios sin consumidores productivos en `src/`:** `runFarmReconciliationReport`, `KPI_CONTRACT_DICTIONARY`, `getKpiContract` y `evaluateKpiQuality` tienen `0` llamadas desde rutas o vistas reales de la aplicación.
4. **Inconsistencia de unidades y fallback inseguro (`onboarding-server.ts:163-170` vs `feeding/inventory.ts:26-28` vs `micro-insights.ts:584-587`):** `lb` vale `0.5 kg` en alimentación y `0.453592 kg` en métricas de onboarding; unidades desconocidas hacen fallback silencioso a `kg` en `feedStockToKg`; y `buildFeedMicroInsight` no convierte `"bulto"` (`×40`) ni rechaza `"litros"`.
5. **`GET` con escrituras silenciosas:** `GET /api/onboarding` escribe en `app_settings` (`onboarding-server.ts:289-296`) cuando `dirty === true`, y `GET /api/produccion/alimentacion` (sin `?readonly=1`) más otros `5` endpoints `GET` + `1` página SSR ejecutan `runFeedProgramCatchup()`.
6. **Telemetría de adopción y hábitos sin verificación real:** `firstValueAchieved` se activa con solo un `POST` de telemetría; `streakDays` suma pasos no esenciales (`"reproduccion"` en granja ponedora comercial); `recordDailyHabitStep` guarda estado en `localStorage` sin aislar por `farmId`; y en `resolveSchoolLearningBridge` la rama de personalización `hogar + mortalidad` es redundante (`no-op`).

---

## 6. Estado de `H-A07-07` (`P0`) y Alcance frente a RLS / RBAC

- **Estado de `H-A07-07`:** **`ABIERTO`** (sin cambios respecto a `A02-B2A`: subcaso **A** verificado parcialmente; subcaso **B** —fallback a `DEFAULT_FARM_ID` en `0001_roles_constraints_and_rls.sql:130` y omisión de `SET ROLE` fuera de `runWithFarmContext` en `src/db/index.ts:47,70`— confirmado abierto; subcaso **C** —alcanzabilidad desde endpoints/crons/helpers— pendiente de verificación dinámica).
- **Aclaración obligatoria de no-validación de seguridad:** La aprobación `7/7` de `tests/p1-kpis-habits-reconciliation.test.ts` **no valida aislamiento RLS ni control RBAC**:
  - Usa `vi.mocked(authMod.getSessionUser)` con rol `"propietario"` fijo (sin cookie real ni pruebas con roles restringidos).
  - Crea `farms` y elimina `farms` fuera de `runWithFarmContext` usando el rol privilegiado de conexión (`audit_lab_user`).
  - La ausencia de llaves foráneas hacia `farms(id)` descubierta en esta corrida agrava el riesgo de higiene multi-tenant al permitir registros huérfanos cuyo `farm_id` ya no existe en `farms`.

---

## 7. Clasificación Corregida de Suites Pendientes (`a01-safe-suites.csv`) y Próxima Autorización

Se actualizó [a01-safe-suites.csv](file:///home/ubuntu/negocio/data/app_gallinero/auditoria-biocorral/A01/a01-safe-suites.csv) corrigiendo las suites pendientes de `BATERIA_2_DB_AISLADA` (ninguna fue ejecutada en esta etapa):

| Suite pendiente (NO ejecutada) | Toca `DEFAULT_FARM_ID` | Invoca `runPendingMigrations(pool)` | Riesgos / Observaciones corregidas | Clasificación / Subbatería sugerida |
|---|---|---|---|---|
| `tests/onboarding-purposes-nudges-school.test.ts` | **NO** *(usa `testFarmId` propio y limpia `app_settings`/`users`/`farms`)* | NO | Importa `onboarding/route.ts` (`wave1`/`wave2`/`telegram`), solo llama `GET`/`PATCH`. Quedó detenida por compuerta post-Suite 1. | **Pendiente de `B2B1`** *(ejecutar tras restaurar/limpiar BD)* |
| `tests/batch-qr-sheet.test.ts` | **NO** *(crea `farmA`/`farmB` propias y limpia tablas hijas explícitamente)* | NO | Limpia `hens`, `farmAssets`, `broilerBatches`, `farmLocations`, `farms` por `farmId`. | **Limpia (`B2B2`)** |
| `tests/subscription-billing.test.ts` | **NO** *(granja propia; UUID default solo en test 404)* | NO | **Advertencia:** `afterAll` (L211) usa solo `db.delete(farms)`; tablas sin FK (`users`, `farm_locations`, `broiler_batches`, `bird_acquisitions`, `transactions`, `farm_subscription_events`) quedarían huérfanas salvo limpieza/reset. | **Aislada con fuga `afterAll`** *(requiere limpieza/reset posterior)* |
| `tests/p0-offline-domain-autoconsumo.test.ts` | **SI (implícito vía `setup.ts` y `helpers.ts`)** | NO | No crea `farmId` propio; opera sobre `DEFAULT_FARM_ID` (limpia por `createCleanup`/`inArray`); `fetch` mockeado; requiere `TELEGRAM_BOT_TOKEN` vacío y red `--internal`. | **Controlada `DEFAULT_FARM_ID`** |
| `tests/offline-batch-extended.test.ts` | **SI (implícito vía `setup.ts` y `/api/sync/*`)** | NO | Inserta `farmLocations` y ejecuta `/api/sync/bootstrap` + `/api/sync/batch` sobre `DEFAULT_FARM_ID`; puede invocar `maybeTriggerMortalityAnomalyBriefing` (`telegram`). | **Controlada `DEFAULT_FARM_ID`** |
| `tests/soberania.test.ts` | **SI (implícito vía `setup.ts` y `helpers.ts`)** | NO | Opera `/api/soberania`, `/api/produccion/adquisiciones`, `/api/produccion/sacrificio` sobre `DEFAULT_FARM_ID` (limpia por IDs). | **Controlada `DEFAULT_FARM_ID`** |
| `tests/contacts.test.ts` | **SI (implícito vía `setup.ts`)** | NO | Inserta/limpia `catalogos`, `contacts`, `egg_sales`, `transactions`, `accounts_receivable`, `feed_inventory` en `DEFAULT_FARM_ID`. | **Controlada `DEFAULT_FARM_ID`** |
| `tests/offline-and-quick-capture.test.ts` | **SI (implícito vía `setup.ts` y `helpers.ts`)** | NO | Opera sobre `DEFAULT_FARM_ID` (`finanzas`, `sanidad`, `sync/batch`); importa `wave1` transitivamente. | **Controlada `DEFAULT_FARM_ID`** |
| `tests/agent-delegation.test.ts` | **SI (explícito L304 e implícito `users`/`app_settings`)** | NO | Muta `app_settings` (`agent_delegation_policy`) e inserta `ai_*` sobre `DEFAULT_FARM_ID`. | **Controlada `DEFAULT_FARM_ID`** |
| `tests/tenant-starter-feeding.test.ts` | **SI (explícito sobre `DEFAULT_FARM_ID`)** | NO | Modifica y limpia datos sobre la granja predeterminada. | **Controlada `DEFAULT_FARM_ID` (`B2C`)** |
| `tests/standard-feed-catalog-validation.test.ts` | **SI (implícito `setup.ts` + `alinear-catalogo` sobre starter feeds)** | **SI (`beforeAll` L36)** | **Advertencia doble:** `beforeAll` ejecuta **`runPendingMigrations(pool)`** (potencial escritura de esquema DDL/`schema_migrations`) y `POST /api/produccion/alimentacion/alinear-catalogo` opera sobre `DEFAULT_FARM_ID`. | **Controlada Esquema + `DEFAULT_FARM_ID` (`B2C`)** |
| `tests/db-migrations-runner.test.ts` | NO | **SI** | Llama `runPendingMigrations(pool)` contra `iwagranja_audit_lab`. | **Controlada Esquema (`B2C`)** |

### Próxima autorización requerida (en espera)
1. **Paso inmediato sugerido:** Autorizar la **restauración limpia del baseline** en `iwagranja_audit_lab` (eliminando de forma controlada las `14` filas huérfanas del `farm_id = 096ab515-c301-404d-ab73-e6e70e21971f` o recreando `iwagranja-audit-a01-db` + `migrate-prod.ts` + `seed-config.ts`, verificando `COUNTS_DIFF={}` y `MD5_DIFF={}`), para luego ejecutar:
   - **`tests/onboarding-purposes-nudges-school.test.ts`** (pendiente de `B2B1`), y opcionalmente
   - **`tests/batch-qr-sheet.test.ts`** (limpieza explícita verificada en `afterEach`).
2. Dejar `tests/subscription-billing.test.ts`, el bloque `DEFAULT_FARM_ID` y el bloque `Esquema (runPendingMigrations)` para sus subbaterías controladas respectivas.

---

- **Evidencias guardadas en [/home/ubuntu/iwagranja-audit-lab-a01/evidence/a02-b2b1/](file:///home/ubuntu/iwagranja-audit-lab-a01/evidence/a02-b2b1/):**
  `00_prechecks.txt`, `capture_db_snapshot.py`, `01_db_baseline_before.json`, `suite_01_p1-kpis-habits-reconciliation.log`, `02_db_after_suite1.json`, `diff_after_suite1.json`, `03_orphan_fk_diagnosis.txt`, `04_post_verification.txt`, `a02-b2b1-resultados.md`.
