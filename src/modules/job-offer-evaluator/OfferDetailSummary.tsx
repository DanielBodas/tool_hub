"use client";
import {Plus} from "lucide-react";
import {GatePill} from "./DecisionComparisonCards";
import {pointsText,scoreScale,TotalScoreBar} from "./PointsBreakdown";
import {scoreBounds} from "./opportunity";
import {StagePill} from "./OpportunitySummary";
import type {DecisionGateResult} from "./decisionGates";
import type {EvaluationResult,JobOffer} from "./types";

export function OfferDetailSummary({offer,result,modality,gates}:{offer:JobOffer;result:EvaluationResult;modality:string;gates:DecisionGateResult}){
  const base=result.compositeScore;
  const bounds=scoreBounds(result);
  const provisional=bounds.coverage<100;
  const total=provisional?bounds.low:result.finalScore;
  const {baseMax,extraMax,totalMax}=scoreScale(result);
  return <section aria-label="Resumen de la oferta" className="space-y-1.5 rounded-xl border border-primary/15 bg-gradient-to-b from-primary/8 to-card px-2.5 py-2 text-center">
    <div>
      <h3 className="break-words text-sm font-black leading-tight">{offer.company}</h3>
      <p className="text-xs leading-tight text-muted-foreground [overflow-wrap:anywhere]">{modality}</p>
    </div>
    <dl className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1.5 sm:gap-4">
      <div className="order-2 min-w-0 rounded-lg bg-primary/10 px-2.5 py-1.5 sm:px-5">
        <dt className="text-[11px] font-bold leading-tight text-primary">{result.missingRequired||result.missingOptional?"Puntos conocidos":"Nota total"}</dt>
        <dd className="text-[clamp(1.35rem,6vw,1.9rem)] font-black leading-tight tracking-tight tabular-nums text-primary">{pointsText(total)}</dd>
        {totalMax>0&&<span className="block text-[10px] leading-tight text-muted-foreground">de {pointsText(totalMax)} pt</span>}
      </div>
      <div className="order-1 min-w-0 space-y-0.5 border-r border-border/70 pr-1 sm:pr-3">
        <dt className="flex items-center justify-center gap-1 text-[11px] font-semibold leading-tight text-muted-foreground"><span className="size-2 shrink-0 rounded-full bg-primary" aria-hidden="true"/> Base</dt>
        <dd className="break-words text-lg font-bold leading-tight tabular-nums">{pointsText(base)}</dd>
        <p className="text-[10px] leading-tight text-muted-foreground">de {pointsText(baseMax)} pt</p>
      </div>
      <div className="order-3 min-w-0 space-y-0.5 border-l border-border/70 pl-1 sm:pl-3">
        <dt className="flex items-center justify-center gap-0.5 text-[11px] font-semibold leading-tight text-muted-foreground"><Plus size={12} aria-hidden="true" className="shrink-0 text-emerald-500"/> Extras</dt>
        <dd className="break-words text-lg font-bold leading-tight tabular-nums text-emerald-700 dark:text-emerald-400">+{pointsText(result.extraPoints)}</dd>
        <p className="text-[10px] leading-tight text-muted-foreground">máx. +{pointsText(extraMax)} pt</p>
      </div>
    </dl>
    {provisional?<section aria-label="Estimación de puntos" className="space-y-1">
      <div className="relative h-2 overflow-hidden rounded-full bg-muted-foreground/15" aria-hidden="true"><div className="absolute inset-y-0 left-0 bg-primary/25" style={{width:`${bounds.total?bounds.high/bounds.total*100:0}%`}}/><div className="absolute inset-y-0 left-0 bg-primary" style={{width:`${bounds.total?bounds.low/bounds.total*100:0}%`}}/></div>
      <p className="text-[11px] leading-tight text-muted-foreground">{pointsText(bounds.low)}–{pointsText(bounds.high)} pt posibles · {bounds.coverage}% evaluado</p>
    </section>:<TotalScoreBar result={result} prominent/>}
    <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11px] empty:hidden">
      {!offer.isCurrent&&<StagePill offer={offer}/>}
      <GatePill state={gates.state} compact/>
    </div>
  </section>;
}
