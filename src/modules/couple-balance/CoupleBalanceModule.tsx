"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowDownLeft, ArrowLeftRight, ArrowRight, ArrowUpRight, Check, ChevronRight, CircleCheck, CreditCard, Plus, RefreshCw, Search, Settings2, Trash2, Users, Wallet, X } from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { ToolOpening } from "@/components/ToolOpening";
import { accounts, accountName, balances, dateLabel, expenseType, inputAmount, money, parseCents, suggestedTransfers, today, validateNames, type Account, type EntryKind, type Movement, type Mutation, type Names, type Snapshot, type Transfer } from "./model";
import "./workspace.css";

const api = "/api/couple-balance";
type Draft = { id: string; kind: EntryKind; date: string; concept: string; amount: string; from: Account | ""; to: Account | ""; editing: boolean };
type Modal = { type: "entry"; draft: Draft } | { type: "names"; names: Names } | { type: "delete"; entry: Movement };
function blank(kind: EntryKind, transfer?: Transfer): Draft {
  return { id: crypto.randomUUID(), kind, date: today(), concept: kind === "transfer" ? "Liquidación" : "", amount: transfer ? inputAmount(transfer.cents) : "", from: transfer?.from ?? "", to: transfer?.to ?? "", editing: false };
}
function edit(entry: Movement): Draft {
  return { id: entry.id, kind: entry.kind, date: entry.date, concept: entry.concept, amount: inputAmount(entry.cents), from: entry.from, to: entry.to, editing: true };
}

function Sheet({ title, children, onClose, busy }: { title: string; children: ReactNode; onClose: () => void; busy: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => { dialog?.close(); };
  }, []);
  return <dialog ref={ref} className="cd-sheet" aria-labelledby="cd-dialog-title"
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}
    onClick={event => { if (event.target === event.currentTarget && !busy) onClose(); }}>
    <div className="cd-sheet-inner">
      <div className="cd-sheet-head"><h2 id="cd-dialog-title">{title}</h2><button className="cd-icon" type="button" aria-label="Cerrar" onClick={onClose} disabled={busy}><X size={20}/></button></div>
      {children}
    </div>
  </dialog>;
}

function AccountChoice({ label, names, value, disabledAccount, onChange }: { label: string; names: Names; value: Account | ""; disabledAccount?: Account | ""; onChange: (value: Account) => void }) {
  return <fieldset className="cd-choice">
    <legend>{label}</legend>
    <div className="cd-choice-row">
      {accounts.map(account => <label key={account} className={value === account ? "cd-selected" : ""} title={accountName(names, account)}>
        <input type="radio" name={label} value={account} checked={value === account} disabled={disabledAccount === account} onChange={() => onChange(account)} required/>
        {account === "joint" ? <Users size={17}/> : <Wallet size={17}/>}
        <span>{accountName(names, account)}</span>
        {value === account && <Check size={14} className="cd-choice-check"/>}
      </label>)}
    </div>
  </fieldset>;
}

export function CoupleBalanceModule() {
  const { scopedFetch, mode, readOnly } = useWorkspace();
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(mode === "shared");
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [modalError, setModalError] = useState("");
  const [stale, setStale] = useState(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const generation = useRef(0);
  const [modal, setModal] = useState<Modal | null>(null);
  const [tab, setTab] = useState<"history" | "settle">("history");
  const [filter, setFilter] = useState<"all" | EntryKind>("all");
  const [query, setQuery] = useState("");

  const refresh = useCallback(async () => {
    const epoch = ++generation.current;
    setRefreshing(true);
    setError("");
    try {
      const response = await scopedFetch(api);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "No se pudo cargar.");
      if (epoch === generation.current) setSnapshot(data);
    } catch (e) {
      if (epoch === generation.current) setError(e instanceof Error ? e.message : "No se pudo cargar.");
    } finally {
      if (epoch === generation.current) { setLoading(false); setRefreshing(false); }
    }
  }, [scopedFetch]);
  const invalidate = useCallback(() => { generation.current++; }, []);
  useEffect(() => {
    const timer = mode === "shared" ? window.setTimeout(() => void refresh(), 0) : undefined;
    return () => { window.clearTimeout(timer); invalidate(); };
  }, [mode, refresh, invalidate]);
  useEffect(() => {
    if (modal || busy || mode !== "shared") return;
    const onFocus = () => { if (document.visibilityState === "visible") void refresh(); };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => { window.removeEventListener("focus", onFocus); document.removeEventListener("visibilitychange", onFocus); };
  }, [modal, busy, mode, refresh]);

  function open(next: Modal) {
    setModalError(""); setStale(false); setModal(next);
  }
  function close() { if (!busyRef.current) { setModal(null); setModalError(""); setStale(false); } }
  async function mutate(mutation: Mutation) {
    if (busyRef.current || stale) return;
    busyRef.current = true;
    setBusy(true); setModalError(""); generation.current++; setRefreshing(false);
    try {
      const response = await scopedFetch(api, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(mutation) });
      const data = await response.json();
      if (!response.ok) {
        if (response.status === 409 || response.status >= 500) setStale(true);
        throw new Error(data.error || "No se pudo guardar.");
      }
      setSnapshot(data); setModal(null);
    } catch (e) {
      setModalError(e instanceof Error ? e.message : "No se pudo guardar.");
      // A network failure may mean the server did save the operation.
      setStale(true);
    } finally { busyRef.current = false; setBusy(false); }
  }
  if (mode !== "shared") return <div className="cd-config"><Users size={30}/><h2>Un espacio para los dos</h2><p>Activa el modo compartido de EntreDos en Administración y da acceso a ambas cuentas. Así veréis los mismos movimientos y no habrá saldos separados.</p><a href="/admin">Abrir administración</a></div>;
  if (loading) return <ToolOpening />;
  if (!snapshot) return <div className="cd-config" role="alert"><p>{error || "No se ha podido cargar el saldo."}</p><button className="cd-primary" onClick={() => void refresh()}>Reintentar</button></div>;

  const { names, movements, revision } = snapshot;
  const name = (account: Account) => accountName(names, account);
  const net = balances(movements);
  const transfers = suggestedTransfers(movements);
  const pending = transfers.reduce((sum, transfer) => sum + transfer.cents, 0);
  const rows = movements.map((movement, index) => ({ movement, index }))
    .filter(({ movement }) => (filter === "all" || movement.kind === filter) && (!query.trim() || [movement.concept, name(movement.from), name(movement.to), expenseType(movement)].join(" ").toLocaleLowerCase("es").includes(query.trim().toLocaleLowerCase("es"))))
    .sort((a, b) => b.movement.date.localeCompare(a.movement.date) || b.index - a.index)
    .map(({ movement }) => movement);
  function patchDraft(patch: Partial<Draft>) {
    setModal(current => current?.type === "entry" ? { ...current, draft: { ...current.draft, ...patch } } : current);
    setModalError("");
  }
  function submitEntry(event: FormEvent, draft: Draft) {
    event.preventDefault();
    const cents = parseCents(draft.amount);
    if (!cents || !draft.from || !draft.to || draft.from === draft.to || !draft.concept.trim()) {
      setModalError("Completa el concepto, el importe y las dos cuentas."); return;
    }
    void mutate({ revision, op: "save", entry: { id: draft.id, kind: draft.kind, date: draft.date, concept: draft.concept.trim(), cents, from: draft.from, to: draft.to } });
  }
  const enabled = !readOnly && !refreshing && !error;
  const modalFeedback = <>{modalError && <p className="cd-error" role="alert">{modalError}</p>}{stale && <button className="cd-secondary" type="button" onClick={() => { close(); void refresh(); }}>Cerrar y actualizar saldo</button>}</>;

  return <section className="cd-workspace" aria-label="EntreDos">
    <div className="cd-top">
      <div className="cd-section-label"><Wallet size={16}/> Saldo pendiente</div>
      <div className="cd-actions">
        <button className="cd-icon" aria-label="Actualizar saldo" disabled={refreshing} onClick={() => void refresh()}><RefreshCw size={17} className={refreshing ? "cd-spin" : ""}/></button>
        {!readOnly && <button className="cd-icon" aria-label="Configurar nombres" disabled={!enabled} onClick={() => open({ type: "names", names: { ...names } })}><Settings2 size={19}/></button>}
      </div>
    </div>
    <div className="cd-summary">
      <div className="cd-summary-heading"><span className="cd-pending">{money(pending)}</span><span className={pending ? "cd-status" : "cd-status cd-zero"}>{pending ? "Por compensar" : <><CircleCheck size={15}/> Al día</>}</span></div>
      <div className="cd-balances">
        {accounts.map(account => <div className="cd-account" key={account}>
          <div className="cd-account-name" title={name(account)}>{account === "joint" ? <Users size={16}/> : <Wallet size={16}/>} <span>{name(account)}</span></div>
          <strong className={net[account] > 0 ? "cd-positive" : net[account] < 0 ? "cd-negative" : ""}>{money(Math.abs(net[account]))}</strong>
          <span className="cd-account-status">{net[account] > 0 ? <><ArrowDownLeft size={13}/> Recibe</> : net[account] < 0 ? <><ArrowUpRight size={13}/> Debe</> : "Sin saldo"}</span>
        </div>)}
      </div>
      {!readOnly && <div className="cd-main-actions">
        <button className="cd-primary" disabled={!enabled} onClick={() => open({ type: "entry", draft: blank("expense") })}><Plus size={19}/> Nuevo gasto</button>
        <button className="cd-secondary" onClick={() => setTab("settle")}><ArrowLeftRight size={17}/> Liquidar</button>
      </div>}
    </div>
    {error && <p className="cd-error" role="alert">{error} <button onClick={() => void refresh()}>Reintentar</button></p>}
    <div className="cd-tabs" aria-label="Vistas">
      <button aria-pressed={tab === "history"} onClick={() => setTab("history")}>Movimientos <span>{movements.length}</span></button>
      <button aria-pressed={tab === "settle"} onClick={() => setTab("settle")}>Liquidación {pending > 0 && <span>{transfers.length}</span>}</button>
    </div>
    {tab === "history" ? <>
      <div className="cd-filters">
        <div className="cd-segments">{([["all", "Todos"], ["expense", "Gastos"], ["transfer", "Pagos"]] as const).map(([value, label]) => <button key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>)}</div>
        <label className="cd-search"><Search size={16}/><input aria-label="Buscar movimientos" placeholder="Buscar" value={query} onChange={event => setQuery(event.target.value)}/></label>
      </div>
      <div className="cd-scroll cd-history">
        {rows.length ? rows.map(entry => <button className="cd-movement" key={entry.id} disabled={readOnly || !enabled} onClick={() => open({ type: "entry", draft: edit(entry) })}>
          <span className={entry.kind === "transfer" ? "cd-movement-icon cd-transfer-icon" : "cd-movement-icon"}>{entry.kind === "transfer" ? <ArrowLeftRight size={19}/> : <CreditCard size={19}/>}</span>
          <span className="cd-movement-body"><strong>{entry.concept}</strong><span>{name(entry.from)} <ArrowRight size={12}/> {name(entry.to)}</span><small>{dateLabel(entry.date)} · {expenseType(entry)}</small></span>
          <strong className="cd-movement-amount">{money(entry.cents)}</strong>{!readOnly && <ChevronRight className="cd-chevron" size={15}/>}
        </button>) : <div className="cd-empty"><Wallet size={25}/><strong>{movements.length ? "No hay coincidencias" : "Aún no hay movimientos"}</strong><span>{movements.length ? "Prueba con otros filtros." : "Añadid el primer gasto cuando paguéis de más."}</span></div>}
      </div>
    </> : <div className="cd-scroll cd-settlement">
      {transfers.length ? <><p className="cd-hint">Compensación neta entre las tres cuentas. Registra el pago únicamente cuando se haya realizado.</p>
        {transfers.map(transfer => <div className="cd-transfer" key={transfer.from + transfer.to}>
          <div className="cd-transfer-line"><span>{name(transfer.from)} <ArrowRight size={15}/> {name(transfer.to)}</span><strong>{money(transfer.cents)}</strong></div>
          {!readOnly && <button className="cd-secondary" disabled={!enabled} onClick={() => open({ type: "entry", draft: blank("transfer", transfer) })}>Registrar pago</button>}
        </div>)}</> : <div className="cd-empty"><CircleCheck size={29}/><strong>Todo compensado</strong><span>No hay importes pendientes.</span></div>}
      {!readOnly && <button className="cd-secondary cd-manual" disabled={!enabled} onClick={() => open({ type: "entry", draft: blank("transfer") })}><Plus size={16}/> Registrar otro pago</button>}
    </div>}
    {modal && <Sheet title={modal.type === "names" ? "Configurar nombres" : modal.type === "delete" ? "Eliminar movimiento" : modal.draft.editing ? "Editar movimiento" : modal.draft.kind === "transfer" ? "Registrar pago" : "Nuevo gasto"} busy={busy} onClose={close}>
      {modal.type === "entry" && <form className="cd-form" onSubmit={event => submitEntry(event, modal.draft)}>
        <label>Concepto<input value={modal.draft.concept} required maxLength={120} placeholder={modal.draft.kind === "expense" ? "Ej. Compra supermercado" : "Liquidación"} onChange={event => patchDraft({ concept: event.target.value })}/></label>
        <div className="cd-form-pair"><label>Importe (€)<input inputMode="decimal" value={modal.draft.amount} required placeholder="0,00" onChange={event => patchDraft({ amount: event.target.value })}/></label><label>Fecha<input type="date" value={modal.draft.date} min="1900-01-01" max="9999-12-31" required onChange={event => patchDraft({ date: event.target.value })}/></label></div>
        <AccountChoice label={modal.draft.kind === "expense" ? "¿Quién pagó?" : "¿Desde qué cuenta?"} names={names} value={modal.draft.from} disabledAccount={modal.draft.to} onChange={from => patchDraft({ from })}/>
        <AccountChoice label={modal.draft.kind === "expense" ? "¿A quién correspondía?" : "¿Quién recibió el dinero?"} names={names} value={modal.draft.to} disabledAccount={modal.draft.from} onChange={to => patchDraft({ to })}/>
        {modal.draft.kind === "expense" && modal.draft.from && modal.draft.to && <div className="cd-note">{name(modal.draft.to)} debe a {name(modal.draft.from)}{parseCents(modal.draft.amount) ? " " + money(parseCents(modal.draft.amount)!) : " el importe completo"}.</div>}
        {modal.draft.kind === "transfer" && <div className="cd-note">Anota una transferencia ya realizada. Puedes introducir un importe parcial.</div>}
        {modalFeedback}
        <div className="cd-form-actions">{modal.draft.editing && <button type="button" className="cd-danger cd-delete-icon" aria-label="Eliminar movimiento" disabled={busy || stale} onClick={() => open({ type: "delete", entry: movements.find(m => m.id === modal.draft.id)! })}><Trash2 size={19}/></button>}<button type="submit" className="cd-primary" disabled={busy || stale}>{busy ? "Guardando…" : modal.draft.kind === "transfer" ? "Guardar pago" : "Guardar gasto"}</button></div>
      </form>}
      {modal.type === "names" && <form className="cd-form" onSubmit={event => { event.preventDefault(); const next = validateNames(modal.names); if (!next) { setModalError("Introduce dos nombres distintos y diferentes de Conjunta."); return; } void mutate({ revision, op: "names", names: next }); }}>
        {(["first", "second"] as const).map((account, index) => <label key={account}>Persona {index + 1}<input required maxLength={24} value={modal.names[account]} onChange={event => setModal({ ...modal, names: { ...modal.names, [account]: event.target.value } })}/></label>)}
        <p className="cd-hint">Los nombres se comparten y cambiarán en todo el historial. No alteran los importes ni las cuentas.</p>{modalFeedback}<button type="submit" className="cd-primary" disabled={busy || stale}>{busy ? "Guardando…" : "Guardar nombres"}</button>
      </form>}
      {modal.type === "delete" && <div className="cd-form"><p>Se eliminará «{modal.entry.concept}» ({money(modal.entry.cents)}) y se recalculará el saldo.</p>{modalFeedback}<div className="cd-form-actions"><button className="cd-secondary" disabled={busy} onClick={() => open({ type: "entry", draft: edit(modal.entry) })}>Cancelar</button><button className="cd-danger" disabled={busy || stale} onClick={() => void mutate({ revision, op: "delete", id: modal.entry.id })}>{busy ? "Eliminando…" : "Eliminar"}</button></div></div>}
    </Sheet>}
  </section>;
}
