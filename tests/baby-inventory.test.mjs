import test from "node:test";
import assert from "node:assert/strict";
import { activity, calculatorHistory, estimate, historyMedian, namedProduct, priceHistory, pricesByShop, purchaseHistory, quickUnitPrice, registerShop, removeOffer, removeProduct, shopOptions, stockStatus, undoPurchase, unitCost, units, validInventory } from "../src/modules/baby-inventory/model.ts";

import { rebaseStock, setStock } from "../src/modules/baby-inventory/stockBuffer.ts";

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

test("quick price accepts decimal commas and divides the total by all units", () => {
  assert.deepEqual(quickUnitPrice("20,00", "100"), {amounts:{packs:1,unitsPerPack:100,freeUnits:0,price:2000,shipping:0},totalCents:2000,totalUnits:100,centsPerUnit:20});
  assert.equal(quickUnitPrice("0", "100").centsPerUnit,0);
  for (const [price, quantity] of [["", "2"], ["10", "0"], ["1,234", "10"], ["-5", "10"], ["6", "3,4"], ["1e9", "2"]]) {
    assert.equal(quickUnitPrice(price, quantity),null);
  }
});


test("stock warning includes threshold and always reports zero", () => {
  assert.equal(stockStatus({stock: 6, minimum: 5}), null);
  assert.equal(stockStatus({stock: 5, minimum: 5}), "Reponer");
  assert.equal(stockStatus({stock: 0, minimum: 0}), "Sin stock");
});

test("purchase count must be positive, actual and compatible with existing bought offers", () => {
  for (const [changes, valid] of [
    [{bought:true}, true], [{bought:true,boughtUnits:80}, true],
    [{bought:true,boughtUnits:0}, false], [{bought:true,boughtUnits:1.5}, false],
    [{bought:false,boughtUnits:80}, false],
  ]) assert.equal(validInventory({...workspace, offers:[{...a,...changes}]}),valid);
  assert.equal(unitCost({...a,bought:true,boughtUnits:80}),20);
});


test("undo reverses the recorded stock exactly once and keeps the offer", () => {
  const withPurchase = {...workspace, products:[{...products[0],stock:100}], offers:[{...a,bought:true,boughtUnits:80}, normal]};
  const result = undoPurchase(withPurchase, a.id, 80);
  assert.equal(result.products[0].stock,20);
  assert.equal(result.offers[0].bought,false);
  assert.equal(result.offers[0].boughtUnits,undefined);
  assert.equal(result.offers[0].price,a.price);
  assert.equal(undoPurchase(result,a.id,80),null);
  assert.equal(undoPurchase(withPurchase,a.id,81),null);
  const low = {...withPurchase,products:[{...products[0],stock:5}]};
  assert.equal(undoPurchase(low,a.id,80),null);
  assert.equal(undoPurchase(low,a.id,5).products[0].stock,0);
  assert.equal(undoPurchase({...low,offers:[{...a,bought:true}]},a.id,0).products[0].stock,5);
});


test("remove hides a product with history and actually removes an unused product", () => {
  const hidden = removeProduct(workspace, "item");
  assert.equal(hidden.products[0].archived, true);
  assert.equal(hidden.products[0].stock, 0);
  assert.deepEqual(hidden.offers, workspace.offers);
  assert.equal(validInventory(hidden), true);
  assert.equal(removeProduct(hidden, "item"), null);
  const empty = removeProduct({...workspace, offers:[]}, "item");
  assert.deepEqual(empty.products, []);
  assert.equal(validInventory(empty), true);
});


test("deleting an offer preserves counted purchases and cleans up an unused archived product", () => {
  const purchased = {...workspace, offers:[{...a,bought:true,boughtUnits:15}, normal]};
  const result = removeOffer(purchased,a.id);
  assert.equal(result.products[0].stock,20);
  assert.deepEqual(result.offers,[normal]);
  assert.equal(removeOffer(result,a.id),null);
  const hidden = removeProduct({...purchased,offers:[purchased.offers[0]]},"item");
  const empty = removeOffer(hidden,a.id);
  assert.deepEqual(empty.products,[]);
  assert.deepEqual(empty.offers,[]);
  assert.equal(validInventory(empty),true);
});

test("chart uses individual product's chronological unit prices and a 12-point display", () => {
  const recent = Array.from({length:13},(_,i) => ({...a,id:"p"+i,date:"2026-12-"+String(i+1).padStart(2,"0"),price:i===0?800:1800}));
  const history=priceHistory([...recent.reverse(),{...a,productId:"other",price:0}],"item");
  assert.equal(history.count,13);
  assert.equal(history.best,10);
  assert.equal(history.entries.length,12);
  assert.equal(history.entries[0].date,"2026-12-02");
  assert.equal(history.entries.at(-1).cents,20);
  assert.equal(priceHistory([],"item").best,null);
});

test("choose from registered shops and prior offers without duplicates", () => {
  const saved = registerShop([], "  Tienda    Norte  ");
  assert.deepEqual(saved, {name:"Tienda Norte",shops:["Tienda Norte"]});
  assert.equal(registerShop(saved.shops, "tienda norte").shops, saved.shops);
  assert.equal(registerShop([], "  "), null);
  assert.deepEqual(shopOptions({...workspace, shops:saved.shops}), ["Tienda","Tienda Norte"]);
  assert.deepEqual(shopOptions({...workspace, shops:["tienda"]}), ["tienda"]);
  assert.equal(validInventory({...workspace,shops:saved.shops}), true);
  assert.equal(validInventory({...workspace,shops:["Tienda","tienda"]}), false);
  assert.equal(validInventory({...workspace,shops:[""],}), false);
  assert.equal(validInventory({...workspace,shops:"Tienda"}), false);
});

test("calculator takes the global saved best and the last entry for the selected product", () => {
  const olderBest = {...a, date:"2025-01-01"};
  const newestEntered = {...normal, date:"2024-12-01"};
  const other = {...newestEntered, productId:"other", price:0};
  assert.deepEqual(calculatorHistory([olderBest, newestEntered, other], "item"), {best:olderBest, latest:newestEntered});
  assert.equal(calculatorHistory([other], "item"), null);
});

test("group recorded low prices by shop without mixing products", () => {
  const values = [normal, {...a, shop:"  TIENDA  "}, {...a, id:"new",shop:"Tienda B",price:3000}, {...a, productId:"other",price:0,shipping:0}];
  assert.deepEqual(pricesByShop(values,"item"), [{shop:"TIENDA",best:20,date:a.date,count:2},{shop:"Tienda B",best:32,date:a.date,count:1}]);
});
test("stock snapshots keep queued taps and never change other data", () => {
  const next = setStock(workspace, "item", 23);
  assert.equal(next.products[0].stock, 23);
  assert.equal(workspace.products[0].stock, 20);
  assert.equal(setStock(workspace, "item", -1), null);
  const saved = {...setStock(workspace, "item", 21), revision:"persisted"};
  assert.deepEqual(rebaseStock(saved, next), {...next, revision:"persisted"});
  assert.equal(rebaseStock(saved, null), saved);
});

test("reusable products use names only and reject normalized duplicates", () => {
  const product = namedProduct([], "  Dodot   Azul  ", "prod").product;
  assert.deepEqual(product,{id:"prod",name:"Dodot Azul",category:"Productos",size:"",stock:0,minimum:0});
  assert.ok(namedProduct([product], "dodot azul", "other").error);
  assert.equal(namedProduct([product], "Dodot plus", "prod", product).product.stock, 0);
});
test("existing undated offers remain valid and are excluded only from dated comparisons", () => {
  const undated = {...a, date:"", until:"", historical:true, terms:"Cheque de prueba"};
  const saved = {...workspace, offers:[undated]};
  assert.equal(validInventory(saved),true);
  assert.equal(validInventory({...saved,offers:[{...undated,historical:undefined}]}),false);
  assert.equal(priceHistory(saved.offers,"item").entries.length,0);
  assert.equal(priceHistory(saved.offers,"item").best,20);
  assert.equal(estimate({...a,id:"today"},saved.offers),null);
});


test("chart median uses only rendered prices, even sample and a free offer", () => {
  const values = [{cents: 25}, {cents: 0}, {cents: 20}, {cents: 30}];
  assert.equal(historyMedian(values), 22.5);
  assert.equal(historyMedian(values.slice(0, 3)), 20);
  assert.equal(historyMedian([]), null);
  assert.equal(values[0].cents, 25);
});

test("monthly purchases use actual quantities, exclude undone and unrelated offers", () => {
  const snapshot = purchaseHistory([
    {...a, bought:true, boughtUnits:80, date:"2025-12-10"},
    {...a, bought:true, boughtUnits:5, date:"2026-01-03"},
    {...a, bought:true, date:"2026-01-04"},
    {...a, bought:true, boughtUnits:10, date:""},
    {...a, bought:true, boughtUnits:50, date:"2025-08-03"},
    {...a, bought:false, date:"2026-01-03"},
    {...a, productId:"other", bought:true, boughtUnits:20, date:"2026-01-05"},
  ], a.productId, "2026-01-05");
  assert.deepEqual(snapshot.months.map(month => month.month), ["2025-08","2025-09","2025-10","2025-11","2025-12","2026-01"]);
  assert.deepEqual(snapshot.months.at(-1), {month:"2026-01", units:5, purchases:2, unknown:1});
  assert.equal(snapshot.months.at(-2).units, 80);
  assert.equal(snapshot.count, 5);
  assert.equal(snapshot.undated, 1);
  assert.equal(snapshot.unknownUnits, 1);
  assert.equal(snapshot.knownUnits, 145);
  assert.equal(purchaseHistory([], a.productId, "2026-02-01").count, 0);
});


test("trend by store uses only that store's prices, including undated lows", () => {
  const values = [
    { ...a, id:"today", shop:"Tienda A" },
    { ...a, id:"older", shop:"  TIENDA   A ", date:"2026-12-01", price:2800 },
    { ...a, id:"undated", shop:"Tienda A", date:"", price:1200 },
    { ...a, id:"cheap", shop:"Tienda B", price:800 },
    { ...a, id:"other", shop:"Tienda A", productId:"other", price:400 },
  ];
  const filtered = priceHistory(values, "item", "tienda a");
  assert.deepEqual(filtered.entries.map(row => row.id), ["older", "today"]);
  assert.equal(filtered.best, 14);
  assert.equal(filtered.undated, 1);
  assert.equal(historyMedian(filtered.entries), 25);
  assert.equal(priceHistory(values, "item").best, 10);
  assert.equal(priceHistory(values, "item", "No existe").best, null);
});

test("liquid formats compare on price per litre and keep exact whole millilitres", () => {
  const small = quickUnitPrice("2,00", "0,2", "L");
  const same = quickUnitPrice("2", "200", "ml");
  assert.deepEqual(small, same);
  assert.equal(small.totalUnits, 200);
  assert.equal(small.centsPerUnit, 1000);
  assert.equal(quickUnitPrice("4,50", "750", "ml").centsPerUnit, 600);
  assert.equal(quickUnitPrice("1", "0.001", "L").totalUnits, 1);
  assert.equal(quickUnitPrice("1", "0,0001", "L"), null);
  assert.equal(quickUnitPrice("1", "0,2", "ml"), null);
  assert.equal(quickUnitPrice("1", "0,2", "ud"), null);
});

test("volume products and offer history validate; purchases and undo retain ml precision", () => {
  const product = namedProduct([], "Champú", "liquid", undefined, "volume").product;
  const first = { ...a, ...quickUnitPrice("2", "200", "ml").amounts, productId: product.id, bought: true, boughtUnits: 200 };
  const second = { ...normal, ...quickUnitPrice("4,50", "0,75", "L").amounts, productId: product.id, shop: "Otra tienda" };
  const data = { products: [{ ...product, stock: 350, minimum: 100 }], offers: [first, second], revision: null };
  assert.equal(validInventory(data), true);
  assert.equal(validInventory({ ...data, offers: [{ ...first, measure: undefined }] }), false);
  assert.equal(validInventory({ ...data, offers: [{ ...first, unitsPerPack: 0.2 }] }), false);
  assert.equal(validInventory({ ...data, products: [{ ...product, measure: undefined }] }), false);
  assert.equal(pricesByShop(data.offers, product.id)[0].best, 600);
  assert.equal(calculatorHistory(data.offers, product.id).best.id, second.id);
  assert.equal(priceHistory(data.offers, product.id).best, 600);
  assert.equal(undoPurchase(data, first.id, 200).products[0].stock, 150);
  assert.equal(purchaseHistory(data.offers, product.id, "2026-12-25").knownUnits, 200);
});
