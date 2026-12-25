"use client";
import {useState,useEffect,useRef} from "react";
import {ChevronRight,Wallet} from "lucide-react";
import {formatSalary,SALARY_STEP,SALARY_TARGET_GAIN,type SalaryModel,type SalaryPointComparison,type SalaryDecisionBand,type salaryImprovement} from "./opportunity";
import {pointsText} from "./PointsBreakdown";
import {DetailPath} from "./DetailPath";

export type SalaryEstimate=NonNullable<ReturnType<typeof salaryImprovement>>;
const signed=(n:number)=>`${n>0?"+":""}${pointsText(n)} pt`;
const shownPoints=(comparison:SalaryPointComparison,coverage:number,key:"current"|"offer")=>coverage===100?(key==="current"?comparison.currentGlobal:comparison.offerGlobal)??(key==="current"?comparison.currentPoints:comparison.offerPoints):key==="current"?comparison.currentPoints:comparison.offerPoints;
const deltaTone=(n:number)=>n>0?"text-emerald-700 dark:text-emerald-400":n<0?"text-rose-700 dark:text-rose-400":"text-muted-foreground";

export function salaryBandLabel(band:SalaryDecisionBand){
  if(band.min===SALARY_STEP)return "Sin mínimo útil calculado";
  return band.min===band.targetSalary?formatSalary(band.min):`${formatSalary(band.min)} – ${formatSalary(band.targetSalary)}`;
}

export function salaryVerdict(estimate:SalaryEstimate|null,missingMessage:string|null,band?:SalaryDecisionBand){
  if(!estimate||estimate.insufficient)return {title:"Cálculo pendiente",detail:missingMessage??"Revisa el criterio de salario fijo.",tone:"neutral"};
  const decision=estimate.decision;
  if(decision.kind==="blocked")return {title:"No cumple tus mínimos",detail:decision.blockers.length?decision.blockers.map(c=>c.label).join(" · ")+". Revisa los imprescindibles.":"Ningún sueldo evaluado cumple los requisitos.",tone:"negative"};
  if(decision.kind==="not_worth")return {title:"No compensa",detail:estimate.coverage===100?"Ni con el mejor sueldo simulado supera la puntuación global de tu puesto.":"Ni en el mejor escenario simulado, incluidos los puntos pendientes, superaría tu puesto.",tone:"negative"};
  if(decision.kind==="uncertain")return {title:"No compensa de momento",detail:"Ni con la mejor retribución supera los puntos conocidos. Revisa las condiciones pendientes.",tone:"negative"};
  if(decision.kind==="missing")return {title:"Faltan condiciones",detail:"Añade otros criterios comparables. No te recomendamos un sueldo solo por ganar más.",tone:"neutral"};
  const primary=band??decision.bands[0];
  return {title:salaryBandLabel(primary),detail:primary.min===SALARY_STEP?"Las condiciones ya compensan con un sueldo mínimo simulado; fija tu mínimo personal.":`Bruto fijo anual · ${primary.minDelta===primary.targetDelta?signed(primary.minDelta):signed(primary.minDelta)+" a "+signed(primary.targetDelta)}`,tone:"positive"};
}

function ScoreComparison({comparison,coverage,heading,pendingGates}:{comparison:SalaryPointComparison;coverage:number;heading:string;pendingGates:boolean}){
  return <section aria-label="Simulación de puntos" className="space-y-2 rounded-xl border border-border bg-card p-2.5 sm:p-3">
    <div className="flex items-center justify-between gap-2">
      <h3 className="text-sm font-bold leading-tight">{heading}</h3>
      <span className={`shrink-0 rounded-lg bg-muted px-2 py-1 text-sm font-bold tabular-nums ${deltaTone(comparison.delta)}`}>{signed(comparison.delta)}</span>
    </div>
    <div className="grid grid-cols-2 gap-2">
      <div className="rounded-lg bg-muted/50 px-3 py-2">
        <p className="text-xs font-medium text-muted-foreground">Puesto actual</p>
        <strong className="block text-xl font-black tracking-tight tabular-nums">{pointsText(shownPoints(comparison,coverage,"current"))} <span className="text-xs font-medium text-muted-foreground">pt</span></strong>
      </div>
      <div className="rounded-lg bg-primary/8 px-3 py-2">
        <p className="text-xs font-bold text-primary">Nueva oferta</p>
        <strong className="block text-xl font-black tracking-tight text-primary tabular-nums">{pointsText(shownPoints(comparison,coverage,"offer"))} <span className="text-xs font-medium">pt</span></strong>
      </div>
    </div>
    {(coverage<100||pendingGates)&&<p className="text-xs leading-snug text-muted-foreground">{coverage<100?`${coverage}% del peso comparable`:""}{coverage<100&&pendingGates?" · ":""}{pendingGates?"Mínimos por confirmar":""}</p>}
  </section>;
}

function ComparisonTable({comparison,model,groupId,onSelectGroup}:{comparison:SalaryPointComparison;model:SalaryModel;groupId:string;onSelectGroup:(id:string)=>void}){
  const rows=comparison.criteria;
  const grouped=model.groups.flatMap(group=>{
    const concepts=rows.filter(row=>model.concepts.find(c=>c.id===row.conceptId)?.groupId===group.id);
    return concepts.length?[{id:group.id,label:group.name,current:concepts.reduce((sum,row)=>sum+row.currentPoints,0),offer:concepts.reduce((sum,row)=>sum+row.offerPoints,0)}]:[];
  });
  const shown=groupId?rows.filter(row=>model.concepts.find(c=>c.id===row.conceptId)?.groupId===groupId).map(row=>({id:row.conceptId,label:model.concepts.find(c=>c.id===row.conceptId)?.name??row.conceptId,current:row.currentPoints,offer:row.offerPoints})):grouped;
  return <table aria-label="Desglose de puntos comparables" className="w-full table-fixed text-xs leading-snug">
    <thead className="bg-muted/50 text-muted-foreground"><tr><th className="w-[45%] px-2 py-2.5 text-left font-semibold">{groupId?"Concepto":"Grupo"}</th><th className="px-1 text-right font-semibold">Actual</th><th className="px-1 text-right font-semibold">Oferta</th><th className="px-2 text-right font-semibold">Dif.</th></tr></thead>
    <tbody className="divide-y divide-border/70">
      {shown.map(row=><tr key={row.id}><th scope="row" className="break-words px-2 py-2.5 text-left font-medium">{groupId?row.label:<button type="button" aria-label={`Ver desglose de ${row.label}`} onClick={()=>onSelectGroup(row.id)} className="flex min-h-7 w-full items-center gap-1 text-left font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary"><span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{row.label}</span><ChevronRight size={13} className="shrink-0" aria-hidden="true"/></button>}</th><td className="px-1 text-right tabular-nums">{pointsText(row.current)}</td><td className="px-1 text-right tabular-nums">{pointsText(row.offer)}</td><td className={`px-2 text-right font-bold tabular-nums ${deltaTone(row.offer-row.current)}`}>{pointsText(Math.round((row.offer-row.current)*100)/100)}</td></tr>)}
    </tbody>
    {!groupId&&<tfoot className="border-t border-border bg-muted/30 font-bold"><tr><th scope="row" className="p-2 text-left">Total</th><td className="px-1 text-right tabular-nums">{pointsText(comparison.currentPoints)}</td><td className="px-1 text-right tabular-nums">{pointsText(comparison.offerPoints)}</td><td className={`px-2 text-right tabular-nums ${deltaTone(comparison.delta)}`}>{pointsText(comparison.delta)}</td></tr></tfoot>}
  </table>;
}

/** Show the decision first. All conditions and points use the evaluator's existing weights. */
export function SalaryCalculation({estimate,model,onBack}:{estimate:SalaryEstimate;model:SalaryModel;onBack?:()=>void}){
  const contentRef=useRef<HTMLElement>(null);
  const [detail,setDetail]=useState(false);
  const [atMinimum,setAtMinimum]=useState(false);
  const [groupId,setGroupId]=useState("");
  const [bandIndex,setBandIndex]=useState(0);
  const decision=estimate.decision;
  const band=decision.kind==="target"?decision.bands[Math.min(bandIndex,decision.bands.length-1)]:undefined;
  const scoreMinimum=estimate.bands[0]?.min;
  const constrained=!!band&&scoreMinimum!==undefined&&band.min>scoreMinimum;
  const salary=band?(atMinimum&&detail?band.min:band.targetSalary):decision.kind==="missing"||decision.kind==="blocked"?null:decision.bestSalary;
  const comparison=salary===null?null:estimate.comparisonAt?.(salary);
  const verdict=salaryVerdict(estimate,null,band);
  const selectedGroup=model.groups.find(group=>group.id===groupId);
  const closeBreakdown=()=>{setDetail(false);setAtMinimum(false);setGroupId("");};
  useEffect(()=>{
    contentRef.current?.closest("[data-editor-body]")?.scrollTo({top:0});
  },[detail,groupId]);
  const pending=estimate.coverage<100||!!band?.pendingGates.length;
  const heading=estimate.coverage===100?"Puntuación global":"Puntos comparables";
  return <section ref={contentRef} aria-label="Salario para mejorar mi puesto" className="min-w-0 space-y-2.5">
    {detail&&comparison?<div className="space-y-2.5">
      <div className="sticky top-0 z-10 bg-card">
        <DetailPath label="Ruta del cálculo" items={[{label:"Salario objetivo",onSelect:closeBreakdown},{label:"Desglose",onSelect:groupId?()=>setGroupId(""):undefined}]}/>
        {selectedGroup&&<h3 className="pb-1 text-sm font-bold leading-tight">{selectedGroup.name}</h3>}
      </div>
      {band&&band.min!==band.targetSalary&&<div role="group" aria-label="Escenario de salario" className="grid grid-cols-2 gap-1 rounded-lg bg-muted/75 p-1">
        {[{min:true,label:"Mínimo",amount:band.min},{min:false,label:"Objetivo",amount:band.targetSalary}].map(scenario=><button type="button" key={scenario.label} aria-pressed={atMinimum===scenario.min} onClick={()=>setAtMinimum(scenario.min)} className="min-h-10 rounded-md px-1 py-1 text-xs leading-tight text-muted-foreground aria-pressed:bg-card aria-pressed:text-primary aria-pressed:shadow-2xs focus-visible:outline-2 focus-visible:outline-primary"><span className="block font-semibold">{scenario.label}</span><strong className="block tabular-nums">{formatSalary(scenario.amount)}</strong></button>)}
      </div>}
      <div className="flex flex-wrap items-baseline justify-between gap-1 rounded-lg bg-primary/8 px-3 py-2.5 text-sm">
        <strong>{pointsText(shownPoints(comparison,estimate.coverage,"current"))} → {pointsText(shownPoints(comparison,estimate.coverage,"offer"))} pt</strong>
        <span className={`font-bold ${deltaTone(comparison.delta)}`}>{signed(comparison.delta)}</span>
      </div>
      <div className="overflow-hidden rounded-xl border border-border bg-card"><ComparisonTable comparison={comparison} model={model} groupId={groupId} onSelectGroup={setGroupId}/></div>
      {constrained&&scoreMinimum!==undefined&&scoreMinimum>SALARY_STEP&&<p className="text-xs leading-snug text-muted-foreground">Por puntos: desde {formatSalary(scoreMinimum)}. Con tus mínimos: {formatSalary(band!.min)}.</p>}
      {estimate.coverage<100&&<p className="text-xs leading-snug text-muted-foreground">Margen global posible: {signed(comparison.deltaMin)} a {signed(comparison.deltaMax)}. Puede cambiar con los datos pendientes.</p>}
      <p className="text-xs leading-snug text-muted-foreground">Simulamos el fijo y su bonus porcentual en pasos de 1.000 €. Los puntos usan tus pesos.</p>
      {estimate.fixedDelta!==null&&<p className="rounded-lg bg-muted/40 p-2.5 text-xs leading-snug">Con el fijo registrado: <strong className={deltaTone(estimate.fixedDelta)}>{signed(estimate.fixedDelta)}</strong>. {estimate.fixedDelta>0?"Mejora los puntos comparados.":"No mejora los puntos comparados."}</p>}
    </div>:<>
      <section aria-label="Tramo salarial" className={`space-y-1.5 rounded-xl border p-3 ${verdict.tone==="negative"?"border-rose-500/20 bg-rose-500/5":verdict.tone==="positive"?"border-primary/20 bg-primary/5":"border-border bg-muted/35"}`}>
        <div className="flex items-center justify-between gap-1">
          {onBack?<DetailPath compact items={[{label:"Resumen",onSelect:onBack},{label:"Salario objetivo"}]}/>:<h3 className="flex items-center gap-1 text-xs font-bold leading-tight text-muted-foreground"><Wallet size={15} aria-hidden="true"/> Salario objetivo</h3>}
          {pending&&<span className="shrink-0 whitespace-nowrap rounded-md bg-amber-500/10 px-2 py-1 text-[11px] font-semibold text-amber-800 dark:text-amber-400">Provisional</span>}
        </div>
        <strong className={`block break-words text-xl font-black leading-tight tabular-nums ${verdict.tone==="negative"?"text-rose-700 dark:text-rose-400":verdict.tone==="positive"?"text-primary":""}`}>{verdict.title}</strong>
        <p className="text-xs leading-snug text-muted-foreground">{band&&band.min!==SALARY_STEP?<>Bruto fijo/año · {band.min===band.targetSalary?(constrained?"mínimo personal aplicado":"mínimo que mejora"):band.targetDelta>=SALARY_TARGET_GAIN?`mínimo → objetivo +${SALARY_TARGET_GAIN} pt`:"mínimo → mejor nota"}.{band.min!==band.targetSalary?" No es un tope.":""}</>:verdict.detail}</p>
        {band&&estimate.fixedDelta!==null&&estimate.fixedDelta<=0&&<p className="text-xs font-semibold text-rose-700 dark:text-rose-400">Oferta registrada: {signed(estimate.fixedDelta)} · no mejora.</p>}
        {band&&decision.bands.length>1&&<div role="group" aria-label="Tramo salarial" className="space-y-1">
          {decision.bands.map((b,i)=><button type="button" key={b.min} aria-pressed={bandIndex===i} onClick={()=>setBandIndex(i)} className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border border-border bg-card px-2.5 text-left text-xs font-semibold aria-pressed:border-primary aria-pressed:text-primary">{salaryBandLabel(b)}<ChevronRight size={14} aria-hidden="true"/></button>)}
        </div>}
      </section>
      {comparison&&<>
        <ScoreComparison comparison={comparison} coverage={estimate.coverage} heading={heading} pendingGates={!!band?.pendingGates.length}/>
        <section aria-label="Qué cambia la puntuación" className="grid grid-cols-2 gap-2">
          <div className="rounded-lg border border-border p-2.5"><p className="text-xs leading-tight text-muted-foreground">Impacto del fijo</p><strong className={`mt-1 block text-base tabular-nums ${deltaTone(comparison.salaryDelta)}`}>{signed(comparison.salaryDelta)}</strong></div>
          <div className="rounded-lg border border-border p-2.5"><p className="text-xs leading-tight text-muted-foreground">Resto de condiciones</p><strong className={`mt-1 block text-base tabular-nums ${deltaTone(comparison.otherDelta)}`}>{signed(comparison.otherDelta)}</strong></div>
        </section>
        <button type="button" aria-label="Ver desglose de puntos" className="flex min-h-11 w-full items-center justify-between rounded-xl border border-primary/25 bg-primary/5 px-3 text-sm font-bold text-primary hover:bg-primary/10" onClick={()=>{setDetail(true);setGroupId("");}}>Ver desglose de puntos <ChevronRight size={18} aria-hidden="true"/></button>
      </>}
    </>}
  </section>;
}
