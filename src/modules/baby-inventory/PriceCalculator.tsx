"use client";

import { ArrowRight, Calculator, ChevronDown, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { euros, quickUnitPrice, type OfferAmounts } from "./model";

const input = "mt-1 min-h-11 w-full min-w-0 rounded-xl border border-border bg-background px-3 text-base tabular-nums text-foreground";
const label = "block min-w-0 text-sm font-semibold text-foreground";

export function PriceCalculator({ onClose, onRecord, canRecord }: { onClose: () => void; onRecord: (amounts: OfferAmounts) => void; canRecord: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const [price, setPrice] = useState("");
  const [units, setUnits] = useState("");
  const [shipping, setShipping] = useState("");
  const [extra, setExtra] = useState("");
  const result = quickUnitPrice(price, units, shipping, extra);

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
          <div><h2 id="quick-calculator-title" ref={title} tabIndex={-1} className="font-bold outline-none">Calculadora rápida</h2><p className="text-xs text-muted-foreground">Compara por unidad, no por caja.</p></div>
        </div>
        <button type="button" className="grid size-11 shrink-0 place-items-center rounded-xl border border-border bg-background" onClick={onClose} aria-label="Cerrar calculadora"><X size={18} aria-hidden="true" /></button>
      </header>
      <div className="min-h-0 space-y-3 overflow-y-auto overscroll-contain p-3 sm:p-4">
        <output aria-live="polite" className="flex min-h-[76px] flex-wrap items-end justify-between gap-2 rounded-xl border border-primary/20 bg-primary/5 px-3 py-2.5">
          <div><span className="block text-xs font-semibold text-muted-foreground">Precio por unidad</span>
          <strong className="text-3xl font-black tabular-nums tracking-tight text-primary">{result ? euros(result.centsPerUnit, 4) : "—"}</strong></div>
          {result && <span className="pb-0.5 text-sm text-muted-foreground">{euros(result.totalCents)} ÷ {result.totalUnits} ud.</span>}
        </output>
        <div className="grid grid-cols-2 gap-2.5">
          <label className={label}>Precio total (€)<input className={input} inputMode="decimal" maxLength={10} value={price} onChange={event => setPrice(event.target.value)} placeholder="Ej. 20,00" /></label>
          <label className={label}>Unidades totales<input className={input} inputMode="numeric" maxLength={5} value={units} onChange={event => setUnits(event.target.value)} placeholder="Ej. 100" /></label>
        </div>
        <details className="rounded-xl border border-border bg-muted/35">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 text-sm font-semibold">Añadir envío o unidades gratis <ChevronDown size={16} className="shrink-0" aria-hidden="true" /></summary>
          <div className="grid grid-cols-2 gap-2.5 border-t border-border p-3">
            <label className={label}>Envío (€)<input className={input} inputMode="decimal" maxLength={10} value={shipping} onChange={event => setShipping(event.target.value)} placeholder="0,00" /></label>
            <label className={label}>Unidades gratis<input className={input} inputMode="numeric" maxLength={5} value={extra} onChange={event => setExtra(event.target.value)} placeholder="0" /></label>
          </div>
        </details>
        {!result && price && units && <p className="text-xs text-muted-foreground">Revisa el importe y las unidades. Usa números enteros para las cantidades.</p>}
      </div>
      <footer className="grid flex-none grid-cols-[auto_1fr] gap-2 border-t border-border bg-card p-3 sm:p-4">
        <button type="button" className="min-h-11 rounded-xl border border-border px-3 text-sm font-bold" onClick={onClose}>Cerrar</button>
        <button type="button" className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-2 text-sm font-bold text-primary-foreground disabled:opacity-45"
          disabled={!result || !canRecord} onClick={() => { if (result) onRecord(result.amounts); }}>
          Anotar oferta <ArrowRight size={16} className="shrink-0" aria-hidden="true" />
        </button>
      </footer>
    </div>
  </dialog>;
}
