ALTER TABLE broiler_batches
  ALTER COLUMN target_weeks DROP DEFAULT,
  ALTER COLUMN target_weeks DROP NOT NULL,
  ALTER COLUMN target_weight_kg DROP DEFAULT,
  ALTER COLUMN target_weight_kg DROP NOT NULL;
