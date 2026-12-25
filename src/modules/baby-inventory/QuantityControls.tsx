"use client";

import { useId } from "react";
import { BabyField, babyInput } from "./BabyControls";
import { defaultQuantityUnit, parseQuantity, quantityInputValue, type Measure, type QuantityUnit } from "./model";

export function QuantityField({ value, unit, onChange, onUnitChange, measure }: {
  value: string; unit: QuantityUnit; onChange: (value: string) => void; onUnitChange: (unit: QuantityUnit) => void; measure?: Measure;
}) {
  const id = useId();
  return <div className="baby-field">
    <label htmlFor={id}>{unit === "ud" ? "Unidades totales" : "Cantidad total"}</label>
    <div className="flex min-w-0 items-center gap-1">
      <input id={id} name="units" className={`${babyInput} min-w-0 flex-1`} inputMode={unit === "L" ? "decimal" : "numeric"}
        maxLength={11} value={value} onChange={event => onChange(event.target.value)} placeholder={unit === "L" ? "0,2" : unit === "ml" ? "200" : "100"} required />
      <select className={`${babyInput} !w-auto max-w-[4.25rem] shrink-0 !px-1`} aria-label="Unidad de medida" value={unit}
        onChange={event => onUnitChange(event.target.value as QuantityUnit)}>
        {measure !== "volume" && <option value="ud">ud.</option>}
        {measure !== "unit" && <><option value="ml">ml</option><option value="L">L</option></>}
      </select>
    </div>
  </div>;
}

export function MeasureField({ initial = "unit" }: { initial?: Measure }) {
  return <BabyField title="Medida del producto">
    <select name="measure" defaultValue={initial} className={babyInput}>
      <option value="unit">Unidades (ud.)</option>
      <option value="volume">Volumen (ml / L)</option>
    </select>
  </BabyField>;
}

export function StockAmountInput({ name, value, min, max, measure }: {
  name: string; value?: number; min: number; max: number; measure?: Measure;
}) {
  const unit = defaultQuantityUnit({ measure });
  return unit === "ud" ? <input className={babyInput} name={name} type="number" inputMode="numeric"
    min={min} max={max} step="1" defaultValue={value} required /> :
    <input className={babyInput} name={name} type="text" inputMode="decimal" maxLength={11}
      defaultValue={value === undefined ? undefined : quantityInputValue(value, unit)} placeholder="0,2" required
      onInput={event => {
        const input = event.currentTarget;
        input.setCustomValidity(!input.value || Number.isFinite(parseQuantity(input.value, unit, min, max)) ? "" : "Introduce una cantidad válida en litros.");
      }} />;
}
