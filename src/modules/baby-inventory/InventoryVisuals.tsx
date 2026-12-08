import { AlertCircle, Check, Package, Tag, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { euros } from "./model";

export function FormSection({ icon: Icon, title, tint = false, children }: { icon: LucideIcon; title: string; tint?: boolean; children: ReactNode }) {
  return <section className={`min-w-0 space-y-3 rounded-xl border p-3 sm:p-4 ${tint ? "border-primary/20 bg-primary/5" : "border-border bg-muted/40"}`}>
    <h2 className="flex items-center gap-2 text-sm font-bold text-foreground"><Icon size={16} className="shrink-0 text-primary" aria-hidden="true" />{title}</h2>
    {children}
  </section>;
}

export function StockStatus({ stock, minimum }: { stock: number; minimum: number }) {
  const low = stock <= minimum;
  const Icon = low ? AlertCircle : Check;
  const width = minimum > 0 ? Math.min(100, (stock / minimum) * 100) : stock ? 100 : 0;
  return <div className="space-y-1.5">
    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs">
      <span className={`inline-flex items-center gap-1 font-bold ${low ? "text-amber-700 dark:text-amber-400" : "text-primary"}`}><Icon size={14} aria-hidden="true" />{low ? "Reponer" : "En stock"}</span>
      <span className="text-muted-foreground">Mínimo: {minimum} ud.</span>
    </div>
    {minimum > 0 && <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-muted"><div className={`h-full rounded-full ${low ? "bg-amber-500" : "bg-primary/70"}`} style={{ width: width + "%" }} /></div>}
  </div>;
}

export function PriceBars({ current, baseline, regular }: { current: number; baseline: number; regular: boolean }) {
  const max = Math.max(1, current, baseline);
  return <div aria-label="Comparación de precios unitarios" role="group" className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 pt-2 text-xs">
    <span className="flex items-center gap-1.5 font-semibold"><Tag size={12} aria-hidden="true" />Este precio</span><strong className="tabular-nums text-primary">{euros(current, 4)} / ud.</strong>
    <div aria-hidden="true" className="col-span-2 h-1.5 rounded-full bg-border/70"><div className="h-full rounded-full bg-primary" style={{ width: current / max * 100 + "%" }} /></div>
    <span className="mt-1 text-muted-foreground">{regular ? "Precio normal anotado" : "Referencia del historial"}</span><strong className="mt-1 tabular-nums text-muted-foreground">{euros(baseline, 4)} / ud.</strong>
    <div aria-hidden="true" className="col-span-2 h-1.5 rounded-full bg-border/70"><div className="h-full rounded-full bg-muted-foreground/60" style={{ width: baseline / max * 100 + "%" }} /></div>
  </div>;
}

export function InventoryEmpty({ offer = false, children }: { offer?: boolean; children: ReactNode }) {
  const Icon = offer ? Tag : Package;
  return <div className="rounded-2xl border border-dashed border-border bg-muted/40 p-5 text-center">
    <span className="mx-auto mb-2 grid size-10 place-items-center rounded-xl bg-card text-primary"><Icon size={19} aria-hidden="true" /></span>
    <p className="font-semibold">{offer ? "Aún no hay precios anotados" : "Tu inventario está vacío"}</p>
    <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">{children}</p>
  </div>;
}

export function SummaryStrip({ entries }: { entries: Array<{ icon: LucideIcon; label: string; value: number; alert?: boolean }> }) {
  const format = new Intl.NumberFormat("es-ES", { notation: "compact", maximumFractionDigits: 1 });
  return <dl className="grid grid-cols-3 divide-x divide-border overflow-hidden rounded-xl border border-border bg-card">
    {entries.map(({ icon: Icon, label, value, alert }) => <div key={label} className="min-w-0 space-y-1 px-2.5 py-2.5 sm:px-4">
      <dt className="flex min-w-0 flex-col gap-1 text-xs font-medium text-muted-foreground sm:flex-row sm:items-center sm:gap-1.5">
        <Icon size={14} className={alert ? "text-amber-700 dark:text-amber-400" : "text-primary"} aria-hidden="true" /><span className="whitespace-nowrap">{label}</span>
      </dt>
      <dd className={`text-xl font-black leading-tight tabular-nums tracking-tight ${alert ? "text-amber-800 dark:text-amber-300" : "text-foreground"}`} title={String(value)}>{format.format(value)}</dd>
    </div>)}
  </dl>;
}
