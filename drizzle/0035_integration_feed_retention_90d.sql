-- ERP change events are retained for a 90-day recovery window.
-- Keep the public function signature and its tenant-context guard stable.
CREATE OR REPLACE FUNCTION public.prune_farm_integration_changes(p_farm_id uuid)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  active_farm_id uuid;
  pruned_through bigint;
BEGIN
  active_farm_id := NULLIF(current_setting('app.current_farm_id', true), '')::uuid;
  IF active_farm_id IS DISTINCT FROM p_farm_id THEN
    RAISE EXCEPTION 'integration cursor farm context mismatch';
  END IF;

  WITH expired AS (
    DELETE FROM public.farm_integration_changes
    WHERE farm_id = p_farm_id AND changed_at < clock_timestamp() - interval '90 days'
    RETURNING revision
  )
  UPDATE public.farm_integration_cursors c
  SET pruned_through_revision = GREATEST(
    c.pruned_through_revision,
    COALESCE((SELECT max(revision) FROM expired), c.pruned_through_revision)
  )
  WHERE c.farm_id = p_farm_id
  RETURNING c.pruned_through_revision INTO pruned_through;

  RETURN COALESCE(pruned_through, 0);
END
$$;

COMMENT ON FUNCTION public.prune_farm_integration_changes(uuid)
  IS 'Deletes farm integration change events older than 90 days and advances the stale-cursor floor.';
