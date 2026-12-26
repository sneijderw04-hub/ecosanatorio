-- Informes ecográficos completos: guardar la "foto" del informe (datos, textos,
-- membrete, firma e imágenes comprimidas) para poder regenerar y descargar el PDF
-- desde el historial, y vincularlo al archivo PDF publicado en "Mis informes".

ALTER TABLE public.patient_history
  ADD COLUMN IF NOT EXISTS report_data jsonb,
  ADD COLUMN IF NOT EXISTS report_file_id uuid REFERENCES public.patient_files(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS patient_history_report_file_id_idx
  ON public.patient_history (report_file_id);

-- Avisar a la API (PostgREST) que recargue la caché del esquema.
NOTIFY pgrst, 'reload schema';
