import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { FileText, Printer, Save, Search, RotateCcw, Info, ImagePlus, X } from "lucide-react";
import { adminSaveReport, adminSearchPatients } from "@/lib/booking.functions";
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

const formatDate = (iso: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
};

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function ReportBuilder() {
  const searchFn = useServerFn(adminSearchPatients);
  const saveFn = useServerFn(adminSaveReport);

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
  const [insurance, setInsurance] = useState("");
  const [doctor, setDoctor] = useState("");
  const [studyDate, setStudyDate] = useState(todayIso());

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

  const print = () => {
    const sections = buildSections(template, values);
    const rows: string = ([
      ["Paciente", name || "—"],
      ["DNI", dni || "—"],
      ["Fecha de nacimiento", birth ? formatDate(birth) : "—"],
      ["Edad", age ? `${age} años` : "—"],
      ["Sexo", sex || "—"],
      ["Obra social", insurance || "—"],
      ["Médico solicitante", doctor || "—"],
      ["Fecha del estudio", formatDate(studyDate)],
    ] as [string, string][])
      .map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`)
      .join("");

    const body = sections
      .map(
        (s) =>
          `<section><h3>${esc(s.title)}</h3><p>${esc(s.lines.join(" "))}</p></section>`,
      )
      .join("");


    const used = shots.filter((s) => s.src);
    const annexCells = used
      .map(
        (s, i) =>
          `<figure><div class="ph"><img src="${s.src}" alt="" /></div><figcaption>${i + 1}. ${esc(
            s.caption || "—",
          )}</figcaption></figure>`,
      )
      .join("");
    const annex = used.length
      ? `<div class="annex">
  <header class="annex-head">
    <h1>Anexo ecográfico</h1>
    <p>${esc(name || "Paciente")}${dni ? ` — DNI: ${esc(dni)}` : ""}</p>
    <p>${esc(template.name)} · ${formatDate(studyDate)}</p>
  </header>
  <div class="grid">${annexCells}</div>
  <p class="annex-foot">${esc(orgSubtitle || "")}${orgName ? ` — ${esc(orgName)}` : ""}</p>
</div>`
      : "";

    const signLines = [closing, signDoctor, signLicense, signArea]
      .filter((t) => t && t.trim())
      .map((t) => esc(t.trim()))
      .join("<br />");

    const html = `<!doctype html><html lang="es"><head><meta charset="utf-8" />
<title>Informe ecográfico — ${esc(name || "Paciente")}</title>
<style>
  @page { size: A4; margin: 18mm 16mm; }
  * { box-sizing: border-box; }
  body { font-family: Georgia, "Times New Roman", serif; color: #14201c; font-size: 12.5px; line-height: 1.55; margin: 0; }
  header { border-bottom: 2px solid #6fc9b6; padding-bottom: 10px; margin-bottom: 14px; }
  header .brand { display: flex; align-items: center; gap: 12px; }
  header .brand img { max-height: 46px; max-width: 200px; object-fit: contain; }
  header h1 { margin: 0; font-size: 18px; letter-spacing: .3px; }
  header p { margin: 2px 0 0; font-size: 11.5px; color: #4d6b62; }
  h2 { font-size: 14px; margin: 0 0 10px; text-transform: uppercase; letter-spacing: .6px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
  th, td { text-align: left; padding: 4px 6px; border-bottom: 1px solid #e4efeb; vertical-align: top; font-size: 12px; }
  th { width: 34%; font-weight: 600; color: #3c584f; }
  section { margin-bottom: 11px; page-break-inside: avoid; }
  section h3 { font-size: 12.5px; margin: 0 0 2px; letter-spacing: .4px; }
  section p { margin: 0; text-align: justify; }
  footer { margin-top: 40px; text-align: right; font-size: 12px; }
  footer .line { display: inline-block; border-top: 1px solid #14201c; padding-top: 4px; min-width: 210px; text-align: center; }
  .annex { page-break-before: always; }
  .annex-head { text-align: center; }
  .annex-head h1 { font-size: 15px; text-transform: uppercase; letter-spacing: .6px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10mm 8mm; margin-top: 10mm; }
  .grid figure { margin: 0; text-align: center; page-break-inside: avoid; }
  .grid .ph { background: #000; border: 1px solid #14201c; height: 62mm; display: flex; align-items: center; justify-content: center; overflow: hidden; }
  .grid .ph img { max-width: 100%; max-height: 100%; object-fit: contain; }
  .grid figcaption { margin-top: 3mm; font-size: 11.5px; }
  .annex-foot { margin-top: 12mm; text-align: center; font-size: 11px; color: #4d6b62; }
</style></head><body>
<header>
  <div class="brand">
    ${logo ? `<img src="${logo}" alt="" />` : ""}
    <div>
      <h1>${esc(orgName || "")}</h1>
      <p>${esc(orgSubtitle || "")}</p>
    </div>
  </div>
</header>
<h2>${esc(template.name)}</h2>
<table>${rows}</table>
${body}
<footer><div class="line">${signLines}</div></footer>
${annex}
<script>window.onload = function () { window.print(); };</script>
</body></html>`;

    const w = window.open("", "_blank");
    if (!w) {
      toast.error("El navegador bloqueó la ventana de impresión. Permití las ventanas emergentes.");
      return;
    }
    w.document.open();
    w.document.write(html);
    w.document.close();
  };

  const saveM = useMutation({
    mutationFn: () =>
      saveFn({
        data: {
          patient_phone: phone,
          patient_name: name,
          study_name: template.name,
          study_date: studyDate,
          diagnosis: "",
          report_text: reportText,
        },
      }),
    onSuccess: () => toast.success("Informe guardado en el historial del paciente."),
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
          <Field label="Teléfono (para guardar en el historial)">
            <input value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} />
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
            onClick={print}
            className="inline-flex items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-4 py-2 text-sm"
          >
            <Printer className="size-4" /> Imprimir / PDF
          </button>
          <button
            type="button"
            onClick={() => saveM.mutate()}
            disabled={saveM.isPending}
            className="inline-flex items-center gap-1.5 rounded-full border border-border px-4 py-2 text-sm hover:bg-muted disabled:opacity-60"
          >
            <Save className="size-4" /> {saveM.isPending ? "Guardando…" : "Guardar en historial"}
          </button>
          <button
            type="button"
            onClick={resetPresets}
            className="inline-flex items-center gap-1.5 rounded-full border border-border px-4 py-2 text-sm hover:bg-muted"
          >
            <RotateCcw className="size-4" /> Restablecer preset
          </button>
        </div>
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
