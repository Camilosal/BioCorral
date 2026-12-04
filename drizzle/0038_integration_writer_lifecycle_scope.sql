-- The ERP change-feed trigger runs as gallinero_change_writer.
-- Its nested lifecycle guards need the state of the active farm only.
GRANT SELECT (id, lifecycle_state, owner_user_id) ON public.farms TO gallinero_change_writer;

DROP POLICY IF EXISTS integration_writer_farm_lifecycle_read ON public.farms;
CREATE POLICY integration_writer_farm_lifecycle_read
  ON public.farms FOR SELECT TO gallinero_change_writer
  USING (id = NULLIF(current_setting('app.current_farm_id', true), '')::uuid);
