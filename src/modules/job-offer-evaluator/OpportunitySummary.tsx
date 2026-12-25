"use client";
import {useMemo} from "react";
import type { EvaluationResult, JobOffer } from "./types";
import type {DecisionGates} from "./decisionGates";
import {annualizeGrossSalary} from "./bonusAmount";
import {applicationStageLabel,isClosedApplication,salaryImprovement,scoreBounds,currentApplicationStatus,type SalaryModel} from "./opportunity";
import {pointsText} from "./PointsBreakdown";
import {CalendarDays, Wallet, ChevronRight} from "lucide-react";
import {SalaryCalculation,SalaryCautions,salaryVerdict} from "./SalaryCalculation";
import {DetailPath} from "./DetailPath";

export function StagePill({offer,onClick}:{offer:JobOffer;onClick?:()=>void}){
  const status=currentApplicationStatus(offer);
  const color=offer.isCurrent||status==="accepted"?"bg-emerald-500/10 text-emerald-800 dark:text-emerald-400":
    isClosedApplication(offer)?"bg-muted text-muted-foreground":status==="hr_offer"||status==="received"||status==="negotiating"?"bg-emerald-500/10 text-emerald-800 dark:text-emerald-400":
    status==="applied"?"bg-amber-500/10 text-amber-800 dark:text-amber-400":"bg-primary/10 text-primary";
  const label=applicationStageLabel(status);
  const style=`inline-flex max-w-full items-center gap-1 rounded-md px-2 py-1 text-[11px] font-bold leading-tight ${color}`;
  return onClick?<button type="button" onClick={onClick} aria-label={`Actividad: ${label}`} className={style+" min-h-8 text-left hover:opacity-80"}><CalendarDays size={12} className="shrink-0" aria-hidden="true"/>{label}</button>:<span className={style}>{label}</span>;
}
export function ProvisionalScore({result}:{result:EvaluationResult}){
  const b=scoreBounds(result);
  return <div className="space-y-1">
    <span className="block text-[11px] font-semibold text-muted-foreground">{b.coverage===100?"Nota total":"Puntos conocidos"}</span>
    <strong className="text-xl tabular-nums text-primary">{pointsText(b.low)}</strong><span className="whitespace-nowrap text-xs text-muted-foreground"> / {pointsText(b.total)}</span>
    {b.coverage<100&&<p className="text-[10px] leading-tight text-muted-foreground">{b.coverage}% del peso evaluado</p>}
  </div>;
}
type SalaryProps={offer:JobOffer;reference?:JobOffer;model:SalaryModel;gates:DecisionGates};
export function SalaryRecommendation({offer,reference,model,gates,compact=false,dense=false,onShowCalculation,onBack,onReferenceNeeded,onExampleReference}:{compact?:boolean;dense?:boolean;onShowCalculation?:()=>void;onBack?:()=>void;onReferenceNeeded?:()=>void;onExampleReference?:()=>void}&SalaryProps){
  const estimate=useMemo(()=>salaryImprovement(offer,reference,model,gates),[offer,reference,model,gates]);
  const referenceSalary=reference?annualizeGrossSalary(reference.values,model.concepts):null;
  const message=!reference?"Falta un puesto actual para calcular cuánto necesitas ganar.":referenceSalary===null?"Falta el salario fijo de tu puesto actual.":!estimate?"Configura un criterio salarial ponderado para calcularlo.":estimate.insufficient?"El salario no tiene una puntuación comparable. Revisa su configuración.":null;
  const verdict=salaryVerdict(estimate,message);
  const band=estimate?.interview.bands[0];
  const provisional=!!estimate&&(estimate.coverage<100||!!band?.pendingGates.length);
  const tone=verdict.tone==="negative"?"text-rose-700 dark:text-rose-400":verdict.tone==="positive"?"text-primary":"text-foreground";
  if(onShowCalculation)return <section aria-label="Salario para mejorar mi puesto" className="rounded-xl border border-border bg-card">
    <button type="button" aria-label="Ver cálculo del salario objetivo" onClick={onShowCalculation} className="block w-full space-y-1.5 rounded-xl p-2.5 text-left hover:bg-muted/40">
      <span className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-bold text-muted-foreground"><Wallet size={15} className="shrink-0" aria-hidden="true"/> Rango para entrevista</span>
        <ChevronRight size={18} className="shrink-0 text-primary" aria-hidden="true"/>
      </span>
      <strong className={`block break-words text-lg font-black leading-tight tabular-nums ${tone}`}>{verdict.title}</strong>
      <span className="block text-xs leading-snug text-muted-foreground">{band?<>{verdict.detail} vs. actual</>:verdict.detail}</span>
      {estimate&&<SalaryCautions estimate={estimate} band={band}/>}
    </button>
  </section>;
  if(dense&&estimate?.comparisonAt)return <SalaryCalculation estimate={estimate} model={model} onBack={onBack}/>;
  return <section aria-label="Salario para mejorar mi puesto" className="space-y-2 rounded-xl border border-border bg-card p-3">
    <div className="flex items-center justify-between gap-2">{onBack?<DetailPath compact items={[{label:"Resumen",onSelect:onBack},{label:"Salario objetivo"}]}/>:<h3 className="flex items-center gap-1.5 text-xs font-bold text-muted-foreground"><Wallet size={15} className="shrink-0" aria-hidden="true"/> Salario objetivo</h3>}{provisional&&<span className="shrink-0 whitespace-nowrap text-xs font-semibold text-amber-800 dark:text-amber-400">Provisional</span>}</div>
    <strong className={`block text-lg font-black leading-tight tabular-nums ${tone}`}>{verdict.title}</strong>
    <p className="text-xs leading-snug text-muted-foreground">{verdict.detail}</p>
    {estimate&&<SalaryCautions estimate={estimate} band={band}/>}
    {band&&!compact&&<p className="text-xs leading-snug text-muted-foreground">Se calcula con todos los criterios comparables, no solo el sueldo. {estimate!.coverage}% del peso evaluado.</p>}
    {(!reference||referenceSalary===null)&&<div className="flex flex-wrap gap-2">
      {onReferenceNeeded&&<button type="button" className="min-h-11 rounded-lg bg-primary px-3 text-xs font-bold text-primary-foreground" onClick={onReferenceNeeded}>{reference?"Completar salario actual":"Registrar puesto actual"}</button>}
      {!reference&&onExampleReference&&<button type="button" className="min-h-11 rounded-lg border border-primary/25 bg-card px-3 text-xs font-bold text-primary" onClick={onExampleReference}>Añadir puesto actual de ejemplo</button>}
    </div>}
  </section>;
}
