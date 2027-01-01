"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowLeftRight, ArrowRight, Check, ChevronRight, CircleCheck, CreditCard, Plus, RefreshCw, Search, Settings2, Trash2, Users, Wallet, X, PencilLine } from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { ToolOpening } from "@/components/ToolOpening";
import { accounts, accountName, balances, dateLabel, expenseStatus, expenseType, inputAmount, money, parseCents, reconcile, suggestedTransfers, today, validateNames, type Account, type EntryKind, type Expense, type FinancialMovement, type Movement, type Mutation, type Names, type Snapshot, type Transfer } from "./model";
import "./workspace.css";

const api = "/api/couple-balance";
type Draft = { id: string; kind: EntryKind; date: string; concept: string; amount: string; from: Account | ""; to: Account | ""; editing: boolean; expenseId?: string; max?: number; returnGlobal?: boolean };
type Modal = { type: "entry"; draft: Draft } | { type: "detail"; id: string } | { type: "global" } | { type: "names"; names: Names } | { type: "delete"; entry: Movement };
function blank(kind: EntryKind, transfer?: Transfer, returnGlobal = false): Draft {
  return { id: crypto.randomUUID(), kind, date: today(), concept: kind === "transfer" ? "Liquidación" : "", amount: transfer ? inputAmount(transfer.cents) : "", from: transfer?.from ?? "", to: transfer?.to ?? "", editing: false, max: transfer?.cents, returnGlobal };
}
function edit(entry: FinancialMovement): Draft {
  return { id: entry.id, kind: entry.kind, date: entry.date, concept: entry.concept, amount: inputAmount(entry.cents), from: entry.from, to: entry.to, editing: true, ...(entry.kind === "transfer" ? { expenseId: entry.expenseId } : {}) };
}
function paymentFor(expense: Expense, remaining: number): Draft {
  return { ...blank("transfer", { from: expense.to, to: expense.from, cents: remaining }), concept: ("Liquidación: " + expense.concept).slice(0, 120), expenseId: expense.id };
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
  const [tab, setTab] = useState<"pending" | "history">("pending");
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState("");
  const reconciled = useMemo(() => reconcile(snapshot?.movements ?? []), [snapshot]);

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
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 3000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function open(next: Modal) {
    setModalError(""); setStale(false); setModal(next);
  }
  function close() { if (!busyRef.current) { setModal(null); setModalError(""); setStale(false); } }
  async function mutate(mutation: Mutation, nextModal: Modal | null = null) {
    if (busyRef.current || stale) return;
    busyRef.current = true;
    setBusy(true); setModalError(""); generation.current++; setRefreshing(false);
    try {
      const response = await scopedFetch(api, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(mutation) });
      const data = await response.json();
      if (!response.ok) {
        if (response.status === 409 || response.status >= 500) setStale(true);
        setModalError(data.error || "No se pudo guardar.");
        return;
      }
      setSnapshot(data); setModal(nextModal);
      setNotice(mutation.op === "delete" ? "Movimiento eliminado" : mutation.op === "names" ? "Nombres guardados" : mutation.entry.kind === "expense" ? "Gasto guardado" : mutation.entry.kind === "offset" ? "Gastos compensados" : "Pago registrado");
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
  const isPending = (entry: Movement) => entry.kind === "expense" && (reconciled.expenses.get(entry.id)?.remaining ?? entry.cents) > 0;
  const openCount = movements.filter(isPending).length;
  const byId = new Map(movements.map(m => [m.id, m]));
  const rows = movements.map((movement, index) => ({ movement, index }))
    .filter(({ movement }) => (tab === "history" || isPending(movement)) && (!query.trim() || [movement.concept, ...(movement.kind === "offset" ? [] : [name(movement.from), name(movement.to)]), expenseType(movement)].join(" ").toLocaleLowerCase("es").includes(query.trim().toLocaleLowerCase("es"))))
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
    const target = draft.expenseId ? byId.get(draft.expenseId) : undefined;
    const original = draft.editing ? byId.get(draft.id) : undefined;
    const max = target?.kind === "expense" ? (reconciled.expenses.get(target.id)?.remaining ?? 0) + (original?.kind === "transfer" ? original.cents : 0) : draft.max;
    if (max !== undefined && cents > max) { setModalError("El importe no puede superar " + money(max) + "."); return; }
    const common = { id: draft.id, date: draft.date, concept: draft.concept.trim(), cents, from: draft.from, to: draft.to };
    const entry: FinancialMovement = draft.kind === "expense" ? { ...common, kind: "expense" } : { ...common, kind: "transfer", ...(draft.expenseId ? { expenseId: draft.expenseId } : {}) };
    void mutate({ revision, op: "save", entry }, draft.returnGlobal ? { type: "global" } : null);
  }
  const enabled = !readOnly && !refreshing && !error && reconciled.valid;
  const modalFeedback = <>{modalError && <p className="cd-error" role="alert">{modalError}</p>}{stale && <button className="cd-secondary" type="button" onClick={() => { close(); void refresh(); }}>Cerrar y actualizar saldo</button>}</>;
  const detail = modal?.type === "detail" ? byId.get(modal.id) : undefined;
  const linked = modal?.type === "entry" && modal.draft.expenseId ? byId.get(modal.draft.expenseId) : undefined;

  return <section className="cd-workspace" aria-label="EntreDos">
    <div className="cd-overview">
      <div className="cd-overview-top">
        <div className="cd-overview-title"><span>Saldo neto pendiente</span><strong className="cd-pending">{money(pending)}</strong></div>
        <div className="cd-overview-controls">
          <div className="cd-actions">
            <button className="cd-icon cd-plain-icon" aria-label="Actualizar saldo" disabled={refreshing} onClick={() => void refresh()}><RefreshCw size={17} className={refreshing ? "cd-spin" : ""}/></button>
            {!readOnly && <button className="cd-icon cd-plain-icon" aria-label="Configurar nombres" disabled={!enabled} onClick={() => open({ type: "names", names: { ...names } })}><Settings2 size={19}/></button>}
          </div>
          <button className="cd-global-link" onClick={() => open({ type: "global" })}>Liquidación global <ChevronRight size={15}/></button>
        </div>
      </div>
      <div className="cd-balances">
        {accounts.map(account => <div className="cd-account" key={account}>
          <div className="cd-account-name" title={name(account)}><span className="cd-account-dot" data-account={account}/><span>{name(account)}</span></div>
          <strong className={net[account] > 0 ? "cd-positive" : net[account] < 0 ? "cd-negative" : ""}>{net[account] > 0 ? "+" : net[account] < 0 ? "−" : ""}{money(Math.abs(net[account]))}</strong>
          <span className="cd-account-status">{net[account] > 0 ? "Recibe" : net[account] < 0 ? "Debe" : "Al día"}</span>
        </div>)}
      </div>
    </div>
    {error && <p className="cd-error" role="alert">{error} <button onClick={() => void refresh()}>Reintentar</button></p>}
    {!reconciled.valid && <p className="cd-error" role="alert">Hay movimientos incompatibles. No se pueden registrar pagos hasta revisarlos.</p>}
    <div className="cd-toolbar">
      <div className="cd-tabs" aria-label="Vistas">
        <button aria-pressed={tab === "pending"} onClick={() => { setTab("pending"); setQuery(""); }}>Pendientes <span>{openCount}</span></button>
        <button aria-pressed={tab === "history"} onClick={() => { setTab("history"); setQuery(""); }}>Historial</button>
      </div>
      {tab === "history" && <label className="cd-search"><Search size={16}/><input aria-label="Buscar movimientos" placeholder="Buscar" value={query} onChange={event => setQuery(event.target.value)}/></label>}
    </div>
    <div className="cd-scroll cd-history">
      {rows.length ? rows.map(entry => {
        const state = entry.kind === "expense" ? reconciled.expenses.get(entry.id) : undefined;
        const remaining = state?.remaining ?? (entry.kind === "expense" ? entry.cents : 0);
        const status = entry.kind === "expense" && state ? expenseStatus(entry, state) : expenseType(entry);
        return <article className="cd-movement" key={entry.id} data-movement-id={entry.id}>
          <button className="cd-movement-main" aria-label={"Ver " + entry.concept} onClick={() => open({ type: "detail", id: entry.id })}>
            <span className="cd-movement-icon" data-kind={entry.kind} data-account={entry.kind === "offset" ? "offset" : entry.from}>{entry.kind === "offset" ? <CircleCheck size={19}/> : entry.kind === "transfer" ? <ArrowLeftRight size={19}/> : <CreditCard size={19}/>}</span>
            <span className="cd-movement-body"><strong>{entry.concept}</strong>
              {entry.kind === "expense" ? <span className="cd-route">{name(entry.from)} pagó · Para {name(entry.to)}</span> : entry.kind === "transfer" ? <span className="cd-route">{name(entry.from)} <ArrowRight size={12}/> {name(entry.to)}</span> : null}
              <small>{dateLabel(entry.date)} · {entry.kind === "expense" ? expenseType(entry) : status}</small>
            </span>
          </button>
          <div className="cd-movement-value">
            {entry.kind !== "offset" && <strong className="cd-movement-amount">{money(entry.cents)}</strong>}
            {entry.kind === "expense" && <span className={"cd-movement-status " + (remaining === 0 ? "cd-done" : remaining < entry.cents ? "cd-partial" : "")}>{remaining === 0 ? <><Check size={12}/>{status}</> : remaining < entry.cents ? money(remaining) + " pendientes" : "Pendiente"}</span>}
            {entry.kind === "offset" && <span className="cd-movement-status cd-done">Sin transferencia</span>}
          </div>
          {entry.kind === "expense" && remaining > 0 && !readOnly
            ? <button className="cd-row-pay" aria-label={"Liquidar " + entry.concept} disabled={!enabled} onClick={() => open({ type: "entry", draft: paymentFor(entry, remaining) })}>Liquidar <ArrowRight size={13}/></button>
            : <ChevronRight className="cd-chevron" size={15}/>}
        </article>;
      }) : <div className="cd-empty"><CircleCheck size={30}/><strong>{query ? "No hay coincidencias" : tab === "pending" ? "Sin gastos pendientes" : "Aún no hay movimientos"}</strong><span>{query ? "Prueba con otro concepto." : tab === "pending" && movements.length ? "Consulta los movimientos anteriores en Historial." : "Añadid un gasto cuando paguéis por otra cuenta."}</span></div>}
    </div>
    {!readOnly && <div className="cd-bottom">
      {notice && <span className="cd-notice" role="status"><Check size={15}/>{notice}</span>}
      <button className="cd-primary cd-add" disabled={!enabled} onClick={() => open({ type: "entry", draft: blank("expense") })}><Plus size={20}/> Nuevo gasto</button>
    </div>}

    {modal && <Sheet title={modal.type === "names" ? "Configurar nombres" : modal.type === "global" ? "Liquidación global" : modal.type === "detail" ? "Detalle del movimiento" : modal.type === "delete" ? "Eliminar movimiento" : modal.draft.expenseId ? (modal.draft.editing ? "Editar pago individual" : "Liquidar gasto") : modal.draft.editing ? "Editar movimiento" : modal.draft.kind === "transfer" ? "Registrar pago" : "Nuevo gasto"} busy={busy} onClose={close}>
      {modal.type === "global" && <div className="cd-form">
        <div className="cd-global-total"><span>Saldo neto por compensar</span><strong>{money(pending)}</strong></div>
        {transfers.length ? <><p className="cd-hint">Propuesta mínima entre las tres cuentas. Registra cada transferencia únicamente cuando esté hecha; puedes pagar una parte.</p>
          {transfers.map(transfer => <div className="cd-transfer" key={transfer.from + transfer.to}>
            <div className="cd-transfer-line"><span>{name(transfer.from)} <ArrowRight size={16}/> {name(transfer.to)}</span><strong>{money(transfer.cents)}</strong></div>
            {!readOnly && <button className="cd-secondary" disabled={!enabled} onClick={() => open({ type: "entry", draft: blank("transfer", transfer, true) })}>Registrar pago</button>}
          </div>)}</> : <div className="cd-global-zero"><CircleCheck size={23}/><div><strong>{openCount ? "Sin transferencias necesarias" : "Todo compensado"}</strong><p>{openCount ? "Los gastos pendientes se contrarrestan. Puedes cerrarlos por compensación sin mover dinero." : "No hay importes pendientes."}</p></div></div>}
        {pending === 0 && openCount > 0 && !readOnly && <button className="cd-primary" disabled={!enabled || busy || stale} onClick={() => void mutate({ revision, op: "save", entry: { id: crypto.randomUUID(), kind: "offset", date: today(), concept: "Compensación de gastos" } }, { type: "global" })}>Compensar pendientes</button>}
        {modalFeedback}
        {!readOnly && <button className="cd-secondary" disabled={!enabled} onClick={() => open({ type: "entry", draft: blank("transfer", undefined, true) })}><Plus size={16}/> Registrar otro pago</button>}
      </div>}
      {modal.type === "detail" && detail && <div className="cd-form">
        <div className="cd-detail-top"><strong>{detail.concept}</strong>{detail.kind !== "offset" && <span>{money(detail.cents)}</span>}</div>
        <p className="cd-hint">{dateLabel(detail.date)} · {expenseType(detail)}</p>
        {detail.kind === "expense" ? <div className="cd-detail-summary"><div><span>Pagó</span><strong>{name(detail.from)}</strong></div><div><span>Correspondía a</span><strong>{name(detail.to)}</strong></div></div> : detail.kind === "transfer" ? <div className="cd-detail-route"><span>{name(detail.from)}</span><ArrowRight size={19}/><span>{name(detail.to)}</span></div> : null}
        {detail.kind === "expense" && (() => {
          const state = reconciled.expenses.get(detail.id) ?? { remaining: detail.cents, allocations: [] };
          return <>
            <div className="cd-detail-summary"><div><span>Liquidado</span><strong>{money(detail.cents - state.remaining)}</strong></div><div><span>Pendiente</span><strong>{money(state.remaining)}</strong></div></div>
            {state.allocations.length > 0 && <div className="cd-allocation-list"><h3>Liquidaciones</h3>{state.allocations.map((allocation, i) => <button key={allocation.movementId + "-" + i} className="cd-allocation" onClick={() => open({ type: "detail", id: allocation.movementId })}><span>{allocation.source === "individual" ? "Pago individual" : allocation.source === "offset" ? "Compensación" : "Pago global"}<small>{dateLabel(byId.get(allocation.movementId)?.date ?? detail.date)}</small></span><strong>{money(allocation.cents)}</strong><ChevronRight size={14}/></button>)}</div>}
            {state.remaining > 0 && !readOnly && <button className="cd-primary" disabled={!enabled} onClick={() => open({ type: "entry", draft: paymentFor(detail, state.remaining) })}>Liquidar {money(state.remaining)}</button>}
          </>;
        })()}
        {detail.kind === "transfer" && detail.expenseId && <button className="cd-secondary cd-related" onClick={() => open({ type: "detail", id: detail.expenseId! })}>Gasto: {byId.get(detail.expenseId)?.concept ?? "Vinculado"} <ChevronRight size={15}/></button>}
        {detail.kind === "offset" && <p className="cd-note">Compensación contable de deudas recíprocas. No se ha registrado una transferencia bancaria.</p>}
        {!readOnly && <div className="cd-form-actions">{detail.kind !== "offset" && <button className="cd-secondary" disabled={!enabled} onClick={() => open({ type: "entry", draft: edit(detail) })}><PencilLine size={16}/> Editar</button>}<button className="cd-danger" disabled={!enabled || (detail.kind === "expense" && movements.some(e => e.kind === "transfer" && e.expenseId === detail.id))} onClick={() => open({ type: "delete", entry: detail })}><Trash2 size={16}/> Eliminar</button></div>}
        {detail.kind === "expense" && movements.some(e => e.kind === "transfer" && e.expenseId === detail.id) && <p className="cd-hint">Para eliminar este gasto, elimina primero sus pagos individuales vinculados.</p>}
      </div>}
      {modal.type === "entry" && <form className="cd-form" onSubmit={event => submitEntry(event, modal.draft)}>
        {(linked?.kind === "expense" || modal.draft.max !== undefined && modal.draft.kind === "transfer") && <div className="cd-pay-context">
          {linked?.kind === "expense" ? <><span>Gasto seleccionado</span><strong>{linked.concept}</strong></> : <span>Liquidación global</span>}
          {modal.draft.from && modal.draft.to && <div className="cd-detail-route"><span>{name(modal.draft.from)}</span><ArrowRight size={17}/><span>{name(modal.draft.to)}</span></div>}
        </div>}
        {!modal.draft.expenseId && <label>Concepto<input value={modal.draft.concept} required maxLength={120} placeholder={modal.draft.kind === "expense" ? "Ej. Compra supermercado" : "Liquidación"} onChange={event => patchDraft({ concept: event.target.value })}/></label>}
        <div className="cd-form-pair"><label>Importe (€)<input inputMode="decimal" value={modal.draft.amount} required placeholder="0,00" onChange={event => patchDraft({ amount: event.target.value })}/></label><label>Fecha<input type="date" value={modal.draft.date} min="1900-01-01" max="9999-12-31" required onChange={event => patchDraft({ date: event.target.value })}/></label></div>
        {!modal.draft.expenseId && modal.draft.max === undefined && <>
          <AccountChoice label={modal.draft.kind === "expense" ? "¿Quién pagó?" : "¿Desde qué cuenta?"} names={names} value={modal.draft.from} disabledAccount={modal.draft.to} onChange={from => patchDraft({ from })}/>
          <AccountChoice label={modal.draft.kind === "expense" ? "¿A quién correspondía?" : "¿Quién recibió el dinero?"} names={names} value={modal.draft.to} disabledAccount={modal.draft.from} onChange={to => patchDraft({ to })}/>
        </>}
        {modal.draft.kind === "expense" && modal.draft.from && modal.draft.to && <div className="cd-note">{name(modal.draft.to)} debe a {name(modal.draft.from)}{parseCents(modal.draft.amount) ? " " + money(parseCents(modal.draft.amount)!) : " el importe completo"}.</div>}
        {modal.draft.kind === "transfer" && <div className="cd-note">Registra el dinero que ya se ha devuelto. Puedes liquidar todo o solo una parte{modal.draft.expenseId ? " de este gasto" : ""}.</div>}
        {modalFeedback}
        <div className="cd-form-actions"><button type="submit" className="cd-primary" disabled={busy || stale}>{busy ? "Guardando…" : modal.draft.kind === "transfer" ? "Guardar pago" : "Guardar gasto"}</button></div>
      </form>}
      {modal.type === "names" && <form className="cd-form" onSubmit={event => { event.preventDefault(); const next = validateNames(modal.names); if (!next) { setModalError("Introduce dos nombres distintos y diferentes de Conjunta."); return; } void mutate({ revision, op: "names", names: next }); }}>
        {(["first", "second"] as const).map((account, index) => <label key={account}>Persona {index + 1}<input required maxLength={24} value={modal.names[account]} onChange={event => setModal({ ...modal, names: { ...modal.names, [account]: event.target.value } })}/></label>)}
        <p className="cd-hint">Los nombres se comparten y cambiarán en todo el historial. No alteran los importes ni las cuentas.</p>{modalFeedback}<button type="submit" className="cd-primary" disabled={busy || stale}>{busy ? "Guardando…" : "Guardar nombres"}</button>
      </form>}
      {modal.type === "delete" && <div className="cd-form"><p>Se eliminará «{modal.entry.concept}»{modal.entry.kind !== "offset" ? " (" + money(modal.entry.cents) + ")" : ""} y se recalculará el saldo.</p>{modalFeedback}<div className="cd-form-actions"><button className="cd-secondary" disabled={busy} onClick={() => open({ type: "detail", id: modal.entry.id })}>Cancelar</button><button className="cd-danger" disabled={busy || stale} onClick={() => void mutate({ revision, op: "delete", id: modal.entry.id })}>{busy ? "Eliminando…" : "Eliminar"}</button></div></div>}
    </Sheet>}
  </section>;
}
