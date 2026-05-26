
ALTER TABLE public.reservations
  ADD COLUMN IF NOT EXISTS patient_phone text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS notes text NOT NULL DEFAULT '';
