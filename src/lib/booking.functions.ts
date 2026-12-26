import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAdmin, generateSlots } from "@/lib/booking.server";
import { assertReceptionPin } from "@/lib/reception.server";
import {
  deletePatientFileById,
  ensurePatient,
  isMissingPortalSchema,
  normalizePhoneDigits,
  uploadPatientFile,
} from "@/lib/patients.server";
import type { Json } from "@/integrations/supabase/types";

function getBaseUrl(): string {
  const origin = getRequestHeader("origin");
  if (origin) return origin.replace(/\/$/, "");
  const host = getRequestHeader("host");
  const proto = getRequestHeader("x-forwarded-proto") ?? "https";
  if (host) return `${proto}://${host}`;
  return "";
}

// ---------- PUBLIC ----------

export const getPublicConfig = createServerFn({ method: "GET" }).handler(async () => {
  const [studies, schedule, blocked, waSetting, satSetting] = await Promise.all([
    supabaseAdmin
      .from("study_types")
      .select("id, name, preparation, enabled_days")
      .eq("active", true)
      .order("sort_order", { ascending: true }),
    supabaseAdmin
      .from("weekly_schedule")
      .select("weekday, start_time, end_time, interval_minutes, active")
      .eq("active", true),
    supabaseAdmin.from("blocked_dates").select("date, reason"),
    supabaseAdmin.from("app_settings").select("value").eq("key", "whatsapp_number").maybeSingle(),
    supabaseAdmin.from("app_settings").select("value").eq("key", "saturday_mode").maybeSingle(),
  ]);
  if (studies.error) throw new Error(studies.error.message);
  if (schedule.error) throw new Error(schedule.error.message);
  if (blocked.error) throw new Error(blocked.error.message);
  return {
    studies: (studies.data ?? []).map((s) => ({
      ...s,
      enabled_days: s.enabled_days ?? [3, 5, 6],
    })),
    schedule: schedule.data ?? [],
    blockedDates: (blocked.data ?? []).map((b) => b.date),
    whatsappNumber: (waSetting.data?.value ?? "").trim(),
    saturdayMode: (satSetting.data?.value ?? "slots") === "walkin" ? "walkin" : "slots",
  };
});

// ---------- ADMIN: settings ----------

export const adminGetWhatsappNumber = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const { data, error } = await supabaseAdmin
      .from("app_settings")
      .select("value")
      .eq("key", "whatsapp_number")
      .maybeSingle();
    if (error) throw new Error(error.message);
    return { number: (data?.value ?? "").trim() };
  });

export const adminSetWhatsappNumber = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        number: z
          .string()
          .trim()
          .max(20)
          .regex(/^[0-9]*$/, "Solo dígitos (sin +, espacios ni guiones).")
          .refine((v) => v === "" || v.length >= 8, "Número demasiado corto."),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { error } = await supabaseAdmin
      .from("app_settings")
      .upsert(
        { key: "whatsapp_number", value: data.number, updated_at: new Date().toISOString() },
        { onConflict: "key" },
      );
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const getDaySlots = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).parse(input))
  .handler(async ({ data }) => {
    const [y, m, d] = data.date.split("-").map(Number);
    const weekday = new Date(y, m - 1, d).getDay();

    const [schedRes, blockedRes, reservedRes, satRes] = await Promise.all([
      supabaseAdmin
        .from("weekly_schedule")
        .select("start_time, end_time, interval_minutes, active")
        .eq("weekday", weekday)
        .maybeSingle(),
      supabaseAdmin.from("blocked_dates").select("date").eq("date", data.date).maybeSingle(),
      supabaseAdmin
        .from("reservations")
        .select("slot_time")
        .eq("date", data.date)
        .eq("status", "active"),
      supabaseAdmin.from("app_settings").select("value").eq("key", "saturday_mode").maybeSingle(),
    ]);
    if (schedRes.error) throw new Error(schedRes.error.message);
    if (blockedRes.error) throw new Error(blockedRes.error.message);
    if (reservedRes.error) throw new Error(reservedRes.error.message);

    const walkin = weekday === 6 && (satRes.data?.value ?? "slots") === "walkin";

    if (!schedRes.data || !schedRes.data.active) {
      return { slots: [] as string[], booked: [] as string[], blocked: !!blockedRes.data, walkin };
    }
    if (blockedRes.data) {
      return { slots: [] as string[], booked: [] as string[], blocked: true, walkin };
    }
    if (walkin) {
      // Walk-in mode: no fixed slots; patients get a queue number on confirmation.
      return { slots: [] as string[], booked: [] as string[], blocked: false, walkin: true };
    }
    const slots = generateSlots(
      schedRes.data.start_time.slice(0, 5),
      schedRes.data.end_time.slice(0, 5),
      schedRes.data.interval_minutes,
    );
    const booked = (reservedRes.data ?? []).map((r) => r.slot_time.slice(0, 5));
    return { slots, booked, blocked: false, walkin: false };
  });

const reservationSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  slot_time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  study_id: z.string().uuid(),
  patient_name: z.string().trim().min(2).max(120),
  patient_email: z.string().trim().max(200).default(""),
  patient_phone: z.string().trim().max(40).default(""),
  notes: z.string().trim().max(500).default(""),
});

export const createReservation = createServerFn({ method: "POST" })
  .inputValidator((input) => reservationSchema.parse(input))
  .handler(async ({ data }) => {
    const [y, m, d] = data.date.split("-").map(Number);
    const weekday = new Date(y, m - 1, d).getDay();

    // Validate study active + enabled for this weekday
    const study = await supabaseAdmin
      .from("study_types")
      .select("id, name, active, enabled_days")
      .eq("id", data.study_id)
      .maybeSingle();
    if (study.error) throw new Error(study.error.message);
    if (!study.data || !study.data.active) throw new Error("Estudio no disponible.");
    const enabledDays = study.data.enabled_days ?? [3, 5, 6];
    if (!enabledDays.includes(weekday))
      throw new Error("Este estudio no está habilitado para el día seleccionado.");

    // Validate weekday
    const sched = await supabaseAdmin
      .from("weekly_schedule")
      .select("start_time, end_time, interval_minutes, active")
      .eq("weekday", weekday)
      .maybeSingle();
    if (sched.error) throw new Error(sched.error.message);
    if (!sched.data || !sched.data.active) throw new Error("No atendemos ese día.");

    // Check blocked
    const blocked = await supabaseAdmin
      .from("blocked_dates")
      .select("date")
      .eq("date", data.date)
      .maybeSingle();
    if (blocked.error) throw new Error(blocked.error.message);
    if (blocked.data) throw new Error("Esa fecha no está disponible.");

    // Saturday attention modality
    const satRes = await supabaseAdmin
      .from("app_settings")
      .select("value")
      .eq("key", "saturday_mode")
      .maybeSingle();
    const walkin = weekday === 6 && (satRes.data?.value ?? "slots") === "walkin";

    // ----- WALK-IN (order of arrival): assign correlative queue number -----
    if (walkin) {
      const { data: existing, error: cntErr } = await supabaseAdmin
        .from("reservations")
        .select("queue_number")
        .eq("date", data.date)
        .neq("status", "cancelled")
        .not("queue_number", "is", null)
        .order("queue_number", { ascending: false })
        .limit(1);
      if (cntErr) throw new Error(cntErr.message);
      const nextQueue = ((existing?.[0]?.queue_number as number | null) ?? 0) + 1;

      // Portal account: assigns the next sequential order number (access code 1..1000).
      const portalPatient = await ensurePatient({
        phone: data.patient_phone,
        name: data.patient_name,
        email: data.patient_email,
      });

      const { data: inserted, error } = await supabaseAdmin
        .from("reservations")
        .insert({
          date: data.date,
          slot_time: "00:00",
          study_id: data.study_id,
          patient_name: data.patient_name,
          patient_email: data.patient_email,
          patient_phone: data.patient_phone,
          notes: data.notes,
          queue_number: nextQueue,
        })
        .select("manage_token")
        .single();
      if (error) throw new Error(error.message);

      const baseUrl = getBaseUrl();
      const manage_url = baseUrl
        ? `${baseUrl}/turno/${inserted!.manage_token}`
        : `/turno/${inserted!.manage_token}`;
      return {
        ok: true,
        manage_token: inserted!.manage_token,
        manage_url,
        walkin: true,
        queue_number: nextQueue,
        order_number: portalPatient.order_number,
      };
    }

    // ----- SLOT-BASED (default) -----
    if (!data.slot_time) throw new Error("Seleccioná un horario.");

    const validSlots = generateSlots(
      sched.data.start_time.slice(0, 5),
      sched.data.end_time.slice(0, 5),
      sched.data.interval_minutes,
    );
    if (!validSlots.includes(data.slot_time)) throw new Error("Horario inválido.");

    // Check Google Calendar availability
    const { isSlotBusyOnCalendar, createCalendarEvent, sendGmail, formatReservationEmails } =
      await import("@/lib/google.server");
    const busy = await isSlotBusyOnCalendar({
      date: data.date,
      slot_time: data.slot_time,
      duration_minutes: sched.data.interval_minutes,
    });
    if (busy) throw new Error("Ese horario ya está ocupado en el calendario.");

    // Portal account: assigns the next sequential order number (access code 1..1000).
    const portalPatient = await ensurePatient({
      phone: data.patient_phone,
      name: data.patient_name,
      email: data.patient_email,
    });

    const { data: inserted, error } = await supabaseAdmin
      .from("reservations")
      .insert({
        date: data.date,
        slot_time: data.slot_time,
        study_id: data.study_id,
        patient_name: data.patient_name,
        patient_email: data.patient_email,
        patient_phone: data.patient_phone,
        notes: data.notes,
      })
      .select("manage_token")
      .single();
    if (error) {
      if (error.code === "23505") throw new Error("Ese horario acaba de ser reservado.");
      throw new Error(error.message);
    }

    const baseUrl = getBaseUrl();
    const manage_url = baseUrl
      ? `${baseUrl}/turno/${inserted!.manage_token}`
      : `/turno/${inserted!.manage_token}`;

    // Fire-and-forget Google integrations (don't fail the reservation if they error)
    try {
      await createCalendarEvent({
        date: data.date,
        slot_time: data.slot_time,
        duration_minutes: sched.data.interval_minutes,
        patient_name: data.patient_name,
        patient_email: data.patient_email,
        patient_phone: data.patient_phone,
        study_name: study.data.name,
        notes: data.notes,
      });

      const emails = formatReservationEmails({
        patient_name: data.patient_name,
        patient_email: data.patient_email,
        patient_phone: data.patient_phone,
        study_name: study.data.name,
        date: data.date,
        slot_time: data.slot_time,
        notes: data.notes,
        manage_url,
        order_number: portalPatient.order_number,
      });

      await sendGmail({
        to: "tecalderete@gmail.com",
        subject: emails.admin.subject,
        body: emails.admin.body,
      });
      if (data.patient_email) {
        await sendGmail({
          to: data.patient_email,
          subject: emails.patient.subject,
          body: emails.patient.body,
        });
      }
    } catch (e) {
      console.error("Google integrations failed", e);
    }

    return {
      ok: true,
      manage_token: inserted!.manage_token,
      manage_url,
      walkin: false,
      queue_number: null,
      order_number: portalPatient.order_number,
    };
  });


// ---------- ADMIN: quick patient lookup by phone ----------

export const findPatientByPhone = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z.object({ phone: z.string().trim().min(3).max(40) }).parse(input),
  )
  .handler(async ({ data }) => {
    const digits = data.phone.replace(/[^0-9]/g, "");
    if (digits.length < 3) return { patient: null };

    const { data: rows, error } = await supabaseAdmin
      .from("reservations")
      .select(
        "patient_name, patient_email, patient_phone, date, slot_time, created_at, study:study_types(name)",
      )
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);

    const match = (rows ?? []).find(
      (r) => (r.patient_phone ?? "").replace(/[^0-9]/g, "") === digits,
    );
    if (!match) return { patient: null };

    return {
      patient: {
        name: match.patient_name,
        email: match.patient_email,
        phone: match.patient_phone,
        lastStudy: (match.study as { name?: string } | null)?.name ?? "",
        lastDate: match.date,
        lastSlot: (match.slot_time ?? "").slice(0, 5),
      },
    };
  });

// ---------- ADMIN/RECEPTION: simple list for front-desk view ----------

export const listReceptionReservations = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z.object({ pin: z.string().trim().min(1).max(20) }).parse(input),
  )
  .handler(async ({ data: input }) => {
    await assertReceptionPin(input.pin);
    const today = new Date();
    const from = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
    const fromStr = `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, "0")}-${String(from.getDate()).padStart(2, "0")}`;

    const { data: rows, error } = await supabaseAdmin
      .from("reservations")
      .select(
        "id, patient_name, patient_phone, date, slot_time, status, intake_at, attended_at, study:study_types(name)",
      )
      .gte("date", fromStr)
      .order("date", { ascending: true })
      .order("slot_time", { ascending: true })
      .limit(500);
    if (error) throw new Error(error.message);

    // Portal order numbers (ignored if the migration wasn't applied yet).
    const { data: portalPatients } = await supabaseAdmin
      .from("patients")
      .select("phone, order_number");
    const orderByPhone = new Map<string, number>();
    for (const p of portalPatients ?? []) {
      const digits = normalizePhoneDigits(p.phone ?? "");
      if (digits) orderByPhone.set(digits, p.order_number);
    }

    return {
      reservations: (rows ?? []).map((r) => {
        const phone = (r.patient_phone ?? "").trim();
        const digits = normalizePhoneDigits(phone);
        return {
          id: r.id,
          name: r.patient_name,
          phone,
          orderNumber: digits ? orderByPhone.get(digits) ?? null : null,
          study: (r.study as { name?: string } | null)?.name ?? "",
          date: r.date,
          slot: (r.slot_time ?? "").slice(0, 5),
          status: r.status,
          intake_at: r.intake_at ?? null,
          attended_at: r.attended_at ?? null,
        };
      }),
    };
  });

// Reception (PIN-based admin) quick status update. Uses supabaseAdmin so it
// stays in sync with the main admin panel (same reservations table).
// Reception only marks arrival ("present") or cancellation — it never marks a
// patient as attended. "Atendido" is confirmed by the admin from their panel.
export const receptionSetStatus = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        id: z.string().uuid(),
        status: z.enum(["present", "cancelled", "active"]),
        pin: z.string().trim().min(1).max(20),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    await assertReceptionPin(data.pin);
    const { error } = await supabaseAdmin
      .from("reservations")
      .update({ status: data.status })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---------- ADMIN ----------

export const adminWhoAmI = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "admin")
      .maybeSingle();
    return { isAdmin: !!data, userId: context.userId };
  });

export const adminListReservations = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const { data, error } = await supabaseAdmin
      .from("reservations")
      .select("id, date, slot_time, patient_name, patient_email, status, created_at, intake_at, attended_at, study:study_types(id, name)")
      .order("date", { ascending: true })
      .order("slot_time", { ascending: true });
    if (error) throw new Error(error.message);
    return { reservations: data ?? [] };
  });

export const adminCancelReservation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { error } = await supabaseAdmin
      .from("reservations")
      .update({ status: "cancelled" })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Admin marks the start of the consultation ("Ingreso"). This starts the
// attention timer by storing intake_at and moving the patient to "in_progress".
export const adminSetIntake = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { error } = await supabaseAdmin
      .from("reservations")
      .update({ status: "in_progress", intake_at: new Date().toISOString() })
      .eq("id", data.id)
      .in("status", ["active", "present"]);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Admin confirms the consultation finished ("Atendido"). This stops the timer
// by storing attended_at; total duration = attended_at - intake_at.
export const adminMarkAttended = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const now = new Date().toISOString();
    // Fetch current row to preserve intake_at (or backfill if missing).
    const { data: row, error: fetchErr } = await supabaseAdmin
      .from("reservations")
      .select("intake_at, status")
      .eq("id", data.id)
      .maybeSingle();
    if (fetchErr) throw new Error(fetchErr.message);
    if (!row) throw new Error("Turno no encontrado.");
    const intake_at = row.intake_at ?? now;
    const { error } = await supabaseAdmin
      .from("reservations")
      .update({ status: "attended", attended_at: now, intake_at })
      .eq("id", data.id)
      .in("status", ["active", "present", "in_progress"]);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminDeleteCancelledReservations = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ ids: z.array(z.string().uuid()).min(1).max(100) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    // Only delete reservations that are currently cancelled. This guards against
    // deleting active, attended, or future confirmed appointments.
    const { data: deleted, error } = await supabaseAdmin
      .from("reservations")
      .delete()
      .in("id", data.ids)
      .eq("status", "cancelled")
      .select("id");
    if (error) throw new Error(error.message);
    return { ok: true, deleted: deleted?.length ?? 0 };
  });

export const adminListStudies = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const { data, error } = await supabaseAdmin
      .from("study_types")
      .select("*")
      .order("sort_order", { ascending: true });
    if (error) throw new Error(error.message);
    return { studies: data ?? [] };
  });

const studySchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(120),
  preparation: z.string().max(1000).default(""),
  active: z.boolean().default(true),
  sort_order: z.number().int().min(0).default(0),
  enabled_days: z.array(z.number().int().min(0).max(6)).default([3, 5, 6]),
});

export const adminUpsertStudy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => studySchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    if (data.id) {
      const { error } = await supabaseAdmin
        .from("study_types")
        .update({
          name: data.name,
          preparation: data.preparation,
          active: data.active,
          sort_order: data.sort_order,
          enabled_days: data.enabled_days,
        })
        .eq("id", data.id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabaseAdmin.from("study_types").insert({
        name: data.name,
        preparation: data.preparation,
        active: data.active,
        sort_order: data.sort_order,
        enabled_days: data.enabled_days,
      });
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

// ---------- ADMIN: Saturday attention modality ----------

export const adminGetSaturdayMode = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const { data, error } = await supabaseAdmin
      .from("app_settings")
      .select("value")
      .eq("key", "saturday_mode")
      .maybeSingle();
    if (error) throw new Error(error.message);
    return { mode: (data?.value ?? "slots") === "walkin" ? "walkin" : "slots" };
  });

export const adminSetSaturdayMode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ mode: z.enum(["slots", "walkin"]) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { error } = await supabaseAdmin
      .from("app_settings")
      .upsert(
        { key: "saturday_mode", value: data.mode, updated_at: new Date().toISOString() },
        { onConflict: "key" },
      );
    if (error) throw new Error(error.message);
    return { ok: true };
  });


export const adminDeleteStudy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { error } = await supabaseAdmin.from("study_types").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminListSchedule = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const { data, error } = await supabaseAdmin
      .from("weekly_schedule")
      .select("*")
      .order("weekday", { ascending: true });
    if (error) throw new Error(error.message);
    return { schedule: data ?? [] };
  });

const scheduleSchema = z.object({
  weekday: z.number().int().min(0).max(6),
  start_time: z.string().regex(/^\d{2}:\d{2}$/),
  end_time: z.string().regex(/^\d{2}:\d{2}$/),
  interval_minutes: z.number().int().min(5).max(180),
  active: z.boolean(),
});

export const adminUpsertSchedule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => scheduleSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { error } = await supabaseAdmin
      .from("weekly_schedule")
      .upsert(data, { onConflict: "weekday" });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminListBlockedDates = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const { data, error } = await supabaseAdmin
      .from("blocked_dates")
      .select("*")
      .order("date", { ascending: true });
    if (error) throw new Error(error.message);
    return { dates: data ?? [] };
  });

export const adminAddBlockedDate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        reason: z.string().max(200).default(""),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { error } = await supabaseAdmin
      .from("blocked_dates")
      .insert({ date: data.date, reason: data.reason });
    if (error) {
      if (error.code === "23505") throw new Error("Esa fecha ya está bloqueada.");
      throw new Error(error.message);
    }
    return { ok: true };
  });

export const adminRemoveBlockedDate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { error } = await supabaseAdmin.from("blocked_dates").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---------- PUBLIC TOKEN-BASED (patient self-service) ----------

const tokenSchema = z.string().min(32).max(128).regex(/^[a-f0-9]+$/i);

export const getReservationByToken = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ token: tokenSchema }).parse(input))
  .handler(async ({ data }) => {
    const { data: row, error } = await supabaseAdmin
      .from("reservations")
      .select(
        "id, date, slot_time, patient_name, patient_email, patient_phone, notes, status, manage_token, study:study_types(id, name, preparation)",
      )
      .eq("manage_token", data.token)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) throw new Error("Turno no encontrado.");

    const phoneDigits = normalizePhone(row.patient_phone ?? "");
    let order_number: number | null = null;
    if (phoneDigits.length >= 6) {
      const { data: portalPatient } = await supabaseAdmin
        .from("patients")
        .select("order_number")
        .eq("phone", phoneDigits)
        .maybeSingle();
      order_number = portalPatient?.order_number ?? null;
    }

    return { reservation: { ...row, order_number } };
  });

export const cancelReservationByToken = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ token: tokenSchema }).parse(input))
  .handler(async ({ data }) => {
    const { data: row, error } = await supabaseAdmin
      .from("reservations")
      .update({ status: "cancelled" })
      .eq("manage_token", data.token)
      .eq("status", "active")
      .select("id")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) throw new Error("No se pudo cancelar (puede que ya esté cancelado).");
    return { ok: true };
  });

export const rescheduleReservationByToken = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        token: tokenSchema,
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        slot_time: z.string().regex(/^\d{2}:\d{2}$/),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const existing = await supabaseAdmin
      .from("reservations")
      .select("id, status, study:study_types(name)")
      .eq("manage_token", data.token)
      .maybeSingle();
    if (existing.error) throw new Error(existing.error.message);
    if (!existing.data) throw new Error("Turno no encontrado.");
    if (existing.data.status !== "active")
      throw new Error("Este turno ya no está activo.");

    const [y, m, d] = data.date.split("-").map(Number);
    const weekday = new Date(y, m - 1, d).getDay();

    const sched = await supabaseAdmin
      .from("weekly_schedule")
      .select("start_time, end_time, interval_minutes, active")
      .eq("weekday", weekday)
      .maybeSingle();
    if (sched.error) throw new Error(sched.error.message);
    if (!sched.data || !sched.data.active) throw new Error("No atendemos ese día.");

    const validSlots = generateSlots(
      sched.data.start_time.slice(0, 5),
      sched.data.end_time.slice(0, 5),
      sched.data.interval_minutes,
    );
    if (!validSlots.includes(data.slot_time)) throw new Error("Horario inválido.");

    const blocked = await supabaseAdmin
      .from("blocked_dates")
      .select("date")
      .eq("date", data.date)
      .maybeSingle();
    if (blocked.error) throw new Error(blocked.error.message);
    if (blocked.data) throw new Error("Esa fecha no está disponible.");

    // Check the slot is not already taken by another active reservation
    const conflict = await supabaseAdmin
      .from("reservations")
      .select("id")
      .eq("date", data.date)
      .eq("slot_time", data.slot_time)
      .eq("status", "active")
      .neq("id", existing.data.id)
      .maybeSingle();
    if (conflict.error) throw new Error(conflict.error.message);
    if (conflict.data) throw new Error("Ese horario ya está reservado.");

    const { error: updErr } = await supabaseAdmin
      .from("reservations")
      .update({ date: data.date, slot_time: data.slot_time })
      .eq("id", existing.data.id);
    if (updErr) throw new Error(updErr.message);

    return { ok: true };
  });

// ---------- ADMIN: Historial Ecográfico (patient ultrasound history) ----------

function normalizePhone(p: string) {
  return (p ?? "").replace(/[^0-9]/g, "");
}

// Search distinct patients from existing reservations by name or phone.
export const adminSearchPatients = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ query: z.string().trim().min(1).max(80) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const term = data.query.trim();
    const digits = normalizePhone(term);

    let qb = supabaseAdmin
      .from("reservations")
      .select(
        "patient_name, patient_email, patient_phone, date, slot_time, status, attended_at, study:study_types(name)",
      )
      .order("date", { ascending: false })
      .limit(400);

    if (digits.length >= 3) {
      qb = qb.ilike("patient_phone", `%${digits}%`);
    } else {
      qb = qb.ilike("patient_name", `%${term}%`);
    }

    const { data: rows, error } = await qb;
    if (error) throw new Error(error.message);

    // Portal order numbers by phone (ignored if the migration wasn't applied yet).
    const { data: portalPatients } = await supabaseAdmin
      .from("patients")
      .select("phone, order_number");
    const orderByPhone = new Map<string, number>();
    for (const p of portalPatients ?? []) {
      const digitsPhone = normalizePhone(p.phone ?? "");
      if (digitsPhone) orderByPhone.set(digitsPhone, p.order_number);
    }

    // Group by normalized phone (fallback to lowercased name when no phone).
    const map = new Map<
      string,
      {
        key: string;
        name: string;
        phone: string;
        email: string;
        lastDate: string;
        lastStudy: string;
        lastSlot: string;
        order_number: number | null;
      }
    >();
    for (const r of rows ?? []) {
      const phone = (r.patient_phone ?? "").trim();
      const digitsPhone = normalizePhone(phone);
      const key = digitsPhone || `name:${(r.patient_name ?? "").toLowerCase().trim()}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          name: r.patient_name ?? "",
          phone,
          email: r.patient_email ?? "",
          lastDate: r.date,
          lastStudy: (r.study as { name?: string } | null)?.name ?? "",
          lastSlot: (r.slot_time ?? "").slice(0, 5),
          order_number: digitsPhone ? orderByPhone.get(digitsPhone) ?? null : null,
        });
      }
    }
    return { patients: [...map.values()].slice(0, 30) };
  });

// List a patient's ultrasound history (by phone) plus a quick summary.
export const adminListPatientHistory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ phone: z.string().trim().max(40).default("") }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const digits = normalizePhone(data.phone);
    if (digits.length < 3) return { entries: [], lastAttention: null };

    const [historyRes, attentionRes] = await Promise.all([
      supabaseAdmin
        .from("patient_history")
        .select(
          "id, patient_phone, patient_name, study_name, study_date, diagnosis, observations, report_data, report_file_id, created_at",
        )
        .eq("patient_phone", digits)
        .order("study_date", { ascending: false })
        .order("created_at", { ascending: false }),
      supabaseAdmin
        .from("reservations")
        .select("date, slot_time, attended_at, status, study:study_types(name)")
        .eq("patient_phone", digits)
        .eq("status", "attended")
        .order("attended_at", { ascending: false })
        .limit(1),
    ]);
    type HistoryRow = {
      id: string;
      patient_phone: string;
      patient_name: string;
      study_name: string;
      study_date: string;
      diagnosis: string;
      observations: string;
      report_data?: Json | null;
      report_file_id?: string | null;
      created_at: string;
    };
    let historyRows: HistoryRow[] = (historyRes.data ?? []) as HistoryRow[];
    if (historyRes.error) {
      if (!isMissingPortalSchema(historyRes.error)) throw new Error(historyRes.error.message);
      // Antes de aplicar la migración de informes: mostrar el historial sin snapshot/PDF.
      const legacyRes = await supabaseAdmin
        .from("patient_history")
        .select(
          "id, patient_phone, patient_name, study_name, study_date, diagnosis, observations, created_at",
        )
        .eq("patient_phone", digits)
        .order("study_date", { ascending: false })
        .order("created_at", { ascending: false });
      if (legacyRes.error) throw new Error(legacyRes.error.message);
      historyRows = (legacyRes.data ?? []) as HistoryRow[];
    }

    const lastAtt = (attentionRes.data ?? [])[0];
    return {
      entries: historyRows,
      lastAttention: lastAtt
        ? {
            date: lastAtt.date,
            attended_at: lastAtt.attended_at ?? null,
            study: (lastAtt.study as { name?: string } | null)?.name ?? "",
          }
        : null,
    };
  });

export const adminAddPatientHistory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        patient_phone: z.string().trim().max(40),
        patient_name: z.string().trim().max(120).default(""),
        study_id: z.string().uuid(),
        study_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        diagnosis: z.string().trim().max(2000).default(""),
        observations: z.string().trim().max(2000).default(""),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const digits = normalizePhone(data.patient_phone);
    if (digits.length < 3) throw new Error("Teléfono del paciente inválido.");

    const study = await supabaseAdmin
      .from("study_types")
      .select("id, name")
      .eq("id", data.study_id)
      .maybeSingle();
    if (study.error) throw new Error(study.error.message);
    if (!study.data) throw new Error("Estudio no encontrado.");

    const { error } = await supabaseAdmin.from("patient_history").insert({
      patient_phone: digits,
      patient_name: data.patient_name,
      study_id: data.study_id,
      study_name: study.data.name,
      study_date: data.study_date,
      diagnosis: data.diagnosis,
      observations: data.observations,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminDeletePatientHistory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { error } = await supabaseAdmin
      .from("patient_history")
      .delete()
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---------- ADMIN: Informes ecográficos ----------

// Guarda un informe generado en el historial del paciente.
// report_data guarda la "foto" completa para poder regenerar/descargar el PDF después.
export const adminSaveReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        patient_phone: z.string().trim().max(40).default(""),
        patient_name: z.string().trim().max(160).default(""),
        study_name: z.string().trim().min(1).max(160),
        study_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        diagnosis: z.string().trim().max(4000).default(""),
        report_text: z.string().trim().min(1).max(20000),
        report_data: z.unknown().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const digits = normalizePhone(data.patient_phone);
    if (digits.length < 3) {
      throw new Error("Se necesita el teléfono del paciente para guardar el informe en su historial.");
    }
    const { data: inserted, error } = await supabaseAdmin
      .from("patient_history")
      .insert({
        patient_phone: digits,
        patient_name: data.patient_name,
        study_id: null,
        study_name: data.study_name,
        study_date: data.study_date,
        diagnosis: data.diagnosis,
        observations: data.report_text,
        ...(data.report_data !== undefined
          ? { report_data: data.report_data as Json }
          : {}),
      })
      .select("id")
      .single();
    if (error) {
      if (isMissingPortalSchema(error)) {
        throw new Error(
          "Falta aplicar la migración que agrega report_data al historial. Aplicá la migración en Supabase y reintentá.",
        );
      }
      throw new Error(error.message);
    }
    return { ok: true, id: inserted?.id ?? null };
  });

async function sendReportReadyNotice(opts: {
  email: string;
  name: string;
  studyName: string;
  phone: string;
  orderNumber: number;
}): Promise<boolean> {
  const email = (opts.email ?? "").trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return false;
  try {
    const { sendGmail } = await import("@/lib/google.server");
    const baseUrl = getBaseUrl() || "https://ecosanatorio.lovable.app";
    const body = [
      `${opts.name ? `Hola ${opts.name},` : "Hola,"}`,
      "",
      `Tu informe ecográfico de ${opts.studyName} ya está disponible en "Mis informes".`,
      "",
      "Para verlo o descargarlo en PDF:",
      `1) Entrá a ${baseUrl}/?portal=1`,
      "2) Ingresá con tu teléfono y tu N° de orden (código de acceso).",
      `Teléfono: ${opts.phone}`,
      `N° de orden: ${opts.orderNumber}`,
      "",
      "Si no recordás tu código, comunicate con el centro.",
      "",
      "Sanatorio Del Rosario — Sala de Ecografía",
    ].join("\r\n");
    return await sendGmail({
      to: email,
      subject: `Tu informe ecográfico ya está disponible — ${opts.studyName}`,
      body,
    });
  } catch (e) {
    console.error("No se pudo enviar el aviso de informe listo:", e);
    return false;
  }
}

// Publica un informe nuevo: sube el PDF a "Mis informes" y guarda la entrada
// completa en el historial con el vínculo al archivo publicado.
export const adminPublishReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        patient_phone: z.string().trim().max(40).default(""),
        patient_name: z.string().trim().max(160).default(""),
        patient_email: z.string().trim().max(200).default(""),
        study_name: z.string().trim().min(1).max(160),
        study_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        diagnosis: z.string().trim().max(4000).default(""),
        report_text: z.string().trim().min(1).max(20000),
        report_data: z.unknown(),
        file_name: z.string().trim().min(1).max(240),
        data_base64: z.string().min(1).max(20_000_000),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const digits = normalizePhone(data.patient_phone);
    if (digits.length < 6) {
      throw new Error(
        "Para publicar en Mis informes necesitás el teléfono completo del paciente (con código de área).",
      );
    }
    if (!data.report_data || typeof data.report_data !== "object") {
      throw new Error("Faltan los datos del informe para guardar la copia.");
    }

    let uploaded: Awaited<ReturnType<typeof uploadPatientFile>> | null = null;
    let saved = false;
    try {
      uploaded = await uploadPatientFile({
        phone: digits,
        patientName: data.patient_name,
        patientEmail: data.patient_email,
        title: `Informe de ${data.study_name}`,
        description: `Informe ecográfico del ${data.study_date}`,
        fileName: data.file_name,
        mimeType: "application/pdf",
        dataBase64: data.data_base64,
      });
      const { data: row, error } = await supabaseAdmin
        .from("patient_history")
        .insert({
          patient_phone: digits,
          patient_name: data.patient_name,
          study_id: null,
          study_name: data.study_name,
          study_date: data.study_date,
          diagnosis: data.diagnosis,
          observations: data.report_text,
          report_data: data.report_data as Json,
          report_file_id: uploaded.file_id,
        })
        .select("id")
        .single();
      if (error) {
        if (isMissingPortalSchema(error)) {
          throw new Error(
            "Falta aplicar la migración que agrega las columnas de informe al historial.",
          );
        }
        throw new Error(error.message);
      }
      saved = true;
      const emailSent = await sendReportReadyNotice({
        email: data.patient_email,
        name: data.patient_name,
        studyName: data.study_name,
        phone: digits,
        orderNumber: uploaded.order_number,
      });
      return {
        ok: true,
        entry_id: row.id,
        file_id: uploaded.file_id,
        order_number: uploaded.order_number,
        email_sent: emailSent,
      };
    } catch (e) {
      if (uploaded && !saved) {
        try {
          await deletePatientFileById(uploaded.file_id);
        } catch (cleanupErr) {
          console.error("No se pudo limpiar el archivo publicado fallido:", cleanupErr);
        }
      }
      throw e;
    }
  });

// Publica en "Mis informes" un informe que ya estaba guardado en el historial
// (tiene report_data y todavía no tiene PDF asociado).
export const adminPublishHistoryReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        id: z.string().uuid(),
        file_name: z.string().trim().min(1).max(240),
        data_base64: z.string().min(1).max(20_000_000),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { data: row, error } = await supabaseAdmin
      .from("patient_history")
      .select(
        "id, patient_phone, patient_name, study_name, study_date, observations, report_file_id, report_data",
      )
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) throw new Error("Entrada del historial no encontrada.");
    if (row.report_file_id) {
      throw new Error("Este informe ya está publicado en Mis informes.");
    }
    const digits = normalizePhone(row.patient_phone);
    if (digits.length < 6) {
      throw new Error(
        "Para publicar en Mis informes necesitás el teléfono completo del paciente (con código de área).",
      );
    }

    let uploaded: Awaited<ReturnType<typeof uploadPatientFile>> | null = null;
    let saved = false;
    try {
      uploaded = await uploadPatientFile({
        phone: digits,
        patientName: row.patient_name,
        title: `Informe de ${row.study_name}`,
        description: `Informe ecográfico del ${row.study_date}`,
        fileName: data.file_name,
        mimeType: "application/pdf",
        dataBase64: data.data_base64,
      });
      const { error: updErr } = await supabaseAdmin
        .from("patient_history")
        .update({ report_file_id: uploaded.file_id })
        .eq("id", row.id);
      if (updErr) {
        if (isMissingPortalSchema(updErr)) {
          throw new Error("Falta aplicar la migración que agrega report_file_id al historial.");
        }
        throw new Error(updErr.message);
      }
      saved = true;

      const { data: portalPatient } = await supabaseAdmin
        .from("patients")
        .select("email")
        .eq("phone", digits)
        .maybeSingle();
      const emailSent = await sendReportReadyNotice({
        email: portalPatient?.email ?? "",
        name: row.patient_name,
        studyName: row.study_name,
        phone: digits,
        orderNumber: uploaded.order_number,
      });
      return {
        ok: true,
        file_id: uploaded.file_id,
        order_number: uploaded.order_number,
        email_sent: emailSent,
      };
    } catch (e) {
      if (uploaded && !saved) {
        try {
          await deletePatientFileById(uploaded.file_id);
        } catch (cleanupErr) {
          console.error("No se pudo limpiar el archivo publicado fallido:", cleanupErr);
        }
      }
      throw e;
    }
  });
