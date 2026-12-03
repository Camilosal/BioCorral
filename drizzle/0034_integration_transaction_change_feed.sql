DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gallinero_change_writer') THEN
    CREATE ROLE gallinero_change_writer NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
  END IF;
END
$$;

CREATE TABLE public.farm_integration_cursors (
  farm_id uuid PRIMARY KEY,
  revision bigint NOT NULL DEFAULT 0 CHECK (revision >= 0),
  pruned_through_revision bigint NOT NULL DEFAULT 0 CHECK (pruned_through_revision >= 0)
);

CREATE TABLE public.farm_integration_changes (
  farm_id uuid NOT NULL,
  revision bigint NOT NULL CHECK (revision > 0),
  transaction_id uuid NOT NULL,
  operation varchar(12) NOT NULL CHECK (operation IN ('upsert', 'delete')),
  before_payload jsonb,
  after_payload jsonb,
  changed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT farm_integration_changes_pk PRIMARY KEY (farm_id, revision),
  CHECK (
    (operation = 'delete' AND after_payload IS NULL AND before_payload IS NOT NULL)
    OR (operation = 'upsert' AND after_payload IS NOT NULL)
  )
);

CREATE INDEX farm_integration_changes_retention_idx
  ON public.farm_integration_changes (farm_id, changed_at, revision);

ALTER TABLE public.farm_integration_cursors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.farm_integration_cursors FORCE ROW LEVEL SECURITY;
ALTER TABLE public.farm_integration_changes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.farm_integration_changes FORCE ROW LEVEL SECURITY;

CREATE POLICY farm_integration_cursors_tenant_read
  ON public.farm_integration_cursors FOR SELECT TO gallinero_tenant_role
  USING (farm_id = NULLIF(current_setting('app.current_farm_id', true), '')::uuid);
CREATE POLICY farm_integration_cursors_writer
  ON public.farm_integration_cursors TO gallinero_change_writer
  USING (farm_id = NULLIF(current_setting('app.current_farm_id', true), '')::uuid)
  WITH CHECK (farm_id = NULLIF(current_setting('app.current_farm_id', true), '')::uuid);

CREATE POLICY farm_integration_changes_tenant_read
  ON public.farm_integration_changes FOR SELECT TO gallinero_tenant_role
  USING (farm_id = NULLIF(current_setting('app.current_farm_id', true), '')::uuid);
CREATE POLICY farm_integration_changes_writer
  ON public.farm_integration_changes TO gallinero_change_writer
  USING (farm_id = NULLIF(current_setting('app.current_farm_id', true), '')::uuid)
  WITH CHECK (farm_id = NULLIF(current_setting('app.current_farm_id', true), '')::uuid);

GRANT USAGE ON SCHEMA public TO gallinero_change_writer;
GRANT SELECT, INSERT, UPDATE ON public.farm_integration_cursors TO gallinero_change_writer;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.farm_integration_changes TO gallinero_change_writer;
GRANT SELECT ON public.farm_integration_cursors, public.farm_integration_changes TO gallinero_tenant_role;
GRANT SELECT ON public.transactions, public.farm_locations TO gallinero_change_writer;

DROP POLICY IF EXISTS farm_integration_change_writer_read_transactions ON public.transactions;
CREATE POLICY farm_integration_change_writer_read_transactions
  ON public.transactions FOR SELECT TO gallinero_change_writer
  USING (farm_id = NULLIF(current_setting('app.current_farm_id', true), '')::uuid);
DROP POLICY IF EXISTS farm_integration_change_writer_read_locations ON public.farm_locations;
CREATE POLICY farm_integration_change_writer_read_locations
  ON public.farm_locations FOR SELECT TO gallinero_change_writer
  USING (farm_id = NULLIF(current_setting('app.current_farm_id', true), '')::uuid);

-- Freeze transaction/location writes during the initial cursor snapshot so no update falls between
-- the backfill and trigger installation.
LOCK TABLE public.transactions, public.farm_locations IN SHARE ROW EXCLUSIVE MODE;

WITH ranked AS (
  SELECT id, farm_id, row_number() OVER (PARTITION BY farm_id ORDER BY created_at, id) AS revision
  FROM public.transactions
)
INSERT INTO public.farm_integration_changes
  (farm_id, revision, transaction_id, operation, before_payload, after_payload, changed_at)
SELECT
  ranked.farm_id,
  ranked.revision,
  ranked.id,
  'upsert',
  NULL,
  to_jsonb(t) || jsonb_build_object('location_code', l.code, 'location_name', l.name),
  t.created_at
FROM ranked
JOIN public.transactions t ON t.farm_id = ranked.farm_id AND t.id = ranked.id
LEFT JOIN public.farm_locations l ON l.farm_id = t.farm_id AND l.id = t.location_id;

INSERT INTO public.farm_integration_cursors (farm_id, revision)
SELECT farm_id, count(*)::bigint FROM public.transactions GROUP BY farm_id;

CREATE OR REPLACE FUNCTION public.next_farm_integration_revision(p_farm_id uuid)
RETURNS bigint
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
DECLARE next_revision bigint;
BEGIN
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
    SELECT l.code, l.name INTO location_code, location_name
      FROM public.farm_locations l
      WHERE l.farm_id = OLD.farm_id AND l.id = OLD.location_id;
    before_row := before_row || jsonb_build_object('location_code', location_code, 'location_name', location_name);
  ELSE
    change_farm_id := NEW.farm_id;
    change_transaction_id := NEW.id;
    change_operation := 'upsert';
    after_row := to_jsonb(NEW);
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
    WHERE farm_id = p_farm_id AND changed_at < clock_timestamp() - interval '180 days'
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

ALTER FUNCTION public.next_farm_integration_revision(uuid) OWNER TO gallinero_change_writer;
ALTER FUNCTION public.record_transaction_integration_change() OWNER TO gallinero_change_writer;
ALTER FUNCTION public.record_farm_location_integration_change() OWNER TO gallinero_change_writer;
ALTER FUNCTION public.prune_farm_integration_changes(uuid) OWNER TO gallinero_change_writer;

REVOKE ALL ON FUNCTION public.next_farm_integration_revision(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.record_transaction_integration_change() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.record_farm_location_integration_change() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.prune_farm_integration_changes(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.prune_farm_integration_changes(uuid) TO gallinero_tenant_role;

CREATE TRIGGER transactions_integration_change_trigger
  AFTER INSERT OR UPDATE OR DELETE ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION public.record_transaction_integration_change();

CREATE TRIGGER farm_locations_integration_change_trigger
  AFTER UPDATE OF code, name ON public.farm_locations
  FOR EACH ROW
  WHEN (OLD.code IS DISTINCT FROM NEW.code OR OLD.name IS DISTINCT FROM NEW.name)
  EXECUTE FUNCTION public.record_farm_location_integration_change();
