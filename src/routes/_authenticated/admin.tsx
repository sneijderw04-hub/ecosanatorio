import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  CalendarCheck,
  Trash2,
  Plus,
  Stethoscope,
  LogOut,
  LogIn,
  Timer,
  ShieldAlert,
  Edit2,
  Save,
  X,
  Ban,
  Check,
  Clock,
  CalendarDays,
  Search,
  Users,
  ChevronDown,
  FileText,
  Activity,
  Download,
  Send,
  KeyRound,
  FilePlus2,
} from "lucide-react";
import {
  adminAddBlockedDate,
  adminAddPatientHistory,
  adminCancelReservation,
  adminDeleteCancelledReservations,
  adminDeletePatientHistory,
  adminDeleteStudy,
  adminGetSaturdayMode,
  adminGetWhatsappNumber,
  adminPublishHistoryReport,
  adminSetSaturdayMode,
  adminListBlockedDates,
  adminListPatientHistory,
  adminListReservations,
  adminListSchedule,
  adminListStudies,
  adminMarkAttended,
  adminSearchPatients,
  adminSetIntake,
  adminRemoveBlockedDate,
  adminSetWhatsappNumber,
  adminUpsertSchedule,
  adminUpsertStudy,
  adminWhoAmI,
} from "@/lib/booking.functions";
import {
  adminGetReceptionPin,
  adminSetReceptionPin,
} from "@/lib/patient-portal.functions";
import {
  downloadReportPdf,
  generateReportPdf,
  reportReadyWhatsAppUrl,
} from "@/lib/report-pdf";
import { isReportSnapshot, type ReportSnapshot } from "@/lib/report-snapshot";
import { ReportBuilder } from "@/components/ReportBuilder";
import { PatientFilesPanel } from "@/components/PatientFilesPanel";

export const Route = createFileRoute("/_authenticated/admin")({
  component: AdminPage,
  head: () => ({
    meta: [
      { title: "Panel administrativo — Sanatorio Del Rosario" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
});

const DAY_NAMES = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
type Tab = "reservas" | "informes" | "pacientes" | "estudios" | "horarios" | "bloqueadas" | "ajustes";

function AdminPage() {
  const navigate = useNavigate();
  const whoAmIFn = useServerFn(adminWhoAmI);
  const meQ = useQuery({ queryKey: ["whoami"], queryFn: () => whoAmIFn() });
  const [tab, setTab] = useState<Tab>("reservas");
  const [reportPrefill, setReportPrefill] = useState<{
    name: string;
    phone: string;
    email?: string;
  } | null>(null);

  const logout = async () => {
    await supabase.auth.signOut();
    navigate({ to: "/login" });
  };

  if (meQ.isLoading) {
    return <div className="min-h-screen flex items-center justify-center text-muted-foreground">Cargando…</div>;
  }

  if (!meQ.data?.isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center px-5">
        <div className="max-w-md text-center rounded-3xl border border-border p-8 shadow-soft">
          <ShieldAlert className="size-10 mx-auto text-busy-foreground" />
          <h1 className="mt-4 text-xl font-semibold">Acceso denegado</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Tu cuenta no tiene permisos de administrador.
          </p>
          <button
            onClick={logout}
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-primary text-primary-foreground px-4 py-2 text-sm"
          >
            <LogOut className="size-4" /> Cerrar sesión
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white">
      <header className="sticky top-0 z-20 bg-white/85 backdrop-blur-md border-b border-border">
        <div className="mx-auto max-w-6xl px-5 py-4 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="size-9 rounded-xl bg-primary/30 flex items-center justify-center">
              <Stethoscope className="size-5 text-primary-foreground" strokeWidth={2.2} />
            </div>
            <div className="leading-tight">
              <p className="font-semibold text-foreground text-base">Panel administrativo</p>
              <p className="text-[11px] text-muted-foreground">Sanatorio Del Rosario</p>
            </div>
          </Link>
          <button
            onClick={logout}
            className="inline-flex items-center gap-1.5 rounded-full bg-muted text-foreground px-4 py-2 text-sm hover:bg-muted/70 transition"
          >
            <LogOut className="size-4" /> Salir
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-5 py-6">
        <div className="flex flex-wrap gap-2 mb-6">
          {([
            ["reservas", "Reservas"],
            ["informes", "Informes"],
            ["pacientes", "Pacientes"],
            ["estudios", "Estudios"],
            ["horarios", "Horarios"],
            ["bloqueadas", "Fechas bloqueadas"],
            ["ajustes", "Ajustes"],
          ] as [Tab, string][]).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={[
                "rounded-full px-4 py-2 text-sm font-medium border transition",
                tab === id
                  ? "bg-primary text-primary-foreground border-primary shadow-soft"
                  : "bg-white text-foreground border-border hover:bg-muted",
              ].join(" ")}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === "reservas" && <ReservationsPanel />}
        {tab === "informes" && (
          <ReportBuilder
            prefill={reportPrefill}
            onPrefillUsed={() => setReportPrefill(null)}
          />
        )}
        {tab === "pacientes" && (
          <PatientsPanel
            onNewReport={(p) => {
              setReportPrefill({ name: p.name, phone: p.phone, email: p.email });
              setTab("informes");
            }}
          />
        )}
        {tab === "estudios" && <StudiesPanel />}
        {tab === "horarios" && <SchedulePanel />}
        {tab === "bloqueadas" && <BlockedDatesPanel />}
        {tab === "ajustes" && <SettingsPanel />}
      </div>
    </div>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return <div className="rounded-2xl bg-white border border-border shadow-soft p-5">{children}</div>;
}

// ---------- RESERVAS ----------

type ResRow = {
  id: string;
  date: string;
  slot_time: string;
  patient_name: string;
  patient_email: string;
  status: string;
  created_at: string;
  intake_at?: string | null;
  attended_at?: string | null;
  study?: { id: string; name: string } | null;
};
type ResTab = "activos" | "atendidos" | "historial";

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    active: "bg-mint/50 text-foreground",
    present: "bg-emerald-100 text-emerald-700",
    in_progress: "bg-sky-100 text-sky-700",
    attended: "bg-primary/25 text-primary-foreground",
    cancelled: "bg-busy/30 text-busy-foreground",
  };
  const label: Record<string, string> = {
    active: "Confirmado",
    present: "Presente",
    in_progress: "En atención",
    attended: "Atendido",
    cancelled: "Cancelado",
  };
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${map[status] ?? "bg-muted"}`}>
      {label[status] ?? status}
    </span>
  );
}

function formatDuration(seconds: number) {
  if (seconds < 0) seconds = 0;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

function formatTime(iso: string) {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

// Live attention timer, counts up from intake_at while the patient is being attended.
function LiveTimer({ intakeAt }: { intakeAt: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const elapsed = Math.floor((now - new Date(intakeAt).getTime()) / 1000);
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 text-sky-700 px-2.5 py-0.5 text-xs font-semibold tabular-nums">
      <Timer className="size-3" /> {formatDuration(elapsed)}
    </span>
  );
}

function formatDateLabel(d: string) {
  const [y, m, day] = d.split("-");
  return `${day}-${m}-${y}`;
}

function ReservationsPanel() {
  const qc = useQueryClient();
  const listFn = useServerFn(adminListReservations);
  const cancelFn = useServerFn(adminCancelReservation);
  const attendFn = useServerFn(adminMarkAttended);
  const intakeFn = useServerFn(adminSetIntake);
  const deleteFn = useServerFn(adminDeleteCancelledReservations);
  const q = useQuery({ queryKey: ["admin-reservations"], queryFn: () => listFn() });
  const [tab, setTab] = useState<ResTab>("activos");
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const cancelMut = useMutation({
    mutationFn: (id: string) => cancelFn({ data: { id } }),
    onSuccess: () => {
      toast.success("Turno cancelado");
      qc.invalidateQueries({ queryKey: ["admin-reservations"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const attendMut = useMutation({
    mutationFn: (id: string) => attendFn({ data: { id } }),
    onSuccess: () => {
      toast.success("Paciente marcado como atendido");
      qc.invalidateQueries({ queryKey: ["admin-reservations"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const intakeMut = useMutation({
    mutationFn: (id: string) => intakeFn({ data: { id } }),
    onSuccess: () => {
      toast.success("Ingreso registrado — cronómetro iniciado");
      qc.invalidateQueries({ queryKey: ["admin-reservations"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteMut = useMutation({
    mutationFn: (ids: string[]) => deleteFn({ data: { ids } }),
    onSuccess: (res: { deleted: number }) => {
      toast.success(`${res.deleted} turno(s) eliminado(s)`);
      setSelected(new Set());
      qc.invalidateQueries({ queryKey: ["admin-reservations"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const toggleSelect = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const handleDeleteSelected = () => {
    const ids = [...selected];
    if (ids.length === 0) return;
    if (
      !window.confirm(
        `¿Desea eliminar los ${ids.length} turno(s) seleccionado(s)? Esta acción no se puede deshacer.`,
      )
    )
      return;
    deleteMut.mutate(ids);
  };

  const all = (q.data?.reservations ?? []) as ResRow[];
  const active = all.filter(
    (r) => r.status === "active" || r.status === "present" || r.status === "in_progress",
  );
  const attended = all.filter((r) => r.status === "attended");
  const cancelled = all.filter((r) => r.status === "cancelled");

  const todayStr = (() => {
    const n = new Date();
    return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
  })();
  const activeToday = active.filter((r) => r.date === todayStr);
  const nextAppt = [...active].sort((a, b) =>
    a.date === b.date ? a.slot_time.localeCompare(b.slot_time) : a.date.localeCompare(b.date),
  )[0];

  // group attended by date (desc)
  const attendedByDate = (() => {
    const groups: Record<string, ResRow[]> = {};
    for (const r of attended) (groups[r.date] ??= []).push(r);
    return Object.keys(groups)
      .sort((a, b) => b.localeCompare(a))
      .map((date) => ({
        date,
        rows: groups[date].sort((a, b) => a.slot_time.localeCompare(b.slot_time)),
      }));
  })();

  return (
    <div className="space-y-5">
      {/* Summary cards */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl bg-white border border-border shadow-soft p-5">
          <div className="flex items-center gap-2 text-muted-foreground text-xs uppercase tracking-wide">
            <Clock className="size-4" /> Próximo turno
          </div>
          {nextAppt ? (
            <div className="mt-2">
              <p className="text-2xl font-semibold">{nextAppt.slot_time.slice(0, 5)}</p>
              <p className="text-sm text-foreground mt-0.5">{nextAppt.patient_name}</p>
              <p className="text-xs text-muted-foreground">
                {nextAppt.study?.name ?? "—"} · {formatDateLabel(nextAppt.date)}
              </p>
            </div>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">Sin turnos próximos.</p>
          )}
        </div>
        <div className="rounded-2xl bg-white border border-border shadow-soft p-5">
          <div className="flex items-center gap-2 text-muted-foreground text-xs uppercase tracking-wide">
            <CalendarDays className="size-4" /> Turnos activos hoy
          </div>
          <p className="mt-2 text-2xl font-semibold">{activeToday.length}</p>
          <p className="text-xs text-muted-foreground mt-0.5">
            {active.length} activos en total
          </p>
        </div>
      </div>

      <Card>
        <div className="flex items-center gap-2 mb-4">
          <CalendarCheck className="size-5 text-primary-foreground" />
          <h2 className="text-lg font-semibold">Reservas</h2>
        </div>

        {/* Sub-tabs */}
        <div className="flex flex-wrap gap-2 mb-4">
          {([
            ["activos", `Turnos activos (${active.length})`],
            ["atendidos", `Atendidos (${attended.length})`],
            ["historial", `Cancelados / Historial (${cancelled.length})`],
          ] as [ResTab, string][]).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={[
                "rounded-full px-3.5 py-1.5 text-xs font-medium border transition",
                tab === id
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-white text-foreground border-border hover:bg-muted",
              ].join(" ")}
            >
              {label}
            </button>
          ))}
        </div>

        {q.isLoading ? (
          <p className="text-sm text-muted-foreground">Cargando…</p>
        ) : tab === "activos" ? (
          active.length === 0 ? (
            <p className="text-sm text-muted-foreground">No hay turnos activos.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="text-left py-2 pr-3">Fecha</th>
                    <th className="text-left py-2 pr-3">Hora</th>
                    <th className="text-left py-2 pr-3">Paciente</th>
                    <th className="text-left py-2 pr-3">Email</th>
                    <th className="text-left py-2 pr-3">Estudio</th>
                    <th className="text-left py-2 pr-3">Estado</th>
                    <th className="text-left py-2 pr-3">Atención</th>
                    <th className="text-right py-2">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {active.map((r) => (
                    <tr
                      key={r.id}
                      className={[
                        "border-t border-border",
                        r.status === "present" ? "bg-emerald-50/60" : "",
                        r.status === "in_progress" ? "bg-sky-50/60" : "",
                      ].join(" ")}
                    >
                      <td className="py-2 pr-3">{formatDateLabel(r.date)}</td>
                      <td className="py-2 pr-3">{r.slot_time.slice(0, 5)}</td>
                      <td className="py-2 pr-3">{r.patient_name}</td>
                      <td className="py-2 pr-3">{r.patient_email}</td>
                      <td className="py-2 pr-3">{r.study?.name ?? "—"}</td>
                      <td className="py-2 pr-3"><StatusBadge status={r.status} /></td>
                      <td className="py-2 pr-3 whitespace-nowrap">
                        {r.status === "in_progress" && r.intake_at ? (
                          <span className="inline-flex flex-col gap-0.5">
                            <LiveTimer intakeAt={r.intake_at} />
                            <span className="text-[10px] text-muted-foreground">
                              Ingreso {formatTime(r.intake_at)}
                            </span>
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="py-2">
                        <div className="flex items-center justify-end gap-2">
                          {r.status !== "in_progress" && (
                            <button
                              onClick={() => intakeMut.mutate(r.id)}
                              disabled={intakeMut.isPending}
                              title="Registrar ingreso e iniciar cronómetro"
                              className="inline-flex items-center gap-1 text-xs rounded-full bg-sky-100 text-sky-700 px-3 py-1 hover:brightness-95 disabled:opacity-50"
                            >
                              <LogIn className="size-3" /> Ingreso
                            </button>
                          )}
                          <button
                            onClick={() => attendMut.mutate(r.id)}
                            disabled={attendMut.isPending}
                            title="Finalizar atención y marcar como atendido"
                            className="inline-flex items-center gap-1 text-xs rounded-full bg-mint/50 text-foreground px-3 py-1 hover:brightness-95 disabled:opacity-50"
                          >
                            <Check className="size-3" /> Atendido
                          </button>
                          <button
                            onClick={() => cancelMut.mutate(r.id)}
                            className="inline-flex items-center gap-1 text-xs rounded-full bg-busy/30 text-busy-foreground px-3 py-1 hover:brightness-95"
                          >
                            <Ban className="size-3" /> Cancelar
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : tab === "atendidos" ? (
          attended.length === 0 ? (
            <p className="text-sm text-muted-foreground">Todavía no hay turnos atendidos.</p>
          ) : (
            <div className="space-y-5">
              {attendedByDate.map((group) => (
                <div key={group.date}>
                  <div className="flex items-center gap-3 mb-2">
                    <span className="h-px flex-1 bg-border" />
                    <span className="text-xs font-medium text-muted-foreground">
                      {formatDateLabel(group.date)}
                    </span>
                    <span className="h-px flex-1 bg-border" />
                  </div>
                  <div className="space-y-2">
                    {group.rows.map((r) => (
                      <div
                        key={r.id}
                        className="flex items-center gap-3 rounded-xl border border-border p-3"
                      >
                        <span className="text-sm font-medium w-14">{r.slot_time.slice(0, 5)}</span>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">{r.patient_name}</p>
                          <p className="text-xs text-muted-foreground truncate">
                            {r.study?.name ?? "—"}
                          </p>
                        </div>
                        {r.intake_at && r.attended_at && (
                          <span
                            className="inline-flex items-center gap-1 rounded-full bg-primary/15 text-primary-foreground px-2.5 py-0.5 text-xs font-semibold tabular-nums"
                            title={`Ingreso ${formatTime(r.intake_at)} · Fin ${formatTime(r.attended_at)}`}
                          >
                            <Timer className="size-3" />
                            {formatDuration(
                              (new Date(r.attended_at).getTime() -
                                new Date(r.intake_at).getTime()) /
                                1000,
                            )}
                          </span>
                        )}
                        <StatusBadge status={r.status} />

                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )
        ) : cancelled.length === 0 ? (
          <p className="text-sm text-muted-foreground">No hay turnos cancelados.</p>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">
                {selected.size > 0
                  ? `${selected.size} seleccionado(s)`
                  : "Seleccioná turnos cancelados de prueba para eliminarlos."}
              </p>
              <button
                onClick={handleDeleteSelected}
                disabled={selected.size === 0 || deleteMut.isPending}
                className="inline-flex items-center gap-1.5 text-xs rounded-full bg-busy/30 text-busy-foreground px-3.5 py-1.5 hover:brightness-95 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Trash2 className="size-3.5" /> Eliminar seleccionados
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="w-8 py-2 pr-3"></th>
                    <th className="text-left py-2 pr-3">Fecha</th>
                    <th className="text-left py-2 pr-3">Hora</th>
                    <th className="text-left py-2 pr-3">Paciente</th>
                    <th className="text-left py-2 pr-3">Email</th>
                    <th className="text-left py-2 pr-3">Estudio</th>
                    <th className="text-left py-2 pr-3">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {cancelled.map((r) => (
                    <tr
                      key={r.id}
                      className={[
                        "border-t border-border",
                        selected.has(r.id) ? "bg-busy/10" : "",
                      ].join(" ")}
                    >
                      <td className="py-2 pr-3">
                        <input
                          type="checkbox"
                          checked={selected.has(r.id)}
                          onChange={() => toggleSelect(r.id)}
                          aria-label={`Seleccionar turno cancelado de ${r.patient_name}`}
                          className="size-4 cursor-pointer accent-busy-foreground"
                        />
                      </td>
                      <td className="py-2 pr-3">{formatDateLabel(r.date)}</td>
                      <td className="py-2 pr-3">{r.slot_time.slice(0, 5)}</td>
                      <td className="py-2 pr-3">{r.patient_name}</td>
                      <td className="py-2 pr-3">{r.patient_email}</td>
                      <td className="py-2 pr-3">{r.study?.name ?? "—"}</td>
                      <td className="py-2 pr-3"><StatusBadge status={r.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

// ---------- ESTUDIOS ----------
// ---------- PACIENTES: Historial Ecográfico ----------

type PatientResult = {
  key: string;
  name: string;
  phone: string;
  email: string;
  lastDate: string;
  lastStudy: string;
  lastSlot: string;
  order_number: number | null;
};

type HistoryEntry = {
  id: string;
  patient_phone?: string;
  patient_name?: string;
  study_name: string;
  study_date: string;
  diagnosis: string;
  observations: string;
  report_data?: unknown | null;
  report_file_id?: string | null;
  created_at: string;
};

function PatientsPanel({
  onNewReport,
}: {
  onNewReport: (p: PatientResult) => void;
}) {
  const searchFn = useServerFn(adminSearchPatients);
  const [term, setTerm] = useState("");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<PatientResult | null>(null);

  const searchQ = useQuery({
    queryKey: ["admin-patient-search", query],
    queryFn: () => searchFn({ data: { query } }),
    enabled: query.trim().length >= 1,
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setQuery(term.trim());
    setSelected(null);
  };

  return (
    <div className="space-y-5">
      <Card>
        <div className="flex items-center gap-2 mb-4">
          <Users className="size-5 text-primary-foreground" />
          <h2 className="text-lg font-semibold">Pacientes</h2>
        </div>
        <form onSubmit={submit} className="flex gap-2">
          <input
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="Buscar por nombre o teléfono…"
            className="flex-1 rounded-full border border-border px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-4 py-2 text-sm"
          >
            <Search className="size-4" /> Buscar
          </button>
        </form>

        {query.trim().length >= 1 && (
          <div className="mt-4">
            {searchQ.isLoading ? (
              <p className="text-sm text-muted-foreground">Buscando…</p>
            ) : (searchQ.data?.patients ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">No se encontraron pacientes.</p>
            ) : (
              <ul className="divide-y divide-border">
                {(searchQ.data?.patients ?? []).map((p) => (
                  <li key={p.key}>
                    <button
                      onClick={() => setSelected(p)}
                      className={[
                        "w-full text-left py-2.5 px-2 rounded-lg transition flex items-center justify-between gap-3",
                        selected?.key === p.key ? "bg-mint/40" : "hover:bg-muted",
                      ].join(" ")}
                    >
                      <span>
                        <span className="font-medium text-sm">
                          {p.name || "—"}
                          {p.order_number ? (
                            <span className="ml-2 rounded-full bg-mint/50 px-2 py-0.5 text-[11px] font-semibold text-foreground">
                              N° orden {p.order_number}
                            </span>
                          ) : null}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {p.phone || "Sin teléfono"} · último: {p.lastStudy || "—"} ({formatDateLabel(p.lastDate)})
                        </span>
                      </span>
                      <ChevronDown className="size-4 text-muted-foreground -rotate-90" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Card>

      {selected && <PatientHistory patient={selected} onNewReport={onNewReport} />}
    </div>
  );
}

function PatientHistory({
  patient,
  onNewReport,
}: {
  patient: PatientResult;
  onNewReport: (p: PatientResult) => void;
}) {
  const qc = useQueryClient();
  const listFn = useServerFn(adminListPatientHistory);
  const addFn = useServerFn(adminAddPatientHistory);
  const delFn = useServerFn(adminDeletePatientHistory);
  const studiesFn = useServerFn(adminListStudies);
  const [open, setOpen] = useState(true);
  const [adding, setAdding] = useState(false);

  const today = (() => {
    const n = new Date();
    return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
  })();
  const [form, setForm] = useState({ study_id: "", study_date: today, diagnosis: "", observations: "" });

  const historyKey = ["admin-patient-history", patient.key];
  const histQ = useQuery({
    queryKey: historyKey,
    queryFn: () => listFn({ data: { phone: patient.phone } }),
  });
  const studiesQ = useQuery({ queryKey: ["admin-studies"], queryFn: () => studiesFn() });

  const addMut = useMutation({
    mutationFn: () =>
      addFn({
        data: {
          patient_phone: patient.phone,
          patient_name: patient.name,
          study_id: form.study_id,
          study_date: form.study_date,
          diagnosis: form.diagnosis,
          observations: form.observations,
        },
      }),
    onSuccess: () => {
      toast.success("Entrada agregada al historial");
      setAdding(false);
      setForm({ study_id: "", study_date: today, diagnosis: "", observations: "" });
      qc.invalidateQueries({ queryKey: historyKey });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const delMut = useMutation({
    mutationFn: (id: string) => delFn({ data: { id } }),
    onSuccess: () => {
      toast.success("Entrada eliminada");
      qc.invalidateQueries({ queryKey: historyKey });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const publishHistoryFn = useServerFn(adminPublishHistoryReport);
  const [busyEntry, setBusyEntry] = useState<string | null>(null);

  const handleDownloadHistory = async (entry: HistoryEntry, snapshot: ReportSnapshot) => {
    setBusyEntry(`download:${entry.id}`);
    try {
      const res = await downloadReportPdf(snapshot);
      toast.success("PDF descargado.", { description: res.fileName });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo generar el PDF.");
    } finally {
      setBusyEntry(null);
    }
  };

  const handlePublishHistory = async (entry: HistoryEntry, snapshot: ReportSnapshot) => {
    setBusyEntry(`publish:${entry.id}`);
    try {
      const pdf = await generateReportPdf(snapshot);
      const res = await publishHistoryFn({
        data: {
          id: entry.id,
          file_name: pdf.fileName,
          data_base64: pdf.base64,
        },
      });
      const phoneForWa = snapshot.patient?.phone || entry.patient_phone || patient.phone;
      const waUrl =
        phoneForWa.replace(/\D/g, "").length >= 6
          ? reportReadyWhatsAppUrl({
              phone: phoneForWa,
              name: entry.patient_name || patient.name,
              studyName: entry.study_name,
              orderNumber: res.order_number,
            })
          : null;
      toast.success("Informe publicado en Mis informes.", {
        description: `Código de acceso del paciente: N° ${res.order_number}.${
          res.email_sent ? " También enviamos el aviso por email." : ""
        }`,
        action: waUrl
          ? {
              label: "Avisar por WhatsApp",
              onClick: () => window.open(waUrl, "_blank", "noopener,noreferrer"),
            }
          : undefined,
      });
      qc.invalidateQueries({ queryKey: historyKey });
      qc.invalidateQueries({ queryKey: ["patient-files"] });
      qc.invalidateQueries({ queryKey: ["reception-reservations"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo publicar el informe.");
    } finally {
      setBusyEntry(null);
    }
  };

  const entries = (histQ.data?.entries ?? []) as HistoryEntry[];
  const lastAttention = histQ.data?.lastAttention ?? null;
  const lastEntry = entries[0] ?? null;

  return (
    <Card>
      <div className="flex items-start justify-between gap-3 mb-1">
        <div>
          <h3 className="text-lg font-semibold">{patient.name || "Paciente"}</h3>
          <p className="text-xs text-muted-foreground">
            {patient.phone || "Sin teléfono"}
            {patient.order_number ? ` · N° de orden ${patient.order_number}` : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNewReport(patient)}
          className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-3.5 py-2 text-xs font-medium shadow-soft hover:brightness-105 transition"
        >
          <FilePlus2 className="size-3.5" /> Nuevo informe
        </button>
      </div>

      {/* Summary */}
      <div className="grid gap-3 sm:grid-cols-3 mt-3">
        <div className="rounded-xl bg-muted/50 p-3">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground flex items-center gap-1">
            <Activity className="size-3" /> Última atención
          </p>
          <p className="text-sm font-medium mt-0.5">
            {lastAttention ? formatDateLabel(lastAttention.date) : "—"}
          </p>
        </div>
        <div className="rounded-xl bg-muted/50 p-3">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground flex items-center gap-1">
            <FileText className="size-3" /> Último estudio
          </p>
          <p className="text-sm font-medium mt-0.5">
            {lastEntry?.study_name ?? lastAttention?.study ?? "—"}
          </p>
        </div>
        <div className="rounded-xl bg-muted/50 p-3">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground flex items-center gap-1">
            <Stethoscope className="size-3" /> Último diagnóstico
          </p>
          <p className="text-sm font-medium mt-0.5 line-clamp-2">
            {lastEntry?.diagnosis || "—"}
          </p>
        </div>
      </div>

      {/* Collapsible history */}
      <div className="mt-4 border-t border-border pt-3">
        <button
          onClick={() => setOpen((v) => !v)}
          className="flex w-full items-center justify-between text-sm font-medium"
        >
          <span className="flex items-center gap-1.5">
            <FileText className="size-4 text-primary-foreground" /> Historial Ecográfico ({entries.length})
          </span>
          <ChevronDown className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} />
        </button>

        {open && (
          <div className="mt-3 space-y-3">
            <div className="flex justify-end">
              <button
                onClick={() => setAdding((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-3 py-1.5 text-xs"
              >
                {adding ? <X className="size-3.5" /> : <Plus className="size-3.5" />}
                {adding ? "Cancelar" : "Nueva entrada"}
              </button>
            </div>

            {adding && (
              <div className="rounded-xl border border-border p-3 space-y-2.5 bg-white">
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <label className="text-xs">
                    <span className="block mb-1 text-muted-foreground">Tipo de estudio</span>
                    <select
                      value={form.study_id}
                      onChange={(e) => setForm((f) => ({ ...f, study_id: e.target.value }))}
                      className="w-full rounded-md border border-input px-2.5 py-1.5 text-sm bg-white"
                    >
                      <option value="">Seleccionar…</option>
                      {(studiesQ.data?.studies ?? []).map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs">
                    <span className="block mb-1 text-muted-foreground">Fecha del estudio</span>
                    <input
                      type="date"
                      value={form.study_date}
                      onChange={(e) => setForm((f) => ({ ...f, study_date: e.target.value }))}
                      className="w-full rounded-md border border-input px-2.5 py-1.5 text-sm"
                    />
                  </label>
                </div>
                <label className="text-xs block">
                  <span className="block mb-1 text-muted-foreground">Diagnóstico / conclusión</span>
                  <textarea
                    value={form.diagnosis}
                    onChange={(e) => setForm((f) => ({ ...f, diagnosis: e.target.value }))}
                    rows={2}
                    className="w-full rounded-md border border-input px-2.5 py-1.5 text-sm"
                  />
                </label>
                <label className="text-xs block">
                  <span className="block mb-1 text-muted-foreground">Observaciones (opcional)</span>
                  <textarea
                    value={form.observations}
                    onChange={(e) => setForm((f) => ({ ...f, observations: e.target.value }))}
                    rows={2}
                    className="w-full rounded-md border border-input px-2.5 py-1.5 text-sm"
                  />
                </label>
                <div className="flex justify-end">
                  <button
                    onClick={() => {
                      if (!form.study_id) return toast.error("Seleccioná un tipo de estudio.");
                      if (!form.study_date) return toast.error("Indicá la fecha del estudio.");
                      addMut.mutate();
                    }}
                    disabled={addMut.isPending}
                    className="inline-flex items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-3 py-1.5 text-xs disabled:opacity-50"
                  >
                    <Save className="size-3.5" /> Guardar
                  </button>
                </div>
              </div>
            )}

            {histQ.isLoading ? (
              <p className="text-sm text-muted-foreground">Cargando…</p>
            ) : entries.length === 0 ? (
              <p className="text-sm text-muted-foreground">Sin entradas en el historial.</p>
            ) : (
              <ol className="space-y-2.5">
                {entries.map((e) => {
                  const snapshot = isReportSnapshot(e.report_data) ? e.report_data : null;
                  const isDownloading = busyEntry === `download:${e.id}`;
                  const isPublishing = busyEntry === `publish:${e.id}`;
                  return (
                    <li key={e.id} className="rounded-xl border border-border p-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-medium">{e.study_name}</span>
                            <span className="text-xs text-muted-foreground">
                              {formatDateLabel(e.study_date)}
                            </span>
                            {snapshot && e.report_file_id && (
                              <span className="rounded-full bg-mint/50 px-2 py-0.5 text-[10px] font-medium text-foreground">
                                Publicado en Mis informes
                              </span>
                            )}
                          </div>
                          {e.diagnosis && (
                            <p className="text-sm mt-1">
                              <span className="text-muted-foreground">Diagnóstico: </span>
                              {e.diagnosis}
                            </p>
                          )}
                          {e.observations && (
                            <p className="text-sm mt-0.5">
                              <span className="text-muted-foreground">Observaciones: </span>
                              {e.observations}
                            </p>
                          )}
                          {snapshot && (
                            <div className="mt-2.5 flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleDownloadHistory(e, snapshot)}
                                disabled={busyEntry !== null}
                                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-3 py-1.5 text-xs font-medium hover:bg-muted disabled:opacity-50"
                              >
                                <Download className="size-3.5" />{" "}
                                {isDownloading ? "Generando PDF…" : "Descargar PDF"}
                              </button>
                              {!e.report_file_id ? (
                                <button
                                  type="button"
                                  onClick={() => handlePublishHistory(e, snapshot)}
                                  disabled={busyEntry !== null}
                                  className="inline-flex items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-3 py-1.5 text-xs font-medium shadow-soft hover:brightness-105 disabled:opacity-50"
                                >
                                  <Send className="size-3.5" />{" "}
                                  {isPublishing ? "Publicando…" : "Publicar en Mis informes"}
                                </button>
                              ) : null}
                            </div>
                          )}
                        </div>
                        <button
                          onClick={() => {
                            if (window.confirm("¿Eliminar esta entrada del historial?")) delMut.mutate(e.id);
                          }}
                          title="Eliminar entrada"
                          className="shrink-0 text-busy-foreground/70 hover:text-busy-foreground"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        )}
      </div>

      <div className="mt-4">
        <PatientFilesPanel
          variant="admin"
          phone={patient.phone}
          patientName={patient.name}
        />
      </div>
    </Card>
  );
}

type StudyRow = {
  id: string;
  name: string;
  preparation: string;
  active: boolean;
  sort_order: number;
  enabled_days: number[];
};

const STUDY_DAYS: [number, string][] = [
  [3, "Miércoles"],
  [5, "Viernes"],
  [6, "Sábado"],
];

function StudiesPanel() {
  const qc = useQueryClient();
  const listFn = useServerFn(adminListStudies);
  const upsertFn = useServerFn(adminUpsertStudy);
  const deleteFn = useServerFn(adminDeleteStudy);
  const q = useQuery({ queryKey: ["admin-studies"], queryFn: () => listFn() });
  const [editing, setEditing] = useState<Partial<StudyRow> | null>(null);

  const saveMut = useMutation({
    mutationFn: (data: Partial<StudyRow>) =>
      upsertFn({
        data: {
          id: data.id,
          name: data.name ?? "",
          preparation: data.preparation ?? "",
          active: data.active ?? true,
          sort_order: data.sort_order ?? 0,
          enabled_days:
            data.enabled_days && data.enabled_days.length > 0
              ? data.enabled_days
              : [3, 5, 6],
        },
      }),
    onSuccess: () => {
      toast.success("Estudio guardado");
      setEditing(null);
      qc.invalidateQueries({ queryKey: ["admin-studies"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const delMut = useMutation({
    mutationFn: (id: string) => deleteFn({ data: { id } }),
    onSuccess: () => {
      toast.success("Estudio eliminado");
      qc.invalidateQueries({ queryKey: ["admin-studies"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold">Tipos de estudio</h2>
        <button
          onClick={() => setEditing({ name: "", preparation: "", active: true, sort_order: (q.data?.studies.length ?? 0) + 1, enabled_days: [3, 5, 6] })}
          className="inline-flex items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-3 py-1.5 text-sm"
        >
          <Plus className="size-4" /> Nuevo
        </button>
      </div>

      {editing && (
        <div className="rounded-xl border border-border p-4 mb-4 bg-muted/40 space-y-3">
          <input
            type="text"
            placeholder="Nombre del estudio"
            value={editing.name ?? ""}
            onChange={(e) => setEditing({ ...editing, name: e.target.value })}
            className="w-full bg-white rounded-lg border border-border px-3 py-2 text-sm"
          />
          <textarea
            placeholder="Preparación requerida"
            value={editing.preparation ?? ""}
            onChange={(e) => setEditing({ ...editing, preparation: e.target.value })}
            rows={2}
            className="w-full bg-white rounded-lg border border-border px-3 py-2 text-sm"
          />
          <div>
            <p className="text-xs font-medium text-foreground mb-1.5">Días habilitados</p>
            <div className="flex flex-wrap gap-3 text-sm">
              {STUDY_DAYS.map(([day, label]) => {
                const days = editing.enabled_days ?? [3, 5, 6];
                const checked = days.includes(day);
                return (
                  <label key={day} className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          enabled_days: e.target.checked
                            ? [...days, day].sort((a, b) => a - b)
                            : days.filter((x) => x !== day),
                        })
                      }
                    />
                    {label}
                  </label>
                );
              })}
            </div>
          </div>
          <div className="flex items-center gap-4 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={editing.active ?? true}
                onChange={(e) => setEditing({ ...editing, active: e.target.checked })}
              />
              Activo
            </label>
            <label className="flex items-center gap-2">
              Orden
              <input
                type="number"
                value={editing.sort_order ?? 0}
                onChange={(e) => setEditing({ ...editing, sort_order: Number(e.target.value) })}
                className="w-20 bg-white rounded-lg border border-border px-2 py-1"
              />
            </label>
            <div className="ml-auto flex gap-2">
              <button
                onClick={() => setEditing(null)}
                className="rounded-full bg-muted px-3 py-1.5 text-sm inline-flex items-center gap-1"
              >
                <X className="size-4" /> Cancelar
              </button>
              <button
                onClick={() => saveMut.mutate(editing)}
                disabled={saveMut.isPending || !editing.name?.trim()}
                className="rounded-full bg-primary text-primary-foreground px-3 py-1.5 text-sm inline-flex items-center gap-1 disabled:opacity-50"
              >
                <Save className="size-4" /> Guardar
              </button>
            </div>
          </div>
        </div>
      )}

      {q.isLoading ? (
        <p className="text-sm text-muted-foreground">Cargando…</p>
      ) : (
        <div className="space-y-2">
          {q.data?.studies.map((s) => (
            <div key={s.id} className="flex items-start gap-3 rounded-xl border border-border p-3">
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <p className="font-medium">{s.name}</p>
                  {!s.active && (
                    <span className="text-[10px] uppercase rounded-full bg-busy/30 text-busy-foreground px-2 py-0.5">Inactivo</span>
                  )}
                </div>
                {s.preparation && (
                  <p className="text-xs text-muted-foreground mt-0.5">{s.preparation}</p>
                )}
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {STUDY_DAYS.map(([day, label]) => {
                    const on = (s.enabled_days ?? [3, 5, 6]).includes(day);
                    return (
                      <span
                        key={day}
                        className={[
                          "text-[10px] rounded-full px-2 py-0.5",
                          on
                            ? "bg-mint/50 text-foreground"
                            : "bg-muted text-muted-foreground/60 line-through",
                        ].join(" ")}
                      >
                        {label}
                      </span>
                    );
                  })}
                </div>
              </div>
              <button
                onClick={() => setEditing(s)}
                className="rounded-full bg-muted px-3 py-1 text-xs inline-flex items-center gap-1"
              >
                <Edit2 className="size-3" /> Editar
              </button>
              <button
                onClick={() => {
                  if (confirm(`¿Eliminar "${s.name}"?`)) delMut.mutate(s.id);
                }}
                className="rounded-full bg-busy/30 text-busy-foreground px-3 py-1 text-xs inline-flex items-center gap-1"
              >
                <Trash2 className="size-3" /> Borrar
              </button>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

// ---------- HORARIOS ----------
function SchedulePanel() {
  const qc = useQueryClient();
  const listFn = useServerFn(adminListSchedule);
  const upsertFn = useServerFn(adminUpsertSchedule);
  const q = useQuery({ queryKey: ["admin-schedule"], queryFn: () => listFn() });

  const upsertMut = useMutation({
    mutationFn: (data: { weekday: number; start_time: string; end_time: string; interval_minutes: number; active: boolean }) =>
      upsertFn({ data }),
    onSuccess: () => {
      toast.success("Horario actualizado");
      qc.invalidateQueries({ queryKey: ["admin-schedule"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Card>
      <h2 className="text-lg font-semibold mb-1">Horarios por día</h2>
      <p className="text-xs text-muted-foreground mb-4">
        Configurá inicio, fin e intervalo (minutos) de cada día. Desactivá los que no atendés.
      </p>
      <div className="space-y-2">
        {DAY_NAMES.map((name, weekday) => {
          const existing = q.data?.schedule.find((s) => s.weekday === weekday);
          return (
            <DayRow
              key={weekday}
              weekday={weekday}
              name={name}
              initial={
                existing
                  ? {
                      start_time: existing.start_time.slice(0, 5),
                      end_time: existing.end_time.slice(0, 5),
                      interval_minutes: existing.interval_minutes,
                      active: existing.active,
                    }
                  : { start_time: "10:00", end_time: "13:00", interval_minutes: 20, active: false }
              }
              onSave={(d) => upsertMut.mutate({ weekday, ...d })}
            />
          );
        })}
      </div>
    </Card>
  );
}

function DayRow({
  weekday: _weekday,
  name,
  initial,
  onSave,
}: {
  weekday: number;
  name: string;
  initial: { start_time: string; end_time: string; interval_minutes: number; active: boolean };
  onSave: (d: { start_time: string; end_time: string; interval_minutes: number; active: boolean }) => void;
}) {
  const [val, setVal] = useState(initial);
  const dirty = JSON.stringify(val) !== JSON.stringify(initial);
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border p-3">
      <label className="flex items-center gap-2 w-28">
        <input
          type="checkbox"
          checked={val.active}
          onChange={(e) => setVal({ ...val, active: e.target.checked })}
        />
        <span className="font-medium text-sm">{name}</span>
      </label>
      <label className="text-xs flex items-center gap-1">
        Inicio
        <input
          type="time"
          value={val.start_time}
          onChange={(e) => setVal({ ...val, start_time: e.target.value })}
          className="bg-white rounded-lg border border-border px-2 py-1"
        />
      </label>
      <label className="text-xs flex items-center gap-1">
        Fin
        <input
          type="time"
          value={val.end_time}
          onChange={(e) => setVal({ ...val, end_time: e.target.value })}
          className="bg-white rounded-lg border border-border px-2 py-1"
        />
      </label>
      <label className="text-xs flex items-center gap-1">
        Cada (min)
        <input
          type="number"
          min={5}
          max={180}
          value={val.interval_minutes}
          onChange={(e) => setVal({ ...val, interval_minutes: Number(e.target.value) })}
          className="w-20 bg-white rounded-lg border border-border px-2 py-1"
        />
      </label>
      <button
        disabled={!dirty}
        onClick={() => onSave(val)}
        className="ml-auto rounded-full bg-primary text-primary-foreground px-3 py-1.5 text-xs inline-flex items-center gap-1 disabled:opacity-40"
      >
        <Save className="size-3" /> Guardar
      </button>
    </div>
  );
}

// ---------- FECHAS BLOQUEADAS ----------
function BlockedDatesPanel() {
  const qc = useQueryClient();
  const listFn = useServerFn(adminListBlockedDates);
  const addFn = useServerFn(adminAddBlockedDate);
  const removeFn = useServerFn(adminRemoveBlockedDate);
  const q = useQuery({ queryKey: ["admin-blocked"], queryFn: () => listFn() });
  const [date, setDate] = useState("");
  const [reason, setReason] = useState("");

  const addMut = useMutation({
    mutationFn: () => addFn({ data: { date, reason } }),
    onSuccess: () => {
      toast.success("Fecha bloqueada");
      setDate("");
      setReason("");
      qc.invalidateQueries({ queryKey: ["admin-blocked"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const delMut = useMutation({
    mutationFn: (id: string) => removeFn({ data: { id } }),
    onSuccess: () => {
      toast.success("Fecha liberada");
      qc.invalidateQueries({ queryKey: ["admin-blocked"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Card>
      <h2 className="text-lg font-semibold mb-1">Fechas bloqueadas</h2>
      <p className="text-xs text-muted-foreground mb-4">Días en los que no querés tomar turnos (feriados, viajes, etc).</p>

      <div className="flex flex-wrap items-end gap-2 mb-4">
        <label className="text-xs">
          Fecha
          <input
            type="date"
            value={date}
            min={new Date().toISOString().slice(0, 10)}
            onChange={(e) => setDate(e.target.value)}
            className="block bg-white rounded-lg border border-border px-2 py-1.5 text-sm"
          />
        </label>
        <label className="text-xs flex-1 min-w-48">
          Motivo (opcional)
          <input
            type="text"
            value={reason}
            maxLength={200}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Feriado, viaje, etc."
            className="block w-full bg-white rounded-lg border border-border px-2 py-1.5 text-sm"
          />
        </label>
        <button
          onClick={() => addMut.mutate()}
          disabled={!date || addMut.isPending}
          className="rounded-full bg-primary text-primary-foreground px-4 py-2 text-sm inline-flex items-center gap-1 disabled:opacity-50"
        >
          <Plus className="size-4" /> Bloquear
        </button>
      </div>

      {q.isLoading ? (
        <p className="text-sm text-muted-foreground">Cargando…</p>
      ) : (q.data?.dates ?? []).length === 0 ? (
        <p className="text-sm text-muted-foreground">No hay fechas bloqueadas.</p>
      ) : (
        <div className="space-y-2">
          {q.data!.dates.map((d) => (
            <div key={d.id} className="flex items-center gap-3 rounded-xl border border-border p-3">
              <CalendarCheck className="size-4 text-busy-foreground" />
              <div className="flex-1">
                <p className="text-sm font-medium">{d.date}</p>
                {d.reason && <p className="text-xs text-muted-foreground">{d.reason}</p>}
              </div>
              <button
                onClick={() => delMut.mutate(d.id)}
                className="rounded-full bg-busy/30 text-busy-foreground px-3 py-1 text-xs inline-flex items-center gap-1"
              >
                <Trash2 className="size-3" /> Quitar
              </button>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

// ---------- AJUSTES ----------
function SettingsPanel() {
  const qc = useQueryClient();
  const getFn = useServerFn(adminGetWhatsappNumber);
  const setFn = useServerFn(adminSetWhatsappNumber);
  const q = useQuery({ queryKey: ["admin-whatsapp-number"], queryFn: () => getFn() });
  const [value, setValue] = useState<string | null>(null);

  const current = q.data?.number ?? "";
  const editing = value !== null ? value : current;

  const saveMut = useMutation({
    mutationFn: (number: string) => setFn({ data: { number } }),
    onSuccess: () => {
      toast.success("Número guardado.");
      setValue(null);
      qc.invalidateQueries({ queryKey: ["admin-whatsapp-number"] });
      qc.invalidateQueries({ queryKey: ["public-config"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-5">
      <Card>
        <h2 className="text-lg font-semibold mb-1">Ajustes</h2>
        <p className="text-sm text-muted-foreground mb-4">
          Número de WhatsApp usado para que los pacientes confirmen su turno.
        </p>

        <label className="block text-sm font-medium mb-2">
          Número de WhatsApp para confirmaciones
        </label>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            inputMode="numeric"
            placeholder="Ej: 5493876566465 (sin +, sin espacios)"
            value={editing}
            onChange={(e) => setValue(e.target.value.replace(/[^0-9]/g, ""))}
            className="flex-1 rounded-xl border border-border bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
          />
          <button
            type="button"
            disabled={saveMut.isPending || editing === current || editing.length < 8}
            onClick={() => saveMut.mutate(editing)}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary text-primary-foreground px-4 py-2 text-sm font-medium disabled:opacity-50"
          >
            <Save className="size-4" />
            {saveMut.isPending ? "Guardando…" : "Guardar"}
          </button>
        </div>

        <p className="text-xs text-muted-foreground mt-3">
          Formato internacional sin signos. Ejemplo Argentina: <code>54</code> + 9 + código de área + número.
        </p>

        {!current && (
          <div className="mt-4 rounded-xl border border-busy/40 bg-busy/10 p-3 text-xs text-busy-foreground">
            No hay número configurado. El botón de WhatsApp se mantendrá oculto hasta que cargues uno.
          </div>
        )}
      </Card>

      <ReceptionPinPanel />

      <SaturdayModePanel />
    </div>
  );
}

// ---------- AJUSTES: PIN de recepción ----------
function ReceptionPinPanel() {
  const qc = useQueryClient();
  const getFn = useServerFn(adminGetReceptionPin);
  const setFn = useServerFn(adminSetReceptionPin);
  const q = useQuery({ queryKey: ["admin-reception-pin"], queryFn: () => getFn() });
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");

  const saveMut = useMutation({
    mutationFn: (value: string) => setFn({ data: { pin: value } }),
    onSuccess: () => {
      toast.success("PIN de recepción actualizado.");
      setPin("");
      setConfirmPin("");
      qc.invalidateQueries({ queryKey: ["admin-reception-pin"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const valid = /^\d{4,8}$/.test(pin) && pin === confirmPin;

  return (
    <Card>
      <h2 className="text-lg font-semibold mb-1 flex items-center gap-2">
        <KeyRound className="size-5 text-primary-foreground" /> PIN de recepción
      </h2>
      <p className="text-sm text-muted-foreground mb-4">
        Con este PIN se accede al modo recepción para ver turnos y consultar/descargar archivos de
        pacientes (solo lectura). Cambialo si lo compartiste o querés mayor seguridad.
      </p>

      {q.isLoading ? (
        <p className="text-sm text-muted-foreground">Cargando PIN actual…</p>
      ) : (
        <p className="text-sm mb-4">
          PIN actual:{" "}
          <span className="inline-flex items-center rounded-full bg-mint/50 px-3 py-1 font-mono text-sm font-semibold tracking-widest text-foreground">
            {q.data?.pin ?? "2000"}
          </span>
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs">
          <span className="block mb-1 text-muted-foreground">Nuevo PIN (4 a 8 dígitos)</span>
          <input
            type="password"
            inputMode="numeric"
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/[^0-9]/g, "").slice(0, 8))}
            placeholder="Ej: 2000"
            className="w-full rounded-xl border border-border bg-white px-3 py-2 text-sm tracking-widest focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </label>
        <label className="text-xs">
          <span className="block mb-1 text-muted-foreground">Repetir nuevo PIN</span>
          <input
            type="password"
            inputMode="numeric"
            value={confirmPin}
            onChange={(e) => setConfirmPin(e.target.value.replace(/[^0-9]/g, "").slice(0, 8))}
            placeholder="Repetí el PIN"
            className="w-full rounded-xl border border-border bg-white px-3 py-2 text-sm tracking-widest focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </label>
      </div>
      {pin && confirmPin && pin !== confirmPin && (
        <p className="mt-2 text-xs text-destructive">Los PIN no coinciden.</p>
      )}
      <button
        type="button"
        onClick={() => saveMut.mutate(pin)}
        disabled={!valid || saveMut.isPending}
        className="mt-4 inline-flex items-center justify-center gap-2 rounded-xl bg-primary text-primary-foreground px-4 py-2 text-sm font-medium disabled:opacity-50"
      >
        <Save className="size-4" />
        {saveMut.isPending ? "Guardando…" : "Cambiar PIN"}
      </button>
    </Card>
  );
}

// ---------- AJUSTES: modalidad de los sábados ----------
function SaturdayModePanel() {
  const qc = useQueryClient();
  const getFn = useServerFn(adminGetSaturdayMode);
  const setFn = useServerFn(adminSetSaturdayMode);
  const q = useQuery({ queryKey: ["admin-saturday-mode"], queryFn: () => getFn() });
  const current = (q.data?.mode ?? "slots") as "slots" | "walkin";

  const saveMut = useMutation({
    mutationFn: (mode: "slots" | "walkin") => setFn({ data: { mode } }),
    onSuccess: () => {
      toast.success("Modalidad de sábados actualizada.");
      qc.invalidateQueries({ queryKey: ["admin-saturday-mode"] });
      qc.invalidateQueries({ queryKey: ["public-config"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const options: [("slots" | "walkin"), string, string][] = [
    ["slots", "Turnos por horario", "Los pacientes eligen un horario disponible (como el resto de los días)."],
    ["walkin", "Atención por orden de llegada", "Sin elección de horario. Se asigna un número de lugar correlativo al confirmar."],
  ];

  return (
    <Card>
      <h2 className="text-lg font-semibold mb-1">Modalidad de atención — Sábados</h2>
      <p className="text-sm text-muted-foreground mb-4">
        Definí cómo se reservan los turnos de los sábados.
      </p>

      {q.isLoading ? (
        <p className="text-sm text-muted-foreground">Cargando…</p>
      ) : (
        <div className="space-y-2">
          {options.map(([mode, label, desc]) => {
            const selected = current === mode;
            return (
              <button
                key={mode}
                type="button"
                disabled={saveMut.isPending || selected}
                onClick={() => saveMut.mutate(mode)}
                className={[
                  "w-full text-left rounded-xl border p-4 transition",
                  selected
                    ? "border-primary bg-primary/10"
                    : "border-border bg-white hover:bg-muted",
                ].join(" ")}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={[
                      "size-4 rounded-full border-2 grid place-items-center",
                      selected ? "border-primary" : "border-muted-foreground/40",
                    ].join(" ")}
                  >
                    {selected && <span className="size-2 rounded-full bg-primary" />}
                  </span>
                  <p className="font-medium text-sm">{label}</p>
                  {selected && (
                    <span className="ml-auto text-[10px] uppercase rounded-full bg-primary/20 text-primary-foreground px-2 py-0.5">
                      Activo
                    </span>
                  )}
                </div>
                <p className="text-xs text-muted-foreground mt-1 ml-6">{desc}</p>
              </button>
            );
          })}
        </div>
      )}
    </Card>
  );
}
