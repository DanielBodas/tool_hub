export const members = ["daniel", "cristina"] as const;
export type Member = typeof members[number];
export const names: Record<Member, string> = { daniel: "Daniel", cristina: "Cristina" };
export const statuses = ["office", "remote", "vacation", "free", "leave"] as const;
export type BuiltInStatus = typeof statuses[number];
export type CustomStatus = `custom-${string}`;
export type Status = BuiltInStatus | CustomStatus;
export const customIcons = ["calendar", "family", "travel", "health", "school", "sport", "work", "time"] as const;
export type CustomIcon = typeof customIcons[number];
export type DayType = { id: CustomStatus; label: string; icon: CustomIcon; archived: boolean };
export const builtInLabels: Record<BuiltInStatus, string> = {
  office: "Oficina", remote: "Teletrabajo", vacation: "Vacaciones", free: "Libre", leave: "Permiso",
};
export const maxDayTypes = 40;
export const maxTypeLabel = 24;
export const labelKey = (label: string) => label.trim().normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("es");
export const builtIn = (v: unknown): v is BuiltInStatus => statuses.some((s) => s === v);
export const customIcon = (v: unknown): v is CustomIcon => customIcons.some((s) => s === v);

export function typeLabel(status: Status, types: DayType[]) {
  return builtIn(status) ? builtInLabels[status] : types.find((type) => type.id === status)?.label ?? "Tipo personalizado";
}
export function availableStatuses(types: DayType[], selected: Status | null = null): Status[] {
  return [...statuses, ...types.filter((type) => !type.archived || type.id === selected).map((type) => type.id)];
}
export const weekdays = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
export type Schedule = { from: string; days: (Status | null)[]; daysB?: (Status | null)[] };
export type Plan = { status: Status; note: string; tentative?: boolean };
export type Audience = Member | "both" | "pending";
export type Pickup = Member | "pending";
export type EventDetails = { title: string; time: string; endTime?: string; audience: Audience; kind?: "pickup" };
export type WeeklyRepeat = { until?: string; exceptions?: Record<string, EventDetails | null> };
export type FamilyEvent = EventDetails & { id: string; repeat?: WeeklyRepeat };
export type EventOccurrence = EventDetails & { id: string; sourceDay: string; weekly: boolean };
const maxSeriesExceptions = 11000; // More than 200 years of weekly occurrences. The API also caps document bytes.
export const maxDailyEvents = 12;
export type DayCoordination = { pickup?: Pickup; events: FamilyEvent[] };
export function sortedEvents<T extends Pick<FamilyEvent, "time">>(events: readonly T[]): T[] {
  return [...events].sort((a, b) => a.time === b.time ? 0 : !a.time ? 1 : !b.time ? -1 : a.time.localeCompare(b.time));
}
export const emptyCoordination: DayCoordination = { events: [] };
export type FamilyCalendar = {
  revision: string | null;
  dayTypes: DayType[];
  coordination: Record<string, DayCoordination>;
  schedules: Record<Member, Schedule[]>;
  overrides: Record<Member, Record<string, Plan>>;
};
export const empty: FamilyCalendar = { revision: null, dayTypes: [], coordination: {}, schedules: { daniel: [], cristina: [] }, overrides: { daniel: {}, cristina: {} } };

const date = (key: string) => new Date(key + "T12:00:00Z");
export const today = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
export function addDays(key: string, offset: number) {
  const d = date(key);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}
export const weekday = (key: string) => (date(key).getUTCDay() + 6) % 7;
export const weekStart = (key: string) => addDays(key, -weekday(key));
export const monthStart = (key: string) => key.slice(0, 7) + "-01";
export function moveMonth(key: string, offset: number) {
  const d = date(monthStart(key));
  d.setUTCMonth(d.getUTCMonth() + offset);
  return d.toISOString().slice(0, 10);
}
export function formatDate(key: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("es-ES", { ...options, timeZone: "UTC" }).format(date(key));
}
export function activeSchedule(schedules: Schedule[], key: string) {
  for (let i = schedules.length - 1; i >= 0; i--) {
    if (schedules[i].from <= key) return schedules[i];
  }
}
export function scheduleDays(schedule: Schedule, key: string) {
  const offset = (date(weekStart(key)).getTime() - date(weekStart(schedule.from)).getTime()) / (7 * 86400000);
  return schedule.daysB && offset % 2 !== 0 ? schedule.daysB : schedule.days;
}
export function planFor(data: FamilyCalendar, person: Member, key: string) {
  const schedule = activeSchedule(data.schedules[person], key);
  return data.overrides[person][key] ?? { status: schedule ? scheduleDays(schedule, key)[weekday(key)] : null, note: "", tentative: false };
}
export function coordinationFor(data: FamilyCalendar, key: string) {
  return data.coordination[key] ?? emptyCoordination;
}
export function withCoordination(data: FamilyCalendar, key: string, day: DayCoordination) {
  const coordination = { ...data.coordination };
  if (day.pickup || day.events.length) coordination[key] = day;
  else delete coordination[key];
  return { ...data, coordination };
}
type SourceEvent = { sourceDay: string; event: FamilyEvent };
export function weeklyEvents(data: FamilyCalendar): SourceEvent[] {
  return Object.entries(data.coordination).flatMap(([sourceDay, coordination]) =>
    coordination.events.filter((event) => event.repeat).map((event) => ({ sourceDay, event })));
}
function sameWeeklyDay(sourceDay: string, key: string) {
  return key >= sourceDay && weekday(key) === weekday(sourceDay);
}
export function eventOccurrence(event: FamilyEvent, sourceDay: string, key: string): EventOccurrence | null {
  const { repeat, id, ...details } = event;
  if ((!repeat && sourceDay !== key) || (repeat && (!sameWeeklyDay(sourceDay, key) || (repeat.until && key > repeat.until)))) return null;
  const exception = repeat?.exceptions?.[key];
  if (exception === null) return null;
  return { ...(exception ?? details), id, sourceDay, weekly: !!repeat };
}
export function occurrencesOnDay(data: FamilyCalendar, key: string, series = weeklyEvents(data)): EventOccurrence[] {
  const singles = coordinationFor(data, key).events.filter((event) => !event.repeat).map((event) => ({ event, sourceDay: key }));
  return [...singles, ...series].flatMap(({ event, sourceDay }) => {
    const item = eventOccurrence(event, sourceDay, key);
    return item ? [item] : [];
  });
}
export function withOccurrence(data: FamilyCalendar, sourceDay: string, key: string, id: string, change: EventDetails | null | "end") {
  const saved = coordinationFor(data, sourceDay);
  return withCoordination(data, sourceDay, { ...saved, events: saved.events.map((event) => {
    if (event.id !== id || !event.repeat || !eventOccurrence(event, sourceDay, key)) return event;
    const repeat = change === "end"
      ? { ...event.repeat, until: key }
      : { ...event.repeat, exceptions: { ...event.repeat.exceptions, [key]: change } };
    return { ...event, repeat };
  }) });
}

type TimedEvent = EventDetails & { id: string };
export function overlappingPeople<T extends TimedEvent>(events: readonly T[]): Map<string, Set<Member>> {
  const results = new Map<string, Set<Member>>();
  for (const person of members) {
    const timed = sortedEvents(events.filter((event) => event.time && (event.audience === person || event.audience === "both")));
    for (let i = 0; i < timed.length; i++) {
      const first = timed[i];
      for (let j = i + 1; j < timed.length; j++) {
        const second = timed[j];
        // Without an end time, match exact starts or flag a point within an explicit interval.
        if (first.time !== second.time && (!first.endTime || second.time >= first.endTime)) break;
        for (const id of [first.id, second.id]) {
          const assigned = results.get(id) ?? new Set<Member>();
          assigned.add(person);
          results.set(id, assigned);
        }
      }
    }
  }
  return results;
}

export function pendingPickupCount(day: DayCoordination, events: readonly EventDetails[] = day.events) {
  return Number(day.pickup === "pending") +
    events.filter((event) => event.kind === "pickup" && event.audience === "pending").length;
}
export function weekSummary(data: FamilyCalendar, start: string, from = start) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const series = weeklyEvents(data);
  return {
    pickups: days.flatMap((day) => day >= from ? Array<string>(pendingPickupCount(coordinationFor(data, day), occurrencesOnDay(data, day, series))).fill(day) : []),
    office: days.filter((day) => members.every((person) => {
      const plan = planFor(data, person, day);
      return plan.status === "office" && !plan.tentative;
    })),
  };
}
export function nextSundayReview(data: FamilyCalendar, current: string) {
  const sunday = addDays(weekStart(current), 6);
  return weekSummary(data, addDays(sunday, 1)).pickups.length ? sunday : null;
}
export function withSchedule(data: FamilyCalendar, person: Member, schedule: Schedule) {
  const schedules = [...data.schedules[person].filter((s) => s.from !== schedule.from), schedule]
    .sort((a, b) => a.from.localeCompare(b.from));
  return { ...data, schedules: { ...data.schedules, [person]: schedules } };
}
export function range(from: string, to: string) {
  if (!isDate(from) || !isDate(to) || to < from || to > addDays(from, 365)) return [];
  const keys: string[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) keys.push(day);
  return keys;
}
export function withPlan(data: FamilyCalendar, person: Member, keys: string[], plan: Plan | null) {
  const overrides = { ...data.overrides[person] };
  for (const key of keys) {
    if (plan) overrides[key] = plan;
    else delete overrides[key];
  }
  return { ...data, overrides: { ...data.overrides, [person]: overrides } };
}
function isDate(value: unknown): value is string {
  return typeof value === "string" && /^(?:19|20|21)\d\d-\d\d-\d\d$/.test(value) &&
    Number.isFinite(date(value).getTime()) && date(value).toISOString().slice(0, 10) === value;
}

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
type CompatibleCalendar = Omit<FamilyCalendar, "dayTypes" | "coordination"> & { dayTypes?: DayType[]; coordination?: FamilyCalendar["coordination"] };
const eventId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const timeValue = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
function validEventDetails(value: unknown): boolean {
  return record(value) && typeof value.title === "string" && !!value.title.trim() && value.title.length <= 72 &&
    typeof value.time === "string" && (value.time === "" || timeValue.test(value.time)) &&
    (value.endTime === undefined || (typeof value.endTime === "string" && timeValue.test(value.endTime) && !!value.time && value.endTime > value.time)) &&
    (value.kind === undefined || value.kind === "pickup") &&
    ["daniel", "cristina", "both", "pending"].some((p) => p === value.audience);
}
function validRepeat(value: unknown, day: string) {
  if (!record(value) || (value.until !== undefined && (!isDate(value.until) || value.until < day))) return false;
  if (value.exceptions === undefined) return true;
  if (!record(value.exceptions)) return false;
  const exceptions = Object.entries(value.exceptions);
  return exceptions.length <= maxSeriesExceptions && exceptions.every(([key, details]) =>
    isDate(key) && sameWeeklyDay(day, key) && (details === null || validEventDetails(details)));
}
export function validCalendar(v: unknown): v is CompatibleCalendar {
  if (!record(v) || !(v.revision === null || (typeof v.revision === "string" && /^[\da-f-]{36}$/i.test(v.revision)))) return false;
  // Legacy snapshots (before configurable types) still validate without a migration.
  const dayTypes = v.dayTypes === undefined ? [] : v.dayTypes;
  if (!Array.isArray(dayTypes) || dayTypes.length > maxDayTypes) return false;
  const ids = new Set<unknown>();
  const labels = new Set(Object.values(builtInLabels).map(labelKey));
  for (const type of dayTypes) {
    if (!record(type) || typeof type.id !== "string" ||
      !/^custom-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(type.id) || ids.has(type.id) ||
      typeof type.label !== "string" || !type.label.trim() || type.label.length > maxTypeLabel ||
      labels.has(labelKey(type.label)) || !customIcon(type.icon) || typeof type.archived !== "boolean") return false;
    ids.add(type.id);
    labels.add(labelKey(type.label));
  }
  const isStatus = (v: unknown): v is Status => builtIn(v) || ids.has(v);
  const dayPattern = (days: unknown) => Array.isArray(days) && days.length === 7 &&
    days.every((d: unknown) => d === null || isStatus(d));
  if (v.coordination !== undefined) {
    if (!record(v.coordination)) return false;
    const eventIds = new Set<string>();
    for (const [day, coordination] of Object.entries(v.coordination)) {
      if (!isDate(day) || !record(coordination) ||
        (coordination.pickup !== undefined && !["daniel", "cristina", "pending"].some((p) => p === coordination.pickup)) ||
        !Array.isArray(coordination.events) || coordination.events.length > maxDailyEvents) return false;
      for (const event of coordination.events) {
        if (!record(event) || typeof event.id !== "string" || !eventId.test(event.id) || eventIds.has(event.id) ||
            (event.repeat !== undefined && !validRepeat(event.repeat, day)) || !validEventDetails(event)) return false;
        eventIds.add(event.id);
      }
    }
  }
  const { schedules, overrides } = v;
  if (!record(schedules) || !record(overrides) || Object.keys(schedules).length !== 2 || Object.keys(overrides).length !== 2) return false;
  return members.every((member) => {
    const versions = schedules[member];
    const byDate = overrides[member];
    if (!Array.isArray(versions) || versions.length > 200 || !record(byDate)) return false;
    return versions.every((s, i) => record(s) && isDate(s.from) &&
      (i === 0 || versions[i - 1].from < s.from) && dayPattern(s.days) &&
      (s.daysB === undefined || dayPattern(s.daysB))) &&
      Object.entries(byDate).every(([day, p]) => isDate(day) && record(p) && isStatus(p.status) &&
        typeof p.note === "string" && p.note.length <= 120 &&
        (p.tentative === undefined || p.tentative === false || (p.tentative === true && (p.status === "vacation" || p.status === "leave"))));
  });
}
