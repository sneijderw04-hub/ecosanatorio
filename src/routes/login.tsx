import { createFileRoute, redirect, useNavigate, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Stethoscope, LogIn } from "lucide-react";

export const Route = createFileRoute("/login")({
  component: LoginPage,
  head: () => ({
    meta: [
      { title: "Acceso administrativo — Sanatorio Del Rosario" },
      { name: "robots", content: "noindex,nofollow" },
    ],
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

        <form
          onSubmit={handleSubmit}
          className="rounded-3xl bg-white border border-border shadow-soft p-6 sm:p-8 space-y-4"
        >
          <h1 className="text-xl font-semibold text-foreground">
            {mode === "login" ? "Iniciar sesión" : "Crear cuenta"}
          </h1>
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
          <button
            type="button"
            onClick={() => setMode(mode === "login" ? "signup" : "login")}
            className="w-full text-xs text-muted-foreground hover:text-foreground transition"
          >
            {mode === "login"
              ? "Primera vez: crear cuenta"
              : "Ya tengo cuenta: iniciar sesión"}
          </button>
          <p className="text-[11px] text-muted-foreground text-center">
            Solo el correo autorizado tendrá acceso al panel.
          </p>
        </form>
      </div>
    </div>
  );
}
