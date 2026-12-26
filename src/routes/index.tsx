import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  CalendarCheck,
  Clock,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  User,
  Mail,
  Phone,
  MessageSquare,
  FileText,
  Info,
  Search,
  Check,
  UserPlus,
  KeyRound,
} from "lucide-react";

import { toast } from "sonner";
import {
  createReservation,
  getDaySlots,
  getPublicConfig,
  findPatientByPhone,
  listReceptionReservations,
  receptionSetStatus,
} from "@/lib/booking.functions";
import { verifyReceptionPin } from "@/lib/patient-portal.functions";
import { BodySelector } from "@/components/BodySelector";
import { PatientPortal } from "@/components/PatientPortal";
import { PatientFilesPanel } from "@/components/PatientFilesPanel";

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): { portal?: number } => ({
    portal: Number(search.portal) === 1 ? 1 : undefined,
  }),
  component: Index,
  head: () => ({
    meta: [
      { title: "Sanatorio Del Rosario — Reserva tu turno de ecografía" },
      {
        name: "description",
        content:
          "Reservá tu turno de ecografía online de forma rápida, simple y segura en Sanatorio Del Rosario, Belgrano 139.",
      },
      { property: "og:title", content: "Sanatorio Del Rosario — Reserva tu turno de ecografía" },
      {
        property: "og:description",
        content:
          "Reservá tu turno de ecografía online de forma rápida, simple y segura en Sanatorio Del Rosario, Belgrano 139.",
      },
      { property: "og:url", content: "https://ecosanatorio.lovable.app/" },
    ],
    links: [{ rel: "canonical", href: "https://ecosanatorio.lovable.app/" }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "MedicalBusiness",
          name: "Sanatorio Del Rosario",
          description:
            "Ecografías y reserva de turnos online en Sanatorio Del Rosario.",
          url: "https://ecosanatorio.lovable.app/",
          address: {
            "@type": "PostalAddress",
            streetAddress: "Belgrano 139",
          },
          potentialAction: {
            "@type": "ScheduleAction",
            target: "https://ecosanatorio.lovable.app/",
            name: "Reservar turno de ecografía",
          },
        }),
      },
    ],
  }),
});

const DAY_NAMES = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

function parseLocalDate(value: string): Date | null {
  if (!value) return null;
  const [y, m, d] = value.split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

function toDateString(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

const WEEKDAY_SHORT = ["Do", "Lu", "Ma", "Mi", "Ju", "Vi", "Sá"];
const MONTH_NAMES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

function MonthCalendar({
  value,
  onSelect,
  allowedWeekdays,
  blockedSet,
}: {
  value: string;
  onSelect: (date: string) => void;
  allowedWeekdays: Set<number>;
  blockedSet: Set<string>;
}) {
  const today = useMemo(() => {
    const t = new Date();
    return new Date(t.getFullYear(), t.getMonth(), t.getDate());
  }, []);
  const selected = parseLocalDate(value);
  const [viewMonth, setViewMonth] = useState(() => {
    const base = selected ?? today;
    return new Date(base.getFullYear(), base.getMonth(), 1);
  });

  const year = viewMonth.getFullYear();
  const month = viewMonth.getMonth();
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells: (Date | null)[] = [];
  for (let i = 0; i < firstWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d));

  const prevDisabled =
    year < today.getFullYear() ||
    (year === today.getFullYear() && month <= today.getMonth());

  return (
    <div className="rounded-2xl bg-white border border-border p-4 shadow-sm">
      <div className="flex items-center justify-between mb-3">
        <button
          type="button"
          disabled={prevDisabled}
          onClick={() => setViewMonth(new Date(year, month - 1, 1))}
          className="size-9 rounded-full grid place-items-center text-sky-foreground hover:bg-sky/40 disabled:opacity-30 disabled:cursor-not-allowed transition"
          aria-label="Mes anterior"
        >
          ‹
        </button>
        <p className="text-sm font-semibold text-foreground capitalize">
          {MONTH_NAMES[month]} {year}
        </p>
        <button
          type="button"
          onClick={() => setViewMonth(new Date(year, month + 1, 1))}
          className="size-9 rounded-full grid place-items-center text-sky-foreground hover:bg-sky/40 transition"
          aria-label="Mes siguiente"
        >
          ›
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 mb-1">
        {WEEKDAY_SHORT.map((w) => (
          <div key={w} className="text-center text-[11px] font-medium text-muted-foreground py-1">
            {w}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {cells.map((cell, i) => {
          if (!cell) return <div key={`e-${i}`} />;
          const ds = toDateString(cell);
          const isPast = cell < today;
          const isAllowed = allowedWeekdays.has(cell.getDay());
          const isBlocked = blockedSet.has(ds);
          const available = !isPast && isAllowed && !isBlocked;
          const isSelected = ds === value;
          const isToday = ds === toDateString(today);

          return (
            <button
              key={ds}
              type="button"
              disabled={!available}
              onClick={() => onSelect(ds)}
              className={[
                "aspect-square rounded-xl text-sm font-medium transition relative",
                isSelected
                  ? "bg-primary text-primary-foreground shadow-md ring-2 ring-primary/40"
                  : available
                    ? "bg-sky/40 text-sky-foreground hover:bg-sky/70"
                    : "text-muted-foreground/40 cursor-not-allowed",
              ].join(" ")}
            >
              {cell.getDate()}
              {isToday && !isSelected && (
                <span className="absolute bottom-1 left-1/2 -translate-x-1/2 size-1 rounded-full bg-primary" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Index() {
  const search = Route.useSearch();
  const qc = useQueryClient();
  const getConfigFn = useServerFn(getPublicConfig);
  const getSlotsFn = useServerFn(getDaySlots);
  const createReservationFn = useServerFn(createReservation);
  const findPatientFn = useServerFn(findPatientByPhone);
  const verifyPinFn = useServerFn(verifyReceptionPin);

  const openPortal = search.portal === 1;
  const [profile, setProfile] = useState<"patient" | "admin" | null>(
    openPortal ? "patient" : null,
  );
  const [adminTab, setAdminTab] = useState<"form" | "reception">("form");
  const [patientTab, setPatientTab] = useState<"turno" | "informes">(
    openPortal ? "informes" : "turno",
  );
  const [receptionPin, setReceptionPin] = useState("");
  const getReceptionFn = useServerFn(listReceptionReservations);
  const receptionQ = useQuery({
    queryKey: ["reception-reservations", receptionPin],
    queryFn: () => getReceptionFn({ data: { pin: receptionPin } }),
    enabled: profile === "admin" && adminTab === "reception" && !!receptionPin,
    refetchInterval: profile === "admin" && adminTab === "reception" ? 15000 : false,
  });
  const setStatusFn = useServerFn(receptionSetStatus);
  const setStatusMut = useMutation({
    mutationFn: (vars: { id: string; status: "present" | "cancelled" }) =>
      setStatusFn({ data: { ...vars, pin: receptionPin } }),
    onSuccess: () => receptionQ.refetch(),
    onError: (e: unknown) =>
      toast.error(e instanceof Error ? e.message : "No se pudo actualizar el estado."),
  });
  const [askingPin, setAskingPin] = useState(false);
  const [pin, setPin] = useState("");
  const [pinError, setPinError] = useState(false);
  const [checkingPin, setCheckingPin] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [studyId, setStudyId] = useState("");
  const [date, setDate] = useState("");
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [searchPhone, setSearchPhone] = useState("");
  const [searchResult, setSearchResult] = useState<
    | { found: true; patient: { name: string; email: string; phone: string; lastStudy: string; lastDate: string; lastSlot: string } }
    | { found: false }
    | null
  >(null);
  const [searching, setSearching] = useState(false);

  const handlePatientSearch = async () => {
    if (searchPhone.trim().length < 3) return;
    setSearching(true);
    setSearchResult(null);
    try {
      const res = await findPatientFn({ data: { phone: searchPhone.trim() } });
      if (res.patient) {
        setSearchResult({ found: true, patient: res.patient });
      } else {
        setSearchResult({ found: false });
      }
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSearching(false);
    }
  };
  const [confirmedData, setConfirmedData] = useState<{
    name: string;
    studyName: string;
    date: string;
    slot: string;
    phone?: string;
    preparation?: string;
    notes?: string;
    orderNumber?: number | null;
  } | null>(null);


  const configQ = useQuery({
    queryKey: ["public-config"],
    queryFn: () => getConfigFn(),
  });

  const allowedWeekdays = useMemo(
    () => new Set((configQ.data?.schedule ?? []).map((s) => s.weekday)),
    [configQ.data],
  );
  const blockedSet = useMemo(
    () => new Set(configQ.data?.blockedDates ?? []),
    [configQ.data],
  );

  const parsed = parseLocalDate(date);
  const weekday = parsed?.getDay();
  const dateIsAllowedWeekday = weekday !== undefined ? allowedWeekdays.has(weekday) : true;
  const dateIsBlocked = date ? blockedSet.has(date) : false;
  const dateValid = !!date && dateIsAllowedWeekday && !dateIsBlocked;

  const slotsQ = useQuery({
    queryKey: ["day-slots", date],
    queryFn: () => getSlotsFn({ data: { date } }),
    enabled: dateValid,
  });

  const bookedSet = useMemo(
    () => new Set(slotsQ.data?.booked ?? []),
    [slotsQ.data],
  );

  const isWalkin = !!slotsQ.data?.walkin && dateValid;

  // Studies enabled for the selected day. Before a date is picked, show all.
  const availableStudies = useMemo(() => {
    const studies = configQ.data?.studies ?? [];
    if (weekday === undefined || !date) return studies;
    return studies.filter((s) => (s.enabled_days ?? [3, 5, 6]).includes(weekday));
  }, [configQ.data, weekday, date]);

  // If the selected study is not available for the chosen day, clear it.
  const studyAvailableForDay =
    !studyId || availableStudies.some((s) => s.id === studyId);

  const selectedStudy = configQ.data?.studies.find((s) => s.id === studyId);

  const reserveMut = useMutation({
    mutationFn: () =>
      createReservationFn({
        data: {
          date,
          slot_time: isWalkin ? undefined : selectedSlot!,
          study_id: studyId,
          patient_name: name,
          patient_email: email,
          patient_phone: phone,
          notes,
        },
      }),
    onSuccess: (res) => {
      const queue = (res as { queue_number?: number | null })?.queue_number ?? null;
      const orderNumber = (res as { order_number?: number | null })?.order_number ?? null;
      toast.success("¡Turno reservado!", {
        description: queue
          ? `${date} — Lugar N°${queue}${orderNumber ? ` · N° de orden ${orderNumber}` : ""} (por orden de llegada).`
          : `${date} a las ${selectedSlot}${orderNumber ? ` · N° de orden ${orderNumber}` : ""}.`,
      });
      setConfirmedData({
        name,
        studyName: selectedStudy?.name ?? "",
        date,
        slot: queue ? `Lugar N°${queue}` : selectedSlot!,
        phone: phone || undefined,
        preparation: selectedStudy?.preparation || undefined,
        notes: notes || undefined,
        orderNumber,
      });
      setSelectedSlot(null);
      setNotes("");
      qc.invalidateQueries({ queryKey: ["day-slots", date] });
    },
    onError: (err: Error) => toast.error(err.message),
  });


  const canSubmit =
    !!name.trim() &&
    phone.replace(/[^0-9]/g, "").length >= 6 &&
    !!studyId &&
    studyAvailableForDay &&
    dateValid &&
    (isWalkin || !!selectedSlot) &&
    !reserveMut.isPending;


  const scrollToForm = () => {
    if (profile === "patient" && patientTab === "informes") {
      setPatientTab("turno");
      return;
    }
    document.getElementById("reservar")?.scrollIntoView({ behavior: "smooth" });
  };

  const allowedDayLabels = useMemo(() => {
    const days = [...allowedWeekdays].sort().map((w) => DAY_NAMES[w].toLowerCase());
    if (days.length === 0) return "";
    if (days.length === 1) return days[0];
    return days.slice(0, -1).join(", ") + " y " + days[days.length - 1];
  }, [allowedWeekdays]);

  if (askingPin) {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center px-5 py-12">
        <div className="w-full max-w-sm text-center">
          <div className="mx-auto size-12 rounded-2xl bg-primary/30 flex items-center justify-center">
            <Stethoscope className="size-6 text-primary-foreground" strokeWidth={2.2} />
          </div>
          <h1 className="mt-5 text-xl font-semibold tracking-tight text-foreground">
            Acceso administrativo
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">Ingresá el PIN para continuar.</p>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setCheckingPin(true);
              try {
                await verifyPinFn({ data: { pin } });
                setReceptionPin(pin);
                setProfile("admin");
                setAskingPin(false);
                setPin("");
                setPinError(false);
              } catch {
                setPinError(true);
              } finally {
                setCheckingPin(false);
              }
            }}
            className="mt-6 space-y-3"
          >
            <input
              type="password"
              inputMode="numeric"
              aria-label="PIN de acceso administrativo"
              autoFocus
              value={pin}
              onChange={(e) => {
                setPin(e.target.value);
                setPinError(false);
              }}
              placeholder="••••"
              className="w-full text-center tracking-[0.5em] text-lg bg-white rounded-xl border border-border px-3.5 py-3 outline-none focus:border-primary focus:ring-4 focus:ring-primary/15 transition"
            />
            {pinError && (
              <p className="text-sm text-destructive">PIN incorrecto. Intentá de nuevo.</p>
            )}
            <button
              type="submit"
              disabled={checkingPin}
              className="w-full rounded-full bg-primary text-primary-foreground px-6 py-3 text-sm font-semibold shadow-soft hover:brightness-105 transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {checkingPin ? "Verificando…" : "Ingresar"}
            </button>
            <button
              type="button"
              onClick={() => {
                setAskingPin(false);
                setPin("");
                setPinError(false);
              }}
              className="w-full text-xs text-muted-foreground hover:text-foreground transition"
            >
              Volver
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center px-5 py-12">
        <div className="w-full max-w-md text-center">
          <div className="mx-auto size-12 rounded-2xl bg-primary/30 flex items-center justify-center">
            <Stethoscope className="size-6 text-primary-foreground" strokeWidth={2.2} />
          </div>
          <h1 className="mt-5 text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
            Bienvenido al sistema de turnos 👋🏻
          </h1>
          <p className="mt-2 text-base text-muted-foreground">¿Cómo desea continuar?</p>

          <div className="mt-8 grid grid-cols-1 gap-4">
            <button
              type="button"
              onClick={() => setProfile("patient")}
              className="group rounded-2xl border border-border bg-white p-6 text-left shadow-card hover:border-primary hover:shadow-soft transition flex items-center gap-4"
            >
              <span className="text-3xl">👤</span>
              <span>
                <span className="block font-semibold text-foreground">Soy paciente</span>
                <span className="block text-sm text-muted-foreground">
                  Reservá tu turno y consultá tus informes con tu código.
                </span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAskingPin(true);
                setPin("");
                setPinError(false);
              }}
              className="group rounded-2xl border border-border bg-white p-6 text-left shadow-card hover:border-primary hover:shadow-soft transition flex items-center gap-4"
            >
              <span className="text-3xl">🏥</span>
              <span>
                <span className="block font-semibold text-foreground">Personal administrativo</span>
                <span className="block text-sm text-muted-foreground">
                  Cargá turnos, gestioná pacientes y subí informes.
                </span>
              </span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white">
      <header className="sticky top-0 z-20 bg-white/85 backdrop-blur-md border-b border-border">
        <div className="mx-auto max-w-5xl px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="size-9 rounded-xl bg-primary/30 flex items-center justify-center">
              <Stethoscope className="size-5 text-primary-foreground" strokeWidth={2.2} />
            </div>
            <div className="leading-tight">
              <p className="font-semibold text-foreground text-base">Sanatorio Del Rosario</p>
              <p className="text-[11px] text-muted-foreground">
                Centro de Ecografía - Alderete Agustin
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={scrollToForm}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-4 py-2 text-sm font-medium shadow-soft hover:brightness-105 transition"
            >
              <CalendarCheck className="size-4" />
              Reservar turno
            </button>
            <Link
              to="/login"
              className="text-xs text-muted-foreground hover:text-foreground transition px-2 py-1 rounded-md"
              aria-label="Acceso administrativo"
            >
              Iniciar sesión
            </Link>
          </div>
        </div>
      </header>

      {profile === "patient" && (
        <div className="mx-auto max-w-5xl px-5 pt-6">
          <div className="inline-flex rounded-full bg-muted p-1 gap-1">
            <button
              type="button"
              onClick={() => setPatientTab("turno")}
              className={[
                "rounded-full px-4 py-2 text-sm font-medium transition",
                patientTab === "turno"
                  ? "bg-white text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              ].join(" ")}
            >
              Reservar turno
            </button>
            <button
              type="button"
              onClick={() => setPatientTab("informes")}
              className={[
                "rounded-full px-4 py-2 text-sm font-medium transition",
                patientTab === "informes"
                  ? "bg-white text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              ].join(" ")}
            >
              Mis informes
            </button>
          </div>
        </div>
      )}

      {profile === "admin" && (
        <div className="mx-auto max-w-5xl px-5 pt-6">
          <div className="inline-flex rounded-full bg-muted p-1 gap-1">
            <button
              type="button"
              onClick={() => setAdminTab("form")}
              className={[
                "rounded-full px-4 py-2 text-sm font-medium transition",
                adminTab === "form"
                  ? "bg-white text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              ].join(" ")}
            >
              Cargar turno
            </button>
            <button
              type="button"
              onClick={() => setAdminTab("reception")}
              className={[
                "rounded-full px-4 py-2 text-sm font-medium transition",
                adminTab === "reception"
                  ? "bg-white text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              ].join(" ")}
            >
              Pacientes
            </button>
          </div>
        </div>
      )}

      {profile === "admin" && adminTab === "reception" && (
        <ReceptionList
          reservations={receptionQ.data?.reservations ?? []}
          loading={receptionQ.isLoading}
          onRefresh={() => receptionQ.refetch()}
          onSetStatus={(id, status) => setStatusMut.mutate({ id, status })}
          pendingId={setStatusMut.isPending ? setStatusMut.variables?.id : undefined}
          pin={receptionPin}
        />
      )}

      {profile === "patient" && patientTab === "informes" && (
        <PatientPortal
          onGoToBooking={() => setPatientTab("turno")}
          initialPhone={phone}
          initialCode={confirmedData?.orderNumber ? String(confirmedData.orderNumber) : ""}
        />
      )}

      {(profile !== "admin" || adminTab === "form") &&
        (profile !== "patient" || patientTab === "turno") && (
        <>
      <section className="mx-auto max-w-5xl px-5 pt-10 pb-8 sm:pt-16 sm:pb-12">

        <div className="text-center max-w-2xl mx-auto">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-foreground">
            <Sparkles className="size-3.5" />
            Turnos online
          </span>
          <h1 className="mt-5 text-3xl sm:text-5xl font-semibold tracking-tight text-foreground">
            Reservá tu ecografía
            <span className="block text-primary-foreground/80">
              <span className="bg-mint/50 px-2 rounded-lg">simple y rápido</span>
            </span>
          </h1>
          <p className="mt-5 text-base sm:text-lg text-muted-foreground leading-relaxed">
            Elegí el día y horario que te quede mejor. Confirmación inmediata,
            atención cálida y profesional.
          </p>
          <div className="mt-7 flex flex-col sm:flex-row gap-3 justify-center">
            <button
              onClick={scrollToForm}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-primary text-primary-foreground px-6 py-3.5 text-base font-medium shadow-soft hover:brightness-105 transition"
            >
              <CalendarCheck className="size-5" />
              Reservar turno
            </button>
            <a
              href="#info"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-sky/40 text-sky-foreground px-6 py-3.5 text-base font-medium hover:bg-sky/60 transition"
            >
              Cómo funciona
            </a>
          </div>
        </div>

        <div id="info" className="mt-12 grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[
            { icon: ShieldCheck, title: "Seguro y privado", desc: "Tus datos están protegidos en todo momento.", tint: "bg-mint/40" },
            { icon: Clock, title: "Confirmación al instante", desc: "Tu turno en cuestión de segundos", tint: "bg-sky/40" },
            { icon: Sparkles, title: "Atención cálida", desc: "Atención profesional y personalizada ", tint: "bg-lime-soft/60" },
          ].map(({ icon: Icon, title, desc, tint }) => (
            <div key={title} className="rounded-2xl bg-white border border-border p-5 shadow-card">
              <div className={`size-10 rounded-xl ${tint} flex items-center justify-center mb-3`}>
                <Icon className="size-5 text-foreground/80" strokeWidth={2} />
              </div>
              <p className="font-medium text-foreground">{title}</p>
              <p className="text-sm text-muted-foreground mt-1">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="reservar" className="mx-auto max-w-3xl px-5 pb-20">
        <div className="rounded-3xl bg-white border border-border shadow-soft p-6 sm:p-8">
          <div className="flex items-center gap-2 mb-1">
            <div className="size-8 rounded-lg bg-mint/40 flex items-center justify-center">
              <CalendarCheck className="size-4 text-mint-foreground" />
            </div>
            <h2 className="text-xl sm:text-2xl font-semibold text-foreground">Reservá tu turno</h2>
          </div>
          <p className="text-sm text-muted-foreground mb-6">
            Completá los datos. Te lleva menos de un minuto.
          </p>

          <div className="space-y-5">
            <fieldset className="rounded-2xl bg-muted/60 p-5">
              <legend className="px-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Tus datos
              </legend>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-2">
                <Field label="Nombre completo" icon={User}>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={120}
                    placeholder="Ej: María González"
                    className="w-full bg-white rounded-xl border border-border px-3.5 py-2.5 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/15 transition"
                  />
                </Field>
                <Field label="Email (opcional)" icon={Mail}>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    maxLength={200}
                    placeholder="tu@email.com"
                    className="w-full bg-white rounded-xl border border-border px-3.5 py-2.5 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/15 transition"
                  />
                </Field>
                <Field label="Teléfono" icon={Phone}>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    maxLength={40}
                    placeholder="Ej: 341 555 5555"
                    className="w-full bg-white rounded-xl border border-border px-3.5 py-2.5 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/15 transition"
                  />
                </Field>
                {profile === "admin" && (
                  <div className="sm:col-span-2">
                    <Field label="🔎 Buscar paciente existente" icon={Search}>
                      <div className="flex gap-2">
                        <input
                          type="tel"
                          value={searchPhone}
                          onChange={(e) => {
                            setSearchPhone(e.target.value);
                            setSearchResult(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handlePatientSearch();
                            }
                          }}
                          maxLength={40}
                          placeholder="Teléfono del paciente"
                          className="flex-1 bg-white rounded-xl border border-border px-3.5 py-2.5 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/15 transition"
                        />
                        <button
                          type="button"
                          onClick={handlePatientSearch}
                          disabled={searching || searchPhone.trim().length < 3}
                          className="shrink-0 rounded-xl bg-primary text-primary-foreground px-4 py-2.5 text-sm font-medium shadow-soft hover:brightness-105 transition disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {searching ? "Buscando…" : "Buscar"}
                        </button>
                      </div>
                    </Field>

                    {searchResult?.found === true && (
                      <div className="mt-3 rounded-xl border border-mint bg-mint/20 p-4">
                        <ul className="space-y-1 text-sm text-foreground">
                          <li className="flex items-center gap-1.5"><Check className="size-3.5 text-mint-foreground" /> Nombre: <span className="font-medium">{searchResult.patient.name}</span></li>
                          <li className="flex items-center gap-1.5"><Check className="size-3.5 text-mint-foreground" /> Email: <span className="font-medium">{searchResult.patient.email}</span></li>
                          <li className="flex items-center gap-1.5"><Check className="size-3.5 text-mint-foreground" /> Último estudio: <span className="font-medium">{searchResult.patient.lastStudy || "—"}</span></li>
                          <li className="flex items-center gap-1.5"><Check className="size-3.5 text-mint-foreground" /> Última atención: <span className="font-medium">{searchResult.patient.lastDate} {searchResult.patient.lastSlot}</span></li>
                        </ul>
                        <button
                          type="button"
                          onClick={() => {
                            setName(searchResult.patient.name);
                            setEmail(searchResult.patient.email);
                            setPhone(searchResult.patient.phone);
                            toast.success("Datos del paciente cargados.");
                          }}
                          className="mt-3 w-full rounded-full bg-primary text-primary-foreground px-4 py-2.5 text-sm font-semibold shadow-soft hover:brightness-105 transition"
                        >
                          Usar datos existentes
                        </button>
                      </div>
                    )}

                    {searchResult?.found === false && (
                      <p className="mt-3 flex items-center gap-1.5 text-sm text-muted-foreground">
                        <UserPlus className="size-4" /> Paciente nuevo — completá los datos para continuar.
                      </p>
                    )}
                  </div>
                )}
              </div>
            </fieldset>


            <fieldset className="rounded-2xl bg-muted/60 p-5">
              <legend className="px-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Tipo de estudio
              </legend>
              <div className="mt-2 mb-4">
                <BodySelector
                  studies={availableStudies}
                  selectedStudyId={studyId}
                  onSelectStudy={setStudyId}
                />
              </div>
              <div className="mt-2">
                <Field label="¿Qué ecografía necesitás?" icon={FileText}>
                  <select
                    value={studyId}
                    onChange={(e) => setStudyId(e.target.value)}
                    className="w-full bg-white rounded-xl border border-border px-3.5 py-2.5 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/15 transition"
                  >
                    <option value="">Seleccioná un estudio…</option>
                    {availableStudies.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </Field>
                {date && !studyAvailableForDay && (
                  <p className="mt-2 text-xs text-busy-foreground">
                    El estudio seleccionado no está habilitado ese día. Elegí otro estudio u otra fecha.
                  </p>
                )}

                {selectedStudy?.preparation && (
                  <div className="mt-3 flex gap-2 rounded-xl bg-sky/30 p-3 text-sm text-foreground">
                    <Info className="size-4 mt-0.5 shrink-0" />
                    <div>
                      <p className="font-medium">Preparación</p>
                      <p className="text-muted-foreground">{selectedStudy.preparation}</p>
                    </div>
                  </div>
                )}
              </div>
              <div className="mt-4">
                <Field label="Observaciones (opcional)" icon={MessageSquare}>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    maxLength={500}
                    rows={3}
                    placeholder="Cualquier dato que quieras dejar (orden médica, síntomas, etc.)"
                    className="w-full bg-white rounded-xl border border-border px-3.5 py-2.5 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/15 transition resize-none"
                  />
                </Field>
              </div>
            </fieldset>



            <fieldset className="rounded-2xl bg-muted/60 p-5">
              <legend className="px-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Día y horario
              </legend>

              <div className="mt-2">
                <p className="text-sm font-medium text-foreground mb-2 flex items-center gap-1.5">
                  <CalendarCheck className="size-4 text-mint-foreground" />
                  {allowedDayLabels ? `Fecha (${allowedDayLabels})` : "Fecha"}
                </p>
                <MonthCalendar
                  value={date}
                  onSelect={(d) => {
                    setDate(d);
                    setSelectedSlot(null);
                  }}
                  allowedWeekdays={allowedWeekdays}
                  blockedSet={blockedSet}
                />
                {date && !dateIsAllowedWeekday && (
                  <p className="mt-2 text-xs text-busy-foreground">
                    Solo atendemos {allowedDayLabels}. Elegí otra fecha.
                  </p>
                )}
                {date && dateIsBlocked && (
                  <p className="mt-2 text-xs text-busy-foreground">
                    Esa fecha está bloqueada. Elegí otra.
                  </p>
                )}
              </div>

              <div className="mt-5">
                <p className="text-sm font-medium text-foreground mb-3">
                  {isWalkin ? "Modalidad de atención" : "Horarios disponibles"}
                </p>
                {!dateValid ? (
                  <p className="text-sm text-muted-foreground">Elegí una fecha válida para ver los horarios.</p>
                ) : isWalkin ? (
                  <div className="rounded-xl bg-sky/30 p-4 flex gap-2 text-sm text-foreground">
                    <Info className="size-4 mt-0.5 shrink-0" />
                    <div>
                      <p className="font-medium">Atención por orden de llegada</p>
                      <p className="text-muted-foreground">
                        Este día no se elige horario. Al confirmar, se te asignará un
                        número de lugar (Lugar N°1, N°2, …) según el orden de la reserva.
                      </p>
                    </div>
                  </div>
                ) : slotsQ.isLoading ? (
                  <p className="text-sm text-muted-foreground">Cargando horarios…</p>
                ) : (slotsQ.data?.slots ?? []).length === 0 ? (
                  <p className="text-sm text-muted-foreground">No hay horarios para esa fecha.</p>
                ) : (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                    {slotsQ.data!.slots.map((time) => {
                      const isBusy = bookedSet.has(time);
                      const isActive = selectedSlot === time;
                      return (
                        <button
                          key={time}
                          type="button"
                          disabled={isBusy}
                          onClick={() => setSelectedSlot(time)}
                          className={[
                            "rounded-xl px-2 py-2.5 text-sm font-medium transition border",
                            isBusy
                              ? "bg-busy/30 text-busy-foreground/70 border-transparent line-through cursor-not-allowed"
                              : isActive
                              ? "bg-sky/60 text-sky-foreground border-sky shadow-soft"
                              : "bg-mint/30 text-foreground border-mint hover:bg-mint/50",
                          ].join(" ")}
                        >
                          {time}
                        </button>
                      );
                    })}
                  </div>
                )}
                {!isWalkin && (
                  <div className="mt-4 flex flex-wrap gap-4 text-xs text-muted-foreground">
                    <Legend swatch="bg-mint/40 border border-mint" label="Disponible" />
                    <Legend swatch="bg-sky/60 border border-sky" label="Seleccionado" />
                    <Legend swatch="bg-busy/30" label="Ocupado" />
                  </div>
                )}
              </div>

            </fieldset>

            <button
              type="button"
              disabled={!canSubmit}
              onClick={() => reserveMut.mutate()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-primary text-primary-foreground px-6 py-3.5 text-base font-semibold shadow-soft hover:brightness-105 transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <CalendarCheck className="size-5" />
              {reserveMut.isPending ? "Reservando…" : "Confirmar turno"}
            </button>
            <p className="text-center text-xs text-muted-foreground">
              {email.trim() ? "Te confirmaremos el turno a tu email." : "Confirmaremos tu turno por WhatsApp."}
            </p>

            {confirmedData?.orderNumber ? (
              <div className="rounded-2xl border border-mint bg-mint/20 p-5 shadow-card mt-4">
                <p className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                  <KeyRound className="size-4" /> N° de orden: {confirmedData.orderNumber}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  Guardá este número: es tu código de acceso para ver tus informes e imágenes en la
                  sección <span className="font-medium text-foreground">"Mis informes"</span>,
                  ingresando con tu teléfono y este número.
                </p>
                {profile !== "admin" && (
                  <button
                    type="button"
                    onClick={() => setPatientTab("informes")}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-4 py-2 text-xs font-semibold shadow-soft hover:brightness-105 transition"
                  >
                    <FileText className="size-3.5" /> Ver mis informes
                  </button>
                )}
              </div>
            ) : null}

            {confirmedData && (() => {
              const targetNumber =
                profile === "admin"
                  ? confirmedData.phone
                  : configQ.data?.whatsappNumber;
              const unavailableMsg =
                profile === "admin"
                  ? "No hay teléfono del paciente cargado para enviar la confirmación."
                  : "La confirmación por WhatsApp no está disponible por el momento.";
              return (
              <div className="rounded-2xl border border-border bg-white p-5 shadow-card mt-4">
                <p className="text-sm font-medium text-foreground mb-1">
                  ¿Querés confirmar también por WhatsApp?
                </p>
                <p className="text-xs text-muted-foreground mb-4">
                  {profile === "admin"
                    ? "Se enviará el mensaje al teléfono del paciente."
                    : "Es opcional. Tu turno ya está reservado."}
                </p>
                {targetNumber ? (
                  <a
                    href={buildWhatsAppLink(targetNumber, confirmedData, profile === "admin")}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#25D366] text-white px-6 py-3 text-sm font-semibold shadow-soft hover:brightness-105 transition"
                  >
                    <svg
                      className="size-5"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421-9.345L12.153 5c-3.558 0-6.451 2.893-6.451 6.451 0 1.412.454 2.79 1.304 3.929l-.86 2.493 2.56-.845c1.074.587 2.283.896 3.507.896h.003c3.557 0 6.45-2.893 6.45-6.451 0-1.723-.671-3.345-1.89-4.556-1.22-1.21-2.842-1.89-4.554-1.89z" />
                    </svg>
                    Confirmar tu turno por WhatsApp
                  </a>
                ) : (
                  <p className="text-xs text-muted-foreground italic">
                    {unavailableMsg}
                  </p>
                )}
              </div>
              );
            })()}
          </div>
        </div>
      </section>
        </>
      )}

      <footer className="border-t border-border">

        <div className="mx-auto max-w-5xl px-5 py-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-muted-foreground">
          <p>© {new Date().getFullYear()} Sanatorio Del Rosario · Centro de Ecografía - Alderete Agustin</p>
          <p>Atención los días {allowedDayLabels || "habilitados"}</p>
        </div>
      </footer>
    </div>
  );
}

type ReceptionItem = {
  id: string;
  name: string;
  phone: string;
  orderNumber: number | null;
  study: string;
  date: string;
  slot: string;
  status: string;
};

function statusMeta(status: string): { label: string; dot: string; rowClass: string } {
  switch (status) {
    case "present":
      return {
        label: "🟢 Presente",
        dot: "bg-emerald-500",
        rowClass: "bg-emerald-50/70",
      };
    case "in_progress":
      return {
        label: "🔵 En atención",
        dot: "bg-sky-500",
        rowClass: "bg-sky-50/70",
      };
    case "attended":
      return {
        label: "✅ Atendido",
        dot: "bg-teal-500",
        rowClass: "bg-teal-100/70",
      };
    case "cancelled":
      return { label: "🔴 Cancelado", dot: "bg-red-500", rowClass: "" };
    default:
      return { label: "🟡 Ausente", dot: "bg-amber-400", rowClass: "" };
  }
}

function ReceptionList({
  reservations,
  loading,
  onRefresh,
  onSetStatus,
  pendingId,
  pin,
}: {
  reservations: ReceptionItem[];
  loading: boolean;
  onRefresh: () => void;
  onSetStatus: (id: string, status: "present" | "cancelled") => void;
  pendingId?: string;
  pin: string;
}) {
  const [filesPatient, setFilesPatient] = useState<ReceptionItem | null>(null);
  const filesPanelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (filesPatient) {
      filesPanelRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [filesPatient]);

  return (
    <section className="mx-auto max-w-5xl px-5 pt-6 pb-20">
      <div className="rounded-3xl bg-white border border-border shadow-soft p-5 sm:p-7">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-xl sm:text-2xl font-semibold text-foreground">
              Pacientes
            </h2>
            <p className="text-sm text-muted-foreground">
              Quién está presente, quién no llegó y quién canceló. Desde{" "}
              <span className="font-medium text-foreground">Archivos</span> podés consultar y
              descargar los informes en PDF o imágenes que el paciente ve en "Mis informes" (modo
              solo lectura).
            </p>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="rounded-full bg-muted px-4 py-2 text-sm font-medium text-foreground hover:brightness-95 transition"
          >
            Actualizar
          </button>
        </div>

        <div className="flex flex-wrap gap-4 mb-4 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-amber-400" /> Ausente
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-emerald-500" /> Presente
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-sky-500" /> En atención
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-teal-500" /> Atendido
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-red-500" /> Cancelado
          </span>
        </div>

        {loading ? (
          <p className="text-sm text-muted-foreground py-8 text-center">Cargando…</p>
        ) : reservations.length === 0 ? (
          <p className="text-sm text-muted-foreground py-8 text-center">
            No hay turnos para mostrar.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground border-b border-border">
                  <th className="py-2 pr-3 font-medium">N° orden</th>
                  <th className="py-2 pr-3 font-medium">Nombre</th>
                  <th className="py-2 pr-3 font-medium">Estudio</th>
                  <th className="py-2 pr-3 font-medium">Fecha y hora</th>
                  <th className="py-2 font-medium">Estado</th>
                  <th className="py-2 font-medium text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {reservations.map((r) => {
                  const meta = statusMeta(r.status);
                  return (
                    <tr
                      key={r.id}
                      className={`border-b border-border/60 ${meta.rowClass}`}
                    >
                      <td className="py-3 pr-3 whitespace-nowrap">
                        {r.orderNumber ? (
                          <span className="inline-flex items-center rounded-full bg-mint/40 px-2.5 py-1 text-xs font-semibold text-foreground">
                            #{r.orderNumber}
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="py-3 pr-3 font-medium text-foreground">
                        <span className="block">{r.name}</span>
                        {r.phone ? (
                          <span className="block text-xs font-normal text-muted-foreground">
                            {r.phone}
                          </span>
                        ) : null}
                      </td>
                      <td className="py-3 pr-3 text-muted-foreground">{r.study}</td>
                      <td className="py-3 pr-3 text-muted-foreground whitespace-nowrap">
                        {r.date} · {r.slot}
                      </td>
                      <td className="py-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5">
                          <span className={`size-2.5 rounded-full ${meta.dot}`} />
                          {meta.label}
                        </span>
                      </td>
                      <td className="py-3 whitespace-nowrap text-right">
                        <div className="inline-flex flex-wrap justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setFilesPatient(r)}
                            className="rounded-full bg-sky/50 text-sky-foreground px-3 py-1.5 text-xs font-medium hover:brightness-95 transition"
                          >
                            Archivos
                          </button>
                          <button
                            type="button"
                            disabled={
                              pendingId === r.id ||
                              r.status === "present" ||
                              r.status === "in_progress" ||
                              r.status === "attended"
                            }
                            onClick={() => onSetStatus(r.id, "present")}
                            className="rounded-full bg-emerald-100 text-emerald-700 px-3 py-1.5 text-xs font-medium hover:brightness-95 transition disabled:opacity-40"
                          >
                            Presente
                          </button>
                          <button
                            type="button"
                            disabled={pendingId === r.id || r.status === "cancelled"}
                            onClick={() => onSetStatus(r.id, "cancelled")}
                            className="rounded-full bg-red-100 text-red-700 px-3 py-1.5 text-xs font-medium hover:brightness-95 transition disabled:opacity-40"
                          >
                            Cancelado
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {filesPatient && (
        <div className="mt-4" ref={filesPanelRef}>
          <PatientFilesPanel
            variant="reception"
            pin={pin}
            phone={filesPatient.phone}
            patientName={filesPatient.name}
            onClose={() => setFilesPatient(null)}
            onChanged={onRefresh}
          />
        </div>
      )}
    </section>
  );
}



function buildWhatsAppLink(
  number: string,
  data: {
    name: string;
    studyName: string;
    date: string;
    slot: string;
    preparation?: string;
    notes?: string;
    orderNumber?: number | null;
  },
  useWebClient = false,
): string {
  const parts: string[] = useWebClient
    ? ["Hola, confirmamos su turno de ecografía."]
    : ["Hola, confirmo mi turno de ecografía."];

  parts.push(
    "",
    `Paciente: ${data.name}`,
    `Estudio: ${data.studyName}`,
    `Fecha: ${data.date}`,
    `Hora: ${data.slot}`,
  );
  if (data.orderNumber) {
    parts.push(`N° de orden (código para ver informes): ${data.orderNumber}`);
  }

  if (useWebClient) {
    parts.push("", "Preparación:", data.preparation || "-");
    parts.push("", "Observaciones:", data.notes || "-");
  } else {
    if (data.preparation) {
      parts.push("", "Preparación:", data.preparation);
    }
    if (data.notes) {
      parts.push("", "Observaciones:", data.notes);
    }
    parts.push("", "Confirmo asistencia.");
  }

  const text = parts.join("\n");
  const clean = number.replace(/[^0-9]/g, "");
  if (useWebClient) {
    return `https://web.whatsapp.com/send?phone=${clean}&text=${encodeURIComponent(text)}`;
  }
  return `https://wa.me/${clean}?text=${encodeURIComponent(text)}`;
}

function Field({
  label,
  icon: Icon,
  children,
}: {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="flex items-center gap-1.5 text-sm font-medium text-foreground mb-1.5">
        <Icon className="size-3.5 text-muted-foreground" />
        {label}
      </span>
      {children}
    </label>
  );
}

function Legend({ swatch, label }: { swatch: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`size-3 rounded-md ${swatch}`} />
      {label}
    </span>
  );
}
