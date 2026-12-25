"use client";

import { useId } from "react";
import { Package, Plus, Store, Trash2 } from "lucide-react";
import { BabyDialog } from "./BabyDialog";
import { BabyField, babyInput, babyPrimary } from "./BabyControls";
import { MeasureField } from "./QuantityControls";
import type { Measure } from "./model";

const settings = {
  product: { icon: Package, group: "Productos", label: "Nombre del producto", example: "Ej. Pañales Dodot", save: "Guardar producto", help: "Guárdalo una vez y selecciónalo al registrar una oferta." },
  shop: { icon: Store, group: "Tiendas", label: "Nombre de la tienda o web", example: "Ej. Carrefour", save: "Guardar tienda", help: "Guárdala una vez y selecciónala al registrar una oferta." },
} as const;

export function NameRegistry({ kind, initial, names = [], saving, error, onSave, onClose, onRemove, measure = "unit", canChangeMeasure = false }: {
  kind: "product" | "shop"; initial?: string; names?: string[]; saving: boolean; error: string;
  onSave: (name: string, measure: Measure) => void; measure?: Measure; canChangeMeasure?: boolean; onClose: () => void; onRemove?: () => void;
}) {
  const id = useId();
  const { icon: Icon, group, label, example, save, help } = settings[kind];
  const title = kind === "shop" ? "Tiendas" : initial === undefined ? "Añadir producto" : "Editar producto";
  const closeLabel = kind === "shop" ? "Cerrar tiendas" : "Cerrar producto";
  return <BabyDialog title={title} closeLabel={closeLabel} onClose={onClose} closeDisabled={saving}
    icon={Icon}
    footer={<div className="flex items-center gap-2">
      {onRemove && <button type="button" className="baby-icon-button baby-icon-danger"
        onClick={onRemove} disabled={saving} aria-label="Eliminar"><Trash2 size={17} aria-hidden="true" /></button>}
      <button form={id} type="submit" className={`${babyPrimary} flex-1`} disabled={saving}>
        {initial === undefined && <Plus size={16} aria-hidden="true" />}{saving ? "Guardando…" : save}
      </button>
    </div>}>
    <form id={id} className="space-y-2" onSubmit={event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      onSave(String(data.get("name") ?? ""), data.get("measure") === "volume" ? "volume" : data.has("measure") ? "unit" : measure);
    }}>
      <BabyField title={label}>
        <input name="name" className={babyInput} required maxLength={90} defaultValue={initial} placeholder={example} />
      </BabyField>
      {kind === "product" && (canChangeMeasure ? <MeasureField initial={measure} /> : <p className="text-xs text-muted-foreground">Medida: {measure === "volume" ? "volumen (ml / L)" : "unidades"} · Conservada para el stock y el historial.</p>)}
      {initial === undefined && kind === "shop" && <p className="text-xs text-muted-foreground">{help}</p>}
      {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
    </form>
    {initial === undefined && names.length > 0 && <div className="mt-3 space-y-1">
      <h3 className="baby-section-caption">{group} disponibles <span className="tabular-nums">· {names.length}</span></h3>
      <ul aria-label={`${group} disponibles`} className="max-h-32 divide-y divide-border overflow-y-auto overscroll-contain rounded-xl border border-border">
        {names.map((name, index) => <li key={`${name}-${index}`} className="flex min-h-9 items-center gap-2 px-2.5 py-0.5 text-sm font-medium"><Icon size={14} className="shrink-0 text-muted-foreground" aria-hidden="true" /><span className="min-w-0 wrap-anywhere">{name}</span></li>)}
      </ul>
    </div>}
  </BabyDialog>;
}
