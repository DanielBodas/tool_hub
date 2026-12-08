import test from "node:test";
import assert from "node:assert/strict";
import { activity, estimate, quickUnitPrice, unitCost, units, validInventory } from "../src/modules/baby-inventory/model.ts";

const a = { id:"offer", productId:"item", shop:"Tienda", url:"", date:"2026-12-08", until:"2026-12-15", packs:2, unitsPerPack:45, freeUnits:10, price:1800, shipping:200, gift:"Toallitas", terms:"", regular:false, bought:false };
const normal = { ...a, id:"normal", regular:true, date:"2026-12-01", packs:1, unitsPerPack:40, freeUnits:0, price:1000, shipping:0 };
const products = [{ id:"item", category:"Pañales", name:"Marca", size:"3", stock:20, minimum:10 }];
const workspace = { products, offers:[a, normal], revision:null };

test("count paid and matching free units plus shipment, but never deduct unrelated gifts", () => {
  assert.equal(units(a),100);
  assert.equal(unitCost(a),20);
  assert.equal(unitCost({...a,gift:"Cupón de 50 €"}),20);
});
test("compare only exact variants with recent observed regular prices; handle duplicates", () => {
  const values = [normal, {...normal,id:"duplicate"}, {...normal,id:"old",date:"2025-01-01"}, {...normal,id:"other",productId:"other"}, {...normal,id:"future",date:"2026-12-09"}, {...normal,id:"cheap",regular:false,price:200}];
  const result = estimate(a, values);
  assert.equal(result.count,1);
  assert.equal(result.median,25);
  assert.ok(Math.abs(result.change + 20) < 0.0001);
  assert.equal(estimate(a, [a]),null);
  assert.equal(estimate(a, [{...normal,regular:false}]).regular,false);
});
test("unknown end date is not a verified active sale", () => {
  assert.equal(activity(a, "2026-12-15"), "Vigente");
  assert.equal(activity(a, "2026-12-16"), "Caducada");
  assert.equal(activity(a, "2026-12-07"), "Futura");
  assert.equal(activity({...a,until:""}, "2026-12-09"), "Sin fecha fin");
});
test("validate dates, numbers, links and product references before persisting", () => {
  assert.equal(validInventory(workspace),true);
  for (const changes of [{url:"javascript:alert(1)"}, {until:"2026-01-01"}, {date:"2026-02-31"}, {unitsPerPack:0}, {price:1.5}, {shipping:-4}, {productId:"unlisted"}]) {
    assert.equal(validInventory({...workspace, offers:[{...a,...changes}]}),false);
  }
  assert.equal(validInventory({...workspace,products:[{...products[0],stock:-1}]}),false);
});

test("quick price accepts decimal commas and uses total including shipment and same-product freebies", () => {
  assert.deepEqual(quickUnitPrice("18,00", "90", "2", "10"), {amounts:{packs:1,unitsPerPack:90,freeUnits:10,price:1800,shipping:200},totalCents:2000,totalUnits:100,centsPerUnit:20});
  assert.equal(quickUnitPrice("0", "100").centsPerUnit,0);
  for (const [price, quantity] of [["", "2"], ["10", "0"], ["1,234", "10"], ["-5", "10"], ["6", "3,4"], ["1e9", "2"]]) {
    assert.equal(quickUnitPrice(price, quantity),null);
  }
  assert.equal(quickUnitPrice("20", "90", "", "-10"),null);
});
