"use client";
import {Clock3,Plus} from "lucide-react";
import {GatePill} from "./DecisionComparisonCards";
import {pointsText} from "./PointsBreakdown";
import type {DecisionGateResult} from "./decisionGates";
import type {EvaluationResult,JobOffer} from "./types";

export function OfferDetailSummary({offer,result,modality,gates}:{offer:JobOffer;result:EvaluationResult;modality:string;gates:DecisionGateResult}){
  const base=result.compositeScore;
  const total=result.finalScore;
  const missing=result.missingRequired;
  const baseMax=result.groupResults.reduce((sum,g)=>sum+g.baseMax,0);
  const extraMax=result.groupResults.reduce((sum,g)=>sum+g.criteria.reduce((n,c)=>n+(c.isExtra?c.maxPoints:0),0),0);
  const totalMax=Math.round((baseMax+extraMax)*100)/100;
  const fraction=(n:number)=>totalMax>0?Math.max(0,Math.min(100,n/totalMax*100)):0;
  const baseArc=total===null?0:fraction(base??0);
  const extraArc=total===null?0:Math.min(100-baseArc,fraction(result.extraPoints));
  return <section aria-label="Resumen de la oferta" className="space-y-2 rounded-xl border border-primary/15 bg-gradient-to-b from-primary/8 to-card px-2.5 py-2.5 text-center">
    <div>
      <h3 className="break-words text-sm font-black leading-tight">{offer.company}</h3>
      <p className="text-xs leading-tight text-muted-foreground [overflow-wrap:anywhere]">{modality}</p>
    </div>
    <dl className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1.5 sm:gap-4">
      <div className="order-2 relative grid size-[116px] place-items-center sm:size-[128px]">
        <svg viewBox="0 0 120 120" className="absolute inset-0 size-full -rotate-90" aria-hidden="true">
          <circle cx="60" cy="60" r="52" fill="none" stroke="currentColor" strokeWidth="7" className="text-muted-foreground/15"/>
          {baseArc>0&&<circle cx="60" cy="60" r="52" pathLength="100" fill="none" stroke="currentColor" strokeWidth="7" strokeDasharray={`${baseArc} ${100-baseArc}`} className="text-primary motion-safe:transition-all"/>}
          {extraArc>0&&<circle cx="60" cy="60" r="52" pathLength="100" fill="none" stroke="currentColor" strokeWidth="7" strokeDasharray={`${extraArc} ${100-extraArc}`} strokeDashoffset={-baseArc} className="text-emerald-500 motion-safe:transition-all"/>}
        </svg>
        <div className="relative min-w-0">
          <dt className="text-[11px] font-semibold leading-tight text-muted-foreground">Nota total</dt>
          <dd className="text-[clamp(1.05rem,5vw,1.65rem)] font-black leading-tight tracking-tight tabular-nums text-primary">{pointsText(total)}</dd>
          {totalMax>0&&<span className="block text-[10px] leading-tight text-muted-foreground">de {pointsText(totalMax)} pt</span>}
          {missing>0&&total!==null&&<span className="block text-[10px] font-medium text-amber-700 dark:text-amber-400">Provisional</span>}
        </div>
      </div>
      <div className="order-1 min-w-0 space-y-0.5 border-r border-border/70 pr-1 sm:pr-3">
        <dt className="flex items-center justify-center gap-1 text-[11px] font-semibold leading-tight text-muted-foreground"><span className="size-2 shrink-0 rounded-full bg-primary" aria-hidden="true"/> Base</dt>
        <dd className="break-words text-lg font-bold leading-tight tabular-nums">{pointsText(base)}</dd>
        <p className="text-[10px] leading-tight text-muted-foreground">de {pointsText(Math.round(baseMax*100)/100)} pt</p>
      </div>
      <div className="order-3 min-w-0 space-y-0.5 border-l border-border/70 pl-1 sm:pl-3">
        <dt className="flex items-center justify-center gap-0.5 text-[11px] font-semibold leading-tight text-muted-foreground"><Plus size={12} aria-hidden="true" className="shrink-0 text-emerald-500"/> Extras</dt>
        <dd className="break-words text-lg font-bold leading-tight tabular-nums text-emerald-700 dark:text-emerald-400">+{pointsText(result.extraPoints)}</dd>
        <p className="text-[10px] leading-tight text-muted-foreground">máx. +{pointsText(extraMax)} pt</p>
      </div>
    </dl>
    <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11px]">
      {missing>0&&<span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-1.5 py-0.5 font-semibold text-amber-800 dark:text-amber-400">
        <Clock3 size={12} aria-hidden="true" className="shrink-0"/>{missing===1?"1 dato pendiente":`${missing} datos pendientes`}
      </span>}
      <GatePill state={gates.state}/>
    </div>
  </section>;
}
