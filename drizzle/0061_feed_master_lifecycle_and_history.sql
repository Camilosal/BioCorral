-- drizzle/0061_feed_master_lifecycle_and_history.sql
-- B0 (docs/plan-formulador-dietas-b0-maestro-bd.md §3). El maestro se cura en la base de datos, así que
-- necesita ciclo de vida propio, historia por celda y un canal de aviso a las granjas cuyos números
-- derivados cambian. `retirada` es baja lógica: feed_inventory.standard_catalog_id no tiene FK, borrar la
-- fila dejaría vínculos colgando sin historia.
-- `formulation_status` se retira: su información vive hoy en `status` + `row_role` + `field_verdict`, y
-- dejarla abierta sería un segundo vocabulario sin CHECK medido en 126/126 filas como 'published'.
-- Orden de privilegios: GRANT al rol de control antes de cualquier REVOKE al de granja (drizzle/0058:7-11).
--> statement-breakpoint
ALTER TABLE "public"."feed_master_items" DROP COLUMN IF EXISTS "formulation_status";
--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'feed_master_items_status_chk') THEN
    ALTER TABLE "public"."feed_master_items"
      ADD CONSTRAINT "feed_master_items_status_chk" CHECK ("status" IN ('published', 'retirada'));
  END IF;
END $$;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "public"."feed_master_edits" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "master_id" varchar(20) NOT NULL,
  "column_name" varchar(60) NOT NULL,
  "value_before" text,
  "value_after" text,
  -- Sin FK hacia "users": users.farm_id es NOT NULL y ninguna fila de users está sin granja, así que una
  -- clave foránea dejaría en cada edición un hijo sin farm_id apuntando a una tabla de granja, y el
  -- primer bucle de prepare_farm_lifecycle_purge (drizzle/0036:293-300) rechazaría por siempre la baja
  -- de esa granja con FARM_LIFECYCLE_CROSS_TENANT_REFERENCE — medido: una sola fila la bloqueaba.
  -- ON DELETE SET NULL tampoco sirve: borraría la autoría de un registro que existe para conservarla.
  "edited_by" uuid,
  "source_cited" text,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "feed_master_edits_master_idx"
  ON "public"."feed_master_edits" ("master_id", "created_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "public"."feed_master_notices" (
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
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "feed_master_notices_farm_idx"
  ON "public"."feed_master_notices" ("farm_id", "ack_at");
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "public"."feed_master_edits" TO "gallinero_control_role";
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "public"."feed_master_notices" TO "gallinero_control_role";
--> statement-breakpoint
-- REVOKE obligatorio, no opcional: 0001:169 dejó `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL
-- PRIVILEGES ON TABLES TO gallinero_tenant_role` y sigue vigente — medido en gallinero_ci, pg_default_acl
-- para gallinero_ci sobre relaciones devuelve {gallinero_tenant_role=arwd/gallinero_ci}. Toda tabla creada
-- en public nace, pues, escribible por el pool de runtime: sin estos dos REVOKE el historial del maestro
-- quedaría abierto a la granja (y feed_master_edits, que no tiene farm_id y por tanto no la filtra RLS,
-- aparecería en el inventario de tests/reference-catalog-privileges.test.ts:113-128 como undécima tabla
-- global editable). Es el mismo defecto que documentan 0057:4-7 y 0058:7-11.
REVOKE ALL ON "public"."feed_master_edits" FROM "gallinero_tenant_role";
--> statement-breakpoint
REVOKE ALL ON "public"."feed_master_notices" FROM "gallinero_tenant_role";
--> statement-breakpoint
GRANT SELECT, UPDATE ON "public"."feed_master_notices" TO "gallinero_tenant_role";
--> statement-breakpoint
-- El aviso es una tabla de granja y entra en el inventario dinámico del purgador:
-- preview/prepare_farm_lifecycle_purge (0036) recorren pg_attribute buscando `farm_id` y ejecutan
-- `SELECT count(*) FROM <tabla> WHERE farm_id = $1` como gallinero_farm_purger (SECURITY DEFINER). El
-- tratamiento por tabla de 0036:162-181 corrió una sola vez, sobre las tablas que ya existían, así que
-- toda tabla de granja posterior perdió el acceso si no se lo concede aquí — medido: 83 de 84 tablas con
-- farm_id tenían DELETE del purgador, y sin estas líneas la 84ª era esta tabla, con
-- `ERROR: permission denied for table feed_master_notices` en la baja de cualquier granja.
GRANT SELECT, UPDATE, DELETE ON "public"."feed_master_notices" TO "gallinero_farm_purger";
--> statement-breakpoint
ALTER TABLE "public"."feed_master_notices" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "public"."feed_master_notices" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "tenant_isolation_policy" ON "public"."feed_master_notices";
--> statement-breakpoint
CREATE POLICY "tenant_isolation_policy" ON "public"."feed_master_notices"
  FOR ALL TO "gallinero_tenant_role"
  USING (farm_id = COALESCE(NULLIF(current_setting('app.current_farm_id', true), '')::uuid, '00000000-0000-0000-0000-000000000001'::uuid))
  WITH CHECK (farm_id = COALESCE(NULLIF(current_setting('app.current_farm_id', true), '')::uuid, '00000000-0000-0000-0000-000000000001'::uuid));
--> statement-breakpoint
DROP POLICY IF EXISTS "feed_master_notices_control_scope" ON "public"."feed_master_notices";
--> statement-breakpoint
CREATE POLICY "feed_master_notices_control_scope" ON "public"."feed_master_notices"
  FOR ALL TO "gallinero_control_role" USING (true) WITH CHECK (true);
--> statement-breakpoint
DROP POLICY IF EXISTS "lifecycle_purger_scope" ON "public"."feed_master_notices";
--> statement-breakpoint
CREATE POLICY "lifecycle_purger_scope" ON "public"."feed_master_notices"
  FOR ALL TO "gallinero_farm_purger" USING (true) WITH CHECK (true);
--> statement-breakpoint
-- Guard de ciclo de vida: con la granja en deletion_pending o purging, las escrituras ordinarias se
-- rechazan y solo el purgador autorizado borra. 0036 lo pone en todas las tablas de farm_id excepto las
-- tres suyas propias; no ponerlo aquí dejaría una tabla de granja que sí acepta escrituras a mitad de la
-- baja. RLS está FORZADO, así que sin la política del purgador el borrado no veía ni una fila.
DROP TRIGGER IF EXISTS "farm_lifecycle_write_guard" ON "public"."feed_master_notices";
--> statement-breakpoint
CREATE TRIGGER "farm_lifecycle_write_guard" BEFORE INSERT OR UPDATE OR DELETE
  ON "public"."feed_master_notices" FOR EACH ROW EXECUTE FUNCTION "public"."guard_farm_lifecycle_write"();
