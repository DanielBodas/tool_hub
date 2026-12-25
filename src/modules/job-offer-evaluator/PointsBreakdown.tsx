"use client";
import {isTrainingAccess} from "./developmentRubric";
import {TEAM_CLIMATE,climateObservation} from "./teamClimate";
import type { Concept, EvaluationResult, JobOffer } from "./types";
import { objectiveValue,personalOpinion,type FuelSettings } from "./initialData";
import { routeDistance,routeMinutes } from "./decisionMetrics";
import { isMonetaryBonus } from "./bonusAmount";
import {isMealBenefit,mealBenefit,mealTypes} from "./offerBenefits";
import {careerLevelForOffer} from "./careerRubric";
import {Meter} from "./VisualControls";
import {isPendingScore,pendingScoreText} from "./PendingScore";
import {useState} from "react";
import {DetailPager} from "./DetailPager";
import {ArrowLeft,ChevronRight,Clock3} from "lucide-react";

export const pointsText=(n:number|null)=>n===null?"—":new Intl.NumberFormat("es-ES",{maximumFractionDigits:2}).format(n);
export function scoreScale(result?:EvaluationResult) {
  const groups=result?.groupResults??[];
  const round=(n:number)=>Math.round(n*100)/100;
  const baseMax=round(groups.reduce((sum,g)=>sum+g.baseMax,0));
  const extraMax=round(groups.reduce((sum,g)=>sum+g.criteria.reduce((n,c)=>n+(c.isExtra?c.maxPoints:0),0),0));
  const totalMax=round(baseMax+extraMax);
  const fraction=(n:number)=>totalMax>0?Math.max(0,Math.min(100,n/totalMax*100)):0;
  const baseFill=result?.finalScore==null?0:fraction(result.compositeScore??0);
  const extraFill=result?.finalScore==null?0:Math.min(100-baseFill,fraction(result.extraPoints));
  return {baseMax,extraMax,totalMax,baseFill,extraFill};
}

export function ScoreLabel({result}:{result?:EvaluationResult}){
  const total=result?.finalScore??null;
  const {totalMax}=scoreScale(result);
  return <>
    <span className="block text-[11px] font-semibold text-muted-foreground">Nota total</span>
    <strong className="text-xl tabular-nums text-primary">{pointsText(total)}</strong>
    {totalMax>0&&<span className="whitespace-nowrap text-xs text-muted-foreground"> / {pointsText(totalMax)}</span>}
    {!!result?.extraPoints&&<p className="text-[11px] font-semibold text-muted-foreground">
      {total===null?"Base pendiente":pointsText(result.compositeScore)+" base"}
      <span className="text-emerald-700 dark:text-emerald-400"> +{pointsText(result.extraPoints)} extra</span>
    </p>}
  </>;
}

export function TotalScoreBar({result,prominent=false}:{result?:EvaluationResult;prominent?:boolean}) {
  const {baseFill,extraFill}=scoreScale(result);
  return <div aria-hidden="true" className={`flex ${prominent?"h-2.5":"h-1.5"} overflow-hidden rounded-full bg-muted-foreground/15`}>
    <span className={result?.missingRequired?"bg-primary/55":"bg-primary"} style={{width: baseFill+"%"}}/>
    <span className="bg-emerald-500" style={{width: extraFill+"%"}}/>
  </div>;
}

export function PointsBreakdown({result,offer,concepts,fuel,mealSaving,formatValue,formatCurrency}:{
  result:EvaluationResult;offer:JobOffer;concepts:Concept[];fuel:FuelSettings;mealSaving:number;formatValue:(c:Concept,v:number|boolean|undefined)=>string;formatCurrency:(v:number)=>string;
}){
  const allGroups=result.groupResults.filter(g=>g.criteria.length>0);
  const [selectedGroup,setSelectedGroup]=useState<string|null>(null);
  const [groupPage,setGroupPage]=useState(0);
  const [criteriaPage,setCriteriaPage]=useState(0);
  const selected=allGroups.find(g=>g.groupId===selectedGroup);
  if(selected){
    const sorted=[...selected.criteria].sort((a,b)=>Number(isPendingScore(b))-Number(isPendingScore(a)));
    const size=3,page=Math.min(criteriaPage,Math.max(0,Math.ceil(sorted.length/size)-1));
    return <section aria-label={selected.groupName} className="space-y-2">
      <button type="button" className="flex min-h-11 items-center gap-1.5 text-xs font-bold text-primary" onClick={()=>{setSelectedGroup(null);setCriteriaPage(0);}}><ArrowLeft size={16}/> Todos los grupos</button>
      <div className="flex flex-wrap items-baseline justify-between gap-1"><h3 className="text-sm font-black">{selected.groupName}</h3><span className="text-xs font-bold text-primary">{pointsText(selected.basePoints)} / {pointsText(selected.baseMax)} pt{selected.extraPoints>0&&` +${pointsText(selected.extraPoints)} extra`}</span></div>
      <DetailPager page={page} total={sorted.length} pageSize={size} onChange={setCriteriaPage} label="Páginas de conceptos"/>
      <ul className="divide-y divide-border/70 rounded-xl border border-border bg-card px-2.5">
        {sorted.slice(page*size,(page+1)*size).map(item=>{
          const c=concepts.find(x=>x.id===item.conceptId);if(!c)return null;
          const v=objectiveValue(c,offer,fuel,concepts,mealSaving);
          const personal=personalOpinion(c,offer);
          const careerLevel=careerLevelForOffer(c,offer);
          const meal=isMealBenefit(c)?mealBenefit(offer,c,mealSaving):null;
          const km=c.id==="c_commute"?routeDistance(offer):null;
          const time=c.id==="c_commute"?routeMinutes(offer):null;
          const missing=isPendingScore(item);
          return <li key={c.id} className={`space-y-1 py-2 text-xs ${missing?"bg-amber-500/5":""}`}>
            <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
              <strong className="min-w-0 break-words">{c.name}</strong>
              <span className={`shrink-0 font-bold ${missing?"rounded bg-amber-500/10 px-1.5 text-amber-800 dark:text-amber-400":"text-primary"}`}>
                {missing?"Pendiente":item.maxPoints===0?"Sin peso":item.isExtra?`+${pointsText(item.points)} extra`:`${pointsText(item.points)} / ${pointsText(item.maxPoints)} pt`}
              </span>
            </div>
            {c.id==="c_commute"&&(km!==null||time!==null)&&<p className="text-xs text-muted-foreground">
              {[km===null?null:`${pointsText(km)} km`,time===null?null:`${pointsText(time/2)} min`].filter(Boolean).join(" · ")} de ida
            </p>}
            <p className="text-muted-foreground">
              {c.scoreMode!=="personal"&&(c.objectiveSource==="fuel"
                ?`${offer.workModality==="remoto"||offer.officeDaysPerWeek===0?"Sin desplazamiento":offer.commuteKmOneWay===undefined?"Sin distancia":offer.commuteKmOneWay+" km de ida"} · ${typeof v==="number"?formatCurrency(v)+"/año":"coste pendiente"}`
                :meal&&meal.kind!==null?`${mealTypes[meal.kind]}${meal.kind!==0?(meal.annual===null?" · valor por estimar":` · ${formatCurrency(meal.annual)}/año`):""}`:formatValue(c,v))}
              {c.scoreMode==="both"?" · ":""}
              {c.scoreMode && c.scoreMode!=="objective"?careerLevel?.label??(c.id===TEAM_CLIMATE?(personal==null?"Valoración pendiente":`${climateObservation(offer.isCurrent)}: ${pointsText(personal)}/10`):`Opinión: ${pointsText(personal??null)}/10`):""}
            </p>
            {isTrainingAccess(c)&&typeof offer.values[c.id]==="number"&&<p className="text-xs text-muted-foreground">Presupuesto: {formatCurrency(Number(offer.values[c.id]))}/año</p>}
            {isMonetaryBonus(c)&&typeof offer.annualBonusPercent==="number"&&<p className="text-xs text-muted-foreground">{pointsText(offer.annualBonusPercent)} % del bruto fijo</p>}
            {!missing&&<p className="text-muted-foreground">{item.maxPoints===0?"No cuenta en la nota":item.score10===null
              ?item.isExtra?"Sin dato · no penaliza":"Pendiente"
              :`Nota del concepto: ${pointsText(item.score10)}/10${item.isExtra?` · máximo +${pointsText(item.maxPoints)} pt`:""}`}</p>}
            {offer.conceptNotes?.[c.id]&&<details className="text-muted-foreground"><summary className="cursor-pointer font-semibold text-primary">Nota del concepto</summary><p className="mt-1 whitespace-pre-wrap break-words">{offer.conceptNotes[c.id]}</p></details>}
          </li>;
        })}
      </ul>
    </section>;
  }
  const size=4,page=Math.min(groupPage,Math.max(0,Math.ceil(allGroups.length/size)-1));
  return <section aria-label="Puntos por grupo" className="space-y-1.5">
    <DetailPager page={page} total={allGroups.length} pageSize={size} onChange={setGroupPage} label="Páginas de grupos"/>
    {allGroups.slice(page*size,(page+1)*size).map(g=>{
      const pending=g.criteria.filter(isPendingScore).length;
      return <button type="button" key={g.groupId} aria-label={`Ver puntos de ${g.groupName}`} className="grid min-h-[3.75rem] w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-0.5 rounded-xl border border-border bg-card px-2.5 py-1.5 text-left hover:bg-muted/50 sm:px-3" onClick={()=>{setSelectedGroup(g.groupId);setCriteriaPage(0);}}>
          <span className="min-w-0 text-[13px] font-bold leading-4 [overflow-wrap:anywhere]">{g.groupName}</span>
          <span className="flex items-center justify-end gap-1 text-[11px] leading-tight font-semibold tabular-nums">
            <span className="whitespace-nowrap text-muted-foreground">{g.baseMax>0?`${pointsText(g.basePoints)} / ${pointsText(g.baseMax)} pt`:g.extraPoints>0?"Solo extras":"Sin puntos base"}</span>
            {g.extraPoints>0&&<span className="whitespace-nowrap text-emerald-700 dark:text-emerald-400">+{pointsText(g.extraPoints)}<span className="sr-only"> extra</span></span>}
            <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-muted-foreground"/>
          </span>
          <span className="col-span-2 grid min-h-3.5 grid-cols-[minmax(0,1fr)_5.5rem] items-center gap-2">
            {g.baseMax>0?<Meter value={g.basePoints} max={g.baseMax} height="h-1"/>:<span/>}
            {pending>0&&<span className="flex items-center justify-end gap-1 text-[10px] leading-none font-semibold tabular-nums text-amber-800 dark:text-amber-400">
              <Clock3 size={11} aria-hidden="true" className="shrink-0"/>
              <span aria-hidden="true">{pending} {pending===1?"pendiente":"pendientes"}</span>
              <span className="sr-only">{pendingScoreText(pending)}</span>
            </span>}
          </span>
      </button>
    })}
    {allGroups.length===0&&<p className="rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground">No hay criterios de evaluación configurados.</p>}
  </section>;
}
