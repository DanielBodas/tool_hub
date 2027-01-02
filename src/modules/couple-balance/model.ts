export const accounts = ["first", "second", "joint"] as const;
export type Account = (typeof accounts)[number];
export type Names = Record<"first" | "second", string>;
export type EntryKind = "expense" | "transfer";
type Base = { id: string; date: string; concept: string };
export type Expense = Base & { kind: "expense"; cents: number; from: Account; to: Account };
// A personal debt may be settled via a real deposit into the joint account.
// Keep the actual debtor deposit in cents and its bank destination in to.
// Legacy creditedTo-only records credited the whole deposit as the creditor's
// contribution. New records describe the actual 50/50 arrangement explicitly.
export type JointPaymentMode = "shared-extra" | "adjusted-contributions" | "joint-contributions" | "joint-reimbursement";
export type Payment = Base & { kind: "transfer"; cents: number; from: Account; to: Account; expenseId?: string; creditedTo?: "first" | "second"; jointMode?: JointPaymentMode; contributionBaseCents?: number; counterpartyCents?: number; jointTotalCents?: number };
// Matching advances are already equal contributions; this accounting event
// recognises both without pretending a bank transfer took place.
export type Offset = Base & { kind: "offset"; jointCreditCents?: number };
export type FinancialMovement = Expense | Payment;
export type Movement = FinancialMovement | Offset;
export type Snapshot = { revision: string | null; names: Names; movements: Movement[] };
export type Transfer = { from: Account; to: Account; cents: number };
export type GlobalPaymentChoice = Transfer & { method: "direct" | "contributions" };
export type Allocation = { movementId: string; cents: number; source: "individual" | "global" | "offset" };
export type ExpenseState = { remaining: number; allocations: Allocation[] };
export type Reconciliation = { valid: boolean; expenses: Map<string, ExpenseState> };
export type Mutation =
  | { revision: string | null; op: "save"; entry: Movement }
  | { revision: string | null; op: "delete"; id: string }
  | { revision: string | null; op: "names"; names: Names }
  | { revision: string | null; op: "global-settlement"; mode: "direct"; date: string; ids: string[]; transfers: Transfer[] }
  | { revision: string | null; op: "global-settlement"; mode: "contributions"; date: string; ids: string[]; totalCents: number }
  | { revision: string | null; op: "global-settlement"; mode: "minimum"; date: string; ids: string[]; totalCents: number }
  | { revision: string | null; op: "global-settlement"; mode: "individual"; date: string; ids: string[]; choices: GlobalPaymentChoice[] };
export const MAX_CENTS = 100_000_000;
export const MAX_MOVEMENTS = 10_000;

export function contributionPlan(baseCents: number, settledCents: number) {
  if (!Number.isSafeInteger(baseCents) || !Number.isSafeInteger(settledCents) || baseCents <= 0 ||
      settledCents <= 0 || settledCents > baseCents || baseCents + settledCents > MAX_CENTS) return null;
  return { debtorCents: baseCents + settledCents, creditorCents: baseCents - settledCents, totalCents: 2 * baseCents };
}

// A shared extra deposit benefits the other person by half. An odd cent
// remains on the depositor's side so we never overstate a settled debt.
export function sharedExtraCredit(cents: number) { return Math.floor(cents / 2); }

// Both amounts are actual joint-account deposits. The excess over an equal
// split is half their difference, rounded down to whole cents.
export function jointDeposits(debtorCents: number, creditorCents: number) {
  if (!Number.isSafeInteger(debtorCents) || !Number.isSafeInteger(creditorCents) ||
      debtorCents < 0 || creditorCents < 0 || debtorCents > MAX_CENTS || creditorCents > MAX_CENTS) return null;
  return { debtorCents, creditorCents, totalCents: debtorCents + creditorCents,
    settledCents: Math.max(0, Math.floor((debtorCents - creditorCents) / 2)) };
}

// Start from an equal split of the total joint contribution. Move the
// requested debt from the creditor's share to the debtor's share. If the
// total is too small, settle only what can be covered without negative deposits.
export function planJointSettlement(totalCents: number, requestedCents: number) {
  if (!Number.isSafeInteger(totalCents) || !Number.isSafeInteger(requestedCents) ||
      totalCents <= 0 || totalCents > 2 * MAX_CENTS || requestedCents <= 0 || requestedCents > MAX_CENTS) return null;
  const half = Math.floor(totalCents / 2);
  const settled = Math.min(requestedCents, half);
  return jointDeposits(totalCents - half + settled, half - settled);
}

// A joint expense already paid personally counts as that person's contribution.
// The joint account owes the whole advance, so the other person deposits that
// amount first, then any additional money is split evenly. No cash leaves
// the joint account. On odd cents the extra ordinary cent goes to the payer.
export function planJointReimbursement(totalCents: number, requestedCents: number) {
  if (!Number.isSafeInteger(totalCents) || !Number.isSafeInteger(requestedCents) ||
      totalCents <= 0 || totalCents > 2 * MAX_CENTS || requestedCents <= 0 || requestedCents > MAX_CENTS) return null;
  const settledCents = Math.min(totalCents, requestedCents);
  const creditorCents = Math.floor((totalCents - settledCents) / 2);
  const debtorCents = totalCents - creditorCents;
  if (debtorCents > MAX_CENTS || creditorCents > MAX_CENTS) return null;
  return { debtorCents, creditorCents, totalCents, settledCents };
}

// For a joint reimbursement, from/to are the accounting debt being cleared,
// cents is the credit against it, and jointTotalCents is actual new cash in.
export function contributionParties(entry: Payment): { debtor: "first" | "second"; creditor: "first" | "second" } | null {
  if (entry.jointMode === "joint-reimbursement" && entry.from === "joint" && entry.to !== "joint")
    return { debtor: entry.to === "first" ? "second" : "first", creditor: entry.to };
  if (entry.jointMode && entry.from !== "joint" && entry.creditedTo)
    return { debtor: entry.from, creditor: entry.creditedTo };
  return null;
}

// Read previous formats without rewriting their stored records or balances.
export function paymentDeposits(entry: Payment) {
  if (entry.jointMode === "joint-reimbursement") return planJointReimbursement(entry.jointTotalCents ?? 0, entry.cents);
  if (entry.jointMode === "joint-contributions") return jointDeposits(entry.cents, entry.counterpartyCents ?? -1);
  if (entry.jointMode === "shared-extra") return jointDeposits(entry.cents, 0);
  if (entry.jointMode === "adjusted-contributions") return jointDeposits(entry.cents, 2 * (entry.contributionBaseCents ?? 0) - entry.cents);
  return null;
}

export function accountingCents(entry: FinancialMovement): number {
  if (entry.kind === "transfer") {
    if (entry.jointMode === "joint-contributions") return paymentDeposits(entry)?.settledCents ?? 0;
    if (entry.jointMode === "shared-extra") return sharedExtraCredit(entry.cents);
    if (entry.jointMode === "adjusted-contributions") return entry.cents - (entry.contributionBaseCents ?? entry.cents);
  }
  return entry.cents;
}

export function empty(): Snapshot {
  return { revision: null, names: { first: "Persona 1", second: "Persona 2" }, movements: [] };
}
export function accountName(names: Names, account: Account) {
  return account === "joint" ? "Conjunta" : names[account];
}
export function parseCents(input: string, allowZero = false, maxCents = MAX_CENTS): number | null {
  const match = input.trim().match(/^(\d{1,7})(?:[,.](\d{1,2}))?$/);
  if (!match) return null;
  const cents = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return cents >= (allowZero ? 0 : 1) && cents <= maxCents ? cents : null;
}
export function inputAmount(cents: number) {
  return (cents / 100).toFixed(2).replace(".", ",");
}
export function money(cents: number) {
  return new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(cents / 100);
}
export function isDate(date: unknown): date is string {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < "1900-01-01" || date > "9999-12-31") return false;
  const value = new Date(date + "T00:00:00.000Z");
  return Number.isFinite(value.getTime()) && value.toISOString().slice(0, 10) === date;
}
export function today() { return new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" }); }
export function dateLabel(date: string) { return date.split("-").reverse().join("/"); }
export function isAccount(value: unknown): value is Account {
  return accounts.some(account => account === value);
}
function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function label(value: unknown, length: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.trim().length <= length && !/[\r\n]/.test(value);
}
function id(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}
export function validateNames(value: unknown): Names | null {
  if (!object(value) || !label(value.first, 24) || !label(value.second, 24)) return null;
  const first = value.first.trim(), second = value.second.trim();
  if (new Set([first.toLocaleLowerCase("es"), second.toLocaleLowerCase("es"), "conjunta"]).size !== 3) return null;
  return { first, second };
}
export function validateEntry(value: unknown): Movement | null {
  if (!object(value) || !id(value.id) || !isDate(value.date) || !label(value.concept, 120)) return null;
  const base = { id: value.id, date: value.date, concept: value.concept.trim() };
  if (value.kind === "offset") {
    return value.expenseId === undefined && value.creditedTo === undefined && value.jointMode === undefined && value.contributionBaseCents === undefined && value.counterpartyCents === undefined && value.jointTotalCents === undefined && value.cents === undefined && value.from === undefined && value.to === undefined
      ? value.jointCreditCents === undefined ? { ...base, kind: "offset" }
        : typeof value.jointCreditCents === "number" && Number.isSafeInteger(value.jointCreditCents) && value.jointCreditCents > 0 && value.jointCreditCents <= MAX_CENTS * MAX_MOVEMENTS
          ? { ...base, kind: "offset", jointCreditCents: value.jointCreditCents } : null
      : null;
  }
  if ((value.kind !== "expense" && value.kind !== "transfer") || value.jointCreditCents !== undefined ||
      typeof value.cents !== "number" || !Number.isSafeInteger(value.cents) ||
      value.cents <= 0 || value.cents > MAX_CENTS || !isAccount(value.from) ||
      !isAccount(value.to) || value.from === value.to ||
      (value.expenseId !== undefined && (value.kind !== "transfer" || !id(value.expenseId))) ||
      (value.creditedTo !== undefined && (value.kind !== "transfer" || value.to !== "joint" ||
        value.from === "joint" || (value.creditedTo !== "first" && value.creditedTo !== "second") || value.creditedTo === value.from ||
        (value.jointMode === undefined && !id(value.expenseId)))) ||
      (value.jointMode !== undefined && (value.kind !== "transfer" ||
        (value.jointMode === "joint-reimbursement"
          ? value.from !== "joint" || value.to === "joint" || value.creditedTo !== undefined ||
            typeof value.jointTotalCents !== "number" ||
            planJointReimbursement(value.jointTotalCents, value.cents)?.settledCents !== value.cents
          : value.creditedTo === undefined ||
            (value.jointMode !== "shared-extra" && value.jointMode !== "adjusted-contributions" && value.jointMode !== "joint-contributions")))) ||
      (value.jointMode !== "joint-reimbursement" && value.jointTotalCents !== undefined) ||
      (value.jointMode === "shared-extra" && (value.cents < 2 || value.contributionBaseCents !== undefined)) ||
      (value.jointMode === "adjusted-contributions" && (typeof value.contributionBaseCents !== "number" ||
        !contributionPlan(value.contributionBaseCents, value.cents - value.contributionBaseCents))) ||
      (value.jointMode !== "adjusted-contributions" && value.contributionBaseCents !== undefined) ||
      (value.jointMode === "joint-contributions" && (typeof value.counterpartyCents !== "number" ||
        !(jointDeposits(value.cents, value.counterpartyCents)?.settledCents))) ||
      (value.jointMode !== "joint-contributions" && value.counterpartyCents !== undefined)) return null;
  const financial = { ...base, cents: value.cents, from: value.from, to: value.to };
  return value.kind === "expense" ? { ...financial, kind: "expense" }
    : { ...financial, kind: "transfer", ...(typeof value.expenseId === "string" ? { expenseId: value.expenseId } : {}),
      ...(value.creditedTo === "first" || value.creditedTo === "second" ? { creditedTo: value.creditedTo } : {}),
      ...(value.jointMode === "shared-extra" || value.jointMode === "adjusted-contributions" || value.jointMode === "joint-contributions" || value.jointMode === "joint-reimbursement" ? { jointMode: value.jointMode } : {}),
      ...(typeof value.contributionBaseCents === "number" ? { contributionBaseCents: value.contributionBaseCents } : {}),
      ...(typeof value.counterpartyCents === "number" ? { counterpartyCents: value.counterpartyCents } : {}),
      ...(typeof value.jointTotalCents === "number" ? { jointTotalCents: value.jointTotalCents } : {}) };
}
export function validateMutation(value: unknown): Mutation | null {
  if (!object(value) || (value.revision !== null && !id(value.revision))) return null;
  const revision = value.revision as string | null;
  if (value.op === "save") {
    const entry = validateEntry(value.entry);
    return entry ? { revision, op: "save", entry } : null;
  }
  if (value.op === "global-settlement") {
    if (!isDate(value.date) || !Array.isArray(value.ids) || value.ids.length !== 2 ||
        !value.ids.every(id) || new Set(value.ids).size !== 2) return null;
    const base = { revision, op: "global-settlement" as const, date: value.date, ids: value.ids as string[] };
    if (value.mode === "minimum" && typeof value.totalCents === "number" &&
        Number.isSafeInteger(value.totalCents) && value.totalCents >= 0 && value.totalCents <= 2 * MAX_CENTS)
      return { ...base, mode:"minimum", totalCents:value.totalCents };
    if (value.mode === "contributions" && typeof value.totalCents === "number" &&
        Number.isSafeInteger(value.totalCents) && value.totalCents > 0 && value.totalCents <= 2 * MAX_CENTS)
      return { ...base, mode: "contributions", totalCents: value.totalCents };
    if (value.mode === "individual" && Array.isArray(value.choices) && value.choices.length > 0 && value.choices.length <= 2) {
      const choices: GlobalPaymentChoice[] = [];
      for (const t of value.choices) {
        if (!object(t) || !isAccount(t.from) || !isAccount(t.to) || t.from === t.to ||
            (t.method !== "direct" && t.method !== "contributions") ||
            typeof t.cents !== "number" || !Number.isSafeInteger(t.cents) || t.cents <= 0 ||
            t.cents > (t.method === "direct" ? MAX_CENTS : 2 * MAX_CENTS) ||
            (t.method === "contributions" && t.to === "joint") ||
            choices.some(previous => previous.from === t.from && previous.to === t.to)) return null;
        choices.push({from:t.from,to:t.to,cents:t.cents,method:t.method});
      }
      return { ...base, mode:"individual", choices };
    }
    if (value.mode === "direct" && Array.isArray(value.transfers) && value.transfers.length > 0 && value.transfers.length <= 2) {
      const transfers: Transfer[] = [];
      for (const t of value.transfers) {
        if (!object(t) || !isAccount(t.from) || !isAccount(t.to) || t.from === t.to ||
            typeof t.cents !== "number" || !Number.isSafeInteger(t.cents) || t.cents <= 0 || t.cents > MAX_CENTS ||
            transfers.some(previous => previous.from === t.from && previous.to === t.to)) return null;
        transfers.push({from:t.from,to:t.to,cents:t.cents});
      }
      return { ...base, mode:"direct", transfers };
    }
    return null;
  }
  if (value.op === "delete" && id(value.id)) return { revision, op: "delete", id: value.id };
  if (value.op === "names") {
    const names = validateNames(value.names);
    return names ? { revision, op: "names", names } : null;
  }
  return null;
}

export function accountingRecipient(entry: FinancialMovement): Account {
  return entry.kind === "transfer" && entry.creditedTo ? entry.creditedTo : entry.to;
}

// Positive balance means this account should receive money. Both paying an
// expense on someone else's behalf and making a reimbursement credit the payer.
export function balances(movements: Movement[]): Record<Account, number> {
  const result = { first: 0, second: 0, joint: 0 };
  for (const movement of movements) {
    if (movement.kind === "offset") {
      const credit=movement.jointCreditCents ?? 0;
      result.first -= credit; result.second -= credit; result.joint += 2*credit;
      continue;
    }
    const cents = accountingCents(movement);
    result[movement.from] += cents;
    result[accountingRecipient(movement)] -= cents;
  }
  return result;
}
// Preview the real deposit needed to settle one suggested balance without
// withdrawing money. Use the same capped preset as the editable payment form.
export function contributionProposal(transfer: Transfer) {
  const target = Math.min(transfer.cents, MAX_CENTS);
  const debtor = transfer.from;
  const creditor = transfer.to;
  if (creditor === "joint" && debtor !== "joint")
    return { payer: debtor, totalCents: target, settledCents: target, target, method: "direct" as const };
  if (debtor === "joint" && creditor !== "joint") {
    const plan = planJointReimbursement(target, target);
    if (plan) return { payer: creditor === "first" ? "second" as const : "first" as const, totalCents: plan.totalCents, settledCents: plan.settledCents, target, method: "joint-reimbursement" as const };
  }
  if (debtor !== "joint" && creditor !== "joint" && debtor !== creditor) {
    const plan = planJointSettlement(Math.min(MAX_CENTS, 2 * target), target);
    if (plan) return { payer: debtor, totalCents: plan.totalCents, settledCents: plan.settledCents, target, method: "joint-contributions" as const };
  }
  return null;
}

type GlobalLeg = { debt: Transfer; payment: Omit<Payment, keyof Base>; deposits: Record<"first" | "second", number>; settledCents: number };
export function globalContributionDefault(transfers: Transfer[]) {
  return Math.min(MAX_CENTS, transfers.reduce((sum, transfer) => sum + (contributionProposal(transfer)?.totalCents ?? 0), 0));
}
function contributionLeg(debt: Transfer, cash: number, requested: number, method: NonNullable<ReturnType<typeof contributionProposal>>["method"]): GlobalLeg | null {
  const deposits = {first:0,second:0};
  if (method === "direct") {
    if (debt.from === "joint" || debt.to !== "joint" || cash > requested || cash <= 0) return null;
    deposits[debt.from] = cash;
    return {debt, payment:{kind:"transfer",from:debt.from,to:"joint",cents:cash}, deposits, settledCents:cash};
  }
  const plan = method === "joint-reimbursement" ? planJointReimbursement(cash, requested) : planJointSettlement(cash, requested);
  if (!plan || !plan.settledCents || debt.to === "joint") return null;
  const payer = debt.from === "joint" ? debt.to === "first" ? "second" : "first" : debt.from;
  deposits[payer] = plan.debtorCents;
  deposits[debt.to] = plan.creditorCents;
  const payment: GlobalLeg["payment"] = method === "joint-reimbursement"
    ? {kind:"transfer",from:"joint",to:debt.to,cents:plan.settledCents,jointMode:method,jointTotalCents:cash}
    : {kind:"transfer",from:debt.from,to:"joint",cents:plan.debtorCents,creditedTo:debt.to,jointMode:method,counterpartyCents:plan.creditorCents};
  return {debt,payment,deposits,settledCents:plan.settledCents};
}

// Each suggested debt has an independent payment method. The amount is
// actual cash transferred, not the credit against the original debt.
export function planGlobalPayment(debt: Transfer, choice: GlobalPaymentChoice): GlobalLeg | null {
  if (choice.from !== debt.from || choice.to !== debt.to || !Number.isSafeInteger(choice.cents) ||
      choice.cents <= 0 || choice.from === choice.to) return null;
  if (choice.method === "direct") {
    if (choice.cents > debt.cents || choice.cents > MAX_CENTS) return null;
    const deposits = {first:0,second:0};
    if (choice.to === "joint" && choice.from !== "joint") deposits[choice.from] = choice.cents;
    return {debt,payment:{kind:"transfer",from:choice.from,to:choice.to,cents:choice.cents},deposits,settledCents:choice.cents};
  }
  if (choice.method !== "contributions" || debt.to === "joint") return null;
  const proposal = contributionProposal(debt);
  if (!proposal || proposal.method === "direct") return null;
  return contributionLeg(debt, choice.cents, proposal.target, proposal.method);
}

// A global deposit is allocated to the actual outstanding balances. Prioritize
// joint-account debts (one euro of cash settles one euro), then personal debts
// (two euros of cash settle one). Excess shared cash is divided equally in
// one of the contribution legs. The stored entries retain each allocation.
export function planGlobalContributions(transfers: Transfer[], totalCents: number) {
  if (!Number.isSafeInteger(totalCents) || totalCents <= 0 || totalCents > 2 * MAX_CENTS || !transfers.length || transfers.length > 2) return null;
  const proposals = transfers.map(debt => ({debt, proposal: contributionProposal(debt)}))
    .sort((a,b) => Number(a.proposal?.method === "joint-contributions") - Number(b.proposal?.method === "joint-contributions"));
  let left = totalCents;
  const legs: GlobalLeg[] = [];
  for (const {debt, proposal} of proposals) {
    if (!proposal) return null;
    const cash = Math.min(left, proposal.totalCents);
    const leg = contributionLeg(debt, cash, proposal.target, proposal.method);
    if (leg) {
      legs.push(leg);
      left -= cash;
    }
  }
  if (left > 0) {
    // Attach ordinary extra contributions to a real adjustment, never
    // manufacture an additional debt or a general top-up in the ledger.
    const index = legs.findIndex(leg => !!leg.payment.jointMode);
    if (index < 0) return null;
    const leg = legs[index];
    const method = leg.payment.jointMode === "joint-reimbursement" ? "joint-reimbursement" : "joint-contributions";
    const next = contributionLeg(leg.debt, leg.deposits.first + leg.deposits.second + left, leg.settledCents, method);
    if (!next || next.settledCents !== leg.settledCents) return null;
    legs[index] = next;
  }
  if (!legs.length) return null;
  const deposits = legs.reduce((sum,leg) => ({first:sum.first+leg.deposits.first,second:sum.second+leg.deposits.second}),{first:0,second:0});
  if (deposits.first > MAX_CENTS || deposits.second > MAX_CENTS || deposits.first + deposits.second !== totalCents) return null;
  const settledCents = legs.reduce((sum,leg) => sum + leg.settledCents,0);
  return {legs,deposits,totalCents,settledCents,remainingCents:transfers.reduce((sum,t)=>sum+t.cents,0)-settledCents};
}

// A single direct transfer is already minimal. If joint is a recipient of
// two direct debts, each person must still pay their own share. Otherwise a
// common joint destination combines personal + joint debt, or avoids a
// withdrawal. Equal advances by both can be recognised as matching deposits.
export function minimumSettlementProposal(transfers: Transfer[]) {
  const personal = transfers.some(t=>t.from!=="joint" && t.to!=="joint");
  if (!transfers.some(t=>t.from==="joint") && !(transfers.length===2 && personal)) return null;
  const jointDebts=transfers.filter(t=>t.from==="joint" && t.to!=="joint");
  const offsetCents=jointDebts.length===2?Math.min(jointDebts[0].cents,jointDebts[1].cents):0;
  const debts=transfers.map(t=>({...t,cents:t.cents-(t.from==="joint"?offsetCents:0)})).filter(t=>t.cents>0);
  return {offsetCents, debts, totalCents:globalContributionDefault(debts)};
}

export function planMinimumSettlement(transfers: Transfer[], totalCents: number) {
  const proposal=minimumSettlementProposal(transfers);
  if (!proposal || !Number.isSafeInteger(totalCents) || totalCents<0 || totalCents>2*MAX_CENTS) return null;
  const plan=totalCents>0?planGlobalContributions(proposal.debts,totalCents):null;
  if (totalCents>0&&!plan || !proposal.offsetCents&&!plan) return null;
  const settledCents=2*proposal.offsetCents+(plan?.settledCents??0);
  return {offsetCents:proposal.offsetCents,legs:plan?.legs??[],deposits:plan?.deposits??{first:0,second:0},
    totalCents,settledCents,remainingCents:transfers.reduce((sum,t)=>sum+t.cents,0)-settledCents};
}

export function suggestedTransfers(movements: Movement[]): Transfer[] {
  const net = balances(movements);
  const transfers: Transfer[] = [];
  for (const from of accounts) {
    if (net[from] >= 0) continue;
    for (const to of accounts) {
      if (net[to] <= 0 || net[from] === 0) continue;
      const cents = Math.min(-net[from], net[to]);
      transfers.push({ from, to, cents });
      net[from] += cents;
      net[to] -= cents;
    }
  }
  return transfers;
}

// A debt edge runs from the account that owes money to the account that
// should receive it. Unallocated real transfers become reverse credit edges.
// Only real payments or explicit compensation events consume expense edges;
// merely showing a net balance must not prevent settling a specific expense.
type Edge = { from: Account; to: Account; remaining: number; entryId: string; expense?: ExpenseState };
export function reconcile(movements: Movement[]): Reconciliation {
  const expenses = new Map<string, ExpenseState>();
  const expenseEdges = new Map<string, Edge>();
  const buckets = new Map<string, { edges: Edge[]; head: number }>();
  const net: Record<Account, number> = { first: 0, second: 0, joint: 0 };
  const bucket = (from: Account, to: Account) => {
    const key = from + ":" + to;
    let value = buckets.get(key);
    if (!value) { value = { edges: [], head: 0 }; buckets.set(key, value); }
    return value;
  };
  function add(edge: Edge) { bucket(edge.from, edge.to).edges.push(edge); }
  function first(from: Account, to: Account, creditOnly = false) {
    const b = bucket(from, to);
    while (b.head < b.edges.length && b.edges[b.head].remaining === 0) b.head++;
    if (!creditOnly) return b.edges[b.head];
    return b.edges.slice(b.head).find(e => e.remaining > 0 && !e.expense);
  }
  function take(edge: Edge, cents: number, movementId: string, source: Allocation["source"]) {
    edge.remaining -= cents;
    if (edge.expense) {
      edge.expense.remaining = edge.remaining;
      const allocations = edge.expense.allocations;
      const last = allocations.at(-1);
      if (last?.movementId === movementId && last.source === source) last.cents += cents;
      else allocations.push({ movementId, cents, source });
    }
  }
  // With three accounts, a path is either direct or goes through the third
  // account. A transfer can therefore reimburse several actual expenses with
  // one bank operation. Oldest outstanding edge is consumed first.
  function path(from: Account, to: Account, requireCredit = false): Edge[] | undefined {
    const direct = first(from, to, requireCredit);
    if (direct) return [direct];
    const via = accounts.find(a => a !== from && a !== to)!;
    const a = first(from, via), b = first(via, to);
    if (!a || !b) return;
    if (!requireCredit || !a.expense || !b.expense) return [a, b];
    const creditA = first(from, via, true), creditB = first(via, to, true);
    if (creditA) return [creditA, b];
    if (creditB) return [a, creditB];
  }
  function clearCycles(eventId: string) {
    // Cancel bilateral reciprocal debts, then either possible three-way cycle.
    // These are accounting offsets, not bank transfers; net balances stay put.
    for (let i = 0; i < accounts.length; i++) for (let j = i + 1; j < accounts.length; j++) {
      const a = accounts[i], b = accounts[j];
      for (;;) {
        const one = first(a, b), two = first(b, a);
        if (!one || !two) break;
        const cents = Math.min(one.remaining, two.remaining);
        take(one, cents, eventId, "offset");
        take(two, cents, eventId, "offset");
      }
    }
    for (const [a,b,c] of [accounts, [accounts[0], accounts[2], accounts[1]]] as const) {
      for (;;) {
        const one = first(a,b), two = first(b,c), three = first(c,a);
        if (!one || !two || !three) break;
        const cents = Math.min(one.remaining, two.remaining, three.remaining);
        for (const edge of [one,two,three]) take(edge,cents,eventId,"offset");
      }
    }
  }
  for (const entry of movements) {
    if (entry.kind === "offset") {
      const credit=entry.jointCreditCents;
      if (credit !== undefined) {
        if (!validateEntry(entry) || net.first<credit || net.second<credit || -net.joint<2*credit) return {valid:false,expenses};
        for (const to of ["first","second"] as const) {
          let remaining=credit;
          while (remaining>0) {
            const edges=path("joint",to);
            if (!edges) return {valid:false,expenses};
            const cents=Math.min(remaining,...edges.map(edge=>edge.remaining));
            for (const edge of edges) take(edge,cents,entry.id,"offset");
            remaining-=cents;
          }
          net[to]-=credit;
          net.joint+=credit;
        }
      }
      clearCycles(entry.id); continue;
    }
    if (entry.kind === "transfer" && (entry.creditedTo || entry.jointMode || entry.contributionBaseCents !== undefined || entry.counterpartyCents !== undefined || entry.jointTotalCents !== undefined) && !validateEntry(entry))
      return { valid: false, expenses };
    const accounted = accountingCents(entry);
    const recipient = accountingRecipient(entry);
    net[entry.from] += accounted;
    net[recipient] -= accounted;
    if (entry.kind === "expense") {
      const state: ExpenseState = { remaining: entry.cents, allocations: [] };
      expenses.set(entry.id, state);
      const edge: Edge = { from: entry.to, to: entry.from, remaining: entry.cents, entryId: entry.id, expense: state };
      expenseEdges.set(entry.id, edge);
      // A real transfer entered ahead of its expense is an advance, not a
      // second payment. Consume only reverse paths containing that credit.
      while (edge.remaining > 0) {
        const reverse = path(edge.to, edge.from, true);
        if (!reverse) break;
        const cents = Math.min(edge.remaining, ...reverse.map(e => e.remaining));
        const paymentId = reverse.find(e => !e.expense)!.entryId;
        take(edge,cents,paymentId,"global");
        for (const other of reverse) take(other,cents,paymentId,"global");
      }
      add(edge);
    } else if (entry.expenseId) {
      const edge = expenseEdges.get(entry.expenseId);
      if (!edge || edge.from !== entry.from || edge.to !== recipient || edge.remaining < accounted ||
          (entry.creditedTo && (entry.to !== "joint" || entry.from === "joint" || entry.creditedTo === entry.from)))
        return { valid: false, expenses };
      take(edge, accounted, entry.id, "individual");
    } else {
      if (entry.creditedTo && !entry.jointMode) return { valid: false, expenses };
      let remaining = accounted;
      while (remaining > 0) {
        const edges = path(entry.from, recipient);
        if (!edges) break;
        const cents = Math.min(remaining, ...edges.map(e => e.remaining));
        for (const edge of edges) take(edge,cents,entry.id,"global");
        remaining -= cents;
      }
      if (remaining > 0) add({ from: recipient, to: entry.from, remaining, entryId: entry.id });
      // Recording the final global payment also closes mutually offset debts.
      if (accounts.every(a => net[a] === 0)) clearCycles(entry.id);
    }
  }
  return { valid: true, expenses };
}

export function expenseStatus(expense: Expense, state: ExpenseState) {
  if (state.remaining === expense.cents) return "Pendiente";
  if (state.remaining > 0) return "Parcial";
  return state.allocations.some(a => a.source === "offset") ? "Compensado" : "Liquidado";
}

// The API persists a whole small ledger under an optimistic revision. Linked
// payments are immutable in direction and cannot exceed their specific debt.
// Replaying all history makes edits/deletions safe and keeps legacy records.
export function applyMutation(snapshot: Snapshot, mutation: Mutation, revision: string): Snapshot | null {
  if (mutation.revision !== snapshot.revision) return null;
  let { names, movements } = snapshot;
  if (mutation.op === "global-settlement") {
    if (mutation.ids.length !== 2 || new Set(mutation.ids).size !== 2 ||
        mutation.ids.some(entryId => movements.some(m => m.id === entryId))) return null;
    const debts = suggestedTransfers(movements);
    let payments: (GlobalLeg["payment"] | {kind:"offset";jointCreditCents:number})[];
    if (mutation.mode === "minimum") {
      const plan=planMinimumSettlement(debts,mutation.totalCents);
      if (!plan) return null;
      payments=[...(plan.offsetCents>0?[{kind:"offset" as const,jointCreditCents:plan.offsetCents}]:[]),...plan.legs.map(leg=>leg.payment)];
    } else if (mutation.mode === "contributions") {
      const plan = planGlobalContributions(debts, mutation.totalCents);
      if (!plan) return null;
      payments = plan.legs.map(leg => leg.payment);
    } else if (mutation.mode === "individual") {
      const choices = mutation.choices;
      if (!choices.length || choices.length > debts.length ||
          choices.some((t,i) => choices.slice(0,i).some(previous => previous.from === t.from && previous.to === t.to))) return null;
      payments = [];
      for (const choice of choices) {
        const debt = debts.find(t => t.from === choice.from && t.to === choice.to);
        const plan = debt && planGlobalPayment(debt,choice);
        if (!plan) return null;
        payments.push(plan.payment);
      }
    } else {
      if (!mutation.transfers.length || mutation.transfers.length > debts.length ||
          mutation.transfers.some((t,i) => t.cents <= 0 || t.cents > MAX_CENTS ||
            !debts.some(debt => debt.from === t.from && debt.to === t.to && debt.cents >= t.cents) ||
            mutation.transfers.slice(0,i).some(previous => previous.from === t.from && previous.to === t.to))) return null;
      payments = mutation.transfers.map(t => ({kind:"transfer", ...t}));
    }
    let working = snapshot;
    for (const [index,payment] of payments.entries()) {
      const entry = validateEntry({...payment,id:mutation.ids[index],date:mutation.date,concept:payment.kind==="offset"?"Compensación de anticipos":"Liquidación global"});
      if (!entry) return null;
      const next = applyMutation(working,{revision:working.revision,op:"save",entry},revision);
      if (!next) return null;
      working = next;
    }
    return working;
  }
  if (mutation.op === "names") names = mutation.names;
  else if (mutation.op === "delete") {
    if (!movements.some(m => m.id === mutation.id)) return null;
    movements = movements.filter(m => m.id !== mutation.id);
  } else {
    const existing = movements.find(m => m.id === mutation.entry.id);
    const next = mutation.entry;
    if (!existing && movements.length >= MAX_MOVEMENTS) return null;
    // Do not create ambiguous full-credit deposits under the old model.
    // Previously saved records remain replayable and editable as such.
    if (next.kind === "transfer" && next.creditedTo && !next.jointMode &&
        !(existing?.kind === "transfer" && existing.creditedTo && !existing.jointMode)) return null;
    if (next.kind === "transfer" && next.jointMode && !next.expenseId &&
        (!existing || next.jointMode === "joint-reimbursement")) {
      // Global adjustments settle an actual outstanding balance. For edited
      // joint reimbursements, validate against the original chronological slot.
      const net = balances(existing ? movements.slice(0, movements.indexOf(existing)) : movements);
      if (accountingCents(next) > Math.min(-net[next.from], net[accountingRecipient(next)])) return null;
    }
    if (existing && (existing.kind !== next.kind ||
      (existing.kind === "transfer" && next.kind === "transfer" && existing.expenseId !== next.expenseId))) return null;
    if (!existing && next.kind === "offset") {
      const net = balances(movements);
      if (next.jointCreditCents !== undefined) {
        if (!validateEntry(next) || net.first<next.jointCreditCents || net.second<next.jointCreditCents || -net.joint<2*next.jointCreditCents) return null;
      } else if (accounts.some(a => net[a] !== 0) ||
          ![...reconcile(movements).expenses.values()].some(e => e.remaining > 0)) return null;
    }
    movements = existing
      ? movements.map(m => m.id === next.id ? next : m)
      : [...movements, next];
  }
  if (!reconcile(movements).valid) return null;
  return { revision, names, movements };
}
export function expenseType(entry: Movement) {
  if (entry.kind === "offset") return entry.jointCreditCents ? "Anticipos compensados" : "Compensación";
  if (entry.kind === "transfer") {
    if (entry.jointMode === "joint-reimbursement") return "Ajuste de aportaciones";
    if (entry.jointMode) return "Pago a la conjunta";
    return entry.creditedTo ? "Aportación atribuida (anterior)" : entry.expenseId ? "Pago individual" : "Pago global";
  }
  if (entry.to === "joint") return "Gasto conjunto";
  if (entry.from === "joint") return "Gasto personal desde conjunta";
  return "Adelanto personal";
}
