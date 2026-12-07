"use client";
import {useId} from "react";
import {RotateCcw} from "lucide-react";
import {pointsText} from "./PointsBreakdown";

const options=Array.from({length:11},(_,n)=>n);
export function RatingScale({label,accessibleLabel,value,onChange}:{
  label:string;accessibleLabel:string;value:number|undefined;onChange:(value:number|undefined)=>void;
}){
  const radioGroup=useId();
  const valid=typeof value==="number"&&Number.isFinite(value);
  const fill=valid?Math.max(0,Math.min(10,value))*10:0;
  return <fieldset aria-label={accessibleLabel} className="min-w-0 space-y-1.5 rounded-lg border border-border/70 bg-muted/35 px-1.5 py-2 sm:px-2.5">
    <legend className="sr-only">{accessibleLabel}</legend>
    <div className="flex items-center justify-between gap-2 px-0.5">
      <span className="text-xs font-bold">{label}</span>
      <output className="rounded-md bg-primary/10 px-1.5 py-0.5 text-xs font-bold tabular-nums text-primary">
        {valid?`${pointsText(value)}/10`:"Sin nota"}
      </output>
    </div>
    <div className="grid grid-cols-6 gap-0.5 sm:gap-1 md:grid-cols-12">
      {options.map(n=><label key={n} className="flex min-h-11 min-w-0 cursor-pointer items-center justify-center rounded-lg border border-border bg-background text-sm font-bold tabular-nums has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-2 has-focus-visible:ring-primary">
        <input type="radio" name={radioGroup} className="sr-only" aria-label={`${n} de 10`} checked={value===n} onChange={()=>onChange(n)}/>{n}
      </label>)}
      <button type="button" aria-label={`Borrar ${accessibleLabel.toLocaleLowerCase("es")}`} title="Dejar sin nota"
        disabled={!valid} className="flex min-h-11 min-w-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted disabled:opacity-40"
        onClick={()=>onChange(undefined)}><RotateCcw size={15} aria-hidden="true"/></button>
    </div>
    <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-1.5 px-0.5 text-[11px] font-semibold tabular-nums text-muted-foreground" aria-hidden="true">
      <span>0</span>
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-primary motion-safe:transition-[width]" style={{width:`${fill}%`}} />
      </div>
      <span>10</span>
    </div>
  </fieldset>;
}
