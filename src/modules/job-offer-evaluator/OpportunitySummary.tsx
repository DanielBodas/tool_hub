"use client";
import {useMemo} from "react";
import type { Concept, ConceptGroup, EvaluationResult, JobOffer } from "./types";
import type {FuelSettings} from "./initialData";
import type {DecisionGates} from "./decisionGates";
import {annualizeGrossSalary} from "./bonusAmount";
import {applicationStageLabel,formatSalary,formatSalaryRange,isClosedApplication,salaryParity,salaryScenario,scoreBounds,validSourceUrl} from "./opportunity";
import {pointsText} from "./PointsBreakdown";
import {ApplicationHistory} from "./OpportunityFields";
import {Fold} from "./OfferLayout";
import {ArrowUpRight, CalendarDays, Wallet} from "lucide-react";

export function StagePill({offer,onClick}:{offer:JobOffer;onClick?:()=>void}){
  const color=offer.isCurrent||offer.status==="accepted"?"bg-emerald-500/10 text-emerald-800 dark:text-emerald-400":
    isClosedApplication(offer)?"bg-muted text-muted-foreground":offer.status==="hr_offer"||offer.status==="received"||offer.status==="negotiating"?"bg-emerald-500/10 text-emerald-800 dark:text-emerald-400":
    offer.status==="applied"?"bg-amber-500/10 text-amber-800 dark:text-amber-400":"bg-primary/10 text-primary";
  const label=applicationStageLabel(offer.isCurrent?"current":offer.status);
  const style=`inline-flex max-w-full items-center gap-1 rounded-md px-2 py-1 text-[11px] font-bold leading-tight ${color}`;
  return onClick?<button type="button" onClick={onClick} aria-label={`Cambiar estado: ${label}`} className={style+" min-h-8 text-left hover:opacity-80"}><CalendarDays size={12} className="shrink-0" aria-hidden="true"/>{label}</button>:<span className={style}>{label}</span>;
}
export function ProvisionalScore({result}:{result:EvaluationResult}){
  const b=scoreBounds(result);
  return <div className="space-y-1">
    <span className="block text-[11px] font-semibold text-muted-foreground">{b.coverage===100?"Nota total":"Puntos conocidos"}</span>
    <strong className="text-xl tabular-nums text-primary">{pointsText(b.low)}</strong><span className="whitespace-nowrap text-xs text-muted-foreground"> / {pointsText(b.total)}</span>
    {b.coverage<100&&<p className="text-[10px] leading-tight text-muted-foreground">{b.coverage}% del peso evaluado</p>}
  </div>;
}
export function OpportunityCardMeta({offer,concepts}:{offer:JobOffer;concepts:Concept[]}){
  const fixed=annualizeGrossSalary(offer.values,concepts);
  const a=offer.application;
  if(fixed===null&&!a?.targetSalary&&!a?.advertisedSalary)return null;
  return <div className="grid grid-cols-2 gap-2 border-t border-border/60 px-3.5 py-2 text-xs">
    <div className="min-w-0"><span className="block text-[10px] text-muted-foreground">{fixed!==null?"Fijo registrado":"Rango anunciado"}</span><strong className="break-words">{fixed!==null?formatSalary(fixed):formatSalaryRange(a?.advertisedSalary)}</strong></div>
    {!offer.isCurrent&&<div className="min-w-0"><span className="block text-[10px] text-muted-foreground">Mi objetivo</span><strong className="break-words">{formatSalaryRange(a?.targetSalary)}</strong></div>}
  </div>;
}
export function OpportunitySummary({offer,reference,result,concepts,groups,fuel,mealSaving,gates,onEdit}:{
  offer:JobOffer;reference?:JobOffer;result:EvaluationResult;concepts:Concept[];groups:ConceptGroup[];fuel:FuelSettings;mealSaving:number;gates:DecisionGates;onEdit?:()=>void;
}){
  const model=useMemo(()=>({concepts,groups,fuel,mealSaving}),[concepts,groups,fuel,mealSaving]);
  const parity=useMemo(()=>salaryParity(offer,reference,model,gates),[offer,reference,model,gates]);
  const b=scoreBounds(result),a=offer.application;
  const current=reference?annualizeGrossSalary(reference.values,concepts):null;
  const fixed=annualizeGrossSalary(offer.values,concepts);
  const target=a?.targetSalary,advertised=a?.advertisedSalary;
  const targetMin=target?.min,targetMax=target?.max;
  const salaries=Array.from(new Set([advertised?.min,advertised?.max,targetMin,targetMax].filter((v):v is number=>v!==undefined))).sort((a,b)=>a-b);
  const scenarioRows=salaries.map(salary=>({salary,bounds:salaryScenario(offer,salary,model)}));
  const cannotMeetTarget=targetMin!==undefined&&(advertised?.max!==undefined&&advertised.max<targetMin||fixed!==null&&fixed<targetMin);
  return <div className="space-y-2">
    <section aria-label="Candidatura y negociación" className="space-y-2.5 rounded-xl border border-border bg-card p-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><StagePill offer={offer} onClick={onEdit}/>{a?.history?.at(-1)&&<span className="text-xs text-muted-foreground">{a.history.at(-1)!.date.split("-").reverse().join("/")}</span>}</div>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-lg bg-muted/50 p-2"><span className="text-[11px] text-muted-foreground">Anunciado</span><strong className="block break-words text-sm">{formatSalaryRange(advertised)}</strong></div>
        <div className="rounded-lg bg-primary/8 p-2"><span className="text-[11px] text-primary">Mi rango objetivo</span><strong className="block break-words text-sm text-primary">{formatSalaryRange(target)}</strong></div>
        <div className="rounded-lg bg-muted/50 p-2"><span className="text-[11px] text-muted-foreground">Fijo actual</span><strong className="block text-sm">{current===null?"Sin referencia":formatSalary(current)}</strong></div>
        <div className="rounded-lg bg-muted/50 p-2"><span className="text-[11px] text-muted-foreground">Fijo de esta oferta</span><strong className="block text-sm">{fixed===null?"Sin confirmar":formatSalary(fixed)}</strong>
          {fixed!==null&&current!==null&&<span className={`text-[11px] font-bold ${fixed>=current?"text-emerald-700 dark:text-emerald-400":"text-rose-700 dark:text-rose-400"}`}>{fixed>=current?"+":""}{formatSalary(fixed-current)}</span>}</div>
      </div>
      {cannotMeetTarget&&<p className="rounded-lg bg-amber-500/10 px-2 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-400">El fijo registrado o el máximo anunciado queda por debajo de tu objetivo mínimo.</p>}
      {parity?.salary!=null&&advertised?.max!==undefined&&advertised.max<parity.salary&&<p className="text-xs font-semibold text-amber-800 dark:text-amber-400">El máximo anunciado queda por debajo del fijo estimado para igualar tu puesto.</p>}
      {parity?.salary!=null&&targetMax!==undefined&&targetMax<parity.salary&&<p className="text-xs font-semibold text-amber-800 dark:text-amber-400">Tu rango objetivo queda por debajo del fijo estimado para igualar los puntos comparables.</p>}
      {(targetMin!==undefined&&current!==null&&targetMin<current)&&<p className="text-xs font-semibold text-amber-800 dark:text-amber-400">Tu mínimo está por debajo de tu sueldo fijo actual.</p>}
      <div className="space-y-1 rounded-lg border border-border bg-muted/25 p-2.5">
        <div className="flex items-center gap-2 text-xs font-bold"><Wallet size={15} className="text-primary" aria-hidden="true"/> Fijo para igualar tu puesto</div>
        <strong className="block text-lg text-primary">{!parity?"Sin referencia suficiente":parity.insufficient?"Faltan condiciones":parity.salary===null?"No se alcanza con el baremo":formatSalary(parity.salary)+" / año"}</strong>
        <p className="text-[11px] text-muted-foreground">{parity?parity.insufficient?"Se necesitan al menos dos criterios comparables, incluido el salario.":`Comparación provisional del ${parity.coverage}% del peso total, usando solo los criterios conocidos en ambos puestos. Desde tu fijo actual y mínimo configurado, en pasos de 1.000 €. ${parity.salary===null?`Probado hasta ${formatSalary(parity.limit)}. `:""}No garantiza que cumpla los demás imprescindibles.`:"Registra tu puesto actual y un fijo comparable para calcularlo."}</p>
      </div>
    </section>
    <section aria-label="Estimación de puntos" className="space-y-2 rounded-xl border border-border bg-card p-3">
      <div className="flex items-baseline justify-between gap-2"><h3 className="text-sm font-black">Puntuación posible</h3><strong className="text-sm tabular-nums text-primary">{pointsText(b.low)}–{pointsText(b.high)} / {pointsText(b.total)} pt</strong></div>
      <div className="relative h-2.5 overflow-hidden rounded-full bg-muted-foreground/15" aria-hidden="true"><div className="absolute inset-y-0 left-0 bg-primary/25" style={{width:`${b.total?b.high/b.total*100:0}%`}}/><div className="absolute inset-y-0 left-0 bg-primary" style={{width:`${b.total?b.low/b.total*100:0}%`}}/></div>
      <p className="text-xs text-muted-foreground">{b.coverage}% evaluado. El intervalo supone que los datos pendientes pueden sumar de 0 a su máximo; no es una predicción.</p>
      {scenarioRows.length>0&&<div className="divide-y divide-border/70 rounded-lg border border-border">
        {scenarioRows.map(({salary,bounds})=>bounds&&<div key={salary} className="flex items-baseline justify-between gap-2 px-2 py-1.5 text-xs"><span>Con {formatSalary(salary)}</span><strong className="tabular-nums">{pointsText(bounds.low)}–{pointsText(bounds.high)} pt</strong></div>)}
      </div>}
      {scenarioRows.length>0&&<p className="text-[11px] text-muted-foreground">Escenarios con el fijo indicado; el resto de datos no cambia.</p>}
    </section>
    <ApplicationHistory offer={offer}/>
    {(a?.sourceUrl||a?.description)&&<Fold label="Anuncio y condiciones">
      {validSourceUrl(a.sourceUrl)&&<a href={a.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-1 text-xs font-bold text-primary">Abrir anuncio <ArrowUpRight size={14}/></a>}
      {a.description&&<p className="whitespace-pre-wrap break-words text-xs text-muted-foreground">{a.description}</p>}
    </Fold>}
  </div>;
}
