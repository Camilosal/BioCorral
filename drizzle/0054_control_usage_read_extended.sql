-- Extensión del acceso de lectura cross-farm del rol de control (gallinero_control_role)
-- al conteo de usos en cost_allocations y purchase_products (commit 76686da extendió
-- countMasterUsageByCode para leer estas tablas además de transactions/budget_items/farm_assets).
-- Sin este GRANT + policy, los GET/DELETE de maestros de egresos fallarán con "permission denied"
-- en producción cuando el pool de control intente contar usos.

GRANT SELECT ON public.cost_allocations TO gallinero_control_role;
GRANT SELECT ON public.purchase_products TO gallinero_control_role;

DROP POLICY IF EXISTS control_usage_read ON public.cost_allocations;
CREATE POLICY control_usage_read ON public.cost_allocations
  FOR SELECT TO gallinero_control_role USING (true);
DROP POLICY IF EXISTS control_usage_read ON public.purchase_products;
CREATE POLICY control_usage_read ON public.purchase_products
  FOR SELECT TO gallinero_control_role USING (true);