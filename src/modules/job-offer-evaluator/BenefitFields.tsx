"use client";
import {useId} from "react";
import {compactButton} from "./OfferLayout";
import {inputStyle} from "./ScoringFields";
import {benefitNumbers,equityBenefit,equityFields,mealBenefit,mealFields,mealTypes} from "./offerBenefits";
import type {Concept,JobOffer} from "./types";

type Props={values:JobOffer["values"];onChange:(key:string,value:number|undefined)=>void};
const euros=new Intl.NumberFormat("es-ES",{style:"currency",currency:"EUR",maximumFractionDigits:2});

function BenefitNumber({field,values,onChange}:Props&{field:keyof typeof benefitNumbers}){
  const {label,max}=benefitNumbers[field];
  const value=values[field];
  return <label className="block min-w-0 space-y-1 text-xs font-semibold">
    <span>{label}</span>
    <input aria-label={label} type="number" inputMode="decimal" min={0} max={max}
      step="any" className={inputStyle} value={typeof value==="number"?value:""}
      onChange={e=>onChange(field,e.target.value===""?undefined:e.target.valueAsNumber)}/>
  </label>;
}

export function MealFields({values,onChange,concept,annualWorkDays,annualWorkHours,workHoursPerDay,mealSaving,onCalendar}:Props&{
  concept?:Concept;annualWorkDays?:number;annualWorkHours?:number;workHoursPerDay?:number;mealSaving:number;onCalendar:()=>void;
}){
  const id=useId();
  const meal=mealBenefit({values,annualWorkDays,annualWorkHours,workHoursPerDay},concept,mealSaving);
  return <div className="space-y-2">
    <label htmlFor={id} className="block text-xs font-semibold">Tipo de ayuda de comida</label>
    <select id={id} className={inputStyle} value={meal.kind??""}
      onChange={e=>onChange(mealFields.kind,e.target.value===""?undefined:Number(e.target.value))}>
      <option value="">{meal.kind===null&&meal.annual!==null?"Importe anterior (tipo sin indicar)":"Por confirmar"}</option>
      {mealTypes.map((name,i)=><option key={name} value={i}>{name}</option>)}
    </select>
    {meal.kind===1&&<>
      {meal.days===null?<button type="button" className={compactButton} onClick={onCalendar}>Añadir días trabajados</button>:
        <p className="text-xs text-muted-foreground">{meal.estimatedDays?"≈ ":""}{meal.days} días trabajados × {euros.format(meal.saving)} por comida</p>}
    </>}
    {meal.kind===2&&<>
      <BenefitNumber field={mealFields.face} values={values} onChange={onChange}/>
      <BenefitNumber field={mealFields.used} values={values} onChange={onChange}/>
      {meal.face!==null&&values[mealFields.used]!==meal.face&&<button type="button" className={compactButton}
        onClick={()=>onChange(mealFields.used,meal.face??undefined)}>Aprovecharía todo</button>}
    </>}
    {meal.annual!==null&&meal.kind!==0&&<p className="rounded-lg bg-primary/5 px-2 py-1.5 text-xs">Valor anual para ti: <strong>{meal.kind===1&&meal.estimatedDays?"≈ ":""}{euros.format(meal.annual)}</strong></p>}
  </div>;
}

export function EquityFields({values,onChange}:Props){
  const id=useId();
  const equity=equityBenefit(values);
  return <div className="space-y-2">
    <label htmlFor={id} className="block text-xs font-semibold">Plan de compra de acciones</label>
    <select id={id} className={inputStyle} value={equity.kind==="available"?"1":equity.kind==="none"?"0":""}
      onChange={e=>onChange(equityFields.kind,e.target.value===""?undefined:Number(e.target.value))}>
      <option value="">Por confirmar</option><option value="0">No hay plan</option><option value="1">Disponible para empleados</option>
    </select>
    {equity.kind==="available"&&<>
      <BenefitNumber field={equityFields.investment} values={values} onChange={onChange}/>
      <BenefitNumber field={equityFields.value} values={values} onChange={onChange}/>
      <p className="text-xs text-muted-foreground">Solo el descuento o las acciones extra que da la empresa. No cuentes tu inversión ni posibles subidas de la acción.</p>
    </>}
  </div>;
}
