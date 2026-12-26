-- Portal de pacientes (PACS): N° de orden correlativo (código de acceso 1..1000)
-- + archivos (informes PDF e imágenes) que el personal sube para cada paciente.

CREATE SEQUENCE IF NOT EXISTS public.patient_order_seq
  AS integer
  START WITH 1
  INCREMENT BY 1
  MINVALUE 1
  MAXVALUE 1000
  CACHE 1;

CREATE TABLE IF NOT EXISTS public.patients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone text NOT NULL UNIQUE,
  name text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  order_number integer NOT NULL UNIQUE DEFAULT nextval('public.patient_order_seq'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER SEQUENCE public.patient_order_seq OWNED BY public.patients.order_number;

CREATE TABLE IF NOT EXISTS public.patient_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'pdf' CHECK (kind IN ('pdf', 'image')),
  title text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  file_name text NOT NULL DEFAULT '',
  storage_path text NOT NULL UNIQUE,
  mime_type text NOT NULL DEFAULT '',
  size_bytes bigint NOT NULL DEFAULT 0,
  uploaded_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS patient_files_patient_id_idx ON public.patient_files (patient_id);

-- Solo las server functions (service_role) acceden a estas tablas.
ALTER TABLE public.patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_files ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.patients FROM anon, authenticated;
REVOKE ALL ON public.patient_files FROM anon, authenticated;
GRANT ALL ON public.patients TO service_role;
GRANT ALL ON public.patient_files TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.patient_order_seq TO service_role;

-- Bucket privado para informes e imágenes de pacientes (se sirven con URLs firmadas).
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'patient-files',
  'patient-files',
  false,
  10485760,
  ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO NOTHING;

-- PIN de recepción configurable (antes estaba fijo en el código).
INSERT INTO public.app_settings (key, value)
VALUES ('reception_pin', '2000')
ON CONFLICT (key) DO NOTHING;
