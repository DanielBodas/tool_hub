"use client";
import {useId,useState} from "react";
import {Editor,compactButton,primaryButton} from "./OfferLayout";
import {inputStyle} from "./ScoringFields";
import {isPendingEstimationPercent} from "./salaryEstimation";
import {pointsText} from "./PointsBreakdown";

export function SalaryEstimationEditor({percent,onClose,onSave}:{percent:number;onClose:()=>void;onSave:(next:number)=>void}){
  const id=useId();
  const [value,setValue]=useState(String(percent));
  const next=Number(value);
  const valid=value.trim()!==""&&isPendingEstimationPercent(next);
  return <Editor title="Estimación de pendientes" onClose={onClose} footer={<>
    <button className={compactButton+" flex-1 sm:flex-none"} type="button" onClick={onClose}>Cancelar</button>
    <button className={primaryButton+" flex-1 disabled:opacity-50 sm:flex-none"} type="submit" form={id} disabled={!valid}>Guardar</button>
  </>}>
    <form id={id} className="min-w-0 space-y-3 rounded-xl border border-border bg-muted/50 p-3" onSubmit={e=>{e.preventDefault();if(valid)onSave(next);}}>
      <label className="block space-y-1 text-sm font-bold">Porcentaje de la nota de referencia
        <span className="relative block">
          <input className={inputStyle+" pr-10"} type="number" inputMode="numeric" min={0} max={100} step={1} required value={value}
            onChange={e=>setValue(e.target.value)}/>
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center font-bold text-muted-foreground" aria-hidden="true">%</span>
        </span>
      </label>
      <p className="text-xs text-muted-foreground">Solo se aplica a los datos que faltan en la oferta, incluso dentro de un criterio mixto. Lo confirmado cuenta al 100 %.</p>
      {valid&&<div className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg bg-primary/10 px-3 py-2 text-xs">
        <span className="font-semibold">Ejemplo con una nota actual de 8/10</span>
        <strong className="whitespace-nowrap tabular-nums text-primary">{pointsText(8*next/100)}/10</strong>
      </div>}
      <p className="text-xs text-muted-foreground">0 %: los pendientes no suman. 100 %: los pendientes igualan la referencia.</p>
    </form>
  </Editor>;
}
