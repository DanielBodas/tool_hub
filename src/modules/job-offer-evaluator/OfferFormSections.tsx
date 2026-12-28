"use client";

import {BriefcaseBusiness, CalendarClock, ChartNoAxesCombined, Check, ChevronDown, Gauge, Layers, ShieldCheck, Wallet} from "lucide-react";
import type {ReactNode} from "react";

export type OfferFormSection = "position" | "evaluation" | "application";

const steps = [
  {id:"position", title:"Puesto", Icon:BriefcaseBusiness},
  {id:"evaluation", title:"Evaluación", Icon:Gauge},
  {id:"application", title:"Candidatura", Icon:CalendarClock},
] as const;

export function OfferFormNavigation({active,onSelect}:{active:OfferFormSection;onSelect:(step:OfferFormSection)=>void}){
  return <nav aria-label="Secciones de la oferta" className="grid grid-cols-3 gap-1 rounded-lg bg-muted/75 p-0.5">
    {steps.map(({id,title,Icon})=><button type="button" key={id} id={`offer-tab-${id}`}
      aria-controls={`offer-step-${id}`} aria-pressed={active===id} onClick={()=>onSelect(id)}
      className="flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-md px-1.5 text-xs font-bold text-muted-foreground hover:bg-card/70 aria-pressed:bg-card aria-pressed:text-primary aria-pressed:shadow-2xs">
      <Icon className="shrink-0" size={15} aria-hidden="true"/>{title}
    </button>)}
  </nav>;
}

export function OfferFormProgress({total,ready}:{total:number;ready:number}){
  const remaining=total-ready;
  return <section aria-label="Avance de la evaluación" className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 px-0.5 py-0.5">
    <h3 className="text-sm font-black">Datos y valoraciones</h3>
    <p className="text-xs font-medium text-muted-foreground">
      {total===0?"Sin criterios para la nota base":remaining===0?"Evaluación completa":remaining===1?"1 criterio pendiente":`${remaining} criterios pendientes`}
    </p>
  </section>;
}

const groupIcons:Record<string,typeof Wallet>={
  g_direct:Wallet,
  g_flexibility:CalendarClock,
  g_role:ChartNoAxesCombined,
  g_environment:ShieldCheck,
};

export function OfferFormGroup({id,label,total,ready,children}:{id:string;label:string;total:number;ready:number;children:ReactNode}){
  const Icon=groupIcons[id]??Layers;
  const done=total>0&&ready===total;
  const remaining=total-ready;
  const status=total===0?"Sin peso base":done?"Completo":ready===0?"Por rellenar":remaining===1?"Queda 1 criterio":`Quedan ${remaining} criterios`;
  return <details name="offer-editor" data-offer-form-group className="group min-w-0">
    <summary className="flex min-h-[3.6rem] cursor-pointer list-none items-center gap-2.5 px-2.5 py-1.5 hover:bg-muted/40 marker:hidden group-open:bg-primary/7 [&::-webkit-details-marker]:hidden">
      <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${done?"bg-teal-500/10 text-teal-800 dark:text-teal-400":"bg-muted text-muted-foreground group-open:bg-primary/10 group-open:text-primary"}`}>
        <Icon size={16} aria-hidden="true"/>
      </span>
      <span className="min-w-0 flex-1 space-y-0.5">
        <strong className="block text-[13px] leading-tight [overflow-wrap:anywhere]">{label}</strong>
        <span className={`flex items-center gap-0.5 text-[11px] leading-tight ${done?"font-semibold text-teal-800 dark:text-teal-400":"text-muted-foreground"}`}>
          {done&&<Check size={11} className="shrink-0" aria-hidden="true"/>}{status}
        </span>
      </span>
      <ChevronDown size={16} aria-hidden="true" className="shrink-0 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none"/>
    </summary>
    <div className="min-w-0 space-y-2 border-t border-border/70 bg-muted/35 p-2">{children}</div>
  </details>;
}
