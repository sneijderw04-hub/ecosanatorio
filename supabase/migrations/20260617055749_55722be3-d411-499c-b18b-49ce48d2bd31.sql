ALTER TABLE public.study_types
  ADD COLUMN IF NOT EXISTS enabled_days integer[] NOT NULL DEFAULT '{3,5,6}';

ALTER TABLE public.reservations
  ADD COLUMN IF NOT EXISTS queue_number integer;

INSERT INTO public.app_settings (key, value)
VALUES ('saturday_mode', 'slots')
ON CONFLICT (key) DO NOTHING;