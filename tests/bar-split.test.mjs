import test from "node:test";
import assert from "node:assert/strict";
import { billData, calculate, emptyBill, parseCents, totalConsumption, validBillData } from "../src/modules/bar-split/model.ts";

const fixture = () => ({ ...emptyBill("Bar"), people: [{ id: "a", name: "Ana" }, { id: "b", name: "Bruno" }, { id: "c", name: "Clara" }] });
test("reparto exacto: rondas por persona y gastos compartidos", () => {
  const b = fixture();
  b.consumptions = [{ id: "d", name: "Cañas", cents: 250, quantity: 2, people: ["a", "b"], split: "each" },
    { id: "e", name: "Tapa", cents: 1000, quantity: 1, people: ["a", "b", "c"], split: "shared" }];
  assert.equal(totalConsumption(b.consumptions[0]), 1000);
  assert.deepEqual(calculate(b).people.map(p => p.consumed), [834, 833, 333]);
  assert.equal(calculate(b).total, 2000);
  assert.equal(calculate(b).remaining, 2000);
  assert.deepEqual(calculate(b).suggestions, []);
});
test("varios adelantos, Bizums y liquidación sin perder céntimos", () => {
  const b = fixture();
  b.consumptions = [{ id: "d", name: "Ronda", cents: 1000, quantity: 1, people: ["a","b","c"], split: "shared" }];
  b.payments = [{id:"p1",person:"a",cents:800},{id:"p2",person:"b",cents:200}];
  const result = calculate(b);
  assert.deepEqual(result.people.map(p => p.balance), [466,-133,-333]);
  assert.equal(result.remaining, 0);
  assert.deepEqual(result.suggestions, [{from:"c",to:"a",cents:333},{from:"b",to:"a",cents:133}]);
  b.transfers = result.suggestions.map((t, i) => ({...t,id:"t"+i}));
  assert.equal(calculate(b).settled, true);
  assert.equal(calculate(b).suggestions.length, 0);
  b.transfers.pop();
  assert.equal(calculate(b).settled, false);
  assert.deepEqual(calculate(b).suggestions, [{from:"b",to:"a",cents:133}]);
});
test("no recomienda Bizums si se debe al bar o hay exceso registrado", () => {
  const b = fixture();
  b.consumptions = [{ id:"d", name:"Agua", cents:100, quantity:1, people:["a"], split:"each" }];
  b.payments = [{ id:"p", person:"b", cents:99 }];
  assert.equal(calculate(b).remaining,1);
  assert.deepEqual(calculate(b).suggestions,[]);
  b.payments[0].cents = 101;
  assert.equal(calculate(b).remaining,-1);
  assert.deepEqual(calculate(b).suggestions,[]);
});
test("validación de importes y referencias; se rechazan duplicados", () => {
  assert.equal(parseCents("2,50"),250); assert.equal(parseCents("2.5"),250);
  for (const invalid of ["0","-1","1.999","NaN","1e3","1,2.3","10000.01"]) assert.equal(parseCents(invalid),null);
  const b=fixture();
  assert.equal(validBillData(b),true);
  b.consumptions = [{id:"x",name:"Agua",cents:100,quantity:1,people:["a","a"],split:"each"}];
  assert.equal(validBillData(b),false);
  b.consumptions[0].people = ["missing"];
  assert.equal(validBillData(b),false);
  b.consumptions[0].people = ["a"];
  assert.equal(validBillData(b),true);
  const cleaned = billData({...b, _id:"not-allowed", people:b.people.map(p=>({...p, bad:true}))});
  assert.equal("_id" in cleaned,false);
  assert.equal("bad" in cleaned.people[0],false);
});
test("la suma de saldos siempre concuerda y el plan liquida cada persona", () => {
  for (let n=2; n<=20; n++) {
    const b={...emptyBill("Bar"), people:Array.from({length:n},(_,i)=>({id:"p"+i,name:"P "+i}))};
    b.consumptions=[{id:"d",name:"Compartido",cents:1001,quantity:1,people:b.people.map(p=>p.id),split:"shared"}];
    b.payments=[{id:"p",person:"p0",cents:1001}];
    const result=calculate(b);
    assert.equal(result.people.reduce((sum,p)=>sum+p.balance,0),0);
    assert.ok(result.suggestions.length<=n-1);
    b.transfers=result.suggestions.map((t,i)=>({...t,id:"t"+i}));
    assert.ok(calculate(b).people.every(p=>p.balance===0));
  }
});
