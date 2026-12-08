"use client";
import {CircleCheck, CircleHelp, CircleX, Gift, ShieldCheck} from "lucide-react";
import {Fold, compactButton} from "./OfferLayout";
import type {evaluateDecisionGates} from "./decisionGates";
import {equityBenefit,mealBenefit,MEAL_ID,mealTypes} from "./offerBenefits";
import {comparisonBenefits} from "./decisionComparison";
import type {Concept,JobOffer} from "./types";

type GateResult=ReturnType<typeof evaluateDecisionGates>;
const gateStyle={
  reference:{label:"Puesto de referencia",color:"bg-muted text-muted-foreground",Icon:ShieldCheck},
  not_configured:{label:"Sin mínimos configurados",color:"bg-muted text-muted-foreground",Icon:CircleHelp},
  passes:{label:"Cumple mínimos",color:"bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",Icon:CircleCheck},
  pending:{label:"Por confirmar",color:"bg-amber-500/10 text-amber-800 dark:text-amber-400",Icon:CircleHelp},
  fails:{label:"No cumple mínimos",color:"bg-rose-500/10 text-rose-700 dark:text-rose-400",Icon:CircleX},
};

export function GatePill({state,compact=false}:{state:GateResult["state"];compact?:boolean}){
  const {label,color,Icon}=gateStyle[state];
  return <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] leading-tight font-bold ${color}`}>
    <Icon size={12} aria-hidden="true" className="shrink-0"/>{compact&&state==="fails"?"No cumple":compact&&state==="passes"?"Cumple":label}
  </span>;
}

const flaggedChecks=(result:GateResult)=>result.checks.filter(check=>check.state!=="passes")
  .sort((a,b)=>Number(a.state==="pending")-Number(b.state==="pending"));

function GateCheckList({checks}:{checks:GateResult["checks"]}){
  return <ul className="space-y-1">
    {checks.map(({id,label,state,detail})=>{
      const {Icon,color}=gateStyle[state];
      const status=state==="passes"?"Cumple":state==="fails"?"No cumple":"Pendiente";
      return <li key={id} className={`rounded-lg border px-2.5 py-1.5 text-xs ${state==="fails"?"border-rose-500/25 bg-rose-500/5":state==="pending"?"border-amber-500/25 bg-amber-500/5":"border-border bg-card"}`}>
        <div className="flex items-start justify-between gap-2">
          <strong className="min-w-0 pt-0.5 [overflow-wrap:anywhere]">{label}</strong>
          <span className={`inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-bold ${color}`}>
            <Icon size={12} aria-hidden="true"/>{status}
          </span>
        </div>
        <p className="mt-0.5 text-muted-foreground [overflow-wrap:anywhere]">{detail}</p>
      </li>;
    })}
  </ul>;
}

export function OfferDecisionGates({result}:{result:GateResult}){
  if(!result.checks.length)return null;
  const flagged=flaggedChecks(result),passed=result.checks.filter(check=>check.state==="passes");
  return <section aria-label="Imprescindibles" className="space-y-1.5">
    <h3 className="text-sm font-bold">Imprescindibles</h3>
    {flagged.length>0&&<GateCheckList checks={flagged}/>}
    {passed.length>0&&<Fold quiet label={flagged.length?"Requisitos que sí cumple":"Cumple todos los mínimos"} meta={flagged.length?passed.length:undefined}>
      <GateCheckList checks={passed}/>
    </Fold>}
  </section>;
}

export function DecisionGateDetails({results,names,onEdit}:{results:readonly [GateResult,GateResult];names:[string,string];onEdit?:()=>void}){
  const active=results.some(r=>r.checks.length>0);
  const review=results.flatMap((result,i)=>{
    const checks=flaggedChecks(result);
    return checks.length?[{name:names[i],checks,index:i}]:[];
  });
  return <div className="space-y-1.5">
    {review.length>0&&<section aria-label="Imprescindibles por revisar" className="space-y-1.5">
      <h3 className="text-sm font-bold">Imprescindibles por revisar</h3>
      <div className={`grid gap-2 ${review.length>1?"sm:grid-cols-2":""}`}>
        {review.map(({name,checks,index})=><div key={index} className="min-w-0 space-y-1">
          <h4 className="text-xs font-semibold text-muted-foreground [overflow-wrap:anywhere]">{name}</h4>
          <GateCheckList checks={checks}/>
        </div>)}
      </div>
    </section>}
    <Fold quiet label={review.length?"Otros requisitos y ajustes":"Mínimos para cambiar"} icon={ShieldCheck} meta={active?undefined:"Sin configurar"}>
      <div className="space-y-2">
        {active?<div className="grid gap-2 sm:grid-cols-2">
          {results.map(({state,checks},i)=><div key={i} className="min-w-0 space-y-1 rounded-md bg-card px-1.5 py-1.5">
            <p className="text-xs font-bold [overflow-wrap:anywhere]">{names[i]}</p>
            {state==="reference"?<p className="text-xs text-muted-foreground">Es tu referencia: no se le aplican los mínimos.</p>:
              checks.some(check=>check.state==="passes")?<GateCheckList checks={checks.filter(check=>check.state==="passes")}/>:
                <p className="text-xs text-muted-foreground">No hay otros requisitos confirmados.</p>}
          </div>)}
        </div>:<p className="text-xs text-muted-foreground">Son condiciones aparte de la nota. Si una no se cumple, una nota alta no la compensa.</p>}
        {onEdit&&<button type="button" className={compactButton} onClick={onEdit}>Editar mínimos</button>}
      </div>
    </Fold>
  </div>;
}

export function DecisionBenefits({offers,concepts,money,oneTimeMoney,mealSaving}:{offers:[JobOffer,JobOffer];concepts:Concept[];money:(value:number)=>string;oneTimeMoney:(value:number)=>string;mealSaving:number}){
  const left=comparisonBenefits(offers[0],concepts,mealSaving);
  const right=comparisonBenefits(offers[1],concepts,mealSaving);
  const meals=offers.map(o=>mealBenefit(o,concepts.find(c=>c.id===MEAL_ID),mealSaving));
  const equities=offers.map(o=>equityBenefit(o.values));
  const names:{key:"health"|"pension"|"transport";id:string;label:string}[]=[
    {key:"health",id:"c_health",label:"Seguro médico"},
    {key:"pension",id:"c_pension",label:"Aportación a pensiones"},
    {key:"transport",id:"c_transport",label:"Transporte"},
  ];
  const entries=names.filter(row=>concepts.some(c=>c.id===row.id)&&(left[row.key]!==null||right[row.key]!==null));
  const value=(n:number|boolean|null)=>n===null?"Sin dato":typeof n==="boolean"?n?"Sí":"No":money(n);
  const delta=meals[0].annual!==null&&meals[1].annual!==null?meals[1].annual-meals[0].annual:null;
  const hasFood=meals.some(m=>m.kind!==null||m.annual!==null);
  const hasEquity=equities.some(e=>e.kind!==null);
  const cell=(i:number)=>`min-w-0 break-words ${i?"border-l border-border/70 pl-3":""}`;
  return <Fold inset label="Beneficios no salariales" icon={Gift} meta="No sumados al sueldo">
    {hasFood||hasEquity||entries.length?<dl className="divide-y divide-border/60 px-1.5">
      {hasFood&&<div className="py-2">
        <dt className="flex flex-wrap items-center justify-between gap-1 text-xs font-semibold">Comida
          {delta!==null&&delta!==0&&<span className="rounded bg-primary/10 px-1.5 py-0.5 text-primary">{delta>0?"+":"−"}{money(Math.abs(delta))}<span className="sr-only"> de valor de {offers[1].title} frente a {offers[0].title}</span></span>}
        </dt>
        <dd className="mt-1 grid grid-cols-2 gap-3 text-xs">
          {meals.map((m,i)=><div key={i} className={cell(i)}>
            <span className="sr-only">{offers[i].title}: </span>
            <strong className="block text-sm">{m.kind===null?m.annual===null?"Sin dato":"Tipo no indicado":mealTypes[m.kind]}</strong>
            {m.kind===1&&m.days!==null&&<span className="block text-muted-foreground">{m.days} comidas al año</span>}
            {m.kind===2&&m.face!==null&&<span className="block text-muted-foreground">{money(m.face)} ofrecidos</span>}
            {m.kind!==0&&(m.kind!==null||m.annual!==null)&&
              <span className="block">{m.annual===null?(m.kind===1?"Faltan días trabajados":"Valor por estimar"):`${money(m.annual)} aprovechables`}</span>}
          </div>)}
        </dd>
      </div>}
      {hasEquity&&<div className="py-2">
        <dt className="text-xs font-semibold">Acciones para empleados</dt>
        <dd className="mt-1 grid grid-cols-2 gap-3 text-xs">
          {equities.map((e,i)=><div key={i} className={cell(i)}>
            <span className="sr-only">{offers[i].title}: </span>
            <strong className="block text-sm">{e.kind==="available"?"Plan disponible":e.kind==="none"?"Sin plan":"Sin dato"}</strong>
            {e.kind==="available"&&<>
              <span className="block">{e.annual===null?"Ventaja por estimar":`${money(e.annual)} de ventaja estimada`}</span>
              {e.investment!==null&&<span className="block text-muted-foreground">{oneTimeMoney(e.investment)} de aportación propia</span>}
            </>}
          </div>)}
        </dd>
        <p className="mt-1 text-[11px] text-muted-foreground">No es sueldo ni puntúa. La ventaja depende de las condiciones del plan.</p>
      </div>}
      {entries.map(({key,label})=><div key={key} className="py-2">
        <dt className="text-xs font-semibold">{label}</dt>
        <dd className="mt-1 grid grid-cols-2 gap-3 text-sm font-bold tabular-nums">
          {[left[key],right[key]].map((n,i)=><div key={i} className={cell(i)}>
            <span className="sr-only">{offers[i].title}: </span>{value(n)}
          </div>)}
        </dd>
      </div>)}
    </dl>:<p className="px-1.5 text-xs text-muted-foreground">No hay beneficios informados.</p>}
  </Fold>;
}
