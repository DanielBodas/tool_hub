import { coordinationFor, validCalendar, withCoordination, type FamilyCalendar } from "./model.ts";

function signature(value: unknown): string | undefined {
  return JSON.stringify(value, (_key, item) =>
    item && typeof item === "object" && !Array.isArray(item)
      ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]]))
      : item);
}

export function unchanged(a: unknown, b: unknown): boolean {
  return signature(a) === signature(b);
}

/** Only combine independent changes to plans. Never replay a changed series or appointment. */
export function reconcilePlans(base: FamilyCalendar, draft: FamilyCalendar, latest: FamilyCalendar): FamilyCalendar | null {
  if (!unchanged(base.overrides, draft.overrides) || !unchanged(base.schedules, draft.schedules) ||
      !unchanged(base.dayTypes, draft.dayTypes) || unchanged(base.coordination, draft.coordination)) return null;
  let next = latest;
  for (const date of new Set([...Object.keys(base.coordination), ...Object.keys(draft.coordination)])) {
    const before = coordinationFor(base, date);
    const edited = coordinationFor(draft, date);
    if (unchanged(before, edited)) continue;
    const saved = coordinationFor(latest, date);
    if (before.pickup !== edited.pickup && before.pickup !== saved.pickup && edited.pickup !== saved.pickup) return null;
    const previous = new Map(before.events.map(event => [event.id, event]));
    const mine = new Map(edited.events.map(event => [event.id, event]));
    const combined = new Map(saved.events.map(event => [event.id, event]));
    for (const id of new Set([...previous.keys(), ...mine.keys()])) {
      const earlier = previous.get(id);
      const change = mine.get(id);
      const current = combined.get(id);
      if (unchanged(earlier, change)) continue;
      if (!unchanged(earlier, current) && !unchanged(current, change)) return null;
      if (change) combined.set(id, change);
      else combined.delete(id);
    }
    const pickup = before.pickup === edited.pickup ? saved.pickup : edited.pickup;
    next = withCoordination(next, date, { ...(pickup ? { pickup } : {}), events: [...combined.values()] });
  }
  return validCalendar(next) ? next : null;
}
