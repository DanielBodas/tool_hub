"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Archive, CalendarRange, Download, Plus, RotateCcw, X } from "lucide-react";
import { activeSchedule, availableStatuses, builtInLabels, coordinationFor, customIcons, formatDate, labelKey, maxDayTypes, maxTypeLabel, members, names, planFor, range, typeLabel, weekdays, withCoordination, withPlan, withSchedule, type CustomIcon, type CustomStatus, type DayType, type FamilyCalendar, type FamilyEvent, type Pickup, type Member, type Status } from "./model";
import { DayTypeIcon, StatusIcon, iconLabels } from "./visuals";
import { downloadFamilyPlan } from "./exportCalendar";

export type DatedEditor = { kind: "day" | "schedule"; person: Member; day: string };
export type CoordinationEditor = { kind: "coordinate"; day: string };
export type Editor = DatedEditor | CoordinationEditor | { kind: "types" };
type Props<E = Editor> = { editor: E; data: FamilyCalendar; close: () => void; save: (data: FamilyCalendar) => Promise<boolean>; saving: boolean; error: string };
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

function DayEditor({ editor, data, close, save, saving, error }: Props<DatedEditor>) {
  const [person, setPerson] = useState(editor.person);
  const [from, setFrom] = useState(editor.day);
  const [to, setTo] = useState(editor.day);
  const [showRange, setShowRange] = useState(false);
  const initial = planFor(data, editor.person, editor.day);
  const [status, setStatus] = useState<Status | null>(initial.status);
  const [note, setNote] = useState(initial.note);
  const [tentative, setTentative] = useState(!!initial.tentative);
  const canTentative = status === "vacation" || status === "leave";
  const types = data.dayTypes;
  const keys = range(from, showRange ? to : from);
  const hasOverride = keys.some((day) => !!data.overrides[person][day]);
  return <Modal title="Editar día" caption={fullDate(editor.day)} close={close} saving={saving}>
    <form onSubmit={async (e) => {
      e.preventDefault();
      if (status && keys.length && await save(withPlan(data, person, keys, { status, note: note.trim(), ...(canTentative && tentative ? { tentative: true } : {}) }))) close();
    }}>
      <div className="fc-dialog-body">
        <PersonChoice person={person} change={(p) => {
          setPerson(p);
          const plan = planFor(data, p, keys[0] ?? editor.day);
          setStatus(plan.status);
          setNote(plan.note);
          setTentative(!!plan.tentative);
        }} />
        <div className="fc-status-picker" role="group" aria-label="Plan del día">
          {availableStatuses(types, status).map((s) => <button key={s} type="button" aria-pressed={status === s} onClick={() => setStatus(s)}><StatusIcon status={s} types={types} />{typeLabel(s, types)}</button>)}
        </div>
        {canTentative && <label className="fc-check"><input type="checkbox" checked={tentative} onChange={(event) => setTentative(event.target.checked)} /> Pendiente de confirmar</label>}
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

function ScheduleEditor({ editor, data, close, save, saving, error }: Props<DatedEditor>) {
  const [person, setPerson] = useState(editor.person);
  const [from, setFrom] = useState(editor.day);
  const [days, setDays] = useState<(Status | null)[]>(activeSchedule(data.schedules[editor.person], editor.day)?.days ?? Array(7).fill(null));
  const [daysB, setDaysB] = useState<(Status | null)[] | undefined>(activeSchedule(data.schedules[editor.person], editor.day)?.daysB);
  const [week, setWeek] = useState<"A" | "B">("A");
  const visibleDays = week === "B" && daysB ? daysB : days;
  const versions = data.schedules[person];
  const next = versions.find((s) => s.from > from);
  return <Modal title="Horario habitual" caption="Los cambios empiezan en la fecha que elijas." close={close} saving={saving}>
    <form onSubmit={async (e) => {
      e.preventDefault();
      if (from && await save(withSchedule(data, person, { from, days, ...(daysB ? { daysB } : {}) }))) close();
    }}>
      <div className="fc-dialog-body">
        <PersonChoice person={person} change={(p) => {
          setPerson(p);
          const selected = activeSchedule(data.schedules[p], from);
          setDays(selected?.days ?? Array(7).fill(null));
          setDaysB(selected?.daysB);
          setWeek("A");
        }} />
        <label className="fc-label">Válido desde<input type="date" min="1900-01-01" max="2199-12-31" required value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        {versions.length > 0 && <label className="fc-label">Horarios guardados<select value={versions.some((s) => s.from === from) ? from : ""} onChange={(e) => {
          const selected = versions.find((s) => s.from === e.target.value);
          setFrom(selected?.from ?? editor.day);
          const version = selected ?? activeSchedule(versions, editor.day);
          setDays(version?.days ?? Array(7).fill(null));
          setDaysB(version?.daysB);
          setWeek("A");
        }}><option value="">Nueva versión</option>{versions.map((s) => <option key={s.from} value={s.from}>{formatDate(s.from, { dateStyle: "medium" })}</option>)}</select></label>}
        <label className="fc-check"><input type="checkbox" checked={!!daysB} onChange={(event) => {
          setDaysB(event.target.checked ? [...days] : undefined);
          setWeek("A");
        }} /> Alternar semanas A y B</label>
        {daysB && <>
          <div className="fc-segment" role="group" aria-label="Semana del patrón">{(["A", "B"] as const).map((w) =>
            <button type="button" key={w} aria-pressed={week === w} onClick={() => setWeek(w)}>Semana {w}</button>)}</div>
          <p className="fc-hint">La semana de la fecha de inicio es la A.</p>
        </>}
        <div className="fc-week-editor">
          {weekdays.map((day, i) => <label key={day}><span>{day}</span><select value={visibleDays[i] ?? ""} onChange={(e) => {
            const status = availableStatuses(data.dayTypes, visibleDays[i]).find((s) => s === e.target.value) ?? null;
            const updated = visibleDays.map((dayStatus, j) => i === j ? status : dayStatus);
            if (week === "B") setDaysB(updated);
            else setDays(updated);
          }}><option value="">Sin plan</option>{availableStatuses(data.dayTypes, visibleDays[i]).map((s) => <option key={s} value={s}>{typeLabel(s, data.dayTypes)}</option>)}</select></label>)}
        </div>
        <p className="fc-hint">{next ? `Se aplica hasta que entre el horario del ${formatDate(next.from, { dateStyle: "medium" })}. ` : ""}Las excepciones que ya guardaste se conservan.</p>
        {error && <p className="fc-error" role="alert">{error}</p>}
      </div>
      <SaveFooter saving={saving} disabled={!from} />
    </form>
  </Modal>;
}

function TypesEditor({ data, close, save, saving, error }: Omit<Props, "editor">) {
  const [editing, setEditing] = useState<DayType | "new" | null>(null);
  const [label, setLabel] = useState("");
  const [icon, setIcon] = useState<CustomIcon>("calendar");
  const [showArchived, setShowArchived] = useState(false);
  const active = data.dayTypes.filter((type) => !type.archived);
  const archived = data.dayTypes.filter((type) => type.archived);
  const current = editing && editing !== "new" ? editing : null;
  const duplicate = !!label.trim() && (Object.values(builtInLabels).some((name) => labelKey(name) === labelKey(label)) ||
    data.dayTypes.some((type) => type.id !== current?.id && labelKey(type.label) === labelKey(label)));

  function edit(type: DayType | "new") {
    setEditing(type);
    setLabel(type === "new" ? "" : type.label);
    setIcon(type === "new" ? "calendar" : type.icon);
  }

  return <Modal title="Tipos de día" caption="Los dos podéis usarlos en vuestro calendario." close={close} saving={saving}>
    {editing ? <form onSubmit={async (event) => {
      event.preventDefault();
      if (!label.trim() || duplicate) return;
      const type = { id: current?.id ?? `custom-${crypto.randomUUID()}` as CustomStatus, label: label.trim(), icon, archived: current?.archived ?? false };
      const dayTypes = current ? data.dayTypes.map((old) => old.id === type.id ? type : old) : [...data.dayTypes, type];
      if (await save({ ...data, dayTypes })) setEditing(null);
    }}>
      <div className="fc-dialog-body">
        <label className="fc-label">Nombre del tipo<input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={maxTypeLabel} required placeholder="Ej. Viaje de trabajo" /></label>
        {duplicate && <p className="fc-error" role="alert">Ya hay un tipo con ese nombre, aunque esté archivado.</p>}
        <div className="fc-icon-picker" role="group" aria-label="Icono del tipo">
          {customIcons.map((key) => <button key={key} type="button" className="fc-icon" aria-label={iconLabels[key]} title={iconLabels[key]} aria-pressed={icon === key} onClick={() => setIcon(key)}><DayTypeIcon icon={key} /></button>)}
        </div>
        <div className="fc-type-preview"><DayTypeIcon icon={icon} />{label.trim() || "Vista previa"}</div>
        <button type="button" className="fc-soft" onClick={() => setEditing(null)} disabled={saving}>Volver a la lista</button>
        {error && <p className="fc-error" role="alert">{error}</p>}
      </div>
      <SaveFooter saving={saving} disabled={!label.trim() || duplicate} />
    </form> : <div className="fc-dialog-body">
      <button type="button" className="fc-primary" onClick={() => edit("new")} disabled={saving || data.dayTypes.length >= maxDayTypes}><Plus size={17} /> Nuevo tipo</button>
      {data.dayTypes.length >= maxDayTypes && <p className="fc-hint">Has llegado al máximo de {maxDayTypes} tipos personalizados.</p>}
      <div className="fc-built-ins"><h3>Tipos incluidos</h3><div>{Object.entries(builtInLabels).map(([id, name]) =>
        <span key={id}><StatusIcon status={id as Status} />{name}</span>)}</div></div>
      {active.length > 0 && <div className="fc-types-list"><h3>Personalizados</h3>{active.map((type) => <div key={type.id}>
        <button type="button" className="fc-type-edit" aria-label={`Editar ${type.label}`} onClick={() => edit(type)} disabled={saving}><DayTypeIcon icon={type.icon} />{type.label}</button>
        <button type="button" className="fc-icon" aria-label={`Archivar ${type.label}`} title="Archivar sin borrar del calendario" disabled={saving}
          onClick={() => save({ ...data, dayTypes: data.dayTypes.map((t) => t.id === type.id ? { ...t, archived: true } : t) })}><Archive size={16} /></button>
      </div>)}</div>}
      {archived.length > 0 && <>
        <button type="button" className="fc-soft" aria-expanded={showArchived} onClick={() => setShowArchived(!showArchived)}>Archivados ({archived.length})</button>
        {showArchived && <div className="fc-types-list">{archived.map((type) => <div key={type.id}><span className="fc-type-edit"><DayTypeIcon icon={type.icon} />{type.label}</span>
          <button type="button" className="fc-icon" aria-label={`Recuperar ${type.label}`} title="Recuperar tipo" disabled={saving}
            onClick={() => save({ ...data, dayTypes: data.dayTypes.map((t) => t.id === type.id ? { ...t, archived: false } : t) })}><RotateCcw size={16} /></button>
        </div>)}</div>}
      </>}
      {data.dayTypes.length > 0 && <p className="fc-hint">Archivar lo oculta al elegir, sin borrar los días donde ya se usa.</p>}
      {error && <p className="fc-error" role="alert">{error}</p>}
    </div>}
  </Modal>;
}

function EditCoordination({ editor, data, close, save, saving, error }: Props<CoordinationEditor>) {
  const saved = coordinationFor(data, editor.day);
  const [pickup, setPickup] = useState<Pickup | undefined>(saved.pickup);
  const [events, setEvents] = useState(saved.events);
  const [draft, setDraft] = useState<FamilyEvent | null>(null);
  const [exportError, setExportError] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [changed, setChanged] = useState(false);
  function changeEvent() {
    if (!draft?.title.trim()) return;
    const event = { ...draft, title: draft.title.trim() };
    setEvents(events.some((e) => e.id === event.id) ? events.map((e) => e.id === event.id ? event : e) : [...events, event]);
    setDraft(null);
    setChanged(true);
  }
  return <Modal title="Coordinar el día" caption={fullDate(editor.day)} close={close} saving={saving}>
    <form onSubmit={async (event) => {
      event.preventDefault();
      if (draft) { changeEvent(); return; }
      if (await save(withCoordination(data, editor.day, { pickup, events }))) close();
    }}>
      <div className="fc-dialog-body">
        {draft ? <>
          <label className="fc-label">Nombre del plan<input required maxLength={72} value={draft.title} placeholder="Ej. Pediatra"
            onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></label>
          <div className="fc-dates">
            <label>Hora (opcional)<input aria-label="Hora (opcional)" type="time" value={draft.time} onChange={(e) => setDraft({ ...draft, time: e.target.value })} /></label>
            <label>Para quién<select aria-label="Para quién" value={draft.audience} onChange={(e) => setDraft({ ...draft, audience: e.target.value as FamilyEvent["audience"] })}>
              <option value="both">Ambos</option>{members.map((p) => <option key={p} value={p}>{names[p]}</option>)}
            </select></label>
          </div>
          {events.some((e) => e.id === draft.id) && <button type="button" className="fc-soft" onClick={() => {
            if (!deleteConfirm) { setDeleteConfirm(true); return; }
            setEvents(events.filter((e) => e.id !== draft.id));
            setChanged(true);
            setDraft(null);
            setDeleteConfirm(false);
          }}>{deleteConfirm ? "Confirmar quitar plan" : "Quitar plan"}</button>}
          <button type="button" className="fc-soft" onClick={() => { setDraft(null); setDeleteConfirm(false); }}>Volver al día</button>
        </> : <>
          <label className="fc-label">Recogida<select aria-label="Recogida" value={pickup ?? ""} onChange={(e) => {
            const p = e.target.value;
            setPickup(p === "pending" || p === "daniel" || p === "cristina" ? p : undefined);
            setChanged(true);
          }}><option value="">No hay que organizarla</option><option value="pending">Por asignar</option>
            {members.map((p) => <option key={p} value={p}>{names[p]}</option>)}</select></label>
          <div className="fc-types-list"><h3>Planes familiares</h3>
            {events.map((item) => <div key={item.id}>
              <button type="button" className="fc-type-edit" aria-label={`Editar plan ${item.title}`} onClick={() => {
                setDraft(item); setDeleteConfirm(false);
              }}>{item.time && <span className="fc-event-time">{item.time}</span>}{item.title}</button>
              {saved.events.some((e) => JSON.stringify(e) === JSON.stringify(item)) &&
                <button type="button" className="fc-icon" aria-label={`Exportar ${item.title}`} title="Descargar copia .ics"
                  onClick={() => { setExportError(""); try { downloadFamilyPlan({ ...item, date: editor.day }); } catch (e) { setExportError(e instanceof Error ? e.message : "No se pudo exportar."); } }}><Download size={17} /></button>}
            </div>)}
          </div>
          <button type="button" className="fc-soft" disabled={events.length >= 12} onClick={() => {
            setDraft({ id: crypto.randomUUID(), title: "", time: "", audience: "both" });
            setDeleteConfirm(false);
          }}><Plus size={16} /> Añadir plan</button>
          {events.length > 0 && <p className="fc-hint">Puedes exportar un plan guardado como copia .ics, sin sincronizar calendarios.</p>}
        </>}
        {exportError && <p className="fc-error" role="alert">{exportError}</p>}
        {error && <p className="fc-error" role="alert">{error}</p>}
      </div>
      {draft ? <footer className="fc-dialog-foot"><button type="submit" className="fc-primary" disabled={!draft.title.trim()}>Aplicar plan</button></footer>
        : <SaveFooter saving={saving} disabled={!changed} />}
    </form>
  </Modal>;
}

export function CalendarEditors(props: Props) {
  const { editor, ...shared } = props;
  if (editor.kind === "types") return <TypesEditor {...shared} />;
  if (editor.kind === "coordinate") return <EditCoordination {...shared} editor={editor} />;
  return editor.kind === "day" ? <DayEditor {...shared} editor={editor} /> : <ScheduleEditor {...shared} editor={editor} />;
}
