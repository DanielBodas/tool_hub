"use client";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Box, Download, FileUp, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { ToolOpening } from "@/components/ToolOpening";
import { CHUNK_BYTES, validSize, validateGlbHeader, type ModelVersion } from "./model";
import { parseGlb } from "./geometry";
import { ModelViewer } from "./ModelViewer";
import "./workspace.css";

const endpoint = "/api/space-3d";
type Modal = "upload" | "edit" | "delete" | null;
type Library = { versions: ModelVersion[]; nextVersions: Record<string, number> };
type ViewState = { id: string; buffer: ArrayBuffer | null; progress: number; error: string };
const emptyView: ViewState = { id: "", buffer: null, progress: 0, error: "" };
const mb = (n: number) => `${(n / 1024 / 1024).toLocaleString("es-ES", { maximumFractionDigits: 1 })} MB`;
const date = (s: string) => new Date(s).toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" });
const versionLabel = (v: ModelVersion) => `Versión ${v.versionNumber}`;
function message(e: unknown) { return e instanceof Error ? e.message : "No se pudo completar la operación."; }
async function requestWith<T>(scopedFetch: typeof fetch, method = "GET", body?: object, query = "", signal?: AbortSignal): Promise<T> {
  const r = await scopedFetch(endpoint + query, {
    method, signal, cache: "no-store",
    ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {})
  });
  const data = await r.json().catch(() => ({ error: "Respuesta no válida del servidor." }));
  if (!r.ok) throw Error(data.error || "No se pudo completar la operación.");
  return data as T;
}
function encode(data: Uint8Array) {
  let str = "";
  for (let i = 0; i < data.length; i += 16384) str += String.fromCharCode(...data.subarray(i, i + 16384));
  return btoa(str);
}
async function downloadVersionWith(scopedFetch: typeof fetch, version: ModelVersion, signal: AbortSignal, progress: (n: number) => void) {
  const out = new Uint8Array(version.size), count = Math.ceil(version.size / CHUNK_BYTES);
  for (let index = 0; index < count; index++) {
    const { data } = await requestWith<{ data: string }>(scopedFetch, "GET", undefined, `?id=${version.id}&chunk=${index}`, signal);
    const raw = atob(data), expected = Math.min(CHUNK_BYTES, version.size - index * CHUNK_BYTES);
    if (raw.length !== expected) throw Error("El archivo guardado está incompleto.");
    for (let i = 0; i < raw.length; i++) out[index * CHUNK_BYTES + i] = raw.charCodeAt(i);
    progress(Math.round((index + 1) * 100 / count));
  }
  if (!validateGlbHeader(out, version.size)) throw Error("El archivo guardado no es GLB válido.");
  return out.buffer;
}
export function Space3DModule() {
  const { scopedFetch, readOnly } = useWorkspace();
  const request = useCallback(<T,>(method = "GET", body?: object, query = "", signal?: AbortSignal) =>
    requestWith<T>(scopedFetch, method, body, query, signal), [scopedFetch]);
  const [library, setLibrary] = useState<Library>({ versions: [], nextVersions: {} });
  const [loading, setLoading] = useState(true), [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState(""), [view, setView] = useState<ViewState>(emptyView), [attempt, setAttempt] = useState(0);
  const [modal, setModal] = useState<Modal>(null), [target, setTarget] = useState(""), [name, setName] = useState(""), [note, setNote] = useState("");
  const [file, setFile] = useState<File | null>(null), [busy, setBusy] = useState(false), [progress, setProgress] = useState(0), [formError, setFormError] = useState("");
  const uploadInput = useRef<HTMLInputElement>(null), uploadCancel = useRef<AbortController | null>(null);
  const selected = library.versions.find(v => v.id === selectedId);
  const projects = useMemo(() => {
    const groups = new Map<string, ModelVersion[]>();
    for (const v of library.versions) {
      const group = groups.get(v.projectId) ?? [];
      group.push(v);
      groups.set(v.projectId, group);
    }
    return [...groups.values()].map(g => g.sort((a,b) => b.versionNumber - a.versionNumber))
      .sort((a,b) => a[0].name.localeCompare(b[0].name, "es"));
  }, [library.versions]);
  const activeVersions = selected ? projects.find(p => p[0].projectId === selected.projectId) ?? [] : [];
  const buffer = view.id === selectedId ? view.buffer : null;
  const refresh = useCallback(async (signal?: AbortSignal) => {
    try {
      const items = await request<Library>("GET", undefined, "", signal);
      if (signal?.aborted) return;
      setLibrary(items);
      // A catalog refresh must never choose a model on the user's behalf.
      setSelectedId(id => items.versions.some(v => v.id === id) ? id : "");
      setError("");
    } catch (e) { if (!signal?.aborted) setError(message(e)); }
    finally { if (!signal?.aborted) setLoading(false); }
  }, [request]);
  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => { if (!controller.signal.aborted) void refresh(controller.signal); });
    return () => controller.abort();
  }, [refresh]);
  const selectedRef = useRef(selected);
  const uploaded = useRef<string | null>(null);
  useEffect(() => { selectedRef.current = selected; }, [selected]);
  useEffect(() => {
    const version = selectedRef.current;
    if (!selectedId || !version || version.id !== selectedId) return;
    if (uploaded.current === selectedId) { uploaded.current = null; return; }
    const controller = new AbortController();
    const update = (patch: Partial<ViewState>) => {
      if (!controller.signal.aborted && (!uploaded.current || uploaded.current === version.id)) setView(current => ({ ...(current.id === version.id ? current : { ...emptyView, id: version.id }), ...patch }));
    };
    void downloadVersionWith(scopedFetch, version, controller.signal, progress => update({ progress }))
      .then(value => update({ buffer: value, progress: 100 })).catch(e => update({ error: message(e) }));
    return () => controller.abort();
  }, [selectedId, attempt, scopedFetch]);
  useEffect(() => () => uploadCancel.current?.abort(), []);
  function select(id: string) {
    if (id === selectedId) return;
    setView(emptyView);
    setSelectedId(id);
  }
  function show(next: Modal, projectId = "") {
    if (readOnly) return;
    setFormError(""); setProgress(0); setFile(null);
    setTarget(projectId);
    setName(next === "edit" ? selected?.name ?? "" : "");
    setNote(next === "edit" ? selected?.note ?? "" : "");
    setModal(next);
  }
  function close() { if (!busy) setModal(null); }
  function choose(f: File | null) {
    setFile(null); setFormError("");
    if (!f) return;
    if (!/\.glb$/i.test(f.name) || !validSize(f.size)) { setFormError("Selecciona un archivo .glb de hasta 64 MB."); return; }
    setFile(f);
    if (!name && !target) setName(f.name.replace(/\.glb$/i, "").replace(/[_-]/g, " ").slice(0,100));
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || readOnly) return;
    setFormError(""); setBusy(true); setProgress(0);
    let id = "";
    const controller = new AbortController();
    uploadCancel.current = controller;
    try {
      if (modal === "edit" && selected) {
        await request("PATCH", { id: selected.id, name, note });
        await refresh(); setModal(null); return;
      }
      if (modal === "delete" && selected) {
        await request("DELETE", { id: selected.id });
        select(""); await refresh(); setModal(null); return;
      }
      if (!file || (!target && !name.trim())) throw Error("Selecciona el archivo y el espacio.");
      const raw = await file.arrayBuffer();
      parseGlb(raw); // Refuse malformed/unsupported GLB before persistence.
      const created = await request<{ id: string; versionNumber: number }>("POST", {
        action: "create", name, note, filename: file.name, size: file.size, projectId: target || null
      }, "", controller.signal);
      id = created.id;
      const count = Math.ceil(file.size / CHUNK_BYTES);
      for (let index = 0; index < count; index++) {
        const data = encode(new Uint8Array(raw, index * CHUNK_BYTES, Math.min(CHUNK_BYTES, file.size - index * CHUNK_BYTES)));
        await request("PUT", { id, index, data }, "", controller.signal);
        setProgress(Math.round((index + 1) * 95 / count));
      }
      await request("POST", { action: "finalize", id }, "", controller.signal);
      id = ""; setProgress(100);
      // Saving a model is explicit intent to view it; reuse the uploaded bytes
      // rather than immediately downloading them from storage.
      await refresh();
      uploaded.current = created.id;
      setView({ id: created.id, buffer: raw, progress: 100, error: "" });
      setSelectedId(created.id); setModal(null);
    } catch (e) {
      if (id) await request("DELETE", { id }).catch(() => undefined);
      setFormError(message(e));
      if (modal === "upload") await refresh();
    } finally { uploadCancel.current = null; setBusy(false); }
  }
  function saveFile() {
    if (!buffer || !selected) return;
    const url = URL.createObjectURL(new Blob([buffer], { type: "model/gltf-binary" })), a = document.createElement("a");
    a.href = url; a.download = selected.filename; a.click(); setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  const nextVersion = target ? library.nextVersions[target] ?? ((projects.find(p => p[0].projectId === target)?.[0].versionNumber ?? 0) + 1) : 1;
  if (loading) return <ToolOpening />;
  return <div className="space3d">
    <div className="space3d-toolbar">
      <label className="space3d-picker space3d-project-picker">
        <Box size={19} aria-hidden="true"/>
        <select aria-label="Seleccionar espacio" value={selected?.projectId ?? ""} onChange={e => select(projects.find(p => p[0].projectId === e.target.value)?.[0].id ?? "")}>
          <option value="">Seleccionar espacio…</option>
          {projects.map(group => <option key={group[0].projectId} value={group[0].projectId}>{group[0].name}</option>)}
        </select>
      </label>
      <label className="space3d-picker space3d-version-picker">
        <select aria-label="Versión del modelo" disabled={!selected} value={selected?.id ?? ""} onChange={e => select(e.target.value)}>
          {!selected && <option value="">Versión</option>}
          {activeVersions.map(v => <option key={v.id} value={v.id}>{versionLabel(v)}</option>)}
        </select>
      </label>
      {!readOnly && <button className="space3d-primary space3d-upload" type="button" onClick={() => show("upload", selected?.projectId ?? "")} aria-label="Subir modelo"><Plus size={19}/> <span>Subir</span></button>}
      {selected && <div className="space3d-actions">
        <button type="button" aria-label="Vaciar visor" title="Vaciar visor" onClick={() => select("")}><X size={19}/></button>
        {!readOnly && <button type="button" aria-label="Editar espacio y notas" title="Editar" onClick={() => show("edit")}><Pencil size={18}/></button>}
        <button type="button" aria-label="Descargar GLB" title="Descargar GLB" disabled={!buffer} onClick={saveFile}><Download size={19}/></button>
        {!readOnly && <button type="button" className="space3d-danger" aria-label="Eliminar versión" title="Eliminar versión" onClick={() => show("delete")}><Trash2 size={19}/></button>}
      </div>}
    </div>
    {error && <div className="space3d-alert" role="alert">{error} <button type="button" onClick={() => void refresh()}>Reintentar</button></div>}
    <section className="space3d-stage" aria-label="Espacio de visualización">
      {!selected ? <div className="space3d-empty">
        <Box size={35} strokeWidth={1.2} aria-hidden="true"/>
        <strong>{projects.length ? "Selecciona un espacio" : "No hay espacios guardados"}</strong>
        {!projects.length && !readOnly && <button className="space3d-secondary" type="button" onClick={() => show("upload")}><FileUp size={17}/> Subir modelo GLB</button>}
      </div> : buffer ? <ModelViewer key={selected.id} buffer={buffer}/> : <div className="space3d-viewerror" aria-live="polite">
        {view.id === selectedId && view.error ? <><Box size={34}/><strong>No se pudo abrir el modelo</strong><p>{view.error}</p><button className="space3d-secondary" onClick={() => { setView(emptyView); setAttempt(n => n + 1); }}>Reintentar</button></>
          : <><Loader2 className="animate-spin" size={30}/><strong>Cargando modelo · {view.id === selectedId ? view.progress : 0}%</strong></>}
      </div>}
    </section>
    {selected && <div className="space3d-status"><span title={selected.filename}>{selected.filename} · {mb(selected.size)}</span><span>{date(selected.createdAt)}</span>{selected.note && <button type="button" className="space3d-note-trigger" onClick={() => { setName(selected.name); setNote(selected.note); setFormError(""); setModal("edit"); }}>Notas</button>}</div>}
    {modal && <div className="space3d-overlay" onClick={close}><section className="space3d-dialog" role="dialog" aria-modal="true" aria-labelledby="space3d-dialog-title" onClick={e => e.stopPropagation()}>
      <header><h2 id="space3d-dialog-title">{modal === "upload" ? "Subir modelo" : modal === "edit" ? "Datos del espacio" : "Eliminar versión"}</h2><button aria-label="Cerrar" type="button" disabled={busy} onClick={close}><X size={21}/></button></header>
      <form onSubmit={submit}>
        {modal === "delete" ? <p className="space3d-deletecopy">Se eliminará permanentemente <strong>{selected && versionLabel(selected)}</strong> de <strong>{selected?.name}</strong>. Las demás versiones se conservan.</p> : <>
          {modal === "upload" && <label>Espacio de destino<select value={target} onChange={e => setTarget(e.target.value)} disabled={busy}>
            <option value="">Crear nuevo espacio</option>
            {projects.map(g => <option key={g[0].projectId} value={g[0].projectId}>{g[0].name}</option>)}
          </select></label>}
          {(modal === "edit" || !target) && <label>Nombre del espacio<input value={name} onChange={e => setName(e.target.value)} required maxLength={100} disabled={busy || readOnly} placeholder="Ej. Gimnasio"/></label>}
          <div className="space3d-version-auto"><span>Versión</span><strong>{modal === "edit" ? selected && versionLabel(selected) : `Versión ${nextVersion}`}</strong>{modal === "upload" && <small>Automática</small>}</div>
          <label>Notas (opcional)<textarea value={note} onChange={e => setNote(e.target.value)} maxLength={1200} rows={2} placeholder="Detalles, cambios, medidas estimadas…" disabled={busy || readOnly}/></label>
          {modal === "upload" && <div className="space3d-file" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); if (!busy) choose(e.dataTransfer.files[0] ?? null); }}>
            <input ref={uploadInput} type="file" accept=".glb,model/gltf-binary" onChange={e => choose(e.target.files?.[0] ?? null)} hidden disabled={busy}/>
            <button type="button" disabled={busy} onClick={() => uploadInput.current?.click()}><FileUp size={25}/><strong>{file ? file.name : "Seleccionar archivo GLB"}</strong><small>{file ? mb(file.size) : "Hasta 64 MB"}</small></button>
          </div>}
        </>}
        {formError && <p className="space3d-alert" role="alert">{formError}</p>}
        {busy && modal === "upload" && <div className="space3d-progress"><progress value={progress} max={100}/><span>Guardando · {progress}%</span></div>}
        <div className="space3d-dialogbuttons"><button className="space3d-secondary" type="button" disabled={busy} onClick={close}>{readOnly ? "Cerrar" : "Cancelar"}</button>{!readOnly && <button type="submit" className={modal === "delete" ? "space3d-delete" : "space3d-primary"} disabled={busy || (modal === "upload" && !file)}>{busy && <Loader2 size={19} className="animate-spin"/>}{modal === "delete" ? "Eliminar" : modal === "edit" ? "Guardar cambios" : "Guardar modelo"}</button>}</div>
      </form>
    </section></div>}
  </div>;
}
