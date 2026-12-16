"use client";

import { ArrowRight, Calculator, Clock3, Trophy, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { calculatorHistory, dateLabel, estimate, euros, productName, quickUnitPrice, today, unitCost, type Offer, type OfferAmounts, type Product } from "./model";

const input = "mt-1 min-h-11 w-full min-w-0 rounded-xl border border-border bg-background px-3 text-base tabular-nums text-foreground";
const label = "block min-w-0 text-sm font-semibold text-foreground";

type Props = {
  onClose: () => void;
  onRecord: (amounts: OfferAmounts, productId: string) => void;
  canRecord: boolean;
  products: Product[];
  offers: Offer[];
};

export function PriceCalculator({ onClose, onRecord, canRecord, products, offers }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const [price, setPrice] = useState("");
  const [units, setUnits] = useState("");
  const [picked, setPicked] = useState("");
  const productId = products.some(p => p.id === picked) ? picked : products.length === 1 ? products[0].id : "";
  const result = quickUnitPrice(price, units);
  const history = productId ? calculatorHistory(offers, productId) : null;
  const reference = result && productId ? estimate({ ...result.amounts, productId, date: today() }, offers) : null;

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (!node.open) node.showModal();
    title.current?.focus({ preventScroll: true });
    const viewport = window.visualViewport;
    const sync = () => {
      if (!viewport || viewport.scale > 1.05) {
        node.style.removeProperty("--calculator-height");
        node.style.removeProperty("--calculator-center");
        return;
      }
      node.style.setProperty("--calculator-height", `${Math.max(1, viewport.height - 24)}px`);
      node.style.setProperty("--calculator-center", `${viewport.offsetTop + viewport.height / 2}px`);
    };
    sync();
    viewport?.addEventListener("resize", sync);
    viewport?.addEventListener("scroll", sync);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      viewport?.removeEventListener("resize", sync);
      viewport?.removeEventListener("scroll", sync);
      document.body.style.overflow = overflow;
      if (node.open) node.close();
    };
  }, []);

  return <dialog id="baby-quick-calculator" ref={dialog} aria-labelledby="quick-calculator-title"
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}
    className="fixed inset-x-0 bottom-auto m-0 mx-auto w-[calc(100%-24px)] max-w-md -translate-y-1/2 overflow-hidden rounded-2xl border border-border bg-card p-0 text-foreground shadow-2xl backdrop:bg-black/60"
    style={{ top: "var(--calculator-center, 50%)", maxHeight: "var(--calculator-height, calc(100dvh - 24px))" }}>
    <div className="flex min-h-0 flex-col" style={{ maxHeight: "var(--calculator-height, calc(100dvh - 24px))" }}>
      <header className="flex flex-none items-center justify-between gap-2 border-b border-border p-3 sm:p-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><Calculator size={19} aria-hidden="true" /></span>
          <div><h2 id="quick-calculator-title" ref={title} tabIndex={-1} className="font-bold outline-none">Calculadora rápida</h2><p className="text-xs text-muted-foreground">Introduce el precio y las unidades.</p></div>
        </div>
        <button type="button" className="grid size-11 shrink-0 place-items-center rounded-xl border border-border bg-background" onClick={onClose} aria-label="Cerrar calculadora"><X size={18} aria-hidden="true" /></button>
      </header>
      <div className="min-h-0 space-y-3 overflow-y-auto overscroll-contain p-3 sm:p-4">
        <div className="grid grid-cols-2 gap-2.5">
          <label className={label}>Precio total (€)<input className={input} inputMode="decimal" maxLength={10} value={price} onChange={event => setPrice(event.target.value)} placeholder="Ej. 20,00" /></label>
          <label className={label}>Unidades totales<input className={input} inputMode="numeric" maxLength={5} value={units} onChange={event => setUnits(event.target.value)} placeholder="Ej. 100" /></label>
        </div>
        {!result && price && units && <p className="text-xs text-muted-foreground">Usa un importe válido y entre 1 y 10.000 unidades.</p>}
        <output aria-live="polite" className="flex min-h-[72px] flex-wrap items-end justify-between gap-x-3 rounded-xl border border-primary/20 bg-primary/5 px-3 py-2">
          <div><span className="block text-xs font-semibold text-muted-foreground">Precio por unidad</span>
            <strong className="text-3xl font-black tabular-nums tracking-tight text-primary">{result ? euros(result.centsPerUnit, 4) : "—"}</strong>
          </div>
          {result && <span className="pb-0.5 text-xs tabular-nums text-muted-foreground">{euros(result.totalCents)} ÷ {result.totalUnits} ud.</span>}
        </output>
        {products.length > 0 && <section aria-label="Comparar con mi historial" className="space-y-2">
          {products.length > 1 ? <label className="flex min-w-0 items-center gap-2 text-xs font-semibold text-muted-foreground">
            <span className="shrink-0">Comparar con</span>
            <select className="min-h-11 min-w-0 flex-1 truncate rounded-xl border border-border bg-background px-2 text-base text-foreground" value={productId} onChange={event => setPicked(event.target.value)}>
              <option value="">Elige producto</option>
              {products.map(p => <option key={p.id} value={p.id}>{productName(p)}</option>)}
            </select>
          </label> : <p className="truncate text-xs font-semibold text-muted-foreground">Historial · {productName(products[0])}</p>}
          {productId && (history ? <HistoryPrices {...history} /> :
            <p className="text-xs text-muted-foreground">Sin precios anteriores de este producto.</p>)}
          {reference && <HistoryComparison reference={reference} />}
        </section>}
      </div>
      <footer className="flex-none border-t border-border bg-card p-3 sm:p-4">
        <button type="button" className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-2 text-sm font-bold text-primary-foreground disabled:opacity-45"
          disabled={!result || !canRecord} onClick={() => { if (result) onRecord(result.amounts, productId); }}>
          Anotar oferta <ArrowRight size={16} className="shrink-0" aria-hidden="true" />
        </button>
      </footer>
    </div>
  </dialog>;
}

function HistoryPrices({ best, latest }: { best: Offer; latest: Offer }) {
  return <dl className="grid grid-cols-2 divide-x divide-border rounded-xl border border-border bg-muted/25">
    {([["Mejor precio", best, Trophy], ["Última oferta", latest, Clock3]] as const).map(([label, offer, Icon]) =>
      <div key={label} className="min-w-0 px-2.5 py-1.5">
        <dt className="flex items-center gap-1 text-[11px] font-semibold text-muted-foreground"><Icon size={13} className="shrink-0 text-primary" aria-hidden="true" />{label}</dt>
        <dd className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5 text-xs">
          <strong className="whitespace-nowrap tabular-nums">{euros(unitCost(offer), 4)} / ud.</strong>
          <time dateTime={offer.date} className="text-[11px] tabular-nums text-muted-foreground">{dateLabel(offer.date)}</time>
        </dd>
      </div>)}
  </dl>;
}

function HistoryComparison({reference}: {reference: NonNullable<ReturnType<typeof estimate>>}) {
  const change = reference.change;
  const lower = change !== null && change <= -1;
  const higher = change !== null && change >= 1;
  const tone = lower ? "text-emerald-700 dark:text-emerald-300" : higher ? "text-amber-800 dark:text-amber-300" : "text-muted-foreground";
  const text = change === null ? "Referencia de 0 €" : lower || higher
    ? `${Math.abs(Math.round(change)).toLocaleString("es-ES")}% ${lower ? "más barata" : "más cara"}`
    : "Precio similar";
  return <p className="flex flex-wrap items-baseline gap-x-1.5 text-[11px] text-muted-foreground">
    <strong className={`text-xs ${tone}`}>{text}</strong>
    <span>· <span>{reference.regular ? "Precio habitual" : "Mediana guardada"}</span>: <span className="tabular-nums">{euros(reference.median, 4)}</span> ({reference.count})</span>
  </p>;
}
