"use client";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Box, Maximize, Minus, Plus, RotateCcw, ScanLine, Layers, Move } from "lucide-react";
import { parseGlb, type Geometry } from "./geometry";
import { defaultView, renderer, type View } from "./raster";

export function ModelViewer({ buffer }: { buffer: ArrayBuffer }) {
  // The parsed model is cached for the lifetime of this version.
  const [parsed] = useState<{ geometry: Geometry | null; error: string }>(() => {
    try { return { geometry: parseGlb(buffer), error: "" }; }
    catch (e) { return { geometry: null, error: e instanceof Error ? e.message : "No se pudo interpretar el GLB." }; }
  });
  const canvas = useRef<HTMLCanvasElement>(null), stage = useRef<HTMLDivElement>(null);
  const view = useRef<View>({ ...defaultView });
  const paint = useRef<((v: View) => void) | null>(null), raf = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null), pointers = useRef(new Map<number, [number, number]>());
  const pinch = useRef(0);
  const [cut, setCut] = useState(true), [roof, setRoof] = useState(false), [mode, setMode] = useState("3d"), [pan, setPan] = useState(false), [expanded,setExpanded]=useState(false);
  const [renderError,setRenderError] = useState("");
  useEffect(() => {
    if(!canvas.current || !parsed.geometry) return;
    try {
      paint.current=renderer(canvas.current,parsed.geometry);
    } catch (e) {
      // Defer this status update to avoid a synchronous effect state change.
      const id=requestAnimationFrame(()=>setRenderError(e instanceof Error?e.message:"Visor no disponible"));
      return ()=>cancelAnimationFrame(id);
    }
    const draw=()=>{raf.current=0;paint.current?.(view.current)};
    const request=()=>{if(!raf.current)raf.current=requestAnimationFrame(draw)};
    const observer=typeof ResizeObserver!=="undefined"?new ResizeObserver(request):null;
    observer?.observe(canvas.current);window.addEventListener("resize",request);request();
    return ()=>{observer?.disconnect();window.removeEventListener("resize",request);cancelAnimationFrame(raf.current);if(timer.current)clearTimeout(timer.current);paint.current=null;raf.current=0};
  },[parsed.geometry]);
  function redraw() { if(!raf.current)raf.current=requestAnimationFrame(()=>{raf.current=0;paint.current?.(view.current)}) }
  function preset(next: string) {
    view.current={...defaultView,cut:view.current.cut,roof:view.current.roof};
    if(next==="top"){view.current.az=-Math.PI/2;view.current.el=Math.PI/2-.0001;view.current.roof=false;setRoof(false)}
    if(next==="reverse"){view.current.az=.82;view.current.el=.80}
    setMode(next);redraw();
  }
  function zoom(factor: number) {view.current.zoom=Math.max(.4,Math.min(7,view.current.zoom*factor));redraw()}
  function down(e:PointerEvent<HTMLCanvasElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);pointers.current.set(e.pointerId,[e.clientX,e.clientY]);view.current.low=true;
    if(pointers.current.size===2){const [a,b]=[...pointers.current.values()];pinch.current=Math.hypot(a[0]-b[0],a[1]-b[1])}
  }
  function move(e:PointerEvent<HTMLCanvasElement>) {
    const p=pointers.current.get(e.pointerId);if(!p)return;
    const dx=e.clientX-p[0],dy=e.clientY-p[1];pointers.current.set(e.pointerId,[e.clientX,e.clientY]);
    if(pointers.current.size===2){const [a,b]=[...pointers.current.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pinch.current>0&&d>0)zoom(d/pinch.current);pinch.current=d;return}
    if(pan||e.shiftKey||e.buttons===2){view.current.x+=dx;view.current.y+=dy}
    else {view.current.az-=dx*.008;view.current.el=Math.max(-1.45,Math.min(1.568,view.current.el+dy*.008));setMode("free")}
    redraw();
  }
  function end(e:PointerEvent<HTMLCanvasElement>) {
    pointers.current.delete(e.pointerId);pinch.current=0;
    if(!pointers.current.size){view.current.low=false;redraw()}
  }
  // Non-passive event keeps scroll/zoom confined to the canvas.
  useEffect(()=>{
    const target=canvas.current;if(!target)return;
    const wheel=(e:WheelEvent)=>{e.preventDefault();view.current.low=true;view.current.zoom=Math.max(.4,Math.min(7,view.current.zoom*Math.exp(-e.deltaY*.0012)));
      if(!raf.current)raf.current=requestAnimationFrame(()=>{raf.current=0;paint.current?.(view.current)});
      if(timer.current)clearTimeout(timer.current);
      timer.current=setTimeout(()=>{view.current.low=false;paint.current?.(view.current)},140);
    };
    target.addEventListener("wheel",wheel,{passive:false});return()=>target.removeEventListener("wheel",wheel);
  },[]);
  if(parsed.error||renderError) return <div className="space3d-viewerror"><Box size={36}/><strong>No se puede previsualizar</strong><p>{parsed.error||renderError}</p><small>El archivo original sigue disponible para descargar.</small></div>;
  const walls=parsed.geometry?.parts.some(p=>p.wall), ceiling=parsed.geometry?.parts.some(p=>p.roof);
  return <div className={expanded?"space3d-viewport space3d-expanded":"space3d-viewport"} ref={stage}>
    <canvas aria-label="Visor tridimensional" ref={canvas} onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onContextMenu={e=>e.preventDefault()} />
    <div className="space3d-viewtools">
      <div className="space3d-viewgroup">
        <button type="button" aria-pressed={mode==="3d"} onClick={()=>preset("3d")}><Box size={15}/>3D</button>
        <button type="button" aria-pressed={mode==="top"} onClick={()=>preset("top")}><ScanLine size={15}/>Planta</button>
        <button type="button" aria-pressed={mode==="reverse"} onClick={()=>preset("reverse")} title="Vista opuesta">Opuesta</button>
      </div>
      {(walls||ceiling)&&<div className="space3d-viewgroup">
        {walls&&<button type="button" aria-pressed={cut} onClick={()=>{view.current.cut=!cut;setCut(!cut);redraw()}}><Layers size={15}/>Corte</button>}
        {ceiling&&<button type="button" aria-pressed={roof} onClick={()=>{view.current.roof=!roof;setRoof(!roof);redraw()}}>Techo</button>}
      </div>}
      <button type="button" title={expanded?"Salir de pantalla completa":"Ampliar visor"} aria-label={expanded?"Salir de pantalla completa":"Ampliar visor"} aria-pressed={expanded} onClick={()=>setExpanded(!expanded)}><Maximize size={17}/></button>
    </div>
    <div className="space3d-viewbottom">
      <span>{parsed.geometry?.triangles.toLocaleString("es-ES")} triángulos{parsed.geometry?.textured?" · colores base, sin texturas":""}</span>
      <div className="space3d-viewgroup">
        <button type="button" title="Mover vista" aria-label="Mover vista" aria-pressed={pan} onClick={()=>setPan(!pan)}><Move size={17}/></button>
        <button type="button" title="Restablecer" aria-label="Restablecer" onClick={()=>preset("3d")}><RotateCcw size={17}/></button>
        <button type="button" title="Alejar" aria-label="Alejar" onClick={()=>zoom(1/1.2)}><Minus size={17}/></button>
        <button type="button" title="Acercar" aria-label="Acercar" onClick={()=>zoom(1.2)}><Plus size={17}/></button>
      </div>
    </div>
  </div>;
}
