import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAdmin } from "@/lib/booking.server";
import {
  assertReceptionPin,
  getReceptionPinSetting,
  setReceptionPinSetting,
} from "@/lib/reception.server";
import {
  deletePatientFileById,
  findPatientByPhone,
  isMissingPortalSchema,
  listPatientFilesWithUrls,
  normalizePhoneDigits,
  uploadPatientFile,
} from "@/lib/patients.server";

// Rate limit básico en memoria para el login del portal (por teléfono + IP).
// En serverless cada instancia tiene su propio contador, pero frena la fuerza bruta.
type LoginAttempt = { failures: number; resetAt: number; blockedUntil: number };
const loginAttempts = new Map<string, LoginAttempt>();
const LOGIN_MAX_FAILURES = 6;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_BLOCK_MS = 15 * 60 * 1000;

function loginClientKey(phone: string): string {
  try {
    const request = getRequest();
    const headers = request?.headers;
    const ip =
      headers?.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      headers?.get("cf-connecting-ip") ||
      headers?.get("x-real-ip") ||
      "local";
    return `${phone}|${ip}`;
  } catch {
    return `${phone}|local`;
  }
}

function checkLoginBlocked(key: string): void {
  const state = loginAttempts.get(key);
  if (!state) return;
  const now = Date.now();
  if (state.blockedUntil > now) {
    const minutes = Math.ceil((state.blockedUntil - now) / 60000);
    throw new Error(`Demasiados intentos fallidos. Esperá ${minutes} minuto(s) e intentá de nuevo.`);
  }
  if (state.resetAt <= now) loginAttempts.delete(key);
}

function recordLoginFailure(key: string): void {
  const now = Date.now();
  const prev = loginAttempts.get(key) ?? { failures: 0, resetAt: now + LOGIN_WINDOW_MS, blockedUntil: 0 };
  prev.failures += 1;
  if (prev.failures >= LOGIN_MAX_FAILURES) {
    prev.blockedUntil = now + LOGIN_BLOCK_MS;
    prev.failures = 0;
    prev.resetAt = now + LOGIN_WINDOW_MS;
  }
  loginAttempts.set(key, prev);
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

    const attemptKey = loginClientKey(phone);
    checkLoginBlocked(attemptKey);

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
      recordLoginFailure(attemptKey);
      throw new Error(
        "Teléfono o código de acceso incorrectos. Revisá los datos e intentá de nuevo.",
      );
    }
    loginAttempts.delete(attemptKey);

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
  patient_email: z.string().trim().max(200).default(""),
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
      patientEmail: data.patient_email,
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

export const adminGetReceptionPin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    return { pin: await getReceptionPinSetting() };
  });

export const adminSetReceptionPin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        pin: z
          .string()
          .trim()
          .regex(/^\d{4,8}$/, "El PIN debe tener entre 4 y 8 dígitos."),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    await setReceptionPinSetting(data.pin);
    return { ok: true };
  });

// ---------- RECEPCIÓN (PIN, solo lectura de archivos) ----------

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
