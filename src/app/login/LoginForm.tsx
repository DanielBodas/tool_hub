"use client";

import { signIn } from "next-auth/react";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, KeyRound, LayoutGrid, ShieldCheck } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";

const destination = "/dashboard";
type Method = "google" | "pin";

function GoogleMark() {
  return <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18c-.75 1.48-1.18 3.15-1.18 4.93s.43 3.45 1.18 4.93l3.66-2.84z" />
    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.18 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
  </svg>;
}

export function LoginForm() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [method, setMethod] = useState<Method>("google");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  function select(next: Method) {
    setMethod(next);
    setError("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    try {
      if (method === "google") {
        await signIn("google", { callbackUrl: destination });
        return;
      }
      const result = await signIn("credentials", { code, redirect: false, callbackUrl: destination });
      if (!result?.ok || result.error) {
        setError(result?.error === "CredentialsSignin" ? "El código no es correcto." : "No se pudo entrar. Vuelve a intentarlo.");
        setPending(false);
        return;
      }
      router.replace(destination);
      router.refresh();
    } catch {
      setError("No se pudo conectar. Vuelve a intentarlo.");
      setPending(false);
    }
  }

  return (
    <div className="hub-entry">
      <div className="hub-entry-grid">
        <section className="hub-banner hub-entry-intro" aria-labelledby="hub-entry-title">
          <div className="hub-banner-orbit" aria-hidden="true" />
          <span className="hub-banner-label"><LayoutGrid size={14} aria-hidden="true" /> Un espacio, tus herramientas</span>
          <div className="hub-entry-message">
            <BrandLogo className="hub-entry-logo" aria-hidden="true" />
            <h1 id="hub-entry-title">Tu espacio<br className="hub-desktop-break" /> de trabajo</h1>
            <p>Entra y abre la herramienta que necesitas.</p>
          </div>
        </section>

        <section className="hub-surface hub-entry-access" aria-labelledby="hub-access-title">
          <div>
            <h2 id="hub-access-title">Entrar en ToolHub</h2>
            <p className="hub-subtle">Elige cómo iniciar sesión.</p>
          </div>
          <div className="hub-segments" role="group" aria-label="Método de acceso">
            <button type="button" aria-pressed={method === "google"} disabled={pending} onClick={() => select("google")}><GoogleMark /> Google</button>
            <button type="button" aria-pressed={method === "pin"} disabled={pending} onClick={() => select("pin")}><KeyRound size={17} aria-hidden="true" /> Código</button>
          </div>

          <form onSubmit={submit} className="hub-entry-form" aria-busy={pending}>
            <div className="hub-entry-field">
              {method === "pin" ? <>
                <label htmlFor="hub-entry-code">Código de acceso</label>
                <input id="hub-entry-code" className="hub-input" type="password" autoComplete="current-password"
                  value={code} onChange={(event) => { setCode(event.target.value); setError(""); }}
                  disabled={pending} required aria-invalid={!!error} aria-describedby={error ? "hub-entry-error" : undefined} />
              </> : <p className="hub-subtle">Usa la cuenta de Google que ya tiene acceso a tus herramientas.</p>}
            </div>
            {error && <p id="hub-entry-error" role="alert" className="hub-entry-error">{error}</p>}
            <button className="hub-primary" type="submit" disabled={pending}>
              {pending ? (method === "google" ? "Abriendo Google…" : "Comprobando…") : (method === "google" ? "Entrar con Google" : "Entrar con código")}
              <ArrowRight size={17} aria-hidden="true" />
            </button>
          </form>
          <p className="hub-access-note"><ShieldCheck size={16} aria-hidden="true" /> Acceso privado</p>
        </section>
      </div>
    </div>
  );
}
