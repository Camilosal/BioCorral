BEGIN;

CREATE OR REPLACE FUNCTION public.guard_farm_lifecycle_write()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_farm_id uuid;
  v_owner_id uuid;
  v_state text;
  v_user_id uuid;
  v_purge_farm text;
  v_is_purge_actor boolean;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_farm_id := (to_jsonb(OLD)->>'farm_id')::uuid;
    v_user_id := CASE WHEN TG_TABLE_NAME IN ('sessions', 'auth_session_receipts') THEN (to_jsonb(OLD)->>'user_id')::uuid ELSE NULL END;
  ELSE
    v_farm_id := (to_jsonb(NEW)->>'farm_id')::uuid;
    v_user_id := CASE WHEN TG_TABLE_NAME IN ('sessions', 'auth_session_receipts') THEN (to_jsonb(NEW)->>'user_id')::uuid ELSE NULL END;
  END IF;
  IF v_farm_id IS NULL THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
  END IF;

  v_purge_farm := current_setting('app.lifecycle_purge_farm_id', true);
  SELECT
    v_purge_farm = v_farm_id::text
    AND (
      EXISTS (SELECT 1 FROM pg_roles WHERE rolname = session_user AND rolsuper)
      OR pg_has_role(session_user, 'gallinero_control_role', 'USAGE')
      OR pg_has_role(session_user, 'gallinero_farm_purger', 'USAGE')
    )
  INTO v_is_purge_actor;
  IF v_is_purge_actor THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
  END IF;

  PERFORM pg_advisory_xact_lock_shared(hashtextextended('farm-lifecycle:' || v_farm_id::text, 0));
  SELECT lifecycle_state, owner_user_id INTO v_state, v_owner_id
  FROM public.farms WHERE id = v_farm_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'FARM_LIFECYCLE_FARM_MISSING';
  END IF;

  -- Logout and session revocation must remain possible during the grace window.
  IF TG_TABLE_NAME = 'sessions' AND TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  -- ERP retention is permitted except while the farm is being purged.
  -- The shared advisory lock fences a race with lifecycle transitions.
  IF TG_TABLE_NAME = 'farm_integration_changes' AND TG_OP = 'DELETE'
     AND v_state NOT IN ('purging', 'purged') THEN
    RETURN OLD;
  END IF;
  IF v_state = 'active' THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
  END IF;
  IF TG_TABLE_NAME IN ('sessions', 'auth_session_receipts') AND TG_OP = 'INSERT'
     AND v_user_id IS NOT NULL AND v_user_id = v_owner_id THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'FARM_LIFECYCLE_BLOCKED';
END;
$$;

REVOKE ALL ON FUNCTION public.guard_farm_lifecycle_write() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.guard_farm_lifecycle_write()
  TO gallinero_tenant_role, gallinero_identity_role, gallinero_control_role, gallinero_farm_purger;

GRANT INSERT, UPDATE ON public.farm_integration_cursors TO gallinero_tenant_role;
DROP POLICY IF EXISTS farm_integration_cursors_tenant_write ON public.farm_integration_cursors;
CREATE POLICY farm_integration_cursors_tenant_write
  ON public.farm_integration_cursors FOR ALL TO gallinero_tenant_role
  USING (farm_id = NULLIF(current_setting('app.current_farm_id', true), '')::uuid)
  WITH CHECK (farm_id = NULLIF(current_setting('app.current_farm_id', true), '')::uuid);

CREATE OR REPLACE FUNCTION public.next_farm_integration_revision(p_farm_id uuid)
RETURNS bigint
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE next_revision bigint;
BEGIN
  PERFORM set_config('app.current_farm_id', p_farm_id::text, true);
  INSERT INTO public.farm_integration_cursors (farm_id, revision, pruned_through_revision)
  VALUES (p_farm_id, 1, 0)
  ON CONFLICT (farm_id) DO UPDATE
    SET revision = public.farm_integration_cursors.revision + 1
  RETURNING revision INTO next_revision;
  RETURN next_revision;
END
$$;

CREATE OR REPLACE FUNCTION public.record_transaction_integration_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  change_farm_id uuid;
  change_transaction_id uuid;
  change_revision bigint;
  change_operation varchar(12);
  before_row jsonb;
  after_row jsonb;
  location_code text;
  location_name text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    change_farm_id := OLD.farm_id;
    change_transaction_id := OLD.id;
    change_operation := 'delete';
    before_row := to_jsonb(OLD);
    after_row := NULL;
  ELSE
    change_farm_id := NEW.farm_id;
    change_transaction_id := NEW.id;
    change_operation := 'upsert';
    after_row := to_jsonb(NEW);
  END IF;

  -- This function runs as gallinero_change_writer, whose write policies depend on
  -- app.current_farm_id. Propagate the authoritative row before touching its feed.
  PERFORM set_config('app.current_farm_id', change_farm_id::text, true);

  IF TG_OP = 'DELETE' THEN
    SELECT l.code, l.name INTO location_code, location_name
      FROM public.farm_locations l
      WHERE l.farm_id = OLD.farm_id AND l.id = OLD.location_id;
    before_row := before_row || jsonb_build_object('location_code', location_code, 'location_name', location_name);
  ELSE
    SELECT l.code, l.name INTO location_code, location_name
      FROM public.farm_locations l
      WHERE l.farm_id = NEW.farm_id AND l.id = NEW.location_id;
    after_row := after_row || jsonb_build_object('location_code', location_code, 'location_name', location_name);
    IF TG_OP = 'UPDATE' THEN
      before_row := to_jsonb(OLD);
      SELECT l.code, l.name INTO location_code, location_name
        FROM public.farm_locations l
        WHERE l.farm_id = OLD.farm_id AND l.id = OLD.location_id;
      before_row := before_row || jsonb_build_object('location_code', location_code, 'location_name', location_name);
    END IF;
  END IF;

  change_revision := public.next_farm_integration_revision(change_farm_id);
  INSERT INTO public.farm_integration_changes
    (farm_id, revision, transaction_id, operation, before_payload, after_payload, changed_at)
  VALUES
    (change_farm_id, change_revision, change_transaction_id, change_operation, before_row, after_row, clock_timestamp());

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION public.record_farm_location_integration_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  transaction_row public.transactions%ROWTYPE;
  change_revision bigint;
  before_row jsonb;
  after_row jsonb;
BEGIN
  PERFORM set_config('app.current_farm_id', NEW.farm_id::text, true);
  FOR transaction_row IN
    SELECT t.* FROM public.transactions t
    WHERE t.farm_id = NEW.farm_id AND t.location_id = NEW.id
  LOOP
    before_row := to_jsonb(transaction_row) ||
      jsonb_build_object('location_code', OLD.code, 'location_name', OLD.name);
    after_row := to_jsonb(transaction_row) ||
      jsonb_build_object('location_code', NEW.code, 'location_name', NEW.name);
    change_revision := public.next_farm_integration_revision(NEW.farm_id);
    INSERT INTO public.farm_integration_changes
      (farm_id, revision, transaction_id, operation, before_payload, after_payload, changed_at)
    VALUES
      (NEW.farm_id, change_revision, transaction_row.id, 'upsert', before_row, after_row, clock_timestamp());
  END LOOP;
  RETURN NEW;
END
$$;

COMMIT;
