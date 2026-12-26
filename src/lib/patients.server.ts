// Server-only helpers for the patient portal:
// sequential order number (access code, 1..1000) + uploaded reports/images.
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export const PATIENT_FILES_BUCKET = "patient-files";
export const MAX_PATIENT_FILE_BYTES = 10 * 1024 * 1024; // 10 MB (matches the storage bucket limit)

export type PatientPortalRecord = {
  id: string;
  phone: string;
  name: string;
  email: string;
  order_number: number;
};

export type PatientPortalFile = {
  id: string;
  kind: string;
  file_name: string;
  title: string;
  description: string;
  mime_type: string;
  size_bytes: number;
  uploaded_at: string;
  storage_path: string;
  url: string | null;
};

export function normalizePhoneDigits(raw: string | null | undefined): string {
  return (raw ?? "").replace(/[^0-9]/g, "");
}

export function isMissingPortalSchema(
  error: { code?: string | null; message?: string | null } | null | undefined,
): boolean {
  if (!error) return false;
  const msg = (error.message ?? "").toLowerCase();
  return (
    error.code === "42P01" ||
    error.code === "42703" ||
    error.code === "PGRST205" ||
    msg.includes("does not exist") ||
    msg.includes("schema cache")
  );
}

/**
 * Finds or creates the portal account for a phone number.
 * The DB sequence assigns the next order number (1..1000).
 */
export async function ensurePatient(opts: {
  phone: string;
  name?: string | null;
  email?: string | null;
}): Promise<PatientPortalRecord> {
  const phone = normalizePhoneDigits(opts.phone);
  if (phone.length < 6) {
    throw new Error("Ingresá un teléfono válido (con código de área) para asignar el N° de orden.");
  }
  const name = (opts.name ?? "").trim().slice(0, 120);
  const email = (opts.email ?? "").trim().slice(0, 200);

  const { data: existing, error: fetchErr } = await supabaseAdmin
    .from("patients")
    .select("id, phone, name, email, order_number")
    .eq("phone", phone)
    .maybeSingle();
  if (fetchErr) {
    if (isMissingPortalSchema(fetchErr)) {
      throw new Error("Falta aplicar la migración del portal de pacientes en Supabase.");
    }
    throw new Error(fetchErr.message);
  }

  if (existing) {
    const nextName = name || existing.name;
    const nextEmail = email || existing.email;
    if (nextName !== existing.name || nextEmail !== existing.email) {
      const { error: updErr } = await supabaseAdmin
        .from("patients")
        .update({ name: nextName, email: nextEmail, updated_at: new Date().toISOString() })
        .eq("id", existing.id);
      if (updErr) throw new Error(updErr.message);
      return { ...existing, name: nextName, email: nextEmail };
    }
    return existing;
  }

  const { data: inserted, error: insErr } = await supabaseAdmin
    .from("patients")
    .insert({ phone, name, email })
    .select("id, phone, name, email, order_number")
    .single();
  if (insErr) {
    // Phone raced with another request: fetch the row created by the other one.
    if (insErr.code === "23505") {
      const { data: raced, error: raceErr } = await supabaseAdmin
        .from("patients")
        .select("id, phone, name, email, order_number")
        .eq("phone", phone)
        .single();
      if (raceErr) throw new Error(raceErr.message);
      return raced;
    }
    if (/maximum value|nextval|reached/i.test(insErr.message ?? "")) {
      throw new Error("Se alcanzó el límite de 1000 pacientes para el N° de orden.");
    }
    if (isMissingPortalSchema(insErr)) {
      throw new Error("Falta aplicar la migración del portal de pacientes en Supabase.");
    }
    throw new Error(insErr.message);
  }
  return inserted;
}

export async function findPatientByPhone(rawPhone: string): Promise<PatientPortalRecord | null> {
  const phone = normalizePhoneDigits(rawPhone);
  if (phone.length < 6) return null;
  const { data, error } = await supabaseAdmin
    .from("patients")
    .select("id, phone, name, email, order_number")
    .eq("phone", phone)
    .maybeSingle();
  if (error) {
    if (isMissingPortalSchema(error)) {
      throw new Error("Falta aplicar la migración del portal de pacientes en Supabase.");
    }
    throw new Error(error.message);
  }
  return data ?? null;
}

export async function listPatientFilesWithUrls(patientId: string): Promise<PatientPortalFile[]> {
  const { data, error } = await supabaseAdmin
    .from("patient_files")
    .select(
      "id, kind, file_name, title, description, mime_type, size_bytes, uploaded_at, storage_path",
    )
    .eq("patient_id", patientId)
    .order("uploaded_at", { ascending: false });
  if (error) {
    if (isMissingPortalSchema(error)) {
      throw new Error("Falta aplicar la migración del portal de pacientes en Supabase.");
    }
    throw new Error(error.message);
  }

  const files: PatientPortalFile[] = [];
  for (const row of data ?? []) {
    let url: string | null = null;
    const { data: signed, error: signErr } = await supabaseAdmin.storage
      .from(PATIENT_FILES_BUCKET)
      .createSignedUrl(row.storage_path, 60 * 60);
    if (!signErr && signed?.signedUrl) url = signed.signedUrl;
    files.push({ ...row, url });
  }
  return files;
}

function base64ToBytes(base64: string): Uint8Array {
  const clean = base64.replace(/\s/g, "");
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

const ALLOWED_MIME: Record<string, { kind: "pdf" | "image"; ext: string }> = {
  "application/pdf": { kind: "pdf", ext: "pdf" },
  "image/jpeg": { kind: "image", ext: "jpg" },
  "image/jpg": { kind: "image", ext: "jpg" },
  "image/png": { kind: "image", ext: "png" },
  "image/webp": { kind: "image", ext: "webp" },
  "image/gif": { kind: "image", ext: "gif" },
};

function resolveMime(mimeRaw: string, fileName: string): string {
  const mime = (mimeRaw || "").trim().toLowerCase();
  if (ALLOWED_MIME[mime]) return mime === "image/jpg" ? "image/jpeg" : mime;
  const ext = (fileName.split(".").pop() ?? "").toLowerCase();
  if (ext === "pdf") return "application/pdf";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  if (ext === "gif") return "image/gif";
  return "";
}

export async function uploadPatientFile(opts: {
  phone: string;
  patientName?: string | null;
  patientEmail?: string | null;
  title?: string | null;
  description?: string | null;
  fileName: string;
  mimeType: string;
  dataBase64: string;
}) {
  const phone = normalizePhoneDigits(opts.phone);
  if (phone.length < 6) throw new Error("Teléfono del paciente inválido.");

  const fileName = (opts.fileName || "").trim().slice(0, 200);
  const resolvedMime = resolveMime(opts.mimeType, fileName);
  if (!resolvedMime) {
    throw new Error("Formato no permitido. Subí un PDF o una imagen (JPG, PNG o WEBP).");
  }
  const meta = ALLOWED_MIME[resolvedMime];
  const kind = meta.kind;

  const rawBase64 = opts.dataBase64 || "";
  const base64 = rawBase64.includes(",") ? (rawBase64.split(",").pop() ?? "") : rawBase64;
  if (!base64) throw new Error("El archivo está vacío.");

  let bytes: Uint8Array;
  try {
    bytes = base64ToBytes(base64);
  } catch {
    throw new Error("No se pudo leer el archivo. Intentá de nuevo.");
  }
  if (!bytes.byteLength) throw new Error("El archivo está vacío.");
  if (bytes.byteLength > MAX_PATIENT_FILE_BYTES) {
    throw new Error("El archivo supera el máximo de 10 MB.");
  }

  const patient = await ensurePatient({
    phone,
    name: opts.patientName ?? "",
    email: opts.patientEmail ?? "",
  });

  const storagePath = `${patient.id}/${crypto.randomUUID()}.${meta.ext}`;
  const { error: uploadErr } = await supabaseAdmin.storage
    .from(PATIENT_FILES_BUCKET)
    .upload(storagePath, bytes, { contentType: resolvedMime, upsert: false });
  if (uploadErr) {
    const msg = (uploadErr.message ?? "").toLowerCase();
    if (msg.includes("bucket") || msg.includes("not found")) {
      throw new Error(
        "Falta crear el bucket 'patient-files' en Supabase (aplicá la migración del portal).",
      );
    }
    throw new Error(`No se pudo subir el archivo: ${uploadErr.message}`);
  }

  const { data: insertedFile, error: insertErr } = await supabaseAdmin
    .from("patient_files")
    .insert({
      patient_id: patient.id,
      kind,
      title: (opts.title ?? "").trim().slice(0, 200),
      description: (opts.description ?? "").trim().slice(0, 500),
      file_name: fileName || `archivo.${meta.ext}`,
      storage_path: storagePath,
      mime_type: resolvedMime,
      size_bytes: bytes.byteLength,
    })
    .select("id")
    .single();
  if (insertErr || !insertedFile) {
    // Roll back the storage object if the DB row could not be created.
    await supabaseAdmin.storage.from(PATIENT_FILES_BUCKET).remove([storagePath]);
    if (insertErr && isMissingPortalSchema(insertErr)) {
      throw new Error("Falta aplicar la migración del portal de pacientes en Supabase.");
    }
    throw new Error(insertErr?.message ?? "No se pudo registrar el archivo.");
  }

  return {
    ok: true as const,
    file_id: insertedFile.id,
    order_number: patient.order_number,
    patient_id: patient.id,
  };
}

export async function deletePatientFileById(id: string) {
  const { data: row, error: fetchErr } = await supabaseAdmin
    .from("patient_files")
    .select("id, storage_path")
    .eq("id", id)
    .maybeSingle();
  if (fetchErr) {
    if (isMissingPortalSchema(fetchErr)) {
      throw new Error("Falta aplicar la migración del portal de pacientes en Supabase.");
    }
    throw new Error(fetchErr.message);
  }
  if (!row) throw new Error("Archivo no encontrado.");

  const { error: delErr } = await supabaseAdmin.from("patient_files").delete().eq("id", id);
  if (delErr) throw new Error(delErr.message);
  await supabaseAdmin.storage.from(PATIENT_FILES_BUCKET).remove([row.storage_path]);
  return { ok: true as const };
}
