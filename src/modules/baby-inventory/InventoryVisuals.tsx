import { Package, Tag } from "lucide-react";
import type { ReactNode } from "react";

export function InventoryEmpty({ offer = false, children }: { offer?: boolean; children: ReactNode }) {
  const Icon = offer ? Tag : Package;
  return <div className="rounded-2xl border border-dashed border-border bg-muted/40 p-5 text-center">
    <span className="mx-auto mb-2 grid size-10 place-items-center rounded-xl bg-card text-primary"><Icon size={19} aria-hidden="true" /></span>
    <p className="font-semibold">{offer ? "Aún no hay ofertas guardadas" : "Tu inventario está vacío"}</p>
    <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">{children}</p>
  </div>;
}
