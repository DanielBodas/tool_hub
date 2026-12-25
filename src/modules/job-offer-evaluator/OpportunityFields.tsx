"use client";
import {useState} from "react";
import type {ApplicationEvent,JobOffer,OfferStatus} from "./types";
import {activityDraft,applicationStages,applicationStageLabel,currentApplicationStatus,draftStatus,formatSalaryRange,MAX_SALARY,orderedApplicationEvents,saveActivityDraft,type OpportunityDraft} from "./opportunity";
import {inputStyle} from "./ScoringFields";
import {CalendarDays,Check,Plus,Pencil,Trash2,Wallet,X} from "lucide-react";

const formatDate=(date:string)=>date.split("-").reverse().join("/");
const iconButton="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border text-muted-foreground hover:bg-muted";
const activityTone=(status:OfferStatus)=>["cancelled","rejected","withdrawn","discarded"].includes(status)?"bg-rose-500/15 text-rose-700 dark:text-rose-400":
  ["accepted","hr_offer","received","negotiating"].includes(status)?"bg-emerald-500/15 text-emerald-700 dark:text-emerald-400":"bg-primary/10 text-primary";

export function ActivityMarker({status}:{status:OfferStatus}){
  return <span className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full ${activityTone(status)}`}><CalendarDays size={13} aria-hidden="true"/></span>;
}
export function ActivityTimeline({history,onEdit,onDelete}:{history:ApplicationEvent[];onEdit?:(index:number)=>void;onDelete?:(index:number)=>void}){
  if(!history.length)return <p className="rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground">Aún no hay actividad registrada.</p>;
  return <ol className="relative space-y-0.5 before:absolute before:left-[13px] before:top-4 before:bottom-4 before:w-px before:bg-border">
    {orderedApplicationEvents(history).map(({event,index})=><li key={index} className="relative flex items-start gap-2 py-1.5">
      <ActivityMarker status={event.status}/>
      <div className="min-w-0 flex-1 space-y-0.5 rounded-lg border border-border/70 bg-card px-2.5 py-2">
        <div className="flex items-start gap-1">
          <div className="min-w-0 flex-1">
            <strong className="block break-words text-xs font-bold">{applicationStageLabel(event.status)}</strong>
            <time className="text-[11px] tabular-nums text-muted-foreground" dateTime={event.date}>{formatDate(event.date)}</time>
          </div>
          {(onEdit||onDelete)&&<div className="flex shrink-0 items-center gap-1">
            {onEdit&&<button type="button" className={iconButton} aria-label={`Editar actividad ${applicationStageLabel(event.status)} (${formatDate(event.date)})`} onClick={()=>onEdit(index)}><Pencil size={14}/></button>}
            {onDelete&&<button type="button" className={iconButton} aria-label={`Eliminar actividad ${applicationStageLabel(event.status)} (${formatDate(event.date)})`} onClick={()=>onDelete(index)}><Trash2 size={14}/></button>}
          </div>}
        </div>
        {event.note&&<p className="whitespace-pre-wrap break-words text-xs text-muted-foreground">{event.note}</p>}
      </div>
    </li>)}
  </ol>;
}

export function OpportunityFields({draft,onChange,isCurrent,referenceSalary,onEvaluation}:{
  draft:OpportunityDraft;onChange:(patch:Partial<OpportunityDraft>)=>void;isCurrent:boolean;referenceSalary:number|null;onEvaluation:()=>void;
}){
  const [activityError,setActivityError]=useState("");
  if(isCurrent)return <div className="rounded-xl border border-border bg-muted/40 p-3 text-sm text-muted-foreground">Este es tu puesto actual. Las candidaturas y sus rangos de negociación se registran en las demás ofertas.</div>;
  const salaryFields=(min:"advertisedMin"|"targetMin",max:"advertisedMax"|"targetMax",label:string)=><div className="grid grid-cols-2 gap-2">
    {([{key:min,name:"Mínimo"},{key:max,name:"Máximo"}] as const).map(({key,name})=><label key={key} className="min-w-0 space-y-1 text-xs font-semibold">{name}
      <input aria-label={`${label}: ${name.toLowerCase()}`} type="number" inputMode="decimal" min={0} max={MAX_SALARY} step="any" placeholder="€ / año" value={draft[key]} onChange={e=>onChange({[key]:e.target.value})} className={inputStyle}/>
    </label>)}
  </div>;
  const changeEntry=(patch:Partial<NonNullable<OpportunityDraft["entry"]>>)=>{if(draft.entry){setActivityError("");onChange({entry:{...draft.entry,...patch}});}};
  const saveEntry=()=>{const saved=saveActivityDraft(draft);if(saved.error!==undefined){setActivityError(saved.error);return;}setActivityError("");onChange(saved.draft);};
  return <div className="space-y-2.5">
    <section aria-label="Actividad de candidatura" className="space-y-2 rounded-xl border border-border bg-card p-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex min-w-0 items-center gap-2 font-black"><CalendarDays size={16} className="shrink-0 text-primary" aria-hidden="true"/> Actividad</h3>
        {!draft.entry&&<button type="button" onClick={()=>{setActivityError("");onChange({entry:activityDraft()});}} className="flex min-h-10 shrink-0 items-center gap-1 rounded-lg bg-primary px-2.5 text-xs font-bold text-primary-foreground"><Plus size={15}/> Añadir actividad</button>}
      </div>
      <p className="text-[11px] font-semibold text-muted-foreground">{applicationStageLabel(draftStatus(draft))} · {draft.history.length} {draft.history.length===1?"registro":"registros"}</p>
      {draft.entry&&<div className="space-y-2 rounded-xl border border-primary/25 bg-primary/5 p-2.5">
        <div className="flex items-center justify-between gap-2"><strong className="text-xs">{draft.entry.index===undefined?"Nueva actividad":"Editar actividad"}</strong><button type="button" aria-label="Cancelar actividad" className={iconButton} onClick={()=>{setActivityError("");onChange({entry:undefined});}}><X size={15}/></button></div>
        {activityError&&<p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-400">{activityError}</p>}
        <label className="block space-y-1 text-xs font-bold">Tipo
          <select aria-label="Tipo de actividad" className={inputStyle} value={draft.entry.status} onChange={e=>changeEntry({status:e.target.value as OfferStatus|""})}>
            <option value="">Selecciona una actividad</option>
            {applicationStages.filter(s=>s.id!=="saved"||draft.entry?.status==="saved").map(s=><option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </label>
        <label className="block space-y-1 text-xs font-bold">Fecha
          <input aria-label="Fecha de actividad" type="date" className={inputStyle} value={draft.entry.date} onChange={e=>changeEntry({date:e.target.value})}/>
        </label>
        <label className="block space-y-1 text-xs font-bold">Comentario <span className="font-normal text-muted-foreground">· opcional</span>
          <textarea aria-label="Comentario de actividad" className={inputStyle} maxLength={2000} rows={2} placeholder="Persona, resultado, próximos pasos…" value={draft.entry.note} onChange={e=>changeEntry({note:e.target.value})}/>
        </label>
        <button type="button" onClick={saveEntry} className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-primary text-xs font-bold text-primary-foreground"><Check size={15}/> {draft.entry.index===undefined?"Añadir al historial":"Actualizar actividad"}</button>
      </div>}
      <ActivityTimeline history={draft.history} onEdit={draft.entry?undefined:index=>{setActivityError("");onChange({entry:activityDraft(draft.history[index],index)});}} onDelete={draft.entry?undefined:index=>{onChange({history:draft.history.filter((_,i)=>i!==index)});}}/>
    </section>
    <section aria-label="Rangos salariales" className="space-y-3 rounded-xl border border-border bg-card p-3">
      <div className="flex items-center justify-between gap-2"><h3 className="flex items-center gap-2 font-black"><Wallet size={16} className="text-primary" aria-hidden="true"/> Salario fijo</h3><span className="text-[11px] text-muted-foreground">Bruto anual</span></div>
      {referenceSalary!==null&&<div className="rounded-md bg-primary/8 px-2 py-1.5 text-xs font-semibold text-primary">Puesto actual: {formatSalaryRange({min:referenceSalary,max:referenceSalary})}</div>}
      <div className="space-y-1.5"><p className="text-xs font-bold">Rango anunciado por la empresa</p>{salaryFields("advertisedMin","advertisedMax","Rango anunciado")}</div>
      <div className="space-y-1.5 border-t border-border pt-2"><p className="text-xs font-bold">Mi rango para plantearme cambiar</p>{salaryFields("targetMin","targetMax","Mi rango objetivo")}</div>
      <button type="button" onClick={onEvaluation} className="min-h-9 text-left text-xs font-bold text-primary">¿Tienes un fijo confirmado? Regístralo en Evaluación.</button>
    </section>
  </div>;
}
export function ApplicationHistory({offer,onEdit}:{offer:JobOffer;onEdit?:()=>void}){
  const events=offer.application?.history??[];
  return <section aria-label="Historial de candidatura" className="space-y-2 rounded-xl border border-border bg-card p-3">
    <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-sm font-black">Historial de candidatura</h3><p className="text-[11px] text-muted-foreground">{events.length} {events.length===1?"registro":"registros"} · {applicationStageLabel(currentApplicationStatus(offer))}</p></div>
      {onEdit&&<button type="button" className="flex min-h-10 items-center gap-1 rounded-lg bg-primary/10 px-2.5 text-xs font-bold text-primary" onClick={onEdit}><Plus size={15}/> Añadir actividad</button>}</div>
    <ActivityTimeline history={events}/>
  </section>;
}
