import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  CalendarCheck,
  Clock,
  Stethoscope,
  User,
  Mail,
  Phone,
  XCircle,
  CalendarClock,
  KeyRound,
  FileText,
} from "lucide-react";
import {
  cancelReservationByToken,
  getDaySlots,
  getPublicConfig,
  getReservationByToken,
  rescheduleReservationByToken,
} from "@/lib/booking.functions";

export const Route = createFileRoute("/turno/$token")({
  component: ManageReservation,
  head: ({ params }) => ({
    meta: [
      { title: "Gestionar mi turno — Ecografía" },
      {
        name: "description",
        content:
          "Consultá, reprogramá o cancelá tu turno de ecografía en Sanatorio Del Rosario.",
      },
      { property: "og:title", content: "Gestionar mi turno — Ecografía" },
      {
        property: "og:description",
        content:
          "Consultá, reprogramá o cancelá tu turno de ecografía en Sanatorio Del Rosario.",
      },
      { property: "og:url", content: `https://ecosanatorio.lovable.app/turno/${params.token}` },
      { name: "robots", content: "noindex, nofollow" },
    ],
    links: [
      { rel: "canonical", href: `https://ecosanatorio.lovable.app/turno/${params.token}` },
    ],
  }),
});

const DAY_NAMES = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

function formatDate(d: string) {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(y, m - 1, day).toLocaleDateString("es-AR", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

function ManageReservation() {
  const { token } = Route.useParams();
  const qc = useQueryClient();
  const getResFn = useServerFn(getReservationByToken);
  const cancelFn = useServerFn(cancelReservationByToken);
  const rescheduleFn = useServerFn(rescheduleReservationByToken);
  const getSlotsFn = useServerFn(getDaySlots);
  const getConfigFn = useServerFn(getPublicConfig);

  const [mode, setMode] = useState<"view" | "reschedule">("view");
  const [newDate, setNewDate] = useState("");
  const [newSlot, setNewSlot] = useState("");

  const resQuery = useQuery({
    queryKey: ["reservation", token],
    queryFn: () => getResFn({ data: { token } }),
    retry: false,
  });

  const configQuery = useQuery({
    queryKey: ["public-config"],
    queryFn: () => getConfigFn(),
  });

  const slotsQuery = useQuery({
    queryKey: ["slots", newDate],
    queryFn: () => getSlotsFn({ data: { date: newDate } }),
    enabled: !!newDate && mode === "reschedule",
  });

  const cancelMut = useMutation({
    mutationFn: () => cancelFn({ data: { token } }),
    onSuccess: () => {
      toast.success("Turno cancelado. El horario quedó liberado.");
      qc.invalidateQueries({ queryKey: ["reservation", token] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const rescheduleMut = useMutation({
    mutationFn: () =>
      rescheduleFn({ data: { token, date: newDate, slot_time: newSlot } }),
    onSuccess: () => {
      toast.success("Turno reprogramado con éxito.");
      setMode("view");
      setNewSlot("");
      qc.invalidateQueries({ queryKey: ["reservation", token] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const minDate = useMemo(() => {
    const t = new Date();
    return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
  }, []);

  if (resQuery.isLoading) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <p className="text-muted-foreground">Cargando turno…</p>
      </main>
    );
  }

  if (resQuery.isError || !resQuery.data) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <div className="max-w-md text-center space-y-4">
          <h1 className="text-2xl font-semibold">No encontramos tu turno</h1>
          <p className="text-muted-foreground">
            El enlace puede haber expirado o ser incorrecto. Si tenés dudas,
            comunicate con nosotros.
          </p>
          <Link to="/" className="text-primary underline">
            Volver al inicio
          </Link>
        </div>
      </main>
    );
  }

  const r = resQuery.data.reservation;
  const isCancelled = r.status === "cancelled";

  const availableSlots =
    slotsQuery.data?.slots.filter((s) => !slotsQuery.data!.booked.includes(s)) ?? [];

  return (
    <main className="min-h-screen bg-background py-10 px-4">
      <div className="max-w-2xl mx-auto space-y-6">
        <header className="space-y-1">
          <h1 className="text-3xl font-semibold tracking-tight">Mi turno</h1>
          <p className="text-muted-foreground">
            Centro de Ecografía — Alderete Agustín
          </p>
        </header>

        <section className="rounded-xl border bg-card p-6 shadow-sm space-y-4">
          {isCancelled && (
            <div className="rounded-md bg-destructive/10 text-destructive px-3 py-2 text-sm font-medium">
              Este turno fue cancelado.
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-3 text-sm">
            <Info icon={<User className="size-4" />} label="Paciente" value={r.patient_name} />
            <Info icon={<Stethoscope className="size-4" />} label="Estudio" value={r.study?.name ?? "—"} />
            <Info icon={<CalendarCheck className="size-4" />} label="Fecha" value={formatDate(r.date)} />
            <Info icon={<Clock className="size-4" />} label="Hora" value={r.slot_time.slice(0, 5)} />
            <Info icon={<Mail className="size-4" />} label="Email" value={r.patient_email} />
            <Info icon={<Phone className="size-4" />} label="Teléfono" value={r.patient_phone || "—"} />
            {r.order_number ? (
              <Info
                icon={<KeyRound className="size-4" />}
                label="N° de orden (código de acceso)"
                value={String(r.order_number)}
              />
            ) : null}
          </div>

          {r.order_number ? (
            <div className="rounded-xl border border-mint bg-mint/20 p-4 text-sm">
              <p className="font-medium text-foreground">
                Tus informes e imágenes están disponibles en "Mis informes".
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Ingresá con tu teléfono y tu N° de orden: {r.order_number}.
              </p>
              <Link
                to="/"
                search={{ portal: 1 }}
                className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-4 py-2 text-xs font-semibold shadow-soft hover:brightness-105 transition"
              >
                <FileText className="size-3.5" /> Ver mis informes
              </Link>
            </div>
          ) : null}

          {r.study?.preparation && (
            <div className="rounded-md bg-muted/60 px-3 py-2 text-sm">
              <span className="font-medium">Preparación: </span>
              {r.study.preparation}
            </div>
          )}
          {r.notes && (
            <div className="text-sm">
              <span className="font-medium">Observaciones: </span>
              {r.notes}
            </div>
          )}
        </section>

        {!isCancelled && (
          <section className="rounded-xl border bg-card p-6 shadow-sm space-y-4">
            {mode === "view" ? (
              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  onClick={() => setMode("reschedule")}
                  className="inline-flex items-center justify-center gap-2 rounded-md bg-primary text-primary-foreground px-4 py-2 text-sm font-medium hover:opacity-90"
                >
                  <CalendarClock className="size-4" />
                  Reprogramar turno
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (confirm("¿Cancelar este turno? El horario quedará liberado.")) {
                      cancelMut.mutate();
                    }
                  }}
                  disabled={cancelMut.isPending}
                  className="inline-flex items-center justify-center gap-2 rounded-md border border-destructive text-destructive px-4 py-2 text-sm font-medium hover:bg-destructive/10 disabled:opacity-50"
                >
                  <XCircle className="size-4" />
                  {cancelMut.isPending ? "Cancelando…" : "Cancelar turno"}
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <h2 className="text-lg font-semibold">Elegí nueva fecha y horario</h2>
                <div className="grid sm:grid-cols-2 gap-4">
                  <label className="block text-sm">
                    <span className="font-medium">Nueva fecha</span>
                    <input
                      type="date"
                      min={minDate}
                      value={newDate}
                      onChange={(e) => {
                        setNewDate(e.target.value);
                        setNewSlot("");
                      }}
                      className="mt-1 w-full rounded-md border bg-background px-3 py-2"
                    />
                    {newDate && (
                      <span className="text-xs text-muted-foreground mt-1 block">
                        {DAY_NAMES[new Date(newDate + "T00:00").getDay()]}
                      </span>
                    )}
                  </label>
                </div>

                {newDate && slotsQuery.isLoading && (
                  <p className="text-sm text-muted-foreground">Buscando horarios…</p>
                )}
                {newDate && slotsQuery.data?.blocked && (
                  <p className="text-sm text-destructive">
                    Esa fecha no está disponible.
                  </p>
                )}
                {newDate && slotsQuery.data && !slotsQuery.data.blocked && availableSlots.length === 0 && (
                  <p className="text-sm text-muted-foreground">
                    No hay horarios disponibles ese día.
                  </p>
                )}
                {availableSlots.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {availableSlots.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setNewSlot(s)}
                        className={`rounded-md border px-3 py-1.5 text-sm ${
                          newSlot === s
                            ? "bg-primary text-primary-foreground border-primary"
                            : "hover:bg-muted"
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    disabled={!newDate || !newSlot || rescheduleMut.isPending}
                    onClick={() => rescheduleMut.mutate()}
                    className="inline-flex items-center justify-center rounded-md bg-primary text-primary-foreground px-4 py-2 text-sm font-medium hover:opacity-90 disabled:opacity-50"
                  >
                    {rescheduleMut.isPending ? "Confirmando…" : "Confirmar nuevo horario"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode("view");
                      setNewSlot("");
                      setNewDate("");
                    }}
                    className="inline-flex items-center justify-center rounded-md border px-4 py-2 text-sm font-medium hover:bg-muted"
                  >
                    Volver
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        <p className="text-xs text-muted-foreground text-center">
          Este enlace es personal y privado. No lo compartas.
        </p>
      </div>
    </main>
  );
}

function Info({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-2">
      <span className="text-muted-foreground mt-0.5">{icon}</span>
      <div>
        <div className="text-xs uppercase tracking-wide text-muted-foreground">
          {label}
        </div>
        <div className="font-medium">{value}</div>
      </div>
    </div>
  );
}
