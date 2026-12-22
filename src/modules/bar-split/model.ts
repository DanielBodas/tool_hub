export type Person = { id: string; name: string };
export type Drink = { id: string; name: string; cents: number };
export type Consumption = { id: string; name: string; cents: number; quantity: number; people: string[]; split: "each" | "shared" };
export type Payment = { id: string; person: string; cents: number };
export type Transfer = { id: string; from: string; to: string; cents: number };
export type BillData = { name: string; people: Person[]; drinks: Drink[]; consumptions: Consumption[]; payments: Payment[]; transfers: Transfer[] };
export type Bill = BillData & { id: string; revision: number; createdAt: string; updatedAt: string };

export const euro = (cents: number) => new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(cents / 100);
export function parseCents(value: string): number | null {
  const clean = value.trim().replace(",", ".");
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(clean)) return null;
  const [whole, fraction = ""] = clean.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return cents > 0 && cents <= 1_000_000 ? cents : null;
}
export const totalConsumption = (item: Consumption) => item.cents * item.quantity * (item.split === "each" ? item.people.length : 1);
export function calculate(data: BillData) {
  const people = data.people.map(person => ({ ...person, consumed: 0, paid: 0, sent: 0, received: 0, balance: 0 }));
  const byId = new Map(people.map(person => [person.id, person]));
  for (const item of data.consumptions) {
    const total = totalConsumption(item);
    const base = Math.floor(total / item.people.length), remainder = total % item.people.length;
    item.people.forEach((id, index) => {
      const person = byId.get(id);
      if (person) person.consumed += base + (index < remainder ? 1 : 0);
    });
  }
  for (const payment of data.payments) {
    const person = byId.get(payment.person);
    if (person) person.paid += payment.cents;
  }
  for (const transfer of data.transfers) {
    const from = byId.get(transfer.from), to = byId.get(transfer.to);
    if (from && to) { from.sent += transfer.cents; to.received += transfer.cents; }
  }
  for (const person of people) person.balance = person.paid + person.sent - person.received - person.consumed;
  const total = people.reduce((sum, p) => sum + p.consumed, 0);
  const paid = people.reduce((sum, p) => sum + p.paid, 0);
  const remaining = total - paid;
  const suggestions: Omit<Transfer, "id">[] = [];
  // Only reconcile between friends once the bar bill is paid exactly.
  if (remaining === 0) {
    const debtors = people.filter(p => p.balance < 0).map(p => ({ id: p.id, amount: -p.balance }));
    const creditors = people.filter(p => p.balance > 0).map(p => ({ id: p.id, amount: p.balance }));
    while (debtors.length && creditors.length) {
      debtors.sort((a, b) => b.amount - a.amount);
      creditors.sort((a, b) => b.amount - a.amount);
      const from = debtors[0], to = creditors[0], cents = Math.min(from.amount, to.amount);
      suggestions.push({ from: from.id, to: to.id, cents });
      from.amount -= cents; to.amount -= cents;
      if (!from.amount) debtors.shift();
      if (!to.amount) creditors.shift();
    }
  }
  return { people, total, paid, remaining, suggestions, settled: total > 0 && remaining === 0 && suggestions.length === 0 };
}
export function emptyBill(name: string): BillData {
  return { name, people: [], drinks: [], consumptions: [], payments: [], transfers: [] };
}

const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const id = (value: unknown): value is string => typeof value === "string" && /^[a-zA-Z0-9-]{1,64}$/.test(value);
export const validId = id;
const text = (value: unknown, max = 80): value is string => typeof value === "string" && value.trim().length > 0 && value.trim() === value && value.length <= max;
const integer = (value: unknown, max: number): value is number => typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= max;
function list<T extends { id: string }>(value: unknown, max: number, predicate: (value: unknown) => value is T): value is T[] {
  return Array.isArray(value) && value.length <= max && value.every(predicate) && new Set(value.map(item => item.id)).size === value.length;
}
export function validBillData(value: unknown): value is BillData {
  if (!object(value) || !text(value.name)) return false;
  const people = value.people;
  if (!list<Person>(people, 50, (p): p is Person => object(p) && id(p.id) && text(p.name, 50))) return false;
  const ids = new Set(people.map(p => p.id));
  const person = (v: unknown): v is string => id(v) && ids.has(v);
  if (!list<Drink>(value.drinks, 100, (d): d is Drink => object(d) && id(d.id) && text(d.name, 50) && integer(d.cents, 1_000_000))) return false;
  if (!list<Consumption>(value.consumptions, 1000, (c): c is Consumption => object(c) && id(c.id) && text(c.name, 50) && integer(c.cents, 1_000_000) && integer(c.quantity, 99) && Array.isArray(c.people) && c.people.length > 0 && c.people.length <= 50 && c.people.every(person) && new Set(c.people).size === c.people.length && (c.split === "each" || c.split === "shared"))) return false;
  if (!list<Payment>(value.payments, 1000, (p): p is Payment => object(p) && id(p.id) && person(p.person) && integer(p.cents, 1_000_000))) return false;
  if (!list<Transfer>(value.transfers, 1000, (t): t is Transfer => object(t) && id(t.id) && person(t.from) && person(t.to) && t.from !== t.to && integer(t.cents, 1_000_000_000_000))) return false;
  return true;
}
export function billData(bill: BillData): BillData {
  // Select known fields only: no arbitrary request keys reach storage.
  return {
    name: bill.name,
    people: bill.people.map(({ id, name }) => ({ id, name })),
    drinks: bill.drinks.map(({ id, name, cents }) => ({ id, name, cents })),
    consumptions: bill.consumptions.map(({ id, name, cents, quantity, people, split }) => ({ id, name, cents, quantity, people, split })),
    payments: bill.payments.map(({ id, person, cents }) => ({ id, person, cents })),
    transfers: bill.transfers.map(({ id, from, to, cents }) => ({ id, from, to, cents })),
  };
}
