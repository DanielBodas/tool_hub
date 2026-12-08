"use client";

import {ArrowLeft, Beaker, BriefcaseBusiness} from "lucide-react";
import {compactButton} from "./OfferLayout";
import type {ConceptGroup} from "./types";

export function DecisionExampleBanner({onExit}:{onExit:()=>void}){
  return <section aria-label="Ejemplo ficticio" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/25 bg-primary/5 px-2.5 py-1.5">
    <div className="flex min-w-0 items-center gap-2">
      <Beaker aria-hidden="true" size={16} className="shrink-0 text-primary"/>
      <div className="min-w-0"><strong className="block text-xs">Ejemplo ficticio</strong><p className="text-[11px] text-muted-foreground">No cambia tus ofertas</p></div>
    </div>
    <button type="button" onClick={onExit} className={compactButton+" gap-1.5"}><ArrowLeft size={14} aria-hidden="true"/> Volver a mis ofertas</button>
  </section>;
}

export function DecisionProfileControls({groups,onSelect,disabled=false}:{groups:ConceptGroup[];disabled?:boolean;onSelect:(weights:number[])=>void}){
  const ids=["g_direct","g_flexibility","g_role","g_environment"];
  if(groups.length!==ids.length||!ids.every(id=>groups.some(g=>g.id===id)))return null;
  const profiles=[{name:"Equilibrado",weights:[30,30,25,15]},{name:"Conciliación primero",weights:[25,40,20,15]}];
  return <div className="space-y-1.5 rounded-xl border border-border bg-card p-2.5" aria-label="Repartos recomendados">
    <p className="flex items-center gap-1.5 text-xs font-bold"><BriefcaseBusiness size={15} aria-hidden="true" className="text-primary"/> Repartos recomendados</p>
    <div className="grid grid-cols-2 gap-1.5">
      {profiles.map(({name,weights})=><button type="button" key={name} disabled={disabled}
        aria-pressed={ids.every((id,i)=>groups.find(g=>g.id===id)?.weight===weights[i])}
        className={compactButton+" min-w-0 flex-col gap-0.5 px-1 text-center aria-pressed:border-primary/40 aria-pressed:bg-primary/10"} onClick={()=>onSelect(weights)}>
        {name}<span aria-hidden="true" className="text-[11px] text-muted-foreground">{weights.join(" · ")}</span>
      </button>)}
    </div>
  </div>;
}
