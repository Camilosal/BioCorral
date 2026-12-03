-- El borrado definitivo de una granja quedaba bloqueado si tenía eventos de suscripción:
-- el guard append-only no distinguía entre una escritura de la aplicación y el purge
-- autorizado, así que toda granja con facturación se detenía a mitad de la baja.
-- Se replica la condición ya usada por guard_farm_lifecycle_write(): solo el rol purgador,
-- y solo mientras la granja objetivo está en 'purging' dentro de la misma transacción.
CREATE OR REPLACE FUNCTION public.reject_farm_subscription_event_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE'
     AND current_user = 'gallinero_farm_purger'
     AND current_setting('app.lifecycle_purge_farm_id', true) = (to_jsonb(OLD)->>'farm_id') THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'farm_subscription_events is append-only';
END;
$$;
