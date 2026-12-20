"use client";

import { CalendarHeart, CalendarRange, ChevronLeft, ChevronRight, CircleAlert, Pencil, Plus, Repeat2, StickyNote } from "lucide-react";
import type { Editor } from "./CalendarEditors";
import { addDays, coordinationFor, formatDate, maxDailyEvents, members, names, occurrencesOnDay, overlappingPeople, pendingPickupCount, planFor, sortedEvents, weekday, weeklyEvents, type FamilyCalendar, type Member, type EventDetails } from "./model";
import { typeLabel } from "./model";
import { StatusIcon } from "./visuals";

export const shortDate = (key: string) => formatDate(key, { day: "numeric", month: "short" });

function PlanButton({ data, person, day, showPerson, open }: {
  data: FamilyCalendar; person: Member; day: string; showPerson?: boolean; open: (editor: Editor) => void;
}) {
  const { status, tentative, note } = planFor(data, person, day);
  const label = status ? typeLabel(status, data.dayTypes) : "Sin definir";
  return <button type="button" className="fc-plan" data-person={person} data-status={status || undefined}
    data-tentative={tentative || undefined} aria-label={`${names[person]}, ${shortDate(day)}: ${label}${tentative ? " por confirmar" : ""}${note ? ". " + note : ""}`}
    onClick={() => open({ kind: "day", person, day })}>
    {showPerson && <span className="fc-plan-person">{names[person]}<Pencil size={12} aria-hidden="true" /></span>}
    <span className="fc-plan-status"><StatusIcon status={status} types={data.dayTypes} /><span title={label}>{label}</span>
      {tentative && <CircleAlert className="fc-plan-tentative" size={13} aria-hidden="true" />}{note && <StickyNote className="fc-plan-note" size={12} aria-hidden="true" />}
    </span>
  </button>;
}

export function WeekRows({ data, days, current, open, openAgenda, leaveDays, highlightOffice }: {
  data: FamilyCalendar; days: string[]; current: string; open: (editor: Editor) => void; openAgenda: (key: string) => void;
  leaveDays: ReadonlySet<string>; highlightOffice: boolean;
}) {
  const series = weeklyEvents(data);
  return <div className="fc-week">
    <div className="fc-week-head" aria-hidden="true"><span>Agenda</span>{members.map((p) => <span key={p} data-person={p}><i className="fc-dot" />{names[p]}</span>)}</div>
    {days.map((day) => {
      const both = !leaveDays.has(day) && members.every((p) => {
        const plan = planFor(data, p, day);
        return plan.status === "office" && !plan.tentative;
      });
      const coordination = coordinationFor(data, day);
      const events = occurrencesOnDay(data, day, series);
      const count = events.length + Number(!!coordination.pickup);
      const pending = pendingPickupCount(coordination, events);
      const clash = overlappingPeople(events).size > 0;
      const leave = leaveDays.has(day);
      return <div className="fc-day" key={day} data-today={day === current || undefined} data-weekend={weekday(day) >= 5 || undefined} data-office={highlightOffice && both || undefined}>
        <button type="button" className="fc-date" title="Abrir la agenda de este día"
          aria-label={`Ver agenda del ${shortDate(day)}${count ? `, ${count} ${count === 1 ? "plan" : "planes"}` : ""}${pending ? ", recogida pendiente" : ""}${clash ? ", planes solapados" : ""}${leave ? ", permiso de nacimiento" : ""}`}
          aria-current={day === current ? "date" : undefined} onClick={() => openAgenda(day)}>
          <span>{formatDate(day, { weekday: "short" }).replace(".", "")}</span>
          <strong>{Number(day.slice(8))}<ChevronRight size={10} aria-hidden="true" /></strong>
          {(count > 0 || leave) && <small className="fc-date-hint" data-pending={pending > 0 || clash || undefined} aria-hidden="true">
            {pending > 0 || clash ? <CircleAlert size={10} /> : <CalendarRange size={10} />}{count || <CalendarHeart size={10} />}
          </small>}
        </button>
        {members.map((person) => <PlanButton key={person} data={data} person={person} day={day} open={open} />)}
        {both && <span className="fc-sr">Ambos en oficina</span>}
      </div>;
    })}
  </div>;
}

export function MonthGrid({ data, start, month, rows, current, open, leaveDays }: {
  data: FamilyCalendar; start: string; month: string; rows: number; current: string; open: (day: string) => void; leaveDays: ReadonlySet<string>;
}) {
  const series = weeklyEvents(data);
  return <>
    <div className="fc-month">
      {["L", "M", "X", "J", "V", "S", "D"].map((label) => <span key={label} className="fc-day-letter" aria-hidden="true">{label}</span>)}
      {Array.from({ length: rows * 7 }, (_, i) => addDays(start, i)).map((day) => {
        if (day.slice(0, 7) !== month.slice(0, 7)) return <span key={day} aria-hidden="true" />;
        const plans = members.map((p) => planFor(data, p, day));
        const extra = coordinationFor(data, day);
        const events = occurrencesOnDay(data, day, series);
        const more = events.length || extra.pickup || leaveDays.has(day);
        const clash = overlappingPeople(events).size > 0;
        const pending = pendingPickupCount(extra, events) > 0;
        return <button key={day} className="fc-month-day" data-weekend={weekday(day) >= 5 || undefined} type="button" aria-current={day === current ? "date" : undefined}
          aria-label={`${shortDate(day)} · ${plans.map((plan, i) => names[members[i]] + ": " + (plan.status ? typeLabel(plan.status, data.dayTypes) + (plan.tentative ? " por confirmar" : "") : "Sin definir")).join(", ")}${more ? "; con planes o permisos" : ""}${pending ? "; recogida pendiente" : ""}${clash ? "; planes solapados" : ""}`}
          onClick={() => open(day)}>
          <span>{Number(day.slice(8))}</span>
          <span className="fc-month-pair" aria-hidden="true">{members.map((p, i) => {
            const status = plans[i].status;
            return <i key={p} data-person={p} data-status={status ?? undefined} data-tentative={plans[i].tentative || undefined}>
              {status && <StatusIcon status={status} types={data.dayTypes} />}
            </i>;
          })}</span>
          {more && <span aria-hidden="true" className="fc-extra-dot" data-pending={pending || clash || undefined}>{(pending || clash) && <CircleAlert size={10} />}</span>}
        </button>;
      })}
    </div>
    <div className="fc-legend" aria-label="Leyenda del mes">
      <span data-person="daniel"><i className="fc-dot" />Daniel</span><span data-person="cristina"><i className="fc-dot" />Cristina</span>
      <span className="fc-legend-note"><i className="fc-legend-dot" aria-hidden="true" /> Agenda</span>
      <span className="fc-legend-alert"><CircleAlert size={12} aria-hidden="true" /> Aviso</span>
    </div>
  </>;
}

export function PageStepper({ page, count, label, onChange }: { page: number; count: number; label: string; onChange: (page: number) => void }) {
  if (count < 2) return null;
  return <nav className="fc-pages" aria-label={label}>
    <button type="button" className="fc-icon" aria-label={`${label}: anterior`} onClick={() => onChange(page - 1)} disabled={page === 0}><ChevronLeft size={17} /></button>
    <span aria-live="polite">{page + 1} de {count}</span>
    <button type="button" className="fc-icon" aria-label={`${label}: siguiente`} onClick={() => onChange(page + 1)} disabled={page + 1 >= count}><ChevronRight size={17} /></button>
  </nav>;
}

type AgendaItem = EventDetails & { id?: string; sourceDay?: string; weekly?: boolean };

function EventRow({ event, day, open, conflict }: { event: AgendaItem; day: string; open: (editor: Editor) => void; conflict?: Set<Member> }) {
  const who = event.audience === "both" ? "Ambos" : event.audience === "pending" ? "Sin asignar" : names[event.audience];
  const person = event.audience === "daniel" || event.audience === "cristina" ? event.audience : undefined;
  const pending = event.kind === "pickup" && event.audience === "pending";
  return <button type="button" className="fc-agenda-event" data-pending={pending || !!conflict || undefined}
    onClick={() => open({ kind: "coordinate", day, eventId: event.id, sourceDay: event.sourceDay, legacyPickup: !event.id })}>
    <strong>{event.time || "Sin hora"}{event.endTime && <small className="fc-event-end">a {event.endTime}</small>}</strong>
    <span><b>{event.title}{event.weekly && <Repeat2 size={12} className="fc-recurs" aria-label="Se repite cada semana" />}</b><small className="fc-event-meta">
      {pending ? <CircleAlert aria-hidden="true" size={12} /> : null}
      {event.kind === "pickup" && event.title !== "Recogida" ? "Recogida · " : ""}
      {pending ? "Pendiente de asignar" : event.audience === "pending" ? "Sin asignar" : <span className="fc-event-owner" data-person={person}>{person && <i className="fc-dot" aria-hidden="true" />}{who}</span>}
    </small>{conflict && <small className="fc-event-conflict"><CircleAlert aria-hidden="true" size={12} /> Se solapa · {[...conflict].map((person) => names[person]).join(" y ")}</small>}</span><ChevronRight size={16} aria-hidden="true" />
  </button>;
}

export function AgendaDay({ data, day, open, leaveDays, perPage, page, setPage }: {
  data: FamilyCalendar; day: string; open: (editor: Editor) => void; leaveDays: ReadonlySet<string>;
  perPage: number; page: number; setPage: (page: number) => void;
}) {
  const { events, pickup } = coordinationFor(data, day);
  const visible = occurrencesOnDay(data, day);
  const conflicts = overlappingPeople(visible);
  const items = sortedEvents<AgendaItem>(pickup ? [...visible, { title: "Recogida", time: "", audience: pickup, kind: "pickup" }] : visible);
  const pages = Math.ceil(items.length / perPage);
  const index = Math.max(0, Math.min(page, pages - 1));
  return <div className="fc-agenda">
    <section className="fc-jornada" aria-label="Jornada de cada uno">
      <div className="fc-agenda-plans">{members.map((person) => <PlanButton key={person} data={data} person={person} day={day} showPerson open={open} />)}</div>
      {leaveDays.has(day) && <div className="fc-agenda-leave"><CalendarHeart size={15} aria-hidden="true" /> Daniel · Permiso de nacimiento</div>}
    </section>
    <section className="fc-agenda-main" aria-labelledby="fc-agenda-title">
    <div className="fc-agenda-head">
      <h2 className="fc-agenda-title" id="fc-agenda-title"><CalendarRange size={15} aria-hidden="true" /> Agenda del día</h2>
      <button type="button" className="fc-soft" data-intent="edit" onClick={() => open({ kind: "coordinate", day })} disabled={events.length >= maxDailyEvents}>
        <Plus size={16} aria-hidden="true" /> Añadir plan
      </button>
    </div>
    {items.length ? <ul className="fc-agenda-list">
      {items.slice(index * perPage, (index + 1) * perPage).map((event) => <li key={event.id ?? "legacy-pickup"}>
        <EventRow event={event} day={day} open={open} conflict={event.id ? conflicts.get(event.id) : undefined} />
      </li>)}
    </ul> : <p className="fc-agenda-empty"><CalendarRange size={15} aria-hidden="true" /> Aún no hay planes para este día.</p>}
    <PageStepper page={index} count={pages} label="Planes del día" onChange={setPage} />
    </section>
  </div>;
}
