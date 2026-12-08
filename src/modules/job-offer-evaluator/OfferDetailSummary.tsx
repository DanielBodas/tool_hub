"use client";
import {Clock3,Plus,ShieldCheck} from "lucide-react";
import {GatePill} from "./DecisionComparisonCards";
import {pointsText} from "./PointsBreakdown";
import {Meter} from "./VisualControls";
import type {DecisionGateResult} from "./decisionGates";
import type {EvaluationResult,JobOffer} from "./types";

export function OfferDetailSummary({offer,result,modality,gates}:{offer:JobOffer;result:EvaluationResult;modality:string;gates:DecisionGateResult}){
  const base=result.compositeScore;
  const missing=result.missingRequired;
  return <section aria-label="Resumen de la oferta" className="space-y-1.5 rounded-xl border border-primary/15 bg-gradient-to-b from-primary/8 to-card px-2.5 py-2 text-center">
    <div>
      <h3 className="break-words text-sm font-black leading-tight">{offer.company}</h3>
      <p className="text-xs leading-tight text-muted-foreground [overflow-wrap:anywhere]">{modality}</p>
    </div>
    <dl className="grid grid-cols-3 gap-1">
      <div className="order-2 min-w-0 space-y-0.5 rounded-lg bg-primary/10 px-1.5 py-1">
        <dt className="text-[11px] font-bold leading-tight text-primary">Nota base</dt>
        <dd className="whitespace-nowrap leading-none"><strong className="text-xl font-black tabular-nums text-primary">{pointsText(base)}</strong>
          <span className="ml-0.5 text-[10px] text-muted-foreground">/ 100</span></dd>
        <Meter value={base} height="h-1"/>
      </div>
      <div className="order-1 grid content-center rounded-lg border border-border/70 bg-card/70 py-1">
        <dt className="inline-flex items-center justify-center gap-0.5 text-[11px] leading-tight text-muted-foreground"><Plus size={10} aria-hidden="true"/> Extras</dt>
        <dd className="text-base font-bold leading-tight tabular-nums text-emerald-800 dark:text-emerald-400">+{pointsText(result.extraPoints)}</dd>
      </div>
      <div className="order-3 grid content-center rounded-lg border border-border/70 bg-card/70 py-1">
        <dt className="text-[11px] leading-tight text-muted-foreground">Total{missing>0&&<span className="sr-only"> provisional</span>}</dt>
        <dd className="text-base font-bold leading-tight tabular-nums">{pointsText(result.finalScore)}</dd>
      </div>
    </dl>
    {(missing>0||gates.state==="reference"||gates.state==="not_configured")&&<div className="flex flex-wrap items-center justify-center gap-1 text-[11px]">
      {missing>0&&<span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-1.5 py-0.5 font-semibold text-amber-800 dark:text-amber-400">
        <Clock3 size={12} aria-hidden="true" className="shrink-0"/>{missing===1?"1 dato pendiente":`${missing} datos pendientes`}
      </span>}
      {gates.state==="reference"&&<span className="inline-flex items-center gap-1 font-semibold text-muted-foreground"><ShieldCheck size={12} aria-hidden="true"/> Puesto de referencia</span>}
      {gates.state==="not_configured"&&<GatePill state={gates.state}/>}
    </div>}
  </section>;
}
