import { BriefcaseBusiness, House, Palmtree, Coffee, CalendarHeart, Minus } from "lucide-react";
import { type Status } from "./model";

export const statusLabel: Record<Status, string> = {
  office: "Oficina", remote: "Teletrabajo", vacation: "Vacaciones", free: "Libre", leave: "Permiso",
};
const icons = { office: BriefcaseBusiness, remote: House, vacation: Palmtree, free: Coffee, leave: CalendarHeart };
export function StatusIcon({ status }: { status: Status | null }) {
  const Icon = status ? icons[status] : Minus;
  return <Icon size={16} aria-hidden="true" className="shrink-0" />;
}
