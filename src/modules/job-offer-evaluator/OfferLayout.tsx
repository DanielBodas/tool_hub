"use client";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { ChevronDown, X, type LucideIcon } from "lucide-react";

export const compactButton = "inline-flex min-h-11 items-center justify-center rounded-xl border border-border bg-muted/50 px-3 text-xs font-bold text-foreground hover:bg-muted disabled:opacity-50";
export const primaryButton = "inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-3 text-xs font-black text-primary-foreground hover:bg-primary/90 dark:bg-blue-600 dark:hover:bg-blue-700 disabled:opacity-50";

type FoldProps = {
  label:string; meta?:ReactNode; children:ReactNode; nested?:boolean; inset?:boolean; quiet?:boolean; bare?:boolean; icon?:LucideIcon;
} & ({expanded:boolean; onToggle:()=>void; name?:never; defaultOpen?:never}
    | {expanded?:never; onToggle?:never; name?:string; defaultOpen?:boolean});

const foldHeader="flex min-h-12 w-full cursor-pointer list-none items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted/70 marker:hidden [&::-webkit-details-marker]:hidden";
const foldShell="min-w-0 overflow-hidden border-border";

export function Fold({label,meta,name,children,defaultOpen,nested,inset,quiet,bare,icon:Icon,expanded,onToggle}:FoldProps){
  const panelId=useId();
  const heading=<>
    {Icon&&<Icon aria-hidden="true" size={14} className="shrink-0 text-muted-foreground"/>}
    <span className="min-w-0 flex-1 break-words font-bold text-foreground">{label}</span>
    {meta!=null&&<span className="max-w-[52%] shrink-0 break-words rounded-md bg-muted px-1.5 py-0.5 text-right text-[11px] font-semibold tabular-nums text-muted-foreground">{meta}</span>}
    <ChevronDown aria-hidden="true" size={16} className={`shrink-0 text-muted-foreground motion-safe:transition-transform ${expanded?"rotate-180":""}`}/>
  </>;
  const body=<div className={quiet?"p-2":"relative min-w-0 border-t border-border/70 bg-muted/50 px-1.5 py-2 before:pointer-events-none before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full before:bg-primary/25 sm:px-3 sm:before:left-2"}>
    <div className={quiet?"min-w-0":"min-w-0 sm:pl-2"}>{children}</div>
  </div>;
  const header=bare?"flex min-h-11 w-full cursor-pointer list-none items-center gap-1.5 rounded-lg text-left text-xs marker:hidden [&::-webkit-details-marker]:hidden":quiet?"flex min-h-11 w-full cursor-pointer list-none items-center gap-2 px-2 text-left text-xs marker:hidden [&::-webkit-details-marker]:hidden":foldHeader;
  const shell=bare?"min-w-0":quiet?"rounded-lg border border-border/70 bg-muted/25 "+foldShell:foldShell+(inset?" rounded-b-xl border-t":" rounded-xl border")+(nested?" bg-background":" bg-card");
  if(expanded!==undefined) return <div data-expanded={expanded} className={shell+" data-[expanded=true]:border-primary/30"}>
    <button type="button" className={header+" aria-expanded:bg-primary/5"} aria-expanded={expanded} aria-controls={panelId} onClick={onToggle}>
      {heading}
    </button>
    <div id={panelId} hidden={!expanded}>{expanded&&body}</div>
  </div>;
  return <details name={name} open={defaultOpen||undefined} className={shell+" open:border-primary/30 open:[&>summary]:bg-primary/5 open:[&>summary>svg]:rotate-180"}>
    <summary className={header}>{heading}</summary>
    {body}
  </details>;
}

export function Editor({title, onClose, footer, children, scrollKey, navigation, detail=false}:{title:string;onClose:()=>void;footer:ReactNode;children:ReactNode;scrollKey?:string;navigation?:ReactNode;detail?:boolean}){
  const ref = useRef<HTMLDialogElement>(null);
  const bodyRef=useRef<HTMLDivElement>(null);
  const headingId=useId();
  useEffect(()=>{
    if(bodyRef.current)bodyRef.current.scrollTop=0;
  },[scrollKey]);
  const gutter="px-3 max-[360px]:px-2 sm:pointer-fine:px-5";
  useEffect(()=>{
    const dialog=ref.current;
    if(!dialog)return;
    const viewport=window.visualViewport;
    const touch=window.matchMedia("(pointer: coarse)");
    let frame=0,revealFrame=0;
    let restHeight=0,lastWidth=0,lastGeometry="";
    function activeField(){
      const field=document.activeElement;
      return field instanceof HTMLElement&&bodyRef.current?.contains(field)&&
        field.matches("textarea,input:not([type=checkbox],[type=radio],[type=range],[type=button],[type=submit],[type=hidden])")?field:null;
    }
    function reveal(){
      const body=bodyRef.current,field=activeField();
      if(!body||!field)return;
      const frame=body.getBoundingClientRect(),caret=field.getBoundingClientRect();
      // Keep scroll correction inside the modal, rather than scrolling the underlying page.
      if(caret.bottom>frame.bottom-12) body.scrollTop+=caret.bottom-frame.bottom+12;
      else if(caret.top<frame.top+12) body.scrollTop-=frame.top+12-caret.top;
    }
    function fit(){
      frame=0;
      const layoutHeight=document.documentElement.clientHeight||window.innerHeight;
      const visible=viewport&&Math.abs(viewport.scale-1)<0.01?viewport:null;
      const height=Math.round(visible?.height??layoutHeight);
      const top=Math.max(0,Math.round(visible?.offsetTop??0));
      const width=document.documentElement.clientWidth;
      if(width!==lastWidth){restHeight=height;lastWidth=width;}
      const field=activeField();
      if(!field)restHeight=Math.max(restHeight,height);
      const keyboard=touch.matches&&height+110<Math.max(restHeight,layoutHeight);
      const geometry=`${height}:${top}:${layoutHeight}:${width}:${keyboard}`;
      if(geometry!==lastGeometry){
        lastGeometry=geometry;
        dialog!.style.setProperty("--offer-height",`${height}px`);
        dialog!.style.setProperty("--offer-top",`${top}px`);
        dialog!.style.setProperty("--offer-keyboard",`${Math.max(0,layoutHeight-height-top)}px`);
        dialog!.dataset.typing=keyboard?"true":"false";
        // Keep the entire detail comfortably visible on short phone viewports.
        if(detail&&height<740&&!keyboard)dialog!.style.setProperty("--offer-gutter-y",`max(${width<=360?"0.5rem":"0.75rem"},env(safe-area-inset-top),env(safe-area-inset-bottom))`);
        else dialog!.style.removeProperty("--offer-gutter-y");
      }
      if(keyboard&&field){
        if(revealFrame)cancelAnimationFrame(revealFrame);
        revealFrame=requestAnimationFrame(reveal);
      }
    }
    const queueFit=()=>{if(!frame)frame=requestAnimationFrame(fit);};
    fit();
    viewport?.addEventListener("resize",queueFit);
    viewport?.addEventListener("scroll",queueFit);
    window.addEventListener("resize",queueFit);
    dialog.addEventListener("focusin",queueFit);
    const oldOverflow=document.body.style.overflow;
    const rootOverflow=document.documentElement.style.overflow;
    document.documentElement.style.overflow="hidden";
    document.body.style.overflow="hidden";
    dialog.showModal();
    return ()=>{
      cancelAnimationFrame(frame);
      cancelAnimationFrame(revealFrame);
      document.body.style.overflow=oldOverflow;
      document.documentElement.style.overflow=rootOverflow;
      viewport?.removeEventListener("resize",queueFit);
      viewport?.removeEventListener("scroll",queueFit);
      window.removeEventListener("resize",queueFit);
      dialog.removeEventListener("focusin",queueFit);
      if(dialog.open)dialog.close();
    };
  },[detail]);
  // The installed iOS status-bar material extends below the reported safe area.
  // Use the shell’s protected top edge plus a little space, without reserving it twice at the bottom.
  // Subtract the visual viewport offset so keyboard panning cannot double-count the inset.
  return <dialog ref={ref} aria-labelledby={headingId} onCancel={event=>{event.preventDefault();onClose();}}
    className="fixed m-0 inset-x-[var(--offer-gutter-x)] top-[calc(var(--offer-top,0px)_+_var(--offer-gutter-top))] bottom-auto h-[calc(var(--offer-height,100dvh)_-_var(--offer-gutter-top)_-_var(--offer-gutter-y))] w-auto max-h-none max-w-none overflow-clip rounded-2xl border border-border bg-card p-0 text-foreground shadow-xl backdrop:bg-black/60 [--offer-gutter-x:max(0.75rem,env(safe-area-inset-left),env(safe-area-inset-right))] max-[360px]:[--offer-gutter-x:max(0.5rem,env(safe-area-inset-left),env(safe-area-inset-right))] [--offer-gutter-y:max(clamp(0.75rem,4dvh,2rem),env(safe-area-inset-top),env(safe-area-inset-bottom))] [--offer-gutter-top:max(var(--offer-gutter-y),calc(var(--app-header-top,0px)_+_8px_-_var(--offer-top,0px)))] data-[typing=true]:[--offer-gutter-y:0.5rem] sm:pointer-fine:inset-x-0 sm:pointer-fine:top-0 sm:pointer-fine:bottom-[var(--offer-keyboard,0px)] sm:pointer-fine:m-auto sm:pointer-fine:h-[min(42rem,86dvh,calc(var(--offer-height,100dvh)_-_16px))] sm:pointer-fine:w-[calc(100%-2rem)] sm:pointer-fine:max-w-2xl">
    <div className="flex h-full min-w-0 flex-col">
      <header className={`flex shrink-0 items-center gap-2 border-b border-border bg-card py-1.5 ${gutter}`}>
        <h2 id={headingId} className="min-w-0 flex-1 line-clamp-2 break-words text-base font-black leading-5">{title}</h2>
        <button type="button" aria-label="Cerrar editor" onClick={onClose} className={compactButton+" w-11 shrink-0 px-0"}><X aria-hidden="true" size={17}/></button>
      </header>
      {navigation&&<div className={`shrink-0 border-b border-border/70 bg-muted/35 py-2 ${gutter}`}>{navigation}</div>}
      <div ref={bodyRef} data-editor-body className={`min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-gutter:stable] max-[360px]:[scrollbar-gutter:auto] space-y-3 py-2.5 max-[360px]:py-2 text-sm ${gutter} [&_input:not([type=checkbox]):not([type=range]):not([type=radio])]:min-h-11 [&_input:not([type=checkbox]):not([type=range]):not([type=radio])]:text-base [&_select]:min-h-11 [&_select]:text-base [&_textarea]:text-base max-sm:[&_input[type=number]::-webkit-inner-spin-button]:appearance-none max-sm:[&_input[type=number]::-webkit-outer-spin-button]:appearance-none`}>
        {children}
      </div>
      <footer className={`flex shrink-0 justify-end gap-2 border-t border-border bg-card pt-2 pb-2.5 ${gutter}`}>
        {footer}
      </footer>
    </div>
  </dialog>;
}
