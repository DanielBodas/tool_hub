"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Users, ShieldCheck, Globe, UserRound, Plus, Trash2, Check, Eye, Save, AlertTriangle } from "lucide-react";
import type { AccessPolicy, DataMode } from "@/lib/access-policy";
type Registry = {id:string;name:string;category:string}[];
const button = "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-bold transition";
export default function AdminAccess({initial, registry, adminEmail, preview}: {initial:AccessPolicy;registry:Registry;adminEmail:string;preview:boolean}) {
  const normalize = (p:AccessPolicy) => ({...p, tools:registry.map(t=>p.tools.find(x=>x.id===t.id)??{id:t.id, mode:"individual" as const,version:0})});
  const [saved,setSaved] = useState(()=>normalize(initial));
  const [draft,setDraft] = useState(()=>normalize(initial));
  const [active,setActive] = useState<"users"|"tools">("users");
  const [selected,setSelected] = useState(draft.users.find(u=>u.email!==adminEmail)?.email || "");
  const [email,setEmail] = useState("");
  const [busy,setBusy] = useState(false);
  const [status,setStatus] = useState("");
  const [error,setError] = useState("");
  const [confirm,setConfirm] = useState(false);
  const editing = draft.users.find(u=>u.email===selected);
  const visibleUsers = draft.users.filter(u=>u.email!==adminEmail);
  const dirty = JSON.stringify(saved)!==JSON.stringify(draft);
  const modeChanges = useMemo(()=>draft.tools.filter(t=>t.mode!==(saved.tools.find(x=>x.id===t.id)?.mode??"shared")), [draft.tools,saved.tools]);
  function add() {
    const value=email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) || value.length>254 || value.endsWith(".invalid")) {setError("Introduce un correo válido.");return;}
    if (value===adminEmail) {setError("Tu cuenta ya tiene acceso completo.");return;}
    if (!draft.users.some(u=>u.email===value)) setDraft(p=>({...p,users:[...p.users,{email:value,tools:[]}]}));
    setSelected(value);setEmail("");setError("");setStatus("");
  }
  function toggle(id:string) {
    setDraft(p=>({...p,users:p.users.map(u=>u.email===selected?{...u,tools:u.tools.includes(id)?u.tools.filter(x=>x!==id):[...u.tools,id]}:u)}));
    setStatus("");
  }
  function mode(id:string,value:DataMode) {setDraft(p=>({...p,tools:p.tools.map(t=>t.id===id?{...t,mode:value}:t)}));setStatus("");}
  async function save() {
    setConfirm(false);setBusy(true);setError("");setStatus("");
    try {
      const response=await fetch("/api/admin/access",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(draft)});
      const data=await response.json();
      if(!response.ok) throw Error(data.error||"No se pudo guardar.");
      setSaved(normalize(data));setDraft(normalize(data));setStatus("Permisos y configuración guardados.");
    } catch (e) {setError(e instanceof Error?e.message:"No se pudo guardar.");} finally {setBusy(false);}
  }
  return <div className="mx-auto w-full max-w-5xl min-w-0 px-3 py-4 sm:px-6 space-y-4">
    <div className="flex items-center justify-between gap-2">
      <Link href="/dashboard" className={button+" text-muted-foreground"}><ArrowLeft size={16}/> Panel</Link>
      <span className={"rounded-full px-3 py-1 text-xs font-bold "+(preview?"bg-amber-500/15 text-amber-700 dark:text-amber-300":"bg-green-500/15 text-green-700 dark:text-green-300")}>{preview?"Validación":"Producción"}</span>
    </div>
    <div><h1 className="text-2xl font-black tracking-tight">Administración</h1><p className="text-sm text-muted-foreground">Controla quién puede entrar y cómo se guardan los datos.</p></div>
    <div className="rounded-2xl border border-border bg-card p-3 flex items-center gap-3">
      <ShieldCheck className="shrink-0 text-primary" size={25}/><div className="min-w-0 flex-1"><strong className="block text-sm">Tu cuenta · Administrador</strong><span className="block truncate text-xs text-muted-foreground">{adminEmail}</span></div><span className="text-xs font-bold text-green-600 dark:text-green-400">Acceso completo</span>
    </div>
    <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1" role="group" aria-label="Sección">
      <button className={button+(active==="users"?" bg-card shadow-sm":" text-muted-foreground")} onClick={()=>setActive("users")}><Users size={17}/> Usuarios</button>
      <button className={button+(active==="tools"?" bg-card shadow-sm":" text-muted-foreground")} onClick={()=>setActive("tools")}><Globe size={17}/> Datos por minitool</button>
    </div>
    {active==="users"? <div className="grid min-w-0 gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
      <section className="rounded-2xl border border-border bg-card p-3 space-y-3">
        <h2 className="font-bold">Usuarios autorizados · {visibleUsers.length}</h2>
        <form className="flex gap-2" onSubmit={e=>{e.preventDefault();add()}}><input aria-label="Correo de Google" type="email" placeholder="correo@gmail.com" value={email} onChange={e=>setEmail(e.target.value)} className="w-full min-w-0 rounded-lg border border-border bg-background px-3 min-h-10 text-sm" required/><button disabled={busy} className={button+" shrink-0 bg-primary text-primary-foreground"}><Plus size={17}/></button></form>
        {visibleUsers.map(u=><button key={u.email} onClick={()=>setSelected(u.email)} className={"w-full flex items-center gap-2 rounded-xl border p-3 text-left "+(selected===u.email?"border-primary bg-primary/5":"border-border hover:bg-muted/50")}>
          <UserRound size={18} className="shrink-0 text-muted-foreground"/><span className="min-w-0 flex-1"><strong className="block truncate text-sm">{u.email}</strong><span className="text-xs text-muted-foreground">{u.tools.length} herramientas</span></span>{selected===u.email&&<Check size={17} className="shrink-0 text-primary"/>}
        </button>)}
        {!visibleUsers.length&&<p className="text-sm text-muted-foreground">Añade el correo de la persona que quieras autorizar.</p>}
      </section>
      <section className="rounded-2xl border border-border bg-card p-3 space-y-2">
        {editing&&editing.email!==adminEmail?<>
          <div className="flex items-center justify-between gap-2"><h2 className="font-bold truncate" title={editing.email}>{editing.email}</h2><button aria-label="Retirar todos los accesos" title="Eliminar usuario" className={button+" bg-red-500/10 text-red-600 dark:text-red-400"} onClick={()=>{if(window.confirm("¿Retirar todos los accesos de este usuario? Sus datos se conservarán.")){setDraft(p=>({...p,users:p.users.filter(u=>u.email!==selected)}));setSelected("");}}}><Trash2 size={16}/></button></div>
          <p className="text-xs text-muted-foreground">Activa solamente las herramientas que necesita.</p>
          {registry.map(t=>{const granted=editing.tools.includes(t.id);const individual=saved.tools.find(x=>x.id===t.id)?.mode==="individual";return <div key={t.id} className="flex items-center gap-2 border-b border-border/70 last:border-0 py-2">
            <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2"><input type="checkbox" className="size-5 shrink-0 accent-primary" checked={granted} onChange={()=>toggle(t.id)}/><span className="text-sm font-medium">{t.name}</span></label>
            {individual&&saved.users.some(u=>u.email===editing.email&&u.tools.includes(t.id))&&<Link href={"/tools/"+t.id+"?viewAs="+encodeURIComponent(editing.email)} className={button+" text-primary"} title="Consultar espacio individual"><Eye size={16}/><span className="hidden sm:inline">Ver</span></Link>}
          </div>})}
        </>:<p className="text-sm text-muted-foreground py-3">Selecciona un usuario para ajustar sus accesos.</p>}
      </section>
    </div>:<section className="rounded-2xl border border-border bg-card p-3 sm:p-4 space-y-3">
      {registry.map(t=>{const value=draft.tools.find(x=>x.id===t.id)?.mode??"shared";return <div key={t.id} className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-border last:border-0 pb-3 last:pb-0">
        <div><h2 className="font-bold">{t.name}</h2><p className="text-xs text-muted-foreground">{value==="shared"?"Los usuarios autorizados comparten los mismos datos.":"Cada usuario utiliza su espacio independiente."}</p></div>
        <div className="grid grid-cols-2 min-w-[220px] rounded-lg bg-muted p-1 gap-1"><button className={button+(value==="shared"?" bg-card shadow-sm":" text-muted-foreground")} onClick={()=>mode(t.id,"shared")}><Users size={14}/> Compartido</button><button className={button+(value==="individual"?" bg-card shadow-sm":" text-muted-foreground")} onClick={()=>mode(t.id,"individual")}><UserRound size={14}/> Individual</button></div>
      </div>})}
      <p className="text-xs text-muted-foreground pt-2">Cambiar el modo conserva el espacio anterior. No se copian ni borran sus datos.</p>
    </section>}
    {error&&<p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400">{error}</p>}
    {status&&<p role="status" className="rounded-lg bg-green-500/10 px-3 py-2 text-sm text-green-700 dark:text-green-300">{status}</p>}
    <div className="sticky bottom-0 flex justify-end items-center gap-2 border-t border-border bg-background py-3"><button className={button+" text-muted-foreground"} disabled={!dirty||busy} onClick={()=>{setDraft(saved);setStatus("");setError("");}}>Descartar</button><button disabled={busy||!dirty} onClick={()=>modeChanges.length?setConfirm(true):void save()} className={button+" bg-primary text-primary-foreground disabled:opacity-40"}><Save size={16}/>{busy?"Guardando…":"Guardar cambios"}</button></div>
    {confirm&&<div className="fixed inset-0 z-[100] bg-black/60 flex items-center justify-center p-4"><div role="dialog" aria-modal="true" className="w-full max-w-sm rounded-2xl bg-card border border-border p-4 space-y-3"><AlertTriangle className="text-amber-500" size={24}/><h2 className="font-bold text-lg">Cambiar el modo de datos</h2><p className="text-sm text-muted-foreground">Los datos anteriores se mantienen separados. Al cambiar al espacio individual, cada usuario utilizará su propio conjunto de datos. Volver a compartido recupera el conjunto compartido.</p><div className="flex justify-end gap-2"><button className={button+" bg-muted"} onClick={()=>setConfirm(false)}>Cancelar</button><button className={button+" bg-primary text-primary-foreground"} onClick={()=>void save()}>Confirmar</button></div></div></div>}
  </div>;
}
