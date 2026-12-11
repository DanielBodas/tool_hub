import { Baby, ChartNoAxesCombined, Droplets, Package, Tag } from "lucide-react";
import type { ReactNode } from "react";
import type { Product } from "./model";

export function ProductIcon({ product }: { product: Product }) {
  const name = product.name.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  const kind = /panal/.test(name) || product.category === "Pañales" ? "diaper" :
    /toallita/.test(name) || product.category === "Toallitas" ? "wipe" : "other";
  const Icon = kind === "diaper" ? Baby : kind === "wipe" ? Droplets : Package;
  return <span className={`grid size-7 shrink-0 place-items-center rounded-lg ${kind === "wipe" ? "bg-sky-500/10 text-sky-700 dark:text-sky-300" : "bg-primary/10 text-primary"}`} aria-hidden="true">
    <Icon size={16} strokeWidth={1.9} />
  </span>;
}

export function InventoryEmpty({ mode, action }: { mode: "stock" | "offers" | "charts"; action: ReactNode }) {
  const Icon = mode === "offers" ? Tag : mode === "charts" ? ChartNoAxesCombined : Package;
  const title = mode === "offers" ? "Aún no hay ofertas" : mode === "charts" ? "Aún no hay precios para mostrar" : "Tu inventario está vacío";
  const copy = mode === "offers" ? "Guarda un precio para compararlo la próxima vez." :
    mode === "charts" ? "Guarda una oferta para ver su precio por unidad." : "Empieza con lo que ya tienes en casa.";
  return <div className="rounded-2xl border border-dashed border-border bg-muted/25 px-3 py-5 text-center">
    <div className="relative mx-auto mb-2 grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary" aria-hidden="true">
      <Icon size={24} strokeWidth={1.8} />
      <span className="absolute -right-1 -top-1 size-2.5 rounded-full border-2 border-background bg-primary/55" />
      <span className="absolute -bottom-0.5 -left-1 size-2 rounded-full bg-primary/25" />
    </div>
    <p className="font-bold">{title}</p>
    <p className="mx-auto mt-0.5 text-sm text-muted-foreground">{copy}</p>
    <div className="mt-3 flex justify-center">{action}</div>
  </div>;
}
