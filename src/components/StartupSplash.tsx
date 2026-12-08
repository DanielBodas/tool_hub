"use client";

import { useEffect, useState } from "react";
import { BrandLogo } from "./BrandLogo";

/** The first document load only, not client-side navigation or data fetching. */
export function StartupSplash() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    // Let the server-rendered brand screen paint, then reveal the hydrated shell.
    // No minimum delay on any subsequent route navigation.
    const timer = window.setTimeout(() => setVisible(false), 250);
    return () => window.clearTimeout(timer);
  }, []);

  if (!visible) return null;

  return (
    <div data-testid="startup-splash" role="status" aria-label="Iniciando ToolHub"
      className="app-startup-splash fixed inset-0 z-[10000] flex flex-col items-center justify-center gap-4 bg-[#090d16] text-white">
      <BrandLogo className="h-24 w-24 rounded-3xl" aria-hidden="true" />
      <span className="text-xl font-black tracking-tight">ToolHub</span>
      <span className="h-5 w-5 rounded-full border-2 border-white/25 border-t-white motion-safe:animate-spin" aria-hidden="true" />
    </div>
  );
}
