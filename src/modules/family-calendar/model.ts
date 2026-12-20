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
export type Schedule = { from: string; days: (Status | null)[] };
export type Plan = { status: Status; note: string };
export type FamilyCalendar = {
  revision: string | null;
  dayTypes: DayType[];
  schedules: Record<Member, Schedule[]>;
  overrides: Record<Member, Record<string, Plan>>;
};
export const empty: FamilyCalendar = { revision: null, dayTypes: [], schedules: { daniel: [], cristina: [] }, overrides: { daniel: {}, cristina: {} } };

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
export function planFor(data: FamilyCalendar, person: Member, key: string) {
  return data.overrides[person][key] ?? { status: activeSchedule(data.schedules[person], key)?.days[weekday(key)] ?? null, note: "" };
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
export function validCalendar(v: unknown): v is Omit<FamilyCalendar, "dayTypes"> & { dayTypes?: DayType[] } {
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
  const { schedules, overrides } = v;
  if (!record(schedules) || !record(overrides) || Object.keys(schedules).length !== 2 || Object.keys(overrides).length !== 2) return false;
  return members.every((member) => {
    const versions = schedules[member];
    const byDate = overrides[member];
    if (!Array.isArray(versions) || versions.length > 200 || !record(byDate)) return false;
    return versions.every((s, i) => record(s) && isDate(s.from) &&
      (i === 0 || versions[i - 1].from < s.from) && Array.isArray(s.days) &&
      s.days.length === 7 && s.days.every((d: unknown) => d === null || isStatus(d))) &&
      Object.entries(byDate).every(([day, p]) => isDate(day) && record(p) && isStatus(p.status) &&
        typeof p.note === "string" && p.note.length <= 120);
  });
}
