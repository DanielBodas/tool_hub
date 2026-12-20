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

test("alternating week starts in A even on a midweek version boundary", async () => {
  const { scheduleDays } = await import("./model.ts");
  const a = ["office", "office", "office", "office", "office", null, null] as const;
  const b = ["remote", "remote", "remote", "remote", "remote", null, null] as const;
  const schedule = { from: "2026-12-30", days: [...a], daysB: [...b] };
  assert.deepEqual(scheduleDays(schedule, "2026-12-31"), a as unknown as string[]);
  assert.deepEqual(scheduleDays(schedule, "2027-01-04"), b as unknown as string[]);
  assert.deepEqual(scheduleDays(schedule, "2027-01-11"), a as unknown as string[]);
  assert.equal(planFor(withSchedule(empty, "daniel", schedule), "daniel", "2026-12-29").status, null);
});

test("pickups only count when explicitly requested, while independent events and plans coexist", async () => {
  const { withCoordination, weekSummary, nextSundayReview, coordinationFor } = await import("./model.ts");
  const date = "2026-12-28";
  const event = { id: "7859ed09-8da5-4e16-b9f7-720bef7893fc", title: "Plan", time: "19:00", audience: "both" as const };
  const also = withPlan(withPlan(empty, "daniel", [date], { status: "vacation", note: "", tentative: true }), "cristina", [date], { status: "office", note: "" });
  const calendar = withCoordination(also, date, { events: [event], pickup: "pending" });
  assert.equal(planFor(calendar, "daniel", date).tentative, true);
  assert.deepEqual(coordinationFor(calendar, date).events, [event]);
  assert.deepEqual(weekSummary(calendar, date), { pickups: [date], office: [] });
  assert.equal(nextSundayReview(calendar, "2026-12-22"), "2026-12-27");
  const assigned = withCoordination(calendar, date, { events: [event], pickup: "cristina" });
  assert.equal(nextSundayReview(assigned, "2026-12-22"), null);
  assert.ok(validCalendar(calendar));
  assert.ok(validCalendar(withPlan(calendar, "daniel", [date], { status: "office", note: "", tentative: false })));
  assert.ok(!validCalendar(withPlan(calendar, "daniel", [date], { status: "office", note: "", tentative: true })));
  assert.ok(!validCalendar(withCoordination(calendar, date, { events: [{...event, time: "26:30"}] })));
});

test("agenda orders timed entries and keeps untimed entries after them without mutating", async () => {
  const { sortedEvents } = await import("./model.ts");
  const events = [{ time: "", id: "c" }, { time: "15:30", id: "b" }, {time: "07:15", id: "a" }, {time: "15:30", id: "b2"}];
  assert.deepEqual(sortedEvents(events).map((e) => e.id), ["a", "b", "b2", "c"]);
  assert.deepEqual(events.map((e) => e.id), ["c", "b", "a", "b2"]);
});

test("each pickup has its own assignment and can trigger a review", async () => {
  const { withCoordination, weekSummary, nextSundayReview, pendingPickupCount, validCalendar } = await import("./model.ts");
  const date = "2026-12-28";
  const events = [
    { id: "00000000-0000-4000-8000-000000000001", title: "Médico", time: "09:00", audience: "pending" },
    { id: "00000000-0000-4000-8000-000000000002", title: "Natación", time: "18:00", audience: "cristina" },
    { id: "00000000-0000-4000-8000-000000000003", title: "Recogida A", time: "16:00", audience: "pending", kind: "pickup" },
    { id: "00000000-0000-4000-8000-000000000004", title: "Recogida B", time: "19:00", audience: "pending", kind: "pickup" },
  ] as const;
  const calendar = withCoordination(empty, date, { events: [...events] });
  assert.equal(validCalendar(calendar), true);
  assert.equal(pendingPickupCount(calendar.coordination[date]), 2);
  assert.deepEqual(weekSummary(calendar, date).pickups, [date, date]);
  assert.equal(nextSundayReview(calendar, "2026-12-27"), "2026-12-27");
  const assigned = withCoordination(calendar, date, { events: events.map((event) =>
    "kind" in event ? { ...event, audience: "cristina" } : event) });
  assert.equal(pendingPickupCount(assigned.coordination[date]), 0);
  assert.equal(nextSundayReview(assigned, "2026-12-27"), null);
});

test("weekly occurrences keep Madrid wall time across DST, allow one-day changes, and stop without rewriting history", async () => {
  const { withCoordination, occurrencesOnDay, withOccurrence, nextSundayReview, validCalendar } = await import("./model.ts");
  const source = "2027-03-22";
  const details = { title: "Recogida", time: "16:00", audience: "pending", kind: "pickup" } as const;
  const id = "00000000-0000-4000-8000-000000000001";
  const calendar = withCoordination(empty, source, { events: [{ ...details, id, repeat: {} }] });
  assert.equal(occurrencesOnDay(calendar, "2027-03-15").length, 0);
  assert.equal(occurrencesOnDay(calendar, "2027-03-23").length, 0);
  assert.equal(occurrencesOnDay(calendar, "2027-03-29")[0]?.time, "16:00");
  assert.equal(nextSundayReview(calendar, "2027-03-28"), "2027-03-28");
  const override = withOccurrence(calendar, source, "2027-03-29", id, { ...details, audience: "cristina", time: "17:00" });
  assert.equal(validCalendar(override), true);
  assert.equal(occurrencesOnDay(override, "2027-03-29")[0]?.audience, "cristina");
  assert.equal(occurrencesOnDay(override, "2027-04-05")[0]?.audience, "pending");
  assert.equal(nextSundayReview(override, "2027-03-28"), null);
  const skipped = withOccurrence(override, source, "2027-04-05", id, null);
  assert.equal(occurrencesOnDay(skipped, "2027-04-05").length, 0);
  assert.equal(occurrencesOnDay(skipped, "2027-04-12")[0]?.audience, "pending");
  const stopped = withOccurrence(skipped, source, "2027-04-12", id, "end");
  assert.equal(validCalendar(stopped), true);
  assert.equal(occurrencesOnDay(stopped, "2027-03-29")[0]?.time, "17:00");
  assert.equal(occurrencesOnDay(stopped, "2027-04-12").length, 1);
  assert.equal(occurrencesOnDay(stopped, "2027-04-19").length, 0);
  assert.equal(validCalendar(withCoordination(empty, source, { events: [{ ...details, id, repeat: { exceptions: { "2027-03-23": details } } }] })), false);
  assert.equal(validCalendar(withCoordination(empty, source, { events: [{ ...details, id, endTime: "15:00" }] })), false);
});

test("clashes only flag assigned people, ignore unannounced end times, and allow back-to-back plans", async () => {
  const { overlappingPeople } = await import("./model.ts");
  const issue = overlappingPeople([
    { id: "a", title: "Natación", time: "18:15", endTime: "19:00", audience: "cristina" },
    { id: "b", title: "Cita", time: "18:30", audience: "both" },
    { id: "c", title: "Otra cita", time: "19:00", audience: "cristina" },
    { id: "d", title: "Sin hora", time: "", audience: "both" },
    { id: "e", title: "Sin asignar", time: "18:30", audience: "pending" },
    { id: "f", title: "Llamada", time: "18:30", audience: "daniel" },
    { id: "g", title: "Sin duración", time: "18:31", audience: "daniel" },
  ]);
  assert.deepEqual([...issue.keys()].sort(), ["a", "b", "f"]);
  assert.deepEqual([...issue.get("b")!].sort(), ["cristina", "daniel"]);
  assert.deepEqual([...issue.get("a")!], ["cristina"]);
});
