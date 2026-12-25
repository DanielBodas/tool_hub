"use client";
import {GatePill} from "./DecisionComparisonCards";
import {pointsText,scoreScale,TotalScoreBar} from "./PointsBreakdown";
import {scoreBounds} from "./opportunity";
import {StagePill} from "./OpportunitySummary";
import type {DecisionGateResult} from "./decisionGates";
import type {EvaluationResult,JobOffer} from "./types";

export function OfferDetailSummary({offer,result,modality,gates}:{offer:JobOffer;result:EvaluationResult;modality:string;gates:DecisionGateResult}){
  const bounds=scoreBounds(result);
  const provisional=bounds.coverage<100;
  const total=provisional?bounds.low:result.finalScore;
  const {baseMax,extraMax,totalMax}=scoreScale(result);
  return <section aria-label="Resumen de la oferta" className="space-y-2.5 rounded-2xl border border-border bg-card p-3 sm:space-y-3 sm:p-5">
    <div className="space-y-1">
      <h3 className="break-words text-base font-bold leading-tight">{offer.company}</h3>
      <p className="text-sm leading-snug text-muted-foreground [overflow-wrap:anywhere]">{modality}</p>
    </div>
    <div className="space-y-1.5 rounded-xl bg-primary/5 p-2.5 sm:p-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-muted-foreground">{provisional?"Puntos conocidos":"Puntuación total"}</p>
          <p className="mt-1 flex flex-wrap items-baseline gap-1">
            <strong className="text-3xl font-black leading-none tracking-tight text-primary tabular-nums">{pointsText(total)}</strong>
            <span className="text-xs font-medium text-muted-foreground">/ {pointsText(totalMax)} pt</span>
          </p>
        </div>
        {provisional&&<span className="shrink-0 rounded-lg bg-card px-2 py-1 text-xs font-bold text-primary">{bounds.coverage}% evaluado</span>}
      </div>
      {provisional?<section aria-label="Estimación de puntos" className="space-y-1.5">
        <div className="relative h-2.5 overflow-hidden rounded-full bg-muted-foreground/15" aria-hidden="true"><div className="absolute inset-y-0 left-0 bg-primary/25" style={{width:`${bounds.total?bounds.high/bounds.total*100:0}%`}}/><div className="absolute inset-y-0 left-0 bg-primary" style={{width:`${bounds.total?bounds.low/bounds.total*100:0}%`}}/></div>
        <p className="text-xs leading-snug text-muted-foreground">{pointsText(bounds.low)}–{pointsText(bounds.high)} pt posibles</p>
      </section>:<TotalScoreBar result={result} prominent/>}
    </div>
    <dl className="grid grid-cols-2 gap-2.5">
      <div className="min-w-0 rounded-lg border border-border px-3 py-1.5">
        <dt className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground"><span className="size-2 rounded-full bg-primary" aria-hidden="true"/> Base</dt>
        <dd className="mt-1 text-lg font-bold leading-none tabular-nums">{pointsText(result.compositeScore)} <span className="text-xs font-medium text-muted-foreground">/ {pointsText(baseMax)}</span></dd>
      </div>
      <div className="min-w-0 rounded-lg border border-border px-3 py-1.5">
        <dt className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground"><span className="size-2 rounded-full bg-emerald-500" aria-hidden="true"/> Extras</dt>
        <dd className="mt-1 text-lg font-bold leading-none text-emerald-700 dark:text-emerald-400 tabular-nums">+{pointsText(result.extraPoints)} <span className="text-xs font-medium text-muted-foreground">/ {pointsText(extraMax)}</span></dd>
      </div>
    </dl>
    <div className="flex flex-wrap items-center gap-2 empty:hidden">
      {!offer.isCurrent&&<StagePill offer={offer}/>}
      <GatePill state={gates.state} compact/>
    </div>
  </section>;
}
