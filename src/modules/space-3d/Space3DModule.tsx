"use client";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Box, ChevronDown, Download, FileUp, Loader2, Pencil, Plus, Search, Trash2, Upload, X } from "lucide-react";
import { ToolOpening } from "@/components/ToolOpening";
import { CHUNK_BYTES, MAX_MODEL_BYTES, validSize, validateGlbHeader, type ModelVersion } from "./model";
import { parseGlb } from "./geometry";
import { ModelViewer } from "./ModelViewer";
import "./workspace.css";

const endpoint="/api/space-3d";
type Modal = "new"|"version"|"edit"|"delete"|null;
const mb=(n:number)=>`${(n/1024/1024).toLocaleString("es-ES",{maximumFractionDigits:1})} MB`;
const date=(s:string)=>new Date(s).toLocaleDateString("es-ES",{day:"numeric",month:"short",year:"numeric"});
function message(e:unknown){return e instanceof Error?e.message:"No se pudo completar la operación."}
async function requestWith<T>(scopedFetch: typeof fetch, method="GET", body?:object, query="",signal?:AbortSignal):Promise<T>{
  const r=await scopedFetch(endpoint+query,{method,signal,cache:"no-store",...(body?{headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})});
  const data=await r.json().catch(()=>({error:"Respuesta no válida del servidor."}));
  if(!r.ok)throw Error(data.error||"No se pudo completar la operación.");
  return data as T;
}
function encode(data:Uint8Array){
  let str="";for(let i=0;i<data.length;i+=16384)str+=String.fromCharCode(...data.subarray(i,i+16384));return btoa(str);
}
async function downloadVersionWith(scopedFetch: typeof fetch, version:ModelVersion, signal:AbortSignal, progress:(n:number)=>void){
  const out=new Uint8Array(version.size),count=Math.ceil(version.size/CHUNK_BYTES);
  for(let index=0;index<count;index++){
    const {data}=await requestWith<{data:string}>(scopedFetch,"GET",undefined,`?id=${version.id}&chunk=${index}`,signal);
    const raw=atob(data),expected=Math.min(CHUNK_BYTES,version.size-index*CHUNK_BYTES);
    if(raw.length!==expected)throw Error("El archivo guardado está incompleto.");
    for(let i=0;i<raw.length;i++)out[index*CHUNK_BYTES+i]=raw.charCodeAt(i);
    progress(Math.round((index+1)*100/count));
  }
  if(!validateGlbHeader(out,version.size))throw Error("El archivo guardado no es GLB válido.");
  return out.buffer;
}
export function Space3DModule(){
  const { scopedFetch, readOnly } = useWorkspace();
  const request = useCallback(<T,>(method="GET", body?:object, query="",signal?:AbortSignal) => requestWith<T>(scopedFetch, method, body, query, signal), [scopedFetch]);
  const downloadVersion = useCallback((version:ModelVersion, signal:AbortSignal, progress:(n:number)=>void) => downloadVersionWith(scopedFetch, version, signal, progress), [scopedFetch]);
  const [versions,setVersions]=useState<ModelVersion[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(""),[query,setQuery]=useState("");
  const [selectedId,setSelectedId]=useState(""),[buffer,setBuffer]=useState<ArrayBuffer|null>(null),[viewError,setViewError]=useState(""),[viewProgress,setViewProgress]=useState(0);
  const [modal,setModal]=useState<Modal>(null),[name,setName]=useState(""),[note,setNote]=useState(""),[label,setLabel]=useState(""),[file,setFile]=useState<File|null>(null),[busy,setBusy]=useState(false),[progress,setProgress]=useState(0),[formError,setFormError]=useState("");
  const uploadInput=useRef<HTMLInputElement>(null);
  const uploadCancel=useRef<AbortController|null>(null);
  const selected=versions.find(v=>v.id===selectedId);
  const projects=useMemo(()=>{
    const groups=new Map<string,ModelVersion[]>();
    for(const v of versions){const old=groups.get(v.projectId)??[];old.push(v);groups.set(v.projectId,old)}
    return [...groups.values()].map(g=>g.sort((a,b)=>b.createdAt.localeCompare(a.createdAt))).sort((a,b)=>b[0].updatedAt.localeCompare(a[0].updatedAt));
  },[versions]);
  const filtered=projects.filter(p=>p.some(v=>`${v.name} ${v.note} ${v.label}`.toLowerCase().includes(query.trim().toLowerCase())));
  const activeVersions=selected?projects.find(p=>p[0].projectId===selected.projectId)??[]:[];
  const refresh=useCallback(async()=>{try{const {versions:items}=await request<{versions:ModelVersion[]}>();setVersions(items);setSelectedId(id=>items.some(v=>v.id===id)?id:items[0]?.id??"");setError("")}catch(e){setError(message(e))}finally{setLoading(false)}},[]);
  useEffect(()=>{void refresh()},[refresh]);
  useEffect(()=>{
    if(!selected)return;
    const controller=new AbortController();
    // Keep stale models off-screen while the new version is being downloaded.
    const id=requestAnimationFrame(()=>{setBuffer(null);setViewError("");setViewProgress(0);
      void downloadVersion(selected,controller.signal,setViewProgress).then(value=>{if(!controller.signal.aborted)setBuffer(value)}).catch(e=>{if(!controller.signal.aborted)setViewError(message(e))})
    });
    return()=>{cancelAnimationFrame(id);controller.abort()}
  // Metadata edits do not change bytes; only a new version ID starts a download.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[selectedId]);
  useEffect(()=>()=>uploadCancel.current?.abort(),[]);
  function show(next:Modal){
    setFormError("");setProgress(0);setFile(null);
    setName(next==="new"?"":selected?.name??"");setNote(next==="edit"?selected?.note??"":"");
    setLabel(next==="edit"?selected?.label??"":next==="version"?`Versión ${activeVersions.length+1}`:"Versión 1");setModal(next);
  }
  function close(){if(!busy)setModal(null)}
  function choose(f:File|null){
    setFile(null);setFormError("");
    if(!f)return;
    if(!/\.glb$/i.test(f.name)||!validSize(f.size)){setFormError("Selecciona un archivo .glb de hasta 64 MB.");return}
    setFile(f);if(!name&&modal==="new")setName(f.name.replace(/\.glb$/i,"").replace(/[_-]/g," "));
  }
  async function submit(e:FormEvent){
    e.preventDefault();if(busy)return;
    setFormError("");setBusy(true);setProgress(0);
    let id="";
    const controller=new AbortController();uploadCancel.current=controller;
    try{
      if(modal==="edit" && selected){
        await request("PATCH",{id:selected.id,name,note,label});await refresh();setModal(null);return;
      }
      if(modal==="delete" && selected){
        await request("DELETE",{id:selected.id});setBuffer(null);await refresh();setModal(null);return;
      }
      if(!file||!name.trim()||!label.trim())throw Error("Selecciona el archivo y completa los campos obligatorios.");
      const raw=await file.arrayBuffer();parseGlb(raw); // Refuse malformed/unsupported GLB before persistence.
      const created=await request<{id:string}>("POST",{action:"create",name,note,label,filename:file.name,size:file.size,projectId:modal==="version"?selected?.projectId:null},"",controller.signal);
      id=created.id;const count=Math.ceil(file.size/CHUNK_BYTES);
      for(let index=0;index<count;index++){
        const data=encode(new Uint8Array(raw,index*CHUNK_BYTES,Math.min(CHUNK_BYTES,file.size-index*CHUNK_BYTES)));
        await request("PUT",{id,index,data},"",controller.signal);setProgress(Math.round((index+1)*95/count));
      }
      await request("POST",{action:"finalize",id},"",controller.signal);id="";setProgress(100);
      await refresh();setSelectedId(created.id);setModal(null);
    }catch(e){if(id)await request("DELETE",{id}).catch(()=>undefined);setFormError(message(e))}
    finally{uploadCancel.current=null;setBusy(false)}
  }
  function saveFile(){if(!buffer||!selected)return;const url=URL.createObjectURL(new Blob([buffer],{type:"model/gltf-binary"})),a=document.createElement("a");a.href=url;a.download=selected.filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)}
  if(loading)return <ToolOpening/>;
  return <div className="space3d">
    <div className="space3d-titlebar"><div><h1>Mis espacios</h1><p>{projects.length} {projects.length===1?"proyecto":"proyectos"}</p></div><button className="space3d-primary" disabled={readOnly} onClick={()=>show("new")}><Plus size={19}/> Nuevo espacio</button></div>
    {error&&<div className="space3d-alert" role="alert">{error} <button onClick={()=>void refresh()}>Reintentar</button></div>}
    <div className="space3d-workspace">
      <aside className={selected?"space3d-library has-selection":"space3d-library"}>
        <label className="space3d-search"><Search size={17}/><input aria-label="Buscar espacios" placeholder="Buscar espacios…" value={query} onChange={e=>setQuery(e.target.value)}/></label>
        <div className="space3d-list">
          {filtered.map(group=><button type="button" key={group[0].projectId} className="space3d-item" aria-pressed={group[0].projectId===selected?.projectId} onClick={()=>{if(group[0].projectId!==selected?.projectId){setBuffer(null);setSelectedId(group[0].id)}}}>
            <span className="space3d-itemicon"><Box size={23}/></span><span className="space3d-itemtext"><strong>{group[0].name}</strong><small>{group.length} {group.length===1?"versión":"versiones"} · {date(group[0].updatedAt)}</small></span><ChevronDown size={16} className="space3d-item-chevron"/>
          </button>)}
          {!filtered.length&&<p className="space3d-listempty">{projects.length?"No hay resultados.":"Todavía no tienes espacios guardados."}</p>}
        </div>
      </aside>
      <section className="space3d-detail">
        {selected?<><div className="space3d-detailbar"><div className="space3d-detailname"><h2>{selected.name}</h2><p>{mb(selected.size)} · {selected.filename}</p></div>
          <div className="space3d-actions">
            <label className="space3d-version"><span className="sr-only">Versión del modelo</span><select value={selected.id} onChange={e=>{setBuffer(null);setSelectedId(e.target.value)}}>{activeVersions.map(v=><option key={v.id} value={v.id}>{v.label}</option>)}</select></label>
            <button type="button" aria-label="Subir nueva versión" title="Subir nueva versión" disabled={readOnly} onClick={()=>show("version")}><Upload size={19}/></button>
            <button type="button" aria-label="Editar proyecto y versión" title="Editar" disabled={readOnly} onClick={()=>show("edit")}><Pencil size={18}/></button>
            <button type="button" aria-label="Descargar GLB" title="Descargar GLB" disabled={!buffer} onClick={saveFile}><Download size={19}/></button>
            <button type="button" className="space3d-danger" aria-label="Eliminar versión" title="Eliminar versión" disabled={readOnly} onClick={()=>show("delete")}><Trash2 size={19}/></button>
          </div></div>
          {buffer?<ModelViewer key={selected.id} buffer={buffer}/>:<div className="space3d-viewerror" aria-live="polite">
            {viewError?<><Box size={34}/><strong>No se pudo abrir el modelo</strong><p>{viewError}</p><button className="space3d-secondary" onClick={()=>{setViewError("");void downloadVersion(selected,new AbortController().signal,setViewProgress).then(setBuffer).catch(e=>setViewError(message(e)))}}>Reintentar</button></>:<><Loader2 className="animate-spin" size={30}/><strong>Cargando modelo · {viewProgress}%</strong></>}</div>}
          {selected.note&&<div className="space3d-note">{selected.note}</div>}
          <div className="space3d-detailfoot"><span>GLB · {date(selected.createdAt)}</span><span>Desliza para girar · pellizca para acercar</span></div>
        </>:<div className="space3d-empty"><div className="space3d-emptyicon"><Box size={56} strokeWidth={1.35}/></div><h2>Tu biblioteca de espacios 3D</h2><p>Sube un modelo GLB generado a partir de tus fotos para guardarlo y explorarlo desde cualquier dispositivo.</p><button className="space3d-primary" disabled={readOnly} onClick={()=>show("new")}><FileUp size={19}/> Subir primer modelo</button></div>}
      </section>
    </div>
    {modal&&<div className="space3d-overlay" onClick={close}><section className="space3d-dialog" role="dialog" aria-modal="true" aria-labelledby="space3d-dialog-title" onClick={e=>e.stopPropagation()}>
      <header><h2 id="space3d-dialog-title">{modal==="new"?"Nuevo espacio":modal==="version"?"Nueva versión":modal==="edit"?"Editar datos":"Eliminar versión"}</h2><button aria-label="Cerrar" type="button" disabled={busy} onClick={close}><X size={21}/></button></header>
      <form onSubmit={submit}>
        {modal==="delete"?<p className="space3d-deletecopy">Se eliminará permanentemente <strong>{selected?.label}</strong> de <strong>{selected?.name}</strong>. Las demás versiones se conservan.</p>:<>
          <label>Nombre del espacio<input value={name} onChange={e=>setName(e.target.value)} required maxLength={100} disabled={busy||modal==="version"} placeholder="Ej. Gimnasio"/></label>
          <label>Nombre de la versión<input value={label} onChange={e=>setLabel(e.target.value)} required maxLength={80} disabled={busy}/></label>
          <label>Notas <span>(opcional)</span><textarea value={note} onChange={e=>setNote(e.target.value)} maxLength={1200} rows={2} placeholder="Detalles, cambios, medidas estimadas…" disabled={busy}/></label>
          {modal!=="edit"&&<div className="space3d-file" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(!busy)choose(e.dataTransfer.files[0]??null)}}>
            <input ref={uploadInput} type="file" accept=".glb,model/gltf-binary" onChange={e=>choose(e.target.files?.[0]??null)} hidden disabled={busy}/>
            <button type="button" disabled={busy} onClick={()=>uploadInput.current?.click()}><FileUp size={29}/><strong>{file?file.name:"Seleccionar archivo GLB"}</strong><small>{file?mb(file.size):"Hasta 64 MB · arrastra aquí o selecciona"}</small></button>
          </div>}
        </>}
        {formError&&<p className="space3d-alert" role="alert">{formError}</p>}
        {busy&&modal!=="edit"&&modal!=="delete"&&<div className="space3d-progress"><progress value={progress} max={100}/><span>Guardando · {progress}%</span></div>}
        <div className="space3d-dialogbuttons"><button className="space3d-secondary" type="button" disabled={busy} onClick={close}>Cancelar</button><button type="submit" className={modal==="delete"?"space3d-delete":"space3d-primary"} disabled={busy||(modal!=="edit"&&modal!=="delete"&&!file)}>{busy?<Loader2 size={19} className="animate-spin"/>:null}{modal==="delete"?"Eliminar":modal==="edit"?"Guardar cambios":"Guardar modelo"}</button></div>
      </form>
    </section></div>}
  </div>
}
