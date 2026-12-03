CREATE FUNCTION public.lock_operational_day(target_farm uuid, target_day date)
RETURNS void LANGUAGE sql VOLATILE STRICT SET search_path = pg_catalog AS $$
  SELECT pg_advisory_xact_lock(hashtextextended(
    'operational-day:' || target_farm::text || ':' || (target_day - DATE '2000-01-01')::text, 0));
$$;

CREATE FUNCTION public.assert_operational_day_open(target_farm uuid, target_day date)
RETURNS void LANGUAGE plpgsql VOLATILE STRICT SET search_path = pg_catalog AS $$
BEGIN
  PERFORM public.lock_operational_day(target_farm, target_day);
  IF EXISTS (
    SELECT FROM public.daily_closures
    WHERE farm_id = target_farm AND closure_date = target_day AND status = 'cerrado'
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001', CONSTRAINT = 'daily_closure_write_guard',
      MESSAGE = 'La jornada ya está cerrada. Reábrela antes de registrar cambios.',
      DETAIL = to_char(target_day, 'YYYY-MM-DD');
  END IF;
END
$$;

CREATE FUNCTION public.guard_operational_row_day()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.assert_operational_day_open(NEW.farm_id, NEW.date);
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    PERFORM public.assert_operational_day_open(OLD.farm_id, OLD.date);
    RETURN OLD;
  END IF;

  IF (OLD.farm_id, OLD.date) < (NEW.farm_id, NEW.date) THEN
    PERFORM public.assert_operational_day_open(OLD.farm_id, OLD.date);
    PERFORM public.assert_operational_day_open(NEW.farm_id, NEW.date);
  ELSE
    PERFORM public.assert_operational_day_open(NEW.farm_id, NEW.date);
    IF (OLD.farm_id, OLD.date) IS DISTINCT FROM (NEW.farm_id, NEW.date) THEN
      PERFORM public.assert_operational_day_open(OLD.farm_id, OLD.date);
    END IF;
  END IF;
  RETURN NEW;
END
$$;

DO $$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'egg_production', 'egg_sales', 'chicken_sales', 'meat_sales', 'manure_sales',
    'mortality_records', 'transactions', 'health_control', 'feed_movements',
    'supply_movements', 'animal_location_movements', 'egg_losses', 'meat_losses',
    'slaughter', 'autoconsumo_logs'
  ] LOOP
    EXECUTE format('CREATE TRIGGER guard_operational_day
      BEFORE INSERT OR UPDATE OR DELETE ON public.%I
      FOR EACH ROW EXECUTE FUNCTION public.guard_operational_row_day()', table_name);
  END LOOP;
END
$$;
