"use client";

import { useId, useState } from "react";
import { Activity, Plus, Store } from "lucide-react";
import { InventoryEmpty } from "./InventoryVisuals";
import { dateLabel, euros, priceHistory, pricesByShop, productName, type Offer, type Product } from "./model";

export function OfferCharts({ offers, products, onNewOffer, busy }: { offers: Offer[]; products: Product[]; onNewOffer: () => void; busy: boolean }) {
  const [picked, setPicked] = useState("");
  const id = useId();
  const recorded = new Set(offers.map(o => o.productId));
  const options = products.filter(p => recorded.has(p.id));
  const current = options.find(p => p.id === picked) ?? options[0];
  const { entries, count, best, undated } = priceHistory(offers, current?.id ?? "");
  const latest = entries.at(-1);
  const shops = pricesByShop(offers, current?.id ?? "");
  if (!current || best === null) return <InventoryEmpty mode="charts" action={
    <button type="button" disabled={busy} onClick={onNewOffer} data-return-focus="new-offer" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-3 text-sm font-bold text-primary-foreground"><Plus size={16} aria-hidden="true" />Nueva oferta</button>
  } />;

  const high = Math.max(...entries.map(p => p.cents));
  const low = Math.min(...entries.map(p => p.cents));
  const dateStart = Date.parse(entries[0]?.date ?? "");
  const dateEnd = Date.parse(latest?.date ?? "");
  const x = (entry: (typeof entries)[number], index: number) => dateEnd > dateStart
    ? 56 + 248 * (Date.parse(entry.date) - dateStart) / (dateEnd - dateStart)
    : entries.length > 1 ? 56 + 248 * index / (entries.length - 1) : 180;
  const y = (price: number) => high > low ? 82 - 64 * (price - low) / (high - low) : 50;
  const points = entries.map((entry, index) => ({ ...entry, x: x(entry, index), y: y(entry.cents) }));
  const guides = high === low ? [high] : [high, low];

  return <div className="space-y-2">
    <label className="flex items-center gap-2 rounded-xl border border-border bg-card px-2">
      <span className="shrink-0 text-xs font-semibold text-muted-foreground" aria-hidden="true">Producto</span>
      <span className="sr-only">Producto de la gráfica</span>
      <select value={current.id} onChange={event => setPicked(event.target.value)} className="min-h-11 w-full min-w-0 truncate bg-card px-1 text-base font-semibold">
        {options.map(p => <option key={p.id} value={p.id}>{productName(p)}</option>)}
      </select>
    </label>
    <section className="space-y-2 rounded-2xl border border-border bg-card p-3" aria-labelledby={id}>
    <h2 id={id} className="flex items-center gap-1.5 text-sm font-bold"><Activity size={16} className="text-primary" aria-hidden="true" />Evolución del precio por unidad</h2>
    <dl className="grid grid-cols-2 divide-x divide-border rounded-xl bg-muted/50 py-1.5 text-center">
      <div><dt className="text-xs text-muted-foreground">Último por fecha</dt><dd className="font-black tabular-nums text-primary">{latest ? euros(latest.cents, 4) : "—"}</dd></div>
      <div><dt className="text-xs text-muted-foreground">Mejor guardado</dt><dd className="font-black tabular-nums">{euros(best, 4)}</dd></div>
    </dl>
    {!latest ? <p className="text-center text-xs text-muted-foreground">Estas ofertas no tienen fecha. Sus precios sí cuentan por tienda.</p> : entries.length === 1 ? <p className="text-center text-xs text-muted-foreground">Solo hay un precio guardado para este producto.</p> : <>
      <svg viewBox="0 0 320 112" role="img" aria-label="Evolución del precio por unidad" className="mx-auto block w-full max-w-[460px] overflow-hidden">
        {guides.map(price => <g key={price}>
          <line x1="52" x2="312" y1={y(price)} y2={y(price)} stroke="currentColor" opacity=".17" />
          <text x="50" y={y(price) + 3} textAnchor="end" className="fill-muted-foreground text-[11px]">{euros(price, 4)}</text>
        </g>)}
        <polyline points={points.map(p => `${p.x},${p.y}`).join(" ")} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" className="text-primary" />
        {points.map((p, index) => <circle key={p.id} cx={p.x} cy={p.y} r={index === points.length - 1 ? 4 : 2.7} className="fill-primary">
          <title>{dateLabel(p.date)} · {p.shop}: {euros(p.cents, 4)} / ud.</title>
        </circle>)}
        <text x="56" y="106" className="fill-muted-foreground text-[11px]">{dateLabel(entries[0].date)}</text>
        {dateEnd !== dateStart && <text x="304" y="106" textAnchor="end" className="fill-muted-foreground text-[11px]">{dateLabel(latest.date)}</text>}
      </svg>
      <ul className="sr-only" aria-label="Precios de la gráfica">{entries.map(p => <li key={p.id}>{dateLabel(p.date)}, {p.shop}, {euros(p.cents, 4)} por unidad</li>)}</ul>
      {count > entries.length && <p className="text-center text-xs text-muted-foreground">Últimos {entries.length} de {count} precios guardados.</p>}
    </>}
    {undated > 0 && latest && <p className="text-xs text-muted-foreground">{undated} {undated === 1 ? "oferta sin fecha, fuera" : "ofertas sin fecha, fuera"} de la evolución.</p>}
    </section>
    <ShopChart shops={shops} />
  </div>;
}

function ShopChart({ shops }: { shops: ReturnType<typeof pricesByShop> }) {
  const id = useId();
  if (!shops.length) return null;
  const max = shops.at(-1)!.best;
  return <section aria-labelledby={id} className="space-y-2 rounded-2xl border border-border bg-card p-3">
    <h2 id={id} className="flex items-center gap-1.5 text-sm font-bold"><Store size={16} className="text-primary" aria-hidden="true" />Mejor precio por tienda</h2>
    <p className="text-xs text-muted-foreground">Según tus ofertas guardadas, no precios actuales.</p>
    <ul className="space-y-2.5">
      {shops.slice(0, 5).map((shop, index) => <li key={shop.shop} className="space-y-0.5">
        <div className="flex items-baseline justify-between gap-2 text-sm"><span className="min-w-0 truncate font-semibold" title={shop.shop}>{shop.shop}</span><strong className="shrink-0 tabular-nums">{euros(shop.best, 4)} / ud.</strong></div>
        <div className="h-1.5 rounded-full bg-muted" aria-hidden="true"><div className={`h-full rounded-full ${index === 0 ? "bg-primary" : "bg-primary/45"}`}
          style={{ width: `${max ? shop.best / max * 100 : 0}%` }} /></div>
        <p className="flex justify-between gap-2 text-[11px] text-muted-foreground">
          <time dateTime={shop.date || undefined}>{dateLabel(shop.date)}</time>
          <span>{shop.count} {shop.count === 1 ? "oferta registrada" : "ofertas registradas"}</span>
        </p>
      </li>)}
    </ul>
    {shops.length > 5 && <p className="text-xs text-muted-foreground">Las 5 tiendas más baratas de {shops.length} registradas.</p>}
  </section>;
}
