"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Users, ShieldCheck, Database, UserRound, Plus, Trash2, Check, Eye, Save, AlertTriangle, ChevronRight, Settings, X } from "lucide-react";
import type { AccessPolicy, DataMode } from "@/lib/access-policy";

type Tool = { id: string; name: string; category: string };
type Confirmation = { kind: "mode" } | { kind: "remove"; email: string };
const button = "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-semibold transition disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";
const surface = "min-w-0 rounded-2xl border border-border bg-card";
const modeName = (mode: DataMode) => mode === "shared" ? "Compartido" : "Individual";

export default function AdminAccess({ initial, registry, adminEmail, preview }: { initial: AccessPolicy; registry: Tool[]; adminEmail: string; preview: boolean }) {
  const normalize = (p: AccessPolicy): AccessPolicy => ({
    ...p, tools: registry.map(t => p.tools.find(x => x.id === t.id) ?? { id: t.id, mode: "individual", version: 0 }),
  });
  const [saved, setSaved] = useState(() => normalize(initial));
  const [draft, setDraft] = useState(() => normalize(initial));
  const [active, setActive] = useState<"users" | "tools">("users");
  const [selected, setSelected] = useState(draft.users.find(u => u.email !== adminEmail)?.email || "");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState<Confirmation | null>(null);
  const visibleUsers = draft.users.filter(u => u.email !== adminEmail);
  const editing = visibleUsers.find(u => u.email === selected);
  const dirty = JSON.stringify(saved) !== JSON.stringify(draft);
  const modeChanges = useMemo(() => draft.tools.filter(t => t.mode !== (saved.tools.find(x => x.id === t.id)?.mode ?? "shared")), [draft.tools, saved.tools]);

  function clearFeedback() { setError(""); setStatus(""); }
  function add() {
    const value = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) || value.length > 254 || value.endsWith(".invalid")) { setError("Introduce un correo válido."); return; }
    if (value === adminEmail) { setError("Tu cuenta ya tiene acceso completo."); return; }
    if (!draft.users.some(u => u.email === value)) setDraft(p => ({ ...p, users: [...p.users, { email: value, tools: [] }] }));
    setSelected(value); setEmail(""); clearFeedback();
  }
  function toggle(id: string) {
    setDraft(p => ({ ...p, users: p.users.map(u => u.email === selected ? { ...u, tools: u.tools.includes(id) ? u.tools.filter(x => x !== id) : [...u.tools, id] } : u) }));
    clearFeedback();
  }
  function mode(id: string, value: DataMode) {
    setDraft(p => ({ ...p, tools: p.tools.map(t => t.id === id ? { ...t, mode: value } : t) }));
    clearFeedback();
  }
  function remove(emailToRemove: string) {
    const remaining = visibleUsers.filter(u => u.email !== emailToRemove);
    setDraft(p => ({ ...p, users: p.users.filter(u => u.email !== emailToRemove) }));
    setSelected(remaining[0]?.email ?? ""); setConfirm(null); clearFeedback();
  }
  function discard() {
    setDraft(saved);
    if (!saved.users.some(u => u.email === selected)) setSelected(saved.users.find(u => u.email !== adminEmail)?.email ?? "");
    clearFeedback();
  }
  async function save() {
    setConfirm(null); setBusy(true); clearFeedback();
    try {
      const response = await fetch("/api/admin/access", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(draft) });
      const data = await response.json();
      if (!response.ok) throw Error(data.error || "No se pudo guardar.");
      setSaved(normalize(data)); setDraft(normalize(data)); setStatus("Configuración guardada.");
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo guardar."); }
    finally { setBusy(false); }
  }

  return <div className="mx-auto w-full max-w-5xl min-w-0 space-y-3 px-3 py-4 sm:px-6 sm:py-5">
    <div className="flex min-w-0 items-center justify-between gap-2">
      <Link href="/dashboard" className="inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground"><ArrowLeft size={15} aria-hidden="true"/> Panel</Link>
      <span className={"shrink-0 rounded-lg border px-2.5 py-1 text-[11px] font-semibold " + (preview ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300" : "border-green-500/30 bg-green-500/10 text-green-700 dark:text-green-300")}>{preview ? "Validación" : "Producción"}</span>
    </div>

    <div className="flex min-w-0 items-center gap-3">
      <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Settings size={23} aria-hidden="true"/></div>
      <div className="min-w-0"><h1 className="text-xl font-bold tracking-tight sm:text-2xl">Configuración</h1><p className="text-xs text-muted-foreground sm:text-sm">Usuarios, permisos y datos de ToolHub.</p></div>
    </div>
    <div className={surface + " flex items-center gap-3 p-3"}>
      <ShieldCheck className="shrink-0 text-primary" size={21} aria-hidden="true"/>
      <div className="min-w-0 flex-1"><strong className="block text-sm">Tu cuenta · Administrador</strong><span className="block break-all text-xs text-muted-foreground">{preview ? "Sesión privada de validación" : adminEmail}</span></div>
      <span className="shrink-0 rounded-lg bg-green-500/10 px-2 py-1 text-[11px] font-semibold text-green-700 dark:text-green-300">Acceso completo</span>
    </div>

    <div className="hub-segments" role="group" aria-label="Sección de configuración">
      <button type="button" aria-pressed={active === "users"} onClick={() => setActive("users")}><Users size={17}/> Usuarios <span className="rounded bg-muted px-1.5 text-[10px] tabular-nums">{visibleUsers.length}</span></button>
      <button type="button" aria-pressed={active === "tools"} onClick={() => setActive("tools")}><Database size={17}/> Datos por minitool</button>
    </div>

    {active === "users" ? <div className="grid min-w-0 items-start gap-3 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.3fr)]">
      <section className={surface + " space-y-3 p-3 sm:p-4"}>
        <h2 className="text-sm font-bold">Personas autorizadas</h2>
        <form className="space-y-1.5" onSubmit={e => { e.preventDefault(); add(); }}>
          <label htmlFor="admin-user-email" className="block text-xs font-medium text-muted-foreground">Añadir correo de Google</label>
          <div className="flex min-w-0 items-center gap-2">
            <input id="admin-user-email" type="email" placeholder="correo@gmail.com" value={email} onChange={e => setEmail(e.target.value)} className="hub-input" disabled={busy} required/>
            <button type="submit" disabled={busy || !email.trim()} aria-label="Añadir usuario" title="Añadir usuario" className={button + " h-11 shrink-0 bg-primary text-primary-foreground"}><Plus size={19}/><span className="hidden sm:inline">Añadir</span></button>
          </div>
        </form>
        {visibleUsers.length > 0 ? <>
          <div className="md:hidden">
            <label htmlFor="admin-selected-user" className="mb-1.5 block text-xs font-medium text-muted-foreground">Usuario seleccionado</label>
            <select id="admin-selected-user" className="hub-input" value={editing?.email ?? ""} onChange={e => setSelected(e.target.value)}>
              {!editing && <option value="">Seleccionar usuario</option>}
              {visibleUsers.map(u => <option key={u.email} value={u.email}>{u.email}</option>)}
            </select>
          </div>
          <div className="hidden max-h-[50dvh] space-y-1.5 overflow-y-auto md:block">
            {visibleUsers.map(u => <button key={u.email} aria-pressed={selected === u.email} onClick={() => setSelected(u.email)} className={"flex w-full min-w-0 items-center gap-2 rounded-xl border p-2.5 text-left transition " + (selected === u.email ? "border-primary/50 bg-primary/5" : "border-border hover:bg-muted/50")}>
              <span className={"grid size-9 shrink-0 place-items-center rounded-lg " + (selected === u.email ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground")}><UserRound size={17}/></span>
              <span className="min-w-0 flex-1"><strong className="block break-all text-xs sm:text-sm">{u.email}</strong><span className="text-xs text-muted-foreground">{u.tools.length} de {registry.length} herramientas</span></span>
              {selected === u.email ? <Check size={17} className="shrink-0 text-primary"/> : <ChevronRight size={15} className="shrink-0 text-muted-foreground"/>}
            </button>)}
          </div>
        </> : <div className="rounded-xl border border-dashed border-border px-3 py-5 text-center"><Users className="mx-auto mb-2 text-muted-foreground" size={22}/><p className="text-sm font-medium">Sin usuarios adicionales</p><p className="mt-1 text-xs text-muted-foreground">Añade un correo para darle acceso.</p></div>}
      </section>

      <section className={surface + " overflow-hidden"}>
        {editing ? <>
          <div className="flex min-w-0 items-center justify-between gap-2 border-b border-border p-3 sm:p-4">
            <div className="min-w-0"><h2 className="text-sm font-bold break-all">{editing.email}</h2><p className="text-xs text-muted-foreground">{editing.tools.length} de {registry.length} minitools habilitadas</p></div>
            <button type="button" disabled={busy} aria-label="Retirar accesos del usuario" title="Retirar accesos" className={button + " min-w-10 shrink-0 border border-red-500/20 bg-red-500/10 text-red-600 dark:text-red-400"} onClick={() => setConfirm({ kind: "remove", email: editing.email })}><Trash2 size={17}/></button>
          </div>
          <div className="divide-y divide-border">
            {registry.map(t => {
              const granted = editing.tools.includes(t.id);
              const individual = saved.tools.find(x => x.id === t.id)?.mode === "individual";
              const canInspect = individual && granted && saved.users.some(u => u.email === editing.email && u.tools.includes(t.id));
              return <div key={t.id} className={"flex min-w-0 items-center gap-2 px-3 py-2.5 sm:px-4 " + (granted ? "bg-primary/[0.025]" : "")}>
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                  <input type="checkbox" className="size-5 shrink-0 accent-primary" checked={granted} disabled={busy} onChange={() => toggle(t.id)}/>
                  <span className="min-w-0 flex-1"><span className="block text-sm font-medium leading-tight">{t.name}</span><span className={"block text-[11px] " + (granted ? "text-primary" : "text-muted-foreground")}>{granted ? "Acceso permitido" : "Sin acceso"}</span></span>
                </label>
                {canInspect && <Link href={"/tools/" + t.id + "?viewAs=" + encodeURIComponent(editing.email)} className={button + " shrink-0 border border-border text-primary"} title="Consultar espacio individual en solo lectura" aria-label={"Consultar espacio de " + editing.email + " en " + t.name}><Eye size={16}/><span className="hidden sm:inline">Consultar</span></Link>}
              </div>;
            })}
          </div>
        </> : <div className="grid min-h-40 place-items-center p-4 text-center"><div><ShieldCheck size={24} className="mx-auto mb-2 text-muted-foreground"/><h2 className="text-sm font-semibold">Accesos por persona</h2><p className="mt-1 text-xs text-muted-foreground">Selecciona o añade un usuario para configurar sus herramientas.</p></div></div>}
      </section>
    </div> : <section className={surface + " divide-y divide-border overflow-hidden"}>
      <div className="p-3 sm:p-4"><h2 className="text-sm font-bold">Modo de almacenamiento</h2><p className="mt-1 text-xs text-muted-foreground">Elige si cada minitool comparte los datos o los separa por usuario.</p></div>
      {registry.map(t => {
        const value = draft.tools.find(x => x.id === t.id)?.mode ?? "shared";
        const pending = modeChanges.some(x => x.id === t.id);
        const assigned = visibleUsers.filter(u => u.tools.includes(t.id)).length;
        return <div key={t.id} className="grid min-w-0 gap-2.5 p-3 sm:grid-cols-[minmax(0,1fr)_minmax(12rem,15.5rem)] sm:items-center sm:px-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className={"grid size-10 shrink-0 place-items-center rounded-xl " + (value === "shared" ? "bg-sky-500/10 text-sky-700 dark:text-sky-300" : "bg-violet-500/10 text-violet-700 dark:text-violet-300")}>{value === "shared" ? <Users size={20}/> : <UserRound size={20}/>}</span>
            <div className="min-w-0"><h3 className="text-sm font-semibold">{t.name}</h3><p className="text-xs text-muted-foreground">{assigned} {assigned === 1 ? "usuario autorizado" : "usuarios autorizados"}{pending && <span className="ml-1.5 font-semibold text-amber-700 dark:text-amber-300">· Cambio pendiente</span>}</p></div>
          </div>
          <div className="hub-segments" role="group" aria-label={"Modo de datos de " + t.name}>
            <button type="button" disabled={busy} aria-pressed={value === "shared"} onClick={() => mode(t.id, "shared")}><Users size={15}/> Compartido</button>
            <button type="button" disabled={busy} aria-pressed={value === "individual"} onClick={() => mode(t.id, "individual")}><UserRound size={15}/> Individual</button>
          </div>
        </div>;
      })}
      <div className="flex items-start gap-2 p-3 text-xs text-muted-foreground sm:p-4"><ShieldCheck size={16} className="shrink-0 text-primary"/><span>Cambiar de modo no borra ni copia datos: cada espacio conserva su información previa.</span></div>
    </section>}

    {error && <p role="alert" className="rounded-xl border border-red-500/20 bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300">{error}</p>}
    <div className="sticky bottom-0 z-10 -mx-3 flex flex-wrap items-center justify-between gap-2 border-t border-border bg-background px-3 py-2.5 sm:mx-0 sm:px-0">
      <div role="status" className={"flex min-w-0 items-center gap-1.5 text-xs font-medium " + (dirty ? "text-amber-700 dark:text-amber-300" : "text-muted-foreground")}>
        {dirty ? <AlertTriangle size={15}/> : <Check size={15} className="text-green-600 dark:text-green-400"/>}{dirty ? "Cambios sin guardar" : status || "Sin cambios pendientes"}
      </div>
      <div className="ml-auto flex items-center gap-1.5">
        <button type="button" className={button + " text-muted-foreground"} disabled={!dirty || busy} onClick={discard}>Descartar</button>
        <button type="button" disabled={busy || !dirty} onClick={() => modeChanges.length ? setConfirm({ kind: "mode" }) : void save()} className={button + " bg-primary text-primary-foreground"}><Save size={16}/>{busy ? "Guardando…" : "Guardar"}</button>
      </div>
    </div>

    {confirm && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="admin-confirm-title" className="max-h-[85dvh] w-full max-w-md space-y-3 overflow-auto rounded-2xl border border-border bg-card p-4 shadow-xl">
        <div className="flex items-center justify-between gap-3"><span className={"grid size-10 place-items-center rounded-xl " + (confirm.kind === "remove" ? "bg-red-500/10 text-red-600 dark:text-red-400" : "bg-amber-500/10 text-amber-600 dark:text-amber-300")}><AlertTriangle size={22}/></span><button aria-label="Cerrar confirmación" onClick={() => setConfirm(null)} className={button + " text-muted-foreground"}><X size={20}/></button></div>
        {confirm.kind === "mode" ? <>
          <h2 id="admin-confirm-title" className="text-lg font-bold">Cambiar el modo de datos</h2>
          <ul className="space-y-1.5 rounded-xl bg-muted p-3">{modeChanges.map(t => <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 text-xs"><strong>{registry.find(r => r.id === t.id)?.name}</strong><span className="font-medium">{modeName(saved.tools.find(x => x.id === t.id)?.mode ?? "shared")} → {modeName(t.mode)}</span></li>)}</ul>
          <p className="text-sm text-muted-foreground">Los datos previos se conservan. Volver al modo anterior recupera ese espacio.</p>
        </> : <>
          <h2 id="admin-confirm-title" className="text-lg font-bold">Retirar accesos</h2>
          <p className="break-all text-sm text-muted-foreground">Se retirarán los permisos de {confirm.email} al guardar. Sus datos se conservarán.</p>
        </>}
        <div className="flex justify-end gap-2">
          <button type="button" className={button + " bg-muted"} onClick={() => setConfirm(null)}>Cancelar</button>
          <button type="button" className={button + (confirm.kind === "remove" ? " bg-red-600 text-white" : " bg-primary text-primary-foreground")} onClick={() => confirm.kind === "remove" ? remove(confirm.email) : void save()}>{confirm.kind === "remove" ? "Retirar" : "Confirmar y guardar"}</button>
        </div>
      </div>
    </div>}
  </div>;
}
