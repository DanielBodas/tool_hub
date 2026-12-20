import { test } from "node:test";
import assert from "node:assert/strict";
import { addDays, empty, monthStart, moveMonth, planFor, range, validCalendar, weekStart, withPlan, withSchedule } from "./model.ts";

test("weeks start on Mondays and dates cross DST, leap years and December", () => {
  assert.equal(weekStart("2026-03-29"), "2026-03-23");
  assert.equal(addDays("2026-03-29", 1), "2026-03-30");
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(moveMonth("2026-12-31", 1), "2027-01-01");
  assert.equal(monthStart("2027-01-31"), "2027-01-01");
});

test("a new recurring schedule preserves earlier dates and other members", () => {
  const prior = withSchedule(empty, "daniel", { from: "2026-12-20", days: ["office", "remote", null, null, null, "free", "free"] });
  const result = withSchedule(prior, "daniel", { from: "2027-01-01", days: ["remote", "office", null, null, null, "free", "free"] });
  assert.equal(planFor(result, "daniel", "2026-12-21").status, "office");
  assert.equal(planFor(result, "daniel", "2027-01-04").status, "remote");
  assert.equal(planFor(result, "cristina", "2027-01-04").status, null);
  assert.equal(planFor(result, "daniel", "2026-12-14").status, null);
  assert.ok(validCalendar(result));
});

test("inclusive exceptions and removal use the right person's habitual schedule", () => {
  const dates = range("2026-12-29", "2027-01-02");
  assert.equal(dates.length, 5);
  const added = withPlan(empty, "daniel", dates, { status: "vacation", note: "Ejemplo" });
  const next = withSchedule(added, "daniel", { from: "2026-12-28", days: [null, "remote", null, null, null, null, null] });
  assert.deepEqual(planFor(next, "daniel", "2026-12-29"), { status: "vacation", note: "Ejemplo" });
  assert.equal(planFor(next, "cristina", "2026-12-29").status, null);
  assert.equal(planFor(withPlan(next, "daniel", dates, null), "daniel", "2026-12-29").status, "remote");
  assert.ok(validCalendar(next));
});

test("rejects impossible dates, reversed spans and invalid persisted payloads", () => {
  assert.deepEqual(range("2026-02-29", "2026-03-01"), []);
  assert.deepEqual(range("2026-01-02", "2026-01-01"), []);
  assert.deepEqual(range("2026-01-01", "2027-01-02"), []);
  assert.ok(!validCalendar({ ...empty, overrides: { daniel: { "2026-02-30": { status: "free", note: "" } }, cristina: {} } }));
  assert.ok(!validCalendar({ ...empty, schedules: { daniel: [{ from: "2027-01-01", days: ["inventado"] }], cristina: [] } }));
  assert.ok(!validCalendar({ ...empty, revision: "arbitrary" }));
});

test("custom types remain valid when archived; missing and duplicate types are rejected", () => {
  const id = "custom-830f6b6c-17d0-41f0-8266-3a59f602818f";
  const type = { id, label: "Viaje laboral", icon: "travel", archived: true } as const;
  const legacy = { revision: null, schedules: empty.schedules, overrides: empty.overrides };
  assert.ok(validCalendar(legacy));
  const data = withPlan({ ...empty, dayTypes: [type] }, "daniel", ["2026-12-20"], { status: id, note: "" });
  assert.ok(validCalendar(data));
  assert.equal(planFor(data, "daniel", "2026-12-20").status, id);
  assert.ok(!validCalendar({ ...data, dayTypes: [] }));
  assert.ok(!validCalendar({ ...data, dayTypes: [{ ...type, label: " Ofícina " }] }));
  assert.ok(!validCalendar({ ...data, dayTypes: [{ ...type, icon: "inventado" }] }));
});
