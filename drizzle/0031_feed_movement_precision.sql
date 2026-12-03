-- Preserve gram-level rations when feed is recorded in kilograms.
ALTER TABLE public.feed_inventory
  ALTER COLUMN current_stock TYPE numeric(13, 5)
  USING current_stock::numeric(13, 5);
--> statement-breakpoint
ALTER TABLE public.feed_movements
  ALTER COLUMN quantity TYPE numeric(13, 5)
  USING quantity::numeric(13, 5);
