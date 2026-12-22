"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, Users, ShieldCheck, Database, UserRound, Plus, Trash2, Check, Eye, Save, AlertTriangle, ChevronRight, X, Search, LayoutGrid } from "lucide-react";
import type { AccessPolicy, DataMode } from "@/lib/access-policy";
import { type AdminTool, normalizePolicy, modeFor, hasGrant, changeGrant, changeMode, pendingCount, canInspect } from "./admin-model";
import "./admin.css";

type View = "users" | "tools";
type Modal = { kind: "add" | "account" | "mode" } | { kind: "remove"; email: string };
const nameFor = (mode: DataMode) => mode === "shared" ? "Compartido" : "Individual";

function Dialog({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);
  return <dialog ref={ref} className="admin-dialog" aria-labelledby="admin-dialog-title" onCancel={e => { e.preventDefault(); close(); }}>
    <div className="admin-dialog-heading"><h2 id="admin-dialog-title">{title}</h2><button type="button" className="admin-icon" aria-label="Cerrar ventana" onClick={close}><X size={21}/></button></div>
    {children}
  </dialog>;
}

function ModeBadge({ mode }: { mode: DataMode }) {
  return <span className="admin-mode-badge" data-mode={mode}>{mode === "shared" ? <Users size={13}/> : <UserRound size={13}/>} {nameFor(mode)}</span>;
}

function AccessSwitch({ granted, label, disabled, onChange }: { granted: boolean; label: string; disabled: boolean; onChange: () => void }) {
  return <button type="button" role="switch" aria-checked={granted} aria-label={label} disabled={disabled} onClick={onChange} className="admin-switch">
    <span className="admin-switch-caption">{granted ? "Permitido" : "Sin acceso"}</span><span className="admin-switch-track"><span/></span>
  </button>;
}

export default function AdminAccess({ initial, registry, adminEmail, preview }: { initial: AccessPolicy; registry: AdminTool[]; adminEmail: string; preview: boolean }) {
  const [saved, setSaved] = useState(() => normalizePolicy(initial, registry));
  const [draft, setDraft] = useState(() => normalizePolicy(initial, registry));
  const [view, setView] = useState<View>("users");
  const [selected, setSelected] = useState("");
  const [query, setQuery] = useState("");
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState("");
  const [modal, setModal] = useState<Modal | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const detailRef = useRef<HTMLElement>(null);
  const people = draft.users.filter(u => u.email !== adminEmail);
  const user = view === "users" ? people.find(u => u.email === selected) : undefined;
  const tool = view === "tools" ? registry.find(t => t.id === selected) : undefined;
  const hasDetail = !!(user || tool);
  const count = pendingCount(saved, draft);
  const dirty = count > 0;
  const modeChanges = draft.tools.filter(t => t.mode !== modeFor(saved, t.id));
  const search = query.trim().toLocaleLowerCase("es");
  const matchingUsers = people.filter(u => u.email.includes(search));
  const matchingTools = registry.filter(t => (t.name + " " + t.category).toLocaleLowerCase("es").includes(search));

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function clearFeedback() { setError(""); setStatus(""); }
  function select(id: string) {
    setSelected(id);
    if (detailRef.current) detailRef.current.scrollTop = 0;
  }
  function switchView(next: View) { setView(next); setSelected(""); setQuery(""); if (listRef.current) listRef.current.scrollTop = 0; }
  function openAdd() { setEmail(""); setEmailError(""); setModal({ kind: "add" }); }
  function add() {
    const value = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) || value.length > 254 || value.endsWith(".invalid")) { setEmailError("Introduce un correo válido."); return; }
    if (value === adminEmail) { setEmailError("Tu cuenta ya tiene acceso completo."); return; }
    if (!draft.users.some(u => u.email === value)) {
      if (draft.users.length >= 250) { setEmailError("Se ha alcanzado el límite de usuarios."); return; }
      setDraft(p => ({ ...p, users: [...p.users, { email: value, tools: [] }] }));
    }
    setView("users"); setQuery(""); select(value); setModal(null); clearFeedback();
  }
  function toggle(person: string, id: string) {
    setDraft(p => changeGrant(p, person, id, !hasGrant(p, person, id))); clearFeedback();
  }
  function setMode(id: string, mode: DataMode) { setDraft(p => changeMode(p, id, mode)); clearFeedback(); }
  function remove(person: string) {
    setDraft(p => ({ ...p, users: p.users.filter(u => u.email !== person) })); setSelected(""); setModal(null); clearFeedback();
  }
  function discard() {
    setDraft(saved);
    if (view === "users" && !saved.users.some(u => u.email === selected)) setSelected("");
    clearFeedback();
  }
  async function save() {
    setModal(null); setBusy(true); clearFeedback();
    try {
      const response = await fetch("/api/admin/access", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(draft) });
      const data = await response.json();
      if (!response.ok) throw Error(data.error || "No se pudo guardar.");
      const next = normalizePolicy(data, registry);
      setSaved(next); setDraft(next); setStatus("Configuración guardada.");
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo guardar."); }
    finally { setBusy(false); }
  }
  function inspectLink(person: string, item: AdminTool) {
    if (!canInspect(saved, draft, person, item.id)) return null;
    return dirty
      ? <button type="button" disabled className="admin-icon admin-inspect" title="Guarda o descarta los cambios antes de consultar" aria-label="Consultar espacio (guarda primero los cambios)"><Eye size={18}/></button>
      : <Link href={"/tools/" + item.id + "?viewAs=" + encodeURIComponent(person)} className="admin-icon admin-inspect" title="Consultar espacio en solo lectura" aria-label={"Consultar espacio de " + person + " en " + item.name}><Eye size={18}/></Link>;
  }

  return <div className="admin-workspace" data-detail={hasDetail}>
    <div className="admin-heading">
      <Link href="/dashboard" className="admin-icon" aria-label="Volver al panel" onClick={e => { if (dirty && !window.confirm("¿Salir sin guardar los cambios?")) e.preventDefault(); }}><ArrowLeft size={21}/></Link>
      <div className="admin-heading-copy"><h1>Configuración</h1><span>{preview ? "Validación" : "Producción"}</span></div>
      <button type="button" className="admin-account" onClick={() => setModal({ kind: "account" })} aria-label="Mi cuenta de administrador"><ShieldCheck size={19}/><span>Admin</span></button>
    </div>

    <nav className="admin-tabs" aria-label="Configuración">
      <button type="button" aria-pressed={view === "users"} disabled={busy} onClick={() => switchView("users")}><Users size={18}/> Usuarios <span>{people.length}</span></button>
      <button type="button" aria-pressed={view === "tools"} disabled={busy} onClick={() => switchView("tools")}><LayoutGrid size={18}/> Minitools <span>{registry.length}</span></button>
    </nav>

    <div className="admin-body">
      <section className="admin-directory" aria-label={view === "users" ? "Usuarios" : "Minitools"}>
        <div className="admin-directory-heading"><h2>{view === "users" ? "Personas" : "Herramientas"}</h2>{view === "users" && <button type="button" className="admin-button primary" onClick={openAdd} disabled={busy}><Plus size={19}/> Añadir</button>}</div>
        <div className="admin-search"><Search size={18}/><input type="search" aria-label={view === "users" ? "Buscar usuario" : "Buscar minitool"} placeholder={view === "users" ? "Buscar por correo" : "Buscar minitool"} value={query} onChange={e => setQuery(e.target.value)}/>{query && <button type="button" className="admin-icon" aria-label="Borrar búsqueda" onClick={() => setQuery("")}><X size={16}/></button>}</div>
        <div className="admin-directory-list" ref={listRef}>
          {view === "users" ? matchingUsers.map(person => <button type="button" disabled={busy} key={person.email} onClick={() => select(person.email)} aria-current={selected === person.email ? "true" : undefined} className="admin-directory-row">
            <span className="admin-avatar">{person.email.slice(0, 1).toUpperCase()}</span>
            <span className="admin-row-copy"><strong>{person.email}</strong><small>{person.tools.length} de {registry.length} minitools</small></span><ChevronRight size={17} className="admin-chevron"/>
          </button>) : matchingTools.map(item => <button type="button" disabled={busy} key={item.id} onClick={() => select(item.id)} aria-current={selected === item.id ? "true" : undefined} className="admin-directory-row">
            <span className="admin-avatar" data-mode={modeFor(draft, item.id)}>{modeFor(draft, item.id) === "shared" ? <Users size={20}/> : <Database size={20}/>}</span>
            <span className="admin-row-copy"><strong>{item.name}</strong><span className="admin-row-meta"><ModeBadge mode={modeFor(draft, item.id)}/><small>{people.filter(u => u.tools.includes(item.id)).length} usuarios</small></span></span><ChevronRight size={17} className="admin-chevron"/>
          </button>)}
          {(view === "users" ? !matchingUsers.length : !matchingTools.length) && <div className="admin-empty"><Search size={26}/><strong>{query ? "Sin resultados" : view === "users" ? "Todavía no hay usuarios" : "No hay minitools"}</strong><p>{query ? "Prueba con otra búsqueda." : view === "users" ? "Añade un correo para configurar sus accesos." : ""}</p></div>}
        </div>
      </section>

      <section className="admin-detail" ref={detailRef} aria-label="Ficha de configuración">
        {hasDetail && <button type="button" className="admin-detail-back" onClick={() => setSelected("")}><ArrowLeft size={18}/> {view === "users" ? "Usuarios" : "Minitools"}</button>}
        {user ? <>
          <div className="admin-detail-heading"><span className="admin-avatar large">{user.email.slice(0, 1).toUpperCase()}</span><div className="admin-row-copy"><h2>{user.email}</h2><p>{user.tools.length} de {registry.length} minitools habilitadas</p></div><button type="button" className="admin-icon danger" disabled={busy} onClick={() => setModal({ kind: "remove", email: user.email })} aria-label="Retirar accesos del usuario"><Trash2 size={19}/></button></div>
          <div className="admin-section"><h3>Permisos de acceso</h3><div className="admin-card">
            {registry.map(item => <div className="admin-permission" key={item.id}>
              <div className="admin-row-copy"><strong>{item.name}</strong><ModeBadge mode={modeFor(draft, item.id)}/></div>
              {inspectLink(user.email, item)}
              <AccessSwitch granted={hasGrant(draft, user.email, item.id)} label={"Acceso a " + item.name} disabled={busy} onChange={() => toggle(user.email, item.id)}/>
            </div>)}
          </div><p className="admin-note"><Eye size={15}/> El icono del ojo permite consultar un espacio individual en solo lectura.</p></div>
        </> : tool ? <>
          <div className="admin-detail-heading"><span className="admin-avatar large" data-mode={modeFor(draft, tool.id)}><Database size={24}/></span><div className="admin-row-copy"><h2>{tool.name}</h2><p>{tool.category}</p></div></div>
          <div className="admin-section"><h3>Almacenamiento</h3><div className="admin-mode-options" role="group" aria-label={"Modo de datos de " + tool.name}>
            {(["shared","individual"] as const).map(mode => <button key={mode} type="button" className="admin-mode-option" aria-pressed={modeFor(draft, tool.id) === mode} disabled={busy} onClick={() => setMode(tool.id, mode)}><span className="admin-mode-title">{mode === "shared" ? <Users size={20}/> : <UserRound size={20}/>}<strong>{nameFor(mode)}</strong>{modeFor(draft, tool.id) === mode && <Check size={17} className="admin-mode-check"/>}</span><span>{mode === "shared" ? "Un espacio para todos" : "Un espacio por usuario"}</span></button>)}
          </div><p className="admin-note"><ShieldCheck size={15}/> Cambiar de modo conserva los datos anteriores.</p></div>
          <div className="admin-section"><h3>Acceso de usuarios <span>{people.filter(p => p.tools.includes(tool.id)).length} de {people.length}</span></h3>
            {people.length ? <div className="admin-card">{people.map(person => <div className="admin-permission" key={person.email}><div className="admin-row-copy"><strong>{person.email}</strong></div>{inspectLink(person.email, tool)}<AccessSwitch granted={hasGrant(draft, person.email, tool.id)} label={"Acceso de " + person.email} disabled={busy} onChange={() => toggle(person.email, tool.id)}/></div>)}</div> : <div className="admin-empty admin-card"><p>No hay usuarios adicionales.</p><button type="button" className="admin-button secondary" onClick={openAdd} disabled={busy}><Plus size={18}/> Añadir usuario</button></div>}
          </div>
        </> : <div className="admin-empty admin-detail-empty"><ShieldCheck size={32}/><strong>{view === "users" ? "Selecciona un usuario" : "Selecciona una minitool"}</strong><p>{view === "users" ? "Gestiona sus permisos y consulta sus espacios." : "Configura su almacenamiento y sus accesos."}</p></div>}
      </section>
    </div>

    {(dirty || error || status) && <footer className="admin-save-bar">
      {error ? <p role="alert" className="admin-error"><AlertTriangle size={17}/>{error}</p> : <p role="status" className={dirty ? "admin-pending" : "admin-success"}>{dirty ? <AlertTriangle size={17}/> : <Check size={17}/>} {dirty ? "Cambios pendientes" : status}{dirty && <span> · {count}</span>}</p>}
      {dirty ? <div className="admin-actions"><button type="button" className="admin-button secondary" disabled={busy} onClick={discard}>Descartar</button><button type="button" className="admin-button primary" disabled={busy} onClick={() => modeChanges.length ? setModal({ kind: "mode" }) : void save()}><Save size={17}/>{busy ? "Guardando…" : "Guardar cambios"}</button></div> : <button type="button" className="admin-icon" aria-label="Cerrar mensaje" onClick={clearFeedback}><X size={18}/></button>}
    </footer>}

    {modal && <Dialog title={modal.kind === "add" ? "Añadir usuario" : modal.kind === "account" ? "Mi cuenta" : modal.kind === "remove" ? "Retirar accesos" : "Cambiar modo de datos"} close={() => setModal(null)}>
      {modal.kind === "add" ? <form className="admin-dialog-content" onSubmit={e => { e.preventDefault(); add(); }}>
        <label htmlFor="admin-email">Correo de Google</label><input id="admin-email" className="hub-input" type="email" placeholder="correo@gmail.com" value={email} onChange={e => { setEmail(e.target.value); setEmailError(""); }} required autoComplete="email" maxLength={254}/>
        {emailError && <p role="alert" className="admin-error">{emailError}</p>}<p>Después podrás elegir las minitools a las que tendrá acceso.</p><button className="admin-button primary" type="submit" disabled={!email.trim() || busy}><Plus size={18}/> Añadir usuario</button>
      </form> : modal.kind === "account" ? <div className="admin-dialog-content"><div className="admin-account-detail"><ShieldCheck size={26}/><div><strong>Administrador · Acceso completo</strong><p>{preview ? "Sesión privada de validación" : adminEmail}</p></div></div><p>Tu cuenta puede acceder a todas las minitools, gestionar permisos y consultar espacios individuales en solo lectura.</p></div> : modal.kind === "remove" ? <div className="admin-dialog-content"><p>Se retirarán todos los permisos de <strong>{modal.email}</strong> cuando guardes. Sus datos se conservarán.</p><div className="admin-actions"><button type="button" className="admin-button secondary" onClick={() => setModal(null)}>Cancelar</button><button type="button" className="admin-button danger-solid" onClick={() => remove(modal.email)}>Retirar</button></div></div> : <div className="admin-dialog-content">
        <p>Se aplicarán los siguientes cambios:</p><ul className="admin-confirm-list">{modeChanges.map(item => <li key={item.id}><strong>{registry.find(r => r.id === item.id)?.name}</strong><span>{nameFor(modeFor(saved,item.id))} → {nameFor(item.mode)}</span></li>)}</ul><p>Los datos anteriores no se borran ni se copian. Volver al modo previo recupera su espacio.</p><div className="admin-actions"><button type="button" className="admin-button secondary" onClick={() => setModal(null)}>Cancelar</button><button type="button" className="admin-button primary" onClick={() => void save()}>Confirmar y guardar</button></div>
      </div>}
    </Dialog>}
  </div>;
}
