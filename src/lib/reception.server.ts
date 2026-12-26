// Utilidades server-only para el PIN de recepción.
import { getRequest } from "@tanstack/react-start/server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export const RECEPTION_PIN_FALLBACK = "2000";
export const RECEPTION_PIN_KEY = "reception_pin";

type AttemptState = { failures: number; resetAt: number; blockedUntil: number };
const attempts = new Map<string, AttemptState>();
const MAX_FAILURES = 10;
const WINDOW_MS = 15 * 60 * 1000;
const BLOCK_MS = 15 * 60 * 1000;

function clientKey(): string {
  try {
    const request = getRequest();
    const headers = request?.headers;
    const forwarded = headers?.get("x-forwarded-for")?.split(",")[0]?.trim();
    return forwarded || headers?.get("cf-connecting-ip") || headers?.get("x-real-ip") || "local";
  } catch {
    return "local";
  }
}

export async function getReceptionPinSetting(): Promise<string> {
  const { data, error } = await supabaseAdmin
    .from("app_settings")
    .select("value")
    .eq("key", RECEPTION_PIN_KEY)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data?.value ?? "").trim() || RECEPTION_PIN_FALLBACK;
}

export async function setReceptionPinSetting(pin: string): Promise<void> {
  const clean = pin.trim();
  if (!/^\d{4,8}$/.test(clean)) {
    throw new Error("El PIN debe tener entre 4 y 8 dígitos.");
  }
  const { error } = await supabaseAdmin.from("app_settings").upsert(
    {
      key: RECEPTION_PIN_KEY,
      value: clean,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "key" },
  );
  if (error) throw new Error(error.message);
}

export async function assertReceptionPin(pin: string): Promise<void> {
  const key = clientKey();
  const now = Date.now();
  const state = attempts.get(key);
  if (state && state.blockedUntil > now) {
    const minutes = Math.ceil((state.blockedUntil - now) / 60000);
    throw new Error(`Demasiados intentos de PIN. Esperá ${minutes} minuto(s) e intentá de nuevo.`);
  }
  if (state && state.resetAt <= now) attempts.delete(key);

  const expected = await getReceptionPinSetting();
  const provided = (pin ?? "").trim();
  if (!provided || provided !== expected) {
    const prev = attempts.get(key) ?? { failures: 0, resetAt: now + WINDOW_MS, blockedUntil: 0 };
    prev.failures += 1;
    if (prev.failures >= MAX_FAILURES) {
      prev.blockedUntil = now + BLOCK_MS;
      prev.failures = 0;
      prev.resetAt = now + WINDOW_MS;
    }
    attempts.set(key, prev);
    throw new Error("PIN de recepción incorrecto.");
  }
  attempts.delete(key);
}
