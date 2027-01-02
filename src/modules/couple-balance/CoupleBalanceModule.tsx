"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { ArrowRight, ArrowLeftRight, Check, ChevronDown, ChevronRight, CircleCheck, Plus, RefreshCw, Search, Settings2, Trash2, Users, X, PencilLine, Wallet, ShoppingBag } from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { ToolOpening } from "@/components/ToolOpening";
import { accounts, accountName, accountingCents, balances, contributionPlan, sharedExtraCredit, MAX_CENTS, dateLabel, expenseStatus, expenseType, inputAmount, money, parseCents, reconcile, suggestedTransfers, today, validateNames, type Account, type EntryKind, type Expense, type FinancialMovement, type Movement, type Mutation, type Names, type Snapshot, type Transfer, type JointPaymentMode } from "./model";
import "./workspace.css";

const api = "/api/couple-balance";
const PAGE_SIZE = 50;
const searchable = (value: string) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("es").trim();
type Draft = { id: string; kind: EntryKind; date: string; concept: string; amount: string; from: Account | ""; to: Account | ""; editing: boolean; expenseId?: string; max?: number; returnGlobal?: boolean; creditedTo?: "first" | "second"; jointMode?: JointPaymentMode; contributionBase?: string; newEntry?: boolean };
type Modal = { type: "entry"; draft: Draft } | { type: "detail"; id: string } | { type: "global" } | { type: "balance" } | { type: "names"; names: Names } | { type: "delete"; entry: Movement };
function blank(kind: EntryKind, transfer?: Transfer, returnGlobal = false): Draft {
  return { id: crypto.randomUUID(), kind, date: today(), concept: kind === "transfer" ? "Liquidación" : "", amount: transfer ? inputAmount(transfer.cents) : "", from: transfer?.from ?? "", to: transfer?.to ?? "", editing: false, max: transfer?.cents, returnGlobal };
}
function edit(entry: FinancialMovement): Draft {
  return { id: entry.id, kind: entry.kind, date: entry.date, concept: entry.concept,
    amount: inputAmount(entry.kind === "transfer" && entry.jointMode === "adjusted-contributions" ? accountingCents(entry) : entry.cents),
    from: entry.from, to: entry.to, editing: true,
    ...(entry.kind === "transfer" ? { expenseId: entry.expenseId, creditedTo: entry.creditedTo, jointMode: entry.jointMode,
      contributionBase: entry.contributionBaseCents !== undefined ? inputAmount(entry.contributionBaseCents) : undefined } : {}) };
}
function paymentFor(expense: Expense, remaining: number): Draft {
  return { ...blank("transfer", { from: expense.to, to: expense.from, cents: remaining }), concept: ("Liquidación: " + expense.concept).slice(0, 120), expenseId: expense.id };
}

function Sheet({ title, children, onClose, busy }: { title: string; children: ReactNode; onClose: () => void; busy: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    // Align with ToolHub's other centered dialogs, including when a mobile
    // software keyboard reduces the visual viewport.
    const viewport = window.visualViewport;
    const sync = () => {
      if (!viewport || viewport.scale > 1.05) {
        dialog.style.removeProperty("--cd-dialog-height");
        dialog.style.removeProperty("--cd-dialog-center");
        return;
      }
      dialog.style.setProperty("--cd-dialog-height", `${Math.max(1, viewport.height - 24)}px`);
      dialog.style.setProperty("--cd-dialog-center", `${viewport.offsetTop + viewport.height / 2}px`);
    };
    sync();
    viewport?.addEventListener("resize", sync);
    viewport?.addEventListener("scroll", sync);
    return () => {
      viewport?.removeEventListener("resize", sync);
      viewport?.removeEventListener("scroll", sync);
      if (dialog.open) dialog.close();
    };
  }, []);
  useEffect(() => { heading.current?.focus({ preventScroll: true }); ref.current?.querySelector(".cd-sheet-body")?.scrollTo({ top: 0 }); }, [title]);
  return <dialog ref={ref} className="cd-sheet" aria-labelledby="cd-dialog-title"
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}
    onClick={event => { if (event.target === event.currentTarget && !busy) onClose(); }}>
    <div className="cd-sheet-inner">
      <div className="cd-sheet-head"><h2 id="cd-dialog-title" ref={heading} tabIndex={-1}>{title}</h2><button className="cd-icon" type="button" aria-label="Cerrar" onClick={onClose} disabled={busy}><X size={20}/></button></div>
      <div className="cd-sheet-body">{children}</div>
    </div>
  </dialog>;
}

function AccountMark({ account, names, small = false }: { account: Account; names: Names; small?: boolean }) {
  const initials = account === "joint" ? null : accountName(names, account).trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toLocaleUpperCase("es") ?? "").join("");
  return <span className={"cd-avatar" + (small ? " cd-avatar-sm" : "")} data-account={account} aria-hidden="true">{account === "joint" ? <Users size={small ? 12 : 17}/> : initials}</span>;
}

type AccountOption = { account: Account; label?: string };
const allAccountOptions: AccountOption[] = accounts.map(account => ({ account }));

// Equal, keyboard-accessible cards for every account selection.
function AccountChoice({ label, names, value, options = allAccountOptions, disabled, onChange }: { label: string; names: Names; value: Account | ""; options?: AccountOption[]; disabled?: boolean; onChange: (value: Account) => void }) {
  return <fieldset className="cd-choice" disabled={disabled}>
    <legend>{label}</legend>
    <div className="cd-choice-row" data-options={options.length}>
      {options.map(({ account, label: optionLabel }) => <label key={account} className="cd-choice-option" data-selected={value === account} title={optionLabel ?? accountName(names, account)}>
        <input type="radio" name={label} value={account} checked={value === account} onChange={() => onChange(account)} required/>
        <AccountMark account={account} names={names}/>
        <span className="cd-choice-name">{optionLabel ?? accountName(names, account)}</span>
        <span className="cd-choice-check" aria-hidden="true"><Check size={12} strokeWidth={3}/></span>
      </label>)}
    </div>
  </fieldset>;
}

type PaymentMethod = "direct" | JointPaymentMode | "legacy";
function methodFor(draft: Draft): PaymentMethod { return draft.jointMode ?? (draft.creditedTo ? "legacy" : "direct"); }

function PaymentMethodChoice({ value, legacy, disabled, onChange }: { value: PaymentMethod; legacy: boolean; disabled: boolean; onChange: (value: PaymentMethod) => void }) {
  const options: { value: PaymentMethod; label: string }[] = [
    { value: "direct", label: "Directo" },
    { value: "adjusted-contributions", label: "Ajustar aporte" },
    { value: "shared-extra", label: "Ingreso extra" },
  ];
  if (legacy) options.push({ value: "legacy", label: "Anterior" });
  return <fieldset className="cd-choice" disabled={disabled}>
    <legend>Cómo liquidar</legend>
    <div className="cd-method-options" data-options={options.length}>
      {options.map(option => <label key={option.value} className="cd-method-option" data-selected={value === option.value}>
        <input type="radio" name="Método de liquidación" value={option.value} checked={value === option.value} onChange={() => onChange(option.value)} required/>
        <span>{option.label}</span>
      </label>)}
    </div>
  </fieldset>;
}

// The same two rows are always present. Changing the method or editing an
// amount changes only their contents, never the size of the form.
function SettlementResult({ method, names, debtor, creditor, credit, entered, limit, plan, base, onBaseChange, disabled, error }: {
  method: PaymentMethod; names: Names; debtor: Account; creditor: Account;
  credit: number | null; entered: number | null; limit?: number; plan: ReturnType<typeof contributionPlan>; base: string;
  onBaseChange: (value: string) => void; disabled: boolean; error: string;
}) {
  const adjusted = method === "adjusted-contributions";
  const extra = method === "shared-extra";
  const validPlan = adjusted && plan && (limit === undefined || credit !== null && credit <= limit) ? plan : null;
  const withinLimit = credit !== null && (limit === undefined || credit <= limit);
  const cells = adjusted ? [
    { account: debtor, label: accountName(names, debtor), cents: validPlan?.debtorCents },
    { account: creditor, label: accountName(names, creditor), cents: validPlan?.creditorCents },
  ] : [
    { account: undefined, label: "Liquida", cents: credit ?? undefined },
    { account: undefined, label: limit === undefined ? "Importe real" : "Queda pendiente", cents: withinLimit ? limit === undefined ? entered ?? undefined : limit - credit : undefined },
  ];
  return <div className="cd-settlement-result" aria-label={adjusted ? "Aportaciones calculadas" : extra ? "Resultado del ingreso" : "Resultado del pago"}>
    <div className="cd-settlement-rule">
      {adjusted ? <label className="cd-settlement-base">
        <span>Habitual por persona<small>Total conjunta: {validPlan ? money(validPlan.totalCents) : "—"}</small></span>
        <span className="cd-amount-control"><input aria-label="Aportación habitual por persona (€)" data-long={base.length > 7} inputMode="decimal" value={base} placeholder="0,00" required maxLength={10} disabled={disabled} onChange={event => onBaseChange(event.target.value)} onBlur={() => { const cents = parseCents(base); if (cents !== null) onBaseChange(inputAmount(cents)); }}/><span aria-hidden="true">€</span></span>
      </label> : <span className="cd-settlement-explanation">{extra ? "Solo la mitad del ingreso liquida la deuda." : method === "legacy" ? "Registro anterior: atribuye el ingreso completo." : "Transferencia directa entre vuestras cuentas."}</span>}
    </div>
    <div className="cd-settlement-values">
      {error ? <p className="cd-error cd-settlement-inline-error" role="alert">{error}</p> : cells.map((cell, index) => <div key={index} data-contribution={cell.account}>
        <span title={cell.label}>{cell.label}</span>
        <strong style={{ "--cd-result-width": (cell.cents !== undefined ? money(cell.cents) : "—").length * .65 } as CSSProperties}>{cell.cents !== undefined ? money(cell.cents) : "—"}</strong>
      </div>)}
    </div>
  </div>;
}

function ContributionBreakdown({ names, debtor, creditor, plan }: { names: Names; debtor: Account; creditor: Account; plan: ReturnType<typeof contributionPlan> }) {
  return <div className="cd-contribution-breakdown" aria-label="Aportaciones calculadas">
    <div className="cd-contribution-grid">
      {([[debtor, plan?.debtorCents], [creditor, plan?.creditorCents]] as const).map(([account, cents]) => <div key={account} className="cd-contribution-person" data-contribution={account}>
        <span><AccountMark account={account} names={names} small/>{accountName(names, account)}</span>
        <strong>{cents === undefined ? "—" : money(cents)}</strong>
      </div>)}
    </div>
    <div className="cd-contribution-total"><span>Total a la conjunta</span><strong>{plan ? money(plan.totalCents) : "—"}</strong></div>
  </div>;
}

// The arrow is part of the transfer, not a spacer between full-width columns.
function AccountRoute({ from, to, names }: { from: Account; to: Account; names: Names }) {
  return <div className="cd-route" aria-label={accountName(names, from) + " a " + accountName(names, to)}>
    <span className="cd-route-party"><AccountMark account={from} names={names} small/><span>{accountName(names, from)}</span></span>
    <ArrowRight className="cd-route-arrow" size={16} aria-hidden="true"/>
    <span className="cd-route-party"><AccountMark account={to} names={names} small/><span>{accountName(names, to)}</span></span>
  </div>;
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
  const [accountFilter, setAccountFilter] = useState<Account | "all">("all");
  const [filterOpen, setFilterOpen] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);
  const ledgerRef = useRef<HTMLDivElement>(null);
  const [notice, setNotice] = useState("");
  const reconciled = useMemo(() => reconcile(snapshot?.movements ?? []), [snapshot]);
  const summary = useMemo(() => {
    const movements = snapshot?.movements ?? [];
    const net = balances(movements);
    const transfers = suggestedTransfers(movements);
    return {
      net, transfers,
      pending: transfers.reduce((sum, transfer) => sum + transfer.cents, 0),
      openCount: movements.filter(m => m.kind === "expense" && (reconciled.expenses.get(m.id)?.remaining ?? m.cents) > 0).length,
      ordered: movements.map((movement, index) => ({ movement, index }))
        .sort((a, b) => b.movement.date.localeCompare(a.movement.date) || b.index - a.index)
        .map(({ movement }) => movement),
      byId: new Map(movements.map(m => [m.id, m])),
    };
  }, [snapshot, reconciled]);
  const normalizedQuery = searchable(query);
  const rows = useMemo(() => summary.ordered.filter(movement => (tab === "history" || (movement.kind === "expense" && (reconciled.expenses.get(movement.id)?.remaining ?? movement.cents) > 0))
    && (accountFilter === "all" || (movement.kind !== "offset" && (movement.from === accountFilter || movement.to === accountFilter || (movement.kind === "transfer" && movement.creditedTo === accountFilter))))
    && (!normalizedQuery || searchable([movement.concept, ...(movement.kind === "offset" || !snapshot ? [] : [accountName(snapshot.names, movement.from), accountName(snapshot.names, movement.to), ...(movement.kind === "transfer" && movement.creditedTo ? [accountName(snapshot.names, movement.creditedTo)] : [])]), expenseType(movement), dateLabel(movement.date), movement.date].join(" ")).includes(normalizedQuery))), [summary, reconciled, snapshot, tab, accountFilter, normalizedQuery]);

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
  async function mutate(mutation: Mutation, nextModal: Modal | null = null, newKind?: EntryKind) {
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
      if (newKind) {
        setTab(newKind === "expense" ? "pending" : "history");
        setQuery(""); setAccountFilter("all"); setFilterOpen(false);
        setVisibleLimit(PAGE_SIZE); ledgerRef.current?.scrollTo({ top: 0 });
      }
      setNotice(mutation.op === "delete" ? "Movimiento eliminado" : mutation.op === "names" ? "Nombres guardados" : mutation.entry.kind === "expense" ? "Gasto guardado" : mutation.entry.kind === "offset" ? "Gastos compensados" : "Pago registrado");
    } catch (e) {
      setModalError(e instanceof Error ? e.message : "No se pudo guardar.");
      // A network failure may mean the server did save the operation.
      setStale(true);
    } finally { busyRef.current = false; setBusy(false); }
  }
  if (mode !== "shared") return <div className="cd-config"><Users size={30}/><h2>Un espacio para los dos</h2><p>Activa el modo compartido de PayPong en Administración y da acceso a ambas cuentas. Así veréis los mismos movimientos y no habrá saldos separados.</p><a href="/admin">Abrir administración</a></div>;
  if (loading) return <ToolOpening />;
  if (!snapshot) return <div className="cd-config" role="alert"><p>{error || "No se ha podido cargar el saldo."}</p><button className="cd-primary" onClick={() => void refresh()}>Reintentar</button></div>;

  const { names, movements, revision } = snapshot;
  const name = (account: Account) => accountName(names, account);
  const { net, transfers, pending, openCount, byId } = summary;
  const formattedPending = money(pending);
  // A tabular digit is roughly .6em wide; currency punctuation is narrower.
  // Reserve enough room for the entire total rather than wrapping digits.
  const balanceStyle = { "--cd-net-width": formattedPending.length * .62 } as CSSProperties;
  const filtered = !!normalizedQuery || accountFilter !== "all";
  function resetList() {
    setVisibleLimit(PAGE_SIZE);
    ledgerRef.current?.scrollTo({ top: 0 });
  }
  function changeTab(next: "pending" | "history") { setTab(next); resetList(); }
  function toggleFilters() {
    if (filterOpen) { setQuery(""); setAccountFilter("all"); resetList(); }
    setFilterOpen(!filterOpen);
  }
  function patchDraft(patch: Partial<Draft>) {
    setModal(current => current?.type === "entry" ? { ...current, draft: { ...current.draft, ...patch } } : current);
    setModalError("");
  }
  function maxDebt(draft: Draft): number | undefined {
    const target = draft.expenseId ? byId.get(draft.expenseId) : undefined;
    const original = draft.editing ? byId.get(draft.id) : undefined;
    return target?.kind === "expense" ? (reconciled.expenses.get(target.id)?.remaining ?? 0) + (original?.kind === "transfer" ? accountingCents(original) : 0) : draft.max;
  }
  function changeMethod(draft: Draft, creditor: "first" | "second", method: PaymentMethod) {
    const amount = parseCents(draft.amount);
    const settled = amount === null ? null : draft.jointMode === "shared-extra" ? sharedExtraCredit(amount) : amount;
    const nextAmount = settled ? inputAmount(method === "shared-extra" ? Math.min(MAX_CENTS, settled * 2) : settled) : "";
    patchDraft({
      to: method === "direct" ? creditor : "joint",
      creditedTo: method === "direct" ? undefined : creditor,
      jointMode: method === "direct" || method === "legacy" ? undefined : method,
      amount: nextAmount,
    });
  }
  function submitEntry(event: FormEvent, draft: Draft) {
    event.preventDefault();
    const entered = parseCents(draft.amount);
    if (!entered || !draft.from || !draft.to || draft.from === draft.to || !draft.concept.trim()) {
      setModalError("Completa el concepto, el importe y las dos cuentas."); return;
    }
    const baseCents = draft.jointMode === "adjusted-contributions" ? parseCents(draft.contributionBase ?? "") : null;
    const plan = baseCents === null ? null : contributionPlan(baseCents, entered);
    if (draft.jointMode === "adjusted-contributions" && !plan) {
      setModalError(baseCents === null ? "Introduce la aportación habitual." : entered > baseCents ? "No puedes liquidar más que la aportación habitual." : "El ingreso supera el importe máximo."); return;
    }
    const settled = draft.jointMode === "shared-extra" ? sharedExtraCredit(entered) : entered;
    if (settled <= 0) { setModalError("El ingreso debe permitir liquidar al menos un céntimo."); return; }
    const max = maxDebt(draft);
    if (max !== undefined && settled > max) { setModalError("No puedes liquidar más de " + money(max) + "."); return; }
    const common = { id: draft.id, date: draft.date, concept: draft.concept.trim(), cents: plan?.debtorCents ?? entered, from: draft.from, to: draft.to };
    const entry: FinancialMovement = draft.kind === "expense" ? { ...common, kind: "expense" } : { ...common, kind: "transfer", ...(draft.expenseId ? { expenseId: draft.expenseId } : {}), ...(draft.creditedTo ? { creditedTo: draft.creditedTo } : {}), ...(draft.jointMode ? { jointMode: draft.jointMode } : {}), ...(baseCents !== null ? { contributionBaseCents: baseCents } : {}) };
    void mutate({ revision, op: "save", entry }, draft.returnGlobal ? { type: "global" } : null, draft.newEntry ? draft.kind : undefined);
  }
  const enabled = !readOnly && !refreshing && !error && reconciled.valid;
  const modalFeedback = <>{modalError && <p className="cd-error" role="alert">{modalError}</p>}{stale && <button className="cd-secondary" type="button" onClick={() => { close(); void refresh(); }}>Cerrar y actualizar saldo</button>}</>;
  const detail = modal?.type === "detail" ? byId.get(modal.id) : undefined;
  const linked = modal?.type === "entry" && modal.draft.expenseId ? byId.get(modal.draft.expenseId) : undefined;
  const draft = modal?.type === "entry" ? modal.draft : undefined;
  const originalPayment = draft?.editing ? byId.get(draft.id) : undefined;
  const historicCredit = originalPayment?.kind === "transfer" && originalPayment.creditedTo ? originalPayment.creditedTo : undefined;
  const settlementParties = linked?.kind === "expense" ? { debtor: linked.to, creditor: linked.from }
    : draft?.kind === "transfer" && (draft.max !== undefined || historicCredit) ? { debtor: draft.from, creditor: historicCredit || draft.creditedTo || draft.to } : undefined;
  const personalSettlement = settlementParties && settlementParties.debtor && settlementParties.creditor &&
    settlementParties.debtor !== "joint" && settlementParties.creditor !== "joint" ? { debtor: settlementParties.debtor, creditor: settlementParties.creditor } : undefined;
  const paymentMethod = draft ? methodFor(draft) : "direct";
  const draftEntered = draft ? parseCents(draft.amount) : null;
  const draftBase = draft ? parseCents(draft.contributionBase ?? "") : null;
  const draftPlan = paymentMethod === "adjusted-contributions" && draftBase !== null && draftEntered !== null ? contributionPlan(draftBase, draftEntered) : null;
  const draftLimit = draft ? maxDebt(draft) : undefined;
  const draftCredit = draftEntered === null ? null : paymentMethod === "shared-extra" ? sharedExtraCredit(draftEntered) : draftEntered;
  const allowLegacy = originalPayment?.kind === "transfer" && !!originalPayment.creditedTo && !originalPayment.jointMode;



  // Keep the summary and controls fixed; only movement groups scroll.
  const groups = new Map<string, Movement[]>();
  for (const entry of rows.slice(0, visibleLimit)) {
    const group = groups.get(entry.date) ?? [];
    group.push(entry);
    groups.set(entry.date, group);
  }
  return <section className="cd-workspace" style={balanceStyle} aria-label="PayPong">
    <section className="cd-balance-panel" aria-label="Balance">
      <button className="cd-balance-trigger" aria-label="Ver balance de cuentas" aria-haspopup="dialog" onClick={() => open({ type: "balance" })}>
        <span className="cd-total"><span>Saldo neto</span><strong className="cd-pending">{formattedPending}</strong></span>
        <ChevronDown size={17} className="cd-balance-chevron"/>
      </button>
      <button className="cd-global-link" onClick={() => open({ type: "global" })}><ArrowLeftRight size={17}/><span>Liquidación global</span></button>
    </section>
    <div className="cd-ledger" data-tab={tab}>
      {error && <p className="cd-error" role="alert">{error} <button onClick={() => void refresh()}>Reintentar</button></p>}
      {!reconciled.valid && <p className="cd-error" role="alert">Hay movimientos incompatibles. No se pueden registrar pagos hasta revisarlos.</p>}
      <div className="cd-ledger-head">
        <nav className="cd-tabs" aria-label="Navegación de gastos">
          <button className="cd-nav-item" aria-pressed={tab === "pending"} aria-label="Pendientes" onClick={() => changeTab("pending")}>Pendientes <span className="cd-count">{openCount}</span></button>
          <button className="cd-nav-item" aria-pressed={tab === "history"} onClick={() => changeTab("history")}>Historial</button>
        </nav>
        <div className="cd-ledger-actions">
          <button className={"cd-icon cd-filter-button" + (filterOpen ? " cd-filter-active" : "")} aria-label={filterOpen ? "Cerrar búsqueda y limpiar filtros" : "Buscar y filtrar"} aria-expanded={filterOpen} aria-controls={filterOpen ? "cd-filters" : undefined} title={filterOpen ? "Cerrar búsqueda y limpiar filtros" : "Buscar y filtrar"} onClick={toggleFilters}>{filterOpen ? <X size={19}/> : <Search size={19}/>}</button>
          {!readOnly && <button className="cd-new" aria-label="Nuevo gasto" disabled={!enabled} onClick={() => open({ type: "entry", draft: { ...blank("expense"), newEntry: true } })}><Plus size={19}/><span>Nuevo</span></button>}
        </div>
      </div>
      {filterOpen && <div className="cd-filters" id="cd-filters">
        <label className="cd-search"><Search size={16}/><input aria-label="Buscar movimientos" placeholder="Concepto, fecha…" value={query} onChange={event => { setQuery(event.target.value); resetList(); }}/></label>
        <select className="cd-filter-account" aria-label="Filtrar por cuenta" value={accountFilter} onChange={event => { setAccountFilter(event.target.value as Account | "all"); resetList(); }}><option value="all">Todas las cuentas</option>{accounts.map(account => <option key={account} value={account}>{name(account)}</option>)}</select>
      </div>}
      <div ref={ledgerRef} className="cd-scroll cd-history">
        {rows.length ? [...groups.entries()].map(([date, entries]) => <section key={date} className="cd-date-group" aria-label={dateLabel(date)}>
          <div className="cd-date-label">{date === today() ? "Hoy" : dateLabel(date)} <span>{date === today() ? dateLabel(date) : ""}</span></div>
          <div className="cd-date-rows">{entries.map(entry => {
            const state = entry.kind === "expense" ? reconciled.expenses.get(entry.id) : undefined;
            const remaining = state?.remaining ?? (entry.kind === "expense" ? entry.cents : 0);
            const status = entry.kind === "expense" && state ? expenseStatus(entry, state) : expenseType(entry);
            const partial = entry.kind === "expense" && remaining > 0 && remaining < entry.cents;
            const canPay = tab === "pending" && entry.kind === "expense" && remaining > 0 && !readOnly;
            const direction = entry.kind === "expense" ? name(entry.to) + " debe a " + name(entry.from) : entry.kind === "transfer" ? name(entry.from) + " → " + name(entry.to) : "Sin transferencia";
            const category = entry.kind === "expense" ? entry.to === "joint" ? "joint" : "personal" : "payment";
            return <article className="cd-movement" key={entry.id} data-movement-id={entry.id} data-kind={entry.kind} data-status={entry.kind === "expense" ? remaining === 0 ? "done" : partial ? "partial" : "pending" : "recorded"}>
              <button className="cd-movement-main" aria-label={"Ver " + entry.concept} onClick={() => open({ type: "detail", id: entry.id })}>
                <span className="cd-movement-symbol" data-category={category}>{entry.kind === "offset" ? <CircleCheck size={18}/> : entry.kind === "transfer" ? <ArrowLeftRight size={18}/> : entry.to === "joint" ? <ShoppingBag size={18}/> : <Wallet size={18}/>}</span>
                <span className="cd-movement-body">
                  <strong className="cd-movement-concept" title={entry.concept}>{entry.concept}</strong>
                  <span className="cd-movement-parties" title={direction}>{entry.kind === "expense" && remaining === 0 ? name(entry.from) + " pagó por " + name(entry.to) : direction}</span>
                  {partial && <span className="cd-progress" role="progressbar" aria-label="Importe liquidado" aria-valuenow={entry.cents - remaining} aria-valuemax={entry.cents} aria-valuemin={0}><span style={{ width: (100 * (entry.cents - remaining) / entry.cents) + "%" }}/></span>}
                  {tab === "history" && entry.kind !== "expense" && <span className="cd-movement-type">{expenseType(entry)}</span>}
                </span>
                <span className="cd-movement-value">
                  {entry.kind !== "offset" && <strong className="cd-movement-amount">{money(entry.kind === "expense" && remaining > 0 ? remaining : accountingCents(entry))}</strong>}
                  {entry.kind === "expense" ? <span className={"cd-movement-status " + (remaining === 0 ? "cd-done" : partial ? "cd-partial" : "")}>{remaining === 0 ? <><Check size={12}/>{status}</> : partial ? "de " + money(entry.cents) : tab === "history" ? "Pendiente" : ""}</span> : <span className="cd-movement-status cd-done"><Check size={12}/> {entry.kind === "transfer" && entry.jointMode ? "Liquidado" : "Registrado"}</span>}
                </span>
              </button>
              {canPay && <button className="cd-row-pay" aria-label={"Liquidar " + entry.concept} disabled={!enabled} onClick={() => open({ type: "entry", draft: paymentFor(entry, remaining) })}><Check size={16}/><span>Liquidar</span></button>}
              {!canPay && <button className="cd-row-detail" aria-label={"Detalle de " + entry.concept} onClick={() => open({ type: "detail", id: entry.id })}><ChevronRight size={17}/></button>}
            </article>;
          })}</div>
        </section>) : <div className="cd-empty"><div className="cd-empty-symbol"><Check size={28}/></div><strong>{filtered ? "No hay coincidencias" : tab === "pending" ? "Sin gastos pendientes" : "Aún no hay movimientos"}</strong><span>{filtered ? "Prueba con otra búsqueda o cuenta." : tab === "pending" && movements.length ? "Consulta los movimientos anteriores en Historial." : "Añadid un gasto cuando paguéis por otra cuenta."}</span></div>}
        {rows.length > visibleLimit && <button className="cd-load-more" onClick={() => setVisibleLimit(limit => limit + PAGE_SIZE)}>Mostrar {Math.min(PAGE_SIZE, rows.length - visibleLimit)} más <span>{visibleLimit} de {rows.length}</span></button>}
      </div>
      {notice && <span className="cd-notice" role="status"><Check size={15}/>{notice}</span>}
    </div>

    {modal && <Sheet title={modal.type === "names" ? "Configurar nombres" : modal.type === "balance" ? "Balance de cuentas" : modal.type === "global" ? "Liquidación global" : modal.type === "detail" ? "Detalle del movimiento" : modal.type === "delete" ? "Eliminar movimiento" : modal.draft.expenseId ? (modal.draft.editing ? "Editar pago individual" : "Liquidar gasto") : modal.draft.editing ? "Editar movimiento" : modal.draft.kind === "transfer" ? (modal.draft.newEntry ? "Registrar devolución" : "Registrar pago") : "Nuevo gasto"} busy={busy} onClose={close}>
      {modal.type === "balance" && <div className="cd-form">
        <div className="cd-global-total"><span>Saldo neto por compensar</span><strong>{formattedPending}</strong></div>
        <div className="cd-balances" aria-label="Saldo de las cuentas">
          {accounts.map(account => <div className="cd-account" key={account} data-account={account}>
            <div className="cd-account-identity"><AccountMark account={account} names={names}/><span className="cd-account-name">{name(account)}</span></div>
            <div className="cd-account-value">
              <span className="cd-account-status">{net[account] > 0 ? "Por recibir" : net[account] < 0 ? "Por devolver" : "Al día"}</span>
              <strong className={net[account] > 0 ? "cd-positive" : net[account] < 0 ? "cd-negative" : ""}>{money(Math.abs(net[account]))}</strong>
            </div>
          </div>)}
        </div>
        <button className="cd-primary" onClick={() => open({ type: "global" })}><ArrowLeftRight size={17}/> Liquidación global</button>
        <div className="cd-form-actions">
          <button className="cd-secondary" aria-label="Actualizar saldo" disabled={refreshing} onClick={() => void refresh()}><RefreshCw size={17} className={refreshing ? "cd-spin" : ""}/> Actualizar</button>
          {!readOnly && <button className="cd-secondary" aria-label="Configurar nombres" disabled={!enabled} onClick={() => open({ type: "names", names: { ...names } })}><Settings2 size={17}/> Nombres</button>}
        </div>
        {error && <p className="cd-error" role="alert">{error}</p>}
      </div>}
      {modal.type === "global" && <div className="cd-form">
        <div className="cd-global-total"><span>Saldo neto por compensar</span><strong>{formattedPending}</strong></div>
        {transfers.length ? <><p className="cd-hint">Registra solo las transferencias realizadas. Puedes introducir un pago parcial.</p>
          {transfers.map(transfer => <div className="cd-transfer" key={transfer.from + transfer.to}>
            <AccountRoute from={transfer.from} to={transfer.to} names={names}/>
            <div className="cd-transfer-footer"><strong>{money(transfer.cents)}</strong>
              {!readOnly && <button className="cd-secondary cd-transfer-action" disabled={!enabled} onClick={() => open({ type: "entry", draft: blank("transfer", transfer, true) })}>Registrar pago <ChevronRight size={15}/></button>}
            </div>
          </div>)}</> : <div className="cd-global-zero"><CircleCheck size={23}/><div><strong>{openCount ? "Sin transferencias necesarias" : "Todo compensado"}</strong><p>{openCount ? "Los gastos pendientes se contrarrestan. Puedes cerrarlos por compensación sin mover dinero." : "No hay importes pendientes."}</p></div></div>}
        {pending === 0 && openCount > 0 && !readOnly && <button className="cd-primary" disabled={!enabled || busy || stale} onClick={() => void mutate({ revision, op: "save", entry: { id: crypto.randomUUID(), kind: "offset", date: today(), concept: "Compensación de gastos" } }, { type: "global" })}>Compensar pendientes</button>}
        {modalFeedback}
        {!readOnly && <button className="cd-secondary" disabled={!enabled} onClick={() => open({ type: "entry", draft: { ...blank("transfer"), concept: "Devolución", newEntry: true } })}><Plus size={16}/> Registrar devolución</button>}
      </div>}
      {modal.type === "detail" && detail && <div className="cd-form">
        <div className="cd-detail-top"><div><strong>{detail.concept}</strong><p className="cd-hint">{dateLabel(detail.date)} · {expenseType(detail)}</p></div>{detail.kind !== "offset" && <span>{money(accountingCents(detail))}{detail.kind === "transfer" && detail.jointMode && <small className="cd-detail-credit-label">Liquidado</small>}</span>}</div>
        {detail.kind === "expense" ? <div className="cd-detail-summary"><div><span>Pagó</span><strong className="cd-detail-identity"><AccountMark account={detail.from} names={names} small/><span>{name(detail.from)}</span></strong></div><div><span>Correspondía a</span><strong className="cd-detail-identity"><AccountMark account={detail.to} names={names} small/><span>{name(detail.to)}</span></strong></div></div> : detail.kind === "transfer" ? <AccountRoute from={detail.from} to={detail.to} names={names}/> : null}
        {detail.kind === "expense" && (() => {
          const state = reconciled.expenses.get(detail.id) ?? { remaining: detail.cents, allocations: [] };
          return <>
            <div className="cd-detail-summary"><div><span>Liquidado</span><strong>{money(detail.cents - state.remaining)}</strong></div><div><span>Pendiente</span><strong>{money(state.remaining)}</strong></div></div>
            {state.allocations.length > 0 && <div className="cd-allocation-list"><h3>Liquidaciones</h3>{state.allocations.map((allocation, i) => <button key={allocation.movementId + "-" + i} className="cd-allocation" onClick={() => open({ type: "detail", id: allocation.movementId })}><span>{allocation.source === "individual" ? (byId.get(allocation.movementId)?.kind === "transfer" ? expenseType(byId.get(allocation.movementId)!) : "Pago individual") : allocation.source === "offset" ? "Compensación" : byId.get(allocation.movementId)?.kind === "transfer" ? expenseType(byId.get(allocation.movementId)!) : "Pago global"}<small>{dateLabel(byId.get(allocation.movementId)?.date ?? detail.date)}</small></span><strong>{money(allocation.cents)}</strong><ChevronRight size={14}/></button>)}</div>}
            {state.remaining > 0 && !readOnly && <button className="cd-primary" disabled={!enabled} onClick={() => open({ type: "entry", draft: paymentFor(detail, state.remaining) })}>Liquidar {money(state.remaining)}</button>}
          </>;
        })()}
        {detail.kind === "transfer" && detail.creditedTo && (detail.jointMode === "adjusted-contributions" ? <>
          <p className="cd-hint">Aportación habitual: {money(detail.contributionBaseCents ?? 0)} por persona.</p>
          <ContributionBreakdown names={names} debtor={detail.from} creditor={detail.creditedTo} plan={contributionPlan(detail.contributionBaseCents ?? 0, accountingCents(detail))}/>
        </> : detail.jointMode === "shared-extra" ? <>
          <div className="cd-detail-summary"><div><span>Ingreso real</span><strong>{money(detail.cents)}</strong></div><div><span>Deuda liquidada</span><strong>{money(accountingCents(detail))}</strong></div></div>
          <p className="cd-hint">El ingreso es compartido al 50 %. Solo la parte de {name(detail.creditedTo)} reduce la deuda.</p>
        </> : <p className="cd-note">Registro anterior: se atribuyó el ingreso íntegro a {name(detail.creditedTo)}. Edítalo si quieres aplicar el nuevo cálculo.</p>)}
        {detail.kind === "transfer" && detail.expenseId && <button className="cd-secondary cd-related" onClick={() => open({ type: "detail", id: detail.expenseId! })}><span>Gasto: {byId.get(detail.expenseId)?.concept ?? "Vinculado"}</span><ChevronRight size={15}/></button>}
        {detail.kind === "offset" && <p className="cd-note">Compensación contable de deudas recíprocas. No se ha registrado una transferencia bancaria.</p>}
        {!readOnly && <div className="cd-form-actions">{detail.kind !== "offset" && <button className="cd-secondary" disabled={!enabled} onClick={() => open({ type: "entry", draft: edit(detail) })}><PencilLine size={16}/> Editar</button>}<button className="cd-danger" disabled={!enabled || (detail.kind === "expense" && movements.some(e => e.kind === "transfer" && e.expenseId === detail.id))} onClick={() => open({ type: "delete", entry: detail })}><Trash2 size={16}/> Eliminar</button></div>}
        {detail.kind === "expense" && movements.some(e => e.kind === "transfer" && e.expenseId === detail.id) && <p className="cd-hint">Para eliminar este gasto, elimina primero sus pagos individuales vinculados.</p>}
      </div>}
      {modal.type === "entry" && <form className="cd-form" onSubmit={event => submitEntry(event, modal.draft)}>
        {(linked?.kind === "expense" || modal.draft.max !== undefined && modal.draft.kind === "transfer" || personalSettlement) && <div className={"cd-pay-context" + (personalSettlement ? " cd-personal-context" : "")}>
          {personalSettlement ? <>
            <div className="cd-settlement-heading">
              <strong>{linked?.kind === "expense" ? linked.concept : "Liquidación"}</strong>
              {draftLimit !== undefined && <span><strong>{money(draftLimit)}</strong><small>Pendiente</small></span>}
            </div>
            <AccountRoute from={personalSettlement.debtor} to={personalSettlement.creditor} names={names}/>
          </> : <>
            {linked?.kind === "expense" && <strong>{linked.concept}</strong>}
            {modal.draft.from && modal.draft.to && <AccountRoute from={modal.draft.from} to={modal.draft.to} names={names}/>}
          </>}
        </div>}
        {personalSettlement && <PaymentMethodChoice value={paymentMethod} legacy={allowLegacy} disabled={busy} onChange={method => changeMethod(modal.draft, personalSettlement.creditor as "first" | "second", method)}/>}
        {modal.draft.kind === "transfer" && !personalSettlement && !modal.draft.expenseId && modal.draft.max === undefined && <p className="cd-hint">Registra solo una devolución o ingreso que ya se haya realizado.</p>}
        {!modal.draft.expenseId && <label>Concepto<input value={modal.draft.concept} required maxLength={120} placeholder={modal.draft.kind === "expense" ? "Ej. Supermercado" : "Devolución"} disabled={busy} onChange={event => patchDraft({ concept: event.target.value })}/></label>}
        <div className="cd-entry-fields">
          <label className="cd-entry-amount">{paymentMethod === "shared-extra" ? "Ingreso real" : paymentMethod === "adjusted-contributions" ? "A liquidar" : "Importe"}<span className="cd-amount-control">
            <input aria-label={paymentMethod === "shared-extra" ? "Ingreso real (€)" : paymentMethod === "adjusted-contributions" ? "Importe a liquidar (€)" : "Importe (€)"} inputMode="decimal" value={modal.draft.amount} required placeholder="0,00" maxLength={10} disabled={busy} onChange={event => patchDraft({ amount: event.target.value })} onBlur={() => { const cents = parseCents(modal.draft.amount); if (cents !== null) patchDraft({ amount: inputAmount(cents) }); }}/>
            <span aria-hidden="true">€</span>
          </span></label>
          <label className="cd-date-field">Fecha<input type="date" value={modal.draft.date} min="1900-01-01" max="9999-12-31" required disabled={busy} onChange={event => patchDraft({ date: event.target.value })}/></label>
        </div>
        {personalSettlement && <>
          <SettlementResult method={paymentMethod} names={names} debtor={personalSettlement.debtor} creditor={personalSettlement.creditor} credit={draftCredit} entered={draftEntered} limit={draftLimit} plan={draftPlan} base={modal.draft.contributionBase ?? ""} onBaseChange={value => patchDraft({ contributionBase: value })} disabled={busy} error={modalError}/>
          <p className="cd-settlement-caption">Registra solo pagos o aportaciones ya realizados.</p>
        </>}
        {!personalSettlement && !modal.draft.expenseId && modal.draft.max === undefined && <div className="cd-account-fields">
          <AccountChoice label={modal.draft.kind === "expense" ? "¿Quién pagó?" : "¿Desde qué cuenta?"} names={names} value={modal.draft.from} disabled={busy} onChange={from => patchDraft({ from, ...(from === modal.draft.to ? { to: "" } : {}) })}/>
          <AccountChoice label={modal.draft.kind === "expense" ? "¿A quién correspondía?" : "¿Quién recibió el dinero?"} names={names} value={modal.draft.to} disabled={busy} onChange={to => patchDraft({ to, ...(to === modal.draft.from ? { from: "" } : {}) })}/>
        </div>}
        {/* The field labels and highlighted cards explain the direction visually.
            Announce the result to assistive technology without changing the dialog's size. */}
        {!personalSettlement && !modal.draft.expenseId && modal.draft.max === undefined && <span className="cd-sr-only" role="status">{modal.draft.from && modal.draft.to ? modal.draft.kind === "expense" ? name(modal.draft.to) + " debe a " + name(modal.draft.from) : name(modal.draft.from) + " devuelve dinero a " + name(modal.draft.to) : ""}</span>}
        {!personalSettlement && modalFeedback}
        <div className="cd-form-actions">{personalSettlement && stale
          ? <button className="cd-secondary" type="button" onClick={() => { close(); void refresh(); }}>Cerrar y actualizar saldo</button>
          : <button type="submit" className="cd-primary" disabled={busy || stale}>{busy ? "Guardando…" : paymentMethod === "adjusted-contributions" ? "Registrar aportaciones" : modal.draft.kind === "transfer" ? "Guardar pago" : "Guardar gasto"}</button>}</div>
      </form>}
      {modal.type === "names" && <form className="cd-form" onSubmit={event => { event.preventDefault(); const next = validateNames(modal.names); if (!next) { setModalError("Introduce dos nombres distintos y diferentes de Conjunta."); return; } void mutate({ revision, op: "names", names: next }); }}>
        {(["first", "second"] as const).map((account, index) => <label key={account}>Persona {index + 1}<input required maxLength={24} value={modal.names[account]} onChange={event => setModal({ ...modal, names: { ...modal.names, [account]: event.target.value } })}/></label>)}
        <p className="cd-hint">Los nombres se comparten y cambiarán en todo el historial. No alteran los importes ni las cuentas.</p>{modalFeedback}<button type="submit" className="cd-primary" disabled={busy || stale}>{busy ? "Guardando…" : "Guardar nombres"}</button>
      </form>}
      {modal.type === "delete" && <div className="cd-form"><p>Se eliminará «{modal.entry.concept}»{modal.entry.kind !== "offset" ? " (" + money(accountingCents(modal.entry)) + ")" : ""} y se recalculará el saldo.</p>{modalFeedback}<div className="cd-form-actions"><button className="cd-secondary" disabled={busy} onClick={() => open({ type: "detail", id: modal.entry.id })}>Cancelar</button><button className="cd-danger" disabled={busy || stale} onClick={() => void mutate({ revision, op: "delete", id: modal.entry.id })}>{busy ? "Eliminando…" : "Eliminar"}</button></div></div>}
    </Sheet>}
  </section>;
}
