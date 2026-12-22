export const states = ["En uso", "En reclamación", "Devuelto"];
export const defaults = { days: "", months: "", notice: "7", version: 0 };
export type Settings = typeof defaults;
export function product() {
  return {
    name: "",
    price: "",
    serial: "",
    until: "",
    warranty: "",
    status: states[0],
    notes: "",
  };
}
export type Item = ReturnType<typeof product>;
export function blank(date: string) {
  return {
    id: "",
    version: 0,
    shop: "",
    reference: "",
    date,
    delivery: "",
    items: [product()],
    file: "",
  };
}
export type Ticket = ReturnType<typeof blank>;
export const iso = (d: Date) => d.toISOString().slice(0, 10);
export function valid(s: string) {
  return (
    typeof s === "string" &&
    /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    iso(new Date(s)) === s
  );
}
export function shift(start: string, n: string, months = false) {
  if (!n || !valid(start)) return "";
  const d = new Date(start);
  if (months) {
    const day = d.getUTCDate();
    d.setUTCMonth(d.getUTCMonth() + Number(n) + 1, 0);
    d.setUTCDate(Math.min(day, d.getUTCDate()));
  } else d.setUTCDate(d.getUTCDate() + Number(n));
  return iso(d);
}
export function remaining(date: string, today: string) {
  return date ? (Date.parse(date) - Date.parse(today)) / 86400000 : Infinity;
}
export function checkSettings(s: Settings) {
  return ["days", "months", "notice"].every((k) => {
    const v = s[k as keyof Settings];
    return (
      typeof v === "string" &&
      ((k !== "notice" && v === "") || /^\d{1,3}$/.test(v))
    );
  });
}
export function checkTicket(t: Ticket) {
  const short = (s: string) => typeof s === "string" && s.length <= 150;
  const title = (s: string) => short(s) && !!s.trim();
  const start = t.delivery || t.date;
  const deadline = (s: string) => s === "" || (valid(s) && s >= start);
  return (
    title(t.shop) &&
    short(t.reference) &&
    (t.date === "" || valid(t.date)) &&
    (t.delivery === "" || (valid(t.delivery) && t.delivery >= t.date)) &&
    Array.isArray(t.items) &&
    t.items.length > 0 &&
    t.items.length <= 50 &&
    t.items.every(
      (i) =>
        i &&
        title(i.name) &&
        short(i.serial) &&
        typeof i.notes === "string" &&
        i.notes.length <= 1500 &&
        states.includes(i.status) &&
        deadline(i.until) &&
        deadline(i.warranty) &&
        typeof i.price === "string" &&
        (!i.price || /^\d{1,8}([.,]\d{1,2})?$/.test(i.price)),
    )
  );
}
