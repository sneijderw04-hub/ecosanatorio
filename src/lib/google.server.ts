// Server-only helpers to talk to Google Calendar + Gmail through the Lovable connector gateway.

const CAL_GATEWAY = "https://connector-gateway.lovable.dev/google_calendar/calendar/v3";
const GMAIL_GATEWAY = "https://connector-gateway.lovable.dev/google_mail/gmail/v1";

const TIMEZONE = "America/Argentina/Buenos_Aires";
// Argentina is UTC-3 year round.
const TZ_OFFSET = "-03:00";

function authHeaders(connectionKey: string) {
  const lovableKey = process.env.LOVABLE_API_KEY;
  if (!lovableKey) throw new Error("LOVABLE_API_KEY is not configured");
  if (!connectionKey) throw new Error("Connector key is not configured");
  return {
    Authorization: `Bearer ${lovableKey}`,
    "X-Connection-Api-Key": connectionKey,
    "Content-Type": "application/json",
  } as Record<string, string>;
}

function localIso(date: string, time: string) {
  // date = YYYY-MM-DD, time = HH:MM. Build an ISO string with Argentina offset.
  return `${date}T${time}:00${TZ_OFFSET}`;
}

function addMinutes(time: string, minutes: number) {
  const [h, m] = time.split(":").map(Number);
  const total = h * 60 + m + minutes;
  const nh = Math.floor(total / 60) % 24;
  const nm = total % 60;
  return `${String(nh).padStart(2, "0")}:${String(nm).padStart(2, "0")}`;
}

export async function isSlotBusyOnCalendar(opts: {
  date: string;
  slot_time: string;
  duration_minutes: number;
}): Promise<boolean> {
  const key = process.env.GOOGLE_CALENDAR_API_KEY;
  if (!key) return false; // fail-open: if calendar isn't connected, don't block
  const timeMin = localIso(opts.date, opts.slot_time);
  const timeMax = localIso(opts.date, addMinutes(opts.slot_time, opts.duration_minutes));
  try {
    const res = await fetch(`${CAL_GATEWAY}/freeBusy`, {
      method: "POST",
      headers: authHeaders(key),
      body: JSON.stringify({
        timeMin,
        timeMax,
        timeZone: TIMEZONE,
        items: [{ id: "primary" }],
      }),
    });
    if (!res.ok) {
      console.error("freeBusy failed", res.status, await res.text());
      return false;
    }
    const data = (await res.json()) as {
      calendars?: { primary?: { busy?: Array<{ start: string; end: string }> } };
    };
    const busy = data.calendars?.primary?.busy ?? [];
    return busy.length > 0;
  } catch (e) {
    console.error("freeBusy error", e);
    return false;
  }
}

export async function createCalendarEvent(opts: {
  date: string;
  slot_time: string;
  duration_minutes: number;
  patient_name: string;
  patient_email: string;
  patient_phone: string;
  study_name: string;
  notes: string;
}): Promise<{ id?: string } | null> {
  const key = process.env.GOOGLE_CALENDAR_API_KEY;
  if (!key) return null;
  const start = localIso(opts.date, opts.slot_time);
  const end = localIso(opts.date, addMinutes(opts.slot_time, opts.duration_minutes));
  const descLines = [
    `Paciente: ${opts.patient_name}`,
    `Estudio: ${opts.study_name}`,
    opts.patient_phone ? `Teléfono: ${opts.patient_phone}` : null,
    opts.patient_email ? `Email: ${opts.patient_email}` : null,
    opts.notes ? `Observaciones: ${opts.notes}` : null,
  ].filter(Boolean);
  try {
    const res = await fetch(`${CAL_GATEWAY}/calendars/primary/events`, {
      method: "POST",
      headers: authHeaders(key),
      body: JSON.stringify({
        summary: `Ecografía — ${opts.patient_name} (${opts.study_name})`,
        description: descLines.join("\n"),
        start: { dateTime: start, timeZone: TIMEZONE },
        end: { dateTime: end, timeZone: TIMEZONE },
      }),
    });
    if (!res.ok) {
      console.error("createCalendarEvent failed", res.status, await res.text());
      return null;
    }
    return (await res.json()) as { id?: string };
  } catch (e) {
    console.error("createCalendarEvent error", e);
    return null;
  }
}

function toBase64Url(input: string) {
  // Encode UTF-8 → base64url
  const bytes = new TextEncoder().encode(input);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function buildRfc2822(opts: {
  to: string;
  subject: string;
  body: string;
}) {
  const subjectEncoded = `=?UTF-8?B?${btoa(unescape(encodeURIComponent(opts.subject)))}?=`;
  return [
    `To: ${opts.to}`,
    `Subject: ${subjectEncoded}`,
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: 7bit",
    "",
    opts.body,
  ].join("\r\n");
}

export async function sendGmail(opts: {
  to: string;
  subject: string;
  body: string;
}): Promise<boolean> {
  const key = process.env.GOOGLE_MAIL_API_KEY;
  if (!key) return false;
  try {
    const raw = toBase64Url(buildRfc2822(opts));
    const res = await fetch(`${GMAIL_GATEWAY}/users/me/messages/send`, {
      method: "POST",
      headers: authHeaders(key),
      body: JSON.stringify({ raw }),
    });
    if (!res.ok) {
      console.error("sendGmail failed", res.status, await res.text());
      return false;
    }
    return true;
  } catch (e) {
    console.error("sendGmail error", e);
    return false;
  }
}

export function formatReservationEmails(opts: {
  patient_name: string;
  patient_email: string;
  patient_phone: string;
  study_name: string;
  date: string;
  slot_time: string;
  notes: string;
  manage_url?: string;
  order_number?: number | null;
}) {
  const dateLabel = (() => {
    const [y, m, d] = opts.date.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString("es-AR", {
      weekday: "long",
      day: "2-digit",
      month: "long",
      year: "numeric",
    });
  })();

  const manageBlockAdmin = opts.manage_url
    ? ["", `🔗 Gestión del turno (link privado): ${opts.manage_url}`]
    : [];

  const adminBody = [
    "📋 Nuevo turno de ecografía reservado",
    "",
    `👤 Nombre: ${opts.patient_name}`,
    `📧 Email: ${opts.patient_email}`,
    `📞 Teléfono: ${opts.patient_phone || "—"}`,
    `🩺 Estudio: ${opts.study_name}`,
    `📅 Fecha: ${dateLabel}`,
    `🕒 Hora: ${opts.slot_time}`,
    `📝 Observaciones: ${opts.notes || "—"}`,
    ...(opts.order_number
      ? [`🔑 N° de orden (código del portal de pacientes): ${opts.order_number}`]
      : []),
    ...manageBlockAdmin,
  ].join("\n");

  const manageBlockPatient = opts.manage_url
    ? [
        "",
        "👉 Gestionar mi turno (ver, cancelar o reprogramar):",
        opts.manage_url,
        "",
        "🔒 Este enlace es personal y privado. No lo compartas.",
      ]
    : [
        "",
        "📍 En caso de necesitar cambios o consultas, podés responder directamente este correo.",
      ];

  const patientBody = [
    `Hola ${opts.patient_name} 👋`,
    "",
    "Tu turno de ecografía fue reservado correctamente en Sanatorio Del Rosario ✅",
    "",
    `🩺 Estudio: ${opts.study_name}`,
    `📅 Fecha: ${dateLabel}`,
    `🕒 Hora: ${opts.slot_time}`,
    ...(opts.order_number
      ? [
          "",
          `🔑 Tu N° de orden es: ${opts.order_number}`,
          "Guardalo: con tu teléfono y este número podés entrar a \"Mis informes\" en la web para ver tus informes e imágenes cuando estén cargados.",
        ]
      : []),
    ...manageBlockPatient,
    "",
    "Muchas gracias 😊",
    "",
    "Sala de Ecografía",
    "Atte: Alderete Agustín",
  ].join("\n");

  return {
    admin: {
      subject: `Nuevo turno: ${opts.patient_name} — ${opts.slot_time} ${opts.date}`,
      body: adminBody,
    },
    patient: {
      subject: `Tu turno de ecografía — ${dateLabel} ${opts.slot_time}`,
      body: patientBody,
    },
  };
}
