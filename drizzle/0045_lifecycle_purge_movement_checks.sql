BEGIN;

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
      IF v_fk.child_relation::text = 'animal_location_movements' THEN
        EXECUTE format('DELETE FROM %s WHERE farm_id = $1 AND (%s)', v_fk.child_relation, v_condition)
          USING p_farm_id;
      ELSE
        EXECUTE format('UPDATE %s SET %s WHERE farm_id = $1 AND (%s)', v_fk.child_relation, v_set, v_condition)
          USING p_farm_id;
      END IF;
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

COMMIT;
