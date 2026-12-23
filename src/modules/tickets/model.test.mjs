import test from "node:test";
import assert from "node:assert/strict";
import { blank, checkTicket, remaining, shift, valid } from "./model.ts";
test("Fin de mes y años bisiestos", () => {
  assert.equal(shift("2024-02-29", "12", true), "2025-02-28");
  assert.equal(shift("2026-01-31", "1", true), "2026-02-28");
  assert.equal(shift("2026-12-31", "1"), "2027-01-01");
  assert.equal(valid("2026-02-29"), false);
});
test("Último día incluido y plazos opcionales", () => {
  assert.equal(remaining("2026-01-01", "2026-01-01"), 0);
  assert.equal(remaining("", "2026-01-01"), Infinity);
  const t = blank("2026-01-01");
  t.shop = "Tienda";
  t.items[0].name = "Cámara";
  t.delivery = "2026-01-03";
  assert.ok(checkTicket(t));
  t.items[0].until = "2026-01-02";
  assert.ok(!checkTicket(t));
});
test("Sin fechas solo se requieren tienda y producto", () => {
  const t = blank("");
  assert.equal(checkTicket(t), false);
  t.shop = "Tienda";
  assert.equal(checkTicket(t), false);
  t.items[0].name = "Cámara";
  assert.ok(checkTicket(t));
  t.items[0].until = "2027-01-03";
  assert.ok(checkTicket(t));
  t.date = "2027-01-04";
  assert.equal(checkTicket(t), false);
  t.items[0].until = "";
  assert.ok(checkTicket(t));
  t.delivery = "2027-01-01";
  assert.equal(checkTicket(t), false);
});
