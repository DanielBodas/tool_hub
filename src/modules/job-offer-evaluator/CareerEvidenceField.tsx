"use client";
import {useId} from "react";
import {Meter} from "./VisualControls";
import {inputStyle} from "./ScoringFields";
import type {CareerLevel} from "./careerRubric";

export function CareerEvidenceField({name,levels,value,confirmed,onChange}:{name:string;levels:readonly CareerLevel[];value:number|undefined;confirmed:boolean;onChange:(level:CareerLevel|undefined)=>void}){
  const hint=useId();
  const level=confirmed?levels.find(entry=>entry.score===value):undefined;
  const old=value!==undefined&&!level;
  return <div className="space-y-1.5 rounded-lg border border-border/70 bg-muted/40 p-2.5">
    <label className="block space-y-1 text-xs font-bold">Situación confirmada
      <select aria-label={`Situación confirmada: ${name}`} aria-describedby={hint} className={inputStyle}
        value={old?"previous":value===undefined?"":String(value)}
        onChange={event=>{const key=event.currentTarget.value;onChange(key===""?undefined:levels.find(x=>String(x.score)===key));}}>
        <option value="">Por confirmar</option>
        {old&&<option value="previous" disabled>Valoración anterior ({value}/10)</option>}
        {levels.map(x=><option key={x.score} value={x.score}>{x.label}</option>)}
      </select>
    </label>
    <p id={hint} className="text-xs text-muted-foreground">{level?.evidence??(old?"Conserva la nota guardada hasta elegir una situación.":"Si solo hay una promesa, déjalo pendiente.")}</p>
    {value!==undefined&&<div className="flex items-center gap-2"><Meter value={value} max={10} tone="bg-primary" height="h-1.5"/><strong className="shrink-0 text-xs text-primary">{value}/10</strong></div>}
  </div>;
}
