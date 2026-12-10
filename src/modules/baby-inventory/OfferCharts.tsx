"use client";

import { useId, useState } from "react";
import { Plus } from "lucide-react";
import { InventoryEmpty } from "./InventoryVisuals";
import { dateLabel, euros, priceHistory, productName, type Offer, type Product } from "./model";

export function OfferCharts({ offers, products, onNewOffer }: { offers: Offer[]; products: Product[]; onNewOffer: () => void }) {
  const [picked, setPicked] = useState("");
  const id = useId();
  const recorded = new Set(offers.map(o => o.productId));
  const options = products.filter(p => recorded.has(p.id));
  const current = options.find(p => p.id === picked) ?? options[0];
  const { entries, count, best } = priceHistory(offers, current?.id ?? "");
  const latest = entries.at(-1);
  if (!current || !latest || best === null) return <InventoryEmpty mode="charts" action={
    <button type="button" onClick={onNewOffer} data-return-focus="new-offer" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-3 text-sm font-bold text-primary-foreground"><Plus size={16} aria-hidden="true" />Nueva oferta</button>
  } />;

  const high = Math.max(...entries.map(p => p.cents));
  const low = Math.min(...entries.map(p => p.cents));
  const dateStart = Date.parse(entries[0].date);
  const dateEnd = Date.parse(latest.date);
  const x = (entry: typeof latest, index: number) => dateEnd > dateStart
    ? 56 + 248 * (Date.parse(entry.date) - dateStart) / (dateEnd - dateStart)
    : entries.length > 1 ? 56 + 248 * index / (entries.length - 1) : 180;
  const y = (price: number) => high > low ? 82 - 64 * (price - low) / (high - low) : 50;
  const points = entries.map((entry, index) => ({ ...entry, x: x(entry, index), y: y(entry.cents) }));
  const guides = high === low ? [high] : [high, low];

  return <section className="space-y-2 rounded-2xl border border-border bg-card p-3" aria-labelledby={id}>
    <h2 id={id} className="text-sm font-bold">Precio por unidad</h2>
    <label className="block">
      <span className="sr-only">Producto de la gráfica</span>
      <select value={current.id} onChange={event => setPicked(event.target.value)} className="min-h-11 w-full min-w-0 rounded-xl border border-border bg-background px-2.5 text-base font-semibold">
        {options.map(p => <option key={p.id} value={p.id}>{productName(p)}</option>)}
      </select>
    </label>
    <dl className="grid grid-cols-2 divide-x divide-border rounded-xl bg-muted/50 py-1.5 text-center">
      <div><dt className="text-xs text-muted-foreground">Último guardado</dt><dd className="font-black tabular-nums text-primary">{euros(latest.cents, 4)}</dd></div>
      <div><dt className="text-xs text-muted-foreground">Mejor guardado</dt><dd className="font-black tabular-nums">{euros(best, 4)}</dd></div>
    </dl>
    {entries.length === 1 ? <p className="text-center text-xs text-muted-foreground">Solo hay un precio guardado para este producto.</p> : <>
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
  </section>;
}
