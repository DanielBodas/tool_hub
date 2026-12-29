"use client";
import {GatePill} from "./DecisionComparisonCards";
import {pointsText,scoreScale,TotalScoreBar} from "./PointsBreakdown";
import {fixedSalaryRangeText} from "./fixedSalaryRange";
import {scoreBounds} from "./opportunity";
import {StagePill} from "./OpportunitySummary";
import type {DecisionGateResult} from "./decisionGates";
import type {EvaluationResult,FixedSalaryRange,JobOffer} from "./types";

function ScoreComponent({label,bounds,known,extra=false}:{label:string;bounds:ReturnType<typeof scoreBounds>;known:number|null;extra?:boolean}){
  const hasRange=bounds.high>bounds.low;
  const prefix=extra?"+":"";
  const value=hasRange?`${prefix}${pointsText(bounds.low)}–${prefix}${pointsText(bounds.high)}`:`${prefix}${pointsText(known??bounds.low)}`;
  const fraction=(n:number)=>bounds.total?Math.max(0,Math.min(100,n/bounds.total*100)):0;
  return <div className="min-w-0 space-y-1 rounded-lg border border-border px-2.5 py-1.5 max-[360px]:px-2 max-[360px]:py-1">
    <dt className="flex items-center justify-between gap-1 text-xs font-semibold text-muted-foreground"><span className="flex items-center gap-1.5"><span className={`size-2 rounded-full ${extra?"bg-emerald-500":"bg-primary"}`} aria-hidden="true"/>{label}</span><span className="text-[11px] font-medium tabular-nums">/ {pointsText(bounds.total)}</span></dt>
    <dd aria-label={`${label}: ${hasRange?pointsText(bounds.low)+" a "+pointsText(bounds.high):pointsText(known??bounds.low)} de ${pointsText(bounds.total)} puntos`} className={`text-base font-bold leading-tight tabular-nums [overflow-wrap:anywhere] ${extra?"text-emerald-700 dark:text-emerald-400":""}`}>{value}</dd>
    {bounds.total>0&&<div className="relative h-1.5 overflow-hidden rounded-full bg-muted-foreground/15" aria-hidden="true"><span className={`absolute inset-y-0 left-0 ${extra?"bg-emerald-500/25":"bg-primary/25"}`} style={{width:`${fraction(bounds.high)}%`}}/><span className={`absolute inset-y-0 left-0 ${extra?"bg-emerald-500":"bg-primary"}`} style={{width:`${fraction(bounds.low)}%`}}/></div>}
  </div>;
}

export function OfferDetailSummary({offer,result,modality,gates,salaryRange}:{offer:JobOffer;result:EvaluationResult;modality:string;gates:DecisionGateResult;salaryRange?:FixedSalaryRange}){
  const bounds=scoreBounds(result);
  const provisional=bounds.coverage<100;
  const total=provisional?bounds.low:result.finalScore;
  const {totalMax}=scoreScale(result);
  return <section aria-label="Resumen de la oferta" className="space-y-2 rounded-2xl border border-border bg-card p-2.5 max-[360px]:space-y-1.5 max-[360px]:p-2 sm:space-y-3 sm:p-5">
    <div className="space-y-1">
      <h3 className="break-words text-base font-bold leading-tight">{offer.company}</h3>
      <p className="text-sm leading-snug text-muted-foreground [overflow-wrap:anywhere]">{modality}</p>
      {salaryRange&&<p className="text-xs leading-snug"><strong className="text-foreground">{fixedSalaryRangeText(salaryRange)}</strong> <span className="text-muted-foreground">· Puntos con el mínimo</span></p>}
    </div>
    <div className="space-y-1.5 rounded-xl bg-primary/5 p-2.5 max-[360px]:space-y-1 max-[360px]:p-2 sm:p-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-muted-foreground">{provisional?"Puntos conocidos":"Puntuación total"}</p>
          <p className="mt-1 flex flex-wrap items-baseline gap-1">
            <strong className="text-3xl max-[360px]:text-2xl font-black leading-none tracking-tight text-primary tabular-nums">{pointsText(total)}</strong>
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
    <dl aria-label="Puntuación base y extras" className="grid grid-cols-2 gap-2.5 max-[360px]:gap-1.5">
      <ScoreComponent label="Base" bounds={scoreBounds(result,"base")} known={provisional?null:result.compositeScore}/>
      <ScoreComponent label="Extras" bounds={scoreBounds(result,"extras")} known={provisional?null:result.extraPoints} extra/>
    </dl>
    <div className="flex flex-wrap items-center gap-2 empty:hidden">
      {!offer.isCurrent&&<StagePill offer={offer}/>}
      <GatePill state={gates.state} compact/>
    </div>
  </section>;
}
