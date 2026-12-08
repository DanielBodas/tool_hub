"use client";
import {useState} from "react";
import {Editor,compactButton,primaryButton} from "./OfferLayout";
import {inputStyle} from "./ScoringFields";
import {isFuelSettings,MAX_CONSUMPTION,MAX_FUEL_PRICE,type FuelSettings} from "./initialData";

export function FuelSettingsEditor({fuel,onClose,onSave}:{
  fuel:FuelSettings;onClose:()=>void;onSave:(next:FuelSettings)=>void;
}){
  const [consumption,setConsumption]=useState(String(fuel.consumptionL100));
  const [price,setPrice]=useState(String(fuel.priceEurL));
  const next={consumptionL100:Number(consumption),priceEurL:Number(price)};
  const valid=consumption.trim()!==""&&price.trim()!==""&&isFuelSettings(next);
  return <Editor title="Combustible del coche" onClose={onClose} footer={<>
    <button className={compactButton+" flex-1 sm:flex-none"} type="button" onClick={onClose}>Cancelar</button>
    <button className={primaryButton+" flex-1 disabled:opacity-50 sm:flex-none"} type="submit" form="shared-fuel-settings" disabled={!valid}>Guardar combustible</button>
  </>}>
    <p className="text-sm text-muted-foreground">Se aplica a todas las ofertas. Cada puesto conserva sus propios kilómetros y días de oficina.</p>
    <form id="shared-fuel-settings" className="grid gap-3 rounded-xl border border-border bg-muted/50 p-3 sm:grid-cols-2"
      onSubmit={e=>{e.preventDefault();if(valid)onSave(next);}}>
      <label className="block min-w-0 space-y-1 font-bold">Consumo (L/100 km)
        <input className={inputStyle} type="number" inputMode="decimal" min={0} max={MAX_CONSUMPTION} step="any" required value={consumption} onChange={e=>setConsumption(e.target.value)}/>
      </label>
      <label className="block min-w-0 space-y-1 font-bold">Precio de la gasolina (€/L)
        <input className={inputStyle} type="number" inputMode="decimal" min={0} max={MAX_FUEL_PRICE} step="any" required value={price} onChange={e=>setPrice(e.target.value)}/>
      </label>
    </form>
  </Editor>;
}
