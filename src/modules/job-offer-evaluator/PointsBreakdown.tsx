"use client";
import {isTrainingAccess} from "./developmentRubric";
import {TEAM_CLIMATE,climateObservation} from "./teamClimate";
import type { Concept, EvaluationResult, JobOffer } from "./types";
import { objectiveValue,personalOpinion,type FuelSettings } from "./initialData";
import { routeDistance,routeMinutes } from "./decisionMetrics";
import {activeFixedSalaryRange,fixedSalaryRangeText} from "./fixedSalaryRange";
import { isMonetaryBonus,isFixedSalaryConcept } from "./bonusAmount";
import {isMealBenefit,mealBenefit,mealTypes} from "./offerBenefits";
import {careerLevelForOffer} from "./careerRubric";
import {Meter} from "./VisualControls";
import {scoreBounds} from "./opportunity";
import {isPendingScore,pendingScoreText} from "./PendingScore";
import {DetailPages,useDetailPage} from "./DetailPages";
import {DetailPath} from "./DetailPath";
import {ChevronRight,Clock3} from "lucide-react";

export const pointsText=(n:number|null)=>n===null?"—":new Intl.NumberFormat("es-ES",{maximumFractionDigits:2}).format(n);
export function scoreScale(result?:EvaluationResult) {
  const groups=result?.groupResults??[];
  const round=(n:number)=>Math.round(n*100)/100;
  const baseMax=round(groups.reduce((sum,g)=>sum+g.baseMax,0));
  const extraMax=round(groups.reduce((sum,g)=>sum+g.criteria.reduce((n,c)=>n+(c.isExtra?c.maxPoints:0),0),0));
  const totalMax=round(baseMax+extraMax);
  const fraction=(n:number)=>totalMax>0?Math.max(0,Math.min(100,n/totalMax*100)):0;
  const incomplete=result&&(result.missingRequired>0||result.missingOptional>0);
  const baseFill=result?fraction(incomplete?scoreBounds(result,"base").low:result.compositeScore??0):0;
  const extraFill=result?Math.min(100-baseFill,fraction(incomplete?scoreBounds(result,"extras").low:result.extraPoints)):0;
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
    <span className={"bg-primary"} style={{width: baseFill+"%"}}/>
    <span className="bg-emerald-500" style={{width: extraFill+"%"}}/>
  </div>;
}

export type PointsLocation={groupId:string|null;criterionId:string|null};
export const pointsRoot:PointsLocation={groupId:null,criterionId:null};

export function PointsBreakdown({result,offer,concepts,fuel,mealSaving,formatValue,formatCurrency,location,onNavigate}:{
  result:EvaluationResult;offer:JobOffer;concepts:Concept[];fuel:FuelSettings;mealSaving:number;formatValue:(c:Concept,v:number|boolean|undefined)=>string;formatCurrency:(v:number)=>string;
  location:PointsLocation;onNavigate:(location:PointsLocation)=>void;
}){
  const allGroups=result.groupResults.filter(g=>g.criteria.length>0);
  const {groupId,criterionId}=location;
  const chooseGroup=(id:string|null)=>onNavigate({groupId:id,criterionId:null});
  const setCriterionId=(id:string)=>onNavigate({groupId,criterionId:id});
  const selected=allGroups.find(g=>g.groupId===groupId);
  const sorted=[...(selected?.criteria??[])].sort((a,b)=>Number(isPendingScore(b))-Number(isPendingScore(a)));
  const groupPages=useDetailPage(allGroups,4);
  const conceptPages=useDetailPage(sorted,sorted.length<=6?6:5,groupId??"");
  if(selected){
    const activeId=criterionId&&sorted.some(item=>item.conceptId===criterionId)?criterionId:"";
    // Every configured criterion remains accessible on a bounded page.
    const shown=activeId?sorted.filter(item=>item.conceptId===activeId):conceptPages.items;
    const pointsLabel=(item:typeof sorted[number])=>isPendingScore(item)?item.knownPoints!==undefined?`${pointsText(item.knownPoints)} pt · parcial`:"Pendiente":item.maxPoints===0?"Sin peso":item.score10===null?"Sin dato":item.isExtra?`+${pointsText(item.points)} extra`:`${pointsText(item.points)} / ${pointsText(item.maxPoints)} pt`;
    return <section aria-label={selected.groupName} className="space-y-2.5">
      <header className="sticky top-0 z-10 bg-card">
        <DetailPath label="Ruta de puntos" items={[
          {label:"Puntos",onSelect:()=>chooseGroup(null)},
          {label:selected.groupName,onSelect:activeId?()=>onNavigate({groupId,criterionId:null}):undefined}
        ]}/>
        {!activeId&&<p className="pb-0.5 text-xs font-semibold leading-tight text-primary tabular-nums">{pointsText(selected.basePoints)} / {pointsText(selected.baseMax)} pt{selected.extraPoints>0&&` +${pointsText(selected.extraPoints)} extra`}</p>}
      </header>
      <ul className={activeId?"":"space-y-1.5"}>
        {shown.map(item=>{
          const c=concepts.find(x=>x.id===item.conceptId);if(!c)return null;
          const v=objectiveValue(c,offer,fuel,concepts,mealSaving);
          const personal=personalOpinion(c,offer);
          const careerLevel=careerLevelForOffer(c,offer);
          const meal=isMealBenefit(c)?mealBenefit(offer,c,mealSaving):null;
          const km=c.id==="c_commute"?routeDistance(offer):null;
          const time=c.id==="c_commute"?routeMinutes(offer):null;
          const missing=isPendingScore(item);
          const range=isFixedSalaryConcept(c)?activeFixedSalaryRange(offer,concepts):undefined;
          const valueText=<>{c.scoreMode!=="personal"&&(c.objectiveSource==="fuel"
                ?`${offer.workModality==="remoto"||offer.officeDaysPerWeek===0?"Sin desplazamiento":offer.commuteKmOneWay===undefined?"Sin distancia":offer.commuteKmOneWay+" km de ida"} · ${typeof v==="number"?formatCurrency(v)+"/año":"coste pendiente"}`
                :meal&&meal.kind!==null?`${mealTypes[meal.kind]}${meal.kind!==0?(meal.annual===null?" · valor por estimar":` · ${formatCurrency(meal.annual)}/año`):""}`:range?fixedSalaryRangeText(range,c.unit):formatValue(c,v))}
              {c.scoreMode==="both"?" · ":""}
              {c.scoreMode && c.scoreMode!=="objective"?careerLevel?.label??(c.id===TEAM_CLIMATE?(personal==null?"Valoración pendiente":<>{climateObservation(offer.isCurrent)}: <span className="whitespace-nowrap tabular-nums">{pointsText(personal)}/10</span></>):<>Opinión: <span className="whitespace-nowrap tabular-nums">{pointsText(personal??null)}/10</span></>):""}</>;
          const scoreClass=missing?"text-amber-800 dark:text-amber-400":item.score10===null?"text-muted-foreground":"text-primary";
          if(!activeId)return <li key={c.id} className="rounded-xl border border-border bg-card">
            <button type="button" aria-label={`Ver concepto ${c.name}`} onClick={()=>setCriterionId(c.id)} className="grid min-h-[3.1rem] w-full grid-cols-[minmax(0,1fr)_auto_1rem] items-center gap-x-2 gap-y-0.5 rounded-xl px-2.5 py-1.5 min-[360px]:py-2 text-left hover:bg-muted/50 active:bg-primary/8 focus-visible:outline-2 focus-visible:outline-primary">
              <strong className="col-span-2 min-w-0 text-[13px] leading-tight [overflow-wrap:anywhere]">{c.name}</strong>
              <ChevronRight size={16} aria-hidden="true" className="col-start-3 row-start-1 row-span-2 text-primary"/>
              <span className="min-w-0 truncate text-xs leading-tight text-muted-foreground">{valueText}</span>
              <span className={`justify-self-end whitespace-nowrap rounded-md bg-muted/50 px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${scoreClass}`}>{pointsLabel(item)}</span>
            </button>
          </li>;
          return <li key={c.id} className="space-y-3 rounded-xl border border-border bg-card p-3.5">
            <h4 className="break-words text-base font-bold leading-snug">{c.name}</h4>
            <div className="rounded-xl bg-muted/45 p-3">
              <p className="text-xs font-semibold text-muted-foreground">Condición registrada</p>
              <p className="mt-1 break-words text-base font-bold leading-snug">{valueText}</p>
              {c.id==="c_commute"&&(km!==null||time!==null)&&<p className="mt-1 text-xs text-muted-foreground">
                {[km===null?null:`${pointsText(km)} km`,time===null?null:`${pointsText(time/2)} min`].filter(Boolean).join(" · ")} de ida
              </p>}
              {range&&<p className="mt-1 text-xs text-muted-foreground">Puntos e importes calculados con el mínimo del rango.</p>}
              {isTrainingAccess(c)&&typeof offer.values[c.id]==="number"&&<p className="mt-1 text-xs text-muted-foreground">Presupuesto: {formatCurrency(Number(offer.values[c.id]))}/año</p>}
              {isMonetaryBonus(c)&&typeof offer.annualBonusPercent==="number"&&<p className="mt-1 text-xs text-muted-foreground">{pointsText(offer.annualBonusPercent)} % del bruto fijo</p>}
            </div>
            <div className="rounded-xl border border-border p-3">
              <p className="text-xs font-semibold text-muted-foreground">Aportación a la puntuación</p>
              <strong className={`mt-1 block text-xl font-black tabular-nums ${scoreClass}`}>{pointsLabel(item)}</strong>
              {item.maxPoints>0&&(item.score10!==null||item.knownPoints!==undefined)&&<div className="mt-2"><Meter value={item.knownPoints??item.points??0} max={item.maxPoints} height="h-2"/></div>}
              <p className="mt-2 text-xs leading-snug text-muted-foreground">{missing?item.knownPoints!==undefined?"Los puntos confirmados cuentan; falta una parte de esta condición.":"Falta confirmar esta condición.":item.maxPoints===0?"No cuenta en la nota":item.score10===null?item.isExtra?"Sin dato · no penaliza":"Pendiente":<>Nota: <span className="whitespace-nowrap tabular-nums">{pointsText(item.score10)}/10</span>{item.isExtra?` · máximo +${pointsText(item.maxPoints)} pt`:""}</>}</p>
            </div>
            {offer.conceptNotes?.[c.id]&&<details className="text-xs text-muted-foreground"><summary className="cursor-pointer font-semibold text-primary">Nota del concepto</summary><p className="mt-1 whitespace-pre-wrap break-words">{offer.conceptNotes[c.id]}</p></details>}
          </li>;
        })}
      </ul>
      {!activeId&&<DetailPages {...conceptPages} label="Páginas de conceptos"/>}
    </section>;
  }

  return <section aria-label="Puntos por grupo" className="space-y-2.5">
    {groupPages.items.map(g=>{
      const pending=g.criteria.filter(isPendingScore).length;
      return <button type="button" key={g.groupId} aria-label={`Ver puntos de ${g.groupName}`} className="grid min-h-[4.25rem] w-full grid-cols-[minmax(0,1fr)_auto_1.25rem] items-center gap-x-2 gap-y-1 rounded-xl border border-border bg-card px-3 py-2.5 text-left hover:border-primary/35 hover:bg-muted/50 active:bg-primary/8 focus-visible:outline-2 focus-visible:outline-primary sm:px-3" onClick={()=>chooseGroup(g.groupId)}>
          <span className="min-w-0 text-sm font-bold leading-tight [overflow-wrap:anywhere]">{g.groupName}</span>
          <span className="flex items-center justify-end gap-1 text-xs leading-tight font-semibold tabular-nums">
            <span className="whitespace-nowrap text-muted-foreground">{g.baseMax>0?`${pointsText(g.basePoints)} / ${pointsText(g.baseMax)} pt`:g.extraPoints>0?"Solo extras":"Sin puntos base"}</span>
            {g.extraPoints>0&&<span className="whitespace-nowrap text-emerald-700 dark:text-emerald-400">+{pointsText(g.extraPoints)}<span className="sr-only"> extra</span></span>}
          </span>
          <ChevronRight size={20} aria-hidden="true" className="col-start-3 row-start-1 row-span-2 text-primary"/>
          <span className="col-span-2 grid min-h-3.5 grid-cols-[minmax(0,1fr)_6rem] items-center gap-2">
            {g.baseMax>0?<Meter value={g.basePoints} max={g.baseMax} height="h-1"/>:<span/>}
            {pending>0&&<span className="flex items-center justify-end gap-1 text-[11px] leading-none font-semibold tabular-nums text-amber-800 dark:text-amber-400">
              <Clock3 size={11} aria-hidden="true" className="shrink-0"/>
              <span aria-hidden="true">{pending} {pending===1?"pendiente":"pendientes"}</span>
              <span className="sr-only">{pendingScoreText(pending)}</span>
            </span>}
          </span>
      </button>
    })}
    <DetailPages {...groupPages} label="Páginas de grupos"/>
    {allGroups.length===0&&<p className="rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground">No hay criterios de evaluación configurados.</p>}
  </section>;
}
