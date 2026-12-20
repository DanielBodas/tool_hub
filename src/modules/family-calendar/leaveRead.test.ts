import test from "node:test";
import assert from "node:assert/strict";
import { previewLeaveDays, previewLeaveRange } from "./leaveRead.ts";

test("rejects malformed, backwards or excessive ranges and accepts 42 inclusive days", () => {
  assert.deepEqual(previewLeaveRange("2026-12-01", "2027-01-11"), { from: "2026-12-01", to: "2027-01-11" });
  assert.equal(previewLeaveRange("2026-12-01", "2027-01-12"), null);
  assert.equal(previewLeaveRange("2027-02-29", "2027-03-01"), null);
  assert.equal(previewLeaveRange("2027-03-02", "2027-03-01"), null);
  assert.equal(previewLeaveRange(null, "2027-03-01"), null);
});

test("projects only in-range mapped birth-leave days without returning identifiers or extra data", () => {
  const editorEmail = "fake-owner@example.test";
  const valid = { userId: editorEmail, date: "2027-01-02", person: "Padre", type: "Permiso Nacimiento", notes: "private" };
  const rows = [valid, { ...valid, date: "2027-01-01" }, valid, { ...valid, person: "Madre", date: "2027-01-03" },
    { ...valid, date: "2027-01-04", userId: "other@example.test" }, { ...valid, date: "2027-01-05", type: "Lactancia" },
    { ...valid, date: "2027-01-08", userId: undefined }, { ...valid, date: "2027-02-01" },
    { ...valid, date: "2027-01-00" }];
  assert.deepEqual(previewLeaveDays(rows, editorEmail, previewLeaveRange("2027-01-01", "2027-01-10")!), [
    { date: "2027-01-01", person: "daniel" }, { date: "2027-01-02", person: "daniel" },
  ]);
});
