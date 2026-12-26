import { useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  CalendarCheck,
  Clock,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Info,
  KeyRound,
  LogIn,
  LogOut,
  Phone,
  Stethoscope,
} from "lucide-react";
import { patientPortalLogin } from "@/lib/patient-portal.functions";

type PortalFile = {
  id: string;
  kind: string;
  file_name: string;
  title: string;
  description: string;
  mime_type: string;
  size_bytes: number;
  uploaded_at: string;
  url: string | null;
};

type PortalReservation = {
  id: string;
  date: string;
  slot_time: string;
  notes: string;
  status: string;
  queue_number: number | null;
  study_name: string;
  preparation: string;
};

type PortalData = {
  patient: {
    id: string;
    name: string;
    phone: string;
    email: string;
    order_number: number;
  };
  reservations: PortalReservation[];
  files: PortalFile[];
};

function formatLongDate(value: string) {
  const [y, m, d] = value.split("-").map(Number);
  if (!y || !m || !d) return value;
  return new Date(y, m - 1, d).toLocaleDateString("es-AR", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

function formatShortDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function statusLabel(status: string) {
  const labels: Record<string, string> = {
    active: "Confirmado",
    present: "Presente",
    in_progress: "En atención",
    attended: "Atendido",
    cancelled: "Cancelado",
  };
  const classes: Record<string, string> = {
    active: "bg-mint/50 text-foreground",
    present: "bg-emerald-100 text-emerald-700",
    in_progress: "bg-sky-100 text-sky-700",
    attended: "bg-primary/25 text-primary-foreground",
    cancelled: "bg-busy/30 text-busy-foreground",
  };
  return {
    label: labels[status] ?? status,
    className: classes[status] ?? "bg-muted text-foreground",
  };
}

export function PatientPortal({
  onGoToBooking,
  initialPhone = "",
  initialCode = "",
}: {
  onGoToBooking?: () => void;
  initialPhone?: string;
  initialCode?: string;
}) {
  const loginFn = useServerFn(patientPortalLogin);
  const [phone, setPhone] = useState(initialPhone);
  const [code, setCode] = useState(initialCode);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<PortalData | null>(null);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (phone.replace(/\D/g, "").length < 6) {
      setError("Ingresá tu número de teléfono completo (con código de área).");
      return;
    }
    if (!code.trim()) {
      setError("Ingresá tu código de acceso (N° de orden).");
      return;
    }
    setLoading(true);
    try {
      const res = await loginFn({ data: { phone: phone.trim(), code: code.trim() } });
      setData(res as PortalData);
      setCode("");
    } catch (err) {
      const message = err instanceof Error ? err.message : "No se pudo ingresar. Intentá de nuevo.";
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  if (!data) {
    return (
      <section className="mx-auto max-w-3xl px-5 pt-4 pb-20">
        <div className="rounded-3xl bg-white border border-border shadow-soft p-6 sm:p-8">
          <div className="flex items-center gap-2 mb-1">
            <div className="size-8 rounded-lg bg-sky/40 flex items-center justify-center">
              <FileText className="size-4 text-sky-foreground" />
            </div>
            <h2 className="text-xl sm:text-2xl font-semibold text-foreground">
              Mis informes y estudios
            </h2>
          </div>
          <p className="text-sm text-muted-foreground mb-6">
            Ingresá con tu número de teléfono y tu código de acceso (N° de orden) para ver tus
            informes, imágenes y la preparación de tus estudios.
          </p>

          <form onSubmit={handleLogin} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block">
                <span className="flex items-center gap-1.5 text-sm font-medium text-foreground mb-1.5">
                  <Phone className="size-3.5 text-muted-foreground" />
                  Teléfono
                </span>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  maxLength={40}
                  autoComplete="tel"
                  placeholder="Ej: 341 555 5555"
                  className="w-full bg-white rounded-xl border border-border px-3.5 py-2.5 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/15 transition"
                />
              </label>
              <label className="block">
                <span className="flex items-center gap-1.5 text-sm font-medium text-foreground mb-1.5">
                  <KeyRound className="size-3.5 text-muted-foreground" />
                  Código de acceso (N° de orden)
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  maxLength={4}
                  placeholder="Ej: 1"
                  className="w-full bg-white rounded-xl border border-border px-3.5 py-2.5 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/15 transition"
                />
              </label>
            </div>

            {error && (
              <p className="rounded-xl bg-busy/20 px-3.5 py-2.5 text-sm text-busy-foreground">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-primary text-primary-foreground px-6 py-3.5 text-base font-semibold shadow-soft hover:brightness-105 transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <LogIn className="size-4" />
              {loading ? "Ingresando…" : "Ver mis informes"}
            </button>
          </form>

          <div className="mt-5 flex gap-2 rounded-xl bg-sky/30 p-3 text-xs text-muted-foreground">
            <Info className="size-4 mt-0.5 shrink-0" />
            <p>
              Tu código de acceso es el <span className="font-medium">N° de orden</span> (entre 1 y
              1000) que te damos al confirmar tu turno. Si no lo recordás, comunicate con nosotros.
              Por seguridad, después de varios intentos fallidos el acceso se bloquea unos minutos.
            </p>
          </div>
        </div>
      </section>
    );
  }

  const { patient, reservations, files } = data;

  return (
    <section className="mx-auto max-w-5xl px-5 pt-4 pb-20 space-y-5">
      {/* Encabezado del portal */}
      <div className="rounded-3xl bg-white border border-border shadow-soft p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              Portal de pacientes
            </p>
            <h2 className="text-2xl sm:text-3xl font-semibold text-foreground mt-0.5">
              Hola, {patient.name || "paciente"} 👋
            </h2>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Phone className="size-3.5" /> {patient.phone}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-mint/40 px-2.5 py-1 text-xs font-medium text-foreground">
                <KeyRound className="size-3.5" /> N° de orden {patient.order_number}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setData(null)}
            className="inline-flex items-center gap-1.5 rounded-full border border-border px-4 py-2 text-sm font-medium text-foreground hover:bg-muted transition"
          >
            <LogOut className="size-4" /> Cerrar sesión
          </button>
        </div>
      </div>

      {/* Informes e imágenes */}
      <div className="rounded-3xl bg-white border border-border shadow-soft p-6 sm:p-8">
        <h3 className="text-lg sm:text-xl font-semibold text-foreground flex items-center gap-2">
          <FileText className="size-5 text-primary-foreground" />
          Mis informes y estudios
        </h3>
        <p className="text-sm text-muted-foreground mt-1">
          Acá vas a encontrar los informes en PDF y las imágenes que el equipo cargó para vos.
        </p>

        {files.length === 0 ? (
          <div className="mt-5 flex gap-2.5 rounded-2xl bg-sky/30 p-4 text-sm text-foreground">
            <Info className="size-4 mt-0.5 shrink-0" />
            <div>
              <p className="font-medium">Tu informe todavía no está disponible</p>
              <p className="text-muted-foreground">
                Cuando el equipo lo cargue, lo vas a ver acá. Si ya te realizaste el estudio, en
                breve estará listo.
              </p>
            </div>
          </div>
        ) : (
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {files.map((f) =>
              f.kind === "image" && f.url ? (
                <a
                  key={f.id}
                  href={f.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group rounded-2xl border border-border overflow-hidden bg-white hover:border-primary transition"
                >
                  <div className="aspect-[4/3] bg-muted/60 flex items-center justify-center overflow-hidden">
                    <img
                      src={f.url}
                      alt={f.title || f.file_name}
                      loading="lazy"
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                  <div className="p-3">
                    <p className="text-sm font-medium text-foreground truncate">
                      {f.title || f.file_name}
                    </p>
                    {f.description && (
                      <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                        {f.description}
                      </p>
                    )}
                    <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                      <ImageIcon className="size-3.5" /> {formatShortDate(f.uploaded_at)} · Ver
                      imagen
                    </p>
                  </div>
                </a>
              ) : (
                <div
                  key={f.id}
                  className="rounded-2xl border border-border p-4 flex items-start gap-3"
                >
                  <div className="size-10 rounded-xl bg-mint/40 flex items-center justify-center shrink-0">
                    <FileText className="size-5 text-foreground/80" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground break-words">
                      {f.title || f.file_name}
                    </p>
                    {f.description && (
                      <p className="text-xs text-muted-foreground mt-0.5">{f.description}</p>
                    )}
                    <p className="mt-1 text-xs text-muted-foreground">
                      {formatShortDate(f.uploaded_at)} · {f.kind === "pdf" ? "PDF" : "Imagen"}
                    </p>
                    {f.url ? (
                      <a
                        href={f.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-3 py-1.5 text-xs font-medium shadow-soft hover:brightness-105 transition"
                      >
                        <ExternalLink className="size-3.5" />{" "}
                        {f.kind === "pdf" ? "Ver informe PDF" : "Ver imagen"}
                      </a>
                    ) : (
                      <p className="mt-2 text-xs text-busy-foreground">
                        No se pudo generar el enlace de descarga. Intentá más tarde.
                      </p>
                    )}
                  </div>
                </div>
              ),
            )}
          </div>
        )}
      </div>

      {/* Turnos y preparación */}
      <div className="rounded-3xl bg-white border border-border shadow-soft p-6 sm:p-8">
        <h3 className="text-lg sm:text-xl font-semibold text-foreground flex items-center gap-2">
          <CalendarCheck className="size-5 text-primary-foreground" />
          Mis turnos y preparación
        </h3>

        {reservations.length === 0 ? (
          <div className="mt-4 space-y-3">
            <p className="text-sm text-muted-foreground">
              No encontramos turnos asociados a este teléfono.
            </p>
            {onGoToBooking && (
              <button
                type="button"
                onClick={onGoToBooking}
                className="inline-flex items-center gap-2 rounded-full bg-primary text-primary-foreground px-4 py-2 text-sm font-medium shadow-soft hover:brightness-105 transition"
              >
                <CalendarCheck className="size-4" /> Reservar un turno
              </button>
            )}
          </div>
        ) : (
          <ul className="mt-4 space-y-3">
            {reservations.map((r) => {
              const st = statusLabel(r.status);
              return (
                <li key={r.id} className="rounded-2xl border border-border p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium text-foreground flex items-center gap-1.5">
                        <Stethoscope className="size-4 text-muted-foreground" />
                        {r.study_name || "Estudio"}
                      </p>
                      <p className="mt-1 text-sm text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="inline-flex items-center gap-1.5">
                          <CalendarCheck className="size-3.5" />
                          <span className="capitalize">{formatLongDate(r.date)}</span>
                        </span>
                        {r.slot_time && r.slot_time !== "00:00" ? (
                          <span className="inline-flex items-center gap-1.5">
                            <Clock className="size-3.5" />
                            {r.slot_time} hs
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5">
                            <Clock className="size-3.5" /> Por orden de llegada
                          </span>
                        )}
                        {r.queue_number ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-sky/40 px-2 py-0.5 text-xs font-medium text-sky-foreground">
                            Lugar N°{r.queue_number}
                          </span>
                        ) : null}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${st.className}`}
                    >
                      {st.label}
                    </span>
                  </div>

                  {r.preparation && (
                    <div className="mt-3 flex gap-2 rounded-xl bg-sky/30 p-3 text-sm text-foreground">
                      <Info className="size-4 mt-0.5 shrink-0" />
                      <div>
                        <p className="font-medium">Preparación</p>
                        <p className="text-muted-foreground">{r.preparation}</p>
                      </div>
                    </div>
                  )}
                  {r.notes && (
                    <p className="mt-2 text-xs text-muted-foreground">Observaciones: {r.notes}</p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
