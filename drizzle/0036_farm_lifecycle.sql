BEGIN;

ALTER TABLE public.farms
  ADD COLUMN IF NOT EXISTS lifecycle_state varchar(24) NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS lifecycle_epoch uuid NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS lifecycle_generation integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS deletion_requested_at timestamptz,
  ADD COLUMN IF NOT EXISTS purge_after timestamptz,
  ADD COLUMN IF NOT EXISTS purge_started_at timestamptz,
  ADD COLUMN IF NOT EXISTS purged_at timestamptz;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'farms_lifecycle_state_check') THEN
    ALTER TABLE public.farms ADD CONSTRAINT farms_lifecycle_state_check
      CHECK (lifecycle_state IN ('active', 'deletion_pending', 'purging', 'purged'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'farms_lifecycle_deadline_check') THEN
    ALTER TABLE public.farms ADD CONSTRAINT farms_lifecycle_deadline_check
      CHECK ((lifecycle_state = 'active' AND deletion_requested_at IS NULL AND purge_after IS NULL)
        OR lifecycle_state <> 'active');
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS farms_lifecycle_purge_idx
  ON public.farms (purge_after, id) WHERE lifecycle_state IN ('deletion_pending', 'purging');

CREATE TABLE IF NOT EXISTS public.farm_lifecycle_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id uuid NOT NULL,
  actor_user_id uuid,
  event_type varchar(32) NOT NULL CHECK (event_type IN ('deletion_requested', 'deletion_cancelled', 'purge_started', 'purge_completed', 'purge_failed')),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  details jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS farm_lifecycle_events_farm_time_idx
  ON public.farm_lifecycle_events (farm_id, occurred_at DESC);

CREATE TABLE IF NOT EXISTS public.farm_lifecycle_tombstones (
  farm_id uuid PRIMARY KEY,
  deletion_requested_at timestamptz NOT NULL,
  purge_after timestamptz NOT NULL,
  purge_started_at timestamptz,
  purged_at timestamptz,
  retain_backup_until timestamptz,
  manifest jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.farm_lifecycle_purge_items (
  farm_id uuid NOT NULL,
  table_name text NOT NULL,
  ordinal integer NOT NULL DEFAULT 0,
  planned_rows bigint NOT NULL DEFAULT 0,
  deleted_rows bigint NOT NULL DEFAULT 0,
  status varchar(16) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed')),
  last_error_code varchar(64),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (farm_id, table_name)
);
ALTER TABLE public.farm_lifecycle_purge_items ADD COLUMN IF NOT EXISTS ordinal integer NOT NULL DEFAULT 0;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gallinero_farm_purger') THEN
    CREATE ROLE gallinero_farm_purger NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
  END IF;
END $$;

GRANT USAGE ON SCHEMA public TO gallinero_farm_purger;
GRANT SELECT, UPDATE ON public.farms TO gallinero_farm_purger;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.farm_lifecycle_events,
  public.farm_lifecycle_tombstones, public.farm_lifecycle_purge_items TO gallinero_control_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.farm_lifecycle_events,
  public.farm_lifecycle_tombstones, public.farm_lifecycle_purge_items TO gallinero_farm_purger;
GRANT SELECT, UPDATE (revoked_at) ON public.export_tokens TO gallinero_control_role;
DROP POLICY IF EXISTS runtime_control_access ON public.export_tokens;
CREATE POLICY runtime_control_access ON public.export_tokens FOR ALL TO gallinero_control_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS lifecycle_purger_farms ON public.farms;
CREATE POLICY lifecycle_purger_farms ON public.farms FOR ALL TO gallinero_farm_purger USING (true) WITH CHECK (true);

ALTER TABLE public.farm_lifecycle_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.farm_lifecycle_events FORCE ROW LEVEL SECURITY;
ALTER TABLE public.farm_lifecycle_tombstones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.farm_lifecycle_tombstones FORCE ROW LEVEL SECURITY;
ALTER TABLE public.farm_lifecycle_purge_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.farm_lifecycle_purge_items FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS lifecycle_control_access ON public.farm_lifecycle_events;
CREATE POLICY lifecycle_control_access ON public.farm_lifecycle_events
  FOR ALL TO gallinero_control_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS lifecycle_purger_access ON public.farm_lifecycle_events;
CREATE POLICY lifecycle_purger_access ON public.farm_lifecycle_events
  FOR ALL TO gallinero_farm_purger USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS lifecycle_control_access ON public.farm_lifecycle_tombstones;
CREATE POLICY lifecycle_control_access ON public.farm_lifecycle_tombstones
  FOR ALL TO gallinero_control_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS lifecycle_purger_access ON public.farm_lifecycle_tombstones;
CREATE POLICY lifecycle_purger_access ON public.farm_lifecycle_tombstones
  FOR ALL TO gallinero_farm_purger USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS lifecycle_control_access ON public.farm_lifecycle_purge_items;
CREATE POLICY lifecycle_control_access ON public.farm_lifecycle_purge_items
  FOR ALL TO gallinero_control_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS lifecycle_purger_access ON public.farm_lifecycle_purge_items;
CREATE POLICY lifecycle_purger_access ON public.farm_lifecycle_purge_items
  FOR ALL TO gallinero_farm_purger USING (true) WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.guard_farm_lifecycle_write()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_farm_id uuid;
  v_owner_id uuid;
  v_state text;
  v_user_id uuid;
  v_purge_farm text;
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
  IF current_user = 'gallinero_farm_purger' AND v_purge_farm = v_farm_id::text THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
  END IF;

  -- Serialize tenant writes with lifecycle transitions and the start of purging.
  -- The API and purge procedures take the matching exclusive lock.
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

DO $$
DECLARE t record;
BEGIN
  FOR t IN
    SELECT c.relname
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r'
      AND c.relname NOT IN ('farm_lifecycle_events', 'farm_lifecycle_tombstones', 'farm_lifecycle_purge_items')
      AND EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'farm_id' AND NOT a.attisdropped)
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.relname);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', t.relname);
    EXECUTE format('GRANT SELECT, UPDATE, DELETE ON TABLE public.%I TO gallinero_farm_purger', t.relname);
    EXECUTE format('DROP POLICY IF EXISTS lifecycle_purger_scope ON public.%I', t.relname);
    EXECUTE format('CREATE POLICY lifecycle_purger_scope ON public.%I FOR ALL TO gallinero_farm_purger USING (true) WITH CHECK (true)', t.relname);
    EXECUTE format('DROP TRIGGER IF EXISTS farm_lifecycle_write_guard ON public.%I', t.relname);
    EXECUTE format('CREATE TRIGGER farm_lifecycle_write_guard BEFORE INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.guard_farm_lifecycle_write()', t.relname);
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.revoke_farm_integration_secrets(p_farm_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_count integer;
BEGIN
  IF NOT pg_has_role(session_user, 'gallinero_control_role', 'USAGE')
     AND NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = session_user AND rolsuper) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'FARM_LIFECYCLE_FORBIDDEN';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.farms WHERE id = p_farm_id AND lifecycle_state = 'active') THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'FARM_LIFECYCLE_NOT_ACTIVE';
  END IF;
  PERFORM set_config('app.current_farm_id', p_farm_id::text, true);
  PERFORM set_config('app.lifecycle_purge_farm_id', p_farm_id::text, true);
  UPDATE public.app_settings SET value = '', updated_at = now()
    WHERE farm_id = p_farm_id AND key ~* '(secret|token|password|credential|api[_-]?key|authorization)';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;
ALTER FUNCTION public.revoke_farm_integration_secrets(uuid) OWNER TO gallinero_farm_purger;

CREATE OR REPLACE FUNCTION public.preview_farm_lifecycle_purge(p_farm_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_farm record;
  v_entry record;
  v_manifest jsonb := '[]'::jsonb;
  v_count bigint;
BEGIN
  IF NOT pg_has_role(session_user, 'gallinero_control_role', 'USAGE')
     AND NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = session_user AND rolsuper) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'FARM_LIFECYCLE_FORBIDDEN';
  END IF;
  SELECT id, lifecycle_state, deletion_requested_at, purge_after INTO v_farm
  FROM public.farms WHERE id = p_farm_id;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'FARM_LIFECYCLE_FARM_MISSING'; END IF;
  PERFORM set_config('app.current_farm_id', p_farm_id::text, true);
  FOR v_entry IN
    SELECT c.oid::regclass AS relation, c.relname
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r'
      AND c.relname NOT IN ('farm_lifecycle_events', 'farm_lifecycle_tombstones', 'farm_lifecycle_purge_items')
      AND EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'farm_id' AND NOT a.attisdropped)
    ORDER BY c.relname
  LOOP
    EXECUTE format('SELECT count(*) FROM %s WHERE farm_id = $1', v_entry.relation)
      INTO v_count USING p_farm_id;
    v_manifest := v_manifest || jsonb_build_array(jsonb_build_object('table', v_entry.relname, 'rows', v_count));
  END LOOP;
  RETURN jsonb_build_object(
    'farmId', p_farm_id,
    'state', v_farm.lifecycle_state,
    'eligible', v_farm.lifecycle_state IN ('deletion_pending', 'purging') AND v_farm.purge_after <= now(),
    'purgeAfter', v_farm.purge_after,
    'manifest', v_manifest
  );
END;
$$;
ALTER FUNCTION public.preview_farm_lifecycle_purge(uuid) OWNER TO gallinero_farm_purger;

CREATE OR REPLACE FUNCTION public.prepare_farm_lifecycle_purge(p_farm_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_farm record;
  v_entry record;
  v_fk record;
  v_join text;
  v_set text;
  v_condition text;
  v_exists boolean;
  v_has_farm_id boolean;
  v_plan jsonb := '[]'::jsonb;
  v_count bigint;
  v_rel oid;
BEGIN
  IF NOT pg_has_role(session_user, 'gallinero_control_role', 'USAGE')
     AND NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = session_user AND rolsuper) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'FARM_LIFECYCLE_FORBIDDEN';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('farm-lifecycle:' || p_farm_id::text, 0));
  SELECT id, lifecycle_state, deletion_requested_at, purge_after INTO v_farm
  FROM public.farms WHERE id = p_farm_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'FARM_LIFECYCLE_FARM_MISSING'; END IF;
  IF v_farm.lifecycle_state = 'purged' THEN
    RETURN jsonb_build_object('farmId', p_farm_id, 'state', 'purged', 'alreadyPurged', true);
  END IF;
  IF v_farm.lifecycle_state NOT IN ('deletion_pending', 'purging') OR v_farm.purge_after > now() THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'FARM_LIFECYCLE_NOT_ELIGIBLE';
  END IF;
  IF v_farm.lifecycle_state = 'purging' THEN
    SELECT COALESCE(jsonb_agg(jsonb_build_object('table', table_name, 'plannedRows', planned_rows, 'deletedRows', deleted_rows, 'status', status) ORDER BY table_name), '[]'::jsonb)
      INTO v_plan FROM public.farm_lifecycle_purge_items WHERE farm_id = p_farm_id;
    RETURN jsonb_build_object('farmId', p_farm_id, 'state', 'purging', 'manifest', v_plan, 'resumed', true);
  END IF;
  PERFORM set_config('app.current_farm_id', p_farm_id::text, true);

  -- Reject before changing anything if another farm or a non-tenant table references this farm's rows.
  FOR v_fk IN
    SELECT c.oid, c.conrelid::regclass AS child_relation, c.confrelid::regclass AS parent_relation,
           c.conrelid AS child_oid, c.confrelid AS parent_oid
    FROM pg_constraint c JOIN pg_namespace n ON n.oid = (SELECT relnamespace FROM pg_class WHERE oid = c.conrelid)
    WHERE c.contype = 'f' AND n.nspname = 'public'
      AND EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.confrelid AND a.attname = 'farm_id' AND NOT a.attisdropped)
  LOOP
    SELECT EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = v_fk.child_oid AND a.attname = 'farm_id' AND NOT a.attisdropped)
      INTO v_has_farm_id;
    SELECT string_agg(format('c.%I = p.%I', ca.attname, pa.attname), ' AND ' ORDER BY k.ord)
      INTO v_join
    FROM pg_constraint fk
    JOIN LATERAL unnest(fk.conkey, fk.confkey) WITH ORDINALITY k(child_attnum, parent_attnum, ord) ON true
    JOIN pg_attribute ca ON ca.attrelid = fk.conrelid AND ca.attnum = k.child_attnum
    JOIN pg_attribute pa ON pa.attrelid = fk.confrelid AND pa.attnum = k.parent_attnum
    WHERE fk.oid = v_fk.oid;
    IF v_has_farm_id THEN
      EXECUTE format('SELECT EXISTS (SELECT 1 FROM %s c JOIN %s p ON %s WHERE p.farm_id = $1 AND c.farm_id IS DISTINCT FROM $1)', v_fk.child_relation, v_fk.parent_relation, v_join)
        INTO v_exists USING p_farm_id;
    ELSE
      EXECUTE format('SELECT EXISTS (SELECT 1 FROM %s c JOIN %s p ON %s WHERE p.farm_id = $1)', v_fk.child_relation, v_fk.parent_relation, v_join)
        INTO v_exists USING p_farm_id;
    END IF;
    IF v_exists THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'FARM_LIFECYCLE_CROSS_TENANT_REFERENCE';
    END IF;
  END LOOP;

  CREATE TEMP TABLE IF NOT EXISTS r7d_purge_remaining(relid oid PRIMARY KEY) ON COMMIT DROP;
  TRUNCATE pg_temp.r7d_purge_remaining;
  INSERT INTO pg_temp.r7d_purge_remaining(relid)
  SELECT c.oid FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind = 'r'
    AND c.relname NOT IN ('farm_lifecycle_events', 'farm_lifecycle_tombstones', 'farm_lifecycle_purge_items')
    AND EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'farm_id' AND NOT a.attisdropped);

  -- Nullable references are removed only inside the target tenant so cycles cannot make the purge order ambiguous.
  PERFORM set_config('app.current_farm_id', p_farm_id::text, true);
  PERFORM set_config('app.lifecycle_purge_farm_id', p_farm_id::text, true);
  FOR v_fk IN
    SELECT c.oid, c.conrelid::regclass AS child_relation
    FROM pg_constraint c
    WHERE c.contype = 'f'
      AND EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.conrelid AND a.attname = 'farm_id' AND NOT a.attisdropped)
      AND EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.confrelid AND a.attname = 'farm_id' AND NOT a.attisdropped)
      AND NOT EXISTS (
        SELECT 1 FROM unnest(c.conkey) k(attnum)
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.attnum
        WHERE a.attnotnull
      )
  LOOP
    SELECT string_agg(format('%I = NULL', a.attname), ', ' ORDER BY k.ord),
           string_agg(format('%I IS NOT NULL', a.attname), ' OR ' ORDER BY k.ord)
      INTO v_set, v_condition
    FROM pg_constraint fk
    JOIN LATERAL unnest(fk.conkey) WITH ORDINALITY k(attnum, ord) ON true
    JOIN pg_attribute a ON a.attrelid = fk.conrelid AND a.attnum = k.attnum
    WHERE fk.oid = v_fk.oid;
    EXECUTE format('UPDATE %s SET %s WHERE farm_id = $1 AND (%s)', v_fk.child_relation, v_set, v_condition)
      USING p_farm_id;
  END LOOP;

  CREATE TEMP TABLE IF NOT EXISTS r7d_purge_plan(ord integer GENERATED ALWAYS AS IDENTITY, relid oid PRIMARY KEY, table_name text NOT NULL, planned_rows bigint NOT NULL) ON COMMIT DROP;
  TRUNCATE pg_temp.r7d_purge_plan RESTART IDENTITY;
  LOOP
    SELECT r.relid INTO v_rel
    FROM pg_temp.r7d_purge_remaining r
    WHERE NOT EXISTS (
      SELECT 1 FROM pg_constraint fk
      JOIN pg_temp.r7d_purge_remaining child_remaining ON child_remaining.relid = fk.conrelid
      WHERE fk.contype = 'f' AND fk.confrelid = r.relid AND fk.conrelid <> fk.confrelid
        AND EXISTS (
          SELECT 1 FROM unnest(fk.conkey) k(attnum)
          JOIN pg_attribute a ON a.attrelid = fk.conrelid AND a.attnum = k.attnum
          WHERE a.attnotnull
        )
    )
    ORDER BY r.relid::regclass::text
    LIMIT 1;
    EXIT WHEN NOT FOUND;
    EXECUTE format('SELECT count(*) FROM %s WHERE farm_id = $1', v_rel::regclass)
      INTO v_count USING p_farm_id;
    INSERT INTO pg_temp.r7d_purge_plan(relid, table_name, planned_rows)
      VALUES (v_rel, v_rel::regclass::text, v_count);
    DELETE FROM pg_temp.r7d_purge_remaining WHERE relid = v_rel;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_temp.r7d_purge_remaining) THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'FARM_LIFECYCLE_FK_CYCLE_BLOCKED';
  END IF;

  IF v_farm.lifecycle_state = 'deletion_pending' THEN
    UPDATE public.farms SET lifecycle_state = 'purging', purge_started_at = COALESCE(purge_started_at, now()) WHERE id = p_farm_id;
    INSERT INTO public.farm_lifecycle_tombstones (farm_id, deletion_requested_at, purge_after, purge_started_at, updated_at)
    VALUES (p_farm_id, v_farm.deletion_requested_at, v_farm.purge_after, now(), now())
    ON CONFLICT (farm_id) DO UPDATE SET purge_started_at = COALESCE(farm_lifecycle_tombstones.purge_started_at, now()), updated_at = now();
    DELETE FROM public.farm_lifecycle_purge_items WHERE farm_id = p_farm_id;
    FOR v_entry IN SELECT ord, table_name, planned_rows FROM pg_temp.r7d_purge_plan ORDER BY ord LOOP
      INSERT INTO public.farm_lifecycle_purge_items (farm_id, table_name, ordinal, planned_rows, status)
      VALUES (p_farm_id, v_entry.table_name, v_entry.ord, v_entry.planned_rows, 'pending');
    END LOOP;
    INSERT INTO public.farm_lifecycle_events (farm_id, event_type, details)
    VALUES (p_farm_id, 'purge_started', jsonb_build_object('tables', (SELECT count(*) FROM pg_temp.r7d_purge_plan)));
  END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object('table', table_name, 'rows', planned_rows) ORDER BY ord), '[]'::jsonb)
    INTO v_plan FROM pg_temp.r7d_purge_plan;
  RETURN jsonb_build_object('farmId', p_farm_id, 'state', 'purging', 'manifest', v_plan);
END;
$$;
ALTER FUNCTION public.prepare_farm_lifecycle_purge(uuid) OWNER TO gallinero_farm_purger;

CREATE OR REPLACE FUNCTION public.purge_farm_lifecycle_item(p_farm_id uuid, p_table_name text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_item record;
  v_rel regclass;
  v_batch bigint := 0;
  v_total bigint;
  v_next_status text;
BEGIN
  IF NOT pg_has_role(session_user, 'gallinero_control_role', 'USAGE')
     AND NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = session_user AND rolsuper) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'FARM_LIFECYCLE_FORBIDDEN';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('farm-purge-item:' || p_farm_id::text || ':' || p_table_name, 0));
  SELECT * INTO v_item FROM public.farm_lifecycle_purge_items
    WHERE farm_id = p_farm_id AND table_name = p_table_name FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'FARM_LIFECYCLE_ITEM_UNKNOWN'; END IF;
  IF v_item.status = 'completed' THEN
    RETURN jsonb_build_object('farmId', p_farm_id, 'table', p_table_name, 'status', 'completed', 'rows', v_item.deleted_rows, 'alreadyCompleted', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.farms WHERE id = p_farm_id AND lifecycle_state = 'purging') THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'FARM_LIFECYCLE_NOT_PURGING';
  END IF;
  IF p_table_name !~ '^[a-z][a-z0-9_]*$' THEN RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'FARM_LIFECYCLE_INVALID_TABLE'; END IF;
  SELECT c.oid::regclass INTO v_rel
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relname = p_table_name AND c.relkind = 'r'
    AND EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'farm_id' AND NOT a.attisdropped)
    AND c.relname NOT IN ('farm_lifecycle_events', 'farm_lifecycle_tombstones', 'farm_lifecycle_purge_items');
  IF v_rel IS NULL THEN RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'FARM_LIFECYCLE_INVALID_TABLE'; END IF;
  PERFORM set_config('app.current_farm_id', p_farm_id::text, true);
  PERFORM set_config('app.lifecycle_purge_farm_id', p_farm_id::text, true);
  EXECUTE format('DELETE FROM %s WHERE ctid IN (SELECT ctid FROM %s WHERE farm_id = $1 LIMIT 1000)', v_rel, v_rel)
    USING p_farm_id;
  GET DIAGNOSTICS v_batch = ROW_COUNT;
  v_total := v_item.deleted_rows + v_batch;
  IF v_total > v_item.planned_rows THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'FARM_LIFECYCLE_MANIFEST_MISMATCH';
  END IF;
  v_next_status := CASE WHEN v_total = v_item.planned_rows THEN 'completed' ELSE 'pending' END;
  UPDATE public.farm_lifecycle_purge_items SET deleted_rows = v_total, status = v_next_status, last_error_code = NULL, updated_at = now()
    WHERE farm_id = p_farm_id AND table_name = p_table_name;
  RETURN jsonb_build_object('farmId', p_farm_id, 'table', p_table_name, 'status', v_next_status, 'batchRows', v_batch, 'deletedRows', v_total, 'plannedRows', v_item.planned_rows);
END;
$$;
ALTER FUNCTION public.purge_farm_lifecycle_item(uuid, text) OWNER TO gallinero_farm_purger;

CREATE OR REPLACE FUNCTION public.finalize_farm_lifecycle_purge(p_farm_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_manifest jsonb;
  v_incomplete boolean;
BEGIN
  IF NOT pg_has_role(session_user, 'gallinero_control_role', 'USAGE')
     AND NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = session_user AND rolsuper) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'FARM_LIFECYCLE_FORBIDDEN';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('farm-lifecycle:' || p_farm_id::text, 0));
  IF EXISTS (SELECT 1 FROM public.farms WHERE id = p_farm_id AND lifecycle_state = 'purged') THEN
    SELECT manifest INTO v_manifest FROM public.farm_lifecycle_tombstones WHERE farm_id = p_farm_id;
    RETURN jsonb_build_object('farmId', p_farm_id, 'state', 'purged', 'manifest', COALESCE(v_manifest, '[]'::jsonb), 'alreadyPurged', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.farms WHERE id = p_farm_id AND lifecycle_state = 'purging') THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'FARM_LIFECYCLE_NOT_PURGING';
  END IF;
  SELECT EXISTS (SELECT 1 FROM public.farm_lifecycle_purge_items WHERE farm_id = p_farm_id AND status <> 'completed')
    INTO v_incomplete;
  IF v_incomplete THEN RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'FARM_LIFECYCLE_ITEMS_INCOMPLETE'; END IF;
  SELECT COALESCE(jsonb_agg(jsonb_build_object('table', table_name, 'plannedRows', planned_rows, 'deletedRows', deleted_rows) ORDER BY ordinal, table_name), '[]'::jsonb)
    INTO v_manifest FROM public.farm_lifecycle_purge_items WHERE farm_id = p_farm_id;
  UPDATE public.farms SET lifecycle_state = 'purged', purged_at = now(), lifecycle_epoch = gen_random_uuid(), lifecycle_generation = lifecycle_generation + 1,
    owner_user_id = NULL, sensor_token_hash = NULL, sensor_token_prefix = NULL,
    name = 'Granja eliminada', slug = 'eliminada-' || replace(id::text, '-', '')
    WHERE id = p_farm_id;
  UPDATE public.farm_lifecycle_tombstones SET purged_at = now(), retain_backup_until = now() + interval '30 days', manifest = v_manifest, updated_at = now()
    WHERE farm_id = p_farm_id;
  UPDATE public.farm_lifecycle_events SET actor_user_id = NULL WHERE farm_id = p_farm_id;
  INSERT INTO public.farm_lifecycle_events (farm_id, event_type, details)
    VALUES (p_farm_id, 'purge_completed', jsonb_build_object('manifest', v_manifest));
  RETURN jsonb_build_object('farmId', p_farm_id, 'state', 'purged', 'manifest', v_manifest);
END;
$$;
ALTER FUNCTION public.finalize_farm_lifecycle_purge(uuid) OWNER TO gallinero_farm_purger;

REVOKE ALL ON FUNCTION public.revoke_farm_integration_secrets(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.preview_farm_lifecycle_purge(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.prepare_farm_lifecycle_purge(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.purge_farm_lifecycle_item(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.finalize_farm_lifecycle_purge(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.revoke_farm_integration_secrets(uuid) TO gallinero_control_role;
GRANT EXECUTE ON FUNCTION public.preview_farm_lifecycle_purge(uuid) TO gallinero_control_role;
GRANT EXECUTE ON FUNCTION public.prepare_farm_lifecycle_purge(uuid) TO gallinero_control_role;
GRANT EXECUTE ON FUNCTION public.purge_farm_lifecycle_item(uuid, text) TO gallinero_control_role;
GRANT EXECUTE ON FUNCTION public.finalize_farm_lifecycle_purge(uuid) TO gallinero_control_role;

COMMIT;
