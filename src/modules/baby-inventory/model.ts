export type Measure = "unit" | "volume";
export type QuantityUnit = "ud" | "ml" | "L";
type Measured = { measure?: Measure };
export const measureOf = (value?: Measured): Measure => value?.measure ?? "unit";
export const quantityMeasure = (unit: QuantityUnit): Measure => unit === "ud" ? "unit" : "volume";
export const defaultQuantityUnit = (value?: Measured): QuantityUnit => measureOf(value) === "volume" ? "L" : "ud";
export const priceUnit = (value?: Measured) => measureOf(value) === "volume" ? "L" : "ud.";
export const priceBasis = (value?: Measured) => measureOf(value) === "volume" ? "litro" : "unidad";
export const maxOfferQuantity = (value?: Measured) => measureOf(value) === "volume" ? 1_000_000 : 10_000;

// Volumes are stored in whole millilitres; display and prices use litres.
export function parseQuantity(raw: string, unit: QuantityUnit, min = 1, max = 1_000_000) {
  const clean = raw.trim();
  if (!(unit === "L" ? /^\d{1,7}([.,]\d{1,3})?$/.test(clean) : /^\d{1,7}$/.test(clean))) return NaN;
  const value = Math.round(Number(clean.replace(",", ".")) * (unit === "L" ? 1000 : 1));
  return Number.isSafeInteger(value) && value >= min && value <= max ? value : NaN;
}
export const quantityInputValue = (quantity: number, unit: QuantityUnit) =>
  String(unit === "L" ? quantity / 1000 : quantity).replace(".", ",");
export function quantityLabel(quantity: number, value?: Measured) {
  const volume = measureOf(value) === "volume";
  const amount = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 3 }).format(volume ? quantity / 1000 : quantity);
  return `${amount} ${volume ? "L" : "ud."}`;
}
export function changeQuantityUnit(raw: string, previous: QuantityUnit, next: QuantityUnit) {
  if (previous === next) return raw;
  if (quantityMeasure(previous) !== quantityMeasure(next)) return "";
  const quantity = parseQuantity(raw, previous, 0, Number.MAX_SAFE_INTEGER);
  return Number.isFinite(quantity) ? quantityInputValue(quantity, next) : "";
}

export type Product = Measured & { id: string; category: string; name: string; size: string; stock: number; minimum: number; archived?: boolean };
export type Offer = Measured & {
  id: string; productId: string; shop: string; url: string; date: string; until: string;
  packs: number; unitsPerPack: number; freeUnits: number; price: number; shipping: number;
  gift: string; terms: string; regular: boolean; bought: boolean; boughtUnits?: number; historical?: boolean;
};
export type Inventory = { products: Product[]; offers: Offer[]; shops?: string[]; revision: string | null };
export const TOOL_ID = "baby-inventory";
export const emptyInventory: Inventory = { products: [], offers: [], shops: [], revision: null };
export const productName = (p: Product) => [p.name, p.size && (p.category === "Pañales" ? "Talla " + p.size : p.size)].filter(Boolean).join(" · ");
export const units = (offer: Pick<Offer, "packs" | "unitsPerPack" | "freeUnits">) => offer.packs * offer.unitsPerPack + offer.freeUnits;
const cleanShop = (name: string) => name.trim().replace(/\s+/g, " ").normalize("NFC");
const shopKey = (name: string) => cleanShop(name).toLocaleLowerCase("es");
export const MAX_SAVED_SHOPS = 250;

export function shopOptions({ shops = [], offers }: Pick<Inventory, "shops" | "offers">) {
  const names = new Map<string, string>();
  for (const raw of [...shops, ...offers.map(offer => offer.shop)]) {
    const name = cleanShop(raw);
    if (name && !names.has(shopKey(name))) names.set(shopKey(name), name);
  }
  return [...names.values()].sort((a, b) => a.localeCompare(b, "es"));
}

export function registerShop(shops: string[], input: string) {
  const name = cleanShop(input);
  const existing = shops.find(shop => shopKey(shop) === shopKey(name));
  if (existing) return { name: existing, shops };
  if (!name || name.length > 90 || shops.length >= MAX_SAVED_SHOPS) return null;
  return { name, shops: [...shops, name] };
}

export function pricesByShop(offers: Offer[], productId: string) {
  const grouped = new Map<string, { shop: string; best: number; date: string; count: number }>();
  for (const offer of offers) {
    if (offer.productId !== productId) continue;
    const key = shopKey(offer.shop);
    const previous = grouped.get(key);
    const cents = unitCost(offer);
    if (!previous || cents < previous.best || (cents === previous.best && offer.date > previous.date)) {
      grouped.set(key, { shop: cleanShop(offer.shop), best: cents, date: offer.date, count: (previous?.count ?? 0) + 1 });
    } else {
      previous.count += 1;
    }
  }
  return [...grouped.values()].sort((a, b) => a.best - b.best || a.shop.localeCompare(b.shop, "es"));
}

export function calculatorHistory(offers: Offer[], productId: string) {
  let latest: Offer | null = null;
  let best: Offer | null = null;
  for (const offer of offers) {
    if (offer.productId !== productId) continue;
    latest = offer; // The newest entry can have an earlier offer date.
    if (!best || unitCost(offer) <= unitCost(best)) best = offer;
  }
  return best && latest ? { best, latest } : null;
}

const cleanProductName = (name: string) => name.trim().replace(/\s+/g, " ").normalize("NFC");

export function namedProduct(products: Product[], name: string, id: string, existing?: Product, measure: Measure = measureOf(existing)) {
  const normalized = cleanProductName(name);
  if (!normalized || normalized.length > 90) return { error: "Introduce un nombre de hasta 90 caracteres." } as const;
  const product: Product = existing ? { ...existing, name: normalized } : { id, name: normalized, category: "Productos", size: "", stock: 0, minimum: 0 };
  if (measure === "volume" || existing?.measure !== undefined) product.measure = measure;
  const display = cleanProductName(productName(product)).toLocaleLowerCase("es");
  if (products.some(p => !p.archived && p.id !== product.id && cleanProductName(productName(p)).toLocaleLowerCase("es") === display)) {
    return { error: "Ya tienes un producto con ese nombre." } as const;
  }
  if (!existing && products.length >= 250) return { error: "El catálogo admite hasta 250 productos." } as const;
  return { product } as const;
}

export function stockStatus({ stock, minimum }: Pick<Product, "stock" | "minimum">) {
  return stock === 0 ? "Sin stock" : stock <= minimum ? "Reponer" : null;
}

export function removeProduct(inventory: Inventory, productId: string): Inventory | null {
  const product = inventory.products.find(p => p.id === productId);
  if (!product || product.archived) return null;
  const keepHistory = inventory.offers.some(o => o.productId === productId);
  const products = keepHistory
    ? inventory.products.map(p => p.id === productId ? { ...p, stock: 0, archived: true } : p)
    : inventory.products.filter(p => p.id !== productId);
  return { ...inventory, products };
}

export function removeOffer(inventory: Inventory, offerId: string): Inventory | null {
  const offer = inventory.offers.find(o => o.id === offerId);
  if (!offer) return null;
  const offers = inventory.offers.filter(o => o.id !== offerId);
  const products = offers.some(o => o.productId === offer.productId)
    ? inventory.products
    : inventory.products.filter(p => p.id !== offer.productId || !p.archived);
  return { ...inventory, offers, products };
}

export function priceHistory(offers: Offer[], productId: string, shop = "") {
  const filter = shopKey(shop);
  const all = offers.filter(o => o.productId === productId && (!filter || shopKey(o.shop) === filter));
  const ordered = all.filter(o => o.date).sort((a, b) => a.date.localeCompare(b.date));
  return {
    entries: ordered.slice(-12).map(offer => ({ id: offer.id, date: offer.date, shop: offer.shop, cents: unitCost(offer) })),
    count: ordered.length,
    undated: all.length - ordered.length,
    best: all.length ? Math.min(...all.map(unitCost)) : null,
  };
}

export function historyMedian(entries: { cents: number }[]) {
  const values = entries.map(entry => entry.cents).sort((a, b) => a - b);
  const mid = Math.floor(values.length / 2);
  if (!values.length) return null;
  return values.length % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2;
}

export function purchaseHistory(offers: Offer[], productId: string, now = today()) {
  const [year, month] = now.split("-").map(Number);
  const months = Array.from({ length: 6 }, (_, index) => ({
    month: new Date(Date.UTC(year, month - 6 + index, 1)).toISOString().slice(0, 7),
    units: 0,
    purchases: 0,
    unknown: 0,
  }));
  let count = 0;
  let knownUnits = 0;
  let unknownUnits = 0;
  let undated = 0;
  for (const offer of offers) {
    if (!offer.bought || offer.productId !== productId) continue;
    count++;
    if (offer.boughtUnits === undefined) unknownUnits++;
    else knownUnits += offer.boughtUnits;
    if (!offer.date) undated++;
    if (offer.date > now) continue;
    const bucket = months.find(entry => entry.month === offer.date.slice(0, 7));
    if (bucket) {
      bucket.purchases++;
      if (offer.boughtUnits === undefined) bucket.unknown++;
      else bucket.units += offer.boughtUnits;
    }
  }
  return { months, count, knownUnits, unknownUnits, undated };
}

export function undoPurchase(inventory: Inventory, offerId: string, withdraw: number): Inventory | null {
  const offer = inventory.offers.find(o => o.id === offerId);
  const product = inventory.products.find(p => p.id === offer?.productId);
  if (!offer?.bought || !product || !Number.isInteger(withdraw) || withdraw < 0 ||
      withdraw > Math.min(offer.boughtUnits ?? product.stock, product.stock)) return null;
  return {
    ...inventory,
    products: inventory.products.map(p => p.id === product.id ? { ...p, stock: p.stock - withdraw } : p),
    offers: inventory.offers.map(o => o.id === offer.id ? { ...o, bought: false, boughtUnits: undefined } : o),
  };
}

export const total = (offer: Pick<Offer, "price" | "shipping">) => offer.price + offer.shipping;
export const unitCost = (offer: OfferAmounts) => total(offer) / (units(offer) / (measureOf(offer) === "volume" ? 1000 : 1));
export const euros = (cents: number, precision = 2) =>
  new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", maximumFractionDigits: precision }).format(cents / 100);
export const today = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid" }).format(new Date());
export function dateLabel(date: string) {
  return date ? date.split("-").reverse().join("/") : "Sin fecha";
}
export function activity(offer: Pick<Offer, "date" | "until">, now = today()) {
  if (!offer.date) return "Sin fecha";
  if (offer.date > now) return "Futura";
  if (!offer.until) return "Sin fecha fin";
  return offer.until < now ? "Caducada" : "Vigente";
}

export function estimate(offer: OfferAmounts & Pick<Offer, "date" | "productId"> & { id?: string }, offers: Offer[]) {
  const cutoff = Date.parse(offer.date) - 180 * 86400000;
  const seen = new Set<string>();
  const entries = offers.filter(o => {
    if (measureOf(o) !== measureOf(offer) || !o.date || !offer.date || o.id === offer.id || o.productId !== offer.productId || o.date > offer.date || Date.parse(o.date) < cutoff) return false;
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
  if (v.shops !== undefined) {
    if (!Array.isArray(v.shops) || v.shops.length > MAX_SAVED_SHOPS) return false;
    const keys = new Set<string>();
    for (const name of v.shops) {
      if (typeof name !== "string" || !str(name, 90, true) || name !== cleanShop(name) || keys.has(shopKey(name))) return false;
      keys.add(shopKey(name));
    }
  }
  const products = new Map<string, Measure>();
  for (const p of v.products) {
    if (!object(p) || !id(p.id) || products.has(p.id) || !str(p.category, 40, true) || !str(p.name, 90, true) ||
        (p.measure !== undefined && p.measure !== "unit" && p.measure !== "volume") || !str(p.size, 35, p.category === "Pañales") || !int(p.stock, 0, 1000000) || !int(p.minimum, 0, 1000000) ||
        (p.archived !== undefined && typeof p.archived !== "boolean")) return false;
    products.set(p.id, p.measure === "volume" ? "volume" : "unit");
  }
  const offerIds = new Set<string>();
  for (const o of v.offers) {
    if (!object(o) || !id(o.id) || offerIds.has(o.id) || !id(o.productId) || !products.has(o.productId) ||
        (o.measure !== undefined && o.measure !== "unit" && o.measure !== "volume") || (o.measure ?? "unit") !== products.get(o.productId) || !str(o.shop, 90, true) || !url(o.url) || (!date(o.date) && !(o.date === "" && o.historical === true)) ||
        (o.historical !== undefined && typeof o.historical !== "boolean") ||
        (o.until !== "" && (!o.date || !date(o.until) || o.until < o.date)) ||
        !int(o.packs, 1, 1000) || !int(o.unitsPerPack, 1, o.measure === "volume" ? 1000000 : 10000) || !int(o.freeUnits, 0, o.measure === "volume" ? 1000000 : 10000) ||
        !int(o.price, 0, 10000000) || !int(o.shipping, 0, 10000000) || !str(o.gift, 180) ||
        !str(o.terms, 260) || typeof o.regular !== "boolean" || typeof o.bought !== "boolean" ||
        (o.boughtUnits !== undefined && (!o.bought || !int(o.boughtUnits, 1, 1000000)))) return false;
    offerIds.add(o.id);
  }
  return true;
}

export type OfferAmounts = Pick<Offer, "measure" | "packs" | "unitsPerPack" | "freeUnits" | "price" | "shipping">;

export function quickUnitPrice(price: string, quantity: string, quantityUnit: QuantityUnit = "ud") {
  const format = price.trim();
  const count = quantity.trim();
  const priceCents = /^\d{1,6}([.,]\d{1,2})?$/.test(format) ? Math.round(Number(format.replace(",", ".")) * 100) : NaN;
  const measure = quantityMeasure(quantityUnit);
  const quantityTotal = parseQuantity(count, quantityUnit, 1, maxOfferQuantity({ measure }));
  if (!Number.isFinite(quantityTotal) || !int(priceCents, 0, 10000000)) return null;
  const amounts: OfferAmounts = { ...(measure === "volume" ? { measure } : {}), packs: 1, unitsPerPack: quantityTotal, freeUnits: 0, price: priceCents, shipping: 0 };
  return { amounts, totalUnits: units(amounts), totalCents: total(amounts), centsPerUnit: unitCost(amounts) };
}
