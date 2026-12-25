"use client";
import {ChevronLeft,ChevronRight} from "lucide-react";

export function DetailPager({page,total,pageSize,onChange,label}:{page:number;total:number;pageSize:number;onChange:(page:number)=>void;label:string}){
  const count=Math.ceil(total/pageSize);
  if(count<=1)return null;
  const control="flex size-11 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-primary hover:bg-muted disabled:opacity-30";
  return <nav aria-label={label} className="flex items-center justify-between gap-2">
    <button type="button" className={control} disabled={page<=0} onClick={()=>onChange(page-1)} aria-label="Página anterior"><ChevronLeft size={18}/></button>
    <p aria-live="polite" className="text-center text-xs font-semibold tabular-nums text-muted-foreground">{page*pageSize+1}–{Math.min(total,(page+1)*pageSize)} de {total}</p>
    <button type="button" className={control} disabled={page>=count-1} onClick={()=>onChange(page+1)} aria-label="Página siguiente"><ChevronRight size={18}/></button>
  </nav>;
}
