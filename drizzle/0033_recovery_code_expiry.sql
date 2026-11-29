ALTER TABLE public.users
  ADD COLUMN recovery_code_expires_at timestamp;

-- Existing emergency codes were sent in registration email and had no useful expiry.
-- Invalidate them at promotion; users request a fresh, 15-minute one-time code.
UPDATE public.users
SET recovery_code_expires_at = NOW() - interval '1 second'
WHERE recovery_code_hash IS NOT NULL;

GRANT UPDATE (recovery_code_expires_at)
  ON public.users TO gallinero_identity_role;
