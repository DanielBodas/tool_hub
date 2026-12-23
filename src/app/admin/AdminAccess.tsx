"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { SingleLineName } from "@/components/SingleLineName";
import Link from "next/link";
import { flushSync } from "react-dom";
import { ArrowLeft, Users, ShieldCheck, Database, UserRound, Plus, Trash2, Check, Eye, Save, AlertTriangle, ChevronRight, X, Search, LayoutGrid } from "lucide-react";
import type { AccessPolicy, DataMode } from "@/lib/access-policy";
import { type AdminTool, normalizePolicy, modeFor, hasGrant, changeGrant, changeMode, pendingCount, canInspect, userChanged, toolChanged, matchesPermission, type PermissionFilter } from "./admin-model";
import { captureTitle, captureOutgoingWorkspace, playWorkspaceMotion, type TitleMotion } from "./shared-title-motion";
import "./admin.css";

type View = "users" | "tools";
type Modal = { kind: "exit"; target: HTMLElement } | { kind: "add" | "account" | "mode" } | { kind: "remove"; email: string };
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

function Pending() { return <span className="admin-pending-mark"><span/> Pendiente</span>; }
function PermissionFilterControl({ value, onChange }: { value: PermissionFilter; onChange: (value: PermissionFilter) => void }) {
  return <div className="admin-permission-filters" role="group" aria-label="Filtrar permisos">
    {([["all", "Todos"], ["allowed", "Con acceso"], ["denied", "Sin acceso"]] as const).map(([id, label]) =>
      <button key={id} type="button" aria-pressed={id === value} onClick={() => onChange(id)}>{label}</button>)}
  </div>;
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
  const [permissionFilter, setPermissionFilter] = useState<PermissionFilter>("all");
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState("");
  const [modal, setModal] = useState<Modal | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const detailRef = useRef<HTMLElement>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const listScroll = useRef(0);
  const titleMotion = useRef<{ key: string; motion: TitleMotion } | null>(null);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const resetMotion = () => {
      titleMotion.current?.motion.cancel();
      titleMotion.current = null;
    };
    // Mobile Safari can resize its visual area while retracting the toolbar
    // or keyboard. A height-only change must not cut off the title movement.
    let layoutWidth = window.innerWidth;
    const onResize = () => {
      const nextWidth = window.innerWidth;
      if (Math.abs(nextWidth - layoutWidth) > 2) {
        layoutWidth = nextWidth;
        resetMotion();
      }
    };
    reduced.addEventListener("change", resetMotion);
    window.addEventListener("resize", onResize);
    return () => {
      resetMotion();
      reduced.removeEventListener("change", resetMotion);
      window.removeEventListener("resize", onResize);
    };
  }, []);
  const people = draft.users.filter(u => u.email !== adminEmail);
  const user = view === "users" ? people.find(u => u.email === selected) : undefined;
  const tool = view === "tools" ? registry.find(t => t.id === selected) : undefined;
  const hasDetail = !!(user || tool);
  const dirty = pendingCount(saved, draft) > 0;
  const modeChanges = draft.tools.filter(t => t.mode !== modeFor(saved, t.id));
  const search = query.trim().toLocaleLowerCase("es");
  const matchingUsers = people.filter(u => u.email.includes(search)).sort((a,b) => a.email.localeCompare(b.email, "es"));
  const searchKey = (value: string) => value.toLocaleLowerCase("es").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const matchingTools = registry.filter(t => searchKey(t.name + " " + t.category).includes(searchKey(search))).sort((a,b) => a.name.localeCompare(b.name, "es"));
  const userTools = user ? registry.filter(item => matchesPermission(hasGrant(draft, user.email, item.id), permissionFilter)) : [];
  const toolPeople = tool ? people.filter(person => matchesPermission(hasGrant(draft, person.email, tool.id), permissionFilter)) : [];
  const hasInspection = user ? registry.some(item => canInspect(saved, draft, user.email, item.id)) : tool ? people.some(person => canInspect(saved, draft, person.email, tool.id)) : false;

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault(); event.returnValue = "";
    };
    // The persistent header lives outside this page. Guard its navigation
    // and sign-out too, rather than only the configuration's own back link.
    const guard = (event: MouseEvent) => {
      if (!(event.target instanceof Element) || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      const link = event.target.closest("a[href]") as HTMLAnchorElement | null;
      const exits = !!event.target.closest("[data-admin-exit]") ||
        (link && !link.hasAttribute("download") && (!link.target || link.target === "_self") && new URL(link.href).pathname !== "/admin");
      if (!exits) return;
      event.preventDefault();
      event.stopPropagation();
      const target = link ?? event.target.closest<HTMLElement>("[data-admin-exit]");
      if (!busy && target) setModal({ kind: "exit", target });
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", guard, true);
    return () => { window.removeEventListener("beforeunload", warn); document.removeEventListener("click", guard, true); };
  }, [dirty, busy]);

  function clearFeedback() { setError(""); setStatus(""); }
  function select(id: string) {
    setSelected(id); setPermissionFilter("all");
    if (detailRef.current) detailRef.current.scrollTop = 0;
  }
  function mobileLayout() { return window.matchMedia("(max-width:767px)").matches; }
  function motionEnabled() { return !window.matchMedia("(prefers-reduced-motion:reduce)").matches; }
  function clearMotion() {
    titleMotion.current?.motion.cancel();
    titleMotion.current = null;
  }
  function fromTitle(key: string, element: HTMLElement | null) {
    const active = titleMotion.current;
    const from = (active?.key === key ? active.motion.snapshot() : null) ?? captureTitle(element);
    clearMotion();
    return from;
  }
  function openDetail(id: string, row: HTMLButtonElement) {
    const key = view + ":" + id;
    if (!mobileLayout()) { clearMotion(); select(id); return; }
    const source = row.querySelector<HTMLElement>("[data-admin-title]");
    const animate = motionEnabled();
    const from = animate ? fromTitle(key, source) : null;
    if (!from) clearMotion();
    const outgoing = animate ? captureOutgoingWorkspace(workspaceRef.current, from ? source : null) : null;
    listScroll.current = listRef.current?.scrollTop ?? 0;
    // Commit the destination in the same event, before the next paint.
    flushSync(() => select(id));
    if (detailRef.current) detailRef.current.scrollTop = 0;
    const target = detailRef.current?.querySelector<HTMLElement>("[data-admin-title]") ?? null;
    target?.focus({ preventScroll: true });
    const motion = animate ? playWorkspaceMotion(outgoing, from, target) : null;
    if (motion) titleMotion.current = { key, motion };
  }
  function closeDetail() {
    const key = view + ":" + selected;
    if (!mobileLayout()) { clearMotion(); setSelected(""); return; }
    const source = detailRef.current?.querySelector<HTMLElement>("[data-admin-title]") ?? null;
    const animate = motionEnabled();
    const from = animate ? fromTitle(key, source) : null;
    if (!from) clearMotion();
    const outgoing = animate ? captureOutgoingWorkspace(workspaceRef.current, from ? source : null) : null;
    flushSync(() => setSelected(""));
    const list = listRef.current;
    if (list) list.scrollTop = listScroll.current;
    const target = Array.from(list?.querySelectorAll<HTMLElement>("[data-admin-title]") ?? [])
      .find(element => element.dataset.adminTitle === key) ?? null;
    // A changed layout or a shorter list may shift the row while the detail is open.
    // Keep the corresponding row visible before measuring its destination.
    if (list && target) {
      const row = target.closest("button");
      const listBounds = list.getBoundingClientRect();
      const bounds = row?.getBoundingClientRect();
      if (bounds && bounds.top < listBounds.top) list.scrollTop -= listBounds.top - bounds.top;
      else if (bounds && bounds.bottom > listBounds.bottom) list.scrollTop += bounds.bottom - listBounds.bottom;
      row?.focus({ preventScroll: true });
    }
    const motion = animate ? playWorkspaceMotion(outgoing, from, target) : null;
    if (motion) titleMotion.current = { key, motion };
  }
  function switchView(next: View) { if (next === view && !hasDetail) return; clearMotion(); setView(next); setSelected(""); setQuery(""); setPermissionFilter("all"); if (listRef.current) listRef.current.scrollTop = 0; }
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
    clearMotion();
    setDraft(p => ({ ...p, users: p.users.filter(u => u.email !== person) })); setSelected(""); setModal(null); clearFeedback();
  }
  function discard() {
    clearMotion();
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

  return <div ref={workspaceRef} className="admin-workspace" data-detail={hasDetail}>
    <div className="admin-heading">
      <button type="button" className="admin-icon admin-mobile-back" onClick={closeDetail} aria-label={view === "users" ? "Volver a usuarios" : "Volver a minitools"}><ArrowLeft size={20}/></button>
      <div className="admin-heading-copy"><h1><span className="admin-page-title">Configuración</span><span className="admin-mobile-title">{view === "users" ? "Usuario" : "Minitool"}</span></h1></div>
      <button type="button" className="admin-account" onClick={() => setModal({ kind: "account" })} aria-label="Mi cuenta de administrador"><ShieldCheck size={19}/><span>Admin</span></button>
    </div>

    <nav className="admin-tabs" aria-label="Configuración">
      <button type="button" aria-pressed={view === "users"} disabled={busy} onClick={() => switchView("users")}><Users size={18}/> Usuarios <span>{people.length}</span></button>
      <button type="button" aria-pressed={view === "tools"} disabled={busy} onClick={() => switchView("tools")}><LayoutGrid size={18}/> Minitools <span>{registry.length}</span></button>
    </nav>

    <div className="admin-body">
      <section className="admin-directory" aria-label={view === "users" ? "Usuarios" : "Minitools"}>
        <div className="admin-directory-toolbar">
          <div className="admin-search"><Search size={18}/><input type="search" aria-label={view === "users" ? "Buscar usuario" : "Buscar minitool"} placeholder={view === "users" ? "Buscar correo…" : "Buscar minitool…"} value={query} onChange={e => setQuery(e.target.value)}/>{query && <button type="button" className="admin-icon" aria-label="Borrar búsqueda" onClick={() => setQuery("")}><X size={16}/></button>}</div>
          {view === "users" && <button type="button" className="admin-button primary" onClick={openAdd} disabled={busy}><Plus size={18}/> Añadir</button>}
        </div>
        <div className="admin-directory-list" ref={listRef}>
          {view === "users" ? matchingUsers.map(person => <button type="button" disabled={busy} key={person.email} onClick={e => openDetail(person.email, e.currentTarget)} aria-current={selected === person.email ? "true" : undefined} className="admin-directory-row">
            <span className="admin-avatar">{person.email.slice(0, 1).toUpperCase()}</span>
            <span className="admin-row-copy"><strong data-admin-title={"users:" + person.email}><SingleLineName name={person.email}/></strong><span className="admin-row-meta"><small>{person.tools.length ? person.tools.length + " de " + registry.length + " minitools" : "Sin minitools asignadas"}</small>{userChanged(saved,draft,person.email) && <Pending/>}</span></span><ChevronRight size={17} className="admin-chevron"/>
          </button>) : matchingTools.map(item => <button type="button" disabled={busy} key={item.id} onClick={e => openDetail(item.id, e.currentTarget)} aria-current={selected === item.id ? "true" : undefined} className="admin-directory-row">
            <span className="admin-avatar" data-mode={modeFor(draft, item.id)}>{modeFor(draft, item.id) === "shared" ? <Users size={20}/> : <Database size={20}/>}</span>
            <span className="admin-row-copy"><strong data-admin-title={"tools:" + item.id}>{item.name}</strong><span className="admin-row-meta"><ModeBadge mode={modeFor(draft, item.id)}/><small>{people.filter(u => u.tools.includes(item.id)).length} usuarios</small>{toolChanged(saved,draft,item.id) && <Pending/>}</span></span><ChevronRight size={17} className="admin-chevron"/>
          </button>)}
          {(view === "users" ? !matchingUsers.length : !matchingTools.length) && <div className="admin-empty"><Search size={26}/><strong>{query ? "Sin resultados" : view === "users" ? "Todavía no hay usuarios" : "No hay minitools"}</strong><p>{query ? "Prueba con otra búsqueda." : view === "users" ? "Añade un correo para configurar sus accesos." : ""}</p></div>}
        </div>
      </section>

      <section className="admin-detail" ref={detailRef} aria-label="Ficha de configuración">

        {user ? <>
          <div className="admin-detail-heading"><span className="admin-avatar large">{user.email.slice(0, 1).toUpperCase()}</span><div className="admin-row-copy"><h2 tabIndex={-1} data-admin-title={"users:" + user.email}><SingleLineName name={user.email}/></h2><p>{user.tools.length} de {registry.length} minitools habilitadas</p></div><button type="button" className="admin-icon danger" disabled={busy} onClick={() => setModal({ kind: "remove", email: user.email })} aria-label="Retirar accesos del usuario"><Trash2 size={19}/></button></div>
          <div className="admin-section"><h3>Permisos de acceso</h3><PermissionFilterControl value={permissionFilter} onChange={setPermissionFilter}/><div className="admin-card">
            {userTools.map(item => <div className="admin-permission" key={item.id}>
              <div className="admin-row-copy"><strong>{item.name}</strong><span className="admin-row-meta"><ModeBadge mode={modeFor(draft, item.id)}/>{hasGrant(saved,user.email,item.id) !== hasGrant(draft,user.email,item.id) && <Pending/>}</span></div>
              {inspectLink(user.email, item)}
              <AccessSwitch granted={hasGrant(draft, user.email, item.id)} label={"Acceso a " + item.name} disabled={busy} onChange={() => toggle(user.email, item.id)}/>
            </div>)}
            {!userTools.length && <div className="admin-empty compact"><p>No hay minitools con este filtro.</p><button type="button" className="admin-text-action" onClick={() => setPermissionFilter("all")}>Ver todas</button></div>}
          </div>{hasInspection && <p className="admin-note"><Eye size={15}/> {dirty ? "Guarda los cambios para consultar los espacios." : "Consultar espacio individual en solo lectura."}</p>}</div>
        </> : tool ? <>
          <div className="admin-detail-heading"><span className="admin-avatar large" data-mode={modeFor(draft, tool.id)}><Database size={24}/></span><div className="admin-row-copy"><h2 tabIndex={-1} data-admin-title={"tools:" + tool.id}>{tool.name}</h2><p>{tool.category}</p></div></div>
          <div className="admin-section"><h3>Almacenamiento {modeFor(saved,tool.id) !== modeFor(draft,tool.id) && <Pending/>}</h3><div className="admin-mode-options" role="group" aria-label={"Modo de datos de " + tool.name}>
            {(["shared","individual"] as const).map(mode => <button key={mode} type="button" className="admin-mode-option" aria-pressed={modeFor(draft, tool.id) === mode} disabled={busy} onClick={() => setMode(tool.id, mode)}><span className="admin-mode-title">{mode === "shared" ? <Users size={20}/> : <UserRound size={20}/>}<strong>{nameFor(mode)}</strong>{modeFor(draft, tool.id) === mode && <Check size={17} className="admin-mode-check"/>}</span><span>{mode === "shared" ? "Un espacio para todos" : "Un espacio por usuario"}</span></button>)}
          </div><p className="admin-note"><ShieldCheck size={15}/> Cambiar de modo conserva los datos anteriores.</p></div>
          <div className="admin-section"><h3>Acceso de usuarios <span>{people.filter(p => p.tools.includes(tool.id)).length} de {people.length}</span></h3>
            {people.length ? <><PermissionFilterControl value={permissionFilter} onChange={setPermissionFilter}/><div className="admin-card">{toolPeople.map(person => <div className="admin-permission" key={person.email}><div className="admin-row-copy"><strong><SingleLineName name={person.email}/></strong>{hasGrant(saved,person.email,tool.id) !== hasGrant(draft,person.email,tool.id) && <Pending/>}</div>{inspectLink(person.email, tool)}<AccessSwitch granted={hasGrant(draft, person.email, tool.id)} label={"Acceso de " + person.email} disabled={busy} onChange={() => toggle(person.email, tool.id)}/></div>)}{!toolPeople.length && <div className="admin-empty compact"><p>No hay usuarios con este filtro.</p><button type="button" className="admin-text-action" onClick={() => setPermissionFilter("all")}>Ver todos</button></div>}</div>{hasInspection && <p className="admin-note"><Eye size={15}/> {dirty ? "Guarda los cambios para consultar los espacios." : "Consultar espacio individual en solo lectura."}</p>}</> : <div className="admin-empty admin-card"><p>No hay usuarios adicionales.</p><button type="button" className="admin-button secondary" onClick={openAdd} disabled={busy}><Plus size={18}/> Añadir usuario</button></div>}
          </div>
        </> : <div className="admin-empty admin-detail-empty"><ShieldCheck size={32}/><strong>{view === "users" ? "Selecciona un usuario" : "Selecciona una minitool"}</strong><p>{view === "users" ? "Gestiona sus permisos y consulta sus espacios." : "Configura su almacenamiento y sus accesos."}</p></div>}
      </section>
    </div>

    {(dirty || error || status) && <footer className="admin-save-bar">
      {error ? <p role="alert" className="admin-error"><AlertTriangle size={17}/>{error}</p> : <p role="status" className={dirty ? "admin-pending" : "admin-success"}>{dirty ? <AlertTriangle size={17}/> : <Check size={17}/>} {dirty ? "Cambios pendientes" : status}</p>}
      {dirty ? <div className="admin-actions"><button type="button" className="admin-button secondary" disabled={busy} onClick={discard}>Descartar</button><button type="button" className="admin-button primary" disabled={busy} onClick={() => modeChanges.length ? setModal({ kind: "mode" }) : void save()}><Save size={17}/>{busy ? "Guardando…" : "Guardar cambios"}</button></div> : <button type="button" className="admin-icon" aria-label="Cerrar mensaje" onClick={clearFeedback}><X size={18}/></button>}
    </footer>}

    {modal && <Dialog title={modal.kind === "exit" ? "Cambios sin guardar" : modal.kind === "add" ? "Añadir usuario" : modal.kind === "account" ? "Mi cuenta" : modal.kind === "remove" ? "Retirar accesos" : "Cambiar modo de datos"} close={() => setModal(null)}>
      {modal.kind === "exit" ? <div className="admin-dialog-content">
        <p>Si sales ahora, perderás los cambios de configuración.</p>
        <div className="admin-actions"><button type="button" className="admin-button secondary" onClick={() => setModal(null)}>Seguir editando</button><button type="button" className="admin-button danger-solid" onClick={() => { flushSync(() => { discard(); setModal(null); }); modal.target.click(); }}>Salir sin guardar</button></div>
      </div> : modal.kind === "add" ? <form className="admin-dialog-content" onSubmit={e => { e.preventDefault(); add(); }}>
        <label htmlFor="admin-email">Correo de Google</label><input id="admin-email" className="hub-input" type="email" placeholder="correo@gmail.com" value={email} onChange={e => { setEmail(e.target.value); setEmailError(""); }} required autoComplete="email" maxLength={254}/>
        {emailError && <p role="alert" className="admin-error">{emailError}</p>}<p>Después podrás elegir las minitools a las que tendrá acceso.</p><button className="admin-button primary" type="submit" disabled={!email.trim() || busy}><Plus size={18}/> Añadir usuario</button>
      </form> : modal.kind === "account" ? <div className="admin-dialog-content"><div className="admin-account-detail"><ShieldCheck size={26}/><div><strong>Administrador · Acceso completo</strong><p>{preview ? "Sesión privada de validación" : adminEmail}</p></div></div><p>Tu cuenta puede acceder a todas las minitools, gestionar permisos y consultar espacios individuales en solo lectura.</p></div> : modal.kind === "remove" ? <div className="admin-dialog-content"><p>Se retirarán todos los permisos de <strong>{modal.email}</strong> cuando guardes. Sus datos se conservarán.</p><div className="admin-actions"><button type="button" className="admin-button secondary" onClick={() => setModal(null)}>Cancelar</button><button type="button" className="admin-button danger-solid" onClick={() => remove(modal.email)}>Retirar</button></div></div> : <div className="admin-dialog-content">
        <p>Se aplicarán los siguientes cambios:</p><ul className="admin-confirm-list">{modeChanges.map(item => <li key={item.id}><strong>{registry.find(r => r.id === item.id)?.name}</strong><span>{nameFor(modeFor(saved,item.id))} → {nameFor(item.mode)}</span></li>)}</ul><p>Los datos anteriores no se borran ni se copian. Volver al modo previo recupera su espacio.</p><div className="admin-actions"><button type="button" className="admin-button secondary" onClick={() => setModal(null)}>Cancelar</button><button type="button" className="admin-button primary" onClick={() => void save()}>Confirmar y guardar</button></div>
      </div>}
    </Dialog>}
  </div>;
}
