// Compresión de imágenes (logo e imágenes del anexo) antes de guardarlas en el
// snapshot del informe. Se ejecuta en el navegador (canvas) justo al guardar/publicar.

export async function compressImageDataUrl(
  dataUrl: string,
  opts: { maxWidth: number; maxHeight: number; quality?: number; background?: string },
): Promise<string> {
  if (!dataUrl || !dataUrl.startsWith("data:image/")) return dataUrl ?? "";
  if (typeof document === "undefined") return dataUrl;

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("No se pudo cargar la imagen."));
      el.src = dataUrl;
    });

    const naturalW = img.naturalWidth || img.width;
    const naturalH = img.naturalHeight || img.height;
    if (!naturalW || !naturalH) return dataUrl;

    const scale = Math.min(1, opts.maxWidth / naturalW, opts.maxHeight / naturalH);
    const w = Math.max(1, Math.round(naturalW * scale));
    const h = Math.max(1, Math.round(naturalH * scale));

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return dataUrl;

    ctx.fillStyle = opts.background ?? "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    const out = canvas.toDataURL("image/jpeg", opts.quality ?? 0.8);
    // Si por alguna razón el canvas devolvió algo vacío, conservamos la original.
    return out.startsWith("data:image/jpeg") ? out : dataUrl;
  } catch {
    return dataUrl;
  }
}

export function compressReportLogo(dataUrl: string): Promise<string> {
  return compressImageDataUrl(dataUrl, {
    maxWidth: 800,
    maxHeight: 240,
    quality: 0.85,
    background: "#ffffff",
  });
}

export function compressReportShot(dataUrl: string): Promise<string> {
  return compressImageDataUrl(dataUrl, {
    maxWidth: 1000,
    maxHeight: 750,
    quality: 0.78,
    background: "#000000",
  });
}
