"use client";
import {ChevronDown} from "lucide-react";

type Option={value:string;label:string};

/** Native picker: direct access by name, including on iOS, without horizontal pagination. */
export function DetailSelect({label,value,options,onChange}:{label:string;value:string;options:Option[];onChange:(value:string)=>void}){
  return <label className="relative block min-w-0">
    <span className="sr-only">{label}</span>
    <select aria-label={label} value={value} onChange={event=>onChange(event.target.value)} className="block min-h-11 w-full min-w-0 appearance-none truncate rounded-lg border border-border bg-card py-1.5 pl-2.5 pr-8 font-semibold text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/25">
      {options.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
    <ChevronDown size={16} aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"/>
  </label>;
}
