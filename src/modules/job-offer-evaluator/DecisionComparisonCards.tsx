"use client";
import {CircleCheck, CircleHelp, CircleX, Gift, ShieldCheck} from "lucide-react";
import {Fold, compactButton} from "./OfferLayout";
import type {evaluateDecisionGates} from "./decisionGates";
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

export function GatePill({state}:{state:GateResult["state"]}){
  const {label,color,Icon}=gateStyle[state];
  return <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] leading-tight font-bold ${color}`}>
    <Icon size={12} aria-hidden="true" className="shrink-0"/>{label}
  </span>;
}

export function DecisionGateDetails({results,names,onEdit}:{results:readonly [GateResult,GateResult];names:[string,string];onEdit?:()=>void}){
  const active=results.some(r=>r.checks.length>0);
  return <Fold quiet label="Mínimos para cambiar" icon={ShieldCheck} meta={active?undefined:"Sin configurar"}>
    <div className="space-y-2">
      {active?<div className="grid grid-cols-2 gap-2">
        {results.map(({state,checks},i)=><div key={i} className="min-w-0 space-y-1 rounded-md bg-card px-1.5 py-1.5">
          <p className="line-clamp-2 [overflow-wrap:anywhere] text-xs font-bold">{names[i]}</p>
          {state==="reference"?<p className="text-xs text-muted-foreground">Es tu referencia: no se le aplican los mínimos.</p>:
            <ul className="space-y-1">
              {checks.map(({id,label,state,detail})=>{
                const {Icon,color}=gateStyle[state];
                const status=state==="passes"?"Cumple":state==="fails"?"No cumple":"Pendiente";
                return <li key={id} className="text-xs">
                  <div className="flex items-start gap-1"><Icon size={12} aria-hidden="true" className={`mt-0.5 shrink-0 rounded-full ${color}`}/><strong className="break-words">{label}</strong></div>
                  <span className="text-muted-foreground">{status}: {detail}</span>
                </li>;
              })}
            </ul>}
        </div>)}
      </div>:<p className="text-xs text-muted-foreground">Son condiciones aparte de la nota. Si una no se cumple, una nota alta no la compensa.</p>}
      {onEdit&&<button type="button" className={compactButton} onClick={onEdit}>Editar mínimos</button>}
    </div>
  </Fold>;
}

export function DecisionBenefits({offers,concepts,money}:{offers:[JobOffer,JobOffer];concepts:Concept[];money:(value:number)=>string}){
  const left=comparisonBenefits(offers[0],concepts);
  const right=comparisonBenefits(offers[1],concepts);
  const names:{key:keyof typeof left;id:string;label:string}[]=[
    {key:"health",id:"c_health",label:"Seguro médico"},
    {key:"pension",id:"c_pension",label:"Aportación a pensiones"},
    {key:"meal",id:"c_meal_vouchers",label:"Comedor"},
    {key:"transport",id:"c_transport",label:"Transporte"},
  ];
  const entries=names.filter(row=>concepts.some(c=>c.id===row.id));
  const value=(n:number|boolean|null)=>n===null?"Sin dato":typeof n==="boolean"?n?"Sí":"No":money(n);
  return <Fold inset label="Beneficios no salariales" icon={Gift} meta="No sumados al sueldo">
    {entries.length?<dl className="divide-y divide-border/60 px-1.5">
      {entries.map(({key,label})=><div key={key} className="py-2">
        <dt className="text-xs font-semibold">{label}</dt>
        <dd className="mt-1 grid grid-cols-2 gap-3 text-sm font-bold tabular-nums">
          {[left[key],right[key]].map((n,i)=><div key={i} className={`min-w-0 break-words ${i?"border-l border-border/70 pl-3":""} ${n===null?"font-normal text-muted-foreground":""}`}>
            <span className="sr-only">{offers[i].title}: </span>{value(n)}
          </div>)}
        </dd>
      </div>)}
    </dl>:<p className="px-1.5 text-xs text-muted-foreground">No hay beneficios comparables configurados.</p>}
    <p className="px-1.5 pt-1.5 text-[11px] text-muted-foreground">Los importes son anuales. La aportación a pensiones es ahorro diferido.</p>
  </Fold>;
}
