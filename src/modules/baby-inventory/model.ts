export type Product = { id: string; category: string; name: string; size: string; stock: number; minimum: number };
export type Offer = {
  id: string; productId: string; shop: string; url: string; date: string; until: string;
  packs: number; unitsPerPack: number; freeUnits: number; price: number; shipping: number;
  gift: string; terms: string; regular: boolean; bought: boolean;
};
export type Inventory = { products: Product[]; offers: Offer[]; revision: string | null };
export const TOOL_ID = "baby-inventory";
export const emptyInventory: Inventory = { products: [], offers: [], revision: null };
export const productName = (p: Product) => [p.name, p.size && (p.category === "Pañales" ? "Talla " + p.size : p.size)].filter(Boolean).join(" · ");
export const units = (offer: Pick<Offer, "packs" | "unitsPerPack" | "freeUnits">) => offer.packs * offer.unitsPerPack + offer.freeUnits;
export const total = (offer: Pick<Offer, "price" | "shipping">) => offer.price + offer.shipping;
export const unitCost = (offer: OfferAmounts) => total(offer) / units(offer);
export const euros = (cents: number, precision = 2) =>
  new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", maximumFractionDigits: precision }).format(cents / 100);
export const today = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid" }).format(new Date());
export function dateLabel(date: string) {
  return date ? date.split("-").reverse().join("/") : "";
}
export function activity(offer: Pick<Offer, "date" | "until">, now = today()) {
  if (offer.date > now) return "Futura";
  if (!offer.until) return "Sin fecha fin";
  return offer.until < now ? "Caducada" : "Vigente";
}

export function estimate(offer: Offer, offers: Offer[]) {
  const cutoff = Date.parse(offer.date) - 180 * 86400000;
  const seen = new Set<string>();
  const entries = offers.filter(o => {
    if (o.id === offer.id || o.productId !== offer.productId || o.date > offer.date || Date.parse(o.date) < cutoff) return false;
    const key = [o.shop.toLowerCase(), o.date, o.regular, o.packs, o.unitsPerPack, o.freeUnits, o.price, o.shipping].join("|");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const regular = entries.filter(o => o.regular);
  const values = (regular.length ? regular : entries).map(unitCost).sort((a, b) => a - b);
  const n = values.length;
  if (!n) return null;
  const median = n % 2 ? values[(n - 1) / 2] : (values[n / 2 - 1] + values[n / 2]) / 2;
  const change = median ? (unitCost(offer) / median - 1) * 100 : null;
  return { median, change, count: n, regular: regular.length > 0, best: values[0] };
}

const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const int = (v: unknown, min: number, max: number) => typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
const str = (v: unknown, max: number, required = false) => typeof v === "string" && v.length <= max && (!required || !!v.trim());
const id = (v: unknown): v is string => typeof v === "string" && /^[a-zA-Z0-9-]{1,80}$/.test(v);
function date(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const time = Date.parse(v);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === v;
}
function url(v: unknown) {
  if (!str(v, 1200)) return false;
  if (v === "") return true;
  try {
    const link = new URL(v as string);
    return ["https:", "http:"].includes(link.protocol) && !link.username && !link.password;
  } catch { return false; }
}
export function validInventory(v: unknown): v is Inventory {
  if (!object(v) || !(v.revision === null || id(v.revision)) || !Array.isArray(v.products) || !Array.isArray(v.offers) || v.products.length > 250 || v.offers.length > 2500) return false;
  const products = new Set<string>();
  for (const p of v.products) {
    if (!object(p) || !id(p.id) || products.has(p.id) || !str(p.category, 40, true) || !str(p.name, 90, true) ||
        !str(p.size, 35, p.category === "Pañales") || !int(p.stock, 0, 1000000) || !int(p.minimum, 0, 1000000)) return false;
    products.add(p.id);
  }
  const offerIds = new Set<string>();
  for (const o of v.offers) {
    if (!object(o) || !id(o.id) || offerIds.has(o.id) || !id(o.productId) || !products.has(o.productId) ||
        !str(o.shop, 90, true) || !url(o.url) || !date(o.date) || (o.until !== "" && (!date(o.until) || o.until < o.date)) ||
        !int(o.packs, 1, 1000) || !int(o.unitsPerPack, 1, 10000) || !int(o.freeUnits, 0, 10000) ||
        !int(o.price, 0, 10000000) || !int(o.shipping, 0, 10000000) || !str(o.gift, 180) ||
        !str(o.terms, 260) || typeof o.regular !== "boolean" || typeof o.bought !== "boolean") return false;
    offerIds.add(o.id);
  }
  return true;
}

export type OfferAmounts = Pick<Offer, "packs" | "unitsPerPack" | "freeUnits" | "price" | "shipping">;

export function quickUnitPrice(price: string, quantity: string, shipping = "", freeUnits = "") {
  const money = (input: string) => {
    const s = input.trim();
    return /^\d{1,6}([.,]\d{1,2})?$/.test(s) ? Math.round(Number(s.replace(",", ".")) * 100) : NaN;
  };
  const count = (input: string) => {
    const s = input.trim();
    return /^\d{1,5}$/.test(s) ? Number(s) : NaN;
  };
  const paid = count(quantity);
  const extra = freeUnits.trim() ? count(freeUnits) : 0;
  const priceCents = money(price);
  const shipment = shipping.trim() ? money(shipping) : 0;
  if (!int(paid, 1, 10000) || !int(extra, 0, 10000) || !int(priceCents, 0, 10000000) || !int(shipment, 0, 10000000)) return null;
  const amounts: OfferAmounts = { packs: 1, unitsPerPack: paid, freeUnits: extra, price: priceCents, shipping: shipment };
  return { amounts, totalUnits: units(amounts), totalCents: total(amounts), centsPerUnit: unitCost(amounts) };
}
