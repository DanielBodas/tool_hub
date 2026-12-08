"use client";
import {DEFAULT_HOURS_PER_DAY,type workCalendar} from "./workCalendar";
import {Building2,House,CalendarDays} from "lucide-react";
import {inputStyle} from "./ScoringFields";
import {pointsText} from "./PointsBreakdown";
import type {WorkModality} from "./types";

export function WorkPatternFields({modality,remote,known=true,onModality,onRemote,onUnknown}:{
  modality:WorkModality;remote:number;known?:boolean;onModality:(mode:WorkModality)=>void;onRemote:(days:number)=>void;onUnknown:()=>void;
}){
  return <div className="space-y-3">
    <fieldset>
      <legend className="mb-2 text-sm font-bold">Modalidad de trabajo</legend>
      <div className="grid grid-cols-3 gap-1.5">
        {([{key:"presencial",title:"Presencial",Icon:Building2},{key:"hibrido",title:"Híbrido",Icon:CalendarDays},{key:"remoto",title:"Remoto",Icon:House}] as const).map(({key,title,Icon})=><label key={key}
          className="flex min-h-14 min-w-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-border bg-background px-1 py-1.5 text-center text-xs font-bold has-checked:border-primary/40 has-checked:bg-primary/10 has-checked:text-primary has-focus-visible:ring-2 has-focus-visible:ring-primary">
          <input type="radio" name="work-pattern" className="sr-only" checked={known&&modality===key} onChange={()=>onModality(key)}/>
          <Icon aria-hidden="true" size={16}/>{title}
        </label>)}
      </div>
    </fieldset>
    {known&&modality==="hibrido"&&<fieldset>
      <legend className="mb-1.5 text-sm font-bold">Días de teletrabajo por semana</legend>
      <div className="grid grid-cols-4 gap-1.5">
        {[1,2,3,4].map(n=><label key={n} className="flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-border bg-background font-bold has-checked:border-primary/40 has-checked:bg-primary/10 has-checked:text-primary has-focus-visible:ring-2 has-focus-visible:ring-primary">
          <input className="sr-only" type="radio" name="remote-days" aria-label={`${n} ${n===1?"día":"días"} de teletrabajo`} checked={remote===n} onChange={()=>onRemote(n)}/>{n}
        </label>)}
      </div>
    </fieldset>}
    {remote<0?<p className="text-xs text-muted-foreground">{known?"Días de teletrabajo por confirmar.":"Modalidad por confirmar."}</p>:<div className="rounded-xl border border-primary/20 bg-primary/5 px-2.5 py-2">
      <div className="mb-1.5 flex flex-wrap justify-between gap-1 text-xs font-bold">
        <span className="text-primary">{pointsText(remote)} en remoto</span><span>{pointsText(5-remote)} en oficina</span>
      </div>
      <div className="relative h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
        <div className="h-full bg-primary" style={{width:`${(remote/5)*100}%`}} />
      </div>
    </div>}
    {known&&<button type="button" className="min-h-11 rounded-lg px-2 text-xs font-bold text-muted-foreground underline-offset-2 hover:underline" onClick={onUnknown}>Dejar modalidad sin confirmar</button>}
  </div>;
}

export function WorkCalendarFields({hours,days,dailyHours,calendar,onHours,onDays,onDailyHours}:{
  hours:string;days:string;dailyHours:string;calendar:ReturnType<typeof workCalendar>;
  onHours:(value:string)=>void;onDays:(value:string)=>void;onDailyHours:(value:string)=>void;
}){
  return <div className="space-y-2">
    <p className="text-xs text-muted-foreground">Con uno de los dos datos basta. Si sabes los dos, escribe ambos y se respetarán.</p>
    <div className="grid grid-cols-2 gap-2">
      <label className="min-w-0 space-y-1 text-xs font-bold">Horas al año
        <input aria-label="Horas de trabajo al año" type="number" min={1} max={8760} step="any" placeholder={calendar.estimatedHours?`≈ ${pointsText(calendar.hours)}`:"Opcional"} className={inputStyle} value={hours} onChange={e=>onHours(e.target.value)}/>
      </label>
      <label className="min-w-0 space-y-1 text-xs font-bold">Días al año
        <input aria-label="Días trabajados al año" type="number" min={1} max={366} placeholder={calendar.estimatedDays?`≈ ${pointsText(calendar.days)}`:"Opcional"} className={inputStyle} value={days} onChange={e=>onDays(e.target.value)}/>
      </label>
    </div>
    {(calendar.estimatedDays||calendar.estimatedHours)&&<p aria-live="polite" className="rounded-lg bg-primary/5 px-2.5 py-2 text-xs">
      <strong>{calendar.estimatedHours?`≈ ${pointsText(calendar.hours)} h al año`:`≈ ${pointsText(calendar.days)} días al año`}</strong> · Estimación a {pointsText(calendar.hoursPerDay)} h/día.
    </p>}
    <label className="grid max-w-48 min-w-0 gap-1 text-xs font-bold">Horas de una jornada
      <input aria-label="Horas de una jornada" type="number" min={0.25} max={24} step="any" placeholder={String(DEFAULT_HOURS_PER_DAY)} className={inputStyle} value={dailyHours} onChange={e=>onDailyHours(e.target.value)}/>
    </label>
    <p className="text-xs text-muted-foreground">Solo para estimar. Cuenta días trabajados, sin vacaciones ni festivos; no sumes el trayecto.</p>
  </div>;
}
