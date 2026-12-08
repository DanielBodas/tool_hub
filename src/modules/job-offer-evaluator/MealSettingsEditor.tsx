"use client";
import {useId,useState} from "react";
import {Editor,compactButton,primaryButton} from "./OfferLayout";
import {inputStyle} from "./ScoringFields";
import {isMealSaving,MAX_MEAL_SAVING} from "./offerBenefits";

export function MealSettingsEditor({saving,onClose,onSave}:{saving:number;onClose:()=>void;onSave:(next:number)=>void}){
  const id=useId();
  const [value,setValue]=useState(String(saving));
  const next=Number(value);
  const valid=value.trim()!==""&&isMealSaving(next);
  return <Editor title="Ahorro por comida" onClose={onClose} footer={<>
    <button className={compactButton+" flex-1 sm:flex-none"} type="button" onClick={onClose}>Cancelar</button>
    <button className={primaryButton+" flex-1 disabled:opacity-50 sm:flex-none"} type="submit" form={id} disabled={!valid}>Guardar ahorro</button>
  </>}>
    <form id={id} className="rounded-xl border border-border bg-muted/50 p-3" onSubmit={e=>{e.preventDefault();if(valid)onSave(next);}}>
      <label className="block space-y-1 text-sm font-bold">Gasto evitado por comida (€)
        <input className={inputStyle} type="number" inputMode="decimal" min={0} max={MAX_MEAL_SAVING} step="any" required value={value}
          onChange={e=>setValue(e.target.value)}/>
      </label>
      <p className="mt-2 text-xs text-muted-foreground">Se multiplica por los días trabajados de cada oferta con comedor pagado.</p>
    </form>
  </Editor>;
}
