CREATE TABLE public.patient_history (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  patient_phone text NOT NULL DEFAULT '',
  patient_name text NOT NULL DEFAULT '',
  study_id uuid REFERENCES public.study_types(id) ON DELETE SET NULL,
  study_name text NOT NULL DEFAULT '',
  study_date date NOT NULL,
  diagnosis text NOT NULL DEFAULT '',
  observations text NOT NULL DEFAULT '',
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX idx_patient_history_phone ON public.patient_history (patient_phone);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.patient_history TO authenticated;
GRANT ALL ON public.patient_history TO service_role;

ALTER TABLE public.patient_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY admin_all_patient_history ON public.patient_history
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
  RETURNS TRIGGER AS $$
  BEGIN
    NEW.updated_at = now();
    RETURN NEW;
  END;
  $$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER update_patient_history_updated_at
  BEFORE UPDATE ON public.patient_history
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();