"use client";

import {ArrowLeft, ArrowRight, Beaker, BriefcaseBusiness, Copy, FlaskConical, ShieldCheck} from "lucide-react";
import {Editor,compactButton,primaryButton} from "./OfferLayout";
import type {ConceptGroup} from "./types";

import type {DecisionPreviewKind} from "./decisionPreview";

export function DecisionPreviewLauncher({onOpen,disabled=false}:{onOpen:()=>void;disabled?:boolean}){
  return <button type="button" onClick={onOpen} disabled={disabled}
    className="flex min-h-14 w-full items-center gap-2.5 rounded-xl border border-primary/25 bg-primary/5 p-2.5 text-left hover:bg-primary/10 disabled:opacity-50">
    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><FlaskConical size={18} aria-hidden="true"/></span>
    <span className="min-w-0 flex-1"><strong className="block text-sm">Probar nueva plantilla</strong><span className="block text-xs text-muted-foreground">Mínimos, conciliación y valor real de cada oferta</span></span>
    <ArrowRight size={16} aria-hidden="true" className="shrink-0 text-primary"/>
  </button>;
}

export function DecisionPreviewPicker({onClose,onSelect,canCopy}:{
  onClose:()=>void;onSelect:(kind:DecisionPreviewKind)=>void;canCopy:boolean;
}){
  return <Editor title="Nueva plantilla de decisión" onClose={onClose}
    footer={<button type="button" onClick={onClose} className={compactButton+" w-full sm:w-auto"}>Volver a mis ofertas</button>}>
    <div className="space-y-2 rounded-xl border border-primary/25 bg-primary/5 p-3">
      <p className="font-black">Compara primero lo que no estás dispuesto a ceder.</p>
      <p className="text-xs text-muted-foreground">Una nota alta no compensa un mínimo incumplido. Los extras tampoco cambian la nota base.</p>
      <div className="grid grid-cols-2 gap-1">
        {[["30 %","Retribución"],["30 %","Conciliación"],["25 %","Puesto y futuro"],["15 %","Entorno"]].map(([value,label])=><div key={label} className="min-w-0 rounded-lg bg-card p-2">
          <strong className="block text-primary">{value}</strong><span className="text-xs text-muted-foreground">{label}</span>
        </div>)}
      </div>
    </div>
    <div className="space-y-2">
      <button type="button" className={primaryButton+" w-full gap-2"} onClick={()=>onSelect("demo")}><Beaker size={16} aria-hidden="true"/> Ver ejemplo con dos puestos</button>
      {canCopy&&<button type="button" className={compactButton+" w-full gap-2"} onClick={()=>onSelect("copy")}><Copy size={16} aria-hidden="true"/> Probar con una copia de mis ofertas</button>}
      <p className="flex gap-2 rounded-lg bg-muted/50 p-2 text-xs text-muted-foreground"><ShieldCheck size={16} aria-hidden="true" className="shrink-0 text-primary"/> La prueba se guarda en este navegador. No cambia tus ofertas ni tus criterios originales.</p>
    </div>
  </Editor>;
}

export function DecisionPreviewBanner({kind,onExit,onSwitch}:{kind:DecisionPreviewKind;onExit:()=>void;onSwitch:()=>void}){
  return <section aria-label="Modo de prueba" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/25 bg-primary/5 px-2.5 py-1.5">
    <div className="flex min-w-0 items-center gap-2">
      <Beaker aria-hidden="true" size={16} className="shrink-0 text-primary"/>
      <div className="min-w-0"><strong className="block text-xs">{kind==="demo"?"Ejemplo ficticio":"Copia de prueba"}</strong><p className="text-[11px] text-muted-foreground">Los cambios solo se guardan aquí</p></div>
    </div>
    <div className="flex flex-wrap gap-1">
      <button type="button" onClick={onSwitch} className="inline-flex min-h-11 items-center gap-1 px-2 text-xs font-bold text-primary">Cambiar prueba</button>
      <button type="button" onClick={onExit} className={compactButton+" gap-1.5"}><ArrowLeft size={14} aria-hidden="true"/> Mis ofertas originales</button>
    </div>
  </section>;
}

export function DecisionProfileControls({groups,onSelect}:{groups:ConceptGroup[];onSelect:(weights:number[])=>void}){
  const ids=["g_direct","g_flexibility","g_role","g_environment"];
  if(groups.length!==ids.length||!ids.every(id=>groups.some(g=>g.id===id)))return null;
  const profiles=[{name:"Equilibrado",weights:[30,30,25,15]},{name:"Conciliación primero",weights:[25,40,20,15]}];
  return <div className="space-y-1.5 rounded-xl border border-border bg-card p-2.5" aria-label="Repartos recomendados">
    <p className="flex items-center gap-1.5 text-xs font-bold"><BriefcaseBusiness size={15} aria-hidden="true" className="text-primary"/> Prueba dos repartos</p>
    <div className="grid grid-cols-2 gap-1.5">
      {profiles.map(({name,weights})=><button type="button" key={name}
        aria-pressed={ids.every((id,i)=>groups.find(g=>g.id===id)?.weight===weights[i])}
        className={compactButton+" min-w-0 flex-col gap-0.5 px-1 text-center aria-pressed:border-primary/40 aria-pressed:bg-primary/10"} onClick={()=>onSelect(weights)}>
        {name}<span aria-hidden="true" className="text-[11px] text-muted-foreground">{weights.join(" · ")}</span>
      </button>)}
    </div>
  </div>;
}
