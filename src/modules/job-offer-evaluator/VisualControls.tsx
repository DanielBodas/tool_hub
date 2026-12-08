"use client";

import { Check, Minus, Plus, X } from "lucide-react";
import { useId } from "react";

const tones=["bg-primary","bg-teal-500 dark:bg-teal-400","bg-violet-500 dark:bg-violet-400","bg-amber-500","bg-sky-500","bg-emerald-500"];
export const groupTone=(index:number)=>tones[index%tones.length];
const ratio=(value:number,max:number)=>max>0&&Number.isFinite(value)?Math.min(100,Math.max(0,value/max*100)):0;

export function Meter({value,max=100,tone="bg-primary",height="h-1.5"}:{
  value:number|null|undefined;max?:number;tone?:string;height?:string;
}){
  return <span aria-hidden="true" className={`block overflow-hidden rounded-full bg-muted-foreground/15 ${height} ${value==null?"opacity-45":""}`}>
    {value!=null&&<span className={`block h-full rounded-full motion-safe:transition-[width] ${tone}`} style={{width:`${ratio(value,max)}%`}}/>}
  </span>;
}

export function SegmentStrip({parts,label,legend=false}:{
  parts:{name:string;value:number}[];label:string;legend?:boolean;
}){
  return <div className="min-w-0 space-y-2" role="group" aria-label={label}>
    <div aria-hidden="true" className="flex h-2.5 gap-px overflow-hidden rounded-full bg-muted-foreground/15">
      {parts.map(({name,value},i)=>value>0&&<span key={i} title={name} className={groupTone(i)} style={{width:`${ratio(value,100)}%`}}/>)}
    </div>
    {legend&&<ul className="flex flex-wrap gap-x-3 gap-y-1">
      {parts.map(({name,value},i)=>value>0&&<li key={i} className="flex min-w-0 items-center gap-1.5 text-xs">
        <span className={`size-2 shrink-0 rounded-sm ${groupTone(i)}`} aria-hidden="true"/><span className="text-muted-foreground">{name}</span>
        <strong className="tabular-nums">{new Intl.NumberFormat("es-ES",{maximumFractionDigits:2}).format(value)} %</strong>
      </li>)}
    </ul>}
  </div>;
}

export function NumberStepper({label,unit,value,onChange,step=1,min=0,max,placeholder}:{
  label:string;unit?:string;value:string;onChange:(value:string)=>void;step?:number;min?:number;max?:number;placeholder?:string;
}){
  const id=useId(), n=Number(value);
  const known=value!==""&&Number.isFinite(n);
  const update=(direction:number)=>{
    const next=known?n+direction*step:min+Math.max(direction,0)*step;
    onChange(String(Math.min(max??Infinity,Math.max(min,Number(next.toFixed(8))))));
  };
  return <div className="space-y-1">
    <label htmlFor={id} className="text-xs font-semibold text-muted-foreground">{unit??label}</label>
    <div className="grid grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] items-stretch overflow-hidden rounded-xl border border-border bg-background focus-within:ring-2 focus-within:ring-primary/40">
      <button type="button" aria-label={`Reducir ${label}`} disabled={!known||n<=min} onClick={()=>update(-1)} className="grid min-h-11 place-items-center border-r border-border bg-muted/50 text-primary hover:bg-muted disabled:opacity-40"><Minus size={16} aria-hidden="true"/></button>
      <input id={id} aria-label={label} inputMode="decimal" type="number" step="any" min={min} max={max} autoComplete="off" placeholder={placeholder}
        className="min-w-0 bg-transparent px-1 text-center font-bold tabular-nums outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
        value={value} onChange={event=>onChange(event.target.value)}/>
      <button type="button" aria-label={`Aumentar ${label}`} disabled={known&&max!==undefined&&n>=max} onClick={()=>update(1)} className="grid min-h-11 place-items-center border-l border-border bg-muted/50 text-primary hover:bg-muted disabled:opacity-40"><Plus size={16} aria-hidden="true"/></button>
    </div>
  </div>;
}

export function YesNo({label,value,onChange}:{label:string;value:boolean|undefined;onChange:(value:boolean|undefined)=>void}){
  return <div role="group" aria-label={label} className="grid grid-cols-3 gap-1 rounded-xl border border-border bg-muted/40 p-1">
    {([{key:true,name:"Sí",Icon:Check},{key:false,name:"No",Icon:X},{key:undefined,name:"Sin dato",Icon:Minus}] as const).map(({key,name,Icon})=><button
      key={name} type="button" aria-pressed={key===value} onClick={()=>onChange(key)}
      className="flex min-h-11 min-w-0 flex-wrap items-center justify-center gap-0.5 rounded-lg px-1 text-xs font-bold text-muted-foreground hover:bg-card aria-pressed:bg-card aria-pressed:text-primary aria-pressed:shadow-2xs">
      <Icon aria-hidden="true" size={14} className="shrink-0"/>{name}</button>)}
  </div>;
}
