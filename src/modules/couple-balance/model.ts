export const accounts = ["first", "second", "joint"] as const;
export type Account = (typeof accounts)[number];
export type Names = Record<"first" | "second", string>;
export type EntryKind = "expense" | "transfer";
export type Movement = {
  id: string;
  kind: EntryKind;
  date: string;
  concept: string;
  cents: number;
  from: Account;
  to: Account;
};
export type Snapshot = { revision: string | null; names: Names; movements: Movement[] };
export type Transfer = Pick<Movement, "from" | "to" | "cents">;
export type Mutation =
  | { revision: string | null; op: "save"; entry: Movement }
  | { revision: string | null; op: "delete"; id: string }
  | { revision: string | null; op: "names"; names: Names };
export const MAX_CENTS = 100_000_000;
export const MAX_MOVEMENTS = 10_000;

export function empty(): Snapshot {
  return { revision: null, names: { first: "Persona 1", second: "Persona 2" }, movements: [] };
}
export function accountName(names: Names, account: Account) {
  return account === "joint" ? "Conjunta" : names[account];
}
export function parseCents(input: string): number | null {
  const match = input.trim().match(/^(\d{1,7})(?:[,.](\d{1,2}))?$/);
  if (!match) return null;
  const cents = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return cents > 0 && cents <= MAX_CENTS ? cents : null;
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
  if (!object(value) || !id(value.id) || !isDate(value.date) ||
      !label(value.concept, 120) || (value.kind !== "expense" && value.kind !== "transfer") ||
      typeof value.cents !== "number" || !Number.isSafeInteger(value.cents) ||
      value.cents <= 0 || value.cents > MAX_CENTS || !isAccount(value.from) ||
      !isAccount(value.to) || value.from === value.to) return null;
  return { id: value.id, kind: value.kind, date: value.date, concept: value.concept.trim(),
    cents: value.cents, from: value.from, to: value.to };
}
export function validateMutation(value: unknown): Mutation | null {
  if (!object(value) || (value.revision !== null && !id(value.revision))) return null;
  const revision = value.revision as string | null;
  if (value.op === "save") {
    const entry = validateEntry(value.entry);
    return entry ? { revision, op: "save", entry } : null;
  }
  if (value.op === "delete" && id(value.id)) return { revision, op: "delete", id: value.id };
  if (value.op === "names") {
    const names = validateNames(value.names);
    return names ? { revision, op: "names", names } : null;
  }
  return null;
}

// Positive balance means this account should receive money. Both paying an
// expense on someone else's behalf and making a reimbursement credit the payer.
export function balances(movements: Movement[]): Record<Account, number> {
  const result = { first: 0, second: 0, joint: 0 };
  for (const { from, to, cents } of movements) {
    result[from] += cents;
    result[to] -= cents;
  }
  return result;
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

// The API persists a whole small ledger under an optimistic revision. Edits
// and real transfers are separate movements and all totals are derived.
export function applyMutation(snapshot: Snapshot, mutation: Mutation, revision: string): Snapshot | null {
  if (mutation.revision !== snapshot.revision) return null;
  let { names, movements } = snapshot;
  if (mutation.op === "names") names = mutation.names;
  else if (mutation.op === "delete") {
    if (!movements.some(m => m.id === mutation.id)) return null;
    movements = movements.filter(m => m.id !== mutation.id);
  } else {
    const exists = movements.some(m => m.id === mutation.entry.id);
    if (!exists && movements.length >= MAX_MOVEMENTS) return null;
    movements = exists
      ? movements.map(m => m.id === mutation.entry.id ? mutation.entry : m)
      : [...movements, mutation.entry];
  }
  return { revision, names, movements };
}
export function expenseType(entry: Movement) {
  if (entry.kind === "transfer") return "Liquidación";
  if (entry.to === "joint") return "Gasto conjunto";
  if (entry.from === "joint") return "Gasto personal desde conjunta";
  return "Adelanto personal";
}
