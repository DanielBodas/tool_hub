import { Package, Tag } from "lucide-react";
import type { ReactNode } from "react";
import { euros } from "./model";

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
