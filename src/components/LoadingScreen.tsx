import { LoaderCircle } from "lucide-react";
import { BrandLogo } from "./BrandLogo";

interface LoadingScreenProps {
  title?: string;
  description?: string;
  compact?: boolean;
  overlay?: boolean;
}

/**
 * Shared loading feedback for route transitions and module data requests.
 * Keeps the interface visibly alive while work is in progress.
 */
export function LoadingScreen({
  title = "Cargando ToolHub",
  description = "Preparando tu espacio de trabajo...",
  compact = false,
  overlay = false,
}: LoadingScreenProps) {
  return (
    <div
      className={[
        "flex flex-col items-center justify-center text-center",
        overlay
          ? "fixed inset-x-0 top-[var(--app-header-height)] bottom-[env(safe-area-inset-bottom,0px)] z-30 bg-background px-6"
          : compact
            ? "min-h-[220px] w-full"
            : "flex-1 min-h-[220px] w-full px-6 py-12",
      ].join(" ")}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="relative mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-primary/15 bg-primary/10 text-primary shadow-sm">
        <BrandLogo className="h-9 w-9 rounded-lg" aria-hidden="true" />
        <LoaderCircle
          size={58}
          strokeWidth={1.5}
          className="absolute inset-[-3px] motion-safe:animate-spin text-primary/65"
          aria-hidden="true"
        />
      </div>
      <p className="text-sm font-bold tracking-tight text-foreground">{title}</p>
      <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-muted-foreground">
        {description}
      </p>
      <span className="sr-only">La operación sigue en curso.</span>
    </div>
  );
}
