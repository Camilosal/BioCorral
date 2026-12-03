ALTER TABLE public.ai_actions
  ADD COLUMN confirmation_version integer,
  ADD COLUMN confirmation_request jsonb;
