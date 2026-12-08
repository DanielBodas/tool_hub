import type { ReactNode } from "react";

interface ToolBaseLayoutProps {
  children: ReactNode;
  /** Kept for compatibility with existing and independently developed tools. */
  toolName: string;
  shortName?: string;
  deviceInsets?: boolean;
}

/** The root shell owns the header and safe areas, even while a tool loads. */
export function ToolBaseLayout({ children }: ToolBaseLayoutProps) {
  return (
    <div className="flex flex-1 min-w-0 flex-col bg-background text-foreground">
      <div className="flex flex-1 min-w-0 w-full max-w-7xl mx-auto p-2 sm:p-4 md:p-6 flex-col">
        {children}
      </div>
    </div>
  );
}
