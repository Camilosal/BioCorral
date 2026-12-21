-- La CRUD super-admin del maestro (filas farm_id NULL) corre en el pool de control
-- plano (controlDb / gallinero_control_role, NOBYPASSRLS). El RLS de tenant (0048)
-- solo permite a cada granja escribir sus propias filas, así que el rol de plataforma
-- necesita acceso explícito a las 3 tablas del maestro. Patrón de 0025/0036.

-- 1) CRUD del maestro: acceso completo del rol de control a las 3 tablas finance_*.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.finance_concepts TO gallinero_control_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.finance_capex_items TO gallinero_control_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.finance_concept_families TO gallinero_control_role;

DROP POLICY IF EXISTS runtime_control_access ON public.finance_concepts;
CREATE POLICY runtime_control_access ON public.finance_concepts
  FOR ALL TO gallinero_control_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS runtime_control_access ON public.finance_capex_items;
CREATE POLICY runtime_control_access ON public.finance_capex_items
  FOR ALL TO gallinero_control_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS runtime_control_access ON public.finance_concept_families;
CREATE POLICY runtime_control_access ON public.finance_concept_families
  FOR ALL TO gallinero_control_role USING (true) WITH CHECK (true);

-- 2) Conteo cross-farm de usos (columna 'usos' del GET + 409 del DELETE, spec D2):
-- acceso de LECTURA (SELECT-only, sin escritura) del rol de control a tablas de
-- negocio del tenant. El RLS de tenant (tenant_isolation_policy, 0001) sigue
-- restringiendo a los tenants a su granja: esta policy es TO gallinero_control_role
-- y NO aplica al rol tenant (las policies permissivas se OR'd; el tenant solo ve la suya).
GRANT SELECT ON public.transactions TO gallinero_control_role;
GRANT SELECT ON public.budget_items TO gallinero_control_role;
GRANT SELECT ON public.farm_assets TO gallinero_control_role;

DROP POLICY IF EXISTS control_usage_read ON public.transactions;
CREATE POLICY control_usage_read ON public.transactions
  FOR SELECT TO gallinero_control_role USING (true);
DROP POLICY IF EXISTS control_usage_read ON public.budget_items;
CREATE POLICY control_usage_read ON public.budget_items
  FOR SELECT TO gallinero_control_role USING (true);
DROP POLICY IF EXISTS control_usage_read ON public.farm_assets;
CREATE POLICY control_usage_read ON public.farm_assets
  FOR SELECT TO gallinero_control_role USING (true);