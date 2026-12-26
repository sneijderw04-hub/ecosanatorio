import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  ExternalLink,
  FileText,
  Image as ImageIcon,
  KeyRound,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  adminDeletePatientFile,
  adminGetPatientPortalInfo,
  adminUploadPatientFile,
  receptionGetPatientPortalInfo,
} from "@/lib/patient-portal.functions";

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

type PortalInfo = {
  patient: {
    id: string;
    name: string;
    phone: string;
    order_number: number;
  } | null;
  files: PortalFile[];
};

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

function formatShortDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function formatBytes(bytes: number) {
  if (!bytes && bytes !== 0) return "";
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("No se pudo leer el archivo."));
    reader.readAsDataURL(file);
  });
}

export function PatientFilesPanel({
  variant,
  pin,
  phone,
  patientName,
  onClose,
  onChanged,
}: {
  variant: "admin" | "reception";
  pin?: string;
  phone: string;
  patientName?: string;
  onClose?: () => void;
  onChanged?: () => void;
}) {
  const isAdmin = variant === "admin";
  const qc = useQueryClient();
  const adminInfoFn = useServerFn(adminGetPatientPortalInfo);
  const adminUploadFn = useServerFn(adminUploadPatientFile);
  const adminDeleteFn = useServerFn(adminDeletePatientFile);
  const recInfoFn = useServerFn(receptionGetPatientPortalInfo);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [inputKey, setInputKey] = useState(0);

  const phoneDigits = phone.replace(/\D/g, "");
  const queryKey = ["patient-files", variant, phoneDigits] as const;

  const infoQ = useQuery<PortalInfo>({
    queryKey,
    queryFn: async () => {
      const res =
        variant === "admin"
          ? await adminInfoFn({ data: { phone } })
          : await recInfoFn({ data: { phone, pin: pin ?? "" } });
      return res as PortalInfo;
    },
    enabled: phoneDigits.length >= 6,
    retry: false,
  });

  const handleUpload = async () => {
    if (!isAdmin) {
      toast.error("Recepción solo puede ver y descargar archivos. Para subir o eliminar, usá el panel de administración.");
      return;
    }
    if (!file) {
      toast.error("Elegí un archivo PDF o una imagen.");
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      toast.error("El archivo supera el máximo de 10 MB.");
      return;
    }
    setBusy(true);
    try {
      const dataBase64 = await readFileAsDataUrl(file);
      const base = {
        phone,
        patient_name: patientName ?? "",
        title: title.trim(),
        description: description.trim(),
        file_name: file.name,
        mime_type: file.type || "",
        data_base64: dataBase64,
      };
      const res = await adminUploadFn({ data: base });
      toast.success("Archivo subido.", {
        description: `Código de acceso del paciente: N° ${res.order_number}. Ya puede verlo en "Mis informes".`,
      });
      setTitle("");
      setDescription("");
      setFile(null);
      setInputKey((k) => k + 1);
      await qc.invalidateQueries({ queryKey });
      onChanged?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo subir el archivo.");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!isAdmin) {
      toast.error("Recepción solo puede ver y descargar archivos.");
      return;
    }
    if (!window.confirm("¿Eliminar este archivo? El paciente dejará de verlo.")) return;
    setBusy(true);
    try {
      await adminDeleteFn({ data: { id } });
      toast.success("Archivo eliminado.");
      await qc.invalidateQueries({ queryKey });
      onChanged?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo eliminar el archivo.");
    } finally {
      setBusy(false);
    }
  };

  const patient = infoQ.data?.patient ?? null;
  const files = infoQ.data?.files ?? [];

  return (
    <div className="rounded-2xl border border-border bg-white p-5">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <p className="text-sm font-semibold text-foreground flex items-center gap-1.5">
            <FileText className="size-4 text-primary-foreground" />
            Informes e imágenes
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">
            {patientName ? `${patientName} · ` : ""}
            {phone || "Sin teléfono"}
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground transition"
            aria-label="Cerrar"
          >
            <X className="size-4" />
          </button>
        )}
      </div>

      {phoneDigits.length < 6 ? (
        <p className="text-sm text-muted-foreground">
          Este paciente no tiene un teléfono válido cargado. Cargá un teléfono para poder consultar
          sus archivos.
        </p>
      ) : (
        <>
          {infoQ.isLoading ? (
            <p className="text-xs text-muted-foreground">Cargando datos del paciente…</p>
          ) : infoQ.isError ? null : patient ? (
            <p className="inline-flex items-center gap-1.5 rounded-full bg-mint/40 px-3 py-1 text-xs font-medium text-foreground">
              <KeyRound className="size-3.5" /> Código de acceso del paciente: N°{" "}
              {patient.order_number}
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              Este paciente todavía no tiene código de acceso. Se le asigna automáticamente al
              publicar su primer informe o archivo (N° de orden del 1 al 1000).
            </p>
          )}

          {isAdmin ? (
            <div className="mt-4 rounded-2xl bg-muted/60 p-4 space-y-3">
              <p className="text-sm font-medium text-foreground">Subir PDF o imagen</p>
              <div className="grid sm:grid-cols-2 gap-3">
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={200}
                  placeholder="Título (ej: Informe ecografía abdominal)"
                  className="w-full bg-white rounded-xl border border-border px-3.5 py-2.5 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/15 transition"
                />
                <input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  maxLength={500}
                  placeholder="Descripción breve (opcional)"
                  className="w-full bg-white rounded-xl border border-border px-3.5 py-2.5 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/15 transition"
                />
              </div>
              <input
                key={inputKey}
                type="file"
                accept=".pdf,application/pdf,image/png,image/jpeg,image/webp,image/gif"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="block w-full cursor-pointer text-sm text-muted-foreground file:mr-3 file:rounded-full file:border-0 file:bg-primary/25 file:px-4 file:py-2 file:text-sm file:font-medium file:text-foreground hover:file:bg-primary/40"
              />
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handleUpload}
                  disabled={!file || busy}
                  className="inline-flex items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-4 py-2 text-sm font-medium shadow-soft hover:brightness-105 transition disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Upload className="size-4" /> {busy ? "Subiendo…" : "Subir archivo"}
                </button>
                {file && (
                  <span className="text-xs text-muted-foreground truncate max-w-[240px]">
                    {file.name}
                  </span>
                )}
              </div>
            </div>
          ) : (
            <p className="mt-4 rounded-2xl bg-sky/30 px-4 py-3 text-xs text-muted-foreground">
              Modo recepción: solo podés consultar y descargar los archivos. Para subir o eliminar
              informes, hacelo desde el panel de administración.
            </p>
          )}

          <div className="mt-4">
            {infoQ.isLoading ? (
              <p className="text-sm text-muted-foreground">Cargando archivos…</p>
            ) : infoQ.isError ? (
              <p className="text-sm text-destructive">
                {infoQ.error instanceof Error
                  ? infoQ.error.message
                  : "No se pudieron cargar los archivos."}
              </p>
            ) : files.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Todavía no hay archivos cargados para este paciente.
              </p>
            ) : (
              <ul className="space-y-2">
                {files.map((f) => (
                  <li
                    key={f.id}
                    className="flex items-center gap-3 rounded-xl border border-border p-2.5"
                  >
                    {f.kind === "image" && f.url ? (
                      <img
                        src={f.url}
                        alt={f.title || f.file_name}
                        className="size-11 rounded-lg object-cover bg-muted/60 shrink-0"
                      />
                    ) : (
                      <div className="size-11 rounded-lg bg-mint/40 grid place-items-center shrink-0">
                        {f.kind === "image" ? (
                          <ImageIcon className="size-5 text-foreground/70" />
                        ) : (
                          <FileText className="size-5 text-foreground/70" />
                        )}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-foreground truncate">
                        {f.title || f.file_name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {f.kind === "pdf" ? "PDF" : "Imagen"} · {formatBytes(f.size_bytes)} ·{" "}
                        {formatShortDate(f.uploaded_at)}
                      </p>
                      {f.description && (
                        <p className="text-xs text-muted-foreground truncate">{f.description}</p>
                      )}
                    </div>
                    {f.url && (
                      <a
                        href={f.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="shrink-0 inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1.5 text-xs font-medium hover:bg-muted transition"
                        title="Ver archivo"
                      >
                        <ExternalLink className="size-3.5" /> Ver / descargar
                      </a>
                    )}
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => handleDelete(f.id)}
                        disabled={busy}
                        className="shrink-0 text-busy-foreground/80 hover:text-busy-foreground disabled:opacity-40 transition"
                        aria-label="Eliminar archivo"
                        title="Eliminar archivo"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}
