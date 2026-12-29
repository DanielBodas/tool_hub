"use client";
import {inputStyle} from "./ScoringFields";
import type {SalaryDraft} from "./fixedSalaryRange";
import type {Concept} from "./types";

export function SalaryFields({draft,concept,onChange}:{draft:SalaryDraft;concept:Concept;onChange:(value:SalaryDraft)=>void}){
  const monthly=concept.unit==="EUR_MONTH",unit=monthly?"€/mes":"€/año";
  const update=(patch:Partial<SalaryDraft>)=>onChange({...draft,...patch});
  const switchMode=(mode:SalaryDraft["mode"])=>{
    if(draft.mode===mode)return;
    // Keep an explicitly entered fixed amount separate from an advertised range.
    update(mode==="range"&&!draft.min?{mode,min:draft.amount}:{mode});
  };
  return <div className="space-y-2">
    <fieldset>
      <legend className="sr-only">Tipo de salario</legend>
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
        {([{mode:"fixed",label:"Cantidad fija"},{mode:"range",label:"Rango salarial"}] as const).map(({mode,label})=><label key={mode} className="flex min-h-11 cursor-pointer items-center justify-center rounded-lg px-1 text-center text-xs font-bold text-muted-foreground has-checked:bg-card has-checked:text-primary has-focus-visible:ring-2 has-focus-visible:ring-primary">
          <input className="sr-only" type="radio" name="salary-mode" checked={draft.mode===mode} onChange={()=>switchMode(mode)}/>{label}
        </label>)}
      </div>
    </fieldset>
    {draft.mode==="fixed"?<label className="block min-w-0 space-y-1 text-xs font-bold">
      <span className="font-normal text-muted-foreground">{unit}</span>
      <input aria-label={concept.name} className={inputStyle} type="number" min={0} step="any" inputMode="decimal" placeholder={monthly?"Ej. 5000":"Ej. 60000"} value={draft.amount} onChange={e=>update({amount:e.target.value})}/>
    </label>:<>
      <div className="grid grid-cols-2 gap-2">
        <label className="block min-w-0 space-y-1 text-xs font-bold">Mínimo <span className="font-normal text-muted-foreground">{unit}</span>
          <input aria-label="Salario mínimo del rango" className={inputStyle} type="number" min={0} step="any" inputMode="decimal" placeholder={monthly?"5000":"60000"} value={draft.min} onChange={e=>update({min:e.target.value})}/>
        </label>
        <label className="block min-w-0 space-y-1 text-xs font-bold">Máximo <span className="font-normal text-muted-foreground">{unit}</span>
          <input aria-label="Salario máximo del rango" className={inputStyle} type="number" min={0} step="any" inputMode="decimal" placeholder={monthly?"6000":"72000"} value={draft.max} onChange={e=>update({max:e.target.value})}/>
        </label>
      </div>
      <p className="text-[11px] leading-snug text-muted-foreground">Se usa el mínimo para calcular los puntos y los importes.</p>
    </>}
  </div>;
}
