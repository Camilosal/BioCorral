# Enriquecimiento y agrupación del catálogo de alimentos — diseño de la sub-proyecto A

> **Para los trabajadores del agente:** se ejecuta con `superpowers:subagent-driven-development` o
> `superpowers:executing-plans`, tarea por tarea. Este documento es el spec; el plan de tareas se
> escribe después, con `superpowers:writing-plans`, y no antes de que este spec sea aprobado.

**Objetivo:** convertir las 126 filas del maestro de alimentos en un catálogo creíble y utilizable:
agrupado por alimento y estado, con composición nutricional respaldada por fuente consultada, para
que un motor de formulación de dietas (sub-proyecto B) pueda afirmar algo sobre lo que come el animal.

**Arquitectura:** una sola migración sobre `public.feed_master_items` añade dos capas de columnas —
agrupación (alimento padre, fracción, estado, rol de la fila) y procedencia (fecha de consulta, rango
publicado, veredicto por campo, fuentes por campo)—. La curación vive en
`docs/Catalogos/Catalogo Alimentos.csv`, de ahí se carga a una BD de trabajo, y el dump canónico se
regenera. Ningún id `IG-###` cambia, porque el inventario de cada granja los referencia en
`feed_inventory.standard_catalog_id`.

**Stack:** PostgreSQL (drizzle, migraciones numeradas en `drizzle/`), TypeScript, `tsx` para scripts,
Vitest para contratos. Sin dependencias nuevas.

**Fuera de alcance:** el formulador de dietas, el motor de FCR previsto, la pantalla interna y la
herramienta pública. Esos son el sub-proyecto B, con spec propio, que no empieza hasta cerrar A.

---

## 1. Lo que se midió antes de decidir

Todo lo siguiente se recomputa del repo y de las fuentes vivas:

- `db/seed/feed-master-canonical.sql` y `docs/Catalogos/Catalogo Alimentos.csv` tienen **126 filas**
  (el dump se genera desde la BD curada; el CSV es el origen del cargador).
- **126 filas son 85 bases** distintas por botánico y grupo: 23 alimentos aparecen desdoblados y esas
  variantes son **64 de las 126 filas**. El usuario tiene razón: no son 126 alimentos.
- Cobertura de composición hoy (sobre 126): `MS %` 44, `PB % MS` 44, **`EM kcal/kg MS` 7**,
  `Ca % MS` 17, `Lis dig % MS` 5, `Met+Cys dig % MS` 5, `P disp % MS` 4, `Fibra % MS` 6.
- Las dos columnas de costo del CSV están **vacías en las 126 filas**; el costo real de una granja vive
  en `feed_inventory.cost_per_unit`, que se recalcula con promedio ponderado en
  `src/app/api/finanzas/finanzas/route.ts:541`.
- Estado para formulación: 116 `NO VALIDADA`, 10 `NO USAR`. Calidad de evidencia repartida en 16
  etiquetas, con 47 filas `SIN PERFIL` y 16 `ETIQUETA PENDIENTE`.
- Las 126 filas ya traen `URL fuente`: 95 Feedipedia, 12 feedtables.com (INRAE/CIRAD-AFZ), 9 Hy-Line,
  y el resto Merck, FAO, INIA, Aviagen y un artículo de PMC.
- Las fuentes son alcanzables desde esta máquina (Feedipedia 200, feedtables 200) y **no todas dan lo
  mismo**: feedtables publica tablas con energía por especie y aminoácidos digestibles; Feedipedia, para
  un alimento no convencional como la larva BSF, publica rangos en prosa (MS 35–45 %, PB 40–44 % MS,
  Ca 5–8 % MS, AMEn 16,60 MJ/kg MS integral y 12,15 desgrasada) y casi nunca aminoácidos digestibles.
- Una granja arranca con **19 alimentos que sí tienen proteína y energía**
  (`src/lib/feeding/default-tenant-seed.ts:61`), así que la capa interna de B puede formular antes que
  la pública; este spec no depende de eso, lo registra.

## 2. Decisiones ya tomadas (con su porqué)

| Decisión | Razón |
|---|---|
| A primero, B después | Con 7 ingredientes que tengan energía no se formula una dieta honesta. |
| Agrupación en **columnas de la misma tabla**, no tabla padre | Los `IG-###` ya están referenciados por el inventario de las granjas; una normalización con FK exigiría relleno retrospectivo, cambios en builders, ficha, API y tests antes de aportar nutrición. |
| Los ids y las filas no se borran ni se fusionan | Borrar una fila rompe referencias y borra historial. Lo que hoy es una «condición sanitaria» deja de ofrecerse como alimento, pero sigue existiendo como fila con rol `condicion`. |
| Trazabilidad en columnas nuevas, no en texto libre | La ficha del alimento debe poder decir «energía: 3 660 kcal/kg MS, tabla INRAE, consultada el 2026-12-24» sin parsear prosa. |
| Cero valores de memoria | Ningún número entra sin haberlo leído de la fuente en la misma sesión de trabajo. |
| Citas en tono positivo, no con advertencias rojas | Decisión de producto: se nombra la fuente y la fecha, sin carteles que suban la incertidumbre percibida. Esto no autoriza afirmar una verificación que no existe: `formulation_status` conserva su valor real. |

## 3. Modelo de datos

Migración **`drizzle/0060_feed_master_grouping_and_provenance.sql`**, registrada en
`ORDERED_MIGRATION_SCRIPTS` (`src/db/migrate-prod.ts:56`). No toca permisos: el candado de
`drizzle/0057_reference_catalogs_write_lock.sql` es a nivel de tabla, no de columna.

```sql
ALTER TABLE "public"."feed_master_items"
  ADD COLUMN "base_label" varchar(120),
  ADD COLUMN "fraction" varchar(60),
  ADD COLUMN "state" varchar(60),
  ADD COLUMN "row_role" varchar(24) NOT NULL DEFAULT 'alimento',
  ADD COLUMN "state_note" text,
  ADD COLUMN "composition_reviewed_at" date,
  ADD COLUMN "published_range" text,
  ADD COLUMN "field_verdict" text,
  ADD COLUMN "field_sources" jsonb;

ALTER TABLE "public"."feed_master_items"
  ADD CONSTRAINT "feed_master_items_row_role_chk"
  CHECK ("row_role" IN ('alimento', 'condicion', 'referencia'));
CREATE INDEX "feed_master_items_base_label_idx" ON "public"."feed_master_items" ("base_label");
```

Vocabularios cerrados y con ejemplo real de la fila que los usa:

- `base_label`: el alimento padre como lo nombraría quien lo compra — *Maíz, Soya, Larva BSF, Yuca,
  Papa, Lombriz roja, Arroz, Girasol, Concentrado comercial*. Las 12 filas de «Formulación comercial»
  **no** comparten padre útil: cada una es un producto distinto según su etapa, así que su `base_label`
  es el propio producto (*Concentrado ponedoras*, *Concentrado prepostura*), no «Balanceado».
- `fraction`: `grano`, `plántula`, `harina`, `torta`, `salvado`, `semilla`, `raíz`, `tubérculo`, `rizoma`,
  `cormo`, `hoja`, `tallo`, `larva`, `prepupa`, `lombriz`, `pulpa`, `fruto`.
- `state`: `fresco`, `seco`, `molido`, `partido`, `germinado`, `cocido`, `crudo`, `deshidratado`,
  `desgrasado`, `integral`, `pelado`, `tratado`, `sin_tratar`, `hidropónico`, `ensilado`, `peletizado`.
- `row_role`:
  - `alimento` — se puede elegir y formular.
  - `condicion` — no es una opción de alimentación sino la advertencia pegada a un estado: IG-046
    *Papa cruda verde o brotada* (solanina), IG-036 *Yuca sin tratar* (HCN), IG-027 *Soya cruda*
    (inhibidores de tripsina). Aparece como nota del padre, nunca en el listado de alimentos.
  - `referencia` — fila que existe para documentar un valor sin habilitar su uso: IG-037
    *Yuca raíz fresca – referencia SIN habilitar*.
- `state_note`: el texto del tooltip — qué cambia frente al estado base y cuándo conviene. Se escribe
  para el productor, sin jerga de base de datos.

Campos nutricionales que se rellenan, todos en **base materia seca** como hoy: `dry_matter_pct` (esta
sola, tal cual), `crude_protein_dm_pct`, `energy_kcal_kg_dm`, `calcium_dm_pct`,
`available_phosphorus_dm_pct`, `total_phosphorus_dm_pct`, `lysine_dig_dm_pct`, `met_cys_dig_dm_pct`,
`fat_dm_pct`, `crude_fiber_dm_pct`. No se añade ningún nutriente nuevo a la tabla en A.

## 4. Contrato de honestidad por campo

Cada celda recibe uno de tres veredictos, y el veredicto se guarda en `field_verdict` (literal compacto,
por ejemplo `EM: tabla; Lis: no generalizable (forraje); Ca: rango 5-8% MS`):

1. **`tabla`** — la fuente publica el valor para ese alimento y esa especie. Entra el valor exacto.
2. **`rango`** — la fuente publica un intervalo. Entra el punto medio y el intervalo literal va en
   `published_range`; `evidence_quality` pasa a `PROXY` o `TABLA PARCIAL`, que es el vocabulario que el
   catálogo ya usa hoy.
3. **`no_generalizable`** — el valor depende del lote, del fabricante o del proceso: los 12
   concentrados comerciales y los subproductos sin perfil. La celda queda **NULL con la razón escrita**.
   Este veredicto es un resultado válido del proyecto, no un fracaso: el propio catálogo ya lo pide
   («no generalizar MS, aminoácidos ni calcio; confirmar etiqueta»).

Reglas de investigación, sin excepciones:

- Se abre la fuente y se copia de la página, con `source_url`, `composition_reviewed_at` y, si difiere
  de la URL de la fila, el destino concreto en `field_sources`
  (`{"energy": "feedtables.com/content/maize (INRAE/CIRAD-AFZ)", "lysine": "…"}`).
- Conversión explícita cuando la fuente da MJ: `kcal = MJ × 238.846`, y la nota registra el factor.
- Si dos fuentes discrepan, se conserva **la más conservadora** para el uso aviar y se anotan las dos.
- Los 44 valores existentes de MS y PB se **contrastan** contra su fuente citada; solo se cambian si la
  fuente dice otra cosa, y cada cambio queda dicho en `composition_notes`.
- No se completa un hueco con el valor de un alimento parecido. Interpolar está prohibido, y es justo lo
  que el catálogo advierte hoy entre maíz amarillo y blanco, o entre BSF integral y desgrasada.

Consecuencia registrada para B: un formulador no podrá armar una dieta solo con concentrado comercial.
O usa ingredientes con perfil, o quien formula escribe los datos de su etiqueta.

## 5. Curaduría, carga y propagación

- El CSV gana cinco columnas al final — `Base`, `Fracción`, `Estado`, `Rol`, `Nota de estado` — y cuatro
  de procedencia — `Fecha consulta`, `Rango publicado`, `Veredicto por campo`, `Fuente por campo` —.
  Sigue en latin-1, siguen 126 filas, y `scripts/load-feed-master-csv.ts` amplía su mapeo. Los anchos de
  las columnas nuevas se miden contra los datos reales antes de fijarlos, como ya hace ese script.
- Las columnas de costo del CSV siguen descartándose: el costo pertenece a la granja.
- Flujo de carga (nunca contra `el_gallinero`): CSV → BD de trabajo con `NODE_ENV=test` →
  `npx tsx scripts/load-feed-master-csv.ts` → `npx tsx scripts/generate-reference-catalog-dumps.ts` →
  dump regenerado en el commit. Como el generador hace `SELECT *`, las columnas nuevas viajan solas;
  el `ON CONFLICT (id) DO NOTHING` del seed significa que el dump nunca pisa curación previa en BD.
- Propagación a granjas: `src/lib/feeding/catalog-alignment.ts:192` llena la composición del inventario
  cuando la granja tiene NULL y respeta lo confirmado. Enriquecer el catálogo, entonces, empieza a
  llenar datos reales de granja. Se asume a propósito y se consigna en `CHANGELOG.md`; la ficha del
  alimento pasa a mostrar fuente y fecha de consulta para que el número nuevo tenga de dónde viene.

## 6. Interfaz afectada por la agrupación

Dentro de A solo se hace lo que la agrupación exige, no el formulador:

- `src/components/feeding/FeedSearchPicker.tsx`: agrupa por `base_label`, muestra el estado como
  segundo nivel, y **no ofrece** las filas con `row_role = 'condicion'` ni `'referencia'` como alimento
  seleccionable (aparecen como nota del padre).
- `src/components/feeding/FeedFichaModal.tsx`: bloque *Alimento y estado* (base, fracción, estado,
  `state_note`) y bloque *De dónde sale cada valor* (fuente, fecha, veredicto, rango publicado). Un valor
  NULL muestra el motivo del veredicto en lugar de un guion mudo.
- Donde hoy se consulta el maestro —`src/app/(app)/inventarios/alimentacion/_components/AlimentacionInventoryClient.tsx`,
  `src/app/(app)/almacen/page.tsx` y `src/app/(app)/produccion/_components/AlimentacionTab.tsx`— rige el
  mismo criterio de agrupación: alimento primero, estado después.

## 7. Verificación

- `tests/feed-master-repository.test.ts` (126 filas, round-trip, reseed, paridad del dump),
  `tests/standard-feed-catalog-validation.test.ts` (126 ítems, IG-015 = 3660),
  `tests/reference-catalog-migrations.test.ts` y `tests/reference-catalog-privileges.test.ts` siguen
  verdes; si un valor investigado contradice un pin, el pin se actualiza **a sabiendas** y la razón
  queda en el mensaje del commit.
- Test nuevo `tests/feed-composition-provenance.test.ts`:
  1. todo valor no nulo de los diez campos tiene `composition_reviewed_at`, `source_url` y
     `field_verdict` en su fila;
  2. ninguna fila con rol `condicion` o `referencia` queda seleccionable como alimento en el picker;
  3. **piso de cobertura por campo** fijado al número real alcanzado al cerrar (para que no pueda
     retroceder sin romper el test);
  4. las 12 filas de concentrado comercial conservan su veredicto `no_generalizable` — pin de
     honestidad contra el optimismo de relleno;
  5. round-trip del dump incluyendo las columnas nuevas.
- `npx tsc --noEmit` en cero; suite completa con `--pool=forks --maxWorkers=2`, máximo dos corridas por
  ejecución y re-corrido aislado `--maxWorkers=1` antes de culpar a un rojo conocido por contienda.

## 8. Oleadas y criterios de cierre

| Oleada | Contenido | Cierre |
|---|---|---|
| D1 | Migración 0060 + columnas del CSV + mapeo del cargador + los **42 que sostienen una ración**: cereales y semillas (20), minerales y aditivos (6), recuperados y subproductos (7), insectos y anélidos (9). | Dump regenerado, tests verdes, picker y ficha agrupando. |
| D2 | **31 filas**: raíces y tubérculos (19) y balanceados (12, que cierran con su veredicto `no_generalizable` y su razón). | Cobertura publicada por campo. |
| D3 | **53 filas**: hojas y forrajes (28), hortalizas y verduras (16), frutas (9). | Catálogo completo con veredicto en cada campo. |

Se cierra A cuando: las 126 filas tengan rol y padre definidos, cada campo nutricional tenga veredicto
con su fuente o su razón explícita de ausencia, el dump y su round-trip estén regenerados, la suite esté
verde, y la cobertura por campo quede publicada en `docs/plan-contenido-biocorral.md` con el antes y el
después (hoy: EM 7/126, Ca 17/126, lisina 5/126, P disponible 4/126).

## 9. Riesgos que este diseño no elimina

- Los valores de tabla son promedios de composición publicada, no el análisis del lote de la granja: la
  referencia que manda sigue siendo la etiqueta del saco o un análisis propio, y la app debe permitir
  escribirlo por encima del valor curado.
- Los forrajes y subproductos locales tienen composición muy dependiente de la variedad, el corte y el
  momento de cosecha: muchos cerrarán en `rango` o `no_generalizable`, y ese es el resultado correcto.
- Aminoácidos digestibles para aves probablemente solo sean citables en una fracción del catálogo (la
  aviar convencional). B no podrá juzgar lisina de un forraje, y no debe intentarlo.
- El `Estado para formulación` real (116 `NO VALIDADA`) no cambia por rellenar celdas: enriquecer
  composición no certifica el catálogo, y la página de normativa lo seguirá diciendo.
