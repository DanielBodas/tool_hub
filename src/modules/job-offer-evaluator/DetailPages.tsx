"use client";
import {useState} from "react";

/** Small, directly addressable pages keep detail lists inside the dialog. */
export function useDetailPage<T>(items:readonly T[],size:number,scope=""){
  const [selection,setSelection]=useState({scope,page:0});
  const count=Math.max(1,Math.ceil(items.length/size));
  const page=Math.min(scope===selection.scope?selection.page:0,count-1);
  return {page,count,items:items.slice(page*size,(page+1)*size),setPage:(page:number)=>setSelection({scope,page})};
}
export function DetailPages({page,count,setPage,label="Páginas"}:{page:number;count:number;setPage:(page:number)=>void;label?:string}){
  if(count<=1)return null;
  const start=Math.max(0,Math.min(page-1,count-3));
  const indices=[...new Set([0,...Array.from({length:Math.min(count,3)},(_,i)=>start+i),count-1])].sort((a,b)=>a-b);
  return <nav aria-label={label} className="flex items-center justify-between gap-1">
    <span className="shrink-0 text-[11px] font-medium text-muted-foreground tabular-nums">{page+1} de {count}</span>
    <div className="flex min-w-0 items-center gap-1">
      {indices.map(i=><button type="button" key={i} aria-label={`Página ${i+1}`} aria-current={page===i?"page":undefined} onClick={()=>setPage(i)} className="flex h-9 min-w-8 items-center justify-center rounded-lg border border-border px-1.5 text-xs font-bold tabular-nums text-muted-foreground aria-[current=page]:border-primary/30 aria-[current=page]:bg-primary/10 aria-[current=page]:text-primary">{i+1}</button>)}
    </div>
  </nav>;
}

/** Paginate free text without cutting information or creating a nested scroll area. */
export function DetailNote({text}:{text:string}){
  const remaining=Array.from(text);
  const chunks:string[]=[];
  let cursor=0;
  while(cursor<remaining.length){
    let end=Math.min(cursor+380,remaining.length),breaks=0;
    for(let i=cursor;i<end;i++)if(remaining[i]==="\n"&&++breaks===8){end=i+1;break;}
    if(end<remaining.length&&end-cursor>40&&remaining[end-1]!=="\n"){
      for(let i=end-1;i>Math.max(cursor,end-40);i--)if(/\s/.test(remaining[i])){end=i+1;break;}
    }
    chunks.push(remaining.slice(cursor,end).join(""));
    cursor=end;
  }
  const pages=useDetailPage(chunks,1,text);
  return <div className="space-y-2"><p className="whitespace-pre-wrap break-words rounded-xl border border-border bg-card p-3 text-sm leading-relaxed">{pages.items[0]}</p><DetailPages {...pages} label="Páginas de la nota"/></div>;
}
