// Generador de PDF real (sin dependencias externas) para los informes ecográficos.
// Renderiza cada página A4 en un canvas (texto + logo + imágenes del anexo) y arma
// un PDF válido con esas páginas en JPEG. Se ejecuta en el navegador.

import { reportPdfFileName, type ReportSnapshot } from "@/lib/report-snapshot";

const PAGE_W = 1240; // A4 a 150 dpi
const PAGE_H = 1754;
const MARGIN_X = 96;
const MARGIN_TOP = 104;
const MARGIN_BOTTOM = 104;
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const PDF_W = 595.28;
const PDF_H = 841.89;
const FONT = 'Georgia, "Times New Roman", serif';
const TEXT_COLOR = "#14201c";
const MUTED_COLOR = "#4d6b62";
const BRAND_COLOR = "#6fc9b6";

type Shot = { src: string; caption: string };

export type GeneratedReportPdf = {
  bytes: Uint8Array;
  base64: string;
  fileName: string;
};

function formatDate(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || "—";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function createPage(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement("canvas");
  canvas.width = PAGE_W;
  canvas.height = PAGE_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("El navegador no permite generar el PDF.");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);
  ctx.textBaseline = "top";
  return { canvas, ctx };
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const out: string[] = [];
  const paragraphs = (text ?? "").replace(/\r/g, "").split("\n");
  for (const p of paragraphs) {
    if (!p.trim()) {
      out.push("");
      continue;
    }
    const words = p.trim().split(/\s+/);
    let line = "";
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width <= maxWidth || !line) {
        line = test;
      } else {
        out.push(line);
        line = word;
      }
    }
    if (line) out.push(line);
  }
  return out.length ? out : [""];
}

function fitFont(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  weight: string,
  startSize: number,
  minSize = 14,
) {
  let size = startSize;
  ctx.font = `${weight} ${size}px ${FONT}`;
  while (size > minSize && ctx.measureText(text).width > maxWidth) {
    size -= 1;
    ctx.font = `${weight} ${size}px ${FONT}`;
  }
}

function drawContain(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const scale = Math.min(w / img.naturalWidth, h / img.naturalHeight, 1);
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

type PageState = { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D };

async function renderPages(snapshot: ReportSnapshot): Promise<HTMLCanvasElement[]> {
  const [logoImg, shotImgs] = await Promise.all([
    loadImage(snapshot.letterhead?.logo ?? ""),
    Promise.all((snapshot.shots ?? []).map((s) => loadImage(s.src))),
  ]);

  const pages: PageState[] = [];
  let current = createPage();
  pages.push(current);
  let y = MARGIN_TOP;

  const bottomLimit = PAGE_H - MARGIN_BOTTOM;
  const addPage = () => {
    current = createPage();
    pages.push(current);
    y = MARGIN_TOP;
  };
  const ensureSpace = (height: number) => {
    if (y + height > bottomLimit) addPage();
  };

  // ---------- Página 1: membrete ----------
  {
    const { ctx } = current;
    const headerTop = 88;
    let textX = MARGIN_X;
    let headerBottom = headerTop;

    if (logoImg) {
      const maxLogoW = 360;
      const maxLogoH = 116;
      const scale = Math.min(maxLogoW / logoImg.naturalWidth, maxLogoH / logoImg.naturalHeight, 1);
      const lw = logoImg.naturalWidth * scale;
      const lh = logoImg.naturalHeight * scale;
      ctx.drawImage(logoImg, MARGIN_X, headerTop + (maxLogoH - lh) / 2, lw, lh);
      textX = MARGIN_X + lw + 30;
      headerBottom = Math.max(headerBottom, headerTop + maxLogoH);
    }

    const textMaxW = Math.max(260, PAGE_W - MARGIN_X - textX);
    const orgName = snapshot.letterhead?.org_name || "";
    const orgSubtitle = snapshot.letterhead?.org_subtitle || "";
    if (orgName) {
      fitFont(ctx, orgName, textMaxW, "bold", 36);
      ctx.fillStyle = TEXT_COLOR;
      ctx.fillText(orgName, textX, headerTop + 8);
      headerBottom = Math.max(headerBottom, headerTop + 54);
    }
    if (orgSubtitle) {
      fitFont(ctx, orgSubtitle, textMaxW, "normal", 22);
      ctx.fillStyle = MUTED_COLOR;
      ctx.fillText(orgSubtitle, textX, headerTop + (orgName ? 52 : 8));
      headerBottom = Math.max(headerBottom, headerTop + (orgName ? 86 : 44));
    }

    const ruleY = Math.max(headerBottom, 188) + 18;
    ctx.strokeStyle = BRAND_COLOR;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(MARGIN_X, ruleY);
    ctx.lineTo(PAGE_W - MARGIN_X, ruleY);
    ctx.stroke();
    y = ruleY + 38;
  }

  // ---------- Título del estudio ----------
  {
    const { ctx } = current;
    fitFont(ctx, snapshot.template_name.toUpperCase(), CONTENT_W, "bold", 28);
    ctx.fillStyle = TEXT_COLOR;
    ctx.fillText(snapshot.template_name.toUpperCase(), MARGIN_X, y);
    y += 48;
  }

  // ---------- Datos del paciente ----------
  {
    const { ctx } = current;
    const p = snapshot.patient;
    const rows: [string, string][] = [
      ["Paciente", p.name || "—"],
      ["DNI", p.dni || "—"],
      ["Fecha de nacimiento", p.birth ? formatDate(p.birth) : "—"],
      ["Edad", p.age ? `${p.age} años` : "—"],
      ["Sexo", p.sex || "—"],
      ["Obra social", p.insurance || "—"],
      ["Médico solicitante", p.doctor || "—"],
      ["Fecha del estudio", formatDate(p.study_date)],
    ];
    const labelW = 248;
    const valueX = MARGIN_X + 262;
    const valueW = CONTENT_W - 262;
    for (const [label, value] of rows) {
      const labelLines = wrapText(ctx, `${label}:`, labelW);
      ctx.font = `19px ${FONT}`;
      const valueLines = wrapText(ctx, value, valueW);
      const lineCount = Math.max(labelLines.length, valueLines.length);
      const rowH = lineCount * 30 + 14;
      ensureSpace(rowH);
      const { ctx: c } = current;
      const rowY = y;
      c.font = `bold 19px ${FONT}`;
      c.fillStyle = "#3c584f";
      labelLines.forEach((line, i) => c.fillText(line, MARGIN_X, rowY + i * 30 + 4));
      c.font = `20px ${FONT}`;
      c.fillStyle = TEXT_COLOR;
      valueLines.forEach((line, i) => c.fillText(line, valueX, rowY + i * 30 + 4));
      c.strokeStyle = "#e4efeb";
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(MARGIN_X, rowY + rowH - 2);
      c.lineTo(PAGE_W - MARGIN_X, rowY + rowH - 2);
      c.stroke();
      y = rowY + rowH;
    }
    y += 24;
  }

  // ---------- Secciones del informe ----------
  for (const section of snapshot.sections ?? []) {
    const { ctx } = current;
    ctx.font = `bold 22px ${FONT}`;
    const titleLines = wrapText(ctx, (section.title || "").toUpperCase(), CONTENT_W);
    ensureSpace(titleLines.length * 30 + 56);
    {
      const c = current.ctx;
      c.font = `bold 22px ${FONT}`;
      c.fillStyle = TEXT_COLOR;
      titleLines.forEach((line) => {
        c.fillText(line, MARGIN_X, y);
        y += 30;
      });
      y += 4;
    }
    const paragraph = (section.lines ?? []).join(" ").trim();
    const bodyCtx = current.ctx;
    bodyCtx.font = `20.5px ${FONT}`;
    const bodyLines = wrapText(bodyCtx, paragraph, CONTENT_W);
    for (const line of bodyLines) {
      ensureSpace(32);
      const c = current.ctx;
      c.font = `20.5px ${FONT}`;
      c.fillStyle = TEXT_COLOR;
      c.fillText(line, MARGIN_X, y);
      y += 32;
    }
    y += 20;
  }

  // ---------- Firma ----------
  {
    const lh = snapshot.letterhead;
    const signLines = [lh.closing, lh.sign_doctor, lh.sign_license, lh.sign_area]
      .map((v) => (v ?? "").trim())
      .filter(Boolean);
    if (signLines.length > 0) {
      const signW = 340;
      const blockH = 40 + signLines.length * 31;
      ensureSpace(blockH + 24);
      y += 44;
      const c = current.ctx;
      const right = PAGE_W - MARGIN_X - 20;
      c.strokeStyle = TEXT_COLOR;
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(right - signW, y);
      c.lineTo(right, y);
      c.stroke();
      y += 14;
      c.textAlign = "center";
      signLines.forEach((line, i) => {
        fitFont(c, line, signW + 90, i === 1 ? "bold" : "normal", 21, 15);
        c.fillStyle = TEXT_COLOR;
        c.fillText(line, right - signW / 2, y);
        y += 31;
      });
      c.textAlign = "left";
    }
  }

  // ---------- Anexo de imágenes (hoja aparte) ----------
  const usedShots: Shot[] = (snapshot.shots ?? []).filter((s) => !!s.src);
  if (usedShots.length > 0) {
    addPage();
    const { ctx } = current;
    ctx.textAlign = "center";
    ctx.font = `bold 28px ${FONT}`;
    ctx.fillStyle = TEXT_COLOR;
    ctx.fillText("ANEXO ECOGRÁFICO", PAGE_W / 2, y);
    y += 50;
    ctx.font = `21px ${FONT}`;
    const patientLine = `${snapshot.patient?.name || "Paciente"}${
      snapshot.patient?.dni ? ` — DNI: ${snapshot.patient.dni}` : ""
    }`;
    ctx.fillText(patientLine, PAGE_W / 2, y);
    y += 34;
    ctx.font = `19px ${FONT}`;
    ctx.fillStyle = MUTED_COLOR;
    ctx.fillText(
      `${snapshot.template_name} · ${formatDate(snapshot.patient?.study_date ?? "")}`,
      PAGE_W / 2,
      y,
    );
    y += 46;
    ctx.textAlign = "left";

    const colGap = 40;
    const cellW = (CONTENT_W - colGap) / 2;
    const cellH = 420;
    const captionBlockH = 72;
    const rowGap = 34;

    for (let row = 0; row < Math.ceil(usedShots.length / 2); row++) {
      if (y + cellH + captionBlockH > PAGE_H - MARGIN_BOTTOM - 30) {
        addPage();
      }
      const c = current.ctx;
      for (let col = 0; col < 2; col++) {
        const index = row * 2 + col;
        const shot = usedShots[index];
        if (!shot) continue;
        const x = MARGIN_X + col * (cellW + colGap);
        c.fillStyle = "#000000";
        c.fillRect(x, y, cellW, cellH);
        c.strokeStyle = TEXT_COLOR;
        c.lineWidth = 2;
        c.strokeRect(x, y, cellW, cellH);
        const img = shotImgs[(snapshot.shots ?? []).findIndex((s) => s.src === shot.src && s.caption === shot.caption)];
        if (img) {
          drawContain(c, img, x + 8, y + 8, cellW - 16, cellH - 16);
        }
        c.textAlign = "center";
        c.fillStyle = TEXT_COLOR;
        let caption = `${index + 1}. ${shot.caption || "—"}`;
        fitFont(c, caption, cellW - 12, "normal", 19, 14);
        let captionLines = wrapText(c, caption, cellW - 12).slice(0, 2);
        if (captionLines.length === 0) captionLines = [""];
        captionLines.forEach((line, lineIdx) => {
          c.font = `19px ${FONT}`;
          c.fillText(line, x + cellW / 2, y + cellH + 16 + lineIdx * 28);
        });
        c.textAlign = "left";
        caption = "";
      }
      y += cellH + captionBlockH + rowGap;
    }

    const footer = [snapshot.letterhead?.org_subtitle, snapshot.letterhead?.org_name]
      .map((v) => (v ?? "").trim())
      .filter(Boolean)
      .join(" — ");
    if (footer) {
      const c = current.ctx;
      c.textAlign = "center";
      c.font = `18px ${FONT}`;
      c.fillStyle = MUTED_COLOR;
      c.fillText(footer, PAGE_W / 2, PAGE_H - 76);
      c.textAlign = "left";
    }
  }

  return pages.map((p) => p.canvas);
}

function asciiBytes(str: string): Uint8Array {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) out[i] = str.charCodeAt(i) & 0xff;
  return out;
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.includes(",") ? (dataUrl.split(",").pop() ?? "") : dataUrl;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    const slice = bytes.subarray(i, i + chunk);
    let part = "";
    for (let j = 0; j < slice.length; j++) part += String.fromCharCode(slice[j]);
    binary += part;
  }
  return btoa(binary);
}

function buildPdfFromJpegs(jpegs: Uint8Array[]): Uint8Array {
  const chunks: Uint8Array[] = [];
  let offset = 0;
  const write = (data: string | Uint8Array) => {
    const bytes = typeof data === "string" ? asciiBytes(data) : data;
    chunks.push(bytes);
    offset += bytes.length;
  };
  const offsets: number[] = [];
  const beginObj = (num: number) => {
    offsets[num] = offset;
    write(`${num} 0 obj\n`);
  };
  const endObj = () => write("endobj\n");

  write(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  const count = jpegs.length;
  const totalObjs = 2 + count * 3;

  beginObj(1);
  write("<< /Type /Catalog /Pages 2 0 R >>\n");
  endObj();

  const kids = jpegs.map((_, i) => `${3 + i * 3} 0 R`).join(" ");
  beginObj(2);
  write(`<< /Type /Pages /Kids [${kids}] /Count ${count} >>\n`);
  endObj();

  jpegs.forEach((jpeg, i) => {
    const pageNum = 3 + i * 3;
    const contentNum = pageNum + 1;
    const imgNum = pageNum + 2;

    beginObj(pageNum);
    write(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PDF_W} ${PDF_H}] /Resources << /XObject << /Im0 ${imgNum} 0 R >> >> /Contents ${contentNum} 0 R >>\n`,
    );
    endObj();

    const content = `q ${PDF_W} 0 0 ${PDF_H} 0 0 cm /Im0 Do Q\n`;
    beginObj(contentNum);
    write(`<< /Length ${content.length} >>\nstream\n${content}endstream\n`);
    endObj();

    beginObj(imgNum);
    write(
      `<< /Type /XObject /Subtype /Image /Width ${PAGE_W} /Height ${PAGE_H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
    );
    write(jpeg);
    write("\nendstream\n");
    endObj();
  });

  const xrefOffset = offset;
  write(`xref\n0 ${totalObjs + 1}\n`);
  write("0000000000 65535 f \n");
  for (let i = 1; i <= totalObjs; i++) {
    write(`${String(offsets[i] ?? 0).padStart(10, "0")} 00000 n \n`);
  }
  write(`trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const chunk of chunks) {
    out.set(chunk, pos);
    pos += chunk.length;
  }
  return out;
}

export async function generateReportPdf(snapshot: ReportSnapshot): Promise<GeneratedReportPdf> {
  if (typeof document === "undefined") {
    throw new Error("El PDF solo se puede generar desde el navegador.");
  }
  const canvases = await renderPages(snapshot);
  const jpegs = canvases.map((canvas) => dataUrlToBytes(canvas.toDataURL("image/jpeg", 0.82)));
  const bytes = buildPdfFromJpegs(jpegs);
  return {
    bytes,
    base64: bytesToBase64(bytes),
    fileName: reportPdfFileName(snapshot),
  };
}

export async function downloadReportPdf(snapshot: ReportSnapshot): Promise<{
  fileName: string;
  byteLength: number;
}> {
  const pdf = await generateReportPdf(snapshot);
  const buffer = new ArrayBuffer(pdf.bytes.byteLength);
  new Uint8Array(buffer).set(pdf.bytes);
  const blob = new Blob([buffer], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = pdf.fileName;
  a.rel = "noopener";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 1500);
  return { fileName: pdf.fileName, byteLength: pdf.bytes.byteLength };
}

export function reportReadyWhatsAppUrl(opts: {
  phone: string;
  name: string;
  studyName: string;
  orderNumber: number;
}): string {
  const digits = (opts.phone ?? "").replace(/\D/g, "");
  const international = digits.startsWith("54") ? digits : `549${digits}`;
  const greeting = opts.name ? `Hola ${opts.name}` : "Hola";
  const text = `${greeting}, ya está disponible tu informe de ${opts.studyName} en "Mis informes".\n\nIngresá a https://ecosanatorio.lovable.app/?portal=1 con tu teléfono y tu N° de orden: ${opts.orderNumber}.`;
  return `https://wa.me/${international}?text=${encodeURIComponent(text)}`;
}
