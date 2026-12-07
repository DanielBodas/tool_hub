"use client";
import {useState} from "react";
import {ArrowLeftRight, BriefcaseBusiness, Clock3, Gauge, Wallet} from "lucide-react";
import {Fold, compactButton, primaryButton} from "./OfferLayout";
import {ScoreLabel, pointsText} from "./PointsBreakdown";
import {inputStyle} from "./ScoringFields";
import {annualFuelCost, objectiveValue, fuelSummary, calculateConceptMonetaryValue, type FuelSettings} from "./initialData";
import {getDecisionMetrics} from "./decisionMetrics";
import type {Concept,ConceptGroup,EvaluationResult,JobOffer} from "./types";

type Side={offer:JobOffer; result?:EvaluationResult};
type Row={label:string;a:number|null;b:number|null;format:(v:number)=>string;delta?:(v:number)=>string;hint?:string};
type Scope="all"|"group"|"concept";

const euro=new Intl.NumberFormat("es-ES",{style:"currency",currency:"EUR",maximumFractionDigits:0});
const money=(n:number)=>euro.format(n);
const withUnit=(unit:string)=>(n:number)=>`${pointsText(n)} ${unit}`;
const signed=(value:number,format:(v:number)=>string)=>(value>0?"+":value<0?"−":"")+format(Math.abs(value));
const complete=(r?:EvaluationResult)=>!!r&&r.finalScore!==null&&r.missingRequired===0;

function ComparisonRows({rows}:{rows:Row[]}){
  return <dl className="divide-y divide-border/70">
    {rows.map(({label,a,b,format,delta,hint})=>{
      const difference=a!==null&&b!==null?b-a:null;
      return <div key={label} className="px-2.5 py-2 sm:px-3">
        <dt className="flex flex-wrap items-baseline justify-between gap-x-1 gap-y-0.5 text-xs font-bold">
          <span>{label}{hint&&<span className="ml-1 font-normal text-muted-foreground">{hint}</span>}</span>
          {difference!==null&&delta&&<span className="rounded-md bg-primary/10 px-1.5 py-0.5 tabular-nums text-primary">
            {Math.abs(difference)<1e-8?"Igual":`B ${signed(difference,delta)}`}
          </span>}
        </dt>
        <dd className="mt-1 grid grid-cols-2 gap-2 text-sm font-bold tabular-nums">
          <span className="min-w-0 break-words"><span className="mr-1.5 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">A</span>{a===null?<span className="font-normal text-muted-foreground">Sin dato</span>:format(a)}</span>
          <span className="min-w-0 break-words"><span className="mr-1.5 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] text-primary">B</span>{b===null?<span className="font-normal text-muted-foreground">Sin dato</span>:format(b)}</span>
        </dd>
      </div>;
    })}
  </dl>;
}

export function OfferComparison({offers,results,groups,concepts,fuel,aId,bId,onA,onB,onSwap,formatValue,onAdd}:{
  offers:JobOffer[];results:EvaluationResult[];groups:ConceptGroup[];concepts:Concept[];fuel:FuelSettings;
  aId:string;bId:string;onA:(id:string)=>void;onB:(id:string)=>void;onSwap:()=>void;
  formatValue:(c:Concept,v:number|boolean|undefined)=>string;onAdd:()=>void;
}){
  const [scope,setScope]=useState<Scope>("all");
  const [groupId,setGroupId]=useState("");
  const [conceptId,setConceptId]=useState("");
  const [detail,setDetail]=useState<string|null>(null);
  const a=offers.find(o=>o.id===aId)??offers[0];
  const b=offers.find(o=>o.id===bId&&o.id!==a?.id)??offers.find(o=>o.id!==a?.id);
  if(!a||!b)return <section className="space-y-2 rounded-xl border border-border bg-card p-4">
    <h2 className="flex items-center gap-2 font-black"><BriefcaseBusiness aria-hidden="true" size={18}/> Compara dos ofertas</h2>
    <p className="text-sm text-muted-foreground">{a?"Añade otro puesto para ver qué cambia respecto a «"+a.title+"».":"Añade tu puesto actual y otra oferta para compararlos."}</p>
    <button type="button" className={primaryButton} onClick={onAdd}>+ Oferta</button>
  </section>;
  const sides:[Side,Side]=[{offer:a,result:results.find(r=>r.offerId===a.id)},{offer:b,result:results.find(r=>r.offerId===b.id)}];
  const [rA,rB]=sides.map(s=>s.result);
  const [dA,dB]=[a,b].map(getDecisionMetrics);
  const [gasA,gasB]=[a,b].map(o=>annualFuelCost(o,fuel)??null);
  const delta=(complete(rA)&&complete(rB))?Number(((rB?.finalScore??0)-(rA?.finalScore??0)).toFixed(1)):null;
  const filtered=concepts.filter(c=>scope==="group"&&groupId?c.groupId===groupId:scope==="concept"&&conceptId?c.id===conceptId:true);
  const focusGroups=groups.map(group=>({group,items:filtered.filter(c=>c.groupId===group.id)})).filter(({items})=>items.length>0);
  const eurosYear=withUnit("€/año");
  const remoteFmt=withUnit("d/sem");
  const hoursFmt=withUnit("h/año");
  const overview:Row[]=[
    {label:"Sueldo fijo bruto",a:dA.fixed,b:dB.fixed,format:money,delta:eurosYear,hint:"al año"},
    {label:"Teletrabajo",a:dA.remote,b:dB.remote,format:remoteFmt,delta:remoteFmt},
    {label:"Vacaciones",a:dA.vacation,b:dB.vacation,format:withUnit("días"),delta:withUnit("días"),hint:"al año"},
  ];
  if(dA.commuteHours!==null||dB.commuteHours!==null)overview.push({label:"Tiempo de trayecto",a:dA.commuteHours,b:dB.commuteHours,format:hoursFmt,delta:hoursFmt,hint:dA.commuteUsesDefaultDays||dB.commuteUsesDefaultDays?"estimado*":"estimado"});
  const more:Row[]=[
    {label:"Variable estimado",a:dA.bonus,b:dB.bonus,format:money,delta:eurosYear},
    {label:"Fijo + variable estimado",a:dA.cashTotal,b:dB.cashTotal,format:money,delta:eurosYear},
    {label:"Horas de trabajo al año",a:dA.annualHours,b:dB.annualHours,format:hoursFmt,delta:hoursFmt},
    {label:"Días trabajados al año",a:dA.annualDays,b:dB.annualDays,format:withUnit("días"),delta:withUnit("días")},
    {label:"Sueldo fijo por hora",a:dA.fixedPerHour,b:dB.fixedPerHour,format:withUnit("€/h"),delta:withUnit("€/h")},
    {label:"Combustible",a:gasA,b:gasB,format:eurosYear,delta:eurosYear, hint:"gasto anual"},
    {label:"Valor económico estimado",a:rA?.totalMonetaryValue??null,b:rB?.totalMonetaryValue??null,format:eurosYear,delta:eurosYear,hint:"con los datos disponibles"},
  ];
  return <div className="space-y-3">
    <section aria-label="Resultado de la comparativa" className="space-y-2 rounded-xl border border-border bg-card p-2.5 sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-black">Puestos comparados</h2>
        <button type="button" className={compactButton+" gap-1"} onClick={onSwap}><ArrowLeftRight aria-hidden="true" size={14}/> Intercambiar</button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {sides.map(({offer,result},i)=><div key={i} className={`min-w-0 rounded-xl border p-2 ${i?"border-primary/30 bg-primary/5":"border-border bg-muted/50"}`}>
          <label className="block min-w-0 text-[11px] font-bold text-muted-foreground">
            {i?"B · Oferta":"A · Referencia"}
            <select value={offer.id} onChange={e=>(i?onB:onA)(e.target.value)} className="mb-1.5 mt-1 min-h-11 w-full min-w-0 rounded-lg border border-border bg-background px-1.5 text-xs font-bold text-foreground sm:text-sm">
              {offers.map(o=><option key={o.id} value={o.id} disabled={o.id===sides[1-i].offer.id}>{o.title} · {o.company}</option>)}
            </select>
          </label>
          <div className="min-h-12 min-w-0 break-words"><ScoreLabel result={result}/></div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true"><div className={`h-full ${i?"bg-primary":"bg-muted-foreground/60"}`} style={{width:`${result?.compositeScore??0}%`}}/></div>
          <p className="mt-1 break-words text-xs text-muted-foreground">{result?.missingRequired?`Provisional · ${result.missingRequired} sin dato`:offer.isCurrent?"Puesto actual":offer.company}</p>
        </div>)}
      </div>
      <p className="flex items-center gap-2 rounded-lg bg-muted/50 px-2.5 py-2 text-xs">
        <Gauge aria-hidden="true" size={16} className="shrink-0 text-primary"/>
        {delta===null?"La diferencia de nota se muestra cuando ambas estén completas.":delta===0?"Misma nota total con tus pesos.":<span><strong>{delta>0?"B":"A"} suma {pointsText(Math.abs(delta))} pt más</strong> con tus pesos{(rA?.extraPoints||rB?.extraPoints)?", incluidos los extras":""}.</span>}
      </p>
    </section>
    <section aria-label="Qué cambia" className="overflow-hidden rounded-xl border border-border bg-card">
      <h2 className="flex items-center gap-2 border-b border-border bg-muted/40 px-2.5 py-2 text-sm font-black sm:px-3"><Wallet aria-hidden="true" size={16} className="text-primary"/> Qué cambia</h2>
      <ComparisonRows rows={overview}/>
      {(dA.commuteUsesDefaultDays||dB.commuteUsesDefaultDays)&&<p className="px-2.5 pb-2 text-[11px] text-muted-foreground">* Se estiman 220 días laborables si no hay calendario.</p>}
    </section>

    <Fold label="Más datos de jornada y costes">
      <div className="rounded-lg border border-border/70 bg-background/70">
        <ComparisonRows rows={more}/>
        <p className="flex gap-1.5 px-2.5 pb-2 pt-1 text-[11px] text-muted-foreground"><Clock3 aria-hidden="true" size={13} className="shrink-0"/> Combustible: {fuelSummary(fuel)}. El valor estimado incluye los beneficios valorados y descuenta el combustible.</p>
      </div>
    </Fold>

    <section aria-label="Desglose de puntuación" className="space-y-2">
      <div className="px-1">
        <h2 className="text-sm font-black">De dónde sale la nota</h2>
        <p className="text-xs text-muted-foreground">Abre un grupo para ver el dato y los puntos de A y B.</p>
      </div>
      <Fold label="Filtrar el desglose" meta={scope==="all"?"Todos":"Filtro activo"}>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="block text-xs font-bold">Mostrar
            <select value={scope} className={inputStyle+" min-h-11"} onChange={e=>{setScope(e.target.value as Scope);setDetail(null);}}>
              <option value="all">Todos los grupos</option><option value="group">Un grupo</option><option value="concept">Un concepto</option>
            </select>
          </label>
          {scope==="group"&&<label className="block text-xs font-bold">Grupo
            <select value={groupId} className={inputStyle+" min-h-11"} onChange={e=>{setGroupId(e.target.value);setDetail(e.target.value||null);}}>
              <option value="">Elige un grupo</option>{groups.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </label>}
          {scope==="concept"&&<label className="block text-xs font-bold">Concepto
            <select value={conceptId} className={inputStyle+" min-h-11"} onChange={e=>{setConceptId(e.target.value);setDetail(concepts.find(c=>c.id===e.target.value)?.groupId??null);}}>
              <option value="">Elige un concepto</option>{concepts.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>}
        </div>
      </Fold>
      {!focusGroups.length&&<p className="rounded-xl border border-border bg-card p-3 text-xs text-muted-foreground">No hay criterios en este grupo.</p>}
      {focusGroups.map(({group,items})=>{
        const scores=sides.map(s=>s.result?.groupResults.find(g=>g.groupId===group.id));
        const scoreLabel=(i:number)=>pointsText(scores[i]?.basePoints??null)+(scores[i]?.extraPoints?` + ${pointsText(scores[i]!.extraPoints)}`:"");
        const max=scores[0]?.baseMax??scores[1]?.baseMax??0;
        return <Fold key={group.id} label={group.name} meta={<>A {scoreLabel(0)} · B {scoreLabel(1)}{max>0?` / ${pointsText(max)} pt`:""}</>}
          expanded={detail===group.id} onToggle={()=>setDetail(detail===group.id?null:group.id)}>
          <div className="divide-y divide-border/70 overflow-hidden rounded-lg border border-border/70 bg-background/65">
            {items.map(c=><article key={c.id} className="space-y-1.5 p-2.5">
              <h3 className="flex items-center gap-1.5 break-words text-sm font-bold">{c.name}{c.optional&&<span className="rounded bg-muted px-1 text-[10px] text-muted-foreground">Extra</span>}</h3>
              {c.description&&<p className="break-words text-xs text-muted-foreground">{c.description}</p>}
              <div className="grid grid-cols-2 gap-2">
                {sides.map(({offer},i)=>{
                  const value=objectiveValue(c,offer,fuel);
                  const score=scores[i]?.criteria.find(x=>x.conceptId===c.id);
                  const personal=offer.personalScores?.[c.id],note=offer.conceptNotes?.[c.id];
                  const amount=c.objectiveSource==="fuel"||c.scoreMode==="personal"?0:calculateConceptMonetaryValue(c,value);
                  return <div key={offer.id} className={`min-w-0 space-y-0.5 rounded-lg border p-1.5 text-xs ${i?"border-primary/20 bg-primary/5":"border-border bg-muted/40"}`}>
                    <div className="flex flex-wrap items-baseline justify-between gap-x-1">
                      <span className="font-bold text-muted-foreground">{i?"B":"A"}</span>
                      <strong className="break-words tabular-nums text-primary">{score?.isExtra?`+${pointsText(score.points)} / ${pointsText(score.maxPoints)} pt`:score?.points===null?"Pendiente":score?.maxPoints===0?"Sin peso":`${pointsText(score?.points??null)} / ${pointsText(score?.maxPoints??null)} pt`}</strong>
                    </div>
                    {c.scoreMode!=="personal"&&<p className="break-words font-bold">{c.objectiveSource==="fuel"&&typeof value==="number"?eurosYear(value):formatValue(c,value)}</p>}
                    {(c.scoreMode==="personal"||c.scoreMode==="both")&&<p className="break-words">Valoración: {pointsText(personal??null)}/10</p>}
                    {amount!==0&&c.unit!=="EUR_YEAR"&&<p className="break-words text-muted-foreground">Valor: {eurosYear(amount)}</p>}
                    {note&&<p className="break-words text-muted-foreground">{note}</p>}
                  </div>;
                })}
              </div>
            </article>)}
          </div>
        </Fold>;
      })}
    </section>
  </div>;
}
