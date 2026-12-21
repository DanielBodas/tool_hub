import Link from "next/link";
import { ShieldAlert } from "lucide-react";
export function ToolSecurityGate({ toolName, userBlocked = false }: { toolId: string; toolName: string; userBlocked?: boolean; pinMaxLength?: number }) {
  return <div className="flex flex-1 items-center justify-center p-4">
    <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 text-center">
      <ShieldAlert className="mx-auto mb-4 text-amber-500" size={32} />
      <h1 className="text-xl font-bold">{toolName}</h1>
      <p className="my-4 text-sm text-muted-foreground">{userBlocked ? "Tu cuenta no tiene acceso a esta herramienta. Solicítaselo al administrador." : "Inicia sesión con tu cuenta autorizada."}</p>
      <Link href={userBlocked ? "/dashboard" : "/login"} className="inline-flex min-h-11 items-center rounded-xl bg-primary px-4 font-bold text-primary-foreground">{userBlocked ? "Volver al panel" : "Iniciar sesión"}</Link>
    </div>
  </div>;
}
