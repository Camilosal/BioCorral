-- drizzle/0074_unica_fuente_nutricional.sql
-- El maestro deja de estar copiado en la despensa. Una fila, un número.
--
-- POR QUÉ EXISTE (medido sobre `el_gallinero`, 29-dic-2026, antes de tocar nada).
-- `feed_inventory` guardaba los ocho nutrientes en tres sitios a la vez: las columnas espejo, la copia dentro de
-- `nutrition_profile` y —cuando la fila venía del maestro— el número que ya vive en `feed_master_items`. Las 37
-- filas vinculadas de la base local llevaban las tres copias y ninguna declaraba ser copia: 0 de 37 marcaban
-- `nutrition_profile.derivedFromMaster`, de modo que el mecanismo de propagación (feed-master-propagation.ts)
-- nunca las actualizó. El resultado medido fueron cifras desviadas sin dueño: 37 espejos de materia seca contra
-- el maestro, 36 de energía y 37 de calcio —el 97 % de los valores duplicados— con desacuerdos reales en 27 filas
-- de MS, 28 de energía y 24 de calcio. Ese fue el origen de los enredos que la calculadora reportaba como huecos.
--
-- QUÉ HACE.
-- 1. Borra las dos tablas que existían para vigilar las copias.
-- 2. Deja vacías (`NULL`) las celdas espejo que solo repetían al maestro: vínculo activo, el maestro publica un
--    número en ese campo y la granja no lo declaró propio. No se pierde información —el lector la toma del
--    maestro—; se elimina el duplicado que podía desviarse.
-- 3. Idem dentro de `nutrition_profile` y de `profile_source`: lo que se borra es el número y su etiqueta de
--    «copiado del catálogo», no lo que la granja digito.
--
-- LO QUE NO TOCA, y por qué.
-- - Las filas sin `standard_catalog_id`: son ingrediente propio de la finca, el espejo es su única fuente.
-- - Las filas de una granja que ya no existe (`farms` no tiene la fila): el guard de ciclo de vida
--   (`drizzle/0044`) rechaza cualquier escritura sobre ellas con `FARM_LIFECYCLE_FARM_MISSING`, y no hay lector
--   que las vaya a usar — midido en `gallinero_ci`, 103 de las 1268 filas vinculadas vivían así después de que
--   las pruebas borraran sus granjas dejando la despensa. Limpiarlas sería romper la migración por datos huérfanos.
-- - Los nutrientes que el maestro no publica: 27 de las 75 filas compatibles con herbívoros traen energía vacía.
--   Esos espejos son el dato que la finca compró y digito; borrarlos convertiría un ingrediente formulable en
--   descartado (medido: el grupo de candidatos de cuy y conejo caía de 47 a 45).
-- - `profile_source` con `ficha`, `ficha_convertida`, `declarada`, `asumida_por_humedad`: afirman algo que la
--   granja hizo, no una copia. `ficha_convertida` (5 filas) es proteína tal cual convertida a base seca a partir
--   de un número digito en la ficha; el lector la sigue honrando por el prefijo `ficha`.
-- - Las filas que no cambian nada: el `WHERE` final deja fuera lo que ya estaba limpio, para no reescribir 1268
--   filas ni mover `updated_at` de las que no tienen copia que borrar.
--
-- QUÉ SE PIERDE, y por qué se acepta.
-- La tabla de historia permitía responder «quién puso 89,00 y cuándo». Se va con su panel: el maestro es una
-- referencia curada con nombre de fuente y fecha de consulta EN LA MISMA FILA (`source_url`, `field_sources`,
-- `composition_reviewed_at`), que es la pregunta que sí se hacía. La otra —quién tecleó qué— quedaba en un log que
-- nadie leía y que costaba RLS, grants, un candado contra escrituras a medias y cuatro pruebas de esquema.
-- Si algún día hace falta, se reconstruye desde el CSV de curación (`docs/Catalogos/Catalogo Alimentos.csv`) y su
-- historial de git, que es donde realmente se discutieron los números.

BEGIN;

-- 1. Las dos tablas de contabilidad de las copias. RLS, políticas, triggers y grants caen con ellas.
--    `feed_master_notices` era la bandeja de «el maestro cambió, revisa tu copia»; sin copias no hay qué avisar.
--    `feed_master_edits` guardaba una fila por celda curada. Medido en `el_gallinero`: 0 lecturas fuera del panel
--    de historial de la pantalla del maestro, y ese panel ya no está. Nadie las consultaba y cada `PATCH` escribía
--    una fila más que había que mantener con grants, políticas de RLS, candados y su propia prueba de integridad.
DROP TABLE IF EXISTS "public"."feed_master_notices";
DROP TABLE IF EXISTS "public"."feed_master_edits";

-- 2. Espejos que repetían al maestro.
--    `NOT (src LIKE 'ficha%')` es lo que deja intacta la firma de la granja. El `IS DISTINCT FROM` del lado del
--    maestro cubre tanto el número publicado como el NULL del maestro que aún no tiene valor curado.
WITH maestro AS (
  SELECT m.id, m.dry_matter_pct, m.crude_protein_dm_pct, m.energy_kcal_kg_dm, m.calcium_dm_pct,
         m.available_phosphorus_dm_pct, m.total_phosphorus_dm_pct, m.crude_fiber_dm_pct, m.fat_dm_pct,
         m.lysine_dig_dm_pct, m.met_cys_dig_dm_pct, m.max_inclusion_pct
    FROM "public"."feed_master_items" m
),
objetivo AS (
  SELECT f.id,
         (f.dry_matter_pct              IS NOT NULL AND maestro.dry_matter_pct              IS NOT NULL AND NOT COALESCE(f.profile_source->>'dryMatterPct','')             LIKE 'ficha%') AS l_ms,
         (f.crude_protein_pct           IS NOT NULL AND maestro.crude_protein_dm_pct        IS NOT NULL AND NOT COALESCE(f.profile_source->>'crudeProteinDmPct','')         LIKE 'ficha%' AND COALESCE(f.protein_basis,'ms') = 'ms') AS l_pc,
         (f.crude_protein_dm_pct        IS NOT NULL AND maestro.crude_protein_dm_pct        IS NOT NULL AND NOT COALESCE(f.profile_source->>'crudeProteinDmPct','')         LIKE 'ficha%') AS l_pdm,
         (f.energy_kcal_kg_dm           IS NOT NULL AND maestro.energy_kcal_kg_dm           IS NOT NULL AND NOT COALESCE(f.profile_source->>'energyKcalKgDm','')            LIKE 'ficha%') AS l_en,
         (f.calcium_dm_pct              IS NOT NULL AND maestro.calcium_dm_pct              IS NOT NULL AND NOT COALESCE(f.profile_source->>'calciumDmPct','')              LIKE 'ficha%') AS l_ca,
         (f.available_phosphorus_dm_pct IS NOT NULL AND maestro.available_phosphorus_dm_pct IS NOT NULL AND NOT COALESCE(f.profile_source->>'availablePhosphorusDmPct','') LIKE 'ficha%') AS l_p,
         (f.crude_fiber_dm_pct          IS NOT NULL AND maestro.crude_fiber_dm_pct          IS NOT NULL AND NOT COALESCE(f.profile_source->>'crudeFiberDmPct','')           LIKE 'ficha%') AS l_fb,
         (f.lysine_dig_dm_pct           IS NOT NULL AND maestro.lysine_dig_dm_pct           IS NOT NULL AND NOT COALESCE(f.profile_source->>'lysineDigDmPct','')            LIKE 'ficha%') AS l_li,
         (f.met_cys_dig_dm_pct          IS NOT NULL AND maestro.met_cys_dig_dm_pct          IS NOT NULL AND NOT COALESCE(f.profile_source->>'metCysDigDmPct','')            LIKE 'ficha%') AS l_mc,
         (f.max_inclusion_pct           IS NOT NULL AND maestro.max_inclusion_pct           IS NOT NULL AND NOT COALESCE(f.profile_source->>'maxInclusionPct','')            LIKE 'ficha%') AS l_to
    FROM "public"."feed_inventory" f
    JOIN maestro ON maestro.id = f.standard_catalog_id
   WHERE f.standard_catalog_id IS NOT NULL
     AND EXISTS (SELECT 1 FROM "public"."farms" w WHERE w.id = f.farm_id)
)
UPDATE "public"."feed_inventory" f
   SET dry_matter_pct              = CASE WHEN o.l_ms  THEN NULL ELSE f.dry_matter_pct END,
       crude_protein_pct           = CASE WHEN o.l_pc  THEN NULL ELSE f.crude_protein_pct END,
       crude_protein_dm_pct        = CASE WHEN o.l_pdm THEN NULL ELSE f.crude_protein_dm_pct END,
       energy_kcal_kg_dm           = CASE WHEN o.l_en  THEN NULL ELSE f.energy_kcal_kg_dm END,
       calcium_dm_pct              = CASE WHEN o.l_ca  THEN NULL ELSE f.calcium_dm_pct END,
       available_phosphorus_dm_pct = CASE WHEN o.l_p   THEN NULL ELSE f.available_phosphorus_dm_pct END,
       crude_fiber_dm_pct          = CASE WHEN o.l_fb  THEN NULL ELSE f.crude_fiber_dm_pct END,
       lysine_dig_dm_pct           = CASE WHEN o.l_li  THEN NULL ELSE f.lysine_dig_dm_pct END,
       met_cys_dig_dm_pct          = CASE WHEN o.l_mc  THEN NULL ELSE f.met_cys_dig_dm_pct END,
       max_inclusion_pct           = CASE WHEN o.l_to  THEN NULL ELSE f.max_inclusion_pct END,
       -- 3. La misma limpieza dentro de los dos JSON. Restar una clave vacía no borra nada, así que el
       --    `ELSE ''` es el caso «la granja lo digito»: la llave y su marca se quedan como estaban.
       nutrition_profile = NULLIF(f.nutrition_profile
         - 'derivedFromMaster'
         - CASE WHEN o.l_ms  THEN 'dryMatterPct'             ELSE '' END
         - CASE WHEN o.l_pc  THEN 'crudeProteinAsFedPct'    ELSE '' END
         - CASE WHEN o.l_pdm THEN 'crudeProteinDmPct'       ELSE '' END
         - CASE WHEN o.l_en  THEN 'energyKcalKgDm'          ELSE '' END
         - CASE WHEN o.l_ca  THEN 'calciumDmPct'            ELSE '' END
         - CASE WHEN o.l_p   THEN 'availablePhosphorusDmPct' ELSE '' END
         - CASE WHEN o.l_fb  THEN 'crudeFiberDmPct'         ELSE '' END
         - CASE WHEN o.l_li  THEN 'lysineDigDmPct'          ELSE '' END
         - CASE WHEN o.l_mc  THEN 'metCysDigDmPct'          ELSE '' END
         - CASE WHEN o.l_to  THEN 'maxInclusionPct'         ELSE '' END, '{}'::jsonb),
       profile_source = NULLIF(f.profile_source
         - CASE WHEN o.l_ms  THEN 'dryMatterPct'             ELSE '' END
         - CASE WHEN o.l_pdm THEN 'crudeProteinDmPct'        ELSE '' END
         - CASE WHEN o.l_en  THEN 'energyKcalKgDm'           ELSE '' END
         - CASE WHEN o.l_ca  THEN 'calciumDmPct'             ELSE '' END
         - CASE WHEN o.l_p   THEN 'availablePhosphorusDmPct' ELSE '' END
         - CASE WHEN o.l_fb  THEN 'crudeFiberDmPct'          ELSE '' END
         - CASE WHEN o.l_li  THEN 'lysineDigDmPct'           ELSE '' END
         - CASE WHEN o.l_mc  THEN 'metCysDigDmPct'           ELSE '' END
         - CASE WHEN o.l_to  THEN 'maxInclusionPct'          ELSE '' END, '{}'::jsonb)
  FROM objetivo o
 WHERE o.id = f.id
   -- Solo las filas que pierden algo. Sin esta condición se reescribían todas las vinculadas —moviendo
   -- `updated_at` de las ya limpias y tropezando con el guard de ciclo de vida— por puro barrido.
   AND (o.l_ms OR o.l_pc OR o.l_pdm OR o.l_en OR o.l_ca OR o.l_p OR o.l_fb OR o.l_li OR o.l_mc OR o.l_to
        OR jsonb_exists(f.nutrition_profile, 'derivedFromMaster'));

-- 3b. Perfil y procedencia que quedaron sin llaves: NULL, no un objeto vacío. Un `{}` se lee como «la finca no
--     declaró nada» igual que NULL, pero en la pantalla aparece como ficha con casillas pintadas de copia.
--     El `EXISTS` es el mismo que arriba: el guard de ciclo de vida no deja escribir filas de una granja borrada.
UPDATE "public"."feed_inventory" f
   SET nutrition_profile = NULL
 WHERE standard_catalog_id IS NOT NULL
   AND nutrition_profile = '{}'::jsonb
   AND EXISTS (SELECT 1 FROM "public"."farms" w WHERE w.id = f.farm_id);

UPDATE "public"."feed_inventory" f
   SET profile_source = NULL
 WHERE standard_catalog_id IS NOT NULL
   AND profile_source = '{}'::jsonb
   AND EXISTS (SELECT 1 FROM "public"."farms" w WHERE w.id = f.farm_id);

COMMIT;
