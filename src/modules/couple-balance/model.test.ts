import { test } from "node:test";
import assert from "node:assert/strict";
import { applyMutation, accountingCents, balances, contributionPlan, jointDeposits, planJointSettlement, planJointReimbursement, contributionProposal, globalContributionDefault, planGlobalContributions, planGlobalPayment, minimumSettlementProposal, planMinimumSettlement, contributionParties, paymentDeposits, empty, parseCents, suggestedTransfers, validateEntry, validateMutation, validateNames, reconcile, expenseStatus, type Account, type Expense, type Payment, type FinancialMovement, type EntryKind, type Movement } from "./model.ts";

let count = 0;
const uuid = () => "00000000-0000-4000-8000-" + String(++count).padStart(12, "0");
function entry(from: Account, to: Account, cents: number, kind?: "expense"): Expense;
function entry(from: Account, to: Account, cents: number, kind: "transfer"): Payment;
function entry(from: Account, to: Account, cents: number, kind: EntryKind = "expense"): FinancialMovement {
  const common = { id: uuid(), date: "2027-01-01", concept: "Compra", from, to, cents };
  return kind === "expense" ? { ...common, kind } : { ...common, kind };
}
test("a personal advance for the joint account is reimbursed in full", () => {
  const entries = [entry("first", "joint", 6200)];
  assert.deepEqual(balances(entries), { first: 6200, second: 0, joint: -6200 });
  assert.deepEqual(suggestedTransfers(entries), [{ from: "joint", to: "first", cents: 6200 }]);
});
test("personal advances compensate one another and support partial settlement", () => {
  const entries: Movement[] = [entry("first", "second", 3500), entry("second", "first", 1200)];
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

test("individual payment applies to the selected expense, not the oldest", () => {
  const a = entry("first", "joint", 6000), b = entry("first", "joint", 2000);
  const payment: Payment = { ...entry("joint", "first", 700, "transfer"), expenseId: b.id };
  const full: Payment = { ...entry("joint", "first", 1300, "transfer"), expenseId: b.id };
  let result = reconcile([a, b, payment]);
  assert.equal(result.valid, true);
  assert.equal(result.expenses.get(a.id)?.remaining, 6000);
  assert.equal(result.expenses.get(b.id)?.remaining, 1300);
  assert.equal(expenseStatus(b, result.expenses.get(b.id)!), "Parcial");
  result = reconcile([a, b, payment, full]);
  assert.equal(expenseStatus(b, result.expenses.get(b.id)!), "Liquidado");
  assert.equal(result.expenses.get(a.id)?.remaining, 6000);
  assert.deepEqual(suggestedTransfers([a,b,payment,full]), [{from:"joint",to:"first",cents:6000}]);
});
test("individual payments reject overpayment, reversed direction, missing target and linked deletion", () => {
  const a = entry("first", "second", 1500);
  const p: Payment = { ...entry("second", "first", 1000, "transfer"), expenseId: a.id };
  const snapshot = { ...empty(), movements: [a,p], revision: uuid() };
  const save = (next: Movement) => applyMutation(snapshot, { revision: snapshot.revision, op:"save", entry: next }, uuid());
  assert.equal(save({ ...p, id: uuid(), cents: 501 }), null);
  assert.equal(save({ ...p, id: uuid(), from:"joint" }), null);
  assert.equal(save({ ...p, id: uuid(), expenseId:uuid() }), null);
  assert.equal(save({ ...a, cents:999 }), null);
  assert.equal(applyMutation(snapshot, { revision: snapshot.revision, op:"delete", id:a.id }, uuid()), null);
  const restored = applyMutation(snapshot, {revision:snapshot.revision,op:"delete",id:p.id},uuid())!;
  assert.equal(reconcile(restored.movements).expenses.get(a.id)?.remaining,1500);
});
test("unlinked global reimbursement uses oldest matching debts and allows partial payment", () => {
  const a=entry("first","joint",6000), b=entry("first","joint",2000);
  const p=entry("joint","first",6500,"transfer");
  const result=reconcile([a,b,p]);
  assert.equal(result.expenses.get(a.id)?.remaining,0);
  assert.equal(result.expenses.get(b.id)?.remaining,1500);
  assert.deepEqual(result.expenses.get(b.id)?.allocations,[{movementId:p.id,cents:500,source:"global"}]);
});
test("global payment through a third account reduces both original expenses", () => {
  const a=entry("first","joint",6000), b=entry("second","first",2500);
  const first=entry("joint","second",1200,"transfer");
  const result=reconcile([a,b,first]);
  assert.equal(result.expenses.get(a.id)?.remaining,4800);
  assert.equal(result.expenses.get(b.id)?.remaining,1300);
  const remaining=suggestedTransfers([a,b,first]).map(t=>entry(t.from,t.to,t.cents,"transfer"));
  const final=reconcile([a,b,first,...remaining]);
  assert.equal(final.valid,true);
  assert.ok([...final.expenses.values()].every(s=>s.remaining===0));
});
test("reciprocal expenses remain individually selectable until explicitly compensated or a final global payment", () => {
  const a=entry("first","second",1000), b=entry("second","first",1000);
  let result=reconcile([a,b]);
  assert.equal(result.expenses.get(a.id)?.remaining,1000);
  const offset: Movement={id:uuid(),kind:"offset",date:a.date,concept:"Compensación"};
  const snapshot={...empty(),movements:[a,b]};
  const next=applyMutation(snapshot,{revision:null,op:"save",entry:offset},uuid())!;
  assert.equal(next.movements.length,3);
  assert.deepEqual(balances(next.movements),{first:0,second:0,joint:0});
  result=reconcile(next.movements);
  assert.equal(expenseStatus(a,result.expenses.get(a.id)!),"Compensado");
  assert.equal(result.expenses.get(b.id)?.remaining,0);
  const later=entry("first","second",900);
  assert.equal(reconcile([...next.movements,later]).expenses.get(later.id)?.remaining,900);
  // A transfer that settles the global residual closes the reciprocal cycle.
  const c=entry("first","second",300);
  const paid=entry("second","first",300,"transfer");
  assert.ok([...reconcile([a,b,c,paid]).expenses.values()].every(s=>s.remaining===0));
});
test("an earlier real advance can be matched against a later-entered expense", () => {
  const p=entry("joint","first",1500,"transfer"), a=entry("first","joint",2000);
  const result=reconcile([p,a]);
  assert.equal(result.expenses.get(a.id)?.remaining,500);
  assert.deepEqual(result.expenses.get(a.id)?.allocations,[{movementId:p.id,cents:1500,source:"global"}]);
});
test("settling a random three-account ledger globally leaves no open expenses", () => {
  let seed=1234;
  const rand=(n:number)=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n;};
  const accounts: Account[]=["first","second","joint"];
  for(let i=0;i<100;i++){
    const ledger: Movement[]=[];
    for(let j=0;j<20;j++){
      const from=accounts[rand(3)], to=accounts.filter(a=>a!==from)[rand(2)];
      ledger.push(entry(from,to,rand(10000)+1));
    }
    const suggestions=suggestedTransfers(ledger);
    for(const t of suggestions) ledger.push(entry(t.from,t.to,t.cents,"transfer"));
    if(!suggestions.length) ledger.push({id:uuid(),kind:"offset",date:"2027-01-01",concept:"Compensación"});
    assert.deepEqual(balances(ledger),{first:0,second:0,joint:0});
    const result=reconcile(ledger);
    assert.ok(result.valid);
    assert.ok([...result.expenses.values()].every(s=>s.remaining===0));
  }
});

test("returning a personal expense paid from the joint account is a normal linked reimbursement", () => {
  const purchase=entry("joint","second",3000);
  const payment: Payment={...entry("second","joint",3000,"transfer"),expenseId:purchase.id};
  assert.deepEqual(balances([purchase,payment]),{first:0,second:0,joint:0});
  assert.equal(reconcile([purchase,payment]).expenses.get(purchase.id)?.remaining,0);
});

test("by agreement, a joint deposit can be credited as a personal creditor's contribution", () => {
  const expense=entry("first","second",3000);
  const payment: Payment={...entry("second","joint",1200,"transfer"),expenseId:expense.id,creditedTo:"first"};
  assert.deepEqual(validateEntry(payment),payment);
  assert.deepEqual(balances([expense,payment]),{first:1800,second:-1800,joint:0});
  const first=reconcile([expense,payment]);
  assert.equal(first.valid,true);
  assert.equal(first.expenses.get(expense.id)?.remaining,1800);
  const direct: Payment={...entry("second","first",1800,"transfer"),expenseId:expense.id};
  assert.deepEqual(balances([expense,payment,direct]),{first:0,second:0,joint:0});
  assert.equal(reconcile([expense,payment,direct]).expenses.get(expense.id)?.remaining,0);
  const snapshot={...empty(),movements:[expense,payment],revision:uuid()};
  const restored=applyMutation(snapshot,{revision:snapshot.revision,op:"delete",id:payment.id},uuid())!;
  assert.equal(reconcile(restored.movements).expenses.get(expense.id)?.remaining,3000);
  assert.equal(applyMutation(snapshot,{revision:snapshot.revision,op:"save",entry:{...payment,cents:3001}},uuid()),null);
  for (const bad of [{...payment,expenseId:undefined},{...payment,to:"first"},{...payment,creditedTo:"second"},{...expense,creditedTo:"second"},{...payment,from:"joint"}]) assert.equal(validateEntry(bad),null);
  assert.equal(reconcile([expense,{...payment,creditedTo:undefined}]).valid,false);
});

test("an ordinary deposit in the joint account does not silently waive personal debt", () => {
  const expense=entry("first","second",3000);
  const deposit=entry("second","joint",3000,"transfer");
  assert.deepEqual(balances([expense,deposit]),{first:3000,second:0,joint:-3000});
  assert.equal(reconcile([expense,deposit]).expenses.get(expense.id)?.remaining,3000);
  assert.deepEqual(suggestedTransfers([expense,deposit]),[{from:"joint",to:"first",cents:3000}]);
});


test("twenty euros deposited as extra shared money settles ten, not twenty", () => {
  const debt=entry("first","second",2000);
  const extra: Payment={...entry("second","joint",2000,"transfer"),expenseId:debt.id,creditedTo:"first",jointMode:"shared-extra"};
  assert.deepEqual(validateEntry(extra),extra);
  assert.equal(accountingCents(extra),1000);
  assert.deepEqual(balances([debt,extra]),{first:1000,second:-1000,joint:0});
  assert.equal(reconcile([debt,extra]).expenses.get(debt.id)?.remaining,1000);
  const second: Payment={...extra,id:uuid()};
  assert.equal(reconcile([debt,extra,second]).expenses.get(debt.id)?.remaining,0);
  assert.deepEqual(balances([debt,extra,second]),{first:0,second:0,joint:0});
  const full:Payment={...extra,cents:4000};
  assert.equal(reconcile([debt,full]).expenses.get(debt.id)?.remaining,0);
  assert.equal(reconcile([debt,{...full,cents:4002}]).valid,false);
  const odd:Payment={...extra,cents:2001};
  assert.equal(accountingCents(odd),1000);
  assert.equal(validateEntry({...extra,cents:1}),null);
});

test("50 plus 50 becomes 70 plus 30 and settles the full 20 without changing the total", () => {
  const debt=entry("first","second",2000);
  const plan=contributionPlan(5000,2000)!;
  assert.deepEqual(plan,{debtorCents:7000,creditorCents:3000,totalCents:10000});
  const payment:Payment={...entry("second","joint",plan.debtorCents,"transfer"),expenseId:debt.id,creditedTo:"first",jointMode:"adjusted-contributions",contributionBaseCents:5000};
  assert.deepEqual(validateEntry(payment),payment);
  assert.equal(accountingCents(payment),2000);
  assert.deepEqual(balances([debt,payment]),{first:0,second:0,joint:0});
  assert.deepEqual(reconcile([debt,payment]).expenses.get(debt.id),{remaining:0,allocations:[{movementId:payment.id,cents:2000,source:"individual"}]});
  const snapshot={...empty(),movements:[debt,payment],revision:uuid()};
  const edit=applyMutation(snapshot,{revision:snapshot.revision,op:"save",entry:{...payment,cents:6000}},uuid())!;
  assert.equal(reconcile(edit.movements).expenses.get(debt.id)?.remaining,1000);
  const deleted=applyMutation(edit,{revision:edit.revision,op:"delete",id:payment.id},uuid())!;
  assert.equal(reconcile(deleted.movements).expenses.get(debt.id)?.remaining,2000);
  assert.equal(applyMutation(snapshot,{revision:snapshot.revision,op:"save",entry:{...payment,cents:7100}},uuid()),null);
  assert.deepEqual(contributionPlan(2000,2000),{debtorCents:4000,creditorCents:0,totalCents:4000});
  assert.equal(contributionPlan(1000,2000),null);
  assert.equal(contributionPlan(100000000,1),null);
});

test("joint settlement metadata must describe valid actual deposits and a personal creditor", () => {
  const debt=entry("first","second",2000);
  const adjusted:Payment={...entry("second","joint",7000,"transfer"),expenseId:debt.id,creditedTo:"first",jointMode:"adjusted-contributions",contributionBaseCents:5000};
  for (const patch of [{contributionBaseCents:undefined},{contributionBaseCents:0},{contributionBaseCents:1000},{contributionBaseCents:7000},{contributionBaseCents:5000.5},{creditedTo:undefined},{creditedTo:"second"},{from:"joint"},{to:"first"},{jointMode:"other"},{jointMode:undefined},{jointMode:"shared-extra"}]) assert.equal(validateEntry({...adjusted,...patch}),null);
  assert.equal(validateEntry({...debt,jointMode:"shared-extra"}),null);
  const legacy:Payment={...entry("second","joint",2000,"transfer"),expenseId:debt.id,creditedTo:"first"};
  const snapshot={...empty(),movements:[debt]};
  assert.equal(applyMutation(snapshot,{revision:null,op:"save",entry:legacy},uuid()),null);
  assert.equal(reconcile([debt,legacy]).expenses.get(debt.id)?.remaining,0);
});

test("global personal settlement through joint contributions uses the effective credit", () => {
  const first=entry("first","second",2500), second=entry("second","first",500);
  const deposit:Payment={...entry("second","joint",4000,"transfer"),creditedTo:"first",jointMode:"shared-extra"};
  const ledger={...empty(),movements:[first,second]};
  const next=applyMutation(ledger,{revision:null,op:"save",entry:deposit},uuid())!;
  assert.deepEqual(balances(next.movements),{first:0,second:0,joint:0});
  assert.ok([...reconcile(next.movements).expenses.values()].every(s=>s.remaining===0));
  assert.equal(applyMutation(ledger,{revision:null,op:"save",entry:{...deposit,cents:4002}},uuid()),null);
  const adjustment:Payment={...deposit,cents:7000,jointMode:"adjusted-contributions",contributionBaseCents:5000};
  const adjusted=applyMutation(ledger,{revision:null,op:"save",entry:adjustment},uuid())!;
  assert.deepEqual(balances(adjusted.movements),{first:0,second:0,joint:0});
});

test("one joint payment option settles half the difference between actual deposits", () => {
  const debt=entry("first","second",2000);
  const payment:Payment={...entry("second","joint",7000,"transfer"),expenseId:debt.id,creditedTo:"first",jointMode:"joint-contributions",counterpartyCents:3000};
  assert.deepEqual(validateEntry(payment),payment);
  assert.deepEqual(paymentDeposits(payment),{debtorCents:7000,creditorCents:3000,totalCents:10000,settledCents:2000});
  assert.equal(reconcile([debt,payment]).expenses.get(debt.id)?.remaining,0);
  assert.deepEqual(balances([debt,payment]),{first:0,second:0,joint:0});
  const oneSided:Payment={...payment,cents:2000,counterpartyCents:0};
  assert.deepEqual(validateEntry(oneSided),oneSided);
  assert.equal(reconcile([debt,oneSided]).expenses.get(debt.id)?.remaining,1000);
  assert.equal(accountingCents({...payment,cents:7001}),2000);
  assert.equal(reconcile([debt,{...payment,cents:7002}]).valid,false);
  assert.equal(parseCents("0,00",true),0);
  assert.equal(parseCents("",true),null);
  assert.equal(parseCents("0,00"),null);
  assert.equal(jointDeposits(0,0)?.settledCents,0);
  for(const counterpartyCents of [undefined,-1,7000,7001,6999,1.5,100000001]) assert.equal(validateEntry({...payment,counterpartyCents}),null);
  for(const patch of [{jointMode:undefined},{jointMode:"shared-extra"},{contributionBaseCents:5000},{to:"first"},{creditedTo:undefined}]) assert.equal(validateEntry({...payment,...patch}),null);
  assert.equal(validateEntry({...debt,counterpartyCents:0}),null);
});
test("editing historical joint payments in the unified format preserves actual deposits and credit", () => {
  const debt=entry("first","second",2000);
  const base={...entry("second","joint",7000,"transfer"),expenseId:debt.id,creditedTo:"first" as const};
  const old:Payment[]=[{...base,jointMode:"adjusted-contributions",contributionBaseCents:5000},{...base,cents:2001,jointMode:"shared-extra"}];
  for(const previous of old) {
    const plan=paymentDeposits(previous)!;
    assert.equal(plan.settledCents,accountingCents(previous));
    const replacement:Payment={...base,cents:plan.debtorCents,jointMode:"joint-contributions",counterpartyCents:plan.creditorCents};
    const initial={...empty(),revision:uuid(),movements:[debt,previous]};
    const updated=applyMutation(initial,{revision:initial.revision,op:"save",entry:replacement},uuid())!;
    assert.deepEqual(balances(updated.movements),balances(initial.movements));
    assert.deepEqual(reconcile(updated.movements).expenses,reconcile(initial.movements).expenses);
  }
});
test("unified joint deposits support global liquidation but cannot exceed the net debt", () => {
  const first=entry("first","second",2500),second=entry("second","first",500);
  const payment:Payment={...entry("second","joint",7000,"transfer"),creditedTo:"first",jointMode:"joint-contributions",counterpartyCents:3000};
  const snapshot={...empty(),movements:[first,second]};
  const next=applyMutation(snapshot,{revision:null,op:"save",entry:payment},uuid())!;
  assert.deepEqual(balances(next.movements),{first:0,second:0,joint:0});
  assert.ok([...reconcile(next.movements).expenses.values()].every(s=>s.remaining===0));
  assert.equal(applyMutation(snapshot,{revision:null,op:"save",entry:{...payment,cents:7002}},uuid()),null);
});

test("joint contribution planner splits the total and offsets the desired debt automatically", () => {
  assert.deepEqual(planJointSettlement(30000,15000),{debtorCents:30000,creditorCents:0,totalCents:30000,settledCents:15000});
  assert.deepEqual(planJointSettlement(40000,15000),{debtorCents:35000,creditorCents:5000,totalCents:40000,settledCents:15000});
  assert.deepEqual(planJointSettlement(20000,15000),{debtorCents:20000,creditorCents:0,totalCents:20000,settledCents:10000});
  assert.deepEqual(planJointSettlement(10000,2000),{debtorCents:7000,creditorCents:3000,totalCents:10000,settledCents:2000});
  assert.deepEqual(planJointSettlement(10000,500),{debtorCents:5500,creditorCents:4500,totalCents:10000,settledCents:500});
  assert.deepEqual(planJointSettlement(2000,2000),{debtorCents:2000,creditorCents:0,totalCents:2000,settledCents:1000});
  assert.deepEqual(planJointSettlement(4000,2000),{debtorCents:4000,creditorCents:0,totalCents:4000,settledCents:2000});
  assert.deepEqual(planJointSettlement(10001,2000),{debtorCents:7001,creditorCents:3000,totalCents:10001,settledCents:2000});
  assert.deepEqual(planJointSettlement(2001,2000),{debtorCents:2001,creditorCents:0,totalCents:2001,settledCents:1000});
  assert.deepEqual(planJointSettlement(199999998,1),{debtorCents:100000000,creditorCents:99999998,totalCents:199999998,settledCents:1});
  assert.equal(planJointSettlement(200000000,1),null);
  for(const [total,desired] of [[0,100],[100,0],[1.5,100],[-100,100],[100,0.5],[200000001,1]]) assert.equal(planJointSettlement(total,desired),null);
  assert.equal(parseCents("1999999,98",false,200000000),199999998);
  assert.equal(parseCents("1999999,98"),null);
});
test("automatically calculated deposits round-trip previous actual deposits, including odd cents", () => {
  for(const [debtor,creditor] of [[7000,3000],[2000,0],[7001,3000],[2001,0],[100000000,99999998]]) {
    const actual=jointDeposits(debtor,creditor)!;
    assert.deepEqual(planJointSettlement(actual.totalCents,actual.settledCents),actual);
  }
});

test("joint-account advances count toward contributions: a 40 reimbursement requires only 40 of new cash", () => {
  for (const [total, other, creditor, credit] of [[4000,4000,0,4000],[10000,7000,3000,4000],[2000,2000,0,2000],[4001,4001,0,4000],[1,1,0,1]]) {
    assert.deepEqual(planJointReimbursement(total,4000),{debtorCents:other,creditorCents:creditor,totalCents:total,settledCents:credit});
  }
  assert.equal(planJointReimbursement(0,4000),null);
  assert.equal(planJointReimbursement(100000000,100000001),null);
  assert.equal(planJointReimbursement(200000000,4000),null);
  const expense=entry("first","joint",4000);
  const payment:Payment={...entry("joint","first",2000,"transfer"),expenseId:expense.id,jointMode:"joint-reimbursement",jointTotalCents:2000};
  assert.deepEqual(validateEntry(payment),payment);
  assert.deepEqual(paymentDeposits(payment),planJointReimbursement(2000,4000));
  assert.deepEqual(contributionParties(payment),{debtor:"second",creditor:"first"});
  assert.equal(accountingCents(payment),2000);
  assert.deepEqual(balances([expense,payment]),{first:2000,second:0,joint:-2000});
  assert.equal(reconcile([expense,payment]).expenses.get(expense.id)?.remaining,2000);
  const snapshot={...empty(),movements:[expense,payment],revision:uuid()};
  const full={...payment,cents:4000,jointTotalCents:10000};
  const settled=applyMutation(snapshot,{revision:snapshot.revision,op:"save",entry:full},uuid())!;
  assert.deepEqual(balances(settled.movements),{first:0,second:0,joint:0});
  assert.equal(reconcile(settled.movements).expenses.get(expense.id)?.remaining,0);
  const restored=applyMutation(settled,{revision:settled.revision,op:"delete",id:payment.id},uuid())!;
  assert.equal(reconcile(restored.movements).expenses.get(expense.id)?.remaining,4000);
  assert.equal(applyMutation(snapshot,{revision:snapshot.revision,op:"save",entry:{...full,cents:4001}},uuid()),null);
  for(const patch of [{jointTotalCents:undefined},{jointTotalCents:1999},{jointTotalCents:2000.5},{from:"second"},{to:"joint"},{creditedTo:"first"},{counterpartyCents:0},{contributionBaseCents:0},{jointMode:undefined}])
    assert.equal(validateEntry({...payment,...patch}),null);
  assert.equal(validateEntry({...expense,jointTotalCents:2000}),null);
});

test("global joint contribution adjustment settles only the joint debt, not the personal balance", () => {
  const personal=entry("first","second",13000), shared=entry("first","joint",4000);
  const snapshot={...empty(),movements:[personal,shared]};
  const payment:Payment={...entry("joint","first",4000,"transfer"),jointMode:"joint-reimbursement",jointTotalCents:10000};
  const saved=applyMutation(snapshot,{revision:null,op:"save",entry:payment},uuid())!;
  assert.deepEqual(suggestedTransfers(saved.movements),[{from:"second",to:"first",cents:13000}]);
  assert.equal(reconcile(saved.movements).expenses.get(shared.id)?.remaining,0);
  assert.equal(reconcile(saved.movements).expenses.get(personal.id)?.remaining,13000);
  assert.equal(applyMutation(snapshot,{revision:null,op:"save",entry:{...payment,cents:4001}},uuid()),null);
  assert.equal(applyMutation(saved,{revision:saved.revision,op:"save",entry:{...payment,id:uuid()}},uuid()),null);
  assert.equal(applyMutation(saved,{revision:saved.revision,op:"save",entry:{...payment,cents:4001}},uuid()),null);
  const final=applyMutation(saved,{revision:saved.revision,op:"save",entry:{...entry("second","joint",26000,"transfer"),creditedTo:"first",jointMode:"joint-contributions",counterpartyCents:0}},uuid())!;
  assert.deepEqual(balances(final.movements),{first:0,second:0,joint:0});
  assert.ok([...reconcile(final.movements).expenses.values()].every(s=>s.remaining===0));
  // Reverse the creditor: actual contributions also reverse.
  const reverse:Payment={...payment,to:"second"};
  assert.deepEqual(contributionParties(reverse),{debtor:"first",creditor:"second"});
});

test("global contribution preview uses each underlying debt and preserves direct joint deposits", () => {
  const transfers=suggestedTransfers([entry("first","second",17000),entry("joint","second",5000)]);
  assert.deepEqual(transfers,[{from:"second",to:"first",cents:17000},{from:"second",to:"joint",cents:5000}]);
  assert.deepEqual(transfers.map(contributionProposal),[
    {payer:"second",totalCents:34000,settledCents:17000,target:17000,method:"joint-contributions"},
    {payer:"second",totalCents:5000,settledCents:5000,target:5000,method:"direct"}
  ]);
  assert.deepEqual(contributionProposal({from:"joint",to:"first",cents:4000}),
    {payer:"second",totalCents:4000,settledCents:4000,target:4000,method:"joint-reimbursement"});
  assert.deepEqual(contributionProposal({from:"joint",to:"second",cents:4000}),
    {payer:"first",totalCents:4000,settledCents:4000,target:4000,method:"joint-reimbursement"});
  assert.equal(contributionProposal({from:"first",to:"second",cents:100000000})?.settledCents,50000000);
});

test("global contributions group the actual deposits while preserving each underlying debt", () => {
  const debt=entry("first","second",13000), advance=entry("first","joint",4000);
  const moves=[debt,advance], transfers=suggestedTransfers(moves);
  assert.equal(globalContributionDefault(transfers),30000);
  const plan=planGlobalContributions(transfers,30000)!;
  assert.deepEqual(plan.deposits,{first:0,second:30000});
  assert.equal(plan.settledCents,17000);
  assert.equal(plan.remainingCents,0);
  const larger=planGlobalContributions(transfers,40000)!;
  assert.deepEqual(larger.deposits,{first:5000,second:35000});
  const smaller=planGlobalContributions(transfers,20000)!;
  assert.deepEqual(smaller.deposits,{first:0,second:20000});
  assert.equal(smaller.settledCents,12000);
  assert.equal(smaller.remainingCents,5000);
  const snapshot={...empty(),movements:moves};
  const mutation={revision:null,op:"global-settlement" as const,mode:"contributions" as const,date:debt.date,ids:[uuid(),uuid()],totalCents:40000};
  assert.deepEqual(validateMutation(mutation),mutation);
  const settled=applyMutation(snapshot,mutation,uuid())!;
  assert.deepEqual(balances(settled.movements),{first:0,second:0,joint:0});
  assert.ok([...reconcile(settled.movements).expenses.values()].every(s=>s.remaining===0));
  const history=settled.movements.slice(2) as Payment[];
  assert.equal(history.length,2);
  assert.equal(history.reduce((sum,p)=>sum+(paymentDeposits(p)?.totalCents??0),0),40000);
  assert.equal(applyMutation(settled,mutation,uuid()),null);
  assert.equal(applyMutation({...snapshot,movements:[...moves,{...debt,id:mutation.ids[0]}]},mutation,uuid()),null);
  for(const patch of [{date:"2027-02-29"},{totalCents:0},{totalCents:30.5},{ids:[mutation.ids[0],mutation.ids[0]]}]) assert.equal(validateMutation({...mutation,...patch}),null);
});
test("170 owed personally and 50 owed to joint are both visible and can be registered atomically", () => {
  const moves=[entry("first","second",17000),entry("joint","second",5000)];
  const debts=suggestedTransfers(moves), snapshot={...empty(),movements:moves};
  assert.equal(globalContributionDefault(debts),39000);
  const plan=planGlobalContributions(debts,39000)!;
  assert.deepEqual(plan.deposits,{first:0,second:39000});
  assert.equal(plan.settledCents,22000);
  const partial=planGlobalContributions(debts,10000)!;
  assert.equal(partial.settledCents,7500);
  assert.equal(partial.remainingCents,14500);
  const base={revision:null,op:"global-settlement" as const,date:"2027-01-02",ids:[uuid(),uuid()]};
  const adjusted=applyMutation(snapshot,{...base,mode:"contributions",totalCents:39000},uuid())!;
  assert.deepEqual(balances(adjusted.movements),{first:0,second:0,joint:0});
  assert.equal(reconcile(adjusted.movements).expenses.get(moves[1].id)?.remaining,0);
  const direct={...base,mode:"direct" as const,transfers:[{...debts[0],cents:10000},debts[1]]};
  assert.deepEqual(validateMutation(direct),direct);
  const result=applyMutation(snapshot,direct,uuid())!;
  assert.deepEqual(balances(result.movements),{first:7000,second:-7000,joint:0});
  assert.equal(applyMutation(snapshot,{...direct,transfers:[debts[0],{...debts[1],cents:5001}]},uuid()),null);
  assert.equal(snapshot.movements.length,2);
  assert.equal(validateMutation({...direct,transfers:[debts[0],debts[0]]}),null);
});

test("global payment methods can be chosen independently, without redirecting the personal debt", () => {
  const personal=entry("first","second",13000), joint=entry("first","joint",4000);
  const snapshot={...empty(),movements:[personal,joint]};
  const debts=suggestedTransfers(snapshot.movements);
  const base={revision:null,op:"global-settlement" as const,mode:"individual" as const,date:personal.date,ids:[uuid(),uuid()]};
  const direct={...debts[0],method:"direct" as const};
  const adjusted={...debts[1],method:"contributions" as const};
  assert.deepEqual(planGlobalPayment(debts[1],adjusted)?.deposits,{first:0,second:4000});
  const mutation={...base,choices:[direct,adjusted]};
  assert.deepEqual(validateMutation(mutation),mutation);
  const saved=applyMutation(snapshot,mutation,uuid())!;
  assert.deepEqual(balances(saved.movements),{first:0,second:0,joint:0});
  assert.deepEqual(saved.movements.slice(2).map(m=>m.kind==="transfer"?[m.from,m.to,m.cents,m.jointMode]:null),[
    ["second","first",13000,undefined],["joint","first",4000,"joint-reimbursement"]
  ]);
  assert.ok([...reconcile(saved.movements).expenses.values()].every(s=>s.remaining===0));
  const onlyJoint=applyMutation(snapshot,{...base,choices:[{...adjusted,cents:2000}]},uuid())!;
  assert.deepEqual(balances(onlyJoint.movements),{first:15000,second:-13000,joint:-2000});
  const more=planGlobalPayment(debts[1],{...adjusted,cents:10000})!;
  assert.deepEqual(more.deposits,{first:3000,second:7000});
  assert.equal(more.settledCents,4000);
  const onlyPersonal=applyMutation(snapshot,{...base,choices:[{...direct,method:"contributions",cents:10000}]},uuid())!;
  assert.deepEqual(balances(onlyPersonal.movements),{first:12000,second:-8000,joint:-4000});
  assert.equal(applyMutation(snapshot,{...base,choices:[{...direct,cents:13001},adjusted]},uuid()),null);
  assert.equal(applyMutation(snapshot,{...base,choices:[adjusted,adjusted]},uuid()),null);
  assert.equal(validateMutation({...base,choices:[adjusted,adjusted]}),null);
  assert.equal(validateMutation({...base,choices:[{...adjusted,cents:0}]}),null);
  assert.equal(snapshot.movements.length,2);
});

test("minimum settlement combines personal and joint balances into one actual bank deposit", () => {
  for (const [personal,joint,total] of [[13000,4000,30000],[17000,5000,39000]] as const) {
    const moves=[entry("first","second",personal),entry(joint===4000?"first":"joint",joint===4000?"joint":"second",joint)];
    const snapshot={...empty(),movements:moves};
    const debts=suggestedTransfers(moves), proposal=minimumSettlementProposal(debts)!;
    assert.equal(proposal.totalCents,total);
    const plan=planMinimumSettlement(debts,total)!;
    assert.deepEqual(plan.deposits,{first:0,second:total});
    assert.equal(plan.remainingCents,0);
    const mutation={revision:null,op:"global-settlement" as const,mode:"minimum" as const,totalCents:total,ids:[uuid(),uuid()],date:"2027-01-02"};
    assert.deepEqual(validateMutation(mutation),mutation);
    const saved=applyMutation(snapshot,mutation,uuid())!;
    assert.deepEqual(balances(saved.movements),{first:0,second:0,joint:0});
    assert.ok([...reconcile(saved.movements).expenses.values()].every(s=>s.remaining===0));
    const bigger=planMinimumSettlement(debts,total+10000)!;
    assert.deepEqual(bigger.deposits,{first:5000,second:total+5000});
    const smaller=planMinimumSettlement(debts,total-2000)!;
    assert.equal(smaller.remainingCents,1000);
  }
  assert.equal(minimumSettlementProposal([{from:"first",to:"second",cents:10000}]),null);
  assert.equal(minimumSettlementProposal([{from:"first",to:"joint",cents:10000},{from:"second",to:"joint",cents:5000}]),null);
});
test("matching joint advances settle without moving money; only the difference is deposited", () => {
  for (const [a,b] of [[4000,3000],[3000,4000],[4000,4000]] as const) {
    const moves=[entry("first","joint",a),entry("second","joint",b)];
    const snapshot={...empty(),movements:moves}, debts=suggestedTransfers(moves);
    const min=minimumSettlementProposal(debts)!;
    assert.equal(min.offsetCents,Math.min(a,b));
    assert.equal(min.totalCents,Math.abs(a-b));
    const plan=planMinimumSettlement(debts,min.totalCents)!;
    assert.deepEqual(plan.deposits,{first:Math.max(0,b-a),second:Math.max(0,a-b)});
    assert.equal(plan.remainingCents,0);
    const mutation={revision:null,op:"global-settlement" as const,mode:"minimum" as const,totalCents:min.totalCents,ids:[uuid(),uuid()],date:"2027-01-02"};
    const saved=applyMutation(snapshot,mutation,uuid())!;
    assert.deepEqual(balances(saved.movements),{first:0,second:0,joint:0});
    assert.ok([...reconcile(saved.movements).expenses.values()].every(e=>e.remaining===0));
    const offset=saved.movements[2];
    assert.equal(offset.kind,"offset");
    assert.equal(offset.kind==="offset"?offset.jointCreditCents:0,Math.min(a,b));
    assert.equal(saved.movements.length,a===b?3:4);
    assert.deepEqual(validateEntry(offset),offset);
    assert.equal(applyMutation(saved,mutation,uuid()),null);
    assert.equal(applyMutation(snapshot,{revision:null,op:"save",entry:{...offset,jointCreditCents:Math.min(a,b)+1}},uuid()),null);
  }
});
test("minimum settlement offsets indirect joint advances against actual outstanding debt paths", () => {
  const snapshot={...empty(),movements:[entry("first","joint",9000),entry("second","first",3000),entry("second","joint",2000)]};
  const debts=suggestedTransfers(snapshot.movements);
  assert.deepEqual(debts,[{from:"joint",to:"first",cents:6000},{from:"joint",to:"second",cents:5000}]);
  const m={revision:null,op:"global-settlement" as const,mode:"minimum" as const,totalCents:1000,ids:[uuid(),uuid()],date:"2027-01-02"};
  const result=applyMutation(snapshot,m,uuid())!;
  assert.deepEqual(balances(result.movements),{first:0,second:0,joint:0});
  assert.ok([...reconcile(result.movements).expenses.values()].every(e=>e.remaining===0));
  const partial=applyMutation(snapshot,{...m,totalCents:0},uuid())!;
  assert.deepEqual(balances(partial.movements),{first:1000,second:0,joint:-1000});
});
