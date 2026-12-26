// "Foto" completa de un informe ecográfico generado (se guarda en patient_history.report_data).
// Módulo browser-safe: sin dependencias de servidor.

export const REPORT_SNAPSHOT_VERSION = 1 as const;

export type ReportSnapshotShot = {
  src: string;
  caption: string;
};

export type ReportSnapshotSection = {
  title: string;
  lines: string[];
};

export type ReportSnapshot = {
  version: typeof REPORT_SNAPSHOT_VERSION;
  generated_at: string;
  patient: {
    name: string;
    dni: string;
    birth: string;
    age: string;
    sex: string;
    phone: string;
    email?: string;
    insurance: string;
    doctor: string;
    study_date: string;
  };
  template_id: string;
  template_name: string;
  values: Record<string, string>;
  sections: ReportSnapshotSection[];
  report_text: string;
  letterhead: {
    org_name: string;
    org_subtitle: string;
    logo: string;
    closing: string;
    sign_doctor: string;
    sign_license: string;
    sign_area: string;
  };
  shots: ReportSnapshotShot[];
};

/** Convierte un texto en una parte segura para nombre de archivo (sin acentos ni símbolos). */
export function safeFilePart(input: string, fallback = "Paciente"): string {
  const clean = (input ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return clean || fallback;
}

/** Nombre sugerido del PDF, ej: Informe-Maria-Gonzalez-Ecografia-abdominal-2026-12-26.pdf */
export function reportPdfFileName(snapshot: ReportSnapshot): string {
  const patient = safeFilePart(snapshot.patient.name, "Paciente");
  const study = safeFilePart(snapshot.template_name, "Ecografia");
  const date = /^\d{4}-\d{2}-\d{2}$/.test(snapshot.patient.study_date)
    ? snapshot.patient.study_date
    : new Date().toISOString().slice(0, 10);
  return `Informe-${patient}-${study}-${date}.pdf`;
}

/** Valida de forma defensiva que un valor jsonb guardado tenga forma de snapshot. */
export function isReportSnapshot(value: unknown): value is ReportSnapshot {
  if (!value || typeof value !== "object") return false;
  const v = value as Partial<ReportSnapshot>;
  return (
    typeof v.version === "number" &&
    typeof v.template_name === "string" &&
    !!v.patient &&
    typeof v.patient === "object" &&
    Array.isArray(v.sections) &&
    !!v.letterhead &&
    typeof v.letterhead === "object"
  );
}
