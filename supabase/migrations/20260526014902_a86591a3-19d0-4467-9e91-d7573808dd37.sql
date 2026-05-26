ALTER TABLE public.reservations ADD COLUMN IF NOT EXISTS manage_token text UNIQUE;

UPDATE public.reservations SET manage_token = replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-','') WHERE manage_token IS NULL;

ALTER TABLE public.reservations ALTER COLUMN manage_token SET NOT NULL;
ALTER TABLE public.reservations ALTER COLUMN manage_token SET DEFAULT (replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-',''));

CREATE INDEX IF NOT EXISTS reservations_manage_token_idx ON public.reservations(manage_token);