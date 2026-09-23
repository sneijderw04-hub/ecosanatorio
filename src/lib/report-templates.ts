// Plantillas de informes ecográficos (solo uso administrativo).
// Módulo browser-safe: sin dependencias de servidor.

export type FieldKind = "num" | "text" | "area";

export type ReportField = {
  key: string;
  label: string;
  kind: FieldKind;
  unit?: string;
  def?: string;
  /** Ayuda interna ("mataburro"): NUNCA se imprime en el informe. */
  hint?: string;
  /** Cómo se escribe la línea en el informe final. */
  line?: (value: string, unit: string) => string;
};

export type ReportSection = {
  key: string;
  title: string;
  fields: ReportField[];
  /** Ayuda interna de la sección: NUNCA se imprime. */
  hint?: string;
  /** Calcula volumen elipsoide (0.52 × a × b × c) con estas 3 claves en mm. */
  volumeFrom?: [string, string, string];
};

export type ReportTemplate = {
  id: string;
  name: string;
  sections: ReportSection[];
  conclusionDef: string;
};

const mm = (label: string) => (v: string) => `${label}: ${v} mm.`;

// ---------- bloques reutilizables ----------

const kidneyFields = (side: "derecho" | "izquierdo"): ReportField[] => [
  {
    key: "desc",
    label: "Descripción",
    kind: "area",
    def: "De forma, situación y tamaño conservados. Ecoestructura homogénea. Relación corticosinusal y corticomedular conservada. Sin dilatación pielocalicial. No se observan imágenes litiásicas.",
    hint: "Litiasis → imagen hiperecogénica con sombra acústica posterior, indicar tamaño y ubicación (grupo calicial sup./medio/inf. o pelvis). Quiste simple → anecoico, paredes finas, refuerzo posterior. Hidronefrosis → grado I (pelvis), II (cálices), III (adelgazamiento cortical).",
  },
  {
    key: "long",
    label: "Longitud",
    kind: "num",
    unit: "mm",
    hint: `Riñón ${side} normal: 90–120 mm de longitud.`,
    line: mm("Longitud"),
  },
  { key: "transv", label: "Diámetro transverso", kind: "num", unit: "mm", line: mm("Diámetro transverso") },
  { key: "ap", label: "Diámetro anteroposterior", kind: "num", unit: "mm", line: mm("Diámetro anteroposterior") },
  {
    key: "parenquima",
    label: "Espesor parenquimatoso",
    kind: "num",
    unit: "mm",
    hint: "Normal ≥ 13–15 mm. Menor a 10 mm → adelgazamiento cortical (nefropatía crónica).",
    line: mm("Espesor parenquimatoso"),
  },
];

const bladderSection: ReportSection = {
  key: "vejiga",
  title: "VEJIGA",
  hint: "Repleción adecuada ≥ 150 ml. Residuo post-miccional normal < 50 ml (significativo > 100 ml). Pared normal hasta 3 mm con vejiga distendida.",
  fields: [
    {
      key: "desc",
      label: "Descripción",
      kind: "area",
      def: "De paredes finas y regulares. Contenido líquido homogéneo, sin imágenes ecogénicas en su interior. Buena distensión.",
      hint: "Pared engrosada/trabeculada → vejiga de lucha (obstrucción infravesical). Contenido con ecos → sedimento, hematuria, cistitis.",
    },
    { key: "pared", label: "Espesor de pared", kind: "num", unit: "mm", line: mm("Espesor parietal") },
    { key: "volumen", label: "Volumen pre-miccional", kind: "num", unit: "ml", line: (v) => `Volumen pre-miccional: ${v} ml.` },
    {
      key: "residuo",
      label: "Residuo post-miccional",
      kind: "num",
      unit: "ml",
      hint: "Normal < 50 ml.",
      line: (v) => `Residuo post-miccional: ${v} ml.`,
    },
  ],
};

const excretorySection: ReportSection = {
  key: "via_excretora",
  title: "VÍA EXCRETORA / OTROS HALLAZGOS",
  fields: [
    {
      key: "desc",
      label: "Descripción",
      kind: "area",
      def: "Uréteres no dilatados en los sectores explorables. No se observa líquido libre en cavidad.",
    },
  ],
};

// ---------- plantillas ----------

export const REPORT_TEMPLATES: ReportTemplate[] = [
  {
    id: "abdominal",
    name: "Ecografía abdominal",
    conclusionDef: "Ecografía abdominal sin hallazgos patológicos significativos.",
    sections: [
      {
        key: "higado",
        title: "HÍGADO",
        hint: "Ecogenicidad AUMENTADA (difusa, con atenuación del haz y mala visualización de vasos) → posible ESTEATOSIS hepática (grado I: leve aumento; grado II: no se ven bien paredes portales; grado III: no se ve el diafragma). Contornos irregulares + heterogéneo + lóbulo caudado agrandado → hepatopatía crónica / cirrosis. Normal: lóbulo derecho ≤ 150–160 mm.",
        fields: [
          {
            key: "desc",
            label: "Descripción",
            kind: "area",
            def: "De forma conservada, tamaño conservado. Ecoestructura conservada. Ecogenicidad conservada (sin signos de infiltración grasa). Vasculatura portal y suprahepática de aspecto normal. No se observan imágenes nodulares.",
            hint: "Si hay esteatosis, reemplazar por: «Ecogenicidad difusamente aumentada con atenuación posterior del haz, compatible con infiltración grasa difusa (esteatosis grado …)».",
          },
          { key: "lobulo", label: "Lóbulo derecho (longitud)", kind: "num", unit: "mm", line: mm("Lóbulo derecho") },
          { key: "porta", label: "Vena porta", kind: "num", unit: "mm", hint: "Normal ≤ 13 mm.", line: mm("Vena porta") },
        ],
      },
      {
        key: "via_biliar",
        title: "VÍA BILIAR INTRAHEPÁTICA",
        hint: "Colédoco normal ≤ 6 mm (hasta 8–10 mm en colecistectomizados o mayores de 70 años). Dilatado → sospecha de obstrucción.",
        fields: [
          { key: "desc", label: "Descripción", kind: "area", def: "De aspecto normal, sin dilatación." },
          { key: "coledoco", label: "Colédoco", kind: "num", unit: "mm", def: "3", line: (v) => `Colédoco mide ${v} mm.` },
        ],
      },
      {
        key: "vesicula",
        title: "VESÍCULA BILIAR",
        hint: "Pared normal ≤ 3 mm (vesícula distendida). Litiasis → imagen hiperecogénica móvil con sombra acústica. Barro biliar → ecos declives sin sombra. Colecistitis → pared > 4 mm + dolor + líquido perivesicular.",
        fields: [
          {
            key: "desc",
            label: "Descripción",
            kind: "area",
            def: "Paredes finas. Contenido líquido homogéneo, sin imágenes litiásicas en su interior.",
          },
          { key: "pared", label: "Espesor de pared", kind: "num", unit: "mm", line: mm("Espesor parietal") },
        ],
      },
      {
        key: "pancreas",
        title: "PÁNCREAS",
        hint: "Medidas normales: cabeza ≤ 25 mm, cuerpo ≤ 20 mm, cola ≤ 25 mm. Conducto de Wirsung ≤ 2 mm. Ecogenicidad aumentada en adultos mayores (lipomatosis).",
        fields: [
          {
            key: "desc",
            label: "Descripción",
            kind: "area",
            def: "Homogéneo. Tamaño y ecogenicidad conservados. Interposición gaseosa que limita parcialmente su valoración.",
          },
          { key: "cefalico", label: "Sector cefálico", kind: "num", unit: "mm", def: "20", line: (v) => `Mide ${v} mm a nivel cefálico.` },
        ],
      },
      {
        key: "bazo",
        title: "BAZO",
        hint: "Longitud normal ≤ 120 mm (esplenomegalia > 130 mm).",
        fields: [
          { key: "desc", label: "Descripción", kind: "area", def: "Homogéneo, de tamaño conservado." },
          { key: "long", label: "Longitud", kind: "num", unit: "mm", def: "96", line: mm("Longitud") },
        ],
      },
      {
        key: "rinones",
        title: "RIÑONES",
        hint: "Longitud normal 90–120 mm cada uno. Espesor parenquimatoso ≥ 13 mm.",
        fields: [
          {
            key: "desc",
            label: "Descripción",
            kind: "area",
            def: "De forma y tamaño conservados, ecoestructura homogénea. Relación corticosinusal y corticomedular conservada, sin dilatación pielocalicial.",
          },
          { key: "rd", label: "Riñón derecho (longitud)", kind: "num", unit: "mm", line: mm("Riñón derecho") },
          { key: "ri", label: "Riñón izquierdo (longitud)", kind: "num", unit: "mm", line: mm("Riñón izquierdo") },
        ],
      },
      {
        key: "aorta",
        title: "AORTA Y RETROPERITONEO",
        hint: "Aorta abdominal normal ≤ 25 mm; > 30 mm → aneurisma.",
        fields: [
          { key: "desc", label: "Descripción", kind: "area", def: "Aorta abdominal de calibre conservado. No se observan adenomegalias retroperitoneales." },
          { key: "aorta", label: "Calibre aórtico", kind: "num", unit: "mm", line: mm("Calibre aórtico") },
        ],
      },
      {
        key: "libre",
        title: "OTROS HALLAZGOS",
        fields: [
          { key: "desc", label: "Descripción", kind: "area", def: "No se observa líquido libre en cavidad abdominal." },
        ],
      },
    ],
  },
  {
    id: "renal",
    name: "Ecografía renal",
    conclusionDef: "Ecografía renal bilateral sin hallazgos patológicos significativos.",
    sections: [
      { key: "rd", title: "RIÑÓN DERECHO", fields: kidneyFields("derecho") },
      { key: "ri", title: "RIÑÓN IZQUIERDO", fields: kidneyFields("izquierdo") },
      excretorySection,
    ],
  },
  {
    id: "renovesical",
    name: "Ecografía renovesical",
    conclusionDef: "Ecografía renovesical sin hallazgos patológicos significativos.",
    sections: [
      { key: "rd", title: "RIÑÓN DERECHO", fields: kidneyFields("derecho") },
      { key: "ri", title: "RIÑÓN IZQUIERDO", fields: kidneyFields("izquierdo") },
      bladderSection,
      excretorySection,
    ],
  },
  {
    id: "renovesical_prostatica",
    name: "Ecografía renovesical prostática",
    conclusionDef: "Ecografía renovesical prostática sin hallazgos patológicos significativos.",
    sections: [
      { key: "rd", title: "RIÑÓN DERECHO", fields: kidneyFields("derecho") },
      { key: "ri", title: "RIÑÓN IZQUIERDO", fields: kidneyFields("izquierdo") },
      bladderSection,
      {
        key: "prostata",
        title: "PRÓSTATA",
        volumeFrom: ["long", "transv", "ap"],
        hint: "Volumen normal ≤ 25–30 cc (se calcula 0,52 × long × transv × AP). 30–50 cc → hiperplasia leve; 50–80 cc → moderada; > 80 cc → severa. Peso aproximado ≈ volumen en cc.",
        fields: [
          {
            key: "desc",
            label: "Descripción",
            kind: "area",
            def: "De forma, tamaño y ecoestructura conservados. Contornos regulares y bien definidos. Ecogenicidad homogénea. No se observan nódulos ni calcificaciones. No protruye en la luz vesical.",
            hint: "Protrusión intravesical, lóbulo medio prominente o pared vesical trabeculada → hiperplasia con repercusión obstructiva.",
          },
          { key: "long", label: "Longitud", kind: "num", unit: "mm", line: mm("Longitud") },
          { key: "transv", label: "Diámetro transverso", kind: "num", unit: "mm", line: mm("Diámetro transverso") },
          { key: "ap", label: "Diámetro anteroposterior", kind: "num", unit: "mm", line: mm("Diámetro anteroposterior") },
        ],
      },
      excretorySection,
    ],
  },
];

export function templateById(id: string): ReportTemplate {
  return REPORT_TEMPLATES.find((t) => t.id === id) ?? REPORT_TEMPLATES[0];
}

export function defaultValues(t: ReportTemplate): Record<string, string> {
  const out: Record<string, string> = {};
  for (const s of t.sections) {
    for (const f of s.fields) out[`${s.key}.${f.key}`] = f.def ?? "";
  }
  return out;
}

export function ellipsoidVolumeCc(a: string, b: string, c: string): string | null {
  const [x, y, z] = [a, b, c].map((v) => Number(String(v).replace(",", ".")));
  if (!x || !y || !z) return null;
  const cc = (0.52 * x * y * z) / 1000;
  return cc.toFixed(1).replace(".", ",");
}

export type BuiltSection = { title: string; lines: string[] };

export function buildSections(
  t: ReportTemplate,
  values: Record<string, string>,
): BuiltSection[] {
  const out: BuiltSection[] = [];
  for (const s of t.sections) {
    const lines: string[] = [];
    for (const f of s.fields) {
      const raw = (values[`${s.key}.${f.key}`] ?? "").trim();
      if (!raw) continue;
      if (f.kind === "area" || f.kind === "text") {
        lines.push(raw);
      } else {
        lines.push(f.line ? f.line(raw, f.unit ?? "") : `${f.label}: ${raw} ${f.unit ?? ""}`.trim());
      }
    }
    if (s.volumeFrom) {
      const [a, b, c] = s.volumeFrom.map((k) => values[`${s.key}.${k}`] ?? "");
      const vol = ellipsoidVolumeCc(a, b, c);
      if (vol) lines.push(`Volumen prostático estimado: ${vol} cc.`);
    }
    if (lines.length) out.push({ title: s.title, lines });
  }
  return out;
}

export function buildReportText(
  t: ReportTemplate,
  values: Record<string, string>,
  conclusion: string,
): string {
  const body = buildSections(t, values)
    .map((s) => `${s.title}\n${s.lines.join(" ")}`)
    .join("\n\n");
  const concl = conclusion.trim() ? `\n\nCONCLUSIÓN\n${conclusion.trim()}` : "";
  return `${body}${concl}`;
}

export function ageFromBirthDate(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
  const b = new Date(`${iso}T00:00:00`);
  const now = new Date();
  let age = now.getFullYear() - b.getFullYear();
  const m = now.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age--;
  if (age < 0 || age > 130) return "";
  return String(age);
}
