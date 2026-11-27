-- A missing tenant is not the base farm. Preserve shared catalogs for tenants
-- with a context and retain the existing tenant-only rules for mutations.
DO $$
DECLARE
  tenant_policy record;
  tenant_id text := $expr$NULLIF(current_setting('app.current_farm_id', true), '')::uuid$expr$;
BEGIN
  FOR tenant_policy IN
    SELECT schemaname, tablename, policyname
      FROM pg_policies
      WHERE schemaname = 'public' AND policyname = 'tenant_isolation_policy'
  LOOP
    EXECUTE format(
      'ALTER POLICY %I ON %I.%I USING (farm_id = %s) WITH CHECK (farm_id = %s)',
      tenant_policy.policyname, tenant_policy.schemaname, tenant_policy.tablename, tenant_id, tenant_id
    );
  END LOOP;
END
$$;

ALTER POLICY catalogos_tenant_select_policy ON public.catalogos
  USING (
    NULLIF(current_setting('app.current_farm_id', true), '')::uuid IS NOT NULL
    AND (
      farm_id = NULLIF(current_setting('app.current_farm_id', true), '')::uuid
      OR farm_id = '00000000-0000-0000-0000-000000000001'::uuid
    )
  );

ALTER POLICY catalogos_tenant_write_policy ON public.catalogos
  WITH CHECK (farm_id = NULLIF(current_setting('app.current_farm_id', true), '')::uuid);

ALTER POLICY catalogos_tenant_update_policy ON public.catalogos
  USING (farm_id = NULLIF(current_setting('app.current_farm_id', true), '')::uuid)
  WITH CHECK (farm_id = NULLIF(current_setting('app.current_farm_id', true), '')::uuid);

ALTER POLICY catalogos_tenant_delete_policy ON public.catalogos
  USING (farm_id = NULLIF(current_setting('app.current_farm_id', true), '')::uuid);
