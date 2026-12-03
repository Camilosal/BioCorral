ALTER TABLE public.sessions
  ADD COLUMN ephemeral boolean NOT NULL DEFAULT false;
