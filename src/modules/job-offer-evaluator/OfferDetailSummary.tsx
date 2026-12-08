"use client";
import {Clock3,ShieldCheck} from "lucide-react";
import {GatePill} from "./DecisionComparisonCards";
import {pointsText} from "./PointsBreakdown";
import {Meter} from "./VisualControls";
import type {DecisionGateResult} from "./decisionGates";
import type {EvaluationResult,JobOffer} from "./types";

export function OfferDetailSummary({offer,result,modality,gates}:{offer:JobOffer;result:EvaluationResult;modality:string;gates:DecisionGateResult}){
  const base=result.compositeScore;
  const hasExtras=result.extraPoints>0;
  const missing=result.missingRequired;
  return <section aria-label="Resumen de la oferta" className="grid min-w-0 justify-items-center gap-1 rounded-xl border border-primary/15 bg-gradient-to-b from-primary/8 to-card px-2.5 py-2 text-center">
    <div className="min-w-0 max-w-full">
      <h3 className="break-words text-sm font-black leading-tight">{offer.company}</h3>
      <p className="text-xs leading-tight text-muted-foreground [overflow-wrap:anywhere]">{modality}</p>
    </div>
    <div className="w-full max-w-48 space-y-0.5">
      <p className="flex flex-wrap items-baseline justify-center gap-x-1.5 leading-none">
        <span className="text-[11px] font-bold text-muted-foreground">Nota base</span>
        <span className="whitespace-nowrap"><strong className="text-xl font-black leading-none tracking-tight tabular-nums text-primary">{pointsText(base)}</strong>
          <span className="ml-1 text-[11px] tabular-nums text-muted-foreground">/ 100</span></span>
      </p>
      <Meter value={base} height="h-1"/>
    </div>
    {(hasExtras||missing>0)&&<div className="flex flex-wrap items-center justify-center gap-1 text-[11px]">
      {hasExtras&&<span className="rounded-full bg-muted px-1.5 py-0.5 font-bold tabular-nums">
        <span className="text-emerald-800 dark:text-emerald-400">+{pointsText(result.extraPoints)} extra</span>
        {base!==null&&<span><span className="sr-only">{missing>0?" · Total provisional: ":" · Total: "}</span><span aria-hidden="true"> · {pointsText(result.finalScore)} total</span></span>}
      </span>}
      {missing>0&&<span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-1.5 py-0.5 font-semibold text-amber-800 dark:text-amber-400">
        <Clock3 size={12} aria-hidden="true" className="shrink-0"/>{missing===1?"1 dato pendiente":`${missing} datos pendientes`}
      </span>}
    </div>}
    {gates.state==="reference"&&<span className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted-foreground"><ShieldCheck size={12} aria-hidden="true"/> Puesto de referencia</span>}
    {gates.state==="not_configured"&&<GatePill state={gates.state}/>}
  </section>;
}
