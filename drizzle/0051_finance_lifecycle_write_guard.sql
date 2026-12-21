-- 0051: trigger de write-guard del ciclo de vida de granja en las tablas finance (mig 0048).
-- El bucle de la mig 0036 adjunta farm_lifecycle_write_guard a toda tabla pública con
-- farm_id; las 3 tablas finance se crearon después (0048) y quedaron sin el trigger:
-- durante la ventana de baja/purga no había protección DB-level (FARM_LIFECYCLE_BLOCKED).
-- 0050 ya cubrió los GRANT + policy del bucle; RLS FORZADO viene de 0048. Aquí solo
-- faltan los triggers, replicando exactamente el patrón de la 0036 (BEFORE INSERT OR
-- UPDATE OR DELETE, FOR EACH ROW, public.guard_farm_lifecycle_write()). Las filas del
-- maestro (farm_id NULL) no bloquean: el guard devuelve NEW/OLD si farm_id es NULL.

DROP TRIGGER IF EXISTS farm_lifecycle_write_guard ON public.finance_concepts;
CREATE TRIGGER farm_lifecycle_write_guard BEFORE INSERT OR UPDATE OR DELETE ON public.finance_concepts FOR EACH ROW EXECUTE FUNCTION public.guard_farm_lifecycle_write();

DROP TRIGGER IF EXISTS farm_lifecycle_write_guard ON public.finance_capex_items;
CREATE TRIGGER farm_lifecycle_write_guard BEFORE INSERT OR UPDATE OR DELETE ON public.finance_capex_items FOR EACH ROW EXECUTE FUNCTION public.guard_farm_lifecycle_write();

DROP TRIGGER IF EXISTS farm_lifecycle_write_guard ON public.finance_concept_families;
CREATE TRIGGER farm_lifecycle_write_guard BEFORE INSERT OR UPDATE OR DELETE ON public.finance_concept_families FOR EACH ROW EXECUTE FUNCTION public.guard_farm_lifecycle_write();