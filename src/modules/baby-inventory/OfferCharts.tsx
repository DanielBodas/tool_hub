"use client";

import { useId, useState } from "react";
import { ChevronLeft, ChevronRight, LineChart, ShoppingBag, Store } from "lucide-react";
import { BabySectionHeading, BabySegments, BabySelector } from "./BabyControls";
import { InventoryEmpty } from "./InventoryVisuals";
import { dateLabel, euros, historyMedian, priceHistory, pricesByShop, purchaseHistory, shopOptions, type Offer } from "./model";

const tabs = [
  { id: "prices", title: "Evolución", icon: LineChart },
  { id: "shops", title: "Tiendas", icon: Store },
  { id: "purchases", title: "Compras", icon: ShoppingBag },
] as const;
export type ChartView = typeof tabs[number]["id"];
const number = new Intl.NumberFormat("es-ES");
const monthName = new Intl.DateTimeFormat("es-ES", { month: "short", timeZone: "UTC" });
const fullMonth = new Intl.DateTimeFormat("es-ES", { month: "long", year: "numeric", timeZone: "UTC" });

export function OfferCharts({ offers, productId, view, onChange, trendShop, onTrendShopChange }: {
  offers: Offer[]; productId: string; view: ChartView; onChange: (view: ChartView) => void;
  trendShop: string; onTrendShopChange: (shop: string) => void;
}) {
  if (!productId) return <><BabySectionHeading>Precios guardados</BabySectionHeading><InventoryEmpty mode="charts" /></>;
  return <div className="baby-insights">
    <BabySegments label="Elegir gráfica">
      {tabs.map(({ id, title, icon: Icon }) => <button key={id} type="button" className="baby-choice"
        aria-pressed={view === id} onClick={() => onChange(id)}><Icon size={16} aria-hidden="true" />{title}</button>)}
    </BabySegments>
    {view === "prices" ? <PriceTrend offers={offers} productId={productId} selectedShop={trendShop} onShopChange={onTrendShopChange} />
      : view === "shops" ? <ShopChart key={productId} shops={pricesByShop(offers, productId)} />
      : <PurchaseChart data={purchaseHistory(offers, productId)} />}
  </div>;
}

function ChartPanel({ title, note, children }: { title: string; note: string; children: React.ReactNode }) {
  const id = useId();
  return <section aria-labelledby={id} className="baby-panel baby-insight-card">
    <div><h2 id={id}>{title}</h2><p className="baby-insight-note">{note}</p></div>
    {children}
  </section>;
}

function ChartStat({ label, value, primary = false }: { label: string; value: string; primary?: boolean }) {
  return <div><dt>{label}</dt><dd className={primary ? "text-primary" : ""}>{value}</dd></div>;
}

function PriceTrend({ offers, productId, selectedShop, onShopChange }: {
  offers: Offer[]; productId: string; selectedShop: string; onShopChange: (shop: string) => void;
}) {
  const shops = shopOptions({ offers: offers.filter(offer => offer.productId === productId) });
  const selected = shops.find(shop => shop.localeCompare(selectedShop, "es", { sensitivity: "accent" }) === 0);
  const shop = selected ?? (shops.length === 1 ? shops[0] : "");
  const mixed = !shop && shops.length > 1;
  const { entries, count, best, undated } = priceHistory(offers, productId, shop);
  const latest = entries.at(-1);
  const median = historyMedian(entries);
  const dated = entries.length;
  const high = dated ? Math.max(...entries.map(p => p.cents)) : 0;
  const low = dated ? Math.min(...entries.map(p => p.cents)) : 0;
  const start = Date.parse(entries[0]?.date ?? "");
  const end = Date.parse(latest?.date ?? "");
  const x = (entry: (typeof entries)[number], index: number) => end > start
    ? 56 + 248 * (Date.parse(entry.date) - start) / (end - start)
    : dated > 1 ? 56 + 248 * index / (dated - 1) : 180;
  const y = (price: number) => high > low ? 111 - 84 * (price - low) / (high - low) : 69;
  const points = entries.map((entry, index) => ({ ...entry, x: x(entry, index), y: y(entry.cents) }));
  const guides = high === low ? [high] : [high, low];
  const note = !dated ? "El mínimo incluye precios sin fecha."
    : `€ por unidad · ${count > dated ? `últimos ${dated} de ${count}` : `${dated} ${dated === 1 ? "precio" : "precios"}`}`;

  return <ChartPanel title="Evolución del precio por unidad" note={note}>
    <BabySelector label="Tienda" aria-label="Tienda de la evolución" value={shop} onChange={event => onShopChange(event.target.value)}>
      {shops.length > 1 && <option value="">Todas las tiendas</option>}
      {shops.map(name => <option key={name} value={name}>{name}</option>)}
    </BabySelector>
    <dl className="baby-insight-stats">
      <ChartStat label="Último por fecha" value={latest ? euros(latest.cents, 4) : "—"} primary />
      <ChartStat label="Mediana gráfica" value={median !== null ? euros(median, 4) : "—"} />
      <ChartStat label={shop ? "Mínimo tienda" : "Mínimo histórico"} value={best !== null ? euros(best, 4) : "—"} />
    </dl>
    {!latest ? <p className="baby-insight-note">Estas ofertas no tienen fecha. Sus precios sí cuentan por tienda.</p>
      : dated === 1 ? <p className="baby-insight-note">Solo hay un precio guardado con fecha para este producto.</p> : <>
      <svg viewBox="0 0 320 145" role="img" aria-label="Evolución del precio por unidad" className="baby-trend">
        {guides.map(price => <g key={price}>
          <line x1="52" x2="312" y1={y(price)} y2={y(price)} stroke="currentColor" opacity=".17" />
          <text x="50" y={y(price) + 3} textAnchor="end" className="fill-muted-foreground text-[11px]">{euros(price, 4)}</text>
        </g>)}
        {!mixed && <polygon points={` ${points[0].x},117 ${points.map(p => `${p.x},${p.y}`).join(" ")} ${points.at(-1)!.x},117`} className="fill-primary/10" />}
        {median !== null && high > low && <line x1="52" x2="312" y1={y(median)} y2={y(median)} strokeDasharray="4 3" className="stroke-muted-foreground" opacity=".65" />}
        {!mixed && <polyline points={points.map(p => `${p.x},${p.y}`).join(" ")} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" className="text-primary" />}
        {points.map((p, index) => <circle key={p.id} cx={p.x} cy={p.y} r={index === points.length - 1 ? 4 : 2.7} className="fill-primary">
          <title>{dateLabel(p.date)} · {p.shop}: {euros(p.cents, 4)} / ud.</title>
        </circle>)}
        <text x="56" y="138" className="fill-muted-foreground text-[11px]">{dateLabel(entries[0].date)}</text>
        {end !== start && <text x="304" y="138" textAnchor="end" className="fill-muted-foreground text-[11px]">{dateLabel(latest.date)}</text>}
      </svg>
      <ul className="sr-only" aria-label="Precios de la gráfica">{entries.map(p => <li key={p.id}>{dateLabel(p.date)}, {p.shop}, {euros(p.cents, 4)} por unidad</li>)}</ul>
    </>}
    {latest && (undated > 0 || (dated > 1 && (mixed || high > low))) && <p className="baby-insight-note">
      {dated > 1 && mixed ? "Cada punto es una oferta. Elige una tienda para ver su evolución."
        : dated > 1 && high > low ? "Línea discontinua: mediana." : ""} {undated > 0 && `${undated} sin fecha, fuera de la gráfica.`}
    </p>}
  </ChartPanel>;
}

function ShopChart({ shops }: { shops: ReturnType<typeof pricesByShop> }) {
  const [page, setPage] = useState(0);
  const pageSize = 3;
  const pages = Math.ceil(shops.length / pageSize);
  const current = Math.min(page, Math.max(0, pages - 1));
  const cheapest = shops[0]?.best ?? 0;
  const max = shops.at(-1)?.best ?? 0;
  return <ChartPanel title="Mejor precio por tienda" note="Precios guardados por ti, no precios actuales.">
    <ul className="baby-chart-shops">
      {shops.slice(current * pageSize, (current + 1) * pageSize).map((shop, index) => {
        const first = index === 0 && current === 0;
        const delta = cheapest > 0 ? Math.round((shop.best / cheapest - 1) * 100) : null;
        return <li key={shop.shop}>
          <div className="flex items-baseline justify-between gap-2 text-sm"><span className="min-w-0 wrap-anywhere font-semibold">{shop.shop}</span><strong className="shrink-0 tabular-nums">{euros(shop.best, 4)} / ud.</strong></div>
          <div className="baby-chart-track" aria-hidden="true"><div className={first ? "bg-primary" : "bg-primary/45"}
            style={{ width: `${max ? shop.best / max * 100 : 0}%` }} /></div>
          <p className="flex flex-wrap justify-between gap-x-2 text-[11px] text-muted-foreground">
            <time dateTime={shop.date || undefined}>{dateLabel(shop.date)}</time>
            <span>{first ? "Mejor registrado" : delta && delta > 0 ? `+${delta}% vs. mínimo` : `${shop.count} ${shop.count === 1 ? "precio" : "precios"}`}</span>
          </p>
        </li>;
      })}
    </ul>
    {pages > 1 && <div className="baby-chart-pagination">
      <button className="baby-icon-button" type="button" aria-label="Tiendas anteriores" disabled={current === 0} onClick={() => setPage(current - 1)}><ChevronLeft size={17} aria-hidden="true" /></button>
      <p className="baby-insight-note" aria-live="polite">{current * pageSize + 1}–{Math.min((current + 1) * pageSize, shops.length)} de {shops.length} tiendas</p>
      <button className="baby-icon-button" type="button" aria-label="Más tiendas" disabled={current + 1 >= pages} onClick={() => setPage(current + 1)}><ChevronRight size={17} aria-hidden="true" /></button>
    </div>}
  </ChartPanel>;
}

function PurchaseChart({ data }: { data: ReturnType<typeof purchaseHistory> }) {
  const { months, count, knownUnits, unknownUnits, undated } = data;
  const max = Math.max(...months.map(m => m.units));
  const hasRecentPurchases = months.some(m => m.purchases);
  return <ChartPanel title="Unidades compradas por mes" note="Últimos 6 meses · según la fecha de la oferta">
    <dl className="baby-insight-stats">
      <ChartStat label="Compras totales" value={number.format(count)} />
      <ChartStat label="Unidades registradas" value={knownUnits === 0 && unknownUnits ? "—" : number.format(knownUnits)} primary />
    </dl>
    {hasRecentPurchases ? <ul className="baby-purchase-chart" aria-label="Compras de los últimos seis meses">
      {months.map(({ month, units, unknown }) => {
        const date = new Date(`${month}-01T00:00:00Z`);
        return <li key={month} className="baby-purchase-column">
          <span className="sr-only">{fullMonth.format(date)}: {number.format(units)} unidades registradas{unknown ? `, ${unknown} sin cantidad` : ""}</span>
          <span aria-hidden="true" className="baby-purchase-amount">{units ? number.format(units) : unknown ? "?" : "0"}</span>
          <span aria-hidden="true" className="baby-purchase-track"><span style={{ height: units && max ? `max(4px, ${units / max * 100}%)` : "0" }} /></span>
          <time dateTime={month} aria-hidden="true">{monthName.format(date).replace(/\.$/, "")}</time>
        </li>;
      })}
    </ul> : <p className="baby-insight-note">{count ? "No hay compras fechadas en estos seis meses." : "Marca una oferta como comprada para verla aquí."}</p>}
    {(undated > 0 || unknownUnits > 0) && <p className="baby-insight-note">
      {undated > 0 && `${undated} sin fecha no aparecen por mes.`} {unknownUnits > 0 && `${unknownUnits} sin cantidad no suman unidades.`}
    </p>}
  </ChartPanel>;
}
