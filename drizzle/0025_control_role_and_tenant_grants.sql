DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gallinero_control_role') THEN
    CREATE ROLE gallinero_control_role NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO gallinero_control_role;
GRANT SELECT, INSERT, UPDATE ON public.farms, public.farm_subscriptions, public.billing_payments, public.users TO gallinero_control_role;
GRANT SELECT, INSERT, UPDATE ON public.app_settings TO gallinero_control_role;
GRANT SELECT, DELETE ON public.sessions TO gallinero_control_role;

REVOKE TRUNCATE, REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA public FROM gallinero_tenant_role;
REVOKE ALL PRIVILEGES ON public.schema_migrations FROM gallinero_tenant_role;

DO $$
DECLARE
  relation_name text;
  tenant_column text;
BEGIN
  FOREACH relation_name IN ARRAY ARRAY[
    'farms', 'users', 'sessions', 'export_tokens', 'farm_subscriptions', 'billing_payments'
  ] LOOP
    tenant_column := CASE relation_name WHEN 'farms' THEN 'id' ELSE 'farm_id' END;
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', relation_name);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', relation_name);
    EXECUTE format(
      'CREATE POLICY runtime_tenant_isolation ON public.%I TO gallinero_tenant_role
       USING (%I = NULLIF(current_setting(''app.current_farm_id'', true), '''')::uuid)',
      relation_name, tenant_column
    );
    EXECUTE format(
      'CREATE POLICY runtime_control_access ON public.%I TO gallinero_control_role USING (true)',
      relation_name
    );
  END LOOP;

  FOREACH relation_name IN ARRAY ARRAY['farms', 'users', 'sessions', 'export_tokens'] LOOP
    EXECUTE format(
      'CREATE POLICY runtime_identity_access ON public.%I TO gallinero_identity_role USING (true)',
      relation_name
    );
  END LOOP;
END
$$;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLES FROM gallinero_tenant_role;

-- The scheduler reconciliation screen reads only the subscription event journal.
GRANT SELECT ON public.farm_subscription_events TO gallinero_control_role;
CREATE POLICY runtime_control_read_subscription_events
  ON public.farm_subscription_events FOR SELECT TO gallinero_control_role USING (true);

-- Telegram discovers a binding before the tenant is known. Cross-tenant
-- updates to ordinary app settings still require an active tenant context.
GRANT SELECT, INSERT, UPDATE ON public.telegram_chats TO gallinero_control_role;
CREATE POLICY runtime_control_telegram_binding
  ON public.telegram_chats TO gallinero_control_role USING (true);
CREATE POLICY runtime_control_telegram_pairing_read
  ON public.app_settings FOR SELECT TO gallinero_control_role
  USING (left(key, length('telegram.pairing.v1.')) = 'telegram.pairing.v1.');
CREATE POLICY runtime_control_telegram_pairing_claim
  ON public.app_settings FOR UPDATE TO gallinero_control_role
  USING (left(key, length('telegram.pairing.v1.')) = 'telegram.pairing.v1.')
  WITH CHECK (left(key, length('telegram.pairing.v1.')) = 'telegram.pairing.v1.');
