"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, CalendarRange, ChevronDown, ChevronLeft, ChevronRight, CircleAlert, RefreshCw, SlidersHorizontal, Tags, UsersRound, X } from "lucide-react";
import { ToolOpening } from "@/components/ToolOpening";
import { CalendarEditors, type Editor } from "./CalendarEditors";
import { addDays, formatDate, members, monthStart, moveMonth, nextSundayReview, today, weekday, weekStart, weekSummary, type FamilyCalendar } from "./model";
import { AgendaDay, MonthGrid, PageStepper, shortDate, WeekRows } from "./CalendarViews";
import { downloadSundayReview } from "./exportCalendar";
import { PushPreference } from "./PushPreference";
import "./calendar.css";

const endpoint = "/api/family-calendar";
type View = "day" | "week" | "month";
const viewLabels = { day: "Día", week: "Semana", month: "Mes" } as const;
const views = ["week", "month", "day"] as const;

function OptionsDialog({ close, children }: { close: () => void; children: React.ReactNode }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = box.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  return <dialog ref={box} className="fc-dialog" aria-labelledby="fc-options-title"
    onCancel={(event) => { event.preventDefault(); close(); }}>
    <div className="fc-dialog-shell">
      <header className="fc-dialog-head"><h2 id="fc-options-title">Avisos y permisos</h2>
        <button type="button" className="fc-icon" aria-label="Cerrar" onClick={close}><X size={19} /></button></header>
      <section className="fc-options" aria-label="Avisos y permisos">{children}</section>
    </div>
  </dialog>;
}

export function FamilyCalendarModule() {
  const [current, setCurrent] = useState(today);
  const [anchor, setAnchor] = useState(today);
  const [view, setView] = useState<View>("week");
  const [sectionPage, setSectionPage] = useState<number | null>(null);
  const [space, setSpace] = useState(670);
  const workspace = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<FamilyCalendar | null>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [highlightOffice, setHighlightOffice] = useState(false);
  const [showOptions, setShowOptions] = useState(false);
  const [showLeave, setShowLeave] = useState(false);
  const [leave, setLeave] = useState<{ key: string; dates: string[]; error: string }>();
  const [reviewError, setReviewError] = useState("");
  const ready = !!data;
  useEffect(() => {
    const root = workspace.current;
    if (!ready || !root) return;
    const observe = new ResizeObserver(([entry]) => setSpace(Math.floor(entry.contentRect.height)));
    observe.observe(root);
    return () => observe.disconnect();
  }, [ready]);
  function show(next: View, key = anchor) {
    setSectionPage(null);
    setAnchor(key);
    setView(next);
  }
  const first = view === "day" ? anchor : view === "week" ? weekStart(anchor) : monthStart(anchor);
  const last = view === "day" ? anchor : view === "week" ? addDays(first, 6) : addDays(moveMonth(first, 1), -1);
  const leaveKey = first + ":" + last;
  const leaveDays = new Set(showLeave && leave?.key === leaveKey ? leave.dates : []);
  useEffect(() => {
    if (!showLeave) return;
    const controller = new AbortController();
    fetch(`/api/family-calendar/leave?from=${first}&to=${last}`, { cache: "no-store", signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(res.status === 401 || res.status === 403 ? "No tienes acceso al planificador de permisos en esta sesión." : "No se pudieron consultar los permisos.");
        const payload = await res.json() as { days: { date: string; person: string }[] };
        if (!controller.signal.aborted) setLeave({ key: leaveKey, dates: payload.days.filter((d) => d.person === "daniel").map((d) => d.date), error: "" });
      })
      .catch((e: Error) => { if (!controller.signal.aborted) setLeave({ key: leaveKey, dates: [], error: e.message }); });
    return () => controller.abort();
  }, [showLeave, first, last, leaveKey]);

  const generation = useRef(0);
  const config = useRef<HTMLDetailsElement>(null);
  const reload = useCallback(async (signal?: AbortSignal) => {
    const request = ++generation.current;
    try {
      const response = await fetch(endpoint, { cache: "no-store", signal });
      if (!response.ok) throw new Error();
      const next = await response.json() as FamilyCalendar;
      if (!signal?.aborted && request === generation.current) { setData(next); setLoadError(""); }
    } catch {
      if (!signal?.aborted && request === generation.current) setLoadError("No se pudo actualizar el calendario.");
    }
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => { if (!controller.signal.aborted) void reload(controller.signal); });
    return () => controller.abort();
  }, [reload]);
  useEffect(() => {
    if (editor) return;
    let controller: AbortController | undefined;
    function resume() {
      if (document.visibilityState !== "visible") return;
      setCurrent(today());
      controller?.abort();
      controller = new AbortController();
      void reload(controller.signal);
    }
    document.addEventListener("visibilitychange", resume);
    return () => { controller?.abort(); document.removeEventListener("visibilitychange", resume); };
  }, [editor, reload]);

  async function save(next: FamilyCalendar) {
    generation.current++;
    setSaving(true);
    setSaveError("");
    try {
      const response = await fetch(endpoint, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(next) });
      const result = await response.json();
      if (!response.ok) { setSaveError(result.error || "No se pudo guardar."); return false; }
      setData(result);
      setLoadError("");
      return true;
    } catch {
      setSaveError("No se pudo guardar. Comprueba la conexión e inténtalo otra vez.");
      return false;
    } finally { setSaving(false); }
  }
  useEffect(() => {
    function closeOutside(event: PointerEvent) {
      if (config.current?.open && event.target instanceof Node && !config.current.contains(event.target)) config.current.open = false;
    }
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, []);

  function open(next: Editor) {
    if (config.current) config.current.open = false;
    setSaveError("");
    setEditor(next);
  }
  async function refresh() {
    setRefreshing(true);
    try { await reload(); } finally { setRefreshing(false); }
  }
  if (!data) return loadError ? <div className="fc-shell"><p className="fc-error" role="alert">{loadError}</p><button className="fc-soft" onClick={refresh} disabled={refreshing}>{refreshing ? "Actualizando…" : "Reintentar"}</button></div> : <ToolOpening />;
  const start = weekStart(anchor);
  const month = monthStart(anchor);
  const { pickups, office } = weekSummary(data, start, current);
  const both = office.filter((day) => !leaveDays.has(day));
  const sunday = nextSundayReview(data, current);
  const review = sunday === current;
  const blank = members.every((p) => !data.schedules[p].length && !Object.keys(data.overrides[p]).length);
  function navigate(step: number) {
    // Stay on a supported range and avoid an invalid calendar at either bound.
    const next = view === "month" ? moveMonth(anchor, step) : addDays(anchor, view === "week" ? step * 7 : step);
    if (next >= "1901-01-01" && next <= "2198-12-31") show(view, next);
  }
  const maxWeek = space >= 472 ? 7 : Math.min(7, Math.max(2, Math.floor((space - 173) / 44)));
  const weekPages = Math.ceil(7 / maxWeek);
  const weekChunk = Math.ceil(7 / weekPages);
  const weekPage = Math.min(sectionPage ?? Math.floor(weekday(anchor) / weekChunk), weekPages - 1);
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(start, i)).slice(weekPage * weekChunk, (weekPage + 1) * weekChunk);
  const totalMonthRows = Math.ceil((weekday(month) + Number(addDays(moveMonth(month, 1), -1).slice(8))) / 7);
  const maxMonth = space >= 450 ? 6 : Math.max(2, Math.floor((space - 181) / 44));
  const monthPages = Math.ceil(totalMonthRows / maxMonth);
  const monthChunk = Math.ceil(totalMonthRows / monthPages);
  const monthPage = Math.min(sectionPage ?? Math.floor((weekday(month) + Number(anchor.slice(8)) - 1) / (7 * monthChunk)), monthPages - 1);
  const monthOffset = monthPage * monthChunk;
  return <div className="fc-shell fc-compact" ref={workspace}>
    <div className="fc-toolbar">
      <div className="fc-segment" role="group" aria-label="Vista del calendario">
        {views.map((v) => <button key={v} type="button" aria-pressed={view === v} onClick={() => show(v)}>{viewLabels[v]}</button>)}
      </div>
      <details className="fc-config" ref={config} onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
      }} onKeyDown={(event) => {
        if (event.key === "Escape") { event.currentTarget.open = false; event.currentTarget.querySelector("summary")?.focus(); }
      }}>
        <summary className="fc-soft"><SlidersHorizontal size={16} /> Configuración <ChevronDown size={14} /></summary>
        <div className="fc-config-menu">
          <button type="button" onClick={() => open({ kind: "schedule", person: "daniel", day: current })}><CalendarRange size={16} /> Horario habitual</button>
          <button type="button" onClick={() => open({ kind: "types" })}><Tags size={16} /> Tipos de día</button>
          <button type="button" onClick={() => { if (config.current) config.current.open = false; setShowOptions(true); }}><Bell size={16} /> Avisos y permisos</button>
          <button type="button" disabled={refreshing} onClick={() => { if (config.current) config.current.open = false; void refresh(); }}><RefreshCw size={16} /> {refreshing ? "Actualizando…" : "Actualizar"}</button>
        </div>
      </details>
    </div>
    {showOptions && <OptionsDialog close={() => setShowOptions(false)}>
      <label className="fc-check"><input type="checkbox" checked={showLeave} onChange={(e) => setShowLeave(e.target.checked)} /> Mostrar mis permisos de nacimiento</label>
      {showLeave && leave?.key !== leaveKey && <p className="fc-hint" role="status">Consultando permisos…</p>}
      {showLeave && leave?.key === leaveKey && <p className={leave.error ? "fc-error" : "fc-hint"}>{leave.error || (leave.dates.length ? "Permisos visibles en el calendario, sin copiarlos." : "No hay bloques de permiso guardados en estas fechas.")}</p>}
      {sunday ? <div>
        <button type="button" className="fc-soft" onClick={() => { setReviewError(""); try { downloadSundayReview(sunday); } catch (e) { setReviewError(e instanceof Error ? e.message : "No se pudo exportar el aviso."); } }}><Bell size={16} /> Añadir aviso del domingo</button>
        <p className="fc-hint">Hay una recogida sin cubrir la semana siguiente. El aviso .ics se activa al importarlo, no se actualiza si cambia el calendario.</p>
      </div> : <p className="fc-hint">Sin recogidas pendientes la semana siguiente; no hace falta un aviso.</p>}
      <PushPreference />
      {reviewError && <p className="fc-error" role="alert">{reviewError}</p>}
    </OptionsDialog>}
    <section className="fc-panel" aria-label="Calendario familiar">
      <div className="fc-navigation">
        <button type="button" className="fc-icon" aria-label={view === "week" ? "Semana anterior" : view === "month" ? "Mes anterior" : "Día anterior"} onClick={() => navigate(-1)}><ChevronLeft size={20} /></button>
        <div className="fc-period">
          <h1>{view === "week" ? `${shortDate(start)} – ${shortDate(addDays(start, 6))}` : view === "month" ? formatDate(month, { month: "long", year: "numeric" }) : formatDate(anchor, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</h1>
          {view === "week" && <small>{start.slice(0, 4)}{start.slice(0, 4) !== addDays(start, 6).slice(0, 4) ? ` / ${addDays(start, 6).slice(0, 4)}` : ""}</small>}
        </div>
        <button type="button" className="fc-icon" aria-label={view === "week" ? "Semana siguiente" : view === "month" ? "Mes siguiente" : "Día siguiente"} onClick={() => navigate(1)}><ChevronRight size={20} /></button>
        <button type="button" className="fc-soft fc-today" onClick={() => { const key = today(); setCurrent(key); show(view, key); }}>Hoy</button>
      </div>
      {view === "week" && (both.length > 0 || pickups.length > 0 || review) && <div className="fc-summary" aria-label="Resumen de coordinación">
        {pickups.length > 0 && <button className="fc-overlap fc-pending" type="button" onClick={() => show("day", pickups[0])}>
          <CircleAlert size={16} /><b>{pickups.length === 1 ? "1 recogida sin cubrir" : `${pickups.length} recogidas sin cubrir`}</b>
        </button>}
        {both.length > 0 && <button className="fc-overlap" type="button" aria-pressed={highlightOffice} onClick={() => setHighlightOffice(!highlightOffice)}>
          <UsersRound size={17} aria-hidden="true" /><span><b>Ambos en oficina</b> · {both.length}</span>
        </button>}
        {review && <button className="fc-overlap fc-pending" type="button" onClick={() => { show("week", addDays(current, 1)); setShowOptions(true); }}><Bell size={16} /> Revisar la próxima semana</button>}
      </div>}
      {blank && view === "week" && <div className="fc-empty"><CalendarRange size={19} aria-hidden="true" /><p><button className="fc-text-action" type="button" onClick={() => open({ kind: "schedule", person: "daniel", day: current })}>Configurar la semana</button> · Para cambiar un día, toca su ficha.</p></div>}
      {view === "week" && <>
        <WeekRows data={data} days={weekDays} current={current} open={open} openAgenda={(day) => show("day", day)} leaveDays={leaveDays} highlightOffice={highlightOffice} />
        <PageStepper page={weekPage} count={weekPages} label="Días de la semana" onChange={setSectionPage} />
      </>}
      {view === "month" && <>
        <MonthGrid data={data} start={addDays(weekStart(month), monthOffset * 7)} month={month}
          rows={Math.min(monthChunk, totalMonthRows - monthOffset)} current={current} leaveDays={leaveDays} open={(day) => show("day", day)} />
        <PageStepper page={monthPage} count={monthPages} label="Semanas del mes" onChange={setSectionPage} />
      </>}
      {view === "day" && <AgendaDay data={data} day={anchor} open={open} leaveDays={leaveDays}
        perPage={Math.max(1, Math.min(12, Math.floor((space - 315) / 58)))} page={sectionPage ?? 0} setPage={setSectionPage} />}
    </section>
    {loadError && <p className="fc-error" role="alert">{loadError}</p>}
    {editor && <CalendarEditors editor={editor} data={data} close={() => setEditor(null)} save={save} saving={saving} error={saveError} />}
  </div>;
}
