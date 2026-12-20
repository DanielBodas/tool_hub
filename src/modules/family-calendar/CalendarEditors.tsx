"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { CalendarRange, X } from "lucide-react";
import { activeSchedule, formatDate, members, names, planFor, range, statuses, weekdays, withPlan, withSchedule, type FamilyCalendar, type Member, type Status } from "./model";
import { StatusIcon, statusLabel } from "./visuals";

export type Editor = { kind: "day"; person: Member; day: string } | { kind: "schedule"; person: Member; day: string };
type Props = { editor: Editor; data: FamilyCalendar; close: () => void; save: (data: FamilyCalendar) => Promise<boolean>; saving: boolean; error: string };
const fullDate = (key: string) => formatDate(key, { weekday: "long", day: "numeric", month: "long" });

function Modal({ children, title, caption, close, saving }: { children: ReactNode; title: string; caption: string; close: () => void; saving: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return <dialog ref={ref} className="fc-dialog" aria-labelledby="fc-dialog-title"
    onCancel={(event) => { event.preventDefault(); if (!saving) close(); }}>
    <div className="fc-dialog-shell">
      <header className="fc-dialog-head">
        <div><h2 id="fc-dialog-title">{title}</h2><p>{caption}</p></div>
        <button type="button" className="fc-icon" aria-label="Cerrar" disabled={saving} onClick={close}><X size={20} /></button>
      </header>
      {children}
    </div>
  </dialog>;
}

function PersonChoice({ person, change }: { person: Member; change: (p: Member) => void }) {
  return <div className="fc-segment" role="group" aria-label="Persona">
    {members.map((p) => <button key={p} type="button" aria-pressed={p === person} data-person={p} onClick={() => change(p)}><span className="fc-dot" />{names[p]}</button>)}
  </div>;
}

function SaveFooter({ saving, disabled }: { saving: boolean; disabled: boolean }) {
  return <footer className="fc-dialog-foot"><button type="submit" className="fc-primary" disabled={saving || disabled}>{saving ? "Guardando…" : "Guardar cambios"}</button></footer>;
}

function DayEditor({ editor, data, close, save, saving, error }: Props) {
  const [person, setPerson] = useState(editor.person);
  const [from, setFrom] = useState(editor.day);
  const [to, setTo] = useState(editor.day);
  const [showRange, setShowRange] = useState(false);
  const initial = planFor(data, editor.person, editor.day);
  const [status, setStatus] = useState<Status | null>(initial.status);
  const [note, setNote] = useState(initial.note);
  const keys = range(from, showRange ? to : from);
  const hasOverride = keys.some((day) => !!data.overrides[person][day]);
  return <Modal title="Editar día" caption={fullDate(editor.day)} close={close} saving={saving}>
    <form onSubmit={async (e) => {
      e.preventDefault();
      if (status && keys.length && await save(withPlan(data, person, keys, { status, note: note.trim() }))) close();
    }}>
      <div className="fc-dialog-body">
        <PersonChoice person={person} change={(p) => {
          setPerson(p);
          const plan = planFor(data, p, keys[0] ?? editor.day);
          setStatus(plan.status);
          setNote(plan.note);
        }} />
        <div className="fc-status-picker" role="group" aria-label="Plan del día">
          {statuses.map((s) => <button key={s} type="button" aria-pressed={status === s} onClick={() => setStatus(s)}><StatusIcon status={s} />{statusLabel[s]}</button>)}
        </div>
        <button className="fc-soft" type="button" aria-expanded={showRange} onClick={() => { if (showRange) { setFrom(editor.day); setTo(editor.day); } setShowRange(!showRange); }}><CalendarRange size={17} />{showRange ? "Solo este día" : "Aplicar a varios días"}</button>
        {showRange && <div>
          <div className="fc-dates">
            <label>Desde<input type="date" value={from} onChange={(e) => { const val = e.target.value; setFrom(val); if (val > to) setTo(val); }} required /></label>
            <label>Hasta<input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} required /></label>
          </div>
          <p className="fc-hint">{keys.length ? `${keys.length} días naturales. Sustituye el plan de esas fechas.` : "Elige un rango válido, de hasta 366 días."}</p>
        </div>}
        <label className="fc-label">Nota <span>opcional</span><input value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} placeholder="Ej. Recogida a las 17:00" /></label>
        {hasOverride && <button className="fc-soft" type="button" disabled={saving} onClick={async () => {
          if (await save(withPlan(data, person, keys, null))) close();
        }}>{keys.length > 1 ? "Restaurar horario en este rango" : "Volver al horario habitual"}</button>}
        {error && <p className="fc-error" role="alert">{error}</p>}
      </div>
      <SaveFooter saving={saving} disabled={!status || !keys.length} />
    </form>
  </Modal>;
}

function ScheduleEditor({ editor, data, close, save, saving, error }: Props) {
  const [person, setPerson] = useState(editor.person);
  const [from, setFrom] = useState(editor.day);
  const [days, setDays] = useState<(Status | null)[]>(activeSchedule(data.schedules[editor.person], editor.day)?.days ?? Array(7).fill(null));
  const versions = data.schedules[person];
  const next = versions.find((s) => s.from > from);
  return <Modal title="Horario habitual" caption="Los cambios empiezan en la fecha que elijas." close={close} saving={saving}>
    <form onSubmit={async (e) => {
      e.preventDefault();
      if (from && await save(withSchedule(data, person, { from, days }))) close();
    }}>
      <div className="fc-dialog-body">
        <PersonChoice person={person} change={(p) => {
          setPerson(p);
          setDays(activeSchedule(data.schedules[p], from)?.days ?? Array(7).fill(null));
        }} />
        <label className="fc-label">Válido desde<input type="date" min="1900-01-01" max="2199-12-31" required value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        {versions.length > 0 && <label className="fc-label">Horarios guardados<select value={versions.some((s) => s.from === from) ? from : ""} onChange={(e) => {
          const selected = versions.find((s) => s.from === e.target.value);
          setFrom(selected?.from ?? editor.day);
          setDays(selected?.days ?? activeSchedule(versions, editor.day)?.days ?? Array(7).fill(null));
        }}><option value="">Nueva versión</option>{versions.map((s) => <option key={s.from} value={s.from}>{formatDate(s.from, { dateStyle: "medium" })}</option>)}</select></label>}
        <div className="fc-week-editor">
          {weekdays.map((day, i) => <label key={day}><span>{day}</span><select value={days[i] ?? ""} onChange={(e) => {
            const status = statuses.find((s) => s === e.target.value) ?? null;
            setDays(days.map((dayStatus, j) => i === j ? status : dayStatus));
          }}><option value="">Sin plan</option>{statuses.map((s) => <option key={s} value={s}>{statusLabel[s]}</option>)}</select></label>)}
        </div>
        <p className="fc-hint">{next ? `Se aplica hasta que entre el horario del ${formatDate(next.from, { dateStyle: "medium" })}. ` : ""}Las excepciones que ya guardaste se conservan.</p>
        {error && <p className="fc-error" role="alert">{error}</p>}
      </div>
      <SaveFooter saving={saving} disabled={!from} />
    </form>
  </Modal>;
}

export function CalendarEditors(props: Props) {
  return props.editor.kind === "day" ? <DayEditor {...props} /> : <ScheduleEditor {...props} />;
}
