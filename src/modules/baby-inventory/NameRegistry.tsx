"use client";

import { useId } from "react";
import { Package, Plus, Store, Trash2 } from "lucide-react";
import { BabyDialog } from "./BabyDialog";

const settings = {
  product: { icon: Package, group: "Productos", label: "Nombre del producto", example: "Ej. Pañales Dodot", save: "Guardar producto", help: "Guárdalo una vez y selecciónalo al registrar una oferta." },
  shop: { icon: Store, group: "Tiendas", label: "Nombre de la tienda o web", example: "Ej. Carrefour", save: "Guardar tienda", help: "Guárdala una vez y selecciónala al registrar una oferta." },
} as const;

export function NameRegistry({ kind, initial, names = [], saving, error, onSave, onClose, onRemove }: {
  kind: "product" | "shop"; initial?: string; names?: string[]; saving: boolean; error: string;
  onSave: (name: string) => void; onClose: () => void; onRemove?: () => void;
}) {
  const id = useId();
  const { icon: Icon, group, label, example, save, help } = settings[kind];
  const title = kind === "shop" ? "Tiendas" : initial === undefined ? "Añadir producto" : "Editar producto";
  const closeLabel = kind === "shop" ? "Cerrar tiendas" : "Cerrar producto";
  return <BabyDialog title={title} closeLabel={closeLabel} onClose={onClose} closeDisabled={saving}
    icon={<span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Icon size={18} aria-hidden="true" /></span>}
    footer={<div className="flex items-center gap-2">
      {onRemove && <button type="button" className="grid size-11 shrink-0 place-items-center rounded-xl border border-border text-destructive hover:bg-destructive/5 disabled:opacity-40"
        onClick={onRemove} disabled={saving} aria-label="Eliminar"><Trash2 size={17} aria-hidden="true" /></button>}
      <button form={id} type="submit" className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-2 text-sm font-bold text-primary-foreground disabled:opacity-55" disabled={saving}>
        {initial === undefined && <Plus size={16} aria-hidden="true" />}{saving ? "Guardando…" : save}
      </button>
    </div>}>
    <form id={id} className="space-y-2" onSubmit={event => {
      event.preventDefault();
      onSave(String(new FormData(event.currentTarget).get("name") ?? ""));
    }}>
      <label className="block rounded-xl border border-primary/15 bg-primary/5 p-2.5">
        <span className="text-sm font-bold">{label}</span>
        <input name="name" className="mt-1 block min-h-11 w-full rounded-lg border border-border bg-background px-2.5 text-base" required maxLength={90} defaultValue={initial} placeholder={example} />
        {initial === undefined && <span className="mt-1.5 block text-xs text-muted-foreground">{help}</span>}
      </label>
      {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
    </form>
    {initial === undefined && names.length > 0 && <div className="mt-3 space-y-1">
      <h3 className="text-xs font-bold text-muted-foreground">{group} disponibles <span className="tabular-nums">· {names.length}</span></h3>
      <ul aria-label={`${group} disponibles`} className="max-h-32 divide-y divide-border overflow-y-auto overscroll-contain rounded-xl border border-border">
        {names.map((name, index) => <li key={`${name}-${index}`} className="flex min-h-9 items-center gap-2 px-2.5 py-0.5 text-sm font-medium"><Icon size={14} className="shrink-0 text-muted-foreground" aria-hidden="true" /><span className="min-w-0 wrap-anywhere">{name}</span></li>)}
      </ul>
    </div>}
  </BabyDialog>;
}
