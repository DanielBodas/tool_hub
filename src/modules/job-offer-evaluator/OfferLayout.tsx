"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { ChevronDown, X } from "lucide-react";

export const compactButton = "inline-flex min-h-11 items-center justify-center rounded-xl border border-border bg-muted/50 px-3 text-xs font-bold text-foreground hover:bg-muted";
export const primaryButton = "inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-3 text-xs font-black text-primary-foreground hover:bg-primary-hover";

export function Fold({label, meta, name, children, defaultOpen=false,nested=false}:{label:string;meta?:ReactNode;name?:string;children:ReactNode;defaultOpen?:boolean;nested?:boolean}){
  return <details name={name} open={defaultOpen||undefined} className={`group/fold min-w-0 overflow-hidden rounded-xl border border-border ${nested?"bg-muted/45":"bg-card"}`}>
    <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-3 py-2 text-sm marker:hidden [&::-webkit-details-marker]:hidden">
      <span className="min-w-0 flex-1 break-words font-bold text-foreground">{label}</span>
      {meta&&<span className="shrink-0 text-[11px] font-semibold text-muted-foreground">{meta}</span>}
      <ChevronDown aria-hidden="true" size={16} className="shrink-0 text-muted-foreground transition-transform group-open/fold:rotate-180"/>
    </summary>
    <div className={`min-w-0 border-t border-border/70 px-3 pb-3 pt-2 ${nested?"ml-3 border-l-2 border-l-primary/25":""}`}>{children}</div>
  </details>;
}

export function Editor({title, onClose, footer, children}:{title:string;onClose:()=>void;footer:ReactNode;children:ReactNode}){
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const dialog=ref.current;
    if(!dialog)return;
    const viewport=window.visualViewport;
    const fit=()=>{
      dialog.style.setProperty("--offer-height",`${viewport?.height??window.innerHeight}px`);
      dialog.style.setProperty("--offer-keyboard",`${Math.max(0,window.innerHeight-(viewport?.height??window.innerHeight)-(viewport?.offsetTop??0))}px`);
    };
    fit();
    viewport?.addEventListener("resize",fit);
    viewport?.addEventListener("scroll",fit);
    window.addEventListener("resize",fit);
    dialog.showModal();
    return ()=>{
      viewport?.removeEventListener("resize",fit);
      viewport?.removeEventListener("scroll",fit);
      window.removeEventListener("resize",fit);
      if(dialog.open)dialog.close();
    };
  },[]);
  return <dialog ref={ref} aria-labelledby="job-editor-title" onCancel={event=>{event.preventDefault();onClose();}}
    className="m-0 inset-auto bottom-[var(--offer-keyboard,0px)] w-full max-w-none max-h-none overflow-hidden rounded-t-2xl border border-border bg-card p-0 text-foreground shadow-xl backdrop:bg-black/60 sm:inset-0 sm:m-auto sm:max-w-2xl sm:rounded-2xl">
    <div className="flex max-h-[calc(var(--offer-height,100dvh)_-_2px)] min-w-0 flex-col sm:max-h-[90dvh]">
      <header className="flex shrink-0 items-center gap-2 border-b border-border bg-card px-3 py-2 sm:px-5">
        <h2 id="job-editor-title" className="flex-1 text-base font-black">{title}</h2>
        <button type="button" aria-label="Cerrar editor" onClick={onClose} className={compactButton}><X aria-hidden="true" size={17}/></button>
      </header>
      <div className="min-h-0 overflow-y-auto overscroll-contain space-y-3 px-3 py-3 text-sm sm:px-5 [&_input:not([type=checkbox]):not([type=range])]:min-h-11 [&_input:not([type=checkbox]):not([type=range])]:text-base [&_select]:min-h-11 [&_select]:text-base [&_textarea]:text-base">
        {children}
      </div>
      <footer className="flex shrink-0 gap-2 border-t border-border bg-card px-3 pt-2 pb-[max(0.65rem,env(safe-area-inset-bottom))] sm:justify-end sm:px-5">
        {footer}
      </footer>
    </div>
  </dialog>;
}
