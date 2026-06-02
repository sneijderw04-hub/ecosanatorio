import { createFileRoute, redirect, useNavigate, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { toast } from "sonner";
import { Stethoscope, LogIn } from "lucide-react";

const AUTHORIZED_EMAIL = "tecalderete@gmail.com";

export const Route = createFileRoute("/login")({
  component: LoginPage,
  head: () => ({
    meta: [
      { title: "Acceso administrativo — Sanatorio Del Rosario" },
      {
        name: "description",
        content:
          "Panel de acceso restringido para el personal administrativo de Sanatorio Del Rosario.",
      },
      { property: "og:title", content: "Acceso administrativo — Sanatorio Del Rosario" },
      {
        property: "og:description",
        content:
          "Panel de acceso restringido para el personal administrativo de Sanatorio Del Rosario.",
      },
      { property: "og:url", content: "https://ecosanatorio.lovable.app/login" },
      { name: "robots", content: "noindex,nofollow" },
    ],
    links: [{ rel: "canonical", href: "https://ecosanatorio.lovable.app/login" }],
  }),
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (data.session) throw redirect({ to: "/admin" });
  },
});

function LoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (mode === "signup") {
        if (email.trim().toLowerCase() !== AUTHORIZED_EMAIL) {
          throw new Error("Este correo no está autorizado para crear una cuenta.");
        }
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin + "/admin" },
        });
        if (error) throw error;
        toast.success("Cuenta creada. Iniciá sesión.");
        setMode("login");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        navigate({ to: "/admin" });
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Error inesperado";
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setLoading(true);
    try {
      const result = await lovable.auth.signInWithOAuth("google", {
        redirect_uri: window.location.origin + "/admin",
      });
      if (result.error) throw new Error(result.error.message ?? "No se pudo iniciar sesión con Google");
      if (result.redirected) return;
      navigate({ to: "/admin" });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Error inesperado";
      toast.error(message);
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-white flex items-center justify-center px-5">
      <div className="w-full max-w-md">
        <Link to="/" className="flex items-center gap-2.5 justify-center mb-6">
          <div className="size-10 rounded-xl bg-primary/30 flex items-center justify-center">
            <Stethoscope className="size-5 text-primary-foreground" strokeWidth={2.2} />
          </div>
          <div className="leading-tight">
            <p className="font-semibold text-foreground">Sanatorio Del Rosario</p>
            <p className="text-[11px] text-muted-foreground">Panel administrativo</p>
          </div>
        </Link>

        <div className="rounded-3xl bg-white border border-border shadow-soft p-6 sm:p-8 space-y-4">
          <h1 className="text-xl font-semibold text-foreground">
            {mode === "login" ? "Iniciar sesión" : "Crear cuenta administrativa"}
          </h1>

          <button
            type="button"
            onClick={handleGoogle}
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-white border border-border px-6 py-3 text-sm font-medium text-foreground hover:bg-muted transition disabled:opacity-50"
          >
            <svg className="size-4" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.99.66-2.25 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
              <path fill="#FBBC05" d="M5.84 14.1A6.94 6.94 0 0 1 5.47 12c0-.73.13-1.44.36-2.1V7.07H2.18A11 11 0 0 0 1 12c0 1.77.42 3.45 1.18 4.93l3.66-2.83z"/>
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.83C6.71 7.31 9.14 5.38 12 5.38z"/>
            </svg>
            Continuar con Google
          </button>

          <div className="relative flex items-center gap-3 text-[11px] text-muted-foreground">
            <span className="flex-1 h-px bg-border" />
            o con email
            <span className="flex-1 h-px bg-border" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <label className="block">
              <span className="text-sm font-medium text-foreground mb-1.5 block">Email</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-white rounded-xl border border-border px-3.5 py-2.5 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/15 transition"
              />
            </label>
            <label className="block">
              <span className="text-sm font-medium text-foreground mb-1.5 block">Contraseña</span>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-white rounded-xl border border-border px-3.5 py-2.5 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/15 transition"
              />
            </label>
            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-primary text-primary-foreground px-6 py-3 text-sm font-semibold shadow-soft hover:brightness-105 transition disabled:opacity-50"
            >
              <LogIn className="size-4" />
              {loading ? "Procesando…" : mode === "login" ? "Entrar" : "Crear cuenta"}
            </button>
          </form>

          <button
            type="button"
            onClick={() => setMode(mode === "login" ? "signup" : "login")}
            className="w-full text-xs text-muted-foreground hover:text-foreground transition"
          >
            {mode === "login"
              ? "Configuración inicial: crear cuenta administrativa"
              : "Ya tengo cuenta: iniciar sesión"}
          </button>
          <p className="text-[11px] text-muted-foreground text-center">
            Acceso restringido. Solo el correo autorizado puede administrar el sistema.
          </p>
        </div>
      </div>
    </div>
  );
}
