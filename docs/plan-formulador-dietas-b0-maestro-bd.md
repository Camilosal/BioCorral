# Maestro de alimentos centralizado en la base de datos — spec del sub-proyecto B0

> **Para los trabajadores del agente:** se ejecuta con `superpowers:subagent-driven-development` o
> `superpowers:executing-plans`, tarea por tarea. Este documento es el spec; el plan de tareas se
> escribe después, con `superpowers:writing-plans`, y no antes de que este spec sea aprobado.

**Objetivo:** que el maestro de alimentos se cure desde la base de datos, como ya se curan el maestro
financiero y los catálogos de `catalogos`. Alta, edición y baja de las filas `IG-###` por pantalla, con
historial de cada celda cambiada y aviso a las granjas afectadas. El CSV deja de ser una fuente.

**Arquitectura:** una migración (`drizzle/0061`) define el ciclo de vida de la fila (`status`), estrena
dos tablas (`feed_master_edits`, `feed_master_notices`) y retira la columna muerta
`formulation_status`. Sobre esa base, una ruta de plataforma (`/api/superadmin/maestro-alimentos`) escribe
en `controlDb`, deja auditoría en la misma transacción, y después propaga —solo a las celdas de bodega que
aún se declaran derivadas del maestro— dentro de `runWithFarmContext` por granja, insertando un aviso. La
pantalla es espejo de `configuracion/conceptos-maestros`. El cargador del CSV queda como importador de un
solo arranque con candado 409, igual que el seed financiero.

**Stack:** PostgreSQL (drizzle, migraciones numeradas en `drizzle/`), TypeScript, Next.js App Router,
Vitest. Sin dependencias nuevas.

**Fuera de alcance:** el formulador (B1: aritmética de cobertura declarada; B2: curación de las celdas
que faltan; B3: lisina como eje verificable) y el motor de FCR. B0 no calcula ninguna dieta: deja la
mesa donde se puedan sentar los demás.

---

## 1. Lo que se midió antes de decidir

Todo lo siguiente se recomputó del repo y de las BD vivas (`el_gallinero` en solo lectura, `gallinero_ci`
en 5433):

- El maestro tiene **126 filas**: 117 `row_role='alimento'`, 8 `condicion`, 1 `referencia`; 84 `base_label`
  distintos entre las ofrecidas. Los ids son `IG-001` a `IG-126`, contiguos, sin huecos.
- **Solo un archivo escribe la tabla**: `scripts/load-feed-master-csv.ts:385` es el único `insert` de
  `feed_master_items` del código. No existe ruta ni pantalla que la modifique. Curar una celda hoy significa
  editar `docs/Catalogos/Catalogo Alimentos.csv` con `scripts/apply-feed-master-curation.ts`, recargar, y
  regenerar `db/seed/feed-master-canonical.sql`. Tres copias de la misma tabla viven en git.
- **La mitad del trabajo ya está hecha: la lectura ya es DB-first.** `getFeedMasterSnapshot()` lee de
  `controlDb` filtrando `status='published'` (`src/lib/feeding/feed-master-repository.ts:119-123`), ante
  tabla vacía devuelve `source: "database_empty"` sin fallback silencioso a datos rancios (:125-130), cachea
  60 s y exporta `invalidateFeedMasterCache()` (:48-52), y `seedFeedMasterIfEmpty()` (:156) siembra desde el
  dump **solo cuando la tabla está vacía**. Lo que falta no es el lado de lectura: es el de escritura.
- Permisos medidos en `el_gallinero`: `feed_master_items` tiene **RLS apagado y ninguna columna `farm_id`**
  (es tabla de plataforma, a diferencia de `catalogos`, `finance_capex_items` y `feed_inventory`, que tienen
  RLS forzado). `gallinero_tenant_role` tiene SELECT y nada más sobre ella; `gallinero_control_role` tiene
  INSERT/UPDATE/DELETE/SELECT. El único rol con BYPASSRLS es `admin`. ⇒ la edición va por el pool de control.
- Precedentes vivos que este spec copia y no reinventa: siembra única con rechazo 409 y la frase «la
  curaduría vive en la base de datos» (`src/app/api/superadmin/conceptos-maestros/seed/route.ts:16-24`),
  edición por UI (`src/app/api/superadmin/conceptos-maestros/route.ts:312` y `:417`), pantalla
  `src/app/(app)/configuracion/conceptos-maestros/`, escritura entre granjas desde una ruta de plataforma
  (`runWithFarmContext(farm.id, () => db.transaction(...))`, `src/app/api/superadmin/granjas/route.ts:518`
  y `:562`), alineación de bodegas por granja (`alignFarmFeedsToStandardCatalog`, invocada en
  `src/app/api/produccion/alimentacion/alinear-catalogo/route.ts:17`), test que prohíbe que un maestro
  vuelva a vivir en el código (`tests/finance-no-embedded-master.test.ts`), y instantánea propia del histórico
  (`daily_closures.summary_snapshot`, `src/db/schema.ts:1652-1667`).
- **`status` no es una columna muerta** — la corrige este spec sobre lo afirmado en la conversación:
  `feed-master-repository.ts:122` la filtra. Hoy las 126 filas valen `published`. Es, por tanto, el hogar
  natural de la baja lógica: no se necesita una columna nueva.
- `formulation_status` (116 `NO VALIDADA`, 10 `NO USAR`) sí es carga muerta: la produce el cargador
  (`scripts/load-feed-master-csv.ts:105,242,291,362`), la copia el repositorio
  (`src/lib/feeding/feed-master-repository.ts:81`), la tipa y la expone el catálogo
  (`src/lib/feeding/standard-feed-catalog.ts:43,322,459`) y la fijan los tests
  (`tests/feed-catalog-grouping.test.ts:44`), pero **ninguna rama del código la lee para decidir algo**.
  Son cuatro columnas diciendo «esto no se usa»: `status` (ciclo de vida), `sanitary_status` (semáforo ICA,
  con CHECK), `formulation_status` (sin lector) y `row_role` (rol editorial, con CHECK).
- El hueco nutricional que la curación tiene que resolver es angosto y conocido: sobre las 117 filas
  ofrecidas, el núcleo `MS + EM>0 + PB + Ca` lo tienen **20 filas / 7 alimentos** (maíz, sorgo, trigo, avena,
  cebada, arroz+salvado, soya); agregar fósforo disponible baja a **8 filas** y agregar lisina no baja nada:
  **son las mismas 8 filas**. Faltan tres celdas para que una dieta con mineral deje de devolver nulos:
  `% MS` de IG-117 (fosfato dicálcico), `% MS` de IG-114 (conchilla) y `P disponible` de IG-117. La
  agregación todo-o-nada de `src/lib/feeding/ration.ts:84-93` amplifica ese hueco: una sola línea sin `% MS`
  anula los cinco ejes de la ración completa.
- **Las 37 bodegas reales de esta granja están ligadas al maestro pero sin la marca de derivación.** Medido en
  `el_gallinero` y vuelto a medir el 2026-12-26:
  37 filas de `feed_inventory` con `standard_catalog_id` válido y **0** con `derivedFromMaster` no vacío en
  `nutrition_profile`. Consecuencia directa, y hay que decirla antes de programar: **la propagación, el día
  que se estrene, no toca ninguna fila viva.** Ningún número que hoy ve el usuario va a cambiar solo. Esto no
  es un defecto de B0 sino el ruling B-2 de A (las bodegas creadas antes de la marca no tienen origen
  registrado), y significa que el mecanismo se valida con fixtures y empieza a operar sobre las bodegas
  creadas o re-guardadas a partir de ahora. Un test que afirme «propagó y avisó» sin fixture propio estaría
  mintiendo por vacío.

## 2. Decisiones ya tomadas (con su porqué)

| Decisión | Razón |
|---|---|
| Edición solo de plataforma, sin overrides por granja | Dictamen del usuario. A ya dejó el contrato «esto lo midió la granja» a nivel de bodega (`derivedFromMaster`); abrir correcciones por granja sobre el maestro duplicaría la verdad con otra tabla. |
| Superficie **completa**: alta, edición y baja | Dictamen del usuario. Editar solo celdas deja el alta en el CSV y mantiene dos verdades vivas. |
| `status` es el ciclo de vida (`published` / `retirada`), no se crea columna nueva | Ya la filtra el repositorio. Una columna nueva sería la quinta «no se usa». |
| `formulation_status` se retira | Sin lector de rama y duplicado de `sanitary_status` con vocabulario distinto. Retirarla ahora evita que alguien le dé un significado por accidente. |
| Baja lógica + propagación condicionada + aviso a la granja | Dictamen del usuario. La baja física rompería los vínculos existentes (no hay FK: quedó diferida a B) y borraría historial; la propagación sin aviso reescribe en silencio lo que el granjero ve. |
| La propagación **solo** toca celdas aún declaradas `derivedFromMaster` cuyo valor coincide con el `valor_antes` | El segundo candado es lo que hace segura la reescritura: si el número de la bodega ya no era el del maestro, no se toca, aunque la lista lo declare. |
| Los cierres pasados no se recalculan | `daily_closures.summary_snapshot` guarda su propia instantánea; el aviso cambia el futuro, no el registro cerrado. |
| Historial por celda en tabla nueva, escrita en la misma transacción | Sin `valor_antes` no se puede contar a una granja qué cambió, y sin estar en la misma transacción el UPDATE puede commitearse solo. |
| CSV degradado a semilla única, con rechazo 409 al re-sembrar | Es el patrón del maestro financiero, probado y documentado en el propio código. |
| Los vocabularios cerrados se mudan a un módulo neutro | `FEED_FRACTION_VALUES` y `FEED_STATE_VALUES` no tienen CHECK en la BD (ruling A-3); los impone el cargador. Si el cargador deja de escribir, la garantía se va con él en silencio. |
| `id` inmutable y autoasignado por el servidor | `IG-###` es la llave que citan las bodegas de todas las granjas; permitir editarla o elegirla es el único modo de romper el historial. |
| Ninguna celda nutricional se guarda sin fuente | Regla A-10 del sub-proyecto A, aplicada en el formulario: se puede guardar vacío, no se puede guardar inventado. |

## 3. Modelo de datos

Migración **`drizzle/0061_feed_master_lifecycle_and_history.sql`**, registrada en
`ORDERED_MIGRATION_SCRIPTS` (`src/db/migrate-prod.ts:57`) junto a las otras de catálogo de referencia.

```sql
ALTER TABLE "public"."feed_master_items"
  ADD CONSTRAINT "feed_master_items_status_chk"
  CHECK ("status" IN ('published', 'retirada'));

ALTER TABLE "public"."feed_master_items" DROP COLUMN "formulation_status";

CREATE TABLE "public"."feed_master_edits" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "master_id" varchar(20) NOT NULL,
  "column_name" varchar(60) NOT NULL,
  "value_before" text,
  "value_after" text,
  "edited_by" uuid REFERENCES "public"."users"("id") ON DELETE SET NULL,
  "source_cited" text,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX "feed_master_edits_master_idx" ON "public"."feed_master_edits" ("master_id", "created_at");

CREATE TABLE "public"."feed_master_notices" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "farm_id" uuid NOT NULL,
  "master_id" varchar(20) NOT NULL,
  "column_name" varchar(60) NOT NULL,
  "value_before" text,
  "value_after" text,
  "bodegas_afectadas" integer NOT NULL DEFAULT 0,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "ack_at" timestamptz
);
CREATE INDEX "feed_master_notices_farm_idx" ON "public"."feed_master_notices" ("farm_id", "ack_at");
```

`feed_master_items.id` es PRIMARY KEY `varchar(20)` con CHECK de formato `^IG-[0-9]{3}$` (ya existente,
`src/db/schema.ts:2013`), y aun así las dos tablas nuevas **no** declaran FK hacia él: el historial y el
aviso tienen que sobrevivir a la fila que describen, y una FK convertiría ese deseo en un borrado en cascada
o en un bloqueo de baja. Longitudes y defaults se ajustan en la tarea al contraste real con
`information_schema`, no a la inversa.

**Políticas y permisos de `feed_master_notices`.** Es la única tabla nueva que mira a la granja, así que
copia lo que ya hace `feed_programs`: `tenant_isolation_policy` para el rol de tenant (filtro por
`current_setting('app.current_farm_id')`) y una segunda política `USING (true) WITH CHECK (true)` a nombre
del rol de control, en el estilo de `lifecycle_purger_scope`. Sin esa segunda política, el rol de control no
puede escribir el aviso aunque tenga grants, porque RLS está *forzado* y ningún rol tiene BYPASSRLS salvo
`admin`.

**Y ningún grant de escritura del tenant sobre `feed_master_edits` (C-3).** El párrafo de arriba habla de
políticas y calla los grants, que es donde el diseño choca contra un pin preexistente: `feed_master_edits` no
tiene columna `farm_id`, así que entraría en el inventario de `tests/reference-catalog-privileges.test.ts:118`
(«la única tabla global que el tenant puede escribir es `farms`», `expect(res.rows).toEqual([{ relname: "farms",
relrowsecurity: true }])`). Como `drizzle/0001:169` dejó `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL`,
toda tabla nueva nace escribible por el pool de runtime: la migración tiene que `REVOKE ALL` de los dos lados.
Lo ejecutado en `drizzle/0061:53-70`: `SELECT, INSERT, UPDATE, DELETE` al rol de control en ambas tablas,
`REVOKE ALL` al de granja, y en `feed_master_notices` una reapertura medida —solo `SELECT, UPDATE`, para que la
granja vea sus pendientes y estampe `ack_at`; nunca inserta su propio aviso ni toca historia. Un grant de más aquí
no rompe una prueba nuestra: rompe la del bloqueo de los catálogos de referencia.

**Radio de impacto de retirar `formulation_status`** (todo va en la misma tarea, no en tres):
`src/db/schema.ts:2012`, `src/lib/feeding/feed-master-repository.ts:81`,
`src/lib/feeding/standard-feed-catalog.ts:43,322,459`, `scripts/load-feed-master-csv.ts:105,242,291,362`,
`tests/feed-catalog-grouping.test.ts:44` y la regeneración de `db/seed/feed-master-canonical.sql`.
Los cuatro tests de catálogo de referencia (`reference-catalog-migrations`, `reference-catalog-privileges`,
`reference-catalog-seed`, `reference-catalog-dumps`) se actualizan con la migración y los grants nuevos, en
el mismo commit que los introduce.

## 4. Contrato de escritura

Rutas: `POST /api/superadmin/maestro-alimentos` (alta), `PATCH /api/superadmin/maestro-alimentos/[ig]`
(edición de una fila), `DELETE` **no** existe; la baja es un `PATCH` que pone `status='retirada'`. Todas con
`withApiHandler`, `getSessionUser()` y `canManagePlatformTenants` (403 si no), sobre `controlDb`,
`force-dynamic`.

**Registrar la ruta en `src/lib/api-rbac.ts` (C-2, aprendido en la tarea 6).** Nada de lo de arriba autoriza
la ruta: `getApiPermission` decide por prefijo antes de llamar al handler y **devuelve `null` para una ruta no
catalogada**, y `hasApiPermission(null)` es rechazo. Una ruta nueva del maestro sin su `startsWithPath` queda
negada aunque el usuario sea administrador y el guard del handler esté bien. La entrada por prefijo
(`/api/superadmin/maestro-alimentos` → `settings:manage`) cubre además `[ig]/historial` y `avisos`. Lo que el
prefijo **no** resuelve es la asimetría de `avisos`: la granja necesita acusar recibo por la misma ruta, así
que el guard de plataforma se aplica por rama —solo en `?medir`, que recorre el padrón— y no a la entrada completa;
en el `PATCH` sí van las dos capas, porque RBAC de granja no alcanza para escribir una tabla global que leen
todas.

Whitelist editable: los diez campos nutricionales (`dry_matter_pct`, `crude_protein_dm_pct`,
`energy_kcal_kg_dm`, `calcium_dm_pct`, `available_phosphorus_dm_pct`, `total_phosphorus_dm_pct`,
`lysine_dig_dm_pct`, `met_cys_dig_dm_pct`, `fat_dm_pct`, `crude_fiber_dm_pct`), más `published_range`,
`field_verdict`, `field_sources`, `composition_reviewed_at`, `evidence_quality`, `source_url`,
`composition_notes`, `preparation`, `risks`, `state_note`, `sanitary_status`, `default_category`,
`default_feed_type`, `target_species_json`, `regional_names_json`, `description`, `image_url`,
`base_label`, `fraction`, `state`, `row_role`, `group`, `name`, `botanical_name`, `origin`, `status`.
Columnas fuera de la lista se **ignoran**, no se rechazan: el formulario no manda todo. `id` y `synced_at`
no son editables nunca.

Validación, reutilizando lo que ya existe en vez de crear un segundo estándar:

- Numéricos: `parseOptionalPercent` y `parseOptionalNutrientDecimal(..., { max: 9000 })` para EM, los mismos
  helpers y el mismo tope que la ruta de bodegas (`src/app/api/produccion/alimentacion/route.ts:42-60`). El
  maestro no puede quedar con un valor que una bodega rechazaría.
- Vocabularios: `FEED_FRACTION_VALUES`, `FEED_STATE_VALUES`, `FEED_ROW_ROLE_VALUES` importados del módulo
  neutro; un valor desconocido es 400 que lista los permitidos.
- Fecha de consulta y `composition_reviewed_at`: formato ISO, sin «hoy» implícito.
- Regla de decencia, no de bondad: si una columna nutricional pasa de vacío a valor y `source_url` +
  `composition_reviewed_at` de la fila no cubren esa columna en `field_sources`, la respuesta es 400 con el
  campo marcado. Una fila puede existir sin fuente; una celda curada no.

Concurrencia optimista: el cliente devuelve el `updatedAt` que leyó; si difiere, 409 con el valor actual. El
UPDATE lleva `updatedAt` en el `WHERE` (doble candado: la comprobación de la aplicación y la de la BD).

Transacción, en una sola y en este orden (C-4: el orden que se escribió acá se contradecía con su propia
justificación): leer la fila con `FOR UPDATE` → validar y calcular el diff por columna → UPDATE con
`updatedAt` truncado a milisegundos en el `WHERE` → **y solo si el UPDATE confirmó que tocó la fila**, insertar
un `feed_master_edits` por columna cambiada (con `valor_antes`, `valor_despues`, `edited_by`, `source_cited`) →
commit. Escribir la historia antes del UPDATE, como pedía esta línea, no era inocente: la rama de conflicto
devolvía desde el callback de la transacción, **devolver commitea**, y quedaban persistidas filas de
`feed_master_edits` describiendo un cambio que nunca ocurrió (`882a39c`, descubierto con prueba y no por
lectura). Con la historia detrás del UPDATE confirmado, el orden hace verdad la frase que el párrafo original
prometía: un fallo del UPDATE no deja auditoría huérfana. Después del commit: `invalidateFeedMasterCache()`.
Nunca antes: un cache invalidado antes del commit devuelve la fila vieja con cara de nueva.

El candado optimista son dos, no uno: la comparación en JS (`getTime()`, inmune a los microsegundos que
`toISOString()` trunca) entre la lectura y el UPDATE, y la comparación en la base dentro del `WHERE`. La
truncación a `date_trunc('milliseconds', …)` es obligatoria, no cosmética: la columna es `timestamptz` con
microsegundos reales (medido: `07:54:22.172349+00`) y el token que devuelve el `GET` es `toISOString()`, que
corta en tres decimales —un `eq` pelado nunca casaría y toda edición legítima devolvería 409—.

Alta: `id = "IG-" + (max(numerico) + 1)` con tres dígitos, calculado dentro de la misma transacción; la ruta
rechaza el `id` si viene en el cuerpo. Nace con `status='published'` y `row_role='alimento'`.

## 5. Propagación y aviso

Después del commit del maestro, fuera de su transacción:

1. Descubrir las granjas que pueden tener el `IG` en bodega. **Como se escribió acá no funciona** (C-1,
   medido en la tarea 7): el `SELECT DISTINCT farm_id FROM feed_inventory` hecho con el pool de control falla,
   porque `gallinero_control_role` no tiene privilegios sobre `feed_inventory`
   (`information_schema.role_table_grants` no tiene fila para ese par; `has_table_privilege` = `false`). Lo
   peor del caso es que **se prueba verde y falla afuera**: en `gallinero_ci` las migraciones y `controlDb`
   corren como el dueño de la BD, así que la consulta prohibida responde sin queja —el mismo accidente que
   advierte `drizzle/0058:5-11`—. Medido el 2026-12-26, el par `gallinero_control_role`/`feed_inventory` tiene
   0 filas de grant en **ambos** lados (`gallinero_ci` y `el_gallinero`): la diferencia no es el catálogo de
   privilegios, es con qué rol entra cada pool. Lo ejecutado: listar `farms` con `controlDb` —la única global
   que sí puede leer, `runtime_control_access USING (true)`— y, granja por granja, abrir
   `runWithFarmContext(farmId, …)` para buscar y tocar las bodegas ligadas. El costo es visitar el padrón
   completo por edición en vez de solo las ligadas: hoy son 2 filas en `farms` de `el_gallinero` —«Granja
   Iwagé» con 18 bodegas y «Demo GO offline» con 19, las 37 ligadas al maestro—. La alternativa era darle a la
   plataforma lectura de todo el inventario
   de todas las granjas, y se descartó por ampliar el radio de datos del rol de curatoría. El recorrido inverso
   tampoco sirve: `farms` tiene RLS *forzado* con `id = current_setting('app.current_farm_id')`, así que listar
   las granjas con el pool de granja devuelve **una** fila, no el padrón.
2. Por granja, dentro de `runWithFarmContext(farmId, () => db.transaction(...))`: en cada bodega ligada,
   por cada columna tocada, reemplazar el valor **solo si** la columna sigue listada en
   `nutrition_profile.derivedFromMaster` **y** el valor guardado coincide con `valor_antes` (comparación
   tras `round2`, que es la regla de A). Si la columna pasó a `retirada` o a `sanitary_status='NO USAR'`, no
   se borra nada: se deja el número y se avisa.
3. Si algo cambió, o si la fila se retiró o pasó a `NO USAR`, insertar un `feed_master_notices` con el
   conteo de bodegas tocadas.
4. Una granja que falla no detiene a las demás. La ruta responde
   `{ ok: true, propagadas: n, fallidas: [{ farmId, error }] }`. Nunca un 500 después de haber commiteado el
   maestro: eso dejaría el número curado sin propagar y sin registro de que faltó.

Idempotencia por construcción: el candado `valor_antes` hace que reintentar no reescriba ni duplique avisos.
Los reintentos son una nueva llamada a la misma ruta, no un estado pendiente.

**Criterio de aceptación honesto**, dado el hecho de §1 — medido otra vez el 2026-12-26 en solo-lectura sobre
`el_gallinero`: **37 bodegas ligadas al maestro (`standard_catalog_id` puesto) y 0 con la marca `nutrition_profile ? 'derivedFromMaster'`** —:
en la granja real de esta máquina la propagación no toca ninguna fila y no genera ningún aviso. La prueba de que
funciona vive en `gallinero_ci` con una bodega creada dentro del test con `derivedFromMaster` poblado. Si un
test de propagación pasa contra `el_gallinero`, sospechar: pasó porque no había nada que propagar.

## 6. Interfaz

- `src/app/(app)/configuracion/maestro-alimentos/page.tsx` con `_components/MaestroAlimentosTable.tsx`,
  espejo de `conceptos-maestros`: lista agrupada por `base_label` con un `Map` propio sobre
  `normalizeSearch(item.baseLabel ?? item.name)`, buscador, filtro por grupo y por `status`, y una fila de edición
  con las celdas nutricionales junto a su campo de fuente y fecha. No es pantalla de granja: el acceso está detrás
  de `canManagePlatformTenants`.
  *(Corregido al ejecutar, ruling D-24: la versión original decía «reusa `deriveFeedGroups`», y ni siquiera las
  cláusulas de esta frase eran compatibles entre sí. Medido en `standard-feed-catalog.ts:257-261`, esa función
  devuelve la **lista de cadenas** `item.group` —no grupos con sus filas, y por `group`, no por `base_label`—; y
  `groupFeedsByBase` (`feed-catalog-grouping.ts:191-196`) agrupa filas de **bodega** y descarta las no
  seleccionables, que es exactamente el defecto que el sub-proyecto A corrigió: una pantalla de curaduría tiene
  que mostrar las filas `condicion` y `referencia` para poder editarlas. Reutilizar cualquiera de las dos habría
  ocultado del maestro las filas que más necesitan curación.)*
- Alta de fila con `id` mostrado como asignado-por-el-sistema, no como campo.
- Baja con confirmación que dice el costo real antes de aceptar: «N bodegas ligadas en M granjas» —medido al
  abrir el diálogo, no después.
- Historial por fila: los últimos cambios de `feed_master_edits` en la ficha, con usuario y fecha.
- El aviso le llega a la granja en `/inicio` (que hoy consume el registro estático de `src/lib/novedades.ts`)
  con un bloque nuevo alimentado por `feed_master_notices` y botón «Entendido» que escribe `ack_at`.
- Errores como estado de campo: 400 de vocabulario o de fuente faltante pinta el campo, 409 de concurrencia
  muestra el valor actual al lado del que se intentó guardar. Ninguno es un toast genérico.

## 7. Destino del CSV, del cargador y del dump

- `docs/Catalogos/Catalogo Alimentos.csv` queda **congelado** como semilla de un solo arranque y deja de ser
  el instrumento de curación. No se borra del repo (es la procedencia del estado actual del maestro) pero se
  le declara inerte en `src/db/schema.ts` (comentario de `feedMasterItems`, sobre las columnas de agrupación) y
  en este spec.
  - **Por qué la declaración NO vive dentro del CSV (ruling D-28, medido sobre `436fee4`).** Un banner
    `# CONGELADO…` en la línea 0 es imposible sin romper tres cosas: `assertCsvShape`
    (`src/lib/feeding/feed-master-csv.ts`) exige que la columna 0 de la línea 0 sea `ID`; los vocabularios
    cerrados ya no se declaran ahí porque la ruta de escritura no puede depender del parser de un archivo
    congelado; y tres pruebas abren el archivo real y lo recorren línea por línea
    (`tests/feed-master-csv.test.ts`, `tests/feed-composition-provenance.test.ts` ×2,
    `tests/standard-feed-catalog-validation.test.ts`). Hoy el archivo tiene 0 líneas que empiecen por `#`: una
    comentario arriba tumbaría el cargador y esas tres suites. El congelamiento se declara en los dos lugares
    que sí se leen antes de tocar el dato —el schema y el spec— y el cargador lo repite en su `throw`. El CSV
    queda byte a byte igual; `tests/feed-master-no-embedded.test.ts` ancla las dos cosas: que la palabra
    `congelado` está en el schema y en el cargador, y que el archivo sigue sin líneas de comentario.
- `scripts/load-feed-master-csv.ts` pasa a importador de una sola vez: si la tabla tiene filas, aborta con el
  mismo mensaje y el mismo 409-conceptual del seed financiero («la curaduría vive en la base de datos»).
- `scripts/apply-feed-master-curation.ts` **se borra**. Su función pasa a ser la pantalla.
- `scripts/generate-reference-catalog-dumps.ts` se usa en el sentido inverso al que usó A: la BD curada es la
  fuente del dump (ya hace `SELECT *`, así que viaja solo). El hallazgo M-1 de A no era un defecto del
  generador sino que `gallinero_ci` está vacío de esa tabla; la tarea de B0 lo verifica y lo deja escrito.

## 8. Verificación

- `tests/feed-master-no-embedded.test.ts`, espejo de `finance-no-embedded-master.test.ts`: exige
  `scripts/apply-feed-master-curation.ts` borrado, que ninguna ruta de `src/` lea el CSV, que el cargador
  aborte sobre tabla no vacía, y que el dump sea regenerable desde la BD. Sin este guard la centralización se
  revierte sola.
- `tests/feed-master-write-route.test.ts` sobre `gallinero_ci`: alta con `IG-127` autoasignado; edición que
  deja `feed_master_edits` con antes/después/usuario; 409 de concurrencia; 400 de vocabulario desconocido;
  400 de celda con valor y sin fuente; `retirada` que saca la fila del snapshot sin borrarla.
- `tests/feed-master-propagation.test.ts`: los tres casos que importan, con fixtures propios —
  bodega con la celda declarada y coincidente → se actualiza y hay **un** aviso; bodega con la celda
  declarada pero el número ya distinto → intacta y sin aviso; bodega sin `derivedFromMaster` → intacta y sin
  aviso. Y el conteo: avisos duplicados tras reintentar = 0.
- `tests/feed-master-notices-ui.test.ts` (source-contract, el repo no tiene jsdom): anclas literales a la
  pantalla de edición, al diálogo de baja con conteo y al bloque de `/inicio`.
- Cada ancla nueva se rompe por mutación antes de commitear: si la prueba sigue verde con el fix revertido, la
  prueba no prueba nada.
- Efectos colaterales del repo, actualizados en el mismo commit que los provoca: `tests/prensa-novedades.test.ts:154`
  cuenta los archivos `tests/*.test.ts` (cada archivo nuevo sube ese número), `tests/navigation-coverage.test.ts`
  recorre los directorios de ruta, y los cuatro `reference-catalog-*` ven la migración, los grants y el dump.
- `npx tsc --noEmit` y `npx eslint` sobre los archivos tocados: salida 0. Suite completa con `--pool=forks`,
  máximo dos corridas por ejecución.
- **Verificaciones que no se podrán hacer y se declaran como tales**, igual que en A: las pruebas en navegador
  del formulario y del aviso quedan bloqueadas mientras el arnés e2e del repo esté inoperante
  (`docs/CI_GITHUB_ACTIONS.md:28`) y no haya credenciales de demo en una BD alcanzable. No se fabrican
  capturas ni se afirma «probado en pantalla».

## 9. Oleadas y criterios de cierre

| Oleada | Contenido | Cierre |
|---|---|---|
| W1 | Migración 0061 (CHECK de `status`, retiro de `formulation_status`, dos tablas, políticas y grants) + módulo neutro de vocabularios + ruta de escritura con auditoría. Sin pantalla. | Tests de ruta verdes sobre `gallinero_ci`; `reference-catalog-*` actualizados; dump regenerado. |
| W2 | Pantalla `configuracion/maestro-alimentos` (lista, alta, edición, baja con conteo, historial) + guard no-embedded + retiro del CSV del ciclo y borrado de `apply-feed-master-curation.ts`. | Un cambio de celda hecho por pantalla se ve en `/api/produccion/alimentacion/catalogo-estandar` en menos de 60 s sin tocar git. |
| W3 | Propagación + `feed_master_notices` + bloque en `/inicio` con acuse + curación desde la propia UI de las tres celdas de §1 (%MS de IG-114 e IG-117, P disponible de IG-117). | Las tres celdas curadas desde la pantalla, con fuente citada y su fila en `feed_master_edits`; los tres casos de propagación verdes con fixture. |

Se cierra B0 cuando: el maestro se puede curar de punta a punta sin abrir un archivo de git, cada cambio de
celda deja historial, la propagación y el aviso están probados con fixture (y consignado que sobre la granja
real hoy no tocarían nada), el CSV está declarado semilla inerte, el guard no-embedded está verde, y la suite
completa está verde.

## 10. Riesgos que este diseño no elimina

- **Una escritura de plataforma modifica datos de granja.** Es justo lo que se pidió, pero el poder existe a
  partir de ahora: la segunda política de RLS sobre `feed_master_notices` y el candado `valor_antes` son lo
  único que lo limita. Si alguien afloja el candado «sigue declarada derivada y coincide», la plataforma
  empieza a pisar números medidos por el granjero, y eso es un daño de confianza, no un bug.
- La propagación estrena sin datos vivos (37 bodegas ligadas al maestro, 0 con `derivedFromMaster`). Su primera
  aplicación real será sobre bodegas nuevas; hasta que no exista una en producción, el camino está probado pero
  no ejercitado.
- Retirar `formulation_status` toca 6 archivos y 4 suites de catálogo de referencia; si alguno de esos pins
  se actualiza «para que pase» sin entender por qué, se pierde el control que ese test ponía.
- Las 12 filas de concentrado comercial conservan su veredicto `no_generalizable`: ahora son editables por
  pantalla, lo que las hace más fáciles de llenar con un número inventado. La regla de fuente obligatoria por
  celda (§4) es el freno, y ese freno se puede mover desde la misma pantalla que edita el dato.
- `feed_inventory.standard_catalog_id` sigue sin FK (diferido de A). Una fila retirada del maestro deja
  vínculos vivos a propósito; si B quiere prometer «ninguna bodega cita un alimento retirado», eso es la FK
  que quedó pendiente, no algo que B0 resuelva.
- El aviso en `/inicio` es superficie de comunicación a usuarios: su redado debe ir en `CHANGELOG.md` y
  `src/lib/novedades.ts` sigue siendo espejo verificable, no un lugar donde afirmar lo que no está desplegado.
