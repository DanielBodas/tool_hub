"use client";

import { captureTitle, playTitleMotion, TITLE_MOTION_DURATION, TITLE_MOTION_EASING, type TitleMotion } from "./shared-title-motion";
import { routeMotionPhase, ROUTE_PROGRESS_DELAY_MS } from "./hub-route-motion-state";
import { hasActiveOpeningSignal } from "./loading-latch";

type Direction = "open" | "back";
type Scene = { element: HTMLElement; hideSource: () => void; restoreSource: () => void; remove: () => void };
let active: { cancel: () => void } | null = null;
let lastOrigin: { id: string; kind: string } | null = null;

const SCENE = "data-hub-route-scene";
const header = () => document.querySelector<HTMLElement>("[data-hub-path]");
const workspace = () => document.getElementById("app-workspace");
const liveDashboard = () => workspace()?.querySelector<HTMLElement>("[data-hub-dashboard]") ?? null;
function visible(element: HTMLElement | null): boolean {
  if (!element?.isConnected || !element.getClientRects().length) return false;
  const rect = element.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < window.innerHeight;
}
function titleFor(id: string, kind: string, includeOffscreen = false): HTMLElement | null {
  const root = kind === "header" ? header() : liveDashboard();
  const nodes = Array.from(root?.querySelectorAll<HTMLElement>("[data-hub-tool-title]") ?? []);
  return nodes.find(e=>e.dataset.hubToolTitle === id && e.dataset.hubTitleKind === kind &&
    (includeOffscreen ? e.getClientRects().length > 0 : visible(e))) ?? null;
}
function copyPane(source: HTMLElement, scene: HTMLElement, sourceTitle: HTMLElement | null, match: { element: HTMLElement | null }) {
  const bounds = source.getBoundingClientRect();
  if (bounds.width <= 0 || bounds.height <= 0) return;
  const clone = source.cloneNode(true) as HTMLElement;
  clone.removeAttribute("id");
  clone.removeAttribute("data-testid");
  clone.removeAttribute("data-hub-path");
  clone.inert = true;
  const css = getComputedStyle(source);
  Object.assign(clone.style, {
    position: "absolute", inset: "auto", left: `${bounds.left}px`, top: `${bounds.top}px`,
    width: `${bounds.width}px`, height: `${bounds.height}px`, margin: "0", boxSizing: "border-box",
    paddingLeft: css.paddingLeft, paddingRight: css.paddingRight,
    pointerEvents:"none", zIndex:source === header() ? "2" : "1",
  });
  const originals = Array.from(source.querySelectorAll("*"));
  const copies = Array.from(clone.querySelectorAll("*"));
  if (sourceTitle) {
    const index = originals.indexOf(sourceTitle);
    if (index >= 0) match.element = copies[index] as HTMLElement;
  }
  for (let i=0;i<copies.length;i++) {
    const original = originals[i], copy = copies[i];
    copy.removeAttribute("id");
    copy.removeAttribute("data-testid");
    copy.removeAttribute("name");
    if (original instanceof HTMLInputElement && copy instanceof HTMLInputElement && original.type !== "file") {
      copy.value = original.value; copy.checked = original.checked;
    } else if (original instanceof HTMLTextAreaElement && copy instanceof HTMLTextAreaElement) {
      copy.value = original.value;
    } else if (original instanceof HTMLSelectElement && copy instanceof HTMLSelectElement) {
      copy.selectedIndex = original.selectedIndex;
    } else if (original instanceof HTMLCanvasElement && copy instanceof HTMLCanvasElement) {
      // A best-effort freeze of chart/3D pixels; never request another render.
      try { copy.getContext("2d")?.drawImage(original,0,0); } catch { /* a protected/WebGL surface can refuse a copy */ }
    } else if (copy instanceof HTMLIFrameElement) {
      // A visual copy must never navigate an embedded website.
      copy.removeAttribute("src"); copy.removeAttribute("srcdoc");
    } else if (copy instanceof HTMLVideoElement || copy instanceof HTMLAudioElement) {
      copy.removeAttribute("autoplay"); copy.removeAttribute("src");
      copy.querySelectorAll("source").forEach(s=>s.removeAttribute("src"));
    }
  }
  scene.appendChild(clone);
  // Scroll positions aren't copied by cloneNode. This must run once attached.
  for (let i=0;i<copies.length;i++) {
    if (originals[i].scrollTop) copies[i].scrollTop = originals[i].scrollTop;
    if (originals[i].scrollLeft) copies[i].scrollLeft = originals[i].scrollLeft;
  }
}
function captureScene(sourceTitle: HTMLElement): Scene | null {
  const bar=header(), body=workspace();
  if (!bar || !body || typeof body.animate !== "function") return null;
  const scene=document.createElement("div");
  scene.className="hub-route-scene"; scene.setAttribute(SCENE,""); scene.setAttribute("aria-hidden","true"); scene.inert=true;
  const match={element:null as HTMLElement|null};
  // The progress line follows the actual safe-area/header height and never
  // occupies a second navigation row.
  scene.style.setProperty("--hub-route-progress-top", `${bar.getBoundingClientRect().bottom}px`);
  document.body.appendChild(scene);
  try {
    copyPane(body,scene,sourceTitle,match);
    copyPane(bar,scene,sourceTitle,match);
  } catch { scene.remove(); return null; }
  const opacity=match.element?.style.opacity ?? "";
  return {element:scene,hideSource:()=>{if(match.element)match.element.style.opacity="0";},restoreSource:()=>{if(match.element)match.element.style.opacity=opacity;},remove:()=>scene.remove()};
}

/** Start before Next commits navigation; the route itself is still Next's Link.
 * The persistent shell remains the source of truth for readiness. */
export function beginHubRouteMotion(id: string, direction: Direction, source: HTMLElement | null, kind = "card") {
  if (typeof window === "undefined") return;
  // Even if shared motion is disabled/unavailable, a catalog click is not a
  // cold start. This is set before any Next route fallback can paint.
  workspace()?.setAttribute("data-opening-mode", "navigation");
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !source || !visible(source)) return;
  if (active) { active.cancel(); }
  const currentPath = header()?.dataset.hubPath ?? "";
  const fromPath = direction === "open" ? "/dashboard" : currentPath;
  if (direction === "back" && currentPath.split("/")[2] !== id) return;
  const toPath = direction === "open" ? "/tools/" + id : "/dashboard";
  if (header()?.dataset.hubPath !== fromPath) return;
  const from=captureTitle(source,true);
  if (!from) return;
  const scene=captureScene(source);
  if (!scene) return;
  if (direction === "open") lastOrigin={id,kind};
  document.documentElement.setAttribute("data-hub-route-motion","waiting");
  const started=performance.now();
  let frame=0,fade:Animation|null=null,title:TitleMotion|null=null,done=false;
  let readySince: number | null = null;
  const reduce=window.matchMedia("(prefers-reduced-motion: reduce)");
  let width=window.innerWidth;
  function onResize(){if(Math.abs(window.innerWidth-width)>2){width=window.innerWidth;clean();}}
  function clean(){
    if(done)return; done=true;
    cancelAnimationFrame(frame);
    title?.cancel();
    scene!.remove();
    if(fade&&fade.playState!=="finished"&&fade.playState!=="idle")fade.cancel();
    document.documentElement.removeAttribute("data-hub-route-motion");
    reduce.removeEventListener("change",clean); window.removeEventListener("resize",onResize); window.removeEventListener("pagehide",clean);
    if(active?.cancel===clean)active=null;
  }
  function loadingNow(){
    const root=workspace(),content=root?.querySelector<HTMLElement>(".tool-opening-content");
    return !!root?.hasAttribute("data-opening-held") || !!(content&&hasActiveOpeningSignal(content));
  }
  function destination(includeOffscreen=false){
    if(direction==="open")return titleFor(id,"header");
    const preferred=lastOrigin?.id===id?lastOrigin.kind:"card";
    return titleFor(id,preferred,includeOffscreen)||titleFor(id,"card",includeOffscreen)||titleFor(id,"recent",includeOffscreen);
  }
  function play(target:HTMLElement|null){
    if(done)return;
    if(direction==="back"&&target&&!visible(target)){
      target.scrollIntoView({block:"nearest",inline:"nearest",behavior:"auto"});
      // The opaque old scene masks the scroll adjustment.
    }
    document.documentElement.setAttribute("data-hub-route-motion","animating");
    const now=document.timeline?.currentTime;
    const startAt=typeof now==="number"?now:undefined;
    scene!.hideSource();
    title=playTitleMotion(from,target,startAt,true);
    if(!title)scene!.restoreSource();
    try{
      fade=scene!.element.animate([{opacity:1},{opacity:0}],{duration:TITLE_MOTION_DURATION,easing:TITLE_MOTION_EASING,fill:"both"});
      if(startAt!==undefined)fade.startTime=startAt;
      void fade.finished.then(clean,clean);
    }catch{clean();}
  }
  function tick(){
    if(done)return;
    const path=header()?.dataset.hubPath??fromPath;
    const loading=loadingNow();
    const dashboard=liveDashboard();
    const dashboardReady=dashboard?.dataset.hubDashboardReady==="true";
    const routeReady=direction==="open"?!dashboard?.getClientRects().length:dashboardReady;
    const target=destination(direction==="back");
    const now=performance.now();
    const ready=path===toPath&&!!routeReady&&!!target&&!loading;
    if (ready) readySince ??= now;
    else readySince=null;
    const elapsed=now-started;
    if (!ready && elapsed>=ROUTE_PROGRESS_DELAY_MS) scene!.element.setAttribute("data-waiting","");
    const phase=routeMotionPhase({elapsed,path,fromPath,toPath,ready,loading,target:!!target,readyFor:readySince===null?0:now-readySince});
    if(phase==="release"){clean();return;}
    if(phase==="animate"){play(target);return;}
    frame=requestAnimationFrame(tick);
  }
  active={cancel:clean};
  reduce.addEventListener("change",clean); window.addEventListener("resize",onResize);window.addEventListener("pagehide",clean);
  frame=requestAnimationFrame(tick);
}

export function isNormalHubNavigation(event: {button:number;metaKey:boolean;ctrlKey:boolean;shiftKey:boolean;altKey:boolean;defaultPrevented:boolean}) {
  return event.button===0&&!event.defaultPrevented&&!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey;
}
export function findVisibleHeaderTitle(id:string){return titleFor(id,"header");}
