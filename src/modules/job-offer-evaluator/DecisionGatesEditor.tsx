"use client";
import {useId,useState} from "react";
import {CheckCircle2,Clock3,Euro,Route,Users} from "lucide-react";
import {Editor,compactButton,primaryButton} from "./OfferLayout";
import {gateNumberLimits,type DecisionGates} from "./decisionGates";

const fields=[
  {id:"minFixedAnnual",label:"Fijo bruto mínimo",unit:"€/año",Icon:Euro,hint:"Sin bonus ni beneficios."},
  {id:"maxCommuteMinutesOneWay",label:"Tiempo máximo de ida",unit:"min",Icon:Clock3,hint:"Por cada día presencial."},
  {id:"maxCommuteHoursPerWeek",label:"Tiempo máximo semanal",unit:"h/sem.",Icon:Route,hint:"Ida y vuelta × días presenciales."},
] as const;
type FieldId=typeof fields[number]["id"];
const display=(n:number|undefined)=>n===undefined?"":String(n).replace(".",",");
function parse(value:string):number|null {
  const clean=value.trim().replace(",",".");
  return /^\d+(?:\.\d{0,2})?$/.test(clean)?Number(clean):null;
}

export function DecisionGatesEditor({gates,onSave,onClose}:{
  gates:DecisionGates;onSave:(rules:DecisionGates)=>void;onClose:()=>void;
}){
  const formId=useId();
  const [values,setValues]=useState<Record<FieldId,string>>(()=>({
    minFixedAnnual:display(gates.minFixedAnnual),
    maxCommuteMinutesOneWay:display(gates.maxCommuteMinutesOneWay),
    maxCommuteHoursPerWeek:display(gates.maxCommuteHoursPerWeek),
  }));
  const [requireReports,setRequireReports]=useState(gates.requireDirectReports===true);
  const [invalid,setInvalid]=useState<FieldId|null>(null);
  const submit=()=>{
    const result:DecisionGates={};
    for(const {id} of fields){
      if(!values[id].trim())continue;
      const number=parse(values[id]);
      if(number===null||number>gateNumberLimits[id]){
        setInvalid(id);
        document.getElementById(formId+"-"+id)?.focus();
        return;
      }
      result[id]=number;
    }
    if(requireReports)result.requireDirectReports=true;
    onSave(result);
  };
  return <Editor title="Imprescindibles" onClose={onClose} footer={<>
    <button type="button" className={compactButton+" flex-1 sm:flex-none"} onClick={onClose}>Cancelar</button>
    <button type="submit" form={formId} className={primaryButton+" flex-1 sm:flex-none"}>Guardar imprescindibles</button>
  </>}>
    <p className="flex items-start gap-2 rounded-xl border border-primary/20 bg-primary/5 p-2.5 text-xs">
      <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-primary" aria-hidden="true"/>
      <span><strong>Son filtros, no puntos.</strong> Se aplican a las ofertas, no a tu puesto actual. Deja en blanco lo que no sea imprescindible.</span>
    </p>
    <form id={formId} className="space-y-2" onSubmit={event=>{event.preventDefault();submit();}}>
      {fields.map(({id,label,unit,Icon,hint})=>{
        const inputId=formId+"-"+id,invalidField=invalid===id;
        return <div key={id} className="rounded-xl border border-border bg-muted/35 px-3 py-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={inputId} className="flex min-w-0 items-center gap-1.5 text-sm font-bold">
              <Icon size={16} className="shrink-0 text-primary" aria-hidden="true"/>{label}
            </label>
            <div className="flex shrink-0 items-center gap-1.5">
              <input id={inputId} type="text" inputMode="decimal" autoComplete="off" value={values[id]}
                aria-describedby={inputId+(invalidField?"-error":"-hint")} aria-invalid={invalidField||undefined}
                placeholder="Sin límite" className="w-[6.25rem] rounded-lg border border-border bg-background px-2 text-right font-bold tabular-nums text-foreground placeholder:text-xs focus-visible:outline-2 focus-visible:outline-primary"
                onChange={event=>{setValues(prev=>({...prev,[id]:event.target.value}));if(invalidField)setInvalid(null);}}/>
              <span className="text-[11px] font-semibold text-muted-foreground" aria-hidden="true">{unit}</span>
            </div>
          </div>
          <p id={inputId+"-hint"} className="mt-1 text-xs text-muted-foreground">{hint}</p>
          {invalidField&&<p id={inputId+"-error"} role="alert" className="mt-1 text-xs font-medium text-rose-700 dark:text-rose-400">
            {id==="minFixedAnnual"?"Indica un importe válido, sin separadores de miles.":`Indica un valor entre 0 y ${gateNumberLimits[id]}.`}
          </p>}
        </div>;
      })}
      <label className="flex min-h-14 cursor-pointer items-center justify-between gap-2 rounded-xl border border-border bg-muted/35 px-3 py-2">
        <span className="min-w-0 space-y-0.5">
          <span className="flex items-center gap-1.5 text-sm font-bold"><Users size={16} className="shrink-0 text-primary" aria-hidden="true"/>Exigir equipo directo</span>
          <span className="block text-xs text-muted-foreground">Personas a cargo, no solo coordinación.</span>
        </span>
        <input type="checkbox" className="size-5 shrink-0 accent-primary" checked={requireReports} onChange={e=>setRequireReports(e.target.checked)}/>
      </label>
    </form>
  </Editor>;
}
