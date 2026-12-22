import { Scale } from "lucide-react";
import type { ToolMeta } from "@/config/tools";

/**
 * Metadata for the Baby Weight Tracker tool.
 * This is the single source of truth for everything the hub needs
 * to know about this tool: display info, routing, and auth config.
 */
export const metadata: ToolMeta = {
  id: "baby-weight-tracker",
  name: "Peso del bebé",
  description: "Registra el peso del bebé y sigue su evolución.",
  icon: Scale,
  category: "Salud",
};
