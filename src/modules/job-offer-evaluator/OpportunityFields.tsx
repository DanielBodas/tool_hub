"use client";
import {useState} from "react";
import type {ApplicationEvent,JobOffer,OfferStatus} from "./types";
import {activityDraft,applicationStages,applicationStageLabel,currentApplicationStatus,draftStatus,orderedApplicationEvents,saveActivityDraft,isClosedApplication,isClosedStatus,closingActivityDraft,closureReasons,type ActivityDraft,type OpportunityDraft} from "./opportunity";
import {DetailSelect} from "./DetailSelect";
import {inputStyle} from "./ScoringFields";
import {CalendarDays,Check,Plus,Pencil,Trash2,X,SquareCheck} from "lucide-react";

const formatDate=(date:string)=>date.split("-").reverse().join("/");
const iconButton="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border text-muted-foreground hover:bg-muted";
const activityTone=(status:OfferStatus)=>["cancelled","rejected","withdrawn","discarded"].includes(status)?"bg-rose-500/15 text-rose-700 dark:text-rose-400":
  ["accepted","hr_offer","received","negotiating"].includes(status)?"bg-emerald-500/15 text-emerald-700 dark:text-emerald-400":"bg-primary/10 text-primary";

export function ActivityMarker({status}:{status:OfferStatus}){
  return <span className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full ${activityTone(status)}`}><CalendarDays size={13} aria-hidden="true"/></span>;
}
export function ActivityTimeline({history,onEdit,onDelete,compact=false}:{history:ApplicationEvent[];onEdit?:(index:number)=>void;onDelete?:(index:number)=>void;compact?:boolean}){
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
        {event.note&&(compact&&event.note.length>140?<details className="text-xs text-muted-foreground"><summary className="cursor-pointer break-words">{event.note.slice(0,120)}… <span className="font-bold text-primary">Ver comentario</span></summary><p className="mt-1 whitespace-pre-wrap break-words">{event.note}</p></details>:<p className="whitespace-pre-wrap break-words text-xs text-muted-foreground">{event.note}</p>)}
      </div>
    </li>)}
  </ol>;
}

function ClosureForm({entry,stage,lastDate,error,onChange,onCancel,onConfirm,draftOnly=false}:{draftOnly?:boolean;entry:ActivityDraft;stage:OfferStatus;lastDate?:string;error:string;onChange:(patch:Partial<ActivityDraft>)=>void;onCancel:()=>void;onConfirm:()=>void}){
  return <section aria-label="Cerrar candidatura" className="space-y-2.5 rounded-xl border border-border bg-card p-3">
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0"><h3 className="flex items-center gap-1.5 text-sm font-black"><SquareCheck size={16} aria-hidden="true" className="text-primary"/> Cerrar proceso</h3><p className="mt-0.5 text-[11px] text-muted-foreground">Fase actual: {applicationStageLabel(stage)}</p></div>
      <button type="button" className={iconButton} onClick={onCancel} aria-label="Cancelar cierre"><X size={15}/></button>
    </div>
    <fieldset className="space-y-1">
      <legend className="mb-1 text-xs font-bold">Motivo del cierre</legend>
      <div className="grid grid-cols-3 gap-1">
        {closureReasons.map(({id,label})=><button type="button" key={id} aria-pressed={entry.status===id} className="flex min-h-[4.25rem] min-w-0 flex-col items-center justify-center gap-1 rounded-lg border border-border px-1 py-1.5 text-center text-xs font-bold leading-tight aria-pressed:border-primary/40 aria-pressed:bg-primary/10 aria-pressed:text-primary" onClick={()=>onChange({status:id})}>
          <span aria-hidden="true" className="grid size-5 shrink-0 place-items-center rounded-full border border-current">{entry.status===id&&<Check size={13}/>}</span><span className="min-w-0 [overflow-wrap:anywhere]">{label}</span>
        </button>)}
      </div>
    </fieldset>
    <label className="block space-y-1 text-xs font-bold">Fecha de cierre<input type="date" aria-label="Fecha de cierre" min={lastDate} value={entry.date} className={inputStyle} onChange={event=>onChange({date:event.target.value})}/></label>
    <details className="rounded-lg border border-border">
      <summary className="flex min-h-10 cursor-pointer list-none items-center gap-1.5 px-2.5 text-xs font-semibold text-muted-foreground marker:hidden [&::-webkit-details-marker]:hidden"><Plus size={14} aria-hidden="true"/>{entry.note?"Comentario añadido":"Añadir comentario"} <span className="font-normal">· opcional</span></summary>
      <label className="block px-2.5 pb-2"><span className="sr-only">Comentario de cierre</span><textarea rows={2} maxLength={2000} aria-label="Comentario de cierre" value={entry.note} className={inputStyle} onChange={event=>onChange({note:event.target.value})} placeholder="Motivo u observaciones…"/></label>
    </details>
    {error&&<p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-400">{error}</p>}
    <button type="button" disabled={!entry.status} onClick={onConfirm} className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-primary text-xs font-bold text-primary-foreground disabled:opacity-40"><Check size={15}/> {draftOnly?"Añadir cierre al historial":"Confirmar cierre"}</button>
    <p className="text-[11px] text-muted-foreground">{draftOnly?"El cierre se aplicará cuando guardes la oferta.":"Se conserva todo el historial y la oferta pasa a Cerradas."}</p>
  </section>;
}

export function OpportunityFields({draft,onChange,isCurrent}:{
  draft:OpportunityDraft;onChange:(patch:Partial<OpportunityDraft>)=>void;isCurrent:boolean;
}){
  const [activityError,setActivityError]=useState("");
  if(isCurrent)return <div className="rounded-xl border border-border bg-muted/40 p-3 text-sm text-muted-foreground">Este es tu puesto actual. El historial de selección se registra en las demás ofertas.</div>;
  const changeEntry=(patch:Partial<NonNullable<OpportunityDraft["entry"]>>)=>{if(draft.entry){setActivityError("");onChange({entry:{...draft.entry,...patch}});}};
  const saveEntry=()=>{const saved=saveActivityDraft(draft);if(saved.error!==undefined){setActivityError(saved.error);return;}setActivityError("");onChange(saved.draft);};
  if(draft.entry?.closing)return <ClosureForm draftOnly entry={draft.entry} stage={draftStatus(draft)} lastDate={orderedApplicationEvents(draft.history)[0]?.event.date} error={activityError} onChange={changeEntry} onCancel={()=>{setActivityError("");onChange({entry:undefined});}} onConfirm={saveEntry}/>;
  return <div className="space-y-2.5">
    <section aria-label="Actividad de candidatura" className="space-y-2 rounded-xl border border-border bg-card p-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex min-w-0 items-center gap-2 font-black"><CalendarDays size={16} className="shrink-0 text-primary" aria-hidden="true"/> Actividad</h3>
        {!draft.entry&&<button type="button" onClick={()=>{setActivityError("");onChange({entry:activityDraft()});}} className="flex min-h-10 shrink-0 items-center gap-1 rounded-lg bg-primary px-2.5 text-xs font-bold text-primary-foreground"><Plus size={15}/> Añadir actividad</button>}
      </div>
      <p className="text-[11px] font-semibold text-muted-foreground">{applicationStageLabel(draftStatus(draft))} · {draft.history.length} {draft.history.length===1?"registro":"registros"}</p>
      {!draft.entry&&!isClosedStatus(draftStatus(draft))&&<button type="button" className="flex min-h-10 items-center gap-1.5 rounded-lg border border-border px-2.5 text-xs font-bold text-muted-foreground hover:bg-muted" onClick={()=>{setActivityError("");onChange({entry:closingActivityDraft()});}}><SquareCheck size={15} aria-hidden="true"/> Cerrar proceso</button>}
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
  </div>;
}
export function ApplicationHistory({offer,onEdit,onCloseProcess}:{offer:JobOffer;onEdit?:()=>void;onCloseProcess?:(entry:ActivityDraft)=>string|undefined}){
  const events=offer.application?.history??[];
  const [selection,setSelection]=useState("");
  const [closing,setClosing]=useState<ActivityDraft|null>(null);
  const [closureError,setClosureError]=useState("");
  const ordered=orderedApplicationEvents(events);
  const selected=ordered.find(({index})=>String(index)===selection);
  const choice=selected?String(selected.index):selection==="all"?"all":"";
  // Timeline retains chronological ordering and every event, including out-of-order entries.
  const shown=(selected?[selected]:choice==="all"?ordered:ordered.slice(0,3)).slice().reverse().map(({event})=>event);
  if(closing&&onCloseProcess)return <ClosureForm entry={closing} stage={currentApplicationStatus(offer)} lastDate={ordered[0]?.event.date} error={closureError} onChange={patch=>{setClosureError("");setClosing(entry=>entry?{...entry,...patch}:null);}} onCancel={()=>{setClosureError("");setClosing(null);}} onConfirm={()=>{const error=onCloseProcess(closing);if(error)setClosureError(error);else setClosing(null);}}/>;
  return <section aria-label="Historial de candidatura" className="space-y-2 rounded-xl border border-border bg-card p-3">
    <div className="space-y-1.5"><div><h3 className="text-sm font-black">Historial de candidatura</h3><p className="text-[11px] text-muted-foreground">{events.length} {events.length===1?"registro":"registros"} · {applicationStageLabel(currentApplicationStatus(offer))}</p></div>
      {(onEdit||onCloseProcess&&!isClosedApplication(offer))&&<div className="flex gap-1.5">
        {onEdit&&<button type="button" className="flex min-h-10 flex-1 items-center justify-center gap-1 rounded-lg bg-primary/10 px-2 text-xs font-bold text-primary" onClick={onEdit}><Plus size={15} aria-hidden="true"/> Añadir actividad</button>}
        {onCloseProcess&&!isClosedApplication(offer)&&<button type="button" className="flex min-h-10 flex-1 items-center justify-center gap-1 rounded-lg border border-border px-2 text-xs font-bold text-muted-foreground hover:bg-muted" onClick={()=>{setClosureError("");setClosing(closingActivityDraft());}}><SquareCheck size={15} aria-hidden="true"/> Cerrar proceso</button>}
      </div>}</div>
    {events.length>3&&<DetailSelect label="Seleccionar actividad del historial" value={choice} onChange={setSelection} options={[
      {value:"",label:"Últimas 3 actividades"},{value:"all",label:"Todo el historial"},
      ...ordered.map(({event,index})=>({value:String(index),label:formatDate(event.date)+" · "+applicationStageLabel(event.status)}))
    ]}/>}
    <ActivityTimeline history={shown} compact/>
  </section>;
}
