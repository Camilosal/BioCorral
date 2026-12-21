-- 0050: acceso del rol purgador a las tablas de conceptos financieros (mig 0048).
-- El purge de granja (prepare_farm_lifecycle_purge) descubre tablas con farm_id por FK
-- y el rol gallinero_farm_purger (SECURITY DEFINER) necesita SELECT para planificar y
-- DELETE para ejecutar. La mig 0048 creó finance_concepts / finance_capex_items /
-- finance_concept_families con RLS FORZADO pero sin los grants + policy que el bucle
-- de la mig 0036 aplica a toda tabla con farm_id: sin esto, todo purge de granja
-- falla con 42501 (permission denied).

GRANT SELECT, UPDATE, DELETE ON public.finance_concepts TO gallinero_farm_purger;
GRANT SELECT, UPDATE, DELETE ON public.finance_capex_items TO gallinero_farm_purger;
GRANT SELECT, UPDATE, DELETE ON public.finance_concept_families TO gallinero_farm_purger;

DROP POLICY IF EXISTS lifecycle_purger_scope ON public.finance_concepts;
CREATE POLICY lifecycle_purger_scope ON public.finance_concepts FOR ALL TO gallinero_farm_purger USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS lifecycle_purger_scope ON public.finance_capex_items;
CREATE POLICY lifecycle_purger_scope ON public.finance_capex_items FOR ALL TO gallinero_farm_purger USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS lifecycle_purger_scope ON public.finance_concept_families;
CREATE POLICY lifecycle_purger_scope ON public.finance_concept_families FOR ALL TO gallinero_farm_purger USING (true) WITH CHECK (true);