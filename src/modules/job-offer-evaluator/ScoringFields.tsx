"use client";
import type { Concept, ScoreMode } from "./types";
import { scoreScale } from "./initialData";

export const inputStyle = "w-full px-3 py-2 rounded-xl border border-border bg-background font-bold text-foreground";
export const unitNames: Record<Concept["unit"], string> = {
  EUR_YEAR:"€/año", EUR_MONTH:"€/mes", DAYS_YEAR:"días/año", DAYS_WEEK:"días/semana",
  MINUTES_DAY:"min/día", SCORE_10:"puntos", BOOLEAN:"Sí / No", CUSTOM:"Unidad propia",
};
export const scoreModeNames: Record<ScoreMode,string> = {
  objective:"Dato medible", personal:"Mi valoración", both:"Dato + valoración",
};

export function ScoringFields({concept, update}: {concept:Concept; update:(patch:Partial<Concept>)=>void}) {
  const mode=concept.scoreMode??"objective", fuel=concept.objectiveSource==="fuel", [zero,ten]=scoreScale(concept);
  const number=(label:string,value:number,onChange:(s:string)=>void,min?:number,max?:number)=>(
    <label className="space-y-1 block"><span>{label}</span>
      <input className={inputStyle} type="number" step="any" min={min} max={max} value={value}
        onChange={e=>onChange(e.target.value)}/>
    </label>
  );
  return <div className="space-y-3">
    <fieldset>
      <legend className="font-black mb-1">¿Qué se evalúa?</legend>
      <div className="grid grid-cols-3 gap-1">
        {([{key:"objective",label:"Dato"},{key:"personal",label:"Opinión"},{key:"both",label:"Ambos"}] as const).map(({key,label})=>(
          <label key={key} className={`min-h-11 flex items-center justify-center gap-1 rounded-xl border p-1 text-[11px] sm:text-xs font-bold cursor-pointer ${mode===key?"bg-primary/10 border-primary/40 text-primary":"bg-background border-border"}`}>
            <input className="size-3 accent-primary" type="radio" name="score-mode" value={key} checked={mode===key} onChange={()=>update({scoreMode:key})}/>{label}
          </label>
        ))}
      </div>
      <p className="text-xs text-muted-foreground mt-1.5">{mode==="personal"?"Tú das una nota de 0 a 10 en cada oferta.":mode==="objective"?"Introduces un dato y se aplica la misma escala a todas las ofertas.":"Introduces un dato y añades tu propia nota de 0 a 10."}</p>
    </fieldset>
    <label className="flex items-center gap-2 min-h-9">
      <input type="checkbox" className="accent-primary size-4" checked={!!concept.optional} onChange={e=>update({optional:e.target.checked})}/>
      <span>Opcional · si falta, no penaliza ni bloquea</span>
    </label>
    {mode!=="personal"&&<div className="grid gap-2 sm:grid-cols-2">
      {fuel&&<p className="rounded-lg border border-border bg-muted/40 p-2 text-xs">Dato calculado: coste de combustible en €/año</p>}
      {!fuel&&<label className="block space-y-1"><span>Unidad</span>
        <select className={inputStyle} value={concept.unit} onChange={e=>update({unit:e.target.value as Concept["unit"],scoreZero:undefined,scoreTen:undefined})}>
          {Object.entries(unitNames).map(([v,n])=><option key={v} value={v}>{n}</option>)}
        </select>
      </label>}
      {!fuel&&concept.unit==="CUSTOM"&&<label className="block space-y-1"><span>Nombre de la unidad</span>
        <input className={inputStyle} value={concept.customUnit??""} maxLength={24} placeholder="Ej. horas/mes" onChange={e=>update({customUnit:e.target.value})}/>
      </label>}
    </div>}
    <details className="rounded-xl border border-border bg-muted/30 p-3">
      <summary className="cursor-pointer font-bold py-1">Cómo puntúa <span className="text-xs font-normal text-muted-foreground">· peso {concept.weight}/10</span></summary>
      <div className="space-y-3 mt-2">
        {mode!=="personal"&&<label className="block space-y-1"><span>Origen del dato</span>
        <select className={inputStyle} value={fuel?"fuel":"value"} onChange={e=>update({objectiveSource:e.target.value as "fuel"|"value",scoreZero:undefined,scoreTen:undefined})}>
          <option value="value">Se rellena en la ficha</option><option value="fuel">Combustible del desplazamiento (€/año)</option>
        </select>
      </label>}
        {number("Peso del concepto (0–10)",concept.weight,x=>update({weight:Number(x)}),0,10)}
        {mode!=="personal"&&(fuel||concept.unit!=="BOOLEAN")&&<div className="grid grid-cols-2 gap-2">
          {number("Dato que da 0 puntos",zero,x=>update({scoreZero:x===""?undefined:Number(x)}))}
          {number("Dato que da 10 puntos",ten,x=>update({scoreTen:x===""?undefined:Number(x)}))}
        </div>}
        {mode!=="personal"&&concept.unit==="BOOLEAN"&&!fuel&&<label className="flex gap-2 items-center">
          <input type="checkbox" checked={!concept.isPositive} onChange={e=>update({isPositive:!e.target.checked,scoreZero:undefined,scoreTen:undefined})}/> «No» puntúa mejor
        </label>}
        {mode==="both"&&number("Peso de mi valoración (%)",concept.personalWeight??50,x=>update({personalWeight:Number(x)}),0,100)}
        {mode!=="personal"&&<p className="text-muted-foreground">Usa la misma escala para todas las ofertas. Si menos es mejor, pon el valor inferior en «10 puntos».</p>}
        {mode!=="personal"&&!fuel&&concept.unit!=="EUR_YEAR"&&concept.unit!=="EUR_MONTH"&&number("Valor económico anual por unidad (€)",concept.monetaryEquivalencePerUnit??0,x=>update({monetaryEquivalencePerUnit:Number(x)}))}
      </div>
    </details>
  </div>;
}
