"use client";
import {GatePill} from "./DecisionComparisonCards";
import {pointsText,scoreScale,TotalScoreBar} from "./PointsBreakdown";
import {fixedSalaryRangeText} from "./fixedSalaryRange";
import {scoreBounds} from "./opportunity";
import {StagePill} from "./OpportunitySummary";
import type {DecisionGateResult} from "./decisionGates";
import type {EvaluationResult,FixedSalaryRange,JobOffer} from "./types";

function ScoreComponent({label,bounds,known,extra=false}:{label:string;bounds:ReturnType<typeof scoreBounds>;known:number|null;extra?:boolean}){
  const value=known??bounds.low;
  const fraction=bounds.total?Math.max(0,Math.min(100,value/bounds.total*100)):0;
  return <div className="min-w-0 space-y-1 rounded-lg border border-border px-2.5 py-1.5 max-[360px]:px-2 max-[360px]:py-1">
    <dt className="flex items-center justify-between gap-1 text-xs font-semibold text-muted-foreground"><span className="flex items-center gap-1.5"><span className={`size-2 rounded-full ${extra?"bg-emerald-500":"bg-primary"}`} aria-hidden="true"/>{label}</span><span className="text-[11px] font-medium tabular-nums">/ {pointsText(bounds.total)}</span></dt>
    <dd aria-label={`${label}: ${pointsText(value)} de ${pointsText(bounds.total)} puntos`} className={`text-base font-bold leading-tight tabular-nums whitespace-nowrap ${extra?"text-emerald-700 dark:text-emerald-400":""}`}>{pointsText(value)}</dd>
    {bounds.total>0&&<div className="h-1.5 overflow-hidden rounded-full bg-muted-foreground/15" aria-hidden="true"><div className={`h-full ${extra?"bg-emerald-500":"bg-primary"}`} style={{width:`${fraction}%`}}/></div>}
  </div>;
}

export function OfferDetailSummary({offer,result,modality,gates,salaryRange}:{offer:JobOffer;result:EvaluationResult;modality:string;gates:DecisionGateResult;salaryRange?:FixedSalaryRange}){
  const bounds=scoreBounds(result);
  const provisional=bounds.coverage<100;
  const total=provisional?bounds.low:result.finalScore;
  const {totalMax}=scoreScale(result);
  const baseBounds=scoreBounds(result,"base"),extraBounds=scoreBounds(result,"extras");
  return <section aria-label="Resumen de la oferta" className="space-y-2 rounded-2xl border border-border bg-card p-2.5 max-[360px]:space-y-1.5 max-[360px]:p-2 sm:space-y-3 sm:p-5">
    <div className="space-y-1">
      <h3 className="break-words text-base font-bold leading-tight">{offer.company}</h3>
      <p className="text-sm leading-snug text-muted-foreground [overflow-wrap:anywhere]">{modality}</p>
      {salaryRange&&<p className="text-xs leading-snug"><strong className="text-foreground">{fixedSalaryRangeText(salaryRange)}</strong> <span className="text-muted-foreground">· Puntos con el mínimo</span></p>}
    </div>
    <div className="space-y-1.5 rounded-xl bg-primary/5 p-2.5 max-[360px]:space-y-1 max-[360px]:p-2 sm:p-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-muted-foreground">{provisional?"Puntos confirmados":"Puntuación total"}</p>
          <p className="mt-1 flex flex-wrap items-baseline gap-1">
            <strong className="text-3xl max-[360px]:text-2xl font-black leading-none tracking-tight text-primary tabular-nums">{pointsText(total)}</strong>
            <span className="text-xs font-medium text-muted-foreground">/ {pointsText(totalMax)} pt</span>
          </p>
        </div>
        {provisional&&<span className="shrink-0 rounded-lg bg-card px-2 py-1 text-xs font-bold text-primary">{bounds.coverage}% evaluado</span>}
      </div>
      <TotalScoreBar result={result} prominent/>
      {provisional&&<p className="text-[11px] leading-snug text-muted-foreground">Solo datos confirmados</p>}
    </div>
    <dl aria-label="Puntuación base y extras" className="grid grid-cols-2 gap-2.5 max-[360px]:gap-1.5">
      <ScoreComponent label="Base" bounds={baseBounds} known={provisional?null:result.compositeScore}/>
      <ScoreComponent label="Extras" bounds={extraBounds} known={provisional?null:result.extraPoints} extra/>
    </dl>
    <div className="flex flex-wrap items-center gap-2 empty:hidden">
      {!offer.isCurrent&&<StagePill offer={offer}/>}
      <GatePill state={gates.state} compact/>
    </div>
  </section>;
}
