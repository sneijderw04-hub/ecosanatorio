import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  Download,
  FileText,
  Info,
  ImagePlus,
  RotateCcw,
  Save,
  Search,
  Send,
  X,
} from "lucide-react";
import {
  adminPublishReport,
  adminSaveReport,
  adminSearchPatients,
} from "@/lib/booking.functions";
import { compressReportLogo, compressReportShot } from "@/lib/report-image";
import {
  downloadReportPdf,
  generateReportPdf,
  reportReadyWhatsAppUrl,
} from "@/lib/report-pdf";
import {
  REPORT_SNAPSHOT_VERSION,
  type ReportSnapshot,
} from "@/lib/report-snapshot";
import {
  REPORT_TEMPLATES,
  ageFromBirthDate,
  buildReportText,
  buildSections,
  defaultValues,
  templateById,
} from "@/lib/report-templates";

const todayIso = () => {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
};

export function ReportBuilder({
  prefill,
  onPrefillUsed,
}: {
  prefill?: { name: string; phone: string; email?: string } | null;
  onPrefillUsed?: () => void;
} = {}) {
  const qc = useQueryClient();
  const searchFn = useServerFn(adminSearchPatients);
  const saveFn = useServerFn(adminSaveReport);
  const publishFn = useServerFn(adminPublishReport);

  const [templateId, setTemplateId] = useState(REPORT_TEMPLATES[0].id);
  const template = useMemo(() => templateById(templateId), [templateId]);

  const [values, setValues] = useState<Record<string, string>>(() =>
    defaultValues(templateById(REPORT_TEMPLATES[0].id)),
  );

  const [name, setName] = useState("");
  const [dni, setDni] = useState("");
  const [birth, setBirth] = useState("");
  const [age, setAge] = useState("");
  const [sex, setSex] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [insurance, setInsurance] = useState("");
  const [doctor, setDoctor] = useState("");
  const [studyDate, setStudyDate] = useState(todayIso());

  const [downloading, setDownloading] = useState(false);

  const [term, setTerm] = useState("");
  const [query, setQuery] = useState("");
  const [showHints, setShowHints] = useState(true);

  // Membrete y pie de firma editables (se recuerdan en el navegador)
  const [orgName, setOrgName] = useState("Sanatorio Del Rosario");
  const [orgSubtitle, setOrgSubtitle] = useState("Sala de Ecografía");
  const [logo, setLogo] = useState("");
  const [closing, setClosing] = useState("Cordialmente,");
  const [signDoctor, setSignDoctor] = useState("");
  const [signLicense, setSignLicense] = useState("");
  const [signArea, setSignArea] = useState("Sala de Ecografía");

  type Shot = { src: string; caption: string };
  const [shots, setShots] = useState<Shot[]>([
    { src: "", caption: "" },
    { src: "", caption: "" },
    { src: "", caption: "" },
    { src: "", caption: "" },
  ]);

  const LS_KEY = "eco-report-letterhead";

  useEffect(() => {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (!raw) return;
      const s = JSON.parse(raw) as Record<string, string>;
      if (s.orgName !== undefined) setOrgName(s.orgName);
      if (s.orgSubtitle !== undefined) setOrgSubtitle(s.orgSubtitle);
      if (s.logo !== undefined) setLogo(s.logo);
      if (s.closing !== undefined) setClosing(s.closing);
      if (s.signDoctor !== undefined) setSignDoctor(s.signDoctor);
      if (s.signLicense !== undefined) setSignLicense(s.signLicense);
      if (s.signArea !== undefined) setSignArea(s.signArea);
    } catch {
      /* preferencias locales opcionales */
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        LS_KEY,
        JSON.stringify({ orgName, orgSubtitle, logo, closing, signDoctor, signLicense, signArea }),
      );
    } catch {
      /* si el navegador no permite guardar, seguimos igual */
    }
  }, [orgName, orgSubtitle, logo, closing, signDoctor, signLicense, signArea]);

  useEffect(() => {
    if (!prefill) return;
    if (prefill.name) setName(prefill.name);
    if (prefill.phone) setPhone(prefill.phone);
    if (prefill.email) setEmail(prefill.email);
    toast.success("Paciente cargado desde la ficha. Completá el informe.");
    onPrefillUsed?.();
  }, [prefill, onPrefillUsed]);

  const readImage = (file: File | undefined, apply: (src: string) => void) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Elegí un archivo de imagen (JPG o PNG).");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => apply(String(reader.result ?? ""));
    reader.onerror = () => toast.error("No se pudo leer la imagen.");
    reader.readAsDataURL(file);
  };

  const setShot = (i: number, patch: Partial<Shot>) =>
    setShots((prev) => prev.map((s, idx) => (idx === i ? { ...s, ...patch } : s)));

  const searchQ = useQuery({
    queryKey: ["report-patient-search", query],
    queryFn: () => searchFn({ data: { query } }),
    enabled: query.trim().length >= 1,
  });

  const changeTemplate = (id: string) => {
    const t = templateById(id);
    setTemplateId(id);
    setValues(defaultValues(t));
  };

  const resetPresets = () => {
    setValues(defaultValues(template));
    toast.success("Textos restablecidos al preset normal.");
  };

  const set = (key: string, v: string) => setValues((prev) => ({ ...prev, [key]: v }));

  const reportText = buildReportText(template, values);

  const buildSnapshot = async (): Promise<ReportSnapshot> => {
    const sections = buildSections(template, values);
    const [compressedLogo, compressedShots] = await Promise.all([
      logo ? compressReportLogo(logo) : Promise.resolve(""),
      Promise.all(
        shots
          .filter((s) => s.src)
          .map(async (s) => ({
            src: await compressReportShot(s.src),
            caption: (s.caption ?? "").trim(),
          })),
      ),
    ]);
    return {
      version: REPORT_SNAPSHOT_VERSION,
      generated_at: new Date().toISOString(),
      patient: {
        name: name.trim(),
        dni: dni.trim(),
        birth: birth.trim(),
        age: age.trim(),
        sex: sex.trim(),
        phone: phone.trim(),
        email: email.trim(),
        insurance: insurance.trim(),
        doctor: doctor.trim(),
        study_date: studyDate,
      },
      template_id: template.id,
      template_name: template.name,
      values: { ...values },
      sections,
      report_text: reportText,
      letterhead: {
        org_name: orgName.trim(),
        org_subtitle: orgSubtitle.trim(),
        logo: compressedLogo,
        closing: closing.trim(),
        sign_doctor: signDoctor.trim(),
        sign_license: signLicense.trim(),
        sign_area: signArea.trim(),
      },
      shots: compressedShots,
    };
  };

  const invalidateAfterReport = () => {
    qc.invalidateQueries({ queryKey: ["admin-patient-history"] });
    qc.invalidateQueries({ queryKey: ["patient-files"] });
    qc.invalidateQueries({ queryKey: ["reception-reservations"] });
  };

  const handleDownloadPdf = async () => {
    if (!name.trim()) {
      toast.error("Completá al menos el nombre del paciente para generar el PDF.");
      return;
    }
    setDownloading(true);
    try {
      const snapshot = await buildSnapshot();
      const res = await downloadReportPdf(snapshot);
      toast.success("PDF descargado.", { description: res.fileName });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo generar el PDF.");
    } finally {
      setDownloading(false);
    }
  };

  const saveM = useMutation({
    mutationFn: async () => {
      const digits = phone.replace(/\D/g, "");
      if (digits.length < 3) {
        throw new Error(
          "Se necesita el teléfono del paciente para guardar el informe en su historial.",
        );
      }
      const snapshot = await buildSnapshot();
      return saveFn({
        data: {
          patient_phone: phone,
          patient_name: name,
          study_name: template.name,
          study_date: studyDate,
          diagnosis: "",
          report_text: reportText,
          report_data: snapshot,
        },
      });
    },
    onSuccess: () => {
      toast.success("Informe guardado en el historial del paciente.", {
        description: "Podés volver a descargar el PDF desde la ficha del paciente.",
      });
      invalidateAfterReport();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const publishM = useMutation({
    mutationFn: async () => {
      const digits = phone.replace(/\D/g, "");
      if (digits.length < 6) {
        throw new Error(
          "Para publicar en Mis informes necesitás el teléfono completo del paciente (con código de área).",
        );
      }
      const snapshot = await buildSnapshot();
      const pdf = await generateReportPdf(snapshot);
      const res = await publishFn({
        data: {
          patient_phone: phone,
          patient_name: name,
          patient_email: email,
          study_name: template.name,
          study_date: studyDate,
          diagnosis: "",
          report_text: reportText,
          report_data: snapshot,
          file_name: pdf.fileName,
          data_base64: pdf.base64,
        },
      });
      return {
        ...res,
        patientName: snapshot.patient.name,
        patientPhone: snapshot.patient.phone,
        studyName: snapshot.template_name,
      };
    },
    onSuccess: (res) => {
      const waUrl = res.patientPhone.replace(/\D/g, "").length >= 6
        ? reportReadyWhatsAppUrl({
            phone: res.patientPhone,
            name: res.patientName,
            studyName: res.studyName,
            orderNumber: res.order_number,
          })
        : null;
      toast.success("Informe guardado y publicado en Mis informes.", {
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
      invalidateAfterReport();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const inputCls =
    "w-full rounded-xl border border-border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40";

  return (
    <div className="space-y-5">
      {/* Datos del paciente */}
      <div className="rounded-3xl border border-border bg-white p-5 shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <FileText className="size-5 text-primary-foreground" />
            <h2 className="text-lg font-semibold">Informe ecográfico</h2>
          </div>
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={showHints}
              onChange={(e) => setShowHints(e.target.checked)}
              className="size-4 accent-[hsl(var(--primary))]"
            />
            Mostrar ayudas internas (no se imprimen)
          </label>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setQuery(term.trim());
          }}
          className="flex gap-2 mb-4"
        >
          <input
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="🔎 Buscar paciente existente (nombre o teléfono)…"
            className={inputCls}
          />
          <button
            type="submit"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-primary text-primary-foreground px-4 py-2 text-sm"
          >
            <Search className="size-4" /> Buscar
          </button>
        </form>

        {query.trim().length >= 1 && (
          <div className="mb-4 rounded-2xl bg-muted/60 p-3">
            {searchQ.isLoading ? (
              <p className="text-sm text-muted-foreground">Buscando…</p>
            ) : (searchQ.data?.patients ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">➕ Paciente nuevo — completá los datos a mano.</p>
            ) : (
              <ul className="space-y-1.5">
                {(searchQ.data?.patients ?? []).map((p) => (
                  <li key={p.key} className="flex items-center justify-between gap-3">
                    <span className="text-sm">
                      <span className="font-medium">{p.name || "—"}</span>
                      <span className="block text-xs text-muted-foreground">
                        {p.phone || "Sin teléfono"} · último: {p.lastStudy || "—"}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setName(p.name);
                        setPhone(p.phone);
                        setEmail(p.email ?? "");
                        toast.success("Datos del paciente cargados.");
                      }}
                      className="shrink-0 rounded-full border border-border px-3 py-1.5 text-xs hover:bg-white"
                    >
                      Usar datos
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Nombre completo">
            <input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
          </Field>
          <Field label="DNI">
            <input value={dni} onChange={(e) => setDni(e.target.value)} className={inputCls} />
          </Field>
          <Field label="Teléfono (para guardar/publicar en el portal)">
            <input value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} />
          </Field>
          <Field label="Email (opcional, para avisar que el informe está listo)">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="paciente@email.com"
              className={inputCls}
            />
          </Field>
          <Field label="Fecha de nacimiento">
            <input
              type="date"
              value={birth}
              onChange={(e) => {
                setBirth(e.target.value);
                const a = ageFromBirthDate(e.target.value);
                if (a) setAge(a);
              }}
              className={inputCls}
            />
          </Field>
          <Field label="Edad">
            <input value={age} onChange={(e) => setAge(e.target.value)} className={inputCls} />
          </Field>
          <Field label="Sexo">
            <select value={sex} onChange={(e) => setSex(e.target.value)} className={inputCls}>
              <option value="">—</option>
              <option value="Femenino">Femenino</option>
              <option value="Masculino">Masculino</option>
            </select>
          </Field>
          <Field label="Obra social">
            <input value={insurance} onChange={(e) => setInsurance(e.target.value)} className={inputCls} />
          </Field>
          <Field label="Médico solicitante">
            <input value={doctor} onChange={(e) => setDoctor(e.target.value)} className={inputCls} />
          </Field>
          <Field label="Fecha del estudio">
            <input
              type="date"
              value={studyDate}
              onChange={(e) => setStudyDate(e.target.value)}
              className={inputCls}
            />
          </Field>
        </div>
      </div>

      {/* Tipo de estudio */}
      <div className="rounded-3xl border border-border bg-white p-5 shadow-soft">
        <p className="text-sm font-medium mb-3">Tipo de informe</p>
        <div className="flex flex-wrap gap-2">
          {REPORT_TEMPLATES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => changeTemplate(t.id)}
              className={[
                "rounded-full px-4 py-2 text-sm font-medium border transition",
                templateId === t.id
                  ? "bg-primary text-primary-foreground border-primary shadow-soft"
                  : "bg-white text-foreground border-border hover:bg-muted",
              ].join(" ")}
            >
              {t.name}
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Los textos vienen precargados como estudio normal. Editá solo lo que cambie.
        </p>
      </div>

      {/* Secciones */}
      <div className="space-y-4">
        {template.sections.map((s) => (
          <div key={s.key} className="rounded-3xl border border-border bg-white p-5 shadow-soft">
            <h3 className="text-sm font-semibold tracking-wide">{s.title}</h3>
            {showHints && s.hint && <Hint text={s.hint} />}
            <div className="mt-3 space-y-3">
              {s.fields
                .filter((f) => f.kind === "area" || f.kind === "text")
                .map((f) => (
                  <div key={f.key}>
                    <label className="text-xs text-muted-foreground">{f.label}</label>
                    <textarea
                      rows={3}
                      value={values[`${s.key}.${f.key}`] ?? ""}
                      onChange={(e) => set(`${s.key}.${f.key}`, e.target.value)}
                      className={`${inputCls} mt-1 resize-y`}
                    />
                    {showHints && f.hint && <Hint text={f.hint} />}
                  </div>
                ))}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {s.fields
                  .filter((f) => f.kind === "num")
                  .map((f) => (
                    <div key={f.key}>
                      <label className="text-xs text-muted-foreground">
                        {f.label} {f.unit ? `(${f.unit})` : ""}
                      </label>
                      <input
                        inputMode="decimal"
                        value={values[`${s.key}.${f.key}`] ?? ""}
                        onChange={(e) => set(`${s.key}.${f.key}`, e.target.value)}
                        className={`${inputCls} mt-1`}
                      />
                      {showHints && f.hint && <Hint text={f.hint} />}
                    </div>
                  ))}
              </div>
            </div>
          </div>
        ))}

      </div>

      {/* Membrete editable */}
      <div className="rounded-3xl border border-border bg-white p-5 shadow-soft">
        <p className="text-sm font-semibold mb-1">Membrete del informe</p>
        <p className="text-xs text-muted-foreground mb-3">
          Logo recomendado: banner de 1200 × 240 px, o logo cuadrado de 400 × 400 px (JPG o PNG).
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nombre del servicio o institución">
            <input value={orgName} onChange={(e) => setOrgName(e.target.value)} className={inputCls} />
          </Field>
          <Field label="Subtítulo (sector o especialidad)">
            <input value={orgSubtitle} onChange={(e) => setOrgSubtitle(e.target.value)} className={inputCls} />
          </Field>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border px-4 py-2 text-sm hover:bg-muted">
            <ImagePlus className="size-4" /> {logo ? "Cambiar logo" : "Subir logo"}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => readImage(e.target.files?.[0], setLogo)}
            />
          </label>
          {logo && (
            <>
              <img src={logo} alt="Logo del informe" className="h-12 max-w-[180px] object-contain" />
              <button
                type="button"
                onClick={() => setLogo("")}
                className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-xs hover:bg-muted"
              >
                <X className="size-3.5" /> Quitar
              </button>
            </>
          )}
        </div>
      </div>

      {/* Anexo de imágenes */}
      <div className="rounded-3xl border border-border bg-white p-5 shadow-soft">
        <p className="text-sm font-semibold mb-1">Imágenes del estudio (hoja aparte)</p>
        <p className="text-xs text-muted-foreground mb-4">
          Hasta 4 capturas. Se imprimen en una segunda hoja en grilla de 2×2. Si no cargás ninguna, solo sale la hoja del
          texto.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          {shots.map((s, i) => (
            <div key={i} className="rounded-2xl border border-border p-3">
              <div className="flex h-36 items-center justify-center overflow-hidden rounded-xl bg-muted/60">
                {s.src ? (
                  <img src={s.src} alt={`Imagen ${i + 1}`} className="max-h-full max-w-full object-contain" />
                ) : (
                  <span className="text-xs text-muted-foreground">Imagen {i + 1}</span>
                )}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs hover:bg-muted">
                  <ImagePlus className="size-3.5" /> {s.src ? "Cambiar" : "Elegir imagen"}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => readImage(e.target.files?.[0], (src) => setShot(i, { src }))}
                  />
                </label>
                {s.src && (
                  <button
                    type="button"
                    onClick={() => setShot(i, { src: "", caption: "" })}
                    className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-xs hover:bg-muted"
                  >
                    <X className="size-3.5" /> Quitar
                  </button>
                )}
              </div>
              <input
                value={s.caption}
                onChange={(e) => setShot(i, { caption: e.target.value })}
                placeholder="Nombre del órgano (ej: Riñón derecho)"
                className={`${inputCls} mt-2`}
              />
            </div>
          ))}
        </div>
      </div>

      {/* Pie de firma */}
      <div className="rounded-3xl border border-border bg-white p-5 shadow-soft">
        <p className="text-sm font-semibold mb-3">Pie de firma</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Saludo de cierre">
            <input value={closing} onChange={(e) => setClosing(e.target.value)} className={inputCls} />
          </Field>
          <Field label="Médico (dejalo vacío si se firma con sello)">
            <input
              value={signDoctor}
              onChange={(e) => setSignDoctor(e.target.value)}
              placeholder="Dr. …"
              className={inputCls}
            />
          </Field>
          <Field label="Matrícula profesional">
            <input
              value={signLicense}
              onChange={(e) => setSignLicense(e.target.value)}
              placeholder="M.P. …"
              className={inputCls}
            />
          </Field>
          <Field label="Servicio o área">
            <input value={signArea} onChange={(e) => setSignArea(e.target.value)} className={inputCls} />
          </Field>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          El membrete y la firma se recuerdan para los próximos informes en este dispositivo.
        </p>
      </div>

      {/* Acciones + vista previa */}
      <div className="rounded-3xl border border-border bg-white p-5 shadow-soft">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={downloading || saveM.isPending || publishM.isPending}
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-4 py-2 text-sm hover:bg-muted disabled:opacity-60"
          >
            <Download className="size-4" /> {downloading ? "Generando PDF…" : "Descargar PDF"}
          </button>
          <button
            type="button"
            onClick={() => saveM.mutate()}
            disabled={saveM.isPending || publishM.isPending || downloading}
            className="inline-flex items-center gap-1.5 rounded-full border border-border px-4 py-2 text-sm hover:bg-muted disabled:opacity-60"
          >
            <Save className="size-4" /> {saveM.isPending ? "Guardando…" : "Guardar en historial"}
          </button>
          <button
            type="button"
            onClick={() => publishM.mutate()}
            disabled={publishM.isPending || saveM.isPending || downloading}
            className="inline-flex items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-4 py-2 text-sm shadow-soft hover:brightness-105 disabled:opacity-60"
          >
            <Send className="size-4" />{" "}
            {publishM.isPending ? "Publicando…" : "Guardar y publicar en Mis informes"}
          </button>
          <button
            type="button"
            onClick={resetPresets}
            className="inline-flex items-center gap-1.5 rounded-full border border-border px-4 py-2 text-sm hover:bg-muted"
          >
            <RotateCcw className="size-4" /> Restablecer preset
          </button>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          <span className="font-medium text-foreground">Descargar PDF</span> genera un archivo PDF
          real. <span className="font-medium text-foreground">Guardar en historial</span> guarda la
          copia completa para poder descargarla después desde la ficha del paciente.{" "}
          <span className="font-medium text-foreground">Guardar y publicar</span> además sube el PDF
          a "Mis informes" y te avisa el N° de orden del paciente.
        </p>
        <details className="mt-4">
          <summary className="cursor-pointer text-sm text-muted-foreground">Vista previa del texto</summary>
          <pre className="mt-3 whitespace-pre-wrap rounded-2xl bg-muted/60 p-4 text-[12.5px] leading-relaxed">
            {reportText}
          </pre>
        </details>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="text-xs text-muted-foreground">{label}</label>
      <div className="mt-1">{children}</div>
    </div>
  );
}

function Hint({ text }: { text: string }) {
  return (
    <p className="mt-1.5 flex gap-1.5 rounded-xl bg-mint/40 px-2.5 py-1.5 text-[11px] leading-snug text-muted-foreground">
      <Info className="size-3.5 shrink-0 mt-0.5" />
      <span>{text}</span>
    </p>
  );
}
