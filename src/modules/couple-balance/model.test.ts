import { test } from "node:test";
import assert from "node:assert/strict";
import { applyMutation, balances, empty, parseCents, suggestedTransfers, validateEntry, validateMutation, validateNames, type Account, type Movement } from "./model.ts";

let count = 0;
const uuid = () => "00000000-0000-4000-8000-" + String(++count).padStart(12, "0");
function entry(from: Account, to: Account, cents: number, kind: Movement["kind"] = "expense"): Movement {
  return { id: uuid(), date: "2027-01-01", concept: "Compra", from, to, cents, kind };
}
test("a personal advance for the joint account is reimbursed in full", () => {
  const entries = [entry("first", "joint", 6200)];
  assert.deepEqual(balances(entries), { first: 6200, second: 0, joint: -6200 });
  assert.deepEqual(suggestedTransfers(entries), [{ from: "joint", to: "first", cents: 6200 }]);
});
test("personal advances compensate one another and support partial settlement", () => {
  const entries = [entry("first", "second", 3500), entry("second", "first", 1200)];
  assert.deepEqual(suggestedTransfers(entries), [{ from: "second", to: "first", cents: 2300 }]);
  entries.push(entry("second", "first", 1000, "transfer"));
  assert.deepEqual(suggestedTransfers(entries), [{ from: "second", to: "first", cents: 1300 }]);
  entries.push(entry("second", "first", 1300, "transfer"));
  assert.deepEqual(balances(entries), { first: 0, second: 0, joint: 0 });
  assert.equal(entries.length, 4);
});
test("joint payment of a personal expense creates a debt to the joint account", () => {
  assert.deepEqual(suggestedTransfers([entry("joint", "second", 5000)]), [{ from: "second", to: "joint", cents: 5000 }]);
});
test("triangle compensation preserves the exact balances of all three accounts", () => {
  const entries = [entry("first", "joint", 6000), entry("second", "first", 2500)];
  const transfers = suggestedTransfers(entries);
  assert.deepEqual(transfers, [{ from: "joint", to: "first", cents: 3500 }, { from: "joint", to: "second", cents: 2500 }]);
  assert.deepEqual(balances([...entries, ...transfers.map(t => entry(t.from, t.to, t.cents, "transfer"))]), { first: 0, second: 0, joint: 0 });
});
test("amounts are integer cents, including comma decimals and 1 cent", () => {
  assert.equal(parseCents("0,01"), 1);
  assert.equal(parseCents("12.34"), 1234);
  assert.equal(parseCents("12"), 1200);
  for (const value of ["", "0", "-2", "1.555", "1e2", "1,000", "1000001", "Infinity"]) assert.equal(parseCents(value), null);
  assert.deepEqual(balances([entry("first", "second", 10), entry("first", "second", 20), entry("second", "first", 30)]), { first: 0, second: 0, joint: 0 });
});
test("validation rejects same-account, nonexistent account, invalid date, and fractional cents", () => {
  const base = entry("first", "second", 100);
  assert.deepEqual(validateEntry(base), base);
  for (const patch of [{ to: "first" }, { to: "unknown" }, { date: "2027-02-29" }, { cents: 0 }, { cents: 1.5 }, { concept: "" }, { kind: "gift" }]) assert.equal(validateEntry({ ...base, ...patch }), null);
  assert.equal(validateNames({ first: "Conjunta", second: "Otra" }), null);
  assert.equal(validateNames({ first: "Ana", second: "ana" }), null);
  assert.deepEqual(validateNames({ first: " Ana ", second: "Dani" }), { first: "Ana", second: "Dani" });
  assert.equal(validateMutation({ revision: "wrong", op: "save", entry: base }), null);
});
test("revision checks prevent stale overwrites; edits and deletions recompute the ledger", () => {
  const original = empty();
  const movement = entry("first", "second", 100);
  const a = applyMutation(original, { revision: null, op: "save", entry: movement }, uuid())!;
  assert.equal(applyMutation(a, { revision: null, op: "save", entry: movement }, uuid()), null);
  const b = applyMutation(a, { revision: a.revision, op: "save", entry: { ...movement, cents: 250 } }, uuid())!;
  assert.equal(b.movements.length, 1);
  assert.equal(balances(b.movements).first, 250);
  const c = applyMutation(b, { revision: b.revision, op: "delete", id: movement.id }, uuid())!;
  assert.deepEqual(c.movements, []);
  assert.equal(balances(c.movements).first, 0);
});
