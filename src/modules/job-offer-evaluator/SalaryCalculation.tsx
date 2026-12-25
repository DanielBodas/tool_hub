"use client";
import {useState,useEffect,useRef} from "react";
import {ChevronRight,Wallet} from "lucide-react";
import {formatSalary,SALARY_TARGET_GAIN,type SalaryModel,type SalaryPointComparison,type InterviewBand,type salaryImprovement} from "./opportunity";
import {pointsText} from "./PointsBreakdown";
import {DetailPages,useDetailPage} from "./DetailPages";
import {DetailPath} from "./DetailPath";

export type SalaryEstimate=NonNullable<ReturnType<typeof salaryImprovement>>;
const signed=(n:number)=>`${n>0?"+":""}${pointsText(n)} pt`;
const shownPoints=(comparison:SalaryPointComparison,coverage:number,key:"current"|"offer")=>coverage===100?(key==="current"?comparison.currentGlobal:comparison.offerGlobal)??(key==="current"?comparison.currentPoints:comparison.offerPoints):key==="current"?comparison.currentPoints:comparison.offerPoints;
const deltaTone=(n:number)=>n>0?"text-emerald-700 dark:text-emerald-400":n<0?"text-rose-700 dark:text-rose-400":"text-muted-foreground";

export function salaryBandLabel(band:InterviewBand){
  return band.min===band.targetSalary?`Desde ${formatSalary(band.min)}`:`${formatSalary(band.min)} – ${formatSalary(band.targetSalary)}`;
}

export function salaryVerdict(estimate:SalaryEstimate|null,missingMessage:string|null,band?:InterviewBand){
  if(!estimate||estimate.insufficient)return {title:"Cálculo pendiente",detail:missingMessage??"Revisa el criterio de salario fijo.",tone:"neutral"};
  const primary=band??estimate.interview.bands[0];
  if(!primary)return {title:estimate.coverage===100?"No compensa":"Sin rango por ahora",detail:estimate.coverage===100?"Ni con el mejor sueldo simulado iguala la puntuación global.":"Con los datos comparables no alcanza tu puntuación; faltan condiciones por confirmar.",tone:"negative"};
  return {title:salaryBandLabel(primary),detail:`Bruto fijo anual · ${signed(primary.minDelta)}${primary.minDelta===primary.targetDelta?"":" a "+signed(primary.targetDelta)}`,tone:"positive"};
}

export function SalaryCautions({estimate,band}:{estimate:SalaryEstimate;band?:InterviewBand}){
  if(estimate.coverage===100&&!band?.failedGates.length&&!band?.pendingGates.length)return null;
  return <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[11px] leading-snug">
    {estimate.coverage<100&&<span className="font-semibold text-amber-800 dark:text-amber-400">{estimate.comparableCount===1?"Solo salario comparable":`Provisional · ${estimate.coverage}% comparable`}</span>}
    {!!band?.failedGates.length&&<span className="font-semibold text-rose-700 dark:text-rose-400">Revisar mínimos: {band.failedGates.length} {band.failedGates.length===1?"incumplido":"incumplidos"}</span>}
    {!!band?.pendingGates.length&&<span className="text-muted-foreground">Mínimos por confirmar</span>}
  </div>;
}

function ScoreComparison({comparison,coverage,heading}:{comparison:SalaryPointComparison;coverage:number;heading:string}){
  return <section aria-label="Simulación de puntos" className="space-y-1.5 rounded-xl border border-border bg-card p-2.5 sm:p-3">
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
  </section>;
}

function ComparisonTable({comparison,model,groupId,onSelectGroup}:{comparison:SalaryPointComparison;model:SalaryModel;groupId:string;onSelectGroup:(id:string)=>void}){
  const rows=comparison.criteria;
  const grouped=model.groups.flatMap(group=>{
    const concepts=rows.filter(row=>model.concepts.find(c=>c.id===row.conceptId)?.groupId===group.id);
    return concepts.length?[{id:group.id,label:group.name,current:concepts.reduce((sum,row)=>sum+row.currentPoints,0),offer:concepts.reduce((sum,row)=>sum+row.offerPoints,0)}]:[];
  });
  const shown=groupId?rows.filter(row=>model.concepts.find(c=>c.id===row.conceptId)?.groupId===groupId).map(row=>({id:row.conceptId,label:model.concepts.find(c=>c.id===row.conceptId)?.name??row.conceptId,current:row.currentPoints,offer:row.offerPoints})):grouped;
  const pages=useDetailPage(shown,groupId?5:4,groupId);
  return <><table aria-label="Desglose de puntos comparables" className="w-full table-fixed text-xs leading-snug">
    <thead className="bg-muted/50 text-muted-foreground"><tr><th className="w-[45%] px-2 py-2.5 text-left font-semibold">{groupId?"Concepto":"Grupo"}</th><th className="px-1 text-right font-semibold">Actual</th><th className="px-1 text-right font-semibold">Oferta</th><th className="px-2 text-right font-semibold">Dif.</th></tr></thead>
    <tbody className="divide-y divide-border/70">
      {pages.items.map(row=><tr key={row.id}><th scope="row" className="break-words px-2 py-2.5 text-left font-medium">{groupId?row.label:<button type="button" aria-label={`Ver desglose de ${row.label}`} onClick={()=>onSelectGroup(row.id)} className="flex min-h-7 w-full items-center gap-1 text-left font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary"><span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{row.label}</span><ChevronRight size={13} className="shrink-0" aria-hidden="true"/></button>}</th><td className="px-1 text-right tabular-nums">{pointsText(row.current)}</td><td className="px-1 text-right tabular-nums">{pointsText(row.offer)}</td><td className={`px-2 text-right font-bold tabular-nums ${deltaTone(row.offer-row.current)}`}>{pointsText(Math.round((row.offer-row.current)*100)/100)}</td></tr>)}
    </tbody>
    {!groupId&&<tfoot className="border-t border-border bg-muted/30 font-bold"><tr><th scope="row" className="p-2 text-left">Total</th><td className="px-1 text-right tabular-nums">{pointsText(comparison.currentPoints)}</td><td className="px-1 text-right tabular-nums">{pointsText(comparison.offerPoints)}</td><td className={`px-2 text-right tabular-nums ${deltaTone(comparison.delta)}`}>{pointsText(comparison.delta)}</td></tr></tfoot>}
  </table><DetailPages {...pages} label="Páginas del desglose"/></>;
}

/** Show the decision first. All conditions and points use the evaluator's existing weights. */
export function SalaryCalculation({estimate,model,onBack}:{estimate:SalaryEstimate;model:SalaryModel;onBack?:()=>void}){
  const contentRef=useRef<HTMLElement>(null);
  const [detail,setDetail]=useState(false);
  const [atMinimum,setAtMinimum]=useState(false);
  const [groupId,setGroupId]=useState("");
  const [bandIndex,setBandIndex]=useState(0);
  const decision=estimate.interview;
  const band=decision.bands[Math.min(bandIndex,decision.bands.length-1)];
  const salary=band?(atMinimum&&detail?band.min:band.targetSalary):decision.bestSalary;
  const comparison=salary===null?null:estimate.comparisonAt?.(salary);
  const verdict=salaryVerdict(estimate,null,band);
  const selectedGroup=model.groups.find(group=>group.id===groupId);
  const closeBreakdown=()=>{setDetail(false);setAtMinimum(false);setGroupId("");};
  useEffect(()=>{
    contentRef.current?.closest("[data-editor-body]")?.scrollTo({top:0});
  },[detail,groupId]);
  const heading=estimate.coverage===100?"Puntuación global":"Puntos comparables";
  return <section ref={contentRef} aria-label="Salario para mejorar mi puesto" className="min-w-0 space-y-2">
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
      {estimate.coverage<100&&<p className="text-xs leading-snug text-muted-foreground">Margen global posible: {signed(comparison.deltaMin)} a {signed(comparison.deltaMax)}.</p>}
    </div>:<>
      <section aria-label="Tramo salarial" className={`space-y-1.5 rounded-xl border p-2.5 ${verdict.tone==="negative"?"border-rose-500/20 bg-rose-500/5":verdict.tone==="positive"?"border-primary/20 bg-primary/5":"border-border bg-muted/35"}`}>
        <div className="flex items-center justify-between gap-1">
          {onBack?<DetailPath compact items={[{label:"Resumen",onSelect:onBack},{label:"Salario objetivo"}]}/>:<h3 className="flex items-center gap-1 text-xs font-bold leading-tight text-muted-foreground"><Wallet size={15} aria-hidden="true"/> Salario objetivo</h3>}
        </div>
        <strong className={`block break-words text-xl font-black leading-tight tabular-nums ${verdict.tone==="negative"?"text-rose-700 dark:text-rose-400":verdict.tone==="positive"?"text-primary":""}`}>{verdict.title}</strong>
        <p className="text-xs leading-snug text-muted-foreground">{band?<>Bruto fijo/año · {band.anchored?"referencia: tu fijo actual":band.min===band.targetSalary?"mínimo para igualar o mejorar":`mínimo para igualar → ${band.targetDelta>=SALARY_TARGET_GAIN?`objetivo +${SALARY_TARGET_GAIN} pt`:"mejor nota"}`}. {band.max<estimate.limit?` Válido hasta ${formatSalary(band.max)}.`:band.min!==band.targetSalary?" No es un tope.":""}</>:verdict.detail}</p>
        {band&&<div className="grid grid-cols-2 gap-2 text-xs">
          <div><span className="block text-muted-foreground">{band.anchored?"Referencia":"Desde"}</span><strong className={deltaTone(band.minDelta)}>{signed(band.minDelta)} vs. actual</strong></div>
          <div><span className="block text-muted-foreground">Objetivo</span><strong className={deltaTone(band.targetDelta)}>{signed(band.targetDelta)} vs. actual</strong></div>
        </div>}
        <SalaryCautions estimate={estimate} band={band}/>
        {band?.failedGates.length? <p className="text-[11px] leading-snug text-muted-foreground">{band.failedGates.map(c=>c.id==="minFixedAnnual"?c.detail.split(" · ").at(-1)?.replace("Mínimo:","Fijo personal:"):c.label).join(" · ")}.</p>:null}
        {band&&<DetailPages page={Math.min(bandIndex,decision.bands.length-1)} count={decision.bands.length} setPage={setBandIndex} label="Tramos salariales alternativos"/>}
      </section>
      {comparison&&<>
        <ScoreComparison comparison={comparison} coverage={estimate.coverage} heading={heading}/>
        <section aria-label="Qué cambia la puntuación" className="grid grid-cols-2 gap-2 rounded-lg border border-border px-2.5 py-1.5 text-xs">
          <div className="flex flex-wrap items-baseline gap-1"><span className="text-muted-foreground">Fijo</span><strong className={`tabular-nums ${deltaTone(comparison.salaryDelta)}`}>{signed(comparison.salaryDelta)}</strong></div>
          <div className="flex flex-wrap items-baseline gap-1"><span className="text-muted-foreground">Condiciones</span><strong className={`tabular-nums ${deltaTone(comparison.otherDelta)}`}>{signed(comparison.otherDelta)}</strong></div>
        </section>
        <button type="button" aria-label="Ver desglose de puntos" className="flex min-h-11 w-full items-center justify-between rounded-xl border border-primary/25 bg-primary/5 px-3 text-sm font-bold text-primary hover:bg-primary/10" onClick={()=>{setDetail(true);setGroupId("");}}>Ver desglose de puntos <ChevronRight size={18} aria-hidden="true"/></button>
      </>}
    </>}
  </section>;
}
