const DAY_MS = 86_400_000;
const maxDays = 42;

function isoDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const time = Date.parse(`${value}T00:00:00Z`);
  if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== value) return null;
  return time;
}

export function previewLeaveRange(from: string | null, to: string | null) {
  if (!from || !to) return null;
  const start = isoDate(from);
  const end = isoDate(to);
  if (start === null || end === null || end < start || (end - start) / DAY_MS >= maxDays) return null;
  return { from, to };
}

export type PreviewLeaveSourceRow = {
  userId?: unknown;
  date?: unknown;
  person?: unknown;
  type?: unknown;
};

export type FamilyLeaveDay = { date: string; person: "daniel" };

export function previewLeaveDays(
  rows: Iterable<PreviewLeaveSourceRow>,
  editorEmail: string,
  range: NonNullable<ReturnType<typeof previewLeaveRange>>,
): FamilyLeaveDay[] {
  const dates = new Set<string>();
  for (const row of rows) {
    if (row.userId !== editorEmail || row.person !== "Padre" || row.type !== "Permiso Nacimiento") continue;
    if (typeof row.date !== "string" || row.date < range.from || row.date > range.to || isoDate(row.date) === null) continue;
    dates.add(row.date);
  }
  return [...dates].sort().map((date) => ({ date, person: "daniel" }));
}
