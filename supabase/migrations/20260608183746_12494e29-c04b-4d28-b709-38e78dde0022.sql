ALTER TABLE public.reservations
  ADD COLUMN IF NOT EXISTS intake_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS attended_at timestamp with time zone;