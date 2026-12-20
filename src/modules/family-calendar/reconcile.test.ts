import { test } from "node:test";
import assert from "node:assert/strict";
import { empty, withCoordination, type FamilyEvent } from "./model.ts";
import { reconcilePlans } from "./reconcile.ts";

const day = "2026-12-20";
const make = (id: string, title: string): FamilyEvent => ({ id: "00000000-0000-4000-8000-" + Buffer.from(id).toString("hex").padStart(12, "0"), title, time: "09:00", audience: "both" });
const a = make("aaa", "Médico");
const b = make("bbb", "Natación");
const base = withCoordination(empty, day, { events: [a, b] });
const otherRevision = "00000000-0000-4000-8000-000000000001";

test("simultaneous edits of different plans on the same day both survive", () => {
  const draft = withCoordination(base, day, { events: [{...a, title: "Pediatra"}, b] });
  const latest = { ...withCoordination(base, day, { events: [a, {...b, time: "19:00"}] }), revision: otherRevision };
  const saved = reconcilePlans(base, draft, latest);
  assert.equal(saved?.revision, otherRevision);
  assert.deepEqual(saved?.coordination[day].events.map(({ title, time }) => [title, time]), [["Pediatra", "09:00"], ["Natación", "19:00"]]);
});

test("a conflicting edit, deletion or series edit cannot overwrite saved data", () => {
  const draft = withCoordination(base, day, { events: [b] });
  const latest = withCoordination(base, day, { events: [{...a, title: "Pediatra"}, b] });
  assert.equal(reconcilePlans(base, draft, latest), null);
  const seriesBase = withCoordination(base, day, { events: [{...a, repeat: {}}, b] });
  const seriesDraft = withCoordination(seriesBase, day, { events: [{...a, repeat: {until: day}}, b] });
  const seriesLatest = withCoordination(seriesBase, day, { events: [{...a, repeat: {exceptions: {[day]: null}}}, b] });
  assert.equal(reconcilePlans(seriesBase, seriesDraft, seriesLatest), null);
});

test("concurrent additions cannot exceed the day limit", () => {
  const existing = Array.from({length: 11}, (_, i) => make("old-" + i, "Plan " + i));
  const before = withCoordination(empty, day, { events: existing });
  assert.equal(reconcilePlans(before, withCoordination(before, day, {events: [...existing, a]}),
    withCoordination(before, day, {events: [...existing, b]})), null);
});
