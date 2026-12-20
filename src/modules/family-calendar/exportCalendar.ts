export type ExportFamilyPlan = {
  id: string;
  title: string;
  date: string;
  time: string;
  endTime?: string;
  audience: "daniel" | "cristina" | "both" | "pending";
};

const madrid = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Madrid",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});
const audienceLabels = { daniel: "Daniel", cristina: "Cristina", both: "Daniel y Cristina", pending: "Sin asignar" };
const hour = 60 * 60 * 1000;

function civilDate(value: string) {
  const date = new Date(value + "T00:00:00Z");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new Error("La fecha del plan no es válida.");
  }
  return date;
}

function utcStamp(value: Date) {
  return value.toISOString().slice(0, 19).replace(/[-:]/g, "") + "Z";
}

function madridAsUtcTime(value: number) {
  const parts = Object.fromEntries(madrid.formatToParts(new Date(value)).map(({ type, value }) => [type, value]));
  return Date.parse(`${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}Z`);
}

function startInMadrid(date: string, time: string) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error("La hora del plan no es válida.");
  const clock = Date.parse(date + "T" + time + ":00Z");
  // A civil time can have 0, 1 or 2 matching instants around a DST change.
  // Choose the first occurrence of an autumn overlap; reject the spring gap.
  const offsets = [clock - 24 * hour, clock, clock + 24 * hour].map((instant) => madridAsUtcTime(instant) - instant);
  const candidates = offsets.map((offset) => clock - offset).filter((instant) => madridAsUtcTime(instant) === clock);
  if (!candidates.length) throw new Error("Esa hora no existe por el cambio de hora en Madrid. Elige otra hora.");
  return new Date(Math.min(...candidates));
}

function escapeText(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/[\r\n]+/g, "\\n").replace(/([,;])/g, "\\$1")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
}

function fold(line: string) {
  const encoder = new TextEncoder();
  let bytes = 0;
  let result = "";
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (bytes + size > 75) {
      result += "\r\n ";
      bytes = 1; // continuation whitespace also counts toward the octet limit
    }
    result += char;
    bytes += size;
  }
  return result;
}

function eventFile(plan: ExportFamilyPlan, now: Date, reminder: boolean) {
  civilDate(plan.date);
  const start = plan.time ? "DTSTART:" + utcStamp(startInMadrid(plan.date, plan.time)) :
    "DTSTART;VALUE=DATE:" + plan.date.replaceAll("-", "");
  const end = plan.time && plan.endTime ? utcStamp(startInMadrid(plan.date, plan.endTime)) : undefined;
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//ToolHub//Calendario familiar//ES",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    "UID:" + encodeURIComponent(plan.id) + "@family-calendar.toolhub",
    "DTSTAMP:" + utcStamp(now),
    start,
    ...(end ? ["DTEND:" + end] : []),
    "SUMMARY:" + escapeText(plan.title),
    ...(!reminder ? ["DESCRIPTION:" + escapeText("Se encarga: " + audienceLabels[plan.audience])] : [
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "TRIGGER:-PT15M",
      "DESCRIPTION:Revisar si quedan recogidas sin cubrir",
      "END:VALARM",
    ]),
    "END:VEVENT",
    "END:VCALENDAR",
  ].map(fold).join("\r\n") + "\r\n";
}

/** Single event export; it does not subscribe or send invitations. RFC 5545. */
export function familyPlanIcs(plan: ExportFamilyPlan, now = new Date()): string {
  return eventFile(plan, now, false);
}

/** Optional one-time review alarm. It never schedules a recurring notification. */
export function sundayReviewIcs(date: string, now = new Date()): string {
  if (civilDate(date).getUTCDay() !== 0) throw new Error("Elige un domingo para el aviso.");
  return eventFile({
    id: "sunday-review-" + date,
    title: "Revisar pendientes familiares",
    date,
    time: "19:00",
    audience: "both",
  }, now, true);
}

function download(content: string, filename: string) {
  const url = URL.createObjectURL(new Blob([content], { type: "text/calendar;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  // Safari can start the download asynchronously, after the click returns.
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function downloadFamilyPlan(plan: ExportFamilyPlan) {
  download(familyPlanIcs(plan), `plan-familiar-${plan.date}.ics`);
}

export function downloadSundayReview(date: string) {
  download(sundayReviewIcs(date), `revision-familiar-${date}.ics`);
}
