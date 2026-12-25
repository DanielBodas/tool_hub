"use client";
import type {JobOffer,OfferStatus} from "./types";
import {applicationStages,applicationStageLabel,formatSalaryRange,localDate,MAX_SALARY,type OpportunityDraft} from "./opportunity";
import {inputStyle} from "./ScoringFields";
import {Fold} from "./OfferLayout";
import {CalendarDays,Link2,Wallet} from "lucide-react";

export function OpportunityFields({draft,onChange,isCurrent,referenceSalary,onEvaluation}:{
  draft:OpportunityDraft;onChange:(patch:Partial<OpportunityDraft>)=>void;isCurrent:boolean;referenceSalary:number|null;onEvaluation:()=>void;
}){
  if(isCurrent)return <div className="rounded-xl border border-border bg-muted/40 p-3 text-sm text-muted-foreground">Este es tu puesto actual. Las candidaturas y sus rangos de negociación se registran en las demás ofertas.</div>;
  const salaryFields=(min:"advertisedMin"|"targetMin",max:"advertisedMax"|"targetMax",label:string)=><div className="grid grid-cols-2 gap-2">
    {([{key:min,name:"Mínimo"},{key:max,name:"Máximo"}] as const).map(({key,name})=><label key={key} className="min-w-0 space-y-1 text-xs font-semibold">{name}
      <input aria-label={`${label}: ${name.toLowerCase()}`} type="number" inputMode="decimal" min={0} max={MAX_SALARY} step="any" placeholder="€ / año" value={draft[key]} onChange={e=>onChange({[key]:e.target.value})} className={inputStyle}/>
    </label>)}
  </div>;
  return <div className="space-y-2.5">
    <section aria-label="Estado de la candidatura" className="space-y-2 rounded-xl border border-border bg-card p-3">
      <h3 className="flex items-center gap-2 font-black"><CalendarDays size={16} className="text-primary" aria-hidden="true"/> Estado del proceso</h3>
      <label className="block space-y-1 text-xs font-bold">Fase
        <select aria-label="Estado de candidatura" className={inputStyle} value={draft.status} onChange={e=>onChange({status:e.target.value as OfferStatus,date:localDate()})}>
          {applicationStages.map(s=><option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
      </label>
      <label className="block space-y-1 text-xs font-bold">Fecha del hito
        <input aria-label="Fecha del hito" type="date" className={inputStyle} value={draft.date} onChange={e=>onChange({date:e.target.value})}/>
      </label>
      <label className="block space-y-1 text-xs font-bold">Nota del hito <span className="font-normal text-muted-foreground">· opcional</span>
        <textarea aria-label="Nota del hito" className={inputStyle} maxLength={2000} rows={2} placeholder="Persona, tipo de entrevista, motivo de cierre…" value={draft.eventNote} onChange={e=>onChange({eventNote:e.target.value})}/>
      </label>
    </section>
    <section aria-label="Rangos salariales" className="space-y-3 rounded-xl border border-border bg-card p-3">
      <div className="flex items-center justify-between gap-2"><h3 className="flex items-center gap-2 font-black"><Wallet size={16} className="text-primary" aria-hidden="true"/> Salario fijo</h3><span className="text-[11px] text-muted-foreground">Bruto anual</span></div>
      {referenceSalary!==null&&<div className="rounded-md bg-primary/8 px-2 py-1.5 text-xs font-semibold text-primary">Puesto actual: {formatSalaryRange({min:referenceSalary,max:referenceSalary})}</div>}
      <div className="space-y-1.5"><p className="text-xs font-bold">Rango anunciado por la empresa</p>{salaryFields("advertisedMin","advertisedMax","Rango anunciado")}</div>
      <div className="space-y-1.5 border-t border-border pt-2"><p className="text-xs font-bold">Mi rango para plantearme cambiar</p>{salaryFields("targetMin","targetMax","Mi rango objetivo")}</div>
      <button type="button" onClick={onEvaluation} className="min-h-9 text-left text-xs font-bold text-primary">¿Tienes un fijo confirmado? Regístralo en Evaluación.</button>
    </section>
    <Fold label="Anuncio y condiciones" icon={Link2} meta={draft.description||draft.sourceUrl?"Añadido":"Opcional"}>
      <div className="space-y-2">
        <label className="block space-y-1 text-xs font-bold">Enlace al anuncio<input aria-label="Enlace al anuncio" type="url" maxLength={2000} value={draft.sourceUrl} onChange={e=>onChange({sourceUrl:e.target.value})} placeholder="https://…" className={inputStyle}/></label>
        <label className="block space-y-1 text-xs font-bold">Descripción y condiciones de la oferta<textarea aria-label="Descripción y condiciones de la oferta" rows={6} maxLength={20000} value={draft.description} onChange={e=>onChange({description:e.target.value})} placeholder="Pega el anuncio o anota funciones, requisitos, horario, teletrabajo, beneficios…" className={inputStyle}/></label>
        <p className="text-xs text-muted-foreground">Traslada los datos conocidos a Evaluación para que cuenten en la puntuación.</p>
      </div>
    </Fold>
  </div>;
}
export function ApplicationHistory({offer}:{offer:JobOffer}){
  const events=offer.application?.history??[];
  return <Fold label="Historial de candidatura" meta={events.length?String(events.length):"Sin hitos"} icon={CalendarDays}>
    {!events.length?<p className="text-xs text-muted-foreground">Los cambios de estado que guardes aparecerán aquí.</p>:
      <ol className="space-y-2">{[...events].reverse().map((event,i)=><li key={i} className="border-l-2 border-primary/30 pl-2.5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-2"><strong className="text-xs">{applicationStageLabel(event.status)}</strong><time className="text-[11px] text-muted-foreground" dateTime={event.date}>{event.date.split("-").reverse().join("/")}</time></div>
        {event.note&&<p className="whitespace-pre-wrap break-words text-xs text-muted-foreground">{event.note}</p>}
      </li>)}</ol>}
  </Fold>;
}
