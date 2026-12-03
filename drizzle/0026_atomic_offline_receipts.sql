ALTER TABLE public.offline_mutation_receipts
    ADD COLUMN actor_id uuid,
    ADD COLUMN intent_hash varchar(64),
    DROP CONSTRAINT offline_mutation_receipts_pkey,
    ADD PRIMARY KEY (farm_id, mutation_id);
