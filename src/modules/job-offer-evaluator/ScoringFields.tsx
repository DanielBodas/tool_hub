"use client";
import type { Concept, ScoreMode } from "./types";
import { Fold } from "./OfferLayout";
import { pointsText } from "./PointsBreakdown";
import { scoreScale } from "./initialData";

export const inputStyle = "w-full px-3 py-2 rounded-xl border border-border bg-background font-bold text-foreground";
export const unitNames: Record<Concept["unit"], string> = {
  EUR_YEAR:"€/año", EUR_MONTH:"€/mes", DAYS_YEAR:"días/año", DAYS_WEEK:"días/semana",
  MINUTES_DAY:"min/día", SCORE_10:"puntos", BOOLEAN:"Sí / No", CUSTOM:"Unidad propia",
};
export const scoreModeNames: Record<ScoreMode,string> = {
  objective:"Dato medible", personal:"Mi valoración", both:"Dato + valoración",
};

export function ScoringFields({concept, update, section, maxPoints}: {concept:Concept; update:(patch:Partial<Concept>)=>void;section:"data"|"points";maxPoints?:number}) {
  const mode=concept.scoreMode??"objective", fuel=concept.objectiveSource==="fuel", [zero,ten]=scoreScale(concept);
  const number=(label:string,value:number,onChange:(s:string)=>void,min?:number,max?:number)=>(
    <label className="space-y-1 block"><span>{label}</span>
      <input className={inputStyle} type="number" step="any" min={min} max={max} value={value}
        onChange={e=>onChange(e.target.value)}/>
    </label>
  );
  if(section==="data")return <div className="space-y-3">
    <fieldset>
      <legend className="font-black mb-1">Qué se registra en cada oferta</legend>
      <div className="grid grid-cols-3 gap-1">
        {([{key:"objective",label:"Dato"},{key:"personal",label:"Opinión"},{key:"both",label:"Ambos"}] as const).map(({key,label})=>(
          <label key={key} className={`min-h-11 flex items-center justify-center gap-1 rounded-xl border p-1 text-[11px] sm:text-xs font-bold cursor-pointer ${mode===key?"bg-primary/10 border-primary/40 text-primary":"bg-background border-border"}`}>
            <input className="size-3 accent-primary" type="radio" name="score-mode" value={key} checked={mode===key} onChange={()=>update({scoreMode:key})}/>{label}
          </label>
        ))}
      </div>
      <p className="text-xs text-muted-foreground mt-1.5">{mode==="personal"?"Das una nota de 0 a 10 por oferta.":mode==="objective"?"Introduces un dato medible por oferta.":"Introduces un dato y tu nota de 0 a 10."}</p>
    </fieldset>
    {mode!=="personal"&&<div className="grid gap-2 sm:grid-cols-2">
      <label className="block space-y-1"><span>Origen del dato</span>
        <select className={inputStyle} value={fuel?"fuel":"value"} onChange={e=>update({objectiveSource:e.target.value as "fuel"|"value",scoreZero:undefined,scoreTen:undefined})}>
          <option value="value">Se rellena en la ficha</option><option value="fuel">Combustible del desplazamiento (€/año)</option>
        </select>
      </label>
      {!fuel&&<label className="block space-y-1"><span>Unidad</span>
        <select className={inputStyle} value={concept.unit} onChange={e=>update({unit:e.target.value as Concept["unit"],scoreZero:undefined,scoreTen:undefined})}>
          {Object.entries(unitNames).map(([v,n])=><option key={v} value={v}>{n}</option>)}
        </select>
      </label>}
      {!fuel&&concept.unit==="CUSTOM"&&<label className="block space-y-1"><span>Nombre de la unidad</span>
        <input className={inputStyle} value={concept.customUnit??""} maxLength={24} placeholder="Ej. horas/mes" onChange={e=>update({customUnit:e.target.value})}/>
      </label>}
    </div>}
    {mode!=="personal"&&!fuel&&concept.unit!=="EUR_YEAR"&&concept.unit!=="EUR_MONTH"&&<Fold label="Equivalencia en euros" meta="Opcional" nested>
      <p className="mb-2 text-xs text-muted-foreground">Solo afecta al valor anual estimado, no a la puntuación.</p>
      {number("Valor económico anual por unidad (€)",concept.monetaryEquivalencePerUnit??0,x=>update({monetaryEquivalencePerUnit:Number(x)}))}
    </Fold>}
  </div>;
  return <div className="space-y-3">
    <section className="rounded-xl border border-border bg-muted/50 p-3 space-y-2" aria-label="Aportación a la nota">
      <h3 className="font-bold">Aportación a la nota</h3>
      <label className="block space-y-1">Cómo cuenta
        <select className={inputStyle} value={concept.optional?"extra":"base"} onChange={e=>update({optional:e.target.value==="extra"})}>
          <option value="base">Nota base</option><option value="extra">Extra opcional</option>
        </select>
      </label>
      {concept.optional
        ?<>{number("Máximo de puntos extra",concept.bonusPoints??3,x=>update({bonusPoints:Number(x)}),0,20)}
          <p className="text-xs text-muted-foreground">Si no existe o queda en blanco, suma 0. No quita peso a otros conceptos.</p></>
        :<>
          {number("Peso dentro del grupo (0–10)",concept.weight,x=>update({weight:Number(x)}),0,10)}
          {maxPoints!==undefined&&<p className="text-xs text-muted-foreground">Con este peso puede aportar hasta <strong className="text-primary">{pointsText(maxPoints)} puntos</strong> a la nota base.</p>}
        </>}
    </section>
    {mode!=="personal"&&<section className="rounded-xl border border-border bg-muted/50 p-3 space-y-2" aria-label="Escala del dato">
      <h3 className="font-bold">Escala del dato</h3>
      {fuel||concept.unit!=="BOOLEAN"?<div className="grid grid-cols-2 gap-2">
        {number("Dato = 0/10",zero,x=>update({scoreZero:x===""?undefined:Number(x)}))}
        {number("Dato = 10/10",ten,x=>update({scoreTen:x===""?undefined:Number(x)}))}
      </div>:<label className="flex items-center gap-2">
        <input type="checkbox" checked={!concept.isPositive} onChange={e=>update({isPositive:!e.target.checked,scoreZero:undefined,scoreTen:undefined})}/> «No» puntúa mejor
      </label>}
      <p className="text-xs text-muted-foreground">Si menos es mejor, pon el valor inferior en «Dato = 10/10».</p>
    </section>}
    {mode==="both"&&<section className="rounded-xl border border-border bg-muted/50 p-3 space-y-2" aria-label="Mezcla de dato y valoración">
      <h3 className="font-bold">Dato frente a valoración personal</h3>
      {number("Peso de mi valoración (%)",concept.personalWeight??50,x=>update({personalWeight:Number(x)}),0,100)}
      <p className="text-xs text-muted-foreground">El otro {pointsText(100-(concept.personalWeight??50))} % lo aporta el dato.</p>
    </section>}
  </div>;
}
