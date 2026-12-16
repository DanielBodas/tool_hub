import { namedProduct, productName, quickUnitPrice, registerShop, total, units, type Inventory, type Offer } from "./model.ts";

export type HistoryRow = { line: number; product: string; shop: string; quantity: number; price: number; terms: string };

const key = (name: string) => name.trim().replace(/\s+/g, " ").normalize("NFC").toLocaleLowerCase("es");
const priceText = (raw: string) => raw.replace(/€|\s/g, "");
const offerKey = (offer: Offer) => [offer.productId, key(offer.shop), offer.date, units(offer), total(offer), offer.terms].join("\t");

export function parseHistory(text: string) {
  const rows: HistoryRow[] = [];
  const invalid: number[] = [];
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter(line => line.trim());
  if (lines.length > 251) return { rows, invalid, error: "El archivo solo puede contener hasta 250 ofertas." };
  for (const [index, raw] of lines.entries()) {
    const [product = "", shop = "", quantity = "", price = "", , comment = ""] = raw.split("\t").map(cell => cell.trim());
    if (index === 0 && /^(modelo|producto)$/i.test(product) && /^tienda$/i.test(shop)) continue;
    const calculation = quickUnitPrice(priceText(price), quantity);
    if (!product || !shop || !calculation || product.length > 90 || shop.length > 90 || comment.length > 260) {
      invalid.push(index + 1);
      continue;
    }
    rows.push({line:index + 1, product, shop, quantity:calculation.totalUnits, price:calculation.totalCents, terms:comment});
  }
  return { rows, invalid, error: "" };
}

export function prepareHistory(inventory: Inventory, rows: HistoryRow[], makeId: () => string) {
  const products = [...inventory.products];
  let shops = inventory.shops ?? [];
  const offers = [...inventory.offers];
  const known = new Set(offers.map(offerKey));
  let duplicates = 0;
  let added = 0;
  const rejected: number[] = [];
  for (const row of rows) {
    const shop = registerShop(shops, row.shop);
    const match = products.find(p => !p.archived && key(productName(p)) === key(row.product));
    const product = match ?? namedProduct(products, row.product, makeId()).product;
    if (!shop || !product || offers.length >= 2500) { rejected.push(row.line); continue; }
    const candidate: Offer = {
      id: makeId(), productId: product.id, shop: shop.name, date: "", until: "", url: "",
      packs: 1, unitsPerPack: row.quantity, freeUnits: 0, price: row.price, shipping: 0,
      gift: "", terms: row.terms, regular: false, bought: false, historical: true,
    };
    const signature = offerKey(candidate);
    if (known.has(signature)) { duplicates++; continue; }
    if (!match) products.push(product);
    shops = shop.shops;
    known.add(signature);
    offers.push(candidate);
    added++;
  }
  return { inventory: { ...inventory, products, shops, offers }, duplicates, rejected, added };
}
