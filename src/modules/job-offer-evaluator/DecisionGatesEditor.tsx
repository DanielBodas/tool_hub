"use client";
import {useId,useState} from "react";
import {CheckCircle2} from "lucide-react";
import {Editor,compactButton,primaryButton} from "./OfferLayout";
import {conceptUnitText,inputStyle} from "./ScoringFields";
import {FIXED_GATE,TRIP_GATE,TEAM_GATE,gateIsBoolean,gateNumberLimits,gateUsesScore,markedGateIds,type ConceptGate,type DecisionGates} from "./decisionGates";
import type {Concept} from "./types";

const fixedFields=[
  {id:"minFixedAnnual",label:"Fijo bruto mínimo",unit:"€/año",owner:FIXED_GATE},
  {id:"maxCommuteMinutesOneWay",label:"Tiempo máximo de ida",unit:"min",owner:TRIP_GATE},
  {id:"maxCommuteHoursPerWeek",label:"Tiempo máximo semanal",unit:"h/sem.",owner:TRIP_GATE},
] as const;
const display=(n:number|undefined)=>n===undefined?"":String(n).replace(".",",");
const parse=(value:string)=>/^[-+]?\d+(?:[.,]\d{0,2})?$/.test(value.trim())?Number(value.trim().replace(",",".")):NaN;

export function DecisionGatesEditor({gates,concepts,onSave,onClose}:{
  gates:DecisionGates;concepts:Concept[];onSave:(rules:DecisionGates)=>void;onClose:()=>void;
}){
  const formId=useId();
  const ids=new Set(markedGateIds(gates));
  const selected=concepts.filter(c=>ids.has(c.id));
  const [values,setValues]=useState<Record<string,string>>(()=>Object.fromEntries([
    ...fixedFields.map(({id})=>[id,display(gates[id])]),
    ...selected.map(({id})=>[id,display(gates.conceptRules?.[id]?.value)]),
  ]));
  const [operators,setOperators]=useState<Record<string,ConceptGate["op"]>>(()=>Object.fromEntries(selected.map(c=>[c.id,gates.conceptRules?.[c.id]?.op??(!gateUsesScore(c)&&!c.isPositive?"max":"min")])));
  const [invalid,setInvalid]=useState<string|null>(null);
  const numberOf=(id:string)=>values[id]?.trim()?parse(values[id]):undefined;
  const submit=()=>{
    const result:DecisionGates={conceptRules:Object.fromEntries(selected.map(c=>[c.id,null]))};
    const bad=(id:string)=>{setInvalid(id);document.getElementById(formId+"-"+id)?.focus();};
    for(const {id,owner} of fixedFields){
      if(!ids.has(owner))continue;
      const n=numberOf(id);
      if(n===undefined)continue;
      if(!Number.isFinite(n)||n<0||n>gateNumberLimits[id])return bad(id);
      result[id]=n;
    }
    for(const c of selected){
      if(c.id===TEAM_GATE){result.requireDirectReports=true;continue;}
      if(c.id===FIXED_GATE||c.id===TRIP_GATE)continue;
      const n=numberOf(c.id);
      if(n===undefined)continue;
      if(!Number.isFinite(n)||Math.abs(n)>1e12||(gateUsesScore(c)&&(n<0||n>10))||(gateIsBoolean(c)&&n!==0&&n!==1))return bad(c.id);
      result.conceptRules![c.id]={op:operators[c.id]??"min",value:n};
    }
    onSave(result);
  };
  const setValue=(id:string,value:string)=>{
    setValues(prev=>({...prev,[id]:value}));if(invalid===id)setInvalid(null);
  };
  const numberField=(id:string,label:string,unit:string)=><label key={id} className="grid min-w-0 gap-1 text-xs font-semibold">
    <span className="min-w-0 break-words">{label}</span>
    <span className="flex min-w-0 items-center gap-2 rounded-xl border border-border bg-background px-2.5 focus-within:ring-2 focus-within:ring-primary">
      <input id={formId+"-"+id} aria-label={label} aria-invalid={invalid===id||undefined} type="text" inputMode="decimal" autoComplete="off"
        value={values[id]??""} placeholder="Sin límite" className="block w-full min-w-0 flex-1 bg-transparent px-0 font-bold tabular-nums outline-none placeholder:text-xs"
        onChange={event=>setValue(id,event.target.value)}/>
      {unit&&<span className="max-w-[45%] shrink-0 break-words text-right text-[11px] text-muted-foreground" aria-hidden="true">{unit}</span>}
    </span>
  </label>;
  return <Editor title="Imprescindibles" onClose={onClose} footer={<>
    <button type="button" className={compactButton+" min-w-0 flex-1 basis-0 sm:flex-none"} onClick={onClose}>Cancelar</button>
    <button type="submit" form={formId} aria-label="Guardar imprescindibles" className={primaryButton+" min-w-0 flex-1 basis-0 sm:flex-none"}>Guardar</button>
  </>}>
    <p className="flex items-start gap-2 rounded-xl border border-primary/20 bg-primary/5 p-2.5 text-xs">
      <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-primary" aria-hidden="true"/>
      <span><strong>No cambian la nota.</strong> Son límites para las ofertas nuevas. Para añadir otro, marca el concepto en Configuración.</span>
    </p>
    <form id={formId} className="space-y-2" onSubmit={event=>{event.preventDefault();submit();}}>
    {selected.length===0&&<p className="text-sm text-muted-foreground">No hay conceptos marcados como imprescindibles.</p>}
    {selected.map(concept=>{
      const id=concept.id;
      const limits=fixedFields.filter(field=>field.owner===id);
      return <section key={id} aria-label={concept.name} className="space-y-2 rounded-xl border border-border bg-muted/35 px-2.5 py-2">
        <h3 className="break-words text-sm font-bold">{concept.name}</h3>
        {limits.length?<div className={`grid gap-2 ${limits.length>1?"min-[380px]:grid-cols-2":""}`}>{limits.map(({id,label,unit})=>numberField(id,label,unit))}</div>:
          id===TEAM_GATE?<p className="text-xs text-muted-foreground">Debe tener personas a cargo directo. La gestión transversal no lo cumple.</p>:
          gateIsBoolean(concept)?<label className="block space-y-1 text-xs font-semibold">Respuesta requerida
            <select className={inputStyle} value={values[id]??""} onChange={e=>setValue(id,e.target.value)}><option value="">Por definir</option><option value="1">Sí</option><option value="0">No</option></select>
          </label>:<>
            <fieldset className="flex flex-wrap gap-3 text-xs">
              <legend className="sr-only">Tipo de límite</legend>
              {(["min","max"] as const).map(op=><label key={op} className="flex min-h-9 items-center gap-1">
                <input type="radio" name={formId+id} checked={operators[id]===op} onChange={()=>setOperators(prev=>({...prev,[id]:op}))} className="accent-primary"/>{op==="min"?"Mínimo":"Máximo"}
              </label>)}
            </fieldset>
            {numberField(id,gateUsesScore(concept)?"Nota requerida":"Valor requerido",gateUsesScore(concept)?"/ 10":conceptUnitText(concept)??"")}
          </>}
      </section>;
    })}
    {invalid&&<p role="alert" className="text-xs font-bold text-rose-700 dark:text-rose-400">Revisa el límite indicado. Escribe el número sin separadores de miles.</p>}
    </form>
  </Editor>;
}
