import {Clock3} from "lucide-react";
import {Fold} from "./OfferLayout";
import type {Concept, EvaluationResult} from "./types";

type PendingOffer={id:string;name:string;result?:EvaluationResult};

export function PendingScore({offers,concepts}:{offers:PendingOffer[];concepts:Concept[]}){
  const names=new Map(concepts.map(concept=>[concept.id,concept.name]));
  const pending=offers.flatMap(({id,name,result})=>{
    if(!result?.missingRequired)return [];
    const groups=result.groupResults.flatMap(group=>{
      // Use the same missing-base rule as the scoring engine, not blank form fields.
      const items=group.criteria.flatMap(({conceptId,isExtra,maxPoints,points})=>{
        const label=names.get(conceptId);
        return !isExtra&&maxPoints>0&&points===null&&label?[{conceptId,label}]:[];
      });
      return items.length?[{id:group.groupId,name:group.groupName,items}]:[];
    });
    return groups.length?[{id,name,groups}]:[];
  });
  if(!pending.length)return null;
  const count=pending.reduce((sum,offer)=>sum+offer.groups.reduce((n,group)=>n+group.items.length,0),0);
  return <section aria-label="Datos pendientes de puntuar">
    <Fold quiet icon={Clock3} label="Datos pendientes" meta={<span className="text-amber-800 dark:text-amber-400">{count}</span>}>
      <div className="space-y-2">
        {pending.map(offer=><div key={offer.id} className="min-w-0 space-y-1.5">
          {offers.length>1&&<p className="px-1 text-xs font-black [overflow-wrap:anywhere]">{offer.name}</p>}
          {offer.groups.map(group=><div key={group.id} className="min-w-0 rounded-md bg-card px-2 py-1.5 [overflow-wrap:anywhere]">
            <p className="text-xs font-bold">{group.name}</p>
            <ul className="mt-1 flex flex-wrap gap-1">
              {group.items.map(({conceptId,label})=><li key={conceptId} className="max-w-full rounded-md bg-amber-500/10 px-1.5 py-0.5 text-xs text-amber-900 dark:text-amber-300">{label}</li>)}
            </ul>
          </div>)}
        </div>)}
      </div>
    </Fold>
  </section>;
}
