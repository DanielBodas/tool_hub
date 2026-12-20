"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Archive, ArrowLeft, CalendarRange, Check, ChevronLeft, ChevronRight, CircleAlert, Clock3, Download, Pencil, Plus, Repeat2, RotateCcw, SlidersHorizontal, StickyNote, Trash2, X } from "lucide-react";
import { activeSchedule, availableStatuses, builtInLabels, coordinationFor, customIcons, eventOccurrence, formatDate, labelKey, maxDailyEvents, maxDayTypes, maxTypeLabel, members, names, planFor, range, scheduleDays, typeLabel, weekdays, withCoordination, withOccurrence, withPlan, withSchedule, type CustomIcon, type CustomStatus, type DayType, type EventDetails, type FamilyCalendar, type FamilyEvent, type Member, type Status } from "./model";
import { DayTypeIcon, StatusIcon, iconLabels } from "./visuals";
import { downloadFamilyPlan } from "./exportCalendar";
import "./calendar-compact-editors.css";

export type DatedEditor = { kind: "day" | "schedule"; person: Member; day: string };
export type CoordinationEditor = { kind: "coordinate"; day: string; eventId?: string; sourceDay?: string; legacyPickup?: boolean };
export type Editor = DatedEditor | CoordinationEditor | { kind: "types" };
type Props<E = Editor> = { editor: E; data: FamilyCalendar; close: () => void; save: (data: FamilyCalendar) => Promise<boolean>; saving: boolean; error: string; discardDraft?: () => void };
const fullDate = (key: string) => formatDate(key, { weekday: "long", day: "numeric", month: "long" });

function Modal({ children, title, caption, close, saving }: { children: ReactNode; title: string; caption: string; close: () => void; saving: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  useEffect(() => {
    const d = ref.current;
    if (d) d.scrollTop = 0;
    titleRef.current?.focus({ preventScroll: true });
  }, [title, caption]);
  return <dialog ref={ref} className="fc-dialog fc-compact-dialog" aria-labelledby="fc-dialog-title"
    onCancel={(event) => { event.preventDefault(); if (!saving) close(); }}>
    <div className="fc-dialog-shell">
      <header className="fc-dialog-head">
        <div><h2 id="fc-dialog-title" ref={titleRef} tabIndex={-1}>{title}</h2><p>{caption}</p></div>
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

function SaveFooter({ saving, disabled, back }: { saving: boolean; disabled: boolean; back?: () => void }) {
  return <footer className="fc-dialog-foot">
    {back && <button type="button" className="fc-soft" onClick={back} disabled={saving}><ArrowLeft size={16} aria-hidden="true" /> Atrás</button>}
    <button type="submit" className="fc-primary" disabled={saving || disabled}>{!saving && <Check size={16} aria-hidden="true" />}{saving ? "Guardando…" : "Guardar cambios"}</button>
  </footer>;
}

function DangerAction({ label, confirmLabel, prompt, confirmed, saving, onAction, onCancel, restore = false }: {
  label: string; confirmLabel: string; prompt: string; confirmed: boolean; saving: boolean;
  onAction: () => void; onCancel: () => void; restore?: boolean;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const wasConfirming = useRef(false);
  useEffect(() => {
    if (confirmed) cancel.current?.focus({ preventScroll: true });
    else if (wasConfirming.current) trigger.current?.focus({ preventScroll: true });
    wasConfirming.current = confirmed;
  }, [confirmed]);
  const Icon = restore && !confirmed ? RotateCcw : Trash2;
  if (!confirmed) return <button ref={trigger} type="button" className="fc-soft" data-intent="danger" disabled={saving} onClick={onAction}>
    <Icon size={16} aria-hidden="true" />{label}
  </button>;
  return <div className="fc-destructive">
    <p className="fc-hint" role="status">{prompt}</p>
    <div>
      <button ref={cancel} type="button" className="fc-soft" disabled={saving} onClick={onCancel}>Volver</button>
      <button type="button" className="fc-soft" data-intent="danger" data-confirmed disabled={saving} onClick={onAction}>
        <Icon size={16} aria-hidden="true" />{confirmLabel}
      </button>
    </div>
  </div>;
}

function pagination(total: number, current: number, size: number) {
  const count = Math.max(1, Math.ceil(total / size));
  const page = Math.min(count - 1, current);
  return { count, page, start: page * size, end: (page + 1) * size };
}

function Pages({ page, count, onChange, label }: { page: number; count: number; onChange: (page: number) => void; label: string }) {
  if (count < 2) return null;
  return <nav className="fc-editor-pages" aria-label={label}>
    <button type="button" className="fc-icon" aria-label={label + ": página anterior"} onClick={() => onChange(page - 1)} disabled={page === 0}><ChevronLeft size={17} aria-hidden="true" /></button>
    <span aria-live="polite">Página {page + 1} de {count}</span>
    <button type="button" className="fc-icon" aria-label={label + ": página siguiente"} onClick={() => onChange(page + 1)} disabled={page === count - 1}><ChevronRight size={17} aria-hidden="true" /></button>
  </nav>;
}

const statusPageSize = 6;
function DayEditor({ editor, data, close, save, saving, error }: Props<DatedEditor>) {
  const [person, setPerson] = useState(editor.person);
  const [from, setFrom] = useState(editor.day);
  const [to, setTo] = useState(editor.day);
  const [showRange, setShowRange] = useState(false);
  const [details, setDetails] = useState(false);
  const [restoreAsk, setRestoreAsk] = useState("");
  const initial = planFor(data, editor.person, editor.day);
  const [status, setStatus] = useState<Status | null>(initial.status);
  const [note, setNote] = useState(initial.note);
  const [tentative, setTentative] = useState(!!initial.tentative);
  const canTentative = status === "vacation" || status === "leave";
  const types = data.dayTypes;
  const [statusPage, setStatusPage] = useState(() => initial.status ? Math.max(0, Math.floor(availableStatuses(types, initial.status).indexOf(initial.status) / statusPageSize)) : 0);
  const choices = availableStatuses(types, status);
  const pages = pagination(choices.length, statusPage, statusPageSize);
  const keys = range(from, showRange ? to : from);
  const hasOverride = keys.some((day) => !!data.overrides[person][day]);
  const restoreKey = `${person}:${from}:${showRange ? to : from}`;
  const restoring = restoreAsk === restoreKey;
  const restore = hasOverride && <DangerAction
    label={keys.length > 1 ? "Restaurar horario en este rango" : "Volver al horario habitual"}
    confirmLabel="Confirmar restauración"
    prompt={keys.length > 1 ? "Se quitarán los cambios y las notas guardados en estas fechas." : "Se quitarán los cambios y la nota de este día."}
    confirmed={restoring} saving={saving} restore
    onCancel={() => setRestoreAsk("")}
    onAction={async () => {
      if (!restoring) { setRestoreAsk(restoreKey); return; }
      if (await save(withPlan(data, person, keys, null))) close();
    }}
  />;
  return <Modal title={details ? "Nota y detalles" : "Editar día"} caption={fullDate(editor.day)} close={close} saving={saving}>
    <form onSubmit={async (e) => {
      e.preventDefault();
      if (!restoring && status && keys.length && await save(withPlan(data, person, keys, { status, note: note.trim(), ...(canTentative && tentative ? { tentative: true } : {}) }))) close();
    }}>
      <div className="fc-dialog-body">
        {!details ? <>
          <PersonChoice person={person} change={(p) => {
            setPerson(p);
            const plan = planFor(data, p, keys[0] ?? editor.day);
            setStatus(plan.status);
            setStatusPage(plan.status ? Math.max(0, Math.floor(availableStatuses(types, plan.status).indexOf(plan.status) / statusPageSize)) : 0);
            setNote(plan.note);
            setTentative(!!plan.tentative);
          }} />
          <div className="fc-status-picker" role="group" aria-label="Plan del día">
            {choices.slice(pages.start, pages.end).map((s) => <button key={s} type="button" aria-pressed={status === s} onClick={() => setStatus(s)}><StatusIcon status={s} types={types} />{typeLabel(s, types)}{status === s && <Check size={14} className="fc-picked" aria-hidden="true" />}</button>)}
          </div>
          <Pages {...pages} onChange={setStatusPage} label="Tipos de día" />
          {canTentative && <label className="fc-check" data-attention={tentative || undefined}><input type="checkbox" checked={tentative} onChange={(event) => setTentative(event.target.checked)} /> Pendiente de confirmar</label>}
          <div className="fc-editor-actions">
            <button type="button" className="fc-soft" onClick={() => setDetails(true)}><StickyNote size={16} aria-hidden="true" /> {note.trim() ? "Editar nota" : "Nota y detalles"}</button>
            <button type="button" className="fc-soft" onClick={() => { setShowRange(true); setDetails(true); }}><CalendarRange size={16} aria-hidden="true" /> {showRange ? "Editar rango" : "Aplicar a varios días"}</button>
          </div>
        </> : <>
          {showRange && <div>
            <div className="fc-dates">
              <label>Desde<input type="date" value={from} onChange={(e) => { const val = e.target.value; setFrom(val); if (val > to) setTo(val); }} required /></label>
              <label>Hasta<input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} required /></label>
            </div>
            <p className="fc-hint">{keys.length ? `${keys.length} días naturales. Sustituye el plan de esas fechas.` : "Elige un rango válido, de hasta 366 días."}</p>
          </div>}
          <button className="fc-soft" type="button" aria-expanded={showRange} onClick={() => { if (showRange) { setFrom(editor.day); setTo(editor.day); } setShowRange(!showRange); }}><CalendarRange size={16} aria-hidden="true" /> {showRange ? "Solo este día" : "Aplicar a varios días"}</button>
          <label className="fc-label">Nota <span>opcional</span><input value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} placeholder="Ej. Recogida a las 17:00" /></label>
        </>}
        {restore}
        {error && <p className="fc-error" role="alert">{error}</p>}
      </div>
      <SaveFooter saving={saving} disabled={!status || !keys.length || restoring} back={details ? () => setDetails(false) : undefined} />
    </form>
  </Modal>;
}

function ScheduleEditor({ editor, data, close, save, saving, error }: Props<DatedEditor>) {
  const [person, setPerson] = useState(editor.person);
  const [from, setFrom] = useState(editor.day);
  const versions = data.schedules[person];
  const active = from ? activeSchedule(versions, from) : undefined;
  const [days, setDays] = useState<(Status | null)[]>(() => active ? scheduleDays(active, editor.day) : Array(7).fill(null));
  const [editDays, setEditDays] = useState(false);
  function selectStart(member: Member, date: string) {
    setFrom(date);
    const schedule = date ? activeSchedule(data.schedules[member], date) : undefined;
    setDays(schedule ? scheduleDays(schedule, date) : Array(7).fill(null));
  }
  const next = versions.find((s) => s.from > from);
  return <Modal title="Horario habitual" caption={editDays ? `${names[person]} · Desde el ${formatDate(from, { day: "numeric", month: "long" })}` : "Los cambios empiezan en la fecha que elijas."} close={close} saving={saving}>
    <form onSubmit={async (e) => {
      e.preventDefault();
      if (!editDays) { if (from) setEditDays(true); return; }
      if (from && await save(withSchedule(data, person, { from, days }))) close();
    }}>
      <div className="fc-dialog-body">
        {!editDays ? <>
          <PersonChoice person={person} change={(p) => { setPerson(p); selectStart(p, from); }} />
          <label className="fc-label">Válido desde<input type="date" min="1900-01-01" max="2199-12-31" required value={from}
            onChange={(e) => selectStart(person, e.target.value)} /></label>
          {versions.length > 0 && <label className="fc-label">Horarios guardados<select value={versions.some((s) => s.from === from) ? from : ""} onChange={(e) => {
            selectStart(person, e.target.value || editor.day);
          }}><option value="">Nueva versión</option>{versions.map((s) => <option key={s.from} value={s.from}>{formatDate(s.from, { dateStyle: "medium" })}</option>)}</select></label>}
          <p className="fc-hint">Define una semana habitual. Si un día cambia, edítalo directamente desde el calendario.</p>
        </> : <>
          <div className="fc-week-editor fc-week-editor-compact">
            {weekdays.map((day, i) => <label key={day}><span>{day}</span><select value={days[i] ?? ""} onChange={(e) => {
              const status = availableStatuses(data.dayTypes, days[i]).find((s) => s === e.target.value) ?? null;
              setDays((current) => current.map((dayStatus, j) => i === j ? status : dayStatus));
            }}><option value="">Sin plan</option>{availableStatuses(data.dayTypes, days[i]).map((s) => <option key={s} value={s}>{typeLabel(s, data.dayTypes)}</option>)}</select></label>)}
          </div>
        </>}
        {active?.daysB && <p className="fc-hint">Aquí había un horario alterno. Al guardar, se repetirá la semana que ves desde la fecha elegida.</p>}
        <p className="fc-hint">{next ? `Se aplica hasta que entre el horario del ${formatDate(next.from, { dateStyle: "medium" })}. ` : ""}Las excepciones que ya guardaste se conservan.</p>
        {error && <p className="fc-error" role="alert">{error}</p>}
      </div>
      {editDays ? <SaveFooter saving={saving} disabled={!from} back={() => setEditDays(false)} /> :
        <footer className="fc-dialog-foot"><button type="submit" className="fc-primary" disabled={!from}>Editar días <ChevronRight size={16} aria-hidden="true" /></button></footer>}
    </form>
  </Modal>;
}

function TypesEditor({ data, close, save, saving, error }: Omit<Props, "editor">) {
  const [editing, setEditing] = useState<DayType | "new" | null>(null);
  const [label, setLabel] = useState("");
  const [icon, setIcon] = useState<CustomIcon>("calendar");
  const [showArchived, setShowArchived] = useState(false);
  const [page, setPage] = useState(0);
  const active = data.dayTypes.filter((type) => !type.archived);
  const archived = data.dayTypes.filter((type) => type.archived);
  const displayed = showArchived ? archived : active;
  const pages = pagination(displayed.length, page, 4);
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
      if (await save({ ...data, dayTypes })) {
        if (!current) { setShowArchived(false); setPage(Math.floor(active.length / 4)); }
        setEditing(null);
      }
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
      {!data.dayTypes.length && <div className="fc-built-ins"><h3>Tipos incluidos</h3><div>{Object.entries(builtInLabels).map(([id, name]) =>
        <span key={id}><StatusIcon status={id as Status} />{name}</span>)}</div></div>}
      {displayed.length > 0 && <div className="fc-types-list">
        <h3>{showArchived ? "Archivados" : "Personalizados"}</h3>
        {displayed.slice(pages.start, pages.end).map((type) => <div key={type.id}>
          {showArchived ? <span className="fc-type-edit"><DayTypeIcon icon={type.icon} />{type.label}</span> :
            <button type="button" className="fc-type-edit" aria-label={`Editar ${type.label}`} onClick={() => edit(type)} disabled={saving}><DayTypeIcon icon={type.icon} /><span>{type.label}</span><Pencil size={14} className="fc-edit-mark" aria-hidden="true" /></button>}
          <button type="button" className="fc-soft" data-intent={showArchived ? "edit" : undefined} aria-label={showArchived ? `Recuperar ${type.label}` : `Archivar ${type.label}`}
            title={showArchived ? "Recuperar tipo" : "Archivar sin borrar del calendario"} disabled={saving}
            onClick={async () => {
              const updated = data.dayTypes.map((t) => t.id === type.id ? { ...t, archived: !t.archived } : t);
              if (await save({ ...data, dayTypes: updated }) && showArchived) {
                setShowArchived(false);
                setPage(Math.max(0, Math.floor(updated.filter((t) => !t.archived).findIndex(({ id }) => id === type.id) / 4)));
              }
            }}>{showArchived ? <><RotateCcw size={15} aria-hidden="true" /> Recuperar</> : <><Archive size={15} aria-hidden="true" /> Archivar</>}</button>
        </div>)}
      </div>}
      <Pages {...pages} onChange={setPage} label="Tipos personalizados" />
      {archived.length > 0 && <button type="button" className="fc-soft" aria-expanded={showArchived} onClick={() => { setShowArchived(!showArchived); setPage(0); }}>
        <Archive size={15} aria-hidden="true" />{showArchived ? "Ver tipos activos" : `Archivados (${archived.length})`}
      </button>}
      {data.dayTypes.length > 0 && !showArchived && <p className="fc-hint">Archivar lo oculta al elegir, sin borrar los días donde ya se usa.</p>}
      {error && <p className="fc-error" role="alert">{error}</p>}
    </div>}
  </Modal>;
}

function EditEvent({ editor, data, close, save, saving, error, discardDraft }: Props<CoordinationEditor>) {
  const saved = coordinationFor(data, editor.day);
  const sourceDay = editor.sourceDay ?? editor.day;
  const existing = coordinationFor(data, sourceDay).events.find((event) => event.id === editor.eventId);
  const occurrence = existing ? eventOccurrence(existing, sourceDay, editor.day) : null;
  const repeated = !!existing?.repeat;
  const legacy = editor.legacyPickup ? saved.pickup : undefined;
  const [id] = useState(() => existing?.id ?? crypto.randomUUID());
  const [draft, setDraft] = useState<EventDetails>(() => occurrence ?
    { title: occurrence.title, time: occurrence.time, endTime: occurrence.endTime, kind: occurrence.kind, audience: occurrence.audience } :
    { title: legacy ? "Recogida" : "", time: "", audience: legacy ?? "pending", kind: legacy ? "pickup" : undefined });
  const [repeat, setRepeat] = useState(false);
  const [until, setUntil] = useState("");
  const [more, setMore] = useState(false);
  const [ending, setEnding] = useState(false);
  const [exportError, setExportError] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const isEditing = !!(existing || legacy);
  const roomForEvent = !!existing || saved.events.length < maxDailyEvents;
  const title = draft.title.trim() || (draft.kind === "pickup" ? "Recogida" : "");
  const invalidTime = !!draft.endTime && (!draft.time || draft.endTime <= draft.time);
  const invalidUntil = repeat && !!until && until < editor.day;
  const finalOccurrence = !!existing?.repeat?.until && existing.repeat.until <= editor.day;
  const store = async (events: FamilyEvent[]) => {
    if (await save(withCoordination(data, editor.day, { pickup: legacy ? undefined : saved.pickup, events }))) close();
  };
  const storeOccurrence = async (change: EventDetails | null | "end") => {
    if (await save(withOccurrence(data, sourceDay, editor.day, id, change))) close();
  };
  return <Modal title={more ? "Opciones del plan" : repeated ? "Editar solo este día" : isEditing ? "Editar plan" : "Nuevo plan"} caption={fullDate(editor.day)} close={close} saving={saving}>
    <form onSubmit={async (event) => {
      event.preventDefault();
      if (saving || deleteConfirm || ending) return;
      if (more) { if (!invalidTime && !invalidUntil) setMore(false); return; }
      if (!title || !roomForEvent || invalidTime || invalidUntil) return;
      const details = { ...draft, title };
      if (repeated) { await storeOccurrence(details); return; }
      const item: FamilyEvent = { ...details, id, repeat: repeat ? { until: until || undefined } : undefined };
      await store(existing ? saved.events.map((event) => event.id === id ? item : event) : [...saved.events, item]);
    }}>
      <div className="fc-dialog-body">
        {more ? <>
          <div className="fc-dates">
            <label>Hora de inicio<input type="time" value={draft.time} onChange={(e) => setDraft({ ...draft, time: e.target.value, endTime: e.target.value ? draft.endTime : undefined })} /></label>
            <label>Hora de fin (opcional)<input type="time" value={draft.endTime ?? ""} onChange={(e) => setDraft({ ...draft, endTime: e.target.value || undefined })} /></label>
          </div>
          {invalidTime && <p className="fc-error" role="alert">La hora de fin debe ser posterior al inicio.</p>}
          {repeat && <label className="fc-label">Repetir hasta (opcional)<input type="date" min={editor.day} max="2199-12-31"
            value={until} onChange={(e) => setUntil(e.target.value)} /></label>}
          {invalidUntil && <p className="fc-error" role="alert">La fecha final no puede ser anterior a este día.</p>}
          {repeated && (finalOccurrence ? <p className="fc-hint">Este es el último día de la repetición.</p> :
            <DangerAction label="Dejar de repetir después de este día" confirmLabel="Confirmar: quitar los siguientes días"
              prompt="Este plan y los anteriores se conservan; los siguientes dejan de aparecer."
              confirmed={ending} saving={saving} onCancel={() => setEnding(false)} onAction={async () => {
                if (!ending) { setEnding(true); return; }
                await storeOccurrence("end");
              }} />)}
          {!ending && <p className="fc-hint">Indica la hora de fin para detectar también cruces entre horas distintas.</p>}
        </> : <>
        <fieldset className="fc-plan-choices">
          <legend>Tipo de plan</legend>
          <div className="fc-segment">
            <button type="button" aria-pressed={!draft.kind} onClick={() => setDraft({ ...draft, kind: undefined })}>Actividad</button>
            <button type="button" aria-pressed={draft.kind === "pickup"} onClick={() => setDraft({ ...draft, kind: "pickup" })}>Recogida</button>
          </div>
        </fieldset>
        <div className="fc-dates fc-event-details">
          <label>Nombre del plan<input maxLength={72} required={!draft.kind} value={draft.title}
            placeholder={draft.kind ? "Ej. Recogida del cole" : "Ej. Pediatra"}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></label>
          <label>Hora (opcional)<input type="time" value={draft.time} onChange={(e) => setDraft({ ...draft, time: e.target.value, endTime: e.target.value ? draft.endTime : undefined })} /></label>
        </div>
        <fieldset className="fc-plan-choices">
          <legend>¿Quién se encarga?</legend>
          <div className="fc-segment fc-owner-choices">
            {["daniel", "cristina", "both", "pending"].map((item) => {
              const person = item as FamilyEvent["audience"];
              return <button key={person} type="button" aria-pressed={draft.audience === person}
                data-person={person === "daniel" || person === "cristina" ? person : undefined}
                onClick={() => setDraft({ ...draft, audience: person })}>
                {person === "pending" ? "Sin asignar" : person === "both" ? "Ambos" : names[person]}
              </button>;
            })}
          </div>
        </fieldset>
        {draft.kind === "pickup" && draft.audience === "pending" && <p className="fc-attention-note"><CircleAlert size={14} aria-hidden="true" /> Recogida pendiente. Elige quién va cuando lo sepáis.</p>}
        <div className="fc-event-tools fc-event-options">
          {repeated
            ? <span className="fc-hint"><Repeat2 size={15} aria-hidden="true" /> Plan semanal</span>
            : <button type="button" className="fc-soft" aria-pressed={repeat} onClick={() => setRepeat(!repeat)}><Repeat2 size={16} aria-hidden="true" /> Repetir cada semana</button>}
          <button type="button" className="fc-soft" onClick={() => { setMore(true); setEnding(false); setDeleteConfirm(false); }}>
            {draft.endTime ? <Clock3 size={15} aria-hidden="true" /> : <SlidersHorizontal size={15} aria-hidden="true" />}
            {invalidTime ? "Revisar hora de fin" : draft.endTime ? `Fin: ${draft.endTime}` : "Más opciones"}
          </button>
        </div>
        {isEditing && <div className="fc-event-tools">
          {occurrence && !deleteConfirm && <button type="button" className="fc-soft" onClick={() => {
            setExportError("");
            try { downloadFamilyPlan({ ...occurrence, id: occurrence.weekly ? `${id}-${editor.day}` : id, date: editor.day }); }
            catch (e) { setExportError(e instanceof Error ? e.message : "No se pudo exportar."); }
          }}><Download size={15} aria-hidden="true" /> Exportar .ics</button>}
          <DangerAction label={repeated ? "Quitar solo este día" : "Quitar plan"}
            confirmLabel={repeated ? "Confirmar: solo este día" : "Confirmar borrado"}
            prompt={repeated ? "Se quitará esta cita. Las demás semanas quedan igual." : "Este plan se quitará de la agenda."}
            confirmed={deleteConfirm} saving={saving} onCancel={() => setDeleteConfirm(false)} onAction={async () => {
              if (!deleteConfirm) { setDeleteConfirm(true); return; }
              if (repeated) await storeOccurrence(null);
              else await store(saved.events.filter((e) => e.id !== existing?.id));
            }} />
        </div>}
        </>}
        {!roomForEvent && <p className="fc-hint">Quita otro plan para poder guardar los cambios en esta recogida.</p>}
        {exportError && <p className="fc-error" role="alert">{exportError}</p>}
        {error && <div className="fc-save-conflict">
          <p className="fc-error" role="alert">{error}</p>
          {discardDraft && <button className="fc-soft" type="button" onClick={discardDraft}>Descartar borrador y actualizar</button>}
        </div>}
      </div>
      <footer className="fc-dialog-foot">
        <button type="button" className="fc-soft" onClick={close} disabled={saving}>Cancelar</button>
        <button type="submit" className="fc-primary" disabled={saving || ending || deleteConfirm || invalidTime || invalidUntil || (!more && (!title || !roomForEvent))}>
          {!saving && <Check size={16} aria-hidden="true" />}{saving ? "Guardando…" : more ? "Listo" : repeated ? "Guardar este día" : "Guardar plan"}
        </button>
      </footer>
    </form>
  </Modal>;
}

export function CalendarEditors(props: Props) {
  const { editor, ...shared } = props;
  if (editor.kind === "types") return <TypesEditor {...shared} />;
  if (editor.kind === "coordinate") return <EditEvent key={editor.day + (editor.eventId ?? "") + !!editor.legacyPickup} {...shared} editor={editor} />;
  return editor.kind === "day" ? <DayEditor {...shared} editor={editor} /> : <ScheduleEditor {...shared} editor={editor} />;
}
