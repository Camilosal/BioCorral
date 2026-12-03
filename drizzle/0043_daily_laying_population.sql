ALTER TABLE public.egg_production ADD COLUMN birds_at_start integer CHECK (birds_at_start > 0);
