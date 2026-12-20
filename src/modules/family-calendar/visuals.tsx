import { BriefcaseBusiness, House, Palmtree, Coffee, CalendarHeart, Minus, CalendarDays, UsersRound, Plane, HeartPulse, GraduationCap, Dumbbell, Clock } from "lucide-react";
import { builtIn, type DayType, type Status, type CustomIcon } from "./model";

export const iconLabels: Record<CustomIcon, string> = {
  calendar: "Calendario", family: "Familia", travel: "Viaje", health: "Salud",
  school: "Formación", sport: "Deporte", work: "Trabajo", time: "Horario",
};
const icons = { office: BriefcaseBusiness, remote: House, vacation: Palmtree, free: Coffee, leave: CalendarHeart };
const custom = { calendar: CalendarDays, family: UsersRound, travel: Plane, health: HeartPulse, school: GraduationCap, sport: Dumbbell, work: BriefcaseBusiness, time: Clock };

export function DayTypeIcon({ icon }: { icon: CustomIcon }) {
  const Icon = custom[icon];
  return <Icon size={16} aria-hidden="true" className="shrink-0" />;
}

export function StatusIcon({ status, types = [] }: { status: Status | null; types?: DayType[] }) {
  if (status && !builtIn(status)) return <DayTypeIcon icon={types.find((type) => type.id === status)?.icon ?? "calendar"} />;
  const Icon = status ? icons[status] : Minus;
  return <Icon size={16} aria-hidden="true" className="shrink-0" />;
}
