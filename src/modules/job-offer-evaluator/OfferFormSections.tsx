"use client";

import {BriefcaseBusiness, CalendarClock, ChartNoAxesCombined, Check, ChevronDown, Gauge, Layers, ShieldCheck, Wallet} from "lucide-react";
import type {ReactNode} from "react";
import {Meter} from "./VisualControls";

export type OfferFormSection = "position" | "evaluation";

const steps = [
  {id:"position", title:"Puesto", caption:"Datos básicos", Icon:BriefcaseBusiness},
  {id:"evaluation", title:"Evaluación", caption:"Condiciones y valoración", Icon:Gauge},
] as const;

export function OfferFormNavigation({active,onSelect}:{active:OfferFormSection;onSelect:(step:OfferFormSection)=>void}){
  return <nav aria-label="Secciones de la oferta" className="grid grid-cols-2 gap-1.5">
    {steps.map(({id,title,caption,Icon})=><button type="button" key={id} id={`offer-tab-${id}`}
      aria-label={title} aria-controls={`offer-step-${id}`} aria-pressed={active===id}
      onClick={()=>onSelect(id)}
      className="group relative flex min-h-12 min-w-0 items-center gap-1.5 rounded-lg border border-border/70 bg-card px-1.5 py-1.5 text-left hover:bg-muted/50 aria-pressed:border-primary/35 aria-pressed:bg-primary/8 sm:gap-2 sm:px-2.5">
      <span className="grid size-7 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground group-aria-pressed:bg-primary/12 group-aria-pressed:text-primary">
        <Icon size={16} aria-hidden="true"/>
      </span>
      <span className="min-w-0">
        <strong className="block text-xs leading-tight group-aria-pressed:text-primary">{title}</strong>
        <span className="block text-[10px] leading-tight text-muted-foreground">{caption}</span>
      </span>
    </button>)}
  </nav>;
}

export function OfferFormProgress({total,ready}:{total:number;ready:number}){
  return <section aria-label="Avance de la evaluación" className="space-y-1.5 rounded-xl border border-primary/15 bg-primary/5 px-2.5 py-2">
    <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
      <h3 className="text-sm font-black">Datos y valoraciones</h3>
      {total>0&&<span className="text-xs font-semibold tabular-nums text-muted-foreground">{ready} de {total} listos</span>}
    </div>
    {total>0?<Meter value={ready} max={total} height="h-1.5" tone={ready===total?"bg-teal-600 dark:bg-teal-400":"bg-primary"}/>:
      <p className="text-xs text-muted-foreground">No hay criterios con peso en la nota base.</p>}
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
  return <details name="offer-editor" className="group min-w-0 overflow-hidden rounded-xl border border-border bg-card open:border-primary/35">
    <summary className="flex min-h-14 cursor-pointer list-none items-center gap-2 px-2.5 py-1.5 hover:bg-muted/40 marker:hidden group-open:bg-primary/8 [&::-webkit-details-marker]:hidden">
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/8 text-primary">
        <Icon size={16} aria-hidden="true"/>
      </span>
      <span className="min-w-0 flex-1 text-[13px] font-bold leading-tight [overflow-wrap:anywhere]">{label}</span>
      {total>0&&<span className="w-10 shrink-0 space-y-0.5 text-right text-[11px] font-semibold tabular-nums text-muted-foreground">
        <span className="flex items-center justify-end gap-0.5 whitespace-nowrap"><span className="sr-only">Conceptos completados: </span>{done&&<Check size={11} className="text-teal-700 dark:text-teal-400" aria-hidden="true"/>}{ready}/{total}</span>
        <Meter value={ready} max={total} height="h-1" tone={done?"bg-teal-600 dark:bg-teal-400":"bg-primary"}/>
      </span>}
      <ChevronDown size={16} aria-hidden="true" className="shrink-0 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none"/>
    </summary>
    <div className="min-w-0 space-y-2 border-t border-border/70 bg-muted/35 p-2">{children}</div>
  </details>;
}
