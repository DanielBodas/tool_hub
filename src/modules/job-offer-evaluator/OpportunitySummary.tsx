"use client";
import {useMemo} from "react";
import type { EvaluationResult, JobOffer } from "./types";
import {markedGateIds,FIXED_GATE,type DecisionGates} from "./decisionGates";
import {annualizeGrossSalary} from "./bonusAmount";
import {applicationStageLabel,formatSalary,isClosedApplication,salaryImprovement,scoreBounds,currentApplicationStatus,type SalaryModel,type SalaryBand} from "./opportunity";
import {pointsText} from "./PointsBreakdown";
import {CalendarDays, Wallet, Info} from "lucide-react";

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
const signedPoints=(value:number)=>`${value>0?"+":""}${pointsText(value)} pt`;
const deltaColor=(value:number)=>value>0?"text-emerald-700 dark:text-emerald-400":value<0?"text-rose-700 dark:text-rose-400":"text-muted-foreground";
function bandLabel(band:SalaryBand,limit:number){
  const upper=band.max===limit?band.peakSalary:band.max;
  return upper===band.min?(band.max===limit?`Desde ${formatSalary(band.min)}`:formatSalary(band.min)):`${formatSalary(band.min)} – ${formatSalary(upper)}`;
}
type SalaryProps={offer:JobOffer;reference?:JobOffer;model:SalaryModel;gates:DecisionGates};
export function SalaryRecommendation({offer,reference,model,gates,compact=false,dense=false,onShowCalculation,onReferenceNeeded,onExampleReference}:{compact?:boolean;dense?:boolean;onShowCalculation?:()=>void;onReferenceNeeded?:()=>void;onExampleReference?:()=>void}&SalaryProps){
  const estimate=useMemo(()=>salaryImprovement(offer,reference,model),[offer,reference,model]);
  const fixed=annualizeGrossSalary(offer.values,model.concepts);
  const primary=estimate?.bands[0];
  const gate=markedGateIds(gates).includes(FIXED_GATE)?gates.minFixedAnnual:undefined;
  const referenceSalary=reference?annualizeGrossSalary(reference.values,model.concepts):null;
  const message=!reference?"Falta un puesto actual para calcular cuánto necesitas ganar.":referenceSalary===null?"Falta el salario fijo de tu puesto actual o su criterio salarial.":!estimate?"Configura un criterio salarial ponderado para calcularlo.":estimate.insufficient?"El salario no tiene una puntuación comparable. Revisa su configuración.":!primary?"Ningún salario simulado supera los puntos actuales con estas condiciones.":null;
  if(onShowCalculation)return <section aria-label="Salario para mejorar mi puesto" className="rounded-xl border border-border bg-card">
    <button type="button" aria-label="Ver cálculo del salario objetivo" onClick={onShowCalculation} className="block w-full space-y-1.5 rounded-xl p-2.5 text-left hover:bg-muted/40">
      <span className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-bold text-muted-foreground"><Wallet size={14} className="shrink-0" aria-hidden="true"/> Salario objetivo</span>
        <span className="flex shrink-0 items-center gap-1 text-[11px] font-semibold text-primary"><Info size={13} aria-hidden="true"/> Ver cálculo</span>
      </span>
      {primary&&estimate?<span className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
        <strong className="text-[clamp(0.95rem,4.2vw,1.15rem)] font-bold leading-tight tabular-nums">{bandLabel(primary,estimate.limit)}{estimate.bands.length>1&&<span className="ml-1 text-[10px] text-muted-foreground">+{estimate.bands.length-1} tramo(s)</span>}</strong>
        <span className="rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">{signedPoints(primary.minDelta)} mín.</span>
      </span>:<span className="block text-xs font-semibold">{message}</span>}
      <span className="block text-[11px] leading-tight text-muted-foreground">{primary&&estimate?<>Bruto fijo anual · mejora de puntos{estimate.coverage<100?" · provisional":""}{gate!==undefined&&primary.min<gate?" · revisar mínimo":""}</>:"Consultar condiciones del cálculo"}</span>
    </button>
  </section>;
  return <section aria-label="Salario para mejorar mi puesto" className={`rounded-xl border border-primary/25 bg-primary/5 ${dense?"space-y-1.5 p-2.5":"space-y-2 p-3"}`}>
    <div className="flex items-center justify-between gap-2"><h3 className="flex items-center gap-1.5 text-xs font-black"><Wallet size={15} className="shrink-0 text-primary" aria-hidden="true"/> Salario para superar tu puesto actual</h3><span className="shrink-0 text-[10px] text-muted-foreground">Bruto fijo/año</span></div>
    {primary&&estimate?<div className="space-y-1">
      {estimate.bands.map(band=><div key={band.min}>
        <strong className="block text-[clamp(1.05rem,4.7vw,1.3rem)] font-black leading-tight text-primary">{bandLabel(band,estimate.limit)}</strong>
        <p className="text-[11px] leading-snug text-muted-foreground"><strong className="text-emerald-700 dark:text-emerald-400">Mínimo {formatSalary(band.min)}: {signedPoints(band.minDelta)}</strong> · {band.max===estimate.limit?band.peakSalary===band.min?"Máxima mejora desde el mínimo probado.":dense?`Máxima mejora con ${formatSalary(band.peakSalary)}:`:`Máxima mejora con ${formatSalary(band.peakSalary)}; más salario no aumenta la nota máxima calculada.`:`Mejora en este tramo; máxima nota con ${formatSalary(band.peakSalary)}.`} <span className={`font-bold ${deltaColor(band.peakDelta)}`}>{signedPoints(band.peakDelta)}</span></p>
      </div>)}
      {primary.min===1000&&<p className="text-[11px] text-muted-foreground">Las condiciones ya compensan en el mínimo simulado; no es una recomendación de salario real.</p>}
    </div>:<div className="space-y-1.5">
      <p className="text-xs font-semibold text-muted-foreground">{message}</p>
      {(!reference||referenceSalary===null)&&<div className="flex flex-wrap gap-1">
        {onReferenceNeeded&&<button type="button" className="min-h-10 rounded-lg bg-primary px-2.5 text-xs font-bold text-primary-foreground" onClick={onReferenceNeeded}>{reference?"Completar salario actual":"Registrar puesto actual"}</button>}
        {!reference&&onExampleReference&&<button type="button" className="min-h-10 rounded-lg border border-primary/25 bg-card px-2.5 text-xs font-bold text-primary" onClick={onExampleReference}>Añadir puesto actual de ejemplo</button>}
      </div>}
    </div>}
    {!compact&&fixed!==null&&<div className="flex flex-wrap items-baseline justify-between gap-1 rounded-lg bg-muted/50 px-2 py-1.5 text-xs">
      <span>Fijo registrado · <strong>{formatSalary(fixed)}</strong></span>
      {estimate?.fixedDelta!=null&&<strong className={deltaColor(estimate.fixedDelta)}>{signedPoints(estimate.fixedDelta)}</strong>}
    </div>}
    {estimate&&!estimate.insufficient&&<>
      <div className="flex flex-wrap items-baseline justify-between gap-1 rounded-lg bg-muted/50 px-2 py-1.5 text-xs">
        <span>Con tu sueldo actual · <strong>{formatSalary(estimate.currentSalary)}</strong></span>
        {estimate.currentDelta!==null&&<strong className={deltaColor(estimate.currentDelta)}>{signedPoints(estimate.currentDelta)}</strong>}
      </div>
      <p className="text-[11px] leading-snug text-muted-foreground">{estimate.coverage}% del peso comparable · {estimate.comparableCount===1?"Solo salario comparable. ":""}{estimate.coverage<100?"Estimación provisional. ":""}Pasos de 1.000 €{dense&&primary?".":`; probados hasta ${formatSalary(estimate.limit)}.`}{!compact&&!dense&&" Se excluyen criterios desconocidos en cualquiera de los puestos."}</p>
    </>}
    {gate!==undefined&&estimate&&primary&&primary.min<gate&&<p className="rounded-md bg-amber-500/10 px-2 py-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-400">{dense?<>Mínimo configurado: {formatSalary(gate)}. No condiciona este cálculo.</>:<>Tu requisito de fijo mínimo es {formatSalary(gate)}. El rango refleja puntos, no ese requisito; puedes cambiarlo en Configuración.</>}</p>}
    {!compact&&!dense&&estimate&&markedGateIds(gates).some(id=>id!==FIXED_GATE)&&<p className="text-[11px] text-muted-foreground">Comprueba también los demás requisitos imprescindibles.</p>}
  </section>;
}
