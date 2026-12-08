"use client";

import { Calculator, ChevronDown, X } from "lucide-react";
import { useState } from "react";
import { euros, quickUnitPrice } from "./model";

const input = "mt-1 min-h-11 w-full min-w-0 rounded-xl border border-border bg-background px-3 text-base tabular-nums text-foreground";
const label = "block min-w-0 text-sm font-semibold text-foreground";

export function PriceCalculator({ onClose }: { onClose: () => void }) {
  const [price, setPrice] = useState("");
  const [units, setUnits] = useState("");
  const [shipping, setShipping] = useState("");
  const [extra, setExtra] = useState("");
  const result = quickUnitPrice(price, units, shipping, extra);
  return <section id="baby-quick-calculator" aria-labelledby="quick-calculator-title" className="space-y-3 rounded-2xl border border-primary/25 bg-primary/5 p-3 sm:p-4">
    <div className="flex items-start justify-between gap-2">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><Calculator size={19} aria-hidden="true" /></span>
        <div><h2 id="quick-calculator-title" className="font-bold">Calculadora rápida</h2><p className="text-xs text-muted-foreground">No se guarda en el historial.</p></div>
      </div>
      <button type="button" className="grid size-11 shrink-0 place-items-center rounded-xl border border-border bg-card" onClick={onClose} aria-label="Cerrar calculadora"><X size={18} aria-hidden="true" /></button>
    </div>
    <div className="grid grid-cols-2 gap-2.5">
      <label className={label}>Precio total (€)<input className={input} inputMode="decimal" maxLength={10} value={price} onChange={event => setPrice(event.target.value)} placeholder="Ej. 20,00" /></label>
      <label className={label}>Unidades totales<input className={input} inputMode="numeric" maxLength={7} value={units} onChange={event => setUnits(event.target.value)} placeholder="Ej. 100" /></label>
    </div>
    <details className="rounded-xl border border-border bg-card">
      <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-2 px-3 text-sm font-semibold">Añadir envío o unidades gratis <ChevronDown size={16} aria-hidden="true" /></summary>
      <div className="grid grid-cols-2 gap-2.5 border-t border-border p-3">
        <label className={label}>Envío (€)<input className={input} inputMode="decimal" maxLength={10} value={shipping} onChange={event => setShipping(event.target.value)} placeholder="0,00" /></label>
        <label className={label}>Unidades gratis<input className={input} inputMode="numeric" maxLength={7} value={extra} onChange={event => setExtra(event.target.value)} placeholder="0" /></label>
      </div>
    </details>
    <output aria-live="polite" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/20 bg-card px-3 py-2.5">
      <div><span className="block text-xs font-semibold text-muted-foreground">Precio por unidad</span>
      <strong className="text-2xl font-black tabular-nums text-primary">{result ? euros(result.centsPerUnit, 4) : "—"}</strong></div>
      {result ? <span className="text-sm text-muted-foreground">{euros(result.totalCents)} ÷ {result.totalUnits} ud.</span> : <span className="text-xs text-muted-foreground">Introduce precio y unidades</span>}
    </output>
  </section>;
}
