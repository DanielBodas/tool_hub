"use client";
import {useState} from "react";
import {Info, List, Wallet} from "lucide-react";
import {formatSalary,SALARY_STEP,type SalaryModel,type SalaryPointComparison,type SalaryBand,type salaryImprovement} from "./opportunity";
import {pointsText} from "./PointsBreakdown";
import {DetailSelect} from "./DetailSelect";

type Estimate=NonNullable<ReturnType<typeof salaryImprovement>>;
type Scenario={id:string;label:string;salary:number};
const signed=(n:number)=>`${n>0?"+":""}${pointsText(n)}`;
const deltaTone=(n:number)=>n>0?"text-emerald-700 dark:text-emerald-400":n<0?"text-rose-700 dark:text-rose-400":"text-muted-foreground";

export function salaryBandLabel(band:SalaryBand,limit:number){
  const upper=band.max===limit?band.peakSalary:band.max;
  return upper===band.min?(band.max===limit?`Desde ${formatSalary(band.min)}`:formatSalary(band.min)):`${formatSalary(band.min)} – ${formatSalary(upper)}`;
}

function ComparisonTable({comparison,model,groupId}:{comparison:SalaryPointComparison;model:SalaryModel;groupId:string}){
  const rows=comparison.criteria;
  const grouped=model.groups.flatMap(group=>{
    const concepts=rows.filter(row=>model.concepts.find(c=>c.id===row.conceptId)?.groupId===group.id);
    return concepts.length?[{id:group.id,label:group.name,current:concepts.reduce((sum,row)=>sum+row.currentPoints,0),offer:concepts.reduce((sum,row)=>sum+row.offerPoints,0)}]:[];
  });
  const shown=groupId?rows.filter(row=>model.concepts.find(c=>c.id===row.conceptId)?.groupId===groupId).map(row=>({id:row.conceptId,label:model.concepts.find(c=>c.id===row.conceptId)?.name??row.conceptId,current:row.currentPoints,offer:row.offerPoints})):grouped;
  return <table aria-label="Desglose de puntos comparables" className="w-full table-fixed text-[11px] leading-tight">
    <thead className="text-muted-foreground"><tr><th className="w-[46%] p-1.5 text-left font-semibold">{groupId?"Concepto":"Grupo"}</th><th className="p-1 text-right font-semibold">Actual</th><th className="p-1 text-right font-semibold">Oferta</th><th className="p-1 text-right font-semibold">Dif.</th></tr></thead>
    <tbody className="divide-y divide-border/70">
      {shown.map(row=><tr key={row.id}><th scope="row" className="break-words px-1.5 py-2 text-left font-medium">{row.label}</th><td className="px-1 text-right tabular-nums">{pointsText(row.current)}</td><td className="px-1 text-right tabular-nums">{pointsText(row.offer)}</td><td className={`px-1 text-right font-bold tabular-nums ${deltaTone(row.offer-row.current)}`}>{signed(Math.round((row.offer-row.current)*100)/100)}</td></tr>)}
    </tbody>
    {!groupId&&<tfoot className="border-t border-border font-bold"><tr><th scope="row" className="p-1.5 text-left">Total</th><td className="px-1 text-right tabular-nums">{pointsText(comparison.currentPoints)}</td><td className="px-1 text-right tabular-nums">{pointsText(comparison.offerPoints)}</td><td className={`px-1 text-right tabular-nums ${deltaTone(comparison.delta)}`}>{signed(comparison.delta)}</td></tr></tfoot>}
  </table>;
}

/** All displayed scores come from the same weighted criteria and salary grid as the estimate. */
export function SalaryCalculation({estimate,model,fixed,gate}:{estimate:Estimate;model:SalaryModel;fixed:number|null;gate?:number}){
  const [selected,setSelected]=useState<string|null>(null);
  const [groupId,setGroupId]=useState("");
  const [bandIndex,setBandIndex]=useState(0);
  const index=Math.min(bandIndex,Math.max(0,estimate.bands.length-1));
  const band=estimate.bands[index];
  const scenarios:Scenario[]=[{id:"same",label:"Mismo sueldo",salary:estimate.currentSalary},
    ...(band?[{id:"min",label:"Mínimo de mejora",salary:band.min},{id:"best",label:"Mejor nota",salary:band.peakSalary}]:[]),
    ...(fixed===null?[]:[{id:"fixed",label:"Fijo registrado",salary:fixed}])];
  const base=estimate.comparisonAt?.(estimate.currentSalary);
  if(!base)return null;
  const chosen=scenarios.find(s=>s.id===selected);
  const comparison=chosen?estimate.comparisonAt?.(chosen.salary):null;
  const scenarioOptions=scenarios.map(s=>({value:s.id,label:`${s.label} · ${formatSalary(s.salary)}`}));
  const knownGroups=model.groups.filter(group=>base.criteria.some(row=>model.concepts.find(c=>c.id===row.conceptId)?.groupId===group.id));
  const coverageLabel=`${estimate.comparableCount} criterios · ${estimate.coverage}% del peso total`;
  const choose=(id:string)=>{setSelected(id);setGroupId("");};
  return <section aria-label="Salario para mejorar mi puesto" className="space-y-1.5 min-w-0">
    {chosen&&comparison?<div className="space-y-2">
      <button type="button" className="flex min-h-11 w-full items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-xs font-bold text-primary" onClick={()=>setSelected(null)}><List size={15} aria-hidden="true"/> Ver escenarios</button>
      <DetailSelect label="Escenario de salario" value={chosen.id} options={scenarioOptions} onChange={choose}/>
      <div className="flex flex-wrap items-baseline justify-between gap-1 rounded-lg bg-primary/8 px-2.5 py-2 text-xs">
        <strong>{pointsText(comparison.currentPoints)} → {pointsText(comparison.offerPoints)} pt</strong>
        <span className={`font-bold ${deltaTone(comparison.delta)}`}>{signed(comparison.delta)} pt</span>
      </div>
      <DetailSelect label="Grupo de criterios" value={groupId} onChange={setGroupId} options={[{value:"",label:"Todos los grupos"},...knownGroups.map(g=>({value:g.id,label:g.name}))]}/>
      <div className="overflow-hidden rounded-lg border border-border bg-card"><ComparisonTable comparison={comparison} model={model} groupId={groupId}/></div>
      <p className="text-[11px] leading-snug text-muted-foreground">Puntos = nota de cada criterio sobre 10 × su peso en puntos. Solo se incluyen datos conocidos de ambos puestos. Se simula el fijo y, si depende de él, el bonus porcentual. Diferencia total redondeada a 0,1 pt.</p>
    </div>:<>
      <section aria-label="Tramo salarial" className="space-y-1 rounded-xl border border-primary/20 bg-primary/5 p-2">
        <div className="flex items-center justify-between gap-1"><h3 className="flex items-center gap-1.5 text-xs font-bold"><Wallet size={14} aria-hidden="true" className="shrink-0 text-primary"/> Salario objetivo</h3><span className="text-[10px] text-muted-foreground">Bruto fijo/año</span></div>
        {band?<><strong className="block text-lg font-black leading-tight tabular-nums text-primary">{salaryBandLabel(band,estimate.limit)}</strong>
          <p className="text-[11px] leading-tight text-muted-foreground">{band.max===estimate.limit?band.peakSalary===band.min?"Mejor nota desde el mínimo probado.":"Del mínimo que mejora a la mejor nota; no es un tope salarial.":"Tramo en el que superas los puntos actuales."}</p></>:<p className="text-xs font-semibold">Ningún salario probado supera la puntuación actual con estas condiciones.</p>}
        {estimate.bands.length>1&&<DetailSelect label="Tramo salarial" value={String(index)} onChange={s=>{setBandIndex(Number(s));setSelected(null);}} options={estimate.bands.map((b,i)=>({value:String(i),label:salaryBandLabel(b,estimate.limit)}))}/>}
        {band?.min===SALARY_STEP&&<p className="text-[11px] leading-tight text-muted-foreground">Las condiciones ya compensan en el mínimo probado; no es una recomendación de salario real.</p>}
      </section>
      <section aria-label="Simulación de puntos" className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex flex-wrap items-baseline justify-between gap-1 border-b border-border bg-muted/40 px-2.5 py-1.5">
          <div className="min-w-0"><strong className="text-xs">Puesto actual</strong><span className="ml-1 text-[11px] text-muted-foreground">{formatSalary(estimate.currentSalary)}</span></div>
          <span className="flex items-baseline gap-1"><strong className="text-xs tabular-nums">{pointsText(base.currentPoints)} pt</strong><span className="text-[10px] text-muted-foreground">comparables</span></span>
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_3.5rem_3rem] items-center gap-1.5 border-b border-border/70 px-2.5 py-1 text-[10px] font-semibold text-muted-foreground"><span>Nueva oferta</span><span className="text-right">Puntos</span><span className="text-right">Dif.</span></div>
        {scenarios.map(s=>{
          const result=estimate.comparisonAt?.(s.salary);if(!result)return null;
          return <button type="button" key={s.id} aria-label={`Ver desglose: ${s.label}`} onClick={()=>choose(s.id)} className="grid min-h-11 w-full grid-cols-[minmax(0,1fr)_3.5rem_3rem] items-center gap-1.5 border-b border-border/70 px-2.5 py-1.5 text-left last:border-0 hover:bg-muted/40">
            <span className="min-w-0"><strong className="block text-xs leading-tight">{s.label}</strong><span className="block text-[11px] leading-tight text-muted-foreground">{formatSalary(s.salary)}</span></span>
            <strong className="text-right text-xs tabular-nums">{pointsText(result.offerPoints)} pt</strong>
            <span className={`min-w-[3rem] text-right text-xs font-bold tabular-nums ${deltaTone(result.delta)}`}>{signed(result.delta)} pt</span>
          </button>;
        })}
      </section>
      <div className="space-y-1 px-0.5">
        <p className="flex items-start gap-1.5 text-[11px] leading-tight text-muted-foreground"><Info size={13} className="shrink-0 text-primary" aria-hidden="true"/><span>{coverageLabel}{estimate.coverage<100?" · provisional":""}. {estimate.comparableCount===1?"Solo salario comparable. ":""}Solo datos comunes. Simulamos el fijo en pasos de {formatSalary(SALARY_STEP)}. Toca una fila para ver el desglose.</span></p>
        {gate!==undefined&&band&&band.min<gate&&<p className="rounded-md bg-amber-500/10 px-2 py-1 text-[11px] font-semibold text-amber-800 dark:text-amber-400">Mínimo personal: {formatSalary(gate)} (aparte).</p>}
      </div>
    </>}
  </section>;
}
