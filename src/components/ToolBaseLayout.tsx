import type { ReactNode } from "react";

interface ToolBaseLayoutProps {
  children: ReactNode;
  /** Kept for compatibility with existing and independently developed tools. */
  toolName: string;
  shortName?: string;
  deviceInsets?: boolean;
  fullViewport?: boolean;
}

/** The root shell owns the header and safe areas, even while a tool loads. */
export function ToolBaseLayout({ children, fullViewport = false }: ToolBaseLayoutProps) {
  return (
    <div data-tool-full-viewport={fullViewport ? "true" : undefined} className={`flex flex-1 min-w-0 flex-col bg-background text-foreground ${fullViewport ? "min-h-0 overflow-hidden" : ""}`}>
      <div className={fullViewport ? "flex flex-1 min-h-0 min-w-0 w-full flex-col overflow-hidden" : "flex flex-1 min-w-0 w-full max-w-7xl mx-auto px-2 pt-1 pb-2 sm:px-4 sm:pt-2 sm:pb-4 md:px-6 md:pt-3 md:pb-6 flex-col"}>
        {children}
      </div>
    </div>
  );
}

