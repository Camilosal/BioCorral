ALTER TABLE public.hens ALTER COLUMN birth_date DROP NOT NULL;
ALTER TABLE public.roosters ALTER COLUMN birth_date DROP NOT NULL;
ALTER TABLE public.broiler_batches ALTER COLUMN start_date DROP NOT NULL;
