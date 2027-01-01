-- drizzle/0085_dietas_rls_y_purgador.sql
-- Vestir las tablas de mezclas: RLS forzado y acceso del purgador, las dos cosas que drizzle/0036 aplica a
-- toda tabla con `farm_id` y que 0083 olvidó.
--
-- (a) El purgado de finca (`prepare_farm_lifecycle_purge`) es `SECURITY DEFINER` y corre como
--     `gallinero_farm_purger`, rol sin superuseridad. Sin SELECT y DELETE, y sin policy que lo cubra, borrar
--     una finca que tuviera mezclas guardadas abortaba con 42501. Rompió 15 pruebas de la corrida completa por
--     `purgeTestFarm` (`tests/helpers.ts:32`) y ninguna suite focal lo vio: `admin` es superusuario con
--     `BYPASSRLS`, así que las pruebas de API nunca pasaron por el rol del purgador.
-- (b) La aislación por finca de los alimentos vive en la base de datos, no en la memoria de quien escribe la
--     consulta: `feed_inventory` y `feed_programs` tienen RLS habilitado y FORZADO. Dejar `feed_diets` y
--     `feed_diet_items` sin policy era confiar en que todo SELECT futuro recuerde el `farm_id`.
--
-- (c) El borrador anónimo estaba huérfano de permisos: lo escribe el camino público, que no tiene inquilino, y
--     `@/db` en producción rechaza toda conexión sin `runWithFarmContext`. `ration-drafts.ts` pasa a escribir por
--     `CONTROL_DATABASE_URL` —el mismo pool del maestro y las suscripciones—, y ese rol necesita el grant.
--
-- `public_ration_drafts` queda sin RLS a propósito, no por olvido: ninguna tabla sin `farm_id` del esquema lo
-- tiene (`feed_master_items`, `reference_settings`, `divipola_municipalities`) y un borrador anónimo no puede
-- filtrarse por el inquilino que todavía no existe.

--> statement-breakpoint
ALTER TABLE public.feed_diets ENABLE ROW LEVEL SECURITY;

--> statement-breakpoint
ALTER TABLE public.feed_diets FORCE ROW LEVEL SECURITY;

--> statement-breakpoint
ALTER TABLE public.feed_diet_items ENABLE ROW LEVEL SECURITY;

--> statement-breakpoint
ALTER TABLE public.feed_diet_items FORCE ROW LEVEL SECURITY;

--> statement-breakpoint
-- Sin el `COALESCE` de la granja semilla que usó 0013: es la forma viva hoy en `feed_programs`
-- (`pg_policies.qual`), y una sesión sin inquilino no tiene derecho a ver la mezcla de ninguna finca.
DROP POLICY IF EXISTS tenant_isolation_policy ON public.feed_diets;

--> statement-breakpoint
CREATE POLICY tenant_isolation_policy ON public.feed_diets FOR ALL
  USING (farm_id = NULLIF(current_setting('app.current_farm_id', true), '')::uuid)
  WITH CHECK (farm_id = NULLIF(current_setting('app.current_farm_id', true), '')::uuid);

--> statement-breakpoint
DROP POLICY IF EXISTS tenant_isolation_policy ON public.feed_diet_items;

--> statement-breakpoint
CREATE POLICY tenant_isolation_policy ON public.feed_diet_items FOR ALL
  USING (farm_id = NULLIF(current_setting('app.current_farm_id', true), '')::uuid)
  WITH CHECK (farm_id = NULLIF(current_setting('app.current_farm_id', true), '')::uuid);

--> statement-breakpoint
GRANT SELECT, UPDATE, DELETE ON TABLE public.feed_diets TO gallinero_farm_purger;

--> statement-breakpoint
GRANT SELECT, UPDATE, DELETE ON TABLE public.feed_diet_items TO gallinero_farm_purger;

--> statement-breakpoint
DROP POLICY IF EXISTS lifecycle_purger_scope ON public.feed_diets;

--> statement-breakpoint
CREATE POLICY lifecycle_purger_scope ON public.feed_diets FOR ALL TO gallinero_farm_purger
  USING (true) WITH CHECK (true);

--> statement-breakpoint
DROP POLICY IF EXISTS lifecycle_purger_scope ON public.feed_diet_items;

--> statement-breakpoint
CREATE POLICY lifecycle_purger_scope ON public.feed_diet_items FOR ALL TO gallinero_farm_purger
  USING (true) WITH CHECK (true);

--> statement-breakpoint
DROP TRIGGER IF EXISTS farm_lifecycle_write_guard ON public.feed_diets;

--> statement-breakpoint
CREATE TRIGGER farm_lifecycle_write_guard BEFORE INSERT OR UPDATE OR DELETE ON public.feed_diets
  FOR EACH ROW EXECUTE FUNCTION public.guard_farm_lifecycle_write();

--> statement-breakpoint
DROP TRIGGER IF EXISTS farm_lifecycle_write_guard ON public.feed_diet_items;

--> statement-breakpoint
CREATE TRIGGER farm_lifecycle_write_guard BEFORE INSERT OR UPDATE OR DELETE ON public.feed_diet_items
  FOR EACH ROW EXECUTE FUNCTION public.guard_farm_lifecycle_write();

--> statement-breakpoint
-- El borrador anónimo lo escribe el camino público, y ese camino no tiene inquilino: en producción el pool de
-- negocio (`@/db`) rechaza cualquier conexión sin `runWithFarmContext`, así que lo correcto es lo que ya hacen
-- el maestro y las suscripciones —escribirlo por `CONTROL_DATABASE_URL`— y quitarle al rol tenant un permiso
-- que nadie usa. Sin el REVOKE, `public_ration_drafts` sería la undécima tabla global editable por la granja y
-- rompería la invariante que declara `tests/reference-catalog-privileges.test.ts:113-127`.
REVOKE ALL ON TABLE public.public_ration_drafts FROM gallinero_tenant_role;

--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.public_ration_drafts TO gallinero_control_role;

--> statement-breakpoint
-- La misma guarda de 0083: si el vestido no quedó puesto, el despliegue se detiene acá y no a mitad de un
-- purgado de finca.
do $$
begin
  if (select count(*) from pg_class where relname in ('feed_diets', 'feed_diet_items')
        and relrowsecurity and relforcerowsecurity) <> 2 then
    raise exception '0085: alguna tabla de mezclas quedó sin RLS forzado';
  end if;

  if (select count(*) from pg_policies where tablename in ('feed_diets', 'feed_diet_items')
        and policyname = 'tenant_isolation_policy') <> 2 then
    raise exception '0085: falta tenant_isolation_policy en las mezclas';
  end if;

  if (select count(*) from pg_policies where tablename in ('feed_diets', 'feed_diet_items')
        and policyname = 'lifecycle_purger_scope') <> 2 then
    raise exception '0085: falta lifecycle_purger_scope en las mezclas';
  end if;

  if (select count(*) from pg_trigger
       where tgrelid in ('public.feed_diets'::regclass, 'public.feed_diet_items'::regclass)
         and tgname = 'farm_lifecycle_write_guard' and not tgisinternal) <> 2 then
    raise exception '0085: el guard de ciclo de vida no se instaló en las dos tablas';
  end if;

  if not has_table_privilege('gallinero_farm_purger', 'public.feed_diets', 'SELECT, DELETE')
     or not has_table_privilege('gallinero_farm_purger', 'public.feed_diet_items', 'SELECT, DELETE') then
    raise exception '0085: gallinero_farm_purger sin acceso a las mezclas — el purge volvería a 42501';
  end if;

  if has_table_privilege('gallinero_tenant_role', 'public.public_ration_drafts', 'INSERT') then
    raise exception '0085: el rol tenant todavía puede escribir el borrador anónimo';
  end if;

  if not has_table_privilege('gallinero_control_role', 'public.public_ration_drafts', 'SELECT, INSERT, UPDATE, DELETE') then
    raise exception '0085: gallinero_control_role no puede escribir el borrador anónimo — la ruta pública caería en producción';
  end if;

  if exists (select 1 from pg_class where relname = 'public_ration_drafts' and relrowsecurity) then
    raise exception '0085: public_ration_drafts no debe forzar RLS, no tiene farm_id';
  end if;
end $$;
