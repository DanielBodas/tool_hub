"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Archive, ArrowLeft, CalendarRange, ChevronLeft, ChevronRight, Download, Plus, RotateCcw, StickyNote, X } from "lucide-react";
import { activeSchedule, availableStatuses, builtInLabels, coordinationFor, customIcons, formatDate, labelKey, maxDailyEvents, maxDayTypes, maxTypeLabel, members, names, planFor, range, typeLabel, weekdays, withCoordination, withPlan, withSchedule, type CustomIcon, type CustomStatus, type DayType, type FamilyCalendar, type FamilyEvent, type Member, type Status } from "./model";
import { DayTypeIcon, StatusIcon, iconLabels } from "./visuals";
import { downloadFamilyPlan } from "./exportCalendar";
import "./calendar-compact-editors.css";

export type DatedEditor = { kind: "day" | "schedule"; person: Member; day: string };
export type CoordinationEditor = { kind: "coordinate"; day: string; eventId?: string; legacyPickup?: boolean };
export type Editor = DatedEditor | CoordinationEditor | { kind: "types" };
type Props<E = Editor> = { editor: E; data: FamilyCalendar; close: () => void; save: (data: FamilyCalendar) => Promise<boolean>; saving: boolean; error: string };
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
    <button type="submit" className="fc-primary" disabled={saving || disabled}>{saving ? "Guardando…" : "Guardar cambios"}</button>
  </footer>;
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
  const restore = hasOverride && <button className="fc-soft" type="button" disabled={saving} onClick={async () => {
    if (await save(withPlan(data, person, keys, null))) close();
  }}>{keys.length > 1 ? "Restaurar horario en este rango" : "Volver al horario habitual"}</button>;
  return <Modal title={details ? "Nota y detalles" : "Editar día"} caption={fullDate(editor.day)} close={close} saving={saving}>
    <form onSubmit={async (e) => {
      e.preventDefault();
      if (status && keys.length && await save(withPlan(data, person, keys, { status, note: note.trim(), ...(canTentative && tentative ? { tentative: true } : {}) }))) close();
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
            {choices.slice(pages.start, pages.end).map((s) => <button key={s} type="button" aria-pressed={status === s} onClick={() => setStatus(s)}><StatusIcon status={s} types={types} />{typeLabel(s, types)}</button>)}
          </div>
          <Pages {...pages} onChange={setStatusPage} label="Tipos de día" />
          {canTentative && <label className="fc-check"><input type="checkbox" checked={tentative} onChange={(event) => setTentative(event.target.checked)} /> Pendiente de confirmar</label>}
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
      <SaveFooter saving={saving} disabled={!status || !keys.length} back={details ? () => setDetails(false) : undefined} />
    </form>
  </Modal>;
}

function ScheduleEditor({ editor, data, close, save, saving, error }: Props<DatedEditor>) {
  const [person, setPerson] = useState(editor.person);
  const [from, setFrom] = useState(editor.day);
  const [days, setDays] = useState<(Status | null)[]>(activeSchedule(data.schedules[editor.person], editor.day)?.days ?? Array(7).fill(null));
  const [daysB, setDaysB] = useState<(Status | null)[] | undefined>(activeSchedule(data.schedules[editor.person], editor.day)?.daysB);
  const [week, setWeek] = useState<"A" | "B">("A");
  const [editDays, setEditDays] = useState(false);
  const visibleDays = week === "B" && daysB ? daysB : days;
  const versions = data.schedules[person];
  const next = versions.find((s) => s.from > from);
  return <Modal title="Horario habitual" caption={editDays ? `${names[person]} · Desde el ${formatDate(from, { day: "numeric", month: "long" })}` : "Los cambios empiezan en la fecha que elijas."} close={close} saving={saving}>
    <form onSubmit={async (e) => {
      e.preventDefault();
      if (!editDays) { if (from) setEditDays(true); return; }
      if (from && await save(withSchedule(data, person, { from, days, ...(daysB ? { daysB } : {}) }))) close();
    }}>
      <div className="fc-dialog-body">
        {!editDays ? <>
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
          {daysB && <p className="fc-hint">La semana de la fecha de inicio es la A.</p>}
        </> : <>
          {daysB && <div className="fc-segment" role="group" aria-label="Semana del patrón">{(["A", "B"] as const).map((w) =>
            <button type="button" key={w} aria-pressed={week === w} onClick={() => setWeek(w)}>Semana {w}</button>)}</div>}
          <div className="fc-week-editor fc-week-editor-compact">
            {weekdays.map((day, i) => <label key={day}><span>{day}</span><select value={visibleDays[i] ?? ""} onChange={(e) => {
              const status = availableStatuses(data.dayTypes, visibleDays[i]).find((s) => s === e.target.value) ?? null;
              const updated = visibleDays.map((dayStatus, j) => i === j ? status : dayStatus);
              if (week === "B") setDaysB(updated);
              else setDays(updated);
            }}><option value="">Sin plan</option>{availableStatuses(data.dayTypes, visibleDays[i]).map((s) => <option key={s} value={s}>{typeLabel(s, data.dayTypes)}</option>)}</select></label>)}
          </div>
        </>}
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
            <button type="button" className="fc-type-edit" aria-label={`Editar ${type.label}`} onClick={() => edit(type)} disabled={saving}><DayTypeIcon icon={type.icon} />{type.label}</button>}
          <button type="button" className="fc-icon" aria-label={showArchived ? `Recuperar ${type.label}` : `Archivar ${type.label}`}
            title={showArchived ? "Recuperar tipo" : "Archivar sin borrar del calendario"} disabled={saving}
            onClick={async () => {
              const updated = data.dayTypes.map((t) => t.id === type.id ? { ...t, archived: !t.archived } : t);
              if (await save({ ...data, dayTypes: updated }) && showArchived) {
                setShowArchived(false);
                setPage(Math.max(0, Math.floor(updated.filter((t) => !t.archived).findIndex(({ id }) => id === type.id) / 4)));
              }
            }}>{showArchived ? <RotateCcw size={16} /> : <Archive size={16} />}</button>
        </div>)}
      </div>}
      <Pages {...pages} onChange={setPage} label="Tipos personalizados" />
      {archived.length > 0 && <button type="button" className="fc-soft" aria-expanded={showArchived} onClick={() => { setShowArchived(!showArchived); setPage(0); }}>
        {showArchived ? "Ver tipos activos" : `Archivados (${archived.length})`}
      </button>}
      {data.dayTypes.length > 0 && !showArchived && <p className="fc-hint">Archivar lo oculta al elegir, sin borrar los días donde ya se usa.</p>}
      {error && <p className="fc-error" role="alert">{error}</p>}
    </div>}
  </Modal>;
}

function EditEvent({ editor, data, close, save, saving, error }: Props<CoordinationEditor>) {
  const saved = coordinationFor(data, editor.day);
  const existing = saved.events.find((event) => event.id === editor.eventId);
  const legacy = editor.legacyPickup ? saved.pickup : undefined;
  const [draft, setDraft] = useState<FamilyEvent>(() => existing ??
    { id: crypto.randomUUID(), title: legacy ? "Recogida" : "", time: "", audience: legacy ?? "pending", kind: legacy ? "pickup" : undefined });
  const [exportError, setExportError] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const isEditing = !!(existing || legacy);
  const roomForEvent = !!existing || saved.events.length < maxDailyEvents;
  const title = draft.title.trim() || (draft.kind === "pickup" ? "Recogida" : "");
  const store = async (events: FamilyEvent[]) => {
    if (await save(withCoordination(data, editor.day, { pickup: legacy ? undefined : saved.pickup, events }))) close();
  };
  return <Modal title={isEditing ? "Editar plan" : "Nuevo plan"} caption={fullDate(editor.day)} close={close} saving={saving}>
    <form onSubmit={async (event) => {
      event.preventDefault();
      if (!title || !roomForEvent || saving) return;
      const item = { ...draft, title };
      await store(existing ? saved.events.map((event) => event.id === item.id ? item : event) : [...saved.events, item]);
    }}>
      <div className="fc-dialog-body">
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
          <label>Hora (opcional)<input type="time" value={draft.time} onChange={(e) => setDraft({ ...draft, time: e.target.value })} /></label>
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
        {draft.kind === "pickup" && draft.audience === "pending" && <p className="fc-hint">Se marcará como recogida pendiente hasta que elijáis quién va.</p>}
        {isEditing && <div className="fc-event-tools">
          {existing && <button type="button" className="fc-soft" onClick={() => {
            setExportError("");
            try { downloadFamilyPlan({ ...existing, date: editor.day }); }
            catch (e) { setExportError(e instanceof Error ? e.message : "No se pudo exportar."); }
          }}><Download size={15} aria-hidden="true" /> Exportar .ics</button>}
          <button type="button" className="fc-soft" disabled={saving} onClick={async () => {
            if (!deleteConfirm) { setDeleteConfirm(true); return; }
            await store(saved.events.filter((e) => e.id !== existing?.id));
          }}>{deleteConfirm ? "Confirmar borrado" : "Quitar plan"}</button>
        </div>}
        {!roomForEvent && <p className="fc-hint">Quita otro plan para poder guardar los cambios en esta recogida.</p>}
        {exportError && <p className="fc-error" role="alert">{exportError}</p>}
        {error && <p className="fc-error" role="alert">{error}</p>}
      </div>
      <footer className="fc-dialog-foot">
        <button type="button" className="fc-soft" onClick={close} disabled={saving}>Cancelar</button>
        <button type="submit" className="fc-primary" disabled={!title || !roomForEvent || saving}>{saving ? "Guardando…" : "Guardar plan"}</button>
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
