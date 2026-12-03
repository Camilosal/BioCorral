ALTER TABLE public.feed_movements
  ADD COLUMN batch_id uuid REFERENCES public.broiler_batches(id) ON DELETE SET NULL,
  ADD COLUMN production_purpose varchar(20)
    CHECK (production_purpose IN ('postura_huevo', 'engorde_carne', 'cria'));
CREATE INDEX feed_movements_batch_date_idx ON public.feed_movements (farm_id, batch_id, date) WHERE batch_id IS NOT NULL;
ALTER TABLE public.egg_production ADD COLUMN average_egg_weight_g numeric(7,2) CHECK (average_egg_weight_g > 0);
ALTER TABLE public.broiler_batches ADD COLUMN initial_live_weight_kg numeric(12,3) CHECK (initial_live_weight_kg > 0);
ALTER TABLE public.mortality_records ADD COLUMN total_weight_kg numeric(12,3) CHECK (total_weight_kg > 0);
