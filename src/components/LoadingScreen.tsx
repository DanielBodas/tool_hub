import { BrandLogo } from "./BrandLogo";

interface LoadingScreenProps {
  title?: string;
  description?: string;
  compact?: boolean;
  overlay?: boolean;
}

/** One treatment for route and module loading. Never hold the ready screen. */
export function LoadingScreen({ title = "Abriendo ToolHub", description, compact = false, overlay = false }: LoadingScreenProps) {
  const size = overlay
    ? "fixed inset-x-0 top-[var(--app-header-height)] bottom-[env(safe-area-inset-bottom,0px)] z-30 bg-background"
    : compact ? "w-full" : "flex-1 w-full";
  return (
    <div className={`hub-loading ${size}`} role="status" aria-busy="true">
      <BrandLogo className="hub-loading-mark" aria-hidden="true" />
      <p className="hub-loading-title">{title}</p>
      <span className="hub-loading-track" aria-hidden="true"><span /></span>
      {description && <p className="hub-subtle max-w-xs">{description}</p>}
    </div>
  );
}
