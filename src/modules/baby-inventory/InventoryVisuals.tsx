import { Baby, ChartNoAxesCombined, Droplets, Package, Tag } from "lucide-react";
import type { ReactNode } from "react";
import type { Product } from "./model";

export function ProductIcon({ product }: { product: Product }) {
  const name = product.name.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  const kind = /panal/.test(name) || product.category === "Pañales" ? "diaper" :
    /toallita/.test(name) || product.category === "Toallitas" ? "wipe" : "other";
  const Icon = kind === "diaper" ? Baby : kind === "wipe" ? Droplets : Package;
  return <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground" aria-hidden="true">
    <Icon size={16} strokeWidth={1.9} />
  </span>;
}

export function InventoryEmpty({ mode, action }: { mode: "stock" | "offers" | "charts"; action?: ReactNode }) {
  const Icon = mode === "offers" ? Tag : mode === "charts" ? ChartNoAxesCombined : Package;
  const title = mode === "offers" ? "Aún no hay ofertas" : mode === "charts" ? "Aún no hay precios para mostrar" : "Tu inventario está vacío";
  const copy = mode === "offers" ? "Guarda un precio para compararlo la próxima vez." :
    mode === "charts" ? "Guarda una oferta para ver su precio por unidad." : "Empieza con lo que ya tienes en casa.";
  return <div className="baby-panel flex flex-wrap items-center gap-3 p-3.5 sm:p-5">
    <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-muted text-primary" aria-hidden="true"><Icon size={22} strokeWidth={1.8} /></div>
    <div className="min-w-0 flex-1">
      <p className="text-sm font-bold">{title}</p>
      <p className="mt-0.5 text-xs leading-snug text-muted-foreground">{copy}</p>
    </div>
    {action && <div className="ml-auto">{action}</div>}
  </div>;
}
