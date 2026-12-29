"use client";
import {useId,useRef,useState} from "react";
import {Check,ChevronDown} from "lucide-react";
import {Meter} from "./VisualControls";
import type {CareerLevel} from "./careerRubric";

export function CareerEvidenceField({name,levels,value,confirmed,onChange}:{name:string;levels:readonly CareerLevel[];value:number|undefined;confirmed:boolean;onChange:(level:CareerLevel|undefined)=>void}){
  const id=useId();
  const trigger=useRef<HTMLButtonElement>(null);
  const [open,setOpen]=useState(false);
  const level=confirmed?levels.find(entry=>entry.score===value):undefined;
  const old=value!==undefined&&!level;
  const label=level?.label??(old?"Valoración anterior":"Por confirmar");
  function choose(entry:CareerLevel|undefined){
    onChange(entry);
    setOpen(false);
    trigger.current?.focus();
  }
  return <div className="overflow-hidden rounded-lg border border-border/70 bg-muted/30">
    <button ref={trigger} aria-expanded={open} aria-controls={id} type="button" onClick={()=>setOpen(!open)}
      aria-label={`Situación confirmada: ${name}. ${label}`}
      className="flex min-h-11 w-full items-center gap-2 px-2.5 py-1.5 text-left hover:bg-muted/70 aria-expanded:bg-primary/5">
      <span className="min-w-0 flex-1 break-words"><span className="block text-[11px] font-semibold text-muted-foreground">Situación confirmada</span><strong className="text-sm">{label}</strong></span>
      {value!==undefined&&<span className="shrink-0 whitespace-nowrap rounded bg-primary/10 px-1.5 py-0.5 text-xs font-bold tabular-nums text-primary">{value}/10</span>}
      <ChevronDown size={16} aria-hidden="true" className={`shrink-0 text-muted-foreground ${open?"rotate-180":""}`}/>
    </button>
    {value!==undefined&&<div className="px-2.5 pb-2"><Meter value={value} max={10} tone="bg-primary" height="h-1"/></div>}
    <div id={id} hidden={!open} className="border-t border-border/70">
      <ul className="divide-y divide-border/70">
        {levels.map(entry=><li key={entry.score}>
          <button type="button" aria-pressed={entry===level} onClick={()=>choose(entry)} className="flex min-h-11 w-full items-center gap-2 px-2.5 py-2 text-left text-xs hover:bg-muted/70 aria-pressed:bg-primary/10">
            <span className="min-w-0 flex-1 break-words"><strong className="block">{entry.label}</strong><span className="text-muted-foreground">{entry.evidence}</span></span>
            <span className="flex shrink-0 items-center gap-1 whitespace-nowrap font-bold tabular-nums text-primary">{entry.score}/10{entry===level&&<Check size={12} aria-hidden="true"/>}</span>
          </button>
        </li>)}
      </ul>
      <button type="button" onClick={()=>choose(undefined)} className="min-h-11 w-full border-t border-border/70 px-2.5 text-left text-xs font-semibold text-muted-foreground hover:bg-muted/70">Dejar por confirmar</button>
    </div>
  </div>;
}
