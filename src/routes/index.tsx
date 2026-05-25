import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  CalendarCheck,
  Clock,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  User,
  Phone,
  FileText,
} from "lucide-react";

export const Route = createFileRoute("/")({
  component: Index,
  head: () => ({
    meta: [
      { title: "Sanatorio Del Rosario — Reserva tu turno de ecografía" },
      {
        name: "description",
        content:
          "Reservá tu turno de ecografía online de forma rápida, simple y segura en Sanatorio Del Rosario.",
      },
    ],
  }),
});

// Horarios: miércoles y viernes, 10:00 a 13:00, cada 20 min (excl. 13:00)
const TIME_SLOTS: string[] = (() => {
  const out: string[] = [];
  for (let m = 10 * 60; m < 13 * 60; m += 20) {
    const h = Math.floor(m / 60);
    const min = m % 60;
    out.push(`${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`);
  }
  return out;
})();

const ALLOWED_WEEKDAYS = [3, 5]; // miércoles, viernes
const STORAGE_KEY = "ecosalud_reservas_v1";

function parseLocalDate(value: string): Date | null {
  if (!value) return null;
  const [y, m, d] = value.split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

function isAllowedDate(value: string): boolean {
  const d = parseLocalDate(value);
  if (!d) return false;
  return ALLOWED_WEEKDAYS.includes(d.getDay());
}

function getReservations(): Record<string, string[]> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
  } catch {
    return {};
  }
}

function saveReservation(date: string, time: string) {
  const all = getReservations();
  const set = new Set(all[date] || []);
  set.add(time);
  all[date] = Array.from(set);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
}

const STUDY_TYPES = [
  "Ecografía abdominal",
  "Ecografía obstétrica",
  "Ecografía mamaria",
  "Ecografía tiroidea",
  "Ecografía renal",
  "Otra",
];

function Index() {
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [date, setDate] = useState<string>("");
  const [reservations, setReservations] = useState<Record<string, string[]>>({});
  const [justBooked, setJustBooked] = useState<string | null>(null);

  useEffect(() => {
    setReservations(getReservations());
  }, []);

  const dateValid = date ? isAllowedDate(date) : true;
  const bookedForDate = useMemo(
    () => new Set(reservations[date] || []),
    [reservations, date],
  );

  const handleConfirm = () => {
    if (!date || !selectedSlot || !isAllowedDate(date)) return;
    if (bookedForDate.has(selectedSlot)) return;
    saveReservation(date, selectedSlot);
    setReservations(getReservations());
    setJustBooked(`${date} ${selectedSlot}`);
    setSelectedSlot(null);
  };

  const scrollToForm = () => {
    document.getElementById("reservar")?.scrollIntoView({ behavior: "smooth" });
  };


  return (
    <div className="min-h-screen bg-white">
      {/* Header */}
      <header className="sticky top-0 z-20 bg-white/85 backdrop-blur-md border-b border-border">
        <div className="mx-auto max-w-5xl px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="size-9 rounded-xl bg-primary/30 flex items-center justify-center">
              <Stethoscope className="size-5 text-primary-foreground" strokeWidth={2.2} />
            </div>
            <div className="leading-tight">
              <p className="font-semibold text-foreground text-base">Sanatorio Del Rosario</p>
              <p className="text-[11px] text-muted-foreground">Centro de Ecografía - Alderete Agustin</p>
            </div>
          </div>
          <button
            onClick={scrollToForm}
            className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-4 py-2 text-sm font-medium shadow-soft hover:brightness-105 transition"
          >
            <CalendarCheck className="size-4" />
            Reservar turno
          </button>
        </div>
      </header>

      {/* Hero */}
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

        {/* Trust strip */}
        <div id="info" className="mt-12 grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[
            {
              icon: ShieldCheck,
              title: "Seguro y privado",
              desc: "Tus datos están protegidos en todo momento.",
              tint: "bg-mint/40",
            },
            {
              icon: Clock,
              title: "Confirmación al instante",
              desc: "Tu turno en cuestión de segundos",
              tint: "bg-sky/40",
            },
            {
              icon: Sparkles,
              title: "Atención cálida",
              desc: "Atención profesional y personalizada ",
              tint: "bg-lime-soft/60",
            },
          ].map(({ icon: Icon, title, desc, tint }) => (
            <div
              key={title}
              className="rounded-2xl bg-white border border-border p-5 shadow-card"
            >
              <div className={`size-10 rounded-xl ${tint} flex items-center justify-center mb-3`}>
                <Icon className="size-5 text-foreground/80" strokeWidth={2} />
              </div>
              <p className="font-medium text-foreground">{title}</p>
              <p className="text-sm text-muted-foreground mt-1">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Form */}
      <section id="reservar" className="mx-auto max-w-3xl px-5 pb-20">
        <div className="rounded-3xl bg-white border border-border shadow-soft p-6 sm:p-8">
          <div className="flex items-center gap-2 mb-1">
            <div className="size-8 rounded-lg bg-mint/40 flex items-center justify-center">
              <CalendarCheck className="size-4 text-mint-foreground" />
            </div>
            <h2 className="text-xl sm:text-2xl font-semibold text-foreground">
              Reservá tu turno
            </h2>
          </div>
          <p className="text-sm text-muted-foreground mb-6">
            Completá los datos. Te lleva menos de un minuto.
          </p>

          {/* Block: Datos personales */}
          <div className="space-y-5">
            <fieldset className="rounded-2xl bg-muted/60 p-5">
              <legend className="px-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Tus datos
              </legend>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-2">
                <Field label="Nombre completo" icon={User}>
                  <input
                    type="text"
                    placeholder="Ej: María González"
                    className="w-full bg-white rounded-xl border border-border px-3.5 py-2.5 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/15 transition"
                  />
                </Field>
                <Field label="Teléfono" icon={Phone}>
                  <input
                    type="tel"
                    placeholder="+54 11 1234 5678"
                    className="w-full bg-white rounded-xl border border-border px-3.5 py-2.5 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/15 transition"
                  />
                </Field>
              </div>
            </fieldset>

            {/* Block: Estudio */}
            <fieldset className="rounded-2xl bg-muted/60 p-5">
              <legend className="px-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Tipo de estudio
              </legend>
              <div className="mt-2">
                <Field label="¿Qué ecografía necesitás?" icon={FileText}>
                  <select className="w-full bg-white rounded-xl border border-border px-3.5 py-2.5 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/15 transition">
                    {STUDY_TYPES.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </Field>
              </div>
            </fieldset>

            {/* Block: Día y horario */}
            <fieldset className="rounded-2xl bg-muted/60 p-5">
              <legend className="px-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Día y horario
              </legend>

              <div className="mt-2">
                <Field label="Fecha (miércoles o viernes)" icon={CalendarCheck}>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => {
                      setDate(e.target.value);
                      setSelectedSlot(null);
                      setJustBooked(null);
                    }}
                    className="w-full bg-white rounded-xl border border-border px-3.5 py-2.5 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/15 transition"
                  />
                </Field>
                {date && !dateValid && (
                  <p className="mt-2 text-xs text-busy-foreground">
                    Solo atendemos miércoles y viernes. Elegí otra fecha.
                  </p>
                )}
              </div>

              <div className="mt-5">
                <p className="text-sm font-medium text-foreground mb-3">
                  Horarios disponibles
                </p>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                  {TIME_SLOTS.map((time) => {
                    const isBusy = bookedForDate.has(time);
                    const isActive = selectedSlot === time;
                    const disabled = isBusy || !date || !dateValid;
                    return (
                      <button
                        key={time}
                        type="button"
                        disabled={disabled}
                        onClick={() => setSelectedSlot(time)}
                        className={[
                          "rounded-xl px-2 py-2.5 text-sm font-medium transition border",
                          isBusy
                            ? "bg-busy/30 text-busy-foreground/70 border-transparent line-through cursor-not-allowed"
                            : isActive
                            ? "bg-sky/60 text-sky-foreground border-sky shadow-soft"
                            : !date || !dateValid
                            ? "bg-muted text-muted-foreground border-border cursor-not-allowed"
                            : "bg-mint/30 text-foreground border-mint hover:bg-mint/50",
                        ].join(" ")}
                      >
                        {time}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-4 flex flex-wrap gap-4 text-xs text-muted-foreground">
                  <Legend swatch="bg-mint/40 border border-mint" label="Disponible" />
                  <Legend swatch="bg-sky/60 border border-sky" label="Seleccionado" />
                  <Legend swatch="bg-busy/30" label="Ocupado" />
                </div>
              </div>
            </fieldset>

            <button
              type="button"
              onClick={handleConfirm}
              disabled={!date || !dateValid || !selectedSlot}
              className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-primary text-primary-foreground px-6 py-3.5 text-base font-semibold shadow-soft hover:brightness-105 transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <CalendarCheck className="size-5" />
              Confirmar turno
            </button>
            {justBooked ? (
              <p className="text-center text-xs text-mint-foreground">
                ¡Turno reservado para {justBooked}!
              </p>
            ) : (
              <p className="text-center text-xs text-muted-foreground">
                Al confirmar recibirás un mensaje con los detalles.
              </p>
            )}
          </div>
        </div>
      </section>


      <footer className="border-t border-border">
        <div className="mx-auto max-w-5xl px-5 py-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-muted-foreground">
          <p>© {new Date().getFullYear()} Sanatorio Del Rosario · Centro de Ecografía - Alderete Agustin</p>
          <p>Atención de lunes a sábado</p>
        </div>
      </footer>
    </div>
  );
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
