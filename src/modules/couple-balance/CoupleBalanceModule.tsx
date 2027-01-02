"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { ArrowRight, ArrowLeftRight, Check, ChevronDown, ChevronRight, CircleCheck, Plus, RefreshCw, Search, Settings2, Trash2, Users, X, PencilLine, Wallet, ShoppingBag } from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { ToolOpening } from "@/components/ToolOpening";
import { accounts, accountName, accountingCents, balances, jointDeposits, planJointSettlement, planJointReimbursement, contributionProposal, planGlobalPayment, minimumSettlementProposal, planMinimumSettlement, contributionParties, paymentDeposits, MAX_CENTS, dateLabel, expenseStatus, expenseType, inputAmount, money, parseCents, reconcile, suggestedTransfers, today, validateNames, type Account, type EntryKind, type Expense, type FinancialMovement, type Movement, type Mutation, type Names, type Snapshot, type Transfer, type GlobalPaymentChoice } from "./model";
import "./workspace.css";

const api = "/api/couple-balance";
const PAGE_SIZE = 50;
const searchable = (value: string) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("es").trim();
type Draft = { id: string; kind: EntryKind; date: string; concept: string; amount: string; from: Account | ""; to: Account | ""; editing: boolean; expenseId?: string; max?: number; returnGlobal?: boolean; creditedTo?: "first" | "second"; jointMode?: "joint-contributions" | "joint-reimbursement"; jointTotal?: string; newEntry?: boolean };
type Modal = { type: "entry"; draft: Draft } | { type: "detail"; id: string } | { type: "global" } | { type: "balance" } | { type: "names"; names: Names } | { type: "delete"; entry: Movement };
function blank(kind: EntryKind, transfer?: Transfer, returnGlobal = false): Draft {
  return { id: crypto.randomUUID(), kind, date: today(), concept: kind === "transfer" ? "Liquidación" : "", amount: transfer ? inputAmount(transfer.cents) : "", from: transfer?.from ?? "", to: transfer?.to ?? "", editing: false, max: transfer?.cents, returnGlobal };
}
function edit(entry: FinancialMovement): Draft {
  const deposits = entry.kind === "transfer" ? paymentDeposits(entry) : null;
  return { id: entry.id, kind: entry.kind, date: entry.date, concept: entry.concept,
    amount: inputAmount(accountingCents(entry)), from: entry.from, to: entry.to, editing: true,
    ...(entry.kind === "transfer" ? { expenseId: entry.expenseId, creditedTo: entry.creditedTo,
      ...(deposits ? { jointMode: entry.jointMode === "joint-reimbursement" ? "joint-reimbursement" as const : "joint-contributions" as const, jointTotal: inputAmount(deposits.totalCents) } : {}) } : {}) };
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

type PaymentMethod = "direct" | "joint-contributions" | "joint-reimbursement" | "legacy";
const isJointMethod = (method: PaymentMethod) => method === "joint-contributions" || method === "joint-reimbursement";
function methodFor(draft: Draft): PaymentMethod { return draft.jointMode ?? (draft.creditedTo ? "legacy" : "direct"); }

function PaymentMethodChoice({ value, legacy, jointDebt, disabled, onChange }: { value: PaymentMethod; legacy: boolean; jointDebt: boolean; disabled: boolean; onChange: (value: PaymentMethod) => void }) {
  const options: { value: PaymentMethod; label: string }[] = [
    { value: "direct", label: jointDebt ? "Reembolso" : "Pago directo" },
    { value: jointDebt ? "joint-reimbursement" : "joint-contributions", label: jointDebt ? "Ajustar aportes" : "Cuenta conjunta" },
  ];
  if (legacy) options.push({ value: "legacy", label: "Anterior" });
  return <fieldset className="cd-choice" disabled={disabled}>
    <legend>Forma de pago</legend>
    <div className="cd-method-options" data-options={options.length}>
      {options.map(option => <label key={option.value} className="cd-method-option" data-selected={value === option.value}>
        <input type="radio" name="Método de liquidación" value={option.value} checked={value === option.value} onChange={() => onChange(option.value)} required/>
        <span>{option.label}</span>
      </label>)}
    </div>
  </fieldset>;
}

// The direct and joint forms use the same amount row, date, and summary.
function SettlementAmount({ label, ariaLabel, value, disabled, maxCents = MAX_CENTS, onChange }: {
  label: string; ariaLabel: string; value: string; disabled: boolean; maxCents?: number; onChange: (value: string) => void;
}) {
  return <label className="cd-settlement-amount"><span title={label}>{label}</span><span className="cd-amount-control">
    <input aria-label={ariaLabel} data-long={value.length > 7} inputMode="decimal" value={value} required placeholder="0,00" maxLength={10} disabled={disabled}
      onChange={event => onChange(event.target.value)} onBlur={() => { const cents = parseCents(value, false, maxCents); if (cents !== null) onChange(inputAmount(cents)); }}/>
    <span aria-hidden="true">€</span>
  </span></label>;
}

function SettlementResult({ method, names, debtor, creditor, credit, entered, limit, plan, total, amount, onAmountChange, disabled, error }: {
  method: PaymentMethod; names: Names; debtor: Account; creditor: Account;
  credit: number | null; entered: number | null; limit?: number; plan: ReturnType<typeof planJointSettlement>; total: number | null;
  amount: string; onAmountChange: (value: string) => void; disabled: boolean; error: string;
}) {
  const withinLimit = credit !== null && (limit === undefined || entered !== null && entered <= limit);
  const joint = isJointMethod(method);
  const contributor = method === "joint-reimbursement" ? creditor === "first" ? "second" : "first" : debtor;
  const values = joint && withinLimit ? plan : null;
  const remaining = withinLimit && limit !== undefined ? limit - credit : null;
  const normalShare = total !== null && total % 2 === 0 ? money(total / 2) + " cada uno" : "50/50";
  const cells = joint ? [
    { account: contributor, label: accountName(names, contributor), cents: values?.debtorCents },
    { account: creditor, label: accountName(names, creditor), cents: values?.creditorCents },
  ] : [
    { account: undefined, label: "Deuda que saldas", cents: withinLimit ? credit : undefined },
    { account: undefined, label: limit === undefined ? "Importe real" : "Deuda restante", cents: limit === undefined ? entered ?? undefined : remaining ?? undefined },
  ];
  return <div className="cd-settlement-result" aria-label="Resultado del pago">
    <div className="cd-settlement-rule">
      {joint ? <SettlementAmount label="Compensar hasta" ariaLabel="Importe a liquidar (€)" value={amount} disabled={disabled} onChange={onAmountChange}/>
        : method === "legacy" ? <span className="cd-settlement-explanation">Registro anterior: atribuye el ingreso completo.</span>
        : <div className="cd-settlement-destination"><span>Destinatario del pago</span><strong><AccountMark account={creditor} names={names} small/><span>{accountName(names, creditor)}</span></strong></div>}
    </div>
    <div className="cd-settlement-summary" data-joint={joint}>
      <div className="cd-settlement-result-head">
        <strong>{joint ? "Debéis ingresar" : "Después del pago"}</strong>
        {joint && (method === "joint-reimbursement" ? <span title="El gasto adelantado cuenta como aportación">Sin retirar dinero</span> : <span title={"Reparto sin deuda: " + normalShare}>Sin deuda: {normalShare}</span>)}
      </div>
      <div className="cd-settlement-values">
        {error ? <p className="cd-error cd-settlement-inline-error" role="alert">{error}</p> : cells.map(cell => <div key={cell.label} data-contribution={cell.account}>
          <span className="cd-settlement-cell-name" title={cell.label}>{cell.account && <AccountMark account={cell.account} names={names} small/>}<span>{cell.label}</span></span>
          <strong style={{ "--cd-result-width": (cell.cents !== undefined ? money(cell.cents) : "—").length * .65 } as CSSProperties}>{cell.cents !== undefined ? money(cell.cents) : "—"}</strong>
        </div>)}
      </div>
      <div className="cd-settlement-status" aria-live="polite">
        {joint ? <><span>Compensa <strong>{withinLimit ? money(credit) : "—"}</strong></span>{limit !== undefined && <span data-settled={remaining === 0}>Restan <strong>{remaining !== null ? money(remaining) : "—"}</strong></span>}</> : <span>Registra el pago una vez realizado.</span>}
      </div>
    </div>
  </div>;
}

function ContributionBreakdown({ names, debtor, creditor, plan }: { names: Names; debtor: Account; creditor: Account; plan: ReturnType<typeof jointDeposits> }) {
  return <div className="cd-contribution-breakdown" aria-label="Ingresos en la conjunta">
    <div className="cd-contribution-grid">
      {([[debtor, plan?.debtorCents], [creditor, plan?.creditorCents]] as const).map(([account, cents]) => {
        const formatted = cents === undefined ? "—" : money(cents);
        return <div key={account} className="cd-contribution-person" data-contribution={account} data-wide={formatted.length > 10 || accountName(names, account).length + formatted.length > 23}>
          {cents !== undefined && cents > 0
            ? <AccountRoute from={account} to="joint" names={names}/>
            : <span className="cd-contribution-none"><AccountMark account={account} names={names} small/><span>{accountName(names, account)}<small>{cents === 0 ? "Sin ingreso" : "Importe no disponible"}</small></span></span>}
          <strong style={{ "--cd-deposit-width": formatted.length * .65 } as CSSProperties}>{formatted}</strong>
        </div>;
      })}
    </div>
    <div className="cd-contribution-total"><span>Total a la conjunta</span><strong>{plan ? money(plan.totalCents) : "—"}</strong></div>
  </div>;
}

// The arrow is part of the transfer, not a spacer between full-width columns.
function AccountRoute({ from, to, names, debt = false }: { from: Account; to: Account; names: Names; debt?: boolean }) {
  return <div className="cd-route" aria-label={accountName(names, from) + (debt ? " debe a " : " a ") + accountName(names, to)}>
    <span className="cd-route-party"><AccountMark account={from} names={names} small/><span>{accountName(names, from)}</span></span>
    {debt ? <span className="cd-route-arrow cd-route-debt">debe a</span> : <ArrowRight className="cd-route-arrow" size={16} aria-hidden="true"/>}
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
  const [globalDrafts, setGlobalDrafts] = useState<Record<string, { method?: GlobalPaymentChoice["method"]; direct?: string; contributions?: string; excluded?: boolean }>>({});
  const [globalDate, setGlobalDate] = useState(today);
  const [globalSimplified, setGlobalSimplified] = useState(false);
  const [globalMinimumDraft, setGlobalMinimumDraft] = useState<string | null>(null);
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
    && (accountFilter === "all" || (movement.kind === "offset" && !!movement.jointCreditCents) || (movement.kind !== "offset" && (movement.from === accountFilter || movement.to === accountFilter || (movement.kind === "transfer" && (movement.creditedTo === accountFilter || movement.jointMode === "joint-reimbursement")))))
    && (!normalizedQuery || searchable([movement.concept, ...(movement.kind === "offset" || !snapshot ? [] : [accountName(snapshot.names, movement.from), accountName(snapshot.names, movement.to), ...(movement.kind === "transfer" && movement.creditedTo ? [accountName(snapshot.names, movement.creditedTo)] : []), ...(movement.kind === "transfer" && movement.jointMode === "joint-reimbursement" ? [snapshot.names.first, snapshot.names.second] : [])]), expenseType(movement), dateLabel(movement.date), movement.date].join(" ")).includes(normalizedQuery))), [summary, reconciled, snapshot, tab, accountFilter, normalizedQuery]);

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
    if (next.type === "global") {
      setGlobalDrafts({}); setGlobalDate(today()); setGlobalSimplified(false); setGlobalMinimumDraft(null);
    }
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
      if (mutation.op === "global-settlement") {
        setGlobalDrafts({}); setGlobalMinimumDraft(null);
      }
      if (newKind) {
        setTab(newKind === "expense" ? "pending" : "history");
        setQuery(""); setAccountFilter("all"); setFilterOpen(false);
        setVisibleLimit(PAGE_SIZE); ledgerRef.current?.scrollTo({ top: 0 });
      }
      setNotice(mutation.op === "delete" ? "Movimiento eliminado" : mutation.op === "names" ? "Nombres guardados" : mutation.op === "global-settlement" ? "Liquidación registrada" : mutation.entry.kind === "expense" ? "Gasto guardado" : mutation.entry.kind === "offset" ? "Gastos compensados" : "Pago registrado");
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
  const globalRows = transfers.map(transfer => {
    const key = transfer.from + ":" + transfer.to;
    const draft = globalDrafts[key] ?? {};
    const method = transfer.to !== "joint" ? draft.method ?? "direct" : "direct";
    const proposal = contributionProposal(transfer);
    const value = draft[method] ?? inputAmount(method === "direct" ? Math.min(MAX_CENTS, transfer.cents) : proposal?.totalCents ?? 0);
    const cents = parseCents(value, true, method === "direct" ? MAX_CENTS : 2 * MAX_CENTS);
    const choice: GlobalPaymentChoice = {from:transfer.from,to:transfer.to,method,cents:cents ?? 0};
    const plan = cents !== null && cents > 0 ? planGlobalPayment(transfer,choice) : null;
    const included = !draft.excluded;
    const valid = !included || cents === 0 || !!plan;
    return {transfer,key,method,value,cents,choice,plan,included,valid,canAdjust:transfer.to !== "joint"};
  });
  const globalValid = globalRows.every(row=>row.valid);
  const payingRows = globalRows.filter(row=>row.included && row.plan);
  const minimumProposal = minimumSettlementProposal(transfers);
  const useMinimum = globalSimplified && minimumProposal !== null;
  const minimumValue = globalMinimumDraft ?? inputAmount(minimumProposal?.totalCents ?? 0);
  const minimumCents = parseCents(minimumValue,true,2*MAX_CENTS);
  const minimumPlan = useMinimum && minimumCents!==null ? planMinimumSettlement(transfers,minimumCents) : null;
  const minimumDefault = minimumProposal ? planMinimumSettlement(transfers,minimumProposal.totalCents) : null;
  const minimumDefaultCount = minimumDefault ? (["first","second"] as const).filter(a=>minimumDefault.deposits[a]>0).length : transfers.length;
  const minimumCount = minimumPlan ? (["first","second"] as const).filter(a=>minimumPlan.deposits[a]>0).length : 0;
  const globalSettles = useMinimum ? minimumPlan?.settledCents : globalValid ? payingRows.reduce((sum,row)=>sum+row.plan!.settledCents,0) : undefined;
  const globalRemaining = globalSettles === undefined ? undefined : pending - globalSettles;
  function patchGlobal(key: string, patch: (typeof globalDrafts)[string]) {
    setGlobalDrafts(previous=>({...previous,[key]:{...previous[key],...patch}}));
    setModalError("");
  }
  function submitGlobal(event: FormEvent) {
    event.preventDefault();
    const base={revision,op:"global-settlement" as const,date:globalDate,ids:[crypto.randomUUID(),crypto.randomUUID()]};
    if (useMinimum) {
      if (!minimumPlan || minimumCents===null) return;
      void mutate({...base,mode:"minimum",totalCents:minimumCents},{type:"global"});
    } else {
      if (!globalValid || !payingRows.length) return;
      void mutate({...base,mode:"individual",choices:payingRows.map(row=>row.choice)},{type:"global"});
    }
  }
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
    if (target?.kind === "expense") return (reconciled.expenses.get(target.id)?.remaining ?? 0) + (original?.kind === "transfer" ? accountingCents(original) : 0);
    if (original?.kind === "transfer" && original.jointMode === "joint-reimbursement") {
      const previous = balances(movements.slice(0, movements.indexOf(original)));
      return Math.max(0, Math.min(-previous.joint, previous[original.to]));
    }
    return draft.max;
  }
  function changeMethod(draft: Draft, creditor: "first" | "second", method: PaymentMethod) {
    const outstanding = maxDebt(draft);
    const requested = parseCents(draft.amount);
    const target = Math.min(requested ?? outstanding ?? 0, outstanding ?? MAX_CENTS, MAX_CENTS);
    const reimburse = method === "joint-reimbursement";
    patchDraft({
      to: method === "direct" || reimburse ? creditor : "joint",
      creditedTo: method === "direct" || reimburse ? undefined : creditor,
      jointMode: isJointMethod(method) ? (reimburse ? "joint-reimbursement" : "joint-contributions") : undefined,
      // A joint debt is an advance already contributed; a personal debt
      // requires twice the credit. Prefill once and keep any manual total.
      ...(isJointMethod(method) && draft.jointTotal === undefined
        ? { jointTotal: target > 0 ? inputAmount(Math.min(MAX_CENTS, (reimburse ? 1 : 2) * target)) : "",
            ...(target > 0 ? { amount: inputAmount(target) } : {}) } : {}),
    });
  }
  function submitEntry(event: FormEvent, draft: Draft) {
    event.preventDefault();
    const joint = draft.jointMode !== undefined;
    const reimburse = draft.jointMode === "joint-reimbursement";
    const requested = parseCents(draft.amount);
    const total = parseCents(draft.jointTotal ?? "", false, 2 * MAX_CENTS);
    const plan = joint && total !== null && requested !== null ? (reimburse ? planJointReimbursement(total, requested) : planJointSettlement(total, requested)) : null;
    const entered = joint ? (reimburse ? plan?.settledCents : plan?.debtorCents) ?? null : requested;
    if (!draft.from || !draft.to || draft.from === draft.to || !draft.concept.trim() || requested === null) {
      setModalError("Completa el concepto, el importe y las dos cuentas."); return;
    }
    const max = maxDebt(draft);
    if (max !== undefined && requested > max) { setModalError("No puedes liquidar más de " + money(max) + "."); return; }
    if (joint && !plan) { setModalError("Comprueba la aportación total y el importe a liquidar."); return; }
    const settled = joint ? plan!.settledCents : entered!;
    if (settled <= 0) { setModalError("La aportación total debe permitir liquidar al menos un céntimo."); return; }
    const common = { id: draft.id, date: draft.date, concept: draft.concept.trim(), cents: entered!, from: draft.from, to: draft.to };
    const entry: FinancialMovement = draft.kind === "expense" ? { ...common, kind: "expense" } : { ...common, kind: "transfer", ...(draft.expenseId ? { expenseId: draft.expenseId } : {}), ...(draft.creditedTo ? { creditedTo: draft.creditedTo } : {}), ...(joint && plan ? reimburse ? { jointMode: "joint-reimbursement" as const, jointTotalCents: plan.totalCents } : { jointMode: "joint-contributions" as const, counterpartyCents: plan.creditorCents } : {}) };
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
    : draft?.kind === "transfer" && (draft.max !== undefined || historicCredit || (originalPayment?.kind === "transfer" && originalPayment.jointMode === "joint-reimbursement")) ? { debtor: draft.from, creditor: historicCredit || draft.creditedTo || draft.to } : undefined;
  const personalSettlement = settlementParties && settlementParties.debtor && settlementParties.creditor &&
    settlementParties.creditor !== "joint" ? { debtor: settlementParties.debtor, creditor: settlementParties.creditor } : undefined;
  const paymentMethod = draft ? methodFor(draft) : "direct";
  const jointMethod = isJointMethod(paymentMethod);
  const draftEntered = draft ? parseCents(draft.amount) : null;
  const draftJointTotal = draft ? parseCents(draft.jointTotal ?? "", false, 2 * MAX_CENTS) : null;
  const draftPlan = jointMethod && draftJointTotal !== null && draftEntered !== null ? (paymentMethod === "joint-reimbursement" ? planJointReimbursement(draftJointTotal, draftEntered) : planJointSettlement(draftJointTotal, draftEntered)) : null;
  const draftLimit = draft ? maxDebt(draft) : undefined;
  const draftCredit = jointMethod ? draftPlan?.settledCents ?? null : draftEntered;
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
            const deposits = entry.kind === "transfer" ? paymentDeposits(entry) : null;
            const depositParties = entry.kind === "transfer" ? contributionParties(entry) : null;
            const direction = entry.kind === "expense" ? name(entry.to) + " debe a " + name(entry.from)
              : depositParties ? name(depositParties.debtor) + (deposits && deposits.creditorCents > 0 ? " y " + name(depositParties.creditor) : "") + " → " + name("joint")
              : entry.kind === "transfer" ? name(entry.from) + " → " + name(entry.to)
              : "Sin transferencia";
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
      {modal.type === "global" && <form className="cd-form cd-global-form" onSubmit={submitGlobal}>
        {transfers.length ? <>
          <div className="cd-global-modebar">
            <button type="button" className="cd-global-minimum-switch" role="switch" aria-label="Simplificar transferencias" aria-checked={useMinimum} disabled={busy || !minimumProposal} onClick={()=>{setGlobalSimplified(v=>!v);setModalError("");}}>
              <span className="cd-global-minimum-text"><strong>Simplificar todo</strong><small>{minimumProposal ? useMinimum && minimumPlan ? minimumCount + (minimumCount===1 ? " transferencia" : " transferencias") : minimumDefaultCount<transfers.length ? transfers.length+" → "+minimumDefaultCount+" transferencias" : "Sin retirar" : "Ya es el mínimo"}</small></span><span className="cd-global-switch-track" aria-hidden="true"><span/></span>
            </button>
          </div>
          <div className="cd-global-plan-area" data-count={transfers.length} data-minimum={useMinimum} data-available={!!minimumProposal}>
            {useMinimum ? <div className="cd-global-minimum" aria-label="Transferencias simplificadas">
              <div className="cd-global-total-input">
                <label htmlFor="cd-minimum-total">Total a la conjunta</label>
                <span className="cd-amount-control cd-global-row-amount"><input id="cd-minimum-total" aria-label="Total simplificado a la conjunta (€)" value={minimumValue} inputMode="decimal" maxLength={10} data-long={minimumValue.length>7} aria-invalid={!minimumPlan} disabled={busy || readOnly || minimumProposal?.debts.length===0} onChange={event=>{setGlobalMinimumDraft(event.target.value);setModalError("");}} onBlur={()=>{if(minimumCents!==null)setGlobalMinimumDraft(inputAmount(minimumCents));}}/><span aria-hidden="true">€</span></span>
              </div>
              <div className="cd-settlement-summary cd-global-contribution-summary">
                <div className="cd-settlement-result-head"><strong>Debéis ingresar</strong><span>Cuenta conjunta</span></div>
                <div className="cd-settlement-values cd-global-actual" aria-label="Movimientos reales" aria-live="polite">
                  {minimumPlan ? minimumCount>0 ? (["first","second"] as const).map(account=><div key={account} className="cd-global-actual-row" aria-label={name(account)+" a Conjunta"} data-actual-transfer={minimumPlan.deposits[account]>0?account:undefined} data-zero={minimumPlan.deposits[account]===0}><span className="cd-settlement-cell-name"><AccountMark account={account} names={names} small/><span title={name(account)}>{name(account)}</span></span><strong style={{"--cd-result-width":money(minimumPlan.deposits[account]).length*.65} as CSSProperties}>{money(minimumPlan.deposits[account])}</strong></div>) : <div className="cd-global-no-transfers"><CircleCheck size={18}/><span>Sin transferencias necesarias</span></div> : <div className="cd-global-no-transfers cd-global-error">Revisa el importe total.</div>}
                </div>
                <div className="cd-global-allocation" aria-label="Deudas que se compensan">
                  {transfers.length>1 && <span className="cd-global-allocation-title">Deudas compensadas</span>}
                  {transfers.map(transfer=>{
                    const settled=(transfer.from==="joint"?minimumPlan?.offsetCents??0:0)+(minimumPlan?.legs.find(leg=>leg.debt.from===transfer.from&&leg.debt.to===transfer.to)?.settledCents??0);
                    return <div key={transfer.from+transfer.to} className="cd-global-allocation-row"><span title={name(transfer.from)+" debe a "+name(transfer.to)}>{name(transfer.from)} → {name(transfer.to)}</span><strong>{minimumPlan ? (settled<transfer.cents ? money(settled)+" de " : "")+money(transfer.cents) : "—"}</strong></div>;
                  })}
                </div>
              </div>
            </div> : <div className="cd-global-payments" aria-label="Pagos pendientes">
              {globalRows.map(row => {
                const {transfer,key,method,value,plan,included,canAdjust} = row;
                const debtLabel = name(transfer.from)+" debe a "+name(transfer.to);
                const adjusted = method === "contributions";
                const amountLabel = adjusted ? "Total a la conjunta" : "Importe";
                const contributor = transfer.from === "joint" ? transfer.to === "first" ? "second" : "first" : transfer.from;
                const other = contributor === "first" ? "second" : "first";
                const otherDeposit = plan?.deposits[other];
                const split = adjusted && included && !!otherDeposit;
                const inputDisabled = busy || readOnly || !included;
                const remaining = transfer.cents - (included ? plan?.settledCents ?? 0 : 0);
                return <section key={key} className="cd-global-payment" data-debt={key} data-included={included} data-adjusted={adjusted} aria-label={debtLabel}>
                  <label className="cd-global-include" title={"Incluir "+debtLabel}>
                    <input type="checkbox" checked={included} disabled={busy || readOnly} aria-label={"Incluir "+debtLabel} onChange={event=>patchGlobal(key,{excluded:!event.target.checked})}/>
                    <span className="cd-global-check" aria-hidden="true"><Check size={13} strokeWidth={2.8}/></span>
                  </label>
                  <div className="cd-global-line">
                    <div className="cd-global-result" aria-label={"Transferencias: "+debtLabel} aria-live="polite">
                      {adjusted && split ? <div className="cd-global-split">
                        {([contributor,other] as const).map(account => <div key={account} className="cd-global-deposit-line" data-contribution={account} aria-label={name(account)+" a Conjunta"}>
                          <span title={name(account)}>{name(account)}</span><strong>{money(plan!.deposits[account as "first" | "second"])}</strong>
                        </div>)}
                      </div> : <div className="cd-global-route-row" data-contribution={adjusted ? contributor : undefined}><AccountRoute from={adjusted ? contributor : transfer.from} to={adjusted ? "joint" : transfer.to} names={names}/>
                        {adjusted && included && plan && <span className="cd-global-context" data-contribution={other}>{name(other)} no ingresa</span>}
                      </div>}
                      <div className="cd-global-result-note">
                        {!included || row.cents === 0 ? <span className="cd-global-context">Se queda pendiente</span> : !plan ? <span className="cd-global-context cd-global-error">Revisa el importe</span> : adjusted ? <span className="cd-global-debt-note" title={debtLabel+" · "+money(transfer.cents)}>Deuda: {name(transfer.from)} → {name(transfer.to)} · {money(transfer.cents)}</span> : remaining>0 ? <span className="cd-global-context">Quedan {money(remaining)}</span> : null}
                        {split && <span className="cd-global-total-label" data-visible="true">Total conjunta</span>}
                      </div>
                    </div>
                    <div className="cd-global-row-footer">
                      {canAdjust ? <div className="cd-method-options cd-global-method-buttons" role="group" aria-label={"Forma de pago: "+debtLabel}>
                        <button className="cd-method-option" type="button" data-method="direct" data-selected={!adjusted} aria-pressed={!adjusted} disabled={inputDisabled} onClick={()=>patchGlobal(key,{method:"direct"})}>{transfer.from==="joint"?"Reembolso":"Directo"}</button>
                        <button className="cd-method-option" type="button" data-method="contributions" data-selected={adjusted} aria-pressed={adjusted} disabled={inputDisabled} onClick={()=>patchGlobal(key,{method:"contributions"})}>Conjunta</button>
                      </div> : <span className="cd-global-fixed">Ingreso a conjunta</span>}
                    </div>
                    <div className="cd-global-controls">
                      <label className="cd-global-amount"><span className="cd-global-single-amount-label">{adjusted ? "Total a la conjunta" : "Importe del pago"}</span><span className="cd-amount-control cd-global-row-amount"><input aria-label={amountLabel+" "+name(transfer.from)+" a "+name(transfer.to)+" (€)"} aria-invalid={!row.valid} value={value} inputMode="decimal" maxLength={10} disabled={inputDisabled} data-long={value.length>7} onChange={event=>patchGlobal(key,{[method]:event.target.value})} onBlur={()=>{if(row.cents!==null)patchGlobal(key,{[method]:inputAmount(row.cents)});}}/><span aria-hidden="true">€</span></span></label>
                    </div>
                  </div>
                </section>;
              })}
            </div>}
          </div>
          <label className="cd-global-date"><span>Fecha del pago</span><input aria-label="Fecha del pago" type="date" value={globalDate} min="1900-01-01" max="9999-12-31" required disabled={busy || readOnly} onChange={event=>setGlobalDate(event.target.value)}/></label>
          <div className="cd-settlement-status cd-global-breakdown-status" aria-label="Resultado de la liquidación" aria-live="polite">
            <span>Liquidáis <strong>{globalSettles===undefined ? "—" : money(globalSettles)}</strong></span>
            <span>Restan <strong data-cleared={globalRemaining===0}>{globalRemaining===undefined ? "—" : money(globalRemaining)}</strong></span>
          </div>
          {modalFeedback}
          {!readOnly && <button type="submit" className="cd-primary" disabled={!enabled||busy||stale||(useMinimum ? !minimumPlan : !globalValid||!payingRows.length)}>{busy ? "Guardando…" : useMinimum ? minimumCount===0?"Registrar compensación":minimumCount===1?"Registrar pago":"Registrar pagos" : payingRows.length === 1 ? "Registrar pago" : "Registrar pagos"}</button>}
        </> : <div className="cd-global-zero"><CircleCheck size={23}/><div><strong>{openCount ? "Sin transferencias necesarias" : "Todo compensado"}</strong><p>{openCount ? "Los gastos pendientes se contrarrestan. Puedes cerrarlos por compensación sin mover dinero." : "No hay importes pendientes."}</p></div></div>}
        {pending === 0 && openCount > 0 && !readOnly && <button type="button" className="cd-primary" disabled={!enabled || busy || stale} onClick={() => void mutate({ revision, op: "save", entry: { id: crypto.randomUUID(), kind: "offset", date: today(), concept: "Compensación de gastos" } }, { type: "global" })}>Compensar pendientes</button>}
        {!transfers.length && modalFeedback}
        {!readOnly && <button type="button" className="cd-global-refund" disabled={!enabled||busy||stale} onClick={() => open({ type: "entry", draft: { ...blank("transfer"), concept: "Devolución", newEntry: true } })}><Plus size={15}/> Registrar devolución</button>}
      </form>}
      {modal.type === "detail" && detail && <div className="cd-form">
        <div className="cd-detail-top"><div><strong>{detail.concept}</strong><p className="cd-hint">{dateLabel(detail.date)} · {expenseType(detail)}</p></div>{detail.kind !== "offset" && <span>{money(accountingCents(detail))}{detail.kind === "transfer" && detail.jointMode && <small className="cd-detail-credit-label">Liquidado</small>}</span>}</div>
        {detail.kind === "expense" ? <div className="cd-detail-summary"><div><span>Pagó</span><strong className="cd-detail-identity"><AccountMark account={detail.from} names={names} small/><span>{name(detail.from)}</span></strong></div><div><span>Correspondía a</span><strong className="cd-detail-identity"><AccountMark account={detail.to} names={names} small/><span>{name(detail.to)}</span></strong></div></div> : detail.kind === "transfer" && !detail.jointMode ? <AccountRoute from={detail.from} to={detail.to} names={names}/> : null}
        {detail.kind === "expense" && (() => {
          const state = reconciled.expenses.get(detail.id) ?? { remaining: detail.cents, allocations: [] };
          return <>
            <div className="cd-detail-summary"><div><span>Liquidado</span><strong>{money(detail.cents - state.remaining)}</strong></div><div><span>Pendiente</span><strong>{money(state.remaining)}</strong></div></div>
            {state.allocations.length > 0 && <div className="cd-allocation-list"><h3>Liquidaciones</h3>{state.allocations.map((allocation, i) => <button key={allocation.movementId + "-" + i} className="cd-allocation" onClick={() => open({ type: "detail", id: allocation.movementId })}><span>{allocation.source === "individual" ? (byId.get(allocation.movementId)?.kind === "transfer" ? expenseType(byId.get(allocation.movementId)!) : "Pago individual") : allocation.source === "offset" ? "Compensación" : byId.get(allocation.movementId)?.kind === "transfer" ? expenseType(byId.get(allocation.movementId)!) : "Pago global"}<small>{dateLabel(byId.get(allocation.movementId)?.date ?? detail.date)}</small></span><strong>{money(allocation.cents)}</strong><ChevronRight size={14}/></button>)}</div>}
            {state.remaining > 0 && !readOnly && <button className="cd-primary" disabled={!enabled} onClick={() => open({ type: "entry", draft: paymentFor(detail, state.remaining) })}>Liquidar {money(state.remaining)}</button>}
          </>;
        })()}
        {detail.kind === "transfer" && (() => {
          const parties = contributionParties(detail);
          return parties ? <ContributionBreakdown names={names} {...parties} plan={paymentDeposits(detail)}/>
            : detail.creditedTo ? <p className="cd-note">Registro anterior: se atribuyó el ingreso íntegro a {name(detail.creditedTo)}. Edítalo si quieres aplicar el nuevo cálculo.</p> : null;
        })()}
        {detail.kind === "transfer" && detail.expenseId && <button className="cd-secondary cd-related" onClick={() => open({ type: "detail", id: detail.expenseId! })}><span>Gasto: {byId.get(detail.expenseId)?.concept ?? "Vinculado"}</span><ChevronRight size={15}/></button>}
        {detail.kind === "offset" && <p className="cd-note">{detail.jointCreditCents ? "Se reconocen "+money(detail.jointCreditCents)+" de anticipos de cada persona como aportaciones iguales a la conjunta. No se ha registrado una transferencia bancaria." : "Compensación contable de deudas recíprocas. No se ha registrado una transferencia bancaria."}</p>}
        {!readOnly && <div className="cd-form-actions">{detail.kind !== "offset" && <button className="cd-secondary" disabled={!enabled} onClick={() => open({ type: "entry", draft: edit(detail) })}><PencilLine size={16}/> Editar</button>}<button className="cd-danger" disabled={!enabled || (detail.kind === "expense" && movements.some(e => e.kind === "transfer" && e.expenseId === detail.id))} onClick={() => open({ type: "delete", entry: detail })}><Trash2 size={16}/> Eliminar</button></div>}
        {detail.kind === "expense" && movements.some(e => e.kind === "transfer" && e.expenseId === detail.id) && <p className="cd-hint">Para eliminar este gasto, elimina primero sus pagos individuales vinculados.</p>}
      </div>}
      {modal.type === "entry" && <form className={"cd-form" + (personalSettlement ? " cd-personal-settlement" : "")} onSubmit={event => submitEntry(event, modal.draft)}>
        {(linked?.kind === "expense" || modal.draft.max !== undefined && modal.draft.kind === "transfer" || personalSettlement) && <div className={"cd-pay-context" + (personalSettlement ? " cd-personal-context" : "")}>
          {personalSettlement ? <>
            <div className="cd-settlement-heading">
              <strong>{linked?.kind === "expense" ? linked.concept : "Liquidación"}</strong>
              {draftLimit !== undefined && <span><strong>{money(draftLimit)}</strong><small>Deuda pendiente</small></span>}
            </div>
            <AccountRoute from={personalSettlement.debtor} to={personalSettlement.creditor} names={names} debt/>
          </> : <>
            {linked?.kind === "expense" && <strong>{linked.concept}</strong>}
            {modal.draft.from && modal.draft.to && <AccountRoute from={modal.draft.from} to={modal.draft.to} names={names}/>}
          </>}
        </div>}
        {personalSettlement && <PaymentMethodChoice value={paymentMethod} legacy={allowLegacy} jointDebt={personalSettlement.debtor === "joint"} disabled={busy} onChange={method => changeMethod(modal.draft, personalSettlement.creditor as "first" | "second", method)}/>}
        {modal.draft.kind === "transfer" && !personalSettlement && !modal.draft.expenseId && modal.draft.max === undefined && <p className="cd-hint">Registra solo una devolución o ingreso que ya se haya realizado.</p>}
        {!modal.draft.expenseId && <label>Concepto<input value={modal.draft.concept} required maxLength={120} placeholder={modal.draft.kind === "expense" ? "Ej. Supermercado" : "Devolución"} disabled={busy} onChange={event => patchDraft({ concept: event.target.value })}/></label>}
        {personalSettlement ? <>
          <div className="cd-entry-fields cd-settlement-entry-fields">
            {jointMethod
              ? <SettlementAmount label="Total a la conjunta" ariaLabel="Aportación total a la conjunta (€)" value={modal.draft.jointTotal ?? ""} maxCents={2 * MAX_CENTS} disabled={busy} onChange={value => patchDraft({ jointTotal: value })}/>
              : <SettlementAmount label="Importe del pago" ariaLabel="Importe (€)" value={modal.draft.amount} disabled={busy} onChange={value => patchDraft({ amount: value })}/>}
            <label className="cd-date-field">Fecha del pago<input type="date" value={modal.draft.date} min="1900-01-01" max="9999-12-31" required disabled={busy} onChange={event => patchDraft({ date: event.target.value })}/></label>
          </div>
          <SettlementResult method={paymentMethod} names={names} debtor={personalSettlement.debtor} creditor={personalSettlement.creditor} credit={draftCredit} entered={draftEntered} limit={draftLimit} plan={draftPlan} total={draftJointTotal} amount={modal.draft.amount} onAmountChange={value => patchDraft({ amount: value })} disabled={busy} error={modalError}/>
        </> : <div className="cd-entry-fields">
          <label className="cd-entry-amount">Importe<span className="cd-amount-control">
            <input aria-label="Importe (€)" inputMode="decimal" value={modal.draft.amount} required placeholder="0,00" maxLength={10} disabled={busy} onChange={event => patchDraft({ amount: event.target.value })} onBlur={() => { const cents = parseCents(modal.draft.amount); if (cents !== null) patchDraft({ amount: inputAmount(cents) }); }}/>
            <span aria-hidden="true">€</span>
          </span></label>
          <label className="cd-date-field">Fecha<input type="date" value={modal.draft.date} min="1900-01-01" max="9999-12-31" required disabled={busy} onChange={event => patchDraft({ date: event.target.value })}/></label>
        </div>}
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
          : <button type="submit" className="cd-primary" disabled={busy || stale}>{busy ? "Guardando…" : modal.draft.kind === "transfer" ? "Guardar pago" : "Guardar gasto"}</button>}</div>
      </form>}
      {modal.type === "names" && <form className="cd-form" onSubmit={event => { event.preventDefault(); const next = validateNames(modal.names); if (!next) { setModalError("Introduce dos nombres distintos y diferentes de Conjunta."); return; } void mutate({ revision, op: "names", names: next }); }}>
        {(["first", "second"] as const).map((account, index) => <label key={account}>Persona {index + 1}<input required maxLength={24} value={modal.names[account]} onChange={event => setModal({ ...modal, names: { ...modal.names, [account]: event.target.value } })}/></label>)}
        <p className="cd-hint">Los nombres se comparten y cambiarán en todo el historial. No alteran los importes ni las cuentas.</p>{modalFeedback}<button type="submit" className="cd-primary" disabled={busy || stale}>{busy ? "Guardando…" : "Guardar nombres"}</button>
      </form>}
      {modal.type === "delete" && <div className="cd-form"><p>Se eliminará «{modal.entry.concept}»{modal.entry.kind !== "offset" ? " (" + money(accountingCents(modal.entry)) + ")" : ""} y se recalculará el saldo.</p>{modalFeedback}<div className="cd-form-actions"><button className="cd-secondary" disabled={busy} onClick={() => open({ type: "detail", id: modal.entry.id })}>Cancelar</button><button className="cd-danger" disabled={busy || stale} onClick={() => void mutate({ revision, op: "delete", id: modal.entry.id })}>{busy ? "Eliminando…" : "Eliminar"}</button></div></div>}
    </Sheet>}
  </section>;
}
