"use client";

import { CalendarHeart, CalendarRange, ChevronLeft, ChevronRight, CircleAlert, Plus } from "lucide-react";
import type { Editor } from "./CalendarEditors";
import { addDays, coordinationFor, formatDate, maxDailyEvents, members, names, pendingPickupCount, planFor, sortedEvents, type FamilyCalendar, type Member, type FamilyEvent } from "./model";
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

export function WeekRows({ data, days, current, open, openAgenda, leaveDays, highlightOffice }: {
  data: FamilyCalendar; days: string[]; current: string; open: (editor: Editor) => void; openAgenda: (key: string) => void;
  leaveDays: ReadonlySet<string>; highlightOffice: boolean;
}) {
  return <div className="fc-week">
    <div className="fc-week-head" aria-hidden="true"><span>Agenda</span>{members.map((p) => <span key={p} data-person={p}><i className="fc-dot" />{names[p]}</span>)}</div>
    {days.map((day) => {
      const both = !leaveDays.has(day) && members.every((p) => {
        const plan = planFor(data, p, day);
        return plan.status === "office" && !plan.tentative;
      });
      const coordination = coordinationFor(data, day);
      const count = coordination.events.length + Number(!!coordination.pickup);
      const pending = pendingPickupCount(coordination);
      const leave = leaveDays.has(day);
      return <div className="fc-day" key={day} data-today={day === current || undefined} data-office={highlightOffice && both || undefined}>
        <button type="button" className="fc-date" title="Abrir la agenda de este día"
          aria-label={`Ver agenda del ${shortDate(day)}${count ? `, ${count} ${count === 1 ? "plan" : "planes"}` : ""}${pending ? ", recogida pendiente" : ""}${leave ? ", permiso de nacimiento" : ""}`}
          aria-current={day === current ? "date" : undefined} onClick={() => openAgenda(day)}>
          <span>{formatDate(day, { weekday: "short" }).replace(".", "")}</span>
          <strong>{Number(day.slice(8))}<ChevronRight size={10} aria-hidden="true" /></strong>
          {(count > 0 || leave) && <small className="fc-date-hint" data-pending={pending > 0 || undefined} aria-hidden="true">
            {pending > 0 ? <CircleAlert size={10} /> : <CalendarRange size={10} />}{count || <CalendarHeart size={10} />}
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
          {more && <span aria-hidden="true" className="fc-extra-dot" data-pending={pendingPickupCount(extra) > 0 || undefined} />}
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

type AgendaItem = Omit<FamilyEvent, "id"> & { id?: string };

function EventRow({ event, day, open }: { event: AgendaItem; day: string; open: (editor: Editor) => void }) {
  const who = event.audience === "both" ? "Ambos" : event.audience === "pending" ? "Sin asignar" : names[event.audience];
  const pending = event.kind === "pickup" && event.audience === "pending";
  return <button type="button" className="fc-agenda-event" data-pending={pending || undefined}
    onClick={() => open({ kind: "coordinate", day, eventId: event.id, legacyPickup: !event.id })}>
    <strong>{event.time || "Sin hora"}</strong>
    <span><b>{event.title}</b><small>
      {pending ? <CircleAlert aria-hidden="true" size={12} /> : null}
      {event.kind === "pickup" && event.title !== "Recogida" ? "Recogida · " : ""}
      {pending ? "Pendiente de asignar" : event.audience === "pending" ? "Sin asignar" : `Se encarga: ${who}`}
    </small></span><ChevronRight size={16} aria-hidden="true" />
  </button>;
}

export function AgendaDay({ data, day, open, leaveDays, perPage, page, setPage }: {
  data: FamilyCalendar; day: string; open: (editor: Editor) => void; leaveDays: ReadonlySet<string>;
  perPage: number; page: number; setPage: (page: number) => void;
}) {
  const { events, pickup } = coordinationFor(data, day);
  const items = sortedEvents<AgendaItem>(pickup ? [...events, { title: "Recogida", time: "", audience: pickup, kind: "pickup" }] : events);
  const pages = Math.ceil(items.length / perPage);
  const index = Math.max(0, Math.min(page, pages - 1));
  return <div className="fc-agenda">
    <h2 className="fc-agenda-title">Jornada de cada uno</h2>
    <div className="fc-agenda-plans">{members.map((person) => <PlanButton key={person} data={data} person={person} day={day} showPerson open={open} />)}</div>
    {leaveDays.has(day) && <div className="fc-agenda-leave"><CalendarHeart size={15} /> Daniel · Permiso de nacimiento</div>}
    <div className="fc-agenda-head">
      <h2 className="fc-agenda-title"><CalendarRange size={15} aria-hidden="true" /> Agenda del día</h2>
      <button type="button" className="fc-soft" onClick={() => open({ kind: "coordinate", day })} disabled={events.length >= maxDailyEvents}>
        <Plus size={16} aria-hidden="true" /> Añadir plan
      </button>
    </div>
    {items.length ? <div className="fc-agenda-list">
      {items.slice(index * perPage, (index + 1) * perPage).map((event) => <EventRow key={event.id ?? "legacy-pickup"} event={event} day={day} open={open} />)}
    </div> : <p className="fc-agenda-empty">Añade citas, actividades o recogidas. Cada plan tiene su hora y quién se encarga.</p>}
    <PageStepper page={index} count={pages} label="Planes del día" onChange={setPage} />
  </div>;
}
