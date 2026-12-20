import test from "node:test";
import assert from "node:assert/strict";
import { familyPlanIcs, sundayReviewIcs, type ExportFamilyPlan } from "./exportCalendar.ts";

const now = new Date("2026-12-20T14:00:00Z");
const base = { id: "plan-123", title: "Comida", date: "2026-12-20", time: "", audience: "both" } satisfies ExportFamilyPlan;
const exportPlan = (properties: Partial<ExportFamilyPlan> = {}) => familyPlanIcs({ ...base, ...properties }, now);

test("all-day export is calendar-local, uses a stable UID and does not send an invitation", () => {
  const ics = exportPlan();
  assert.match(ics, /(?:\r\n)DTSTART;VALUE=DATE:20261220\r\n/);
  assert.match(ics, /UID:plan-123@family-calendar.toolhub\r\n/);
  assert.match(exportPlan({ title: "Otra comida" }), /UID:plan-123@family-calendar.toolhub\r\n/);
  assert.match(ics, /DTSTAMP:20261220T140000Z\r\n/);
  assert.match(ics, /DESCRIPTION:Se encarga: Daniel y Cristina\r\n/);
  assert.doesNotMatch(ics, /ATTENDEE|METHOD:REQUEST/);
  assert.ok(ics.endsWith("END:VCALENDAR\r\n"));
});

test("timed events follow Madrid's winter, summer and autumn transition", () => {
  assert.match(exportPlan({ time: "19:30" }), /DTSTART:20261220T183000Z\r\n/);
  assert.match(exportPlan({ date: "2027-07-15", time: "19:30" }), /DTSTART:20270715T173000Z\r\n/);
  assert.match(exportPlan({ date: "2027-10-31", time: "02:30" }), /DTSTART:20271031T003000Z\r\n/);
  assert.throws(() => exportPlan({ date: "2027-03-28", time: "02:30" }), /no existe/);
  assert.throws(() => exportPlan({ date: "2027-02-29", time: "19:30" }), /fecha/);
  assert.throws(() => exportPlan({ time: "24:00" }), /hora/);
});

test("escapes punctuation, newlines and folds by UTF-8 bytes without breaking emoji", () => {
  const title = "Cita, urgente; Irene\\\n" + "🎈".repeat(48);
  const ics = exportPlan({ title });
  assert.ok(ics.split("\r\n").every((line) => Buffer.byteLength(line) <= 75));
  assert.ok(ics.replace(/\r\n /g, "").includes("SUMMARY:Cita\\, urgente\\; Irene\\\\\\n" + "🎈".repeat(48)));
  assert.doesNotMatch(ics, /\r\n🎈/);
});

test("a review calendar entry uses one explicit Sunday and one display alarm", () => {
  const ics = sundayReviewIcs("2026-12-20", now);
  assert.match(ics, /DTSTART:20261220T180000Z/);
  assert.match(ics, /ACTION:DISPLAY\r\nTRIGGER:-PT15M/);
  assert.doesNotMatch(ics, /RRULE/);
  assert.throws(() => sundayReviewIcs("2026-12-21", now), /domingo/);
});
