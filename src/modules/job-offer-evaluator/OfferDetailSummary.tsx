"use client";
import {Clock3,ShieldCheck} from "lucide-react";
import {GatePill} from "./DecisionComparisonCards";
import {pointsText} from "./PointsBreakdown";
import type {DecisionGateResult} from "./decisionGates";
import type {EvaluationResult,JobOffer} from "./types";

export function OfferDetailSummary({offer,result,modality,gates}:{offer:JobOffer;result:EvaluationResult;modality:string;gates:DecisionGateResult}){
  const base=result.compositeScore;
  const hasExtras=result.extraPoints>0;
  const missing=result.missingRequired;
  return <section aria-label="Resumen de la oferta" className="grid min-w-0 justify-items-center gap-2 rounded-2xl border border-primary/15 bg-gradient-to-b from-primary/8 to-card px-3 py-3 text-center">
    <div className="min-w-0 max-w-full">
      <h3 className="break-words text-base font-black">{offer.company}</h3>
      <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{modality}</p>
    </div>
    <div className="relative grid size-28 place-items-center sm:size-32">
      <svg viewBox="0 0 112 112" className="pointer-events-none absolute inset-0 size-full text-primary" aria-hidden="true">
        <circle cx="56" cy="56" r="51" fill="none" stroke="currentColor" strokeWidth="6" className="opacity-15"/>
        {base!==null&&base>0&&<circle cx="56" cy="56" r="51" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round"
          pathLength="100" strokeDasharray={`${Math.min(100,base)} 100`} transform="rotate(-90 56 56)"/>}
      </svg>
      <p className="grid content-center gap-0.5">
        <span className="text-[11px] font-bold text-muted-foreground">Nota base</span>
        <strong className="text-[1.65rem] font-black leading-none tracking-tight tabular-nums text-primary sm:text-3xl">{pointsText(base)}</strong>
        <span className="text-[11px] tabular-nums text-muted-foreground">/ 100</span>
      </p>
    </div>
    {(hasExtras||missing>0)&&<div className="flex flex-wrap items-center justify-center gap-1.5 text-xs">
      {hasExtras&&<span className="rounded-full bg-emerald-500/10 px-2 py-1 font-bold text-emerald-800 dark:text-emerald-400">+{pointsText(result.extraPoints)} extra</span>}
      {hasExtras&&base!==null&&<span className="rounded-full bg-muted px-2 py-1 font-bold tabular-nums">Total{missing>0?" provisional":""}: {pointsText(result.finalScore)}</span>}
      {missing>0&&<span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-1 font-semibold text-amber-800 dark:text-amber-400">
        <Clock3 size={12} aria-hidden="true" className="shrink-0"/>{missing===1?"1 dato pendiente":`${missing} datos pendientes`}
      </span>}
    </div>}
    {gates.state==="reference"&&<span className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted-foreground"><ShieldCheck size={12} aria-hidden="true"/> Puesto de referencia</span>}
    {gates.state==="not_configured"&&<GatePill state={gates.state}/>}
  </section>;
}
