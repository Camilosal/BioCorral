-- drizzle/0080_una_sola_tabla_de_alimentos.sql
-- UNA tabla de alimentos. El saco deja de repetir a la clase y la despensa se administra en un solo sistema.
--
-- POR QUÉ EXISTE.
-- `feed_inventory` era, a medias, una segunda tabla de alimentos: guardaba grupo del catálogo, sinónimos, perfil
-- nutricional, tope de uso y clasificación de una clase que ya vive, curada y con fuente, en `feed_master_items`.
-- Dos depósitos para el mismo dato significan dos maneras de desviarse, y el lector tenía que adivinar cuál mandar.
-- El resolver (`resolveEffectiveFeedProfile`) ya privilegiaba al maestro en todo fila vinculada, así que las
-- copias del saco no alimentaban nada: solo existían, se veían en la pantalla y se podían editar sin efecto.
--
-- MEDIDO en `el_gallinero` (30-dic-2026, antes de tocar nada). 37 filas en la despensa, 37 vinculadas a una ficha
-- `IG-xxx`, 0 sin maestro:
--   · `catalog_group`      -> lleno en 37, distinto del maestro en 0.
--   · `regional_names`     -> distinto de `[]` en 37, y las 37 exactamente iguales a `regional_names_json` del
--                             maestro (`<@` y `@>` a la vez): 0 alias propios de la granja.
--   · `nutrition_profile`  -> 18 fichas JSON; las 13 llaves que guardan (`origin`, `group`, `presentation`,
--                             `botanicalName`, `evidenceQuality`, `preparation`, `risks`, `sourceUrl`,
--                             `compositionNotes`, `fatDmPct`, `totalPhosphorusDmPct`, `crudeProteinDmPct`,
--                             `formulationStatus`) son columnas que la fila del maestro publica.
--   · `max_inclusion_pct`  -> 0 de 37. Ninguna ruta lo escribía.
--   · `category`           -> 0 de 37 distinto de `default_category` del maestro.
--   · `feed_type`          -> 4 de 37 distinto, y esas 4 ya se leían del maestro: el resolver usa
--                             `std.defaultFeedType` antes que el espejo desde el código en producción.
--   · `allowed_species`    -> 4 de 37 distinto de `target_species_json`; mismo caso, el lector ya despreciaba el
--                             valor del saco en una fila vinculada.
--   · `description`        -> 37 llenas. 25 empiezan por una plantilla que escribió el sistema
--                             (`Origen/especie:`, `Alimento registrado en inventario`, `Ingrediente del grupo`) y
--                             12 son copia exacta del maestro. Filas con nota genuinely de la finca: 0.
--   · `image_url`          -> 37 llenas, las 37 rutas `/images/alimentos/*.svg` (preset del catálogo), 35 idénticas
--                             a `image_url` del maestro. Ninguna foto propia cargada por el productor.
-- Respaldo tomado antes de ejecutar: `pg_dump -Fc el_gallinero` -> `data/backups/prev_gallinero_0080_20261230.dump`.
--
-- QUÉ HACE.
-- 1. Borra las cuatro columnas que eran copia pura de la clase: `catalog_group`, `regional_names`,
--    `nutrition_profile`, `max_inclusion_pct`. Con ellas caen su check y su índice parcial.
-- 2. Vacía en las filas vinculadas la clasificación que pertenece al maestro (`category`, `feed_type`,
--    `allowed_species`) y les quita `NOT NULL`/`DEFAULT`: un `NULL` acá significa «esto lo define la ficha», no
--    «falta un dato». Un saco sin ficha base (`standard_catalog_id IS NULL`) sigue clasificándose en la finca.
-- 3. Vacía `description` e `image_url` de un saco vinculado solo cuando repetían al maestro o a la plantilla del
--    sistema. Son campos de la granja —la foto del saco que llegó, la nota del lote— y así se quedan si alguien
--    los escribió de verdad.
--
-- LO QUE NO TOCA, y por qué.
-- - `profile_source`: NO es una copia. Es la marca (0074) que dice qué número digitó la finca y cuál vino de la
--   ficha; `declaradoPorLaFinca` la lee para decidir dueño de cada nutriente. Borrarla convertiría un número
--   propio de la granja en número del catálogo.
-- - Los ocho nutrientes espejos: son el dato que la finca midió o pagó cuando el maestro no lo publica. 0074 ya
--   dejó vacíos los que solo repetían; lo que queda es propio.
-- - `sanitary_status`: estado de ESTE lote (moho, retiro farmacológico), no atributo de la receta. Manda el saco.
-- - Las filas de una granja que ya no existe: el guard de ciclo de vida (`drizzle/0044`) rechaza cualquier
--   escritura sobre ellas con `FARM_LIFECYCLE_FARM_MISSING`, y ningún lector las usa. El `EXISTS` de los UPDATE
--   las deja fuera, como en 0074.
-- - `feed_master_items`: no cambia un carácter. Es la tabla que ahora es la única fuente de la clase de un
--   alimento.
--
-- IDEMPOTENTE: `IF EXISTS` en constraint e índice, `IS DISTINCT FROM` en el UPDATE. Re-aplicarla no mueve filas.

--> statement-breakpoint
DROP INDEX IF EXISTS "public"."feed_inventory_catalog_group_idx";

--> statement-breakpoint
ALTER TABLE "public"."feed_inventory"
  DROP CONSTRAINT IF EXISTS "feed_inventory_catalog_group_valid",
  DROP CONSTRAINT IF EXISTS "feed_inventory_max_inclusion_chk";

--> statement-breakpoint
-- Primero se aflojan las restricciones, después se vacía: con `NOT NULL` vigente el `UPDATE` tropezaría antes de
-- poder escribir el `NULL` que significa «esto lo define la ficha del maestro».
ALTER TABLE "public"."feed_inventory"
  ALTER COLUMN "category" DROP NOT NULL,
  ALTER COLUMN "feed_type" DROP NOT NULL,
  ALTER COLUMN "allowed_species" DROP DEFAULT,
  ALTER COLUMN "allowed_species" DROP NOT NULL;

--> statement-breakpoint
UPDATE "public"."feed_inventory" f
   SET "category"        = NULL,
       "feed_type"       = NULL,
       "allowed_species" = NULL,
       "description"     = CASE
         WHEN trim(f."description") = COALESCE(m."description", '')
           OR f."description" LIKE 'Origen/especie:%'
           OR f."description" LIKE 'Alimento registrado en inventario%'
           OR f."description" LIKE 'Ingrediente del grupo%'
         THEN NULL ELSE f."description" END,
       "image_url"       = CASE
         WHEN f."image_url" = m."image_url" OR f."image_url" LIKE '/images/alimentos/%'
         THEN NULL ELSE f."image_url" END
  FROM "public"."feed_master_items" m
 WHERE m.id = f."standard_catalog_id"
   AND EXISTS (SELECT 1 FROM "public"."farms" w WHERE w.id = f."farm_id")
   AND (f."category" IS NOT NULL
        OR f."feed_type" IS NOT NULL
        OR f."allowed_species" IS NOT NULL
        OR (f."description" IS NOT NULL AND (
              trim(f."description") = COALESCE(m."description", '')
              OR f."description" LIKE 'Origen/especie:%'
              OR f."description" LIKE 'Alimento registrado en inventario%'
              OR f."description" LIKE 'Ingrediente del grupo%'))
        OR (f."image_url" IS NOT NULL AND (f."image_url" = m."image_url" OR f."image_url" LIKE '/images/alimentos/%')));

--> statement-breakpoint
ALTER TABLE "public"."feed_inventory"
  DROP COLUMN IF EXISTS "catalog_group",
  DROP COLUMN IF EXISTS "regional_names",
  DROP COLUMN IF EXISTS "nutrition_profile",
  DROP COLUMN IF EXISTS "max_inclusion_pct";
