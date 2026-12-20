"use client";

import { useEffect, useId, useRef, useState } from "react";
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
  if (!productId) return <div className="baby-insights baby-insights-empty"><BabySectionHeading>Precios guardados</BabySectionHeading><InventoryEmpty mode="charts" /></div>;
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
  const hasPlot = dated > 0;
  const plot = useRef<HTMLDivElement>(null);
  const [{ width, height }, setSize] = useState({ width: 320, height: 145 });
  useEffect(() => {
    const node = plot.current;
    if (!node || !hasPlot) return;
    const measure = () => {
      const width = node.clientWidth;
      const height = node.clientHeight;
      if (width && height) setSize(size => size.width === width && size.height === height ? size : { width, height });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasPlot]);
  const high = dated ? Math.max(...entries.map(p => p.cents)) : 0;
  const low = dated ? Math.min(...entries.map(p => p.cents)) : 0;
  const start = Date.parse(entries[0]?.date ?? "");
  const end = Date.parse(latest?.date ?? "");
  const longestPrice = Math.max(euros(high, 4).length, euros(low, 4).length);
  const left = Math.max(50, Math.ceil(longestPrice * 6.4) + 10);
  const right = Math.max(left + 8, width - 12);
  const top = 23;
  const bottom = height - 31;
  const x = (entry: (typeof entries)[number], index: number) => end > start
    ? left + (right - left) * (Date.parse(entry.date) - start) / (end - start)
    : dated > 1 ? left + (right - left) * index / (dated - 1) : (left + right) / 2;
  const y = (price: number) => high > low
    ? bottom - (bottom - top) * (price - low) / (high - low)
    : (bottom + top) / 2;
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
    {!latest ? <div className="baby-insight-empty">Estas ofertas no tienen fecha. Sus precios sí cuentan por tienda.</div> : <>
      <div className="baby-trend-plot" ref={plot}>
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Evolución del precio por unidad" className="baby-trend">
          {guides.map(price => <g key={price}>
            <line x1={left - 3} x2={right + 3} y1={y(price)} y2={y(price)} stroke="currentColor" opacity=".17" />
            <text x={left - 6} y={y(price) + 4} textAnchor="end" className="fill-muted-foreground text-[11px]">{euros(price, 4)}</text>
          </g>)}
          {!mixed && dated > 1 && <polygon points={`${points[0].x},${bottom + 7} ${points.map(p => `${p.x},${p.y}`).join(" ")} ${points.at(-1)!.x},${bottom + 7}`} className="fill-primary/10" />}
          {median !== null && high > low && <line x1={left - 3} x2={right + 3} y1={y(median)} y2={y(median)} strokeDasharray="4 3" className="stroke-muted-foreground" opacity=".65" />}
          {!mixed && dated > 1 && <polyline points={points.map(p => `${p.x},${p.y}`).join(" ")} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" className="text-primary" />}
          {points.map((p, index) => <circle key={p.id} cx={p.x} cy={p.y} r={index === points.length - 1 ? 4 : 2.7} className="fill-primary">
            <title>{dateLabel(p.date)} · {p.shop}: {euros(p.cents, 4)} / ud.</title>
          </circle>)}
          <text x={dated === 1 ? (left + right) / 2 : left} y={height - 10} textAnchor={dated === 1 ? "middle" : "start"} className="fill-muted-foreground text-[11px]">{dateLabel(entries[0].date)}</text>
          {end !== start && <text x={right} y={height - 10} textAnchor="end" className="fill-muted-foreground text-[11px]">{dateLabel(latest.date)}</text>}
        </svg>
      </div>
      <ul className="sr-only" aria-label="Precios de la gráfica">{entries.map(p => <li key={p.id}>{dateLabel(p.date)}, {p.shop}, {euros(p.cents, 4)} por unidad</li>)}</ul>
    </>}
    {latest && (dated === 1 || undated > 0 || mixed || high > low) && <p className="baby-insight-note">
      {dated === 1 ? `Solo hay un precio guardado con fecha para ${shop ? "esta tienda" : "este producto"}.`
        : mixed ? "Cada punto es una oferta. Elige una tienda para ver su evolución."
        : high > low ? "Línea discontinua: mediana." : ""} {undated > 0 && `${undated} sin fecha, fuera de la gráfica.`}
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
    </ul> : <div className="baby-insight-empty">{count ? "No hay compras fechadas en estos seis meses." : "Marca una oferta como comprada para verla aquí."}</div>}
    {(undated > 0 || unknownUnits > 0) && <p className="baby-insight-note">
      {undated > 0 && `${undated} sin fecha no aparecen por mes.`} {unknownUnits > 0 && `${unknownUnits} sin cantidad no suman unidades.`}
    </p>}
  </ChartPanel>;
}
