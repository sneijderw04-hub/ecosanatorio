import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAdmin } from "@/lib/booking.server";
import {
  deletePatientFileById,
  findPatientByPhone,
  isMissingPortalSchema,
  listPatientFilesWithUrls,
  normalizePhoneDigits,
  uploadPatientFile,
} from "@/lib/patients.server";

const RECEPTION_PIN_FALLBACK = "2000";

async function assertReceptionPin(pin: string) {
  const { data, error } = await supabaseAdmin
    .from("app_settings")
    .select("value")
    .eq("key", "reception_pin")
    .maybeSingle();
  if (error) throw new Error(error.message);
  const expected = (data?.value ?? "").trim() || RECEPTION_PIN_FALLBACK;
  if (!pin || pin.trim() !== expected) {
    throw new Error("PIN de recepción incorrecto.");
  }
}

async function getPortalInfoForStaff(rawPhone: string) {
  const phone = normalizePhoneDigits(rawPhone);
  if (phone.length < 6) return { patient: null, files: [] };
  const patient = await findPatientByPhone(phone);
  if (!patient) return { patient: null, files: [] };
  const files = await listPatientFilesWithUrls(patient.id);
  return {
    patient: {
      id: patient.id,
      name: patient.name,
      phone: patient.phone,
      order_number: patient.order_number,
    },
    files,
  };
}

// ---------- RECEPCIÓN: verificación del PIN ----------

export const verifyReceptionPin = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ pin: z.string().trim().min(1).max(20) }).parse(input))
  .handler(async ({ data }) => {
    await assertReceptionPin(data.pin);
    return { ok: true as const };
  });

// ---------- PACIENTE: login con teléfono + N° de orden ----------

export const patientPortalLogin = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        phone: z.string().trim().min(3).max(40),
        code: z.string().trim().min(1).max(10),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const phone = normalizePhoneDigits(data.phone);
    const codeDigits = data.code.replace(/[^0-9]/g, "");
    const code = Number(codeDigits);
    if (phone.length < 6 || !codeDigits || !Number.isInteger(code) || code < 1 || code > 1000) {
      throw new Error("Teléfono o código de acceso inválidos.");
    }

    const { data: patient, error } = await supabaseAdmin
      .from("patients")
      .select("id, phone, name, email, order_number")
      .eq("phone", phone)
      .maybeSingle();
    if (error) {
      if (isMissingPortalSchema(error)) {
        throw new Error("El portal de pacientes todavía no está habilitado.");
      }
      throw new Error(error.message);
    }
    if (!patient || patient.order_number !== code) {
      throw new Error(
        "Teléfono o código de acceso incorrectos. Revisá los datos e intentá de nuevo.",
      );
    }

    const { data: resRows, error: resErr } = await supabaseAdmin
      .from("reservations")
      .select(
        "id, date, slot_time, patient_phone, notes, status, queue_number, study:study_types(name, preparation)",
      )
      .order("date", { ascending: false })
      .order("slot_time", { ascending: false })
      .limit(300);
    if (resErr) throw new Error(resErr.message);

    const reservations = (resRows ?? [])
      .filter((r) => normalizePhoneDigits(r.patient_phone ?? "") === phone)
      .slice(0, 8)
      .map((r) => ({
        id: r.id,
        date: r.date,
        slot_time: (r.slot_time ?? "").slice(0, 5),
        notes: r.notes ?? "",
        status: r.status,
        queue_number: r.queue_number ?? null,
        study_name: (r.study as { name?: string } | null)?.name ?? "",
        preparation: (r.study as { preparation?: string } | null)?.preparation ?? "",
      }));

    const files = await listPatientFilesWithUrls(patient.id);

    return {
      patient: {
        id: patient.id,
        name: patient.name,
        phone: patient.phone,
        email: patient.email,
        order_number: patient.order_number,
      },
      reservations,
      files,
    };
  });

// ---------- ADMIN (autenticado) ----------

export const adminGetPatientPortalInfo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ phone: z.string().trim().min(3).max(40) }).parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    return getPortalInfoForStaff(data.phone);
  });

const uploadFileSchema = z.object({
  phone: z.string().trim().min(3).max(40),
  patient_name: z.string().trim().max(120).default(""),
  title: z.string().trim().max(200).default(""),
  description: z.string().trim().max(500).default(""),
  file_name: z.string().trim().min(1).max(240),
  mime_type: z.string().trim().max(100).default(""),
  data_base64: z.string().min(1).max(20_000_000),
});

export const adminUploadPatientFile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => uploadFileSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    return uploadPatientFile({
      phone: data.phone,
      patientName: data.patient_name,
      title: data.title,
      description: data.description,
      fileName: data.file_name,
      mimeType: data.mime_type,
      dataBase64: data.data_base64,
    });
  });

export const adminDeletePatientFile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    return deletePatientFileById(data.id);
  });

// ---------- RECEPCIÓN (PIN) ----------

export const receptionGetPatientPortalInfo = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        phone: z.string().trim().min(3).max(40),
        pin: z.string().trim().min(1).max(20),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    await assertReceptionPin(data.pin);
    return getPortalInfoForStaff(data.phone);
  });

export const receptionUploadPatientFile = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    uploadFileSchema.extend({ pin: z.string().trim().min(1).max(20) }).parse(input),
  )
  .handler(async ({ data }) => {
    await assertReceptionPin(data.pin);
    return uploadPatientFile({
      phone: data.phone,
      patientName: data.patient_name,
      title: data.title,
      description: data.description,
      fileName: data.file_name,
      mimeType: data.mime_type,
      dataBase64: data.data_base64,
    });
  });

export const receptionDeletePatientFile = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        id: z.string().uuid(),
        pin: z.string().trim().min(1).max(20),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    await assertReceptionPin(data.pin);
    return deletePatientFileById(data.id);
  });
