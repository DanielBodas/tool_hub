"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, CalendarHeart, CalendarRange, ChevronDown, ChevronLeft, ChevronRight, CircleAlert, Plus, RefreshCw, SlidersHorizontal, Tags, UsersRound } from "lucide-react";
import { ToolOpening } from "@/components/ToolOpening";
import { CalendarEditors, type Editor } from "./CalendarEditors";
import { addDays, coordinationFor, formatDate, members, monthStart, moveMonth, names, nextSundayReview, planFor, today, typeLabel, weekday, weekStart, weekSummary, type FamilyCalendar } from "./model";
import { StatusIcon } from "./visuals";
import { downloadSundayReview } from "./exportCalendar";
import { PushPreference } from "./PushPreference";
import "./calendar.css";

const endpoint = "/api/family-calendar";
type View = "week" | "month";
const shortDate = (key: string) => formatDate(key, { day: "numeric", month: "short" });

function WeekRows({ data, start, current, open, leaveDays, highlightOffice }: {
  data: FamilyCalendar; start: string; current: string; open: (editor: Editor) => void;
  leaveDays: ReadonlySet<string>; highlightOffice: boolean;
}) {
  return <div className="fc-week">
    <div className="fc-week-head" aria-hidden="true"><span>Día</span>{members.map((p) => <span key={p} data-person={p}><i className="fc-dot" />{names[p]}</span>)}</div>
    {Array.from({ length: 7 }, (_, i) => addDays(start, i)).map((day) => {
      const both = !leaveDays.has(day) && members.every((p) => {
        const plan = planFor(data, p, day);
        return plan.status === "office" && !plan.tentative;
      });
      const { pickup, events } = coordinationFor(data, day);
      const extras = !!pickup || events.length > 0 || leaveDays.has(day);
      return <div className="fc-day" key={day} data-weekend={weekday(day) > 4 || undefined} data-today={day === current || undefined} data-office={highlightOffice && both || undefined}>
        <button type="button" className="fc-date" aria-label={`Coordinar ${shortDate(day)}`} aria-current={day === current ? "date" : undefined}
          onClick={() => open({ kind: "coordinate", day })}>
          <span>{formatDate(day, { weekday: "short" }).replace(".", "")}</span>
          <strong>{Number(day.slice(8))}</strong>
          {day === current ? <small>Hoy</small> : <Plus size={10} aria-hidden="true" />}
        </button>
        {members.map((p) => {
          const { status, note, tentative } = planFor(data, p, day);
          const label = status ? typeLabel(status, data.dayTypes) : "Sin plan";
          return <button type="button" className="fc-plan" key={p} data-person={p} data-status={status || undefined} data-tentative={tentative || undefined}
            aria-label={`${names[p]}, ${shortDate(day)}: ${label}${tentative ? " por confirmar" : ""}${note ? ". " + note : ""}`}
            onClick={() => open({ kind: "day", person: p, day })}>
            <span className="fc-plan-status"><StatusIcon status={status} types={data.dayTypes} /><span>{label}</span></span>
            {tentative && <span className="fc-note fc-tentative">Por confirmar</span>}
            {note && <span className="fc-note" title={note}>{note}</span>}
          </button>;
        })}
        {extras && <div className="fc-extras">
          {pickup && <button type="button" data-pending={pickup === "pending" || undefined} onClick={() => open({ kind: "coordinate", day })}>
            <UsersRound size={15} /> Recogida · {pickup === "pending" ? "Por asignar" : names[pickup]}</button>}
          {events.map((item) => <button key={item.id} type="button" onClick={() => open({ kind: "coordinate", day })}>
            <CalendarRange size={15} /> {item.time && <b>{item.time}</b>}<span>{item.title}<small> · {item.audience === "both" ? "Ambos" : names[item.audience]}</small></span></button>)}
          {leaveDays.has(day) && <span className="fc-leave-chip"><CalendarHeart size={15} /> Daniel · Permiso de nacimiento <small>Solo lectura</small></span>}
        </div>}
        {both && <span className="fc-sr">Ambos en oficina</span>}
      </div>;
    })}
  </div>;
}

function MonthGrid({ data, month, current, open, leaveDays }: { data: FamilyCalendar; month: string; current: string; open: (day: string) => void; leaveDays: ReadonlySet<string> }) {
  const offset = weekday(month);
  const days = Number(addDays(moveMonth(month, 1), -1).slice(8));
  return <>
    <div className="fc-month">
      {["L", "M", "X", "J", "V", "S", "D"].map((label) => <span key={label} className="fc-day-letter" aria-hidden="true">{label}</span>)}
      {Array.from({ length: offset }, (_, i) => <span key={`pad${i}`} />)}
      {Array.from({ length: days }, (_, i) => addDays(month, i)).map((day) => {
        const plans = members.map((p) => planFor(data, p, day));
        const extra = coordinationFor(data, day);
        const more = extra.events.length || extra.pickup || leaveDays.has(day);
        return <button key={day} className="fc-month-day" type="button" aria-current={day === current ? "date" : undefined}
          aria-label={`${shortDate(day)} · ${plans.map((plan, i) => names[members[i]] + ": " + (plan.status ? typeLabel(plan.status, data.dayTypes) + (plan.tentative ? " por confirmar" : "") : "Sin plan")).join(", ")}${more ? "; con coordinación o permisos" : ""}`}
          onClick={() => open(day)}>
          <span>{Number(day.slice(8))}</span>
          <span className="fc-month-pair" aria-hidden="true">{members.map((p, i) => {
            const status = plans[i].status;
            return <i key={p} data-person={p} data-status={status ?? undefined} data-tentative={plans[i].tentative || undefined}>
              {status && <StatusIcon status={status} types={data.dayTypes} />}
            </i>;
          })}</span>
          {more && <span aria-hidden="true" className="fc-extra-dot" data-pending={extra.pickup === "pending" || undefined} />}
        </button>;
      })}
    </div>
    <div className="fc-legend"><span data-person="daniel"><i className="fc-dot" />Daniel</span><span data-person="cristina"><i className="fc-dot" />Cristina</span><span className="fc-legend-note">Toca un día para abrir su semana</span></div>
  </>;
}

export function FamilyCalendarModule() {
  const [current, setCurrent] = useState(today);
  const [anchor, setAnchor] = useState(today);
  const [view, setView] = useState<View>("week");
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
  const first = view === "week" ? weekStart(anchor) : monthStart(anchor);
  const last = view === "week" ? addDays(first, 6) : addDays(moveMonth(first, 1), -1);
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
    const next = view === "week" ? addDays(anchor, step * 7) : moveMonth(anchor, step);
    if (next >= "1901-01-01" && next <= "2198-12-31") setAnchor(next);
  }
  return <div className="fc-shell">
    <div className="fc-toolbar">
      <div className="fc-segment" role="group" aria-label="Vista del calendario">
        <button type="button" aria-pressed={view === "week"} onClick={() => setView("week")}>Semana</button>
        <button type="button" aria-pressed={view === "month"} onClick={() => setView("month")}>Mes</button>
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
          <button type="button" onClick={() => { if (config.current) config.current.open = false; setShowOptions((shown) => !shown); }} aria-expanded={showOptions}><Bell size={16} /> Avisos y permisos</button>
        </div>
      </details>
    </div>
    {showOptions && <section className="fc-options" aria-label="Avisos y permisos">
      <label className="fc-check"><input type="checkbox" checked={showLeave} onChange={(e) => setShowLeave(e.target.checked)} /> Mostrar mis permisos de nacimiento</label>
      {showLeave && leave?.key !== leaveKey && <p className="fc-hint" role="status">Consultando permisos…</p>}
      {showLeave && leave?.key === leaveKey && <p className={leave.error ? "fc-error" : "fc-hint"}>{leave.error || (leave.dates.length ? "Permisos visibles en el calendario, sin copiarlos." : "No hay bloques de permiso guardados en estas fechas.")}</p>}
      {sunday ? <div>
        <button type="button" className="fc-soft" onClick={() => { setReviewError(""); try { downloadSundayReview(sunday); } catch (e) { setReviewError(e instanceof Error ? e.message : "No se pudo exportar el aviso."); } }}><Bell size={16} /> Añadir aviso del domingo</button>
        <p className="fc-hint">Hay una recogida sin cubrir la semana siguiente. El aviso .ics se activa al importarlo, no se actualiza si cambia el calendario.</p>
      </div> : <p className="fc-hint">Sin recogidas pendientes la semana siguiente; no hace falta un aviso.</p>}
      <PushPreference />
      {reviewError && <p className="fc-error" role="alert">{reviewError}</p>}
    </section>}
    <section className="fc-panel" aria-label="Calendario familiar">
      <div className="fc-navigation">
        <button type="button" className="fc-icon" aria-label={view === "week" ? "Semana anterior" : "Mes anterior"} onClick={() => navigate(-1)}><ChevronLeft size={20} /></button>
        <div className="fc-period">
          <h1>{view === "week" ? `${shortDate(start)} – ${shortDate(addDays(start, 6))}` : formatDate(month, { month: "long", year: "numeric" })}</h1>
          {view === "week" && <small>{start.slice(0, 4)}{start.slice(0, 4) !== addDays(start, 6).slice(0, 4) ? ` / ${addDays(start, 6).slice(0, 4)}` : ""}</small>}
        </div>
        <button type="button" className="fc-icon" aria-label={view === "week" ? "Semana siguiente" : "Mes siguiente"} onClick={() => navigate(1)}><ChevronRight size={20} /></button>
        <button type="button" className="fc-soft fc-today" onClick={() => { const key = today(); setCurrent(key); setAnchor(key); }}>Hoy</button>
      </div>
      {view === "week" && (both.length > 0 || pickups.length > 0 || review) && <div className="fc-summary" aria-label="Resumen de coordinación">
        {pickups.length > 0 && <button className="fc-overlap fc-pending" type="button" onClick={() => open({ kind: "coordinate", day: pickups[0] })}>
          <CircleAlert size={16} /><b>{pickups.length === 1 ? "1 recogida sin cubrir" : `${pickups.length} recogidas sin cubrir`}</b>
        </button>}
        {both.length > 0 && <button className="fc-overlap" type="button" aria-pressed={highlightOffice} onClick={() => setHighlightOffice(!highlightOffice)}>
          <UsersRound size={17} aria-hidden="true" /><span><b>Ambos en oficina</b> · {both.map((day) => formatDate(day, { weekday: "short" }).replace(".", "")).join(", ")}</span>
        </button>}
        {review && <button className="fc-overlap fc-pending" type="button" onClick={() => { setAnchor(addDays(current, 1)); setShowOptions(true); }}><Bell size={16} /> Revisar la próxima semana</button>}
      </div>}
      {blank && <div className="fc-empty"><CalendarRange size={19} aria-hidden="true" /><p><button className="fc-text-action" type="button" onClick={() => open({ kind: "schedule", person: "daniel", day: current })}>Configurar la semana</button> · Para cambiar un día, toca su ficha.</p></div>}
      {view === "week" ? <WeekRows data={data} start={start} current={current} open={open} leaveDays={leaveDays} highlightOffice={highlightOffice} /> :
        <MonthGrid data={data} month={month} current={current} leaveDays={leaveDays} open={(day) => { setAnchor(day); setView("week"); }} />}
    </section>
    <div className="fc-bottom">
      {loadError && <p className="fc-error" role="alert">{loadError}</p>}
      <button type="button" className="fc-soft" onClick={refresh} disabled={refreshing}><RefreshCw size={15} />{refreshing ? "Actualizando…" : "Actualizar"}</button>
    </div>
    {editor && <CalendarEditors editor={editor} data={data} close={() => setEditor(null)} save={save} saving={saving} error={saveError} />}
  </div>;
}
