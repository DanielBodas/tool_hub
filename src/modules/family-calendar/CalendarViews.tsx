"use client";

import { CalendarHeart, CalendarRange, ChevronLeft, ChevronRight, CircleAlert, Plus, UsersRound } from "lucide-react";
import type { Editor } from "./CalendarEditors";
import { addDays, coordinationFor, formatDate, members, names, planFor, sortedEvents, type FamilyCalendar, type Member, type FamilyEvent } from "./model";
import { typeLabel } from "./model";
import { StatusIcon } from "./visuals";

export const shortDate = (key: string) => formatDate(key, { day: "numeric", month: "short" });

function PlanButton({ data, person, day, showPerson, open }: {
  data: FamilyCalendar; person: Member; day: string; showPerson?: boolean; open: (editor: Editor) => void;
}) {
  const { status, tentative, note } = planFor(data, person, day);
  const label = status ? typeLabel(status, data.dayTypes) : "Sin plan";
  return <button type="button" className="fc-plan" data-person={person} data-status={status || undefined}
    data-tentative={tentative || undefined} aria-label={`${names[person]}, ${shortDate(day)}: ${label}${tentative ? " por confirmar" : ""}${note ? ". " + note : ""}`}
    onClick={() => open({ kind: "day", person, day })}>
    {showPerson && <span className="fc-plan-person">{names[person]}</span>}
    <span className="fc-plan-status"><StatusIcon status={status} types={data.dayTypes} /><span title={label}>{label}</span>
      {tentative && <small aria-hidden="true">?</small>}{note && <span className="fc-note-dot" aria-hidden="true" />}
    </span>
  </button>;
}

function DayIndicators({ data, day, leaveDays }: { data: FamilyCalendar; day: string; leaveDays: ReadonlySet<string> }) {
  const { pickup, events } = coordinationFor(data, day);
  const leave = leaveDays.has(day);
  return <>{pickup === "pending" && <CircleAlert size={13} className="fc-indicator-pending" aria-label="Recogida sin cubrir" />}
    {pickup && pickup !== "pending" && <UsersRound size={13} data-person={pickup} aria-label={`Recogida: ${names[pickup]}`} />}
    {events.length > 0 && <span className="fc-event-count" aria-label={`${events.length} planes`}>{events.length}</span>}
    {leave && <CalendarHeart size={13} aria-label="Permiso de nacimiento" />}
    {!pickup && !events.length && !leave && <span className="fc-indicator-empty" aria-hidden="true">·</span>}</>;
}

export function WeekRows({ data, days, current, open, openAgenda, leaveDays, highlightOffice }: {
  data: FamilyCalendar; days: string[]; current: string; open: (editor: Editor) => void; openAgenda: (key: string) => void;
  leaveDays: ReadonlySet<string>; highlightOffice: boolean;
}) {
  return <div className="fc-week">
    <div className="fc-week-head" aria-hidden="true"><span>Día</span>{members.map((p) => <span key={p} data-person={p}><i className="fc-dot" />{names[p]}</span>)}<span>Planes</span></div>
    {days.map((day) => {
      const both = !leaveDays.has(day) && members.every((p) => {
        const plan = planFor(data, p, day);
        return plan.status === "office" && !plan.tentative;
      });
      return <div className="fc-day" key={day} data-today={day === current || undefined} data-office={highlightOffice && both || undefined}>
        <button type="button" className="fc-date" aria-label={`Ver agenda del ${shortDate(day)}`} aria-current={day === current ? "date" : undefined} onClick={() => openAgenda(day)}>
          <span>{formatDate(day, { weekday: "short" }).replace(".", "")}</span><strong>{Number(day.slice(8))}</strong>
        </button>
        {members.map((person) => <PlanButton key={person} data={data} person={person} day={day} open={open} />)}
        <button type="button" className="fc-day-indicators" onClick={() => openAgenda(day)} aria-label={`Planes del ${shortDate(day)}`}>
          <DayIndicators data={data} day={day} leaveDays={leaveDays} />
        </button>
        {both && <span className="fc-sr">Ambos en oficina</span>}
      </div>;
    })}
  </div>;
}

export function MonthGrid({ data, start, month, rows, current, open, leaveDays }: {
  data: FamilyCalendar; start: string; month: string; rows: number; current: string; open: (day: string) => void; leaveDays: ReadonlySet<string>;
}) {
  return <>
    <div className="fc-month">
      {["L", "M", "X", "J", "V", "S", "D"].map((label) => <span key={label} className="fc-day-letter" aria-hidden="true">{label}</span>)}
      {Array.from({ length: rows * 7 }, (_, i) => addDays(start, i)).map((day) => {
        if (day.slice(0, 7) !== month.slice(0, 7)) return <span key={day} aria-hidden="true" />;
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
    <div className="fc-legend"><span data-person="daniel"><i className="fc-dot" />Daniel</span><span data-person="cristina"><i className="fc-dot" />Cristina</span><span className="fc-legend-note">Toca un día para abrir su agenda</span></div>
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

function EventRow({ event, day, open }: { event: FamilyEvent; day: string; open: (editor: Editor) => void }) {
  return <button type="button" className="fc-agenda-event" aria-label={`${event.time || "Sin hora"}: ${event.title}`}
    onClick={() => open({ kind: "coordinate", day, eventId: event.id })}>
    <strong>{event.time || "Sin hora"}</strong><span>{event.title}<small>{event.audience === "both" ? "Ambos" : names[event.audience]}</small></span><ChevronRight size={17} />
  </button>;
}

export function AgendaDay({ data, day, open, leaveDays, perPage, page, setPage }: {
  data: FamilyCalendar; day: string; open: (editor: Editor) => void; leaveDays: ReadonlySet<string>;
  perPage: number; page: number; setPage: (page: number) => void;
}) {
  const coordination = coordinationFor(data, day);
  const events = sortedEvents(coordination.events);
  const pages = Math.ceil(events.length / perPage);
  const index = Math.max(0, Math.min(page, pages - 1));
  return <div className="fc-agenda">
    <div className="fc-agenda-plans">{members.map((person) => <PlanButton key={person} data={data} person={person} day={day} showPerson open={open} />)}</div>
    <div className="fc-agenda-actions">
      <button type="button" className="fc-soft" data-pending={coordination.pickup === "pending" || undefined} onClick={() => open({ kind: "coordinate", day })}>
        <UsersRound size={15} />{coordination.pickup ? coordination.pickup === "pending" ? "Recogida pendiente" : `Recogida · ${names[coordination.pickup]}` : "Recogida"}
      </button>
      <button type="button" className="fc-soft" onClick={() => open({ kind: "coordinate", day, newEvent: true })} disabled={events.length >= 12}>
        <Plus size={16} /> Añadir plan
      </button>
    </div>
    {leaveDays.has(day) && <div className="fc-agenda-leave"><CalendarHeart size={15} /> Daniel · Permiso de nacimiento</div>}
    <div className="fc-agenda-title"><CalendarRange size={14} /> Agenda <small>Por hora</small></div>
    {events.length ? <div className="fc-agenda-list">
      {events.slice(index * perPage, (index + 1) * perPage).map((event) => <EventRow key={event.id} event={event} day={day} open={open} />)}
    </div> : <p className="fc-agenda-empty">Aún no hay planes para este día.</p>}
    <PageStepper page={index} count={pages} label="Planes del día" onChange={setPage} />
  </div>;
}
