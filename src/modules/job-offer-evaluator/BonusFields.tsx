"use client";

import {Euro,Percent} from "lucide-react";
import {inputStyle} from "./ScoringFields";

export function BonusFields({mode,unit,amount,percent,equivalent,unitAmountLabel,onMode,onAmount,onPercent}:{
  mode:"amount"|"percent";unit:"EUR_YEAR"|"EUR_MONTH";amount:string;percent:string;equivalent:string|null;unitAmountLabel:string;
  onMode:(mode:"amount"|"percent")=>void;onAmount:(value:string)=>void;onPercent:(value:string)=>void;
}){
  const percentage=mode==="percent";
  return <div className="space-y-2">
    <fieldset>
      <legend className="sr-only">Cómo introducir el bonus</legend>
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
        {([{key:"amount",label:"Importe en euros",Icon:Euro},{key:"percent",label:"Porcentaje del bruto",Icon:Percent}] as const).map(({key,label,Icon})=>(
          <label key={key} className="flex min-h-11 min-w-0 cursor-pointer items-center justify-center gap-1 rounded-lg px-1 text-center text-xs font-bold text-muted-foreground has-checked:bg-card has-checked:text-primary has-focus-visible:ring-2 has-focus-visible:ring-primary">
            <input className="sr-only" type="radio" name="bonus-mode" checked={mode===key} onChange={()=>onMode(key)}/>
            <Icon className="shrink-0" size={14} aria-hidden="true"/>{label}
          </label>
        ))}
      </div>
    </fieldset>
    <label className="block space-y-1 text-xs font-bold">
      {percentage?"Bonus (% del bruto fijo)":unitAmountLabel}
      <input className={inputStyle} type="number" inputMode="decimal" step="any" min={0}
        aria-label={percentage?"Bonus (% del bruto fijo)":unitAmountLabel}
        placeholder={percentage?"Ej. 10":unit==="EUR_MONTH"?"Ej. 400":"Ej. 5000"} value={percentage?percent:amount}
        onChange={e=>(percentage?onPercent:onAmount)(e.target.value)}/>
    </label>
    {percentage&&<p className="rounded-lg bg-primary/5 px-2.5 py-2 text-xs" aria-live="polite">
      {equivalent!==null?<><strong className="text-primary">{equivalent}/año</strong> de bonus bruto.</>
        :percent===""?"Escribe el porcentaje para calcular su importe.":"Para calcular el bonus, introduce también el salario bruto fijo."}
    </p>}
  </div>;
}
