"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, LogOut } from "lucide-react";
import { useSecurity } from "./SecurityProvider";
import { BrandLogo } from "./BrandLogo";

interface ToolBaseLayoutProps {
  children: React.ReactNode;
  toolName: string;
  shortName?: string;
  deviceInsets?: boolean;
}

/**
 * ToolBaseLayout provides a 36px (h-9) mobile-first compact topbar.
 */
export function ToolBaseLayout({
  children,
  toolName,
  shortName,
  deviceInsets=false,
}: ToolBaseLayoutProps) {
  const { lock } = useSecurity();

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground transition-colors duration-150">
      {/* Mobile-optimized 36px (h-9) Top Bar */}
      <header className={`h-9 shrink-0 border-b border-border/50 sticky z-50 px-2 sm:px-4 flex items-center justify-between gap-2 select-none ${deviceInsets?"top-[env(safe-area-inset-top)] bg-card":"top-0 bg-card/90 backdrop-blur-xs"}`}>
        {/* Left: Exit to Dashboard */}
        <div className="flex items-center shrink-0">
          <Link
            href="/dashboard"
            className="flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold text-muted-foreground hover:text-foreground hover:bg-muted/80 transition-all active:scale-95"
            title="Volver al panel principal"
          >
            <ArrowLeft size={13} />
            <span className="inline">Panel</span>
          </Link>
        </div>

        {/* Center: Tool Name (Truncates safely on small screens) */}
        <div className="flex items-center gap-1.5 shrink min-w-0 overflow-hidden text-center px-1">
          <BrandLogo className="w-3.5 h-3.5 rounded-xs shrink-0 shadow-xs" />
          <span className="text-[11px] font-extrabold tracking-tight text-foreground uppercase truncate">
            {shortName?<><span className="sm:hidden">{shortName}</span><span className="hidden sm:inline">{toolName}</span></>:toolName}
          </span>
        </div>

        {/* Right: Quick Exit */}
        <div className="flex items-center shrink-0">
          <button
            onClick={() => lock()}
            className="flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold text-destructive/80 hover:text-destructive hover:bg-destructive/10 transition active:scale-95 cursor-pointer"
            title="Cerrar sesión"
          >
            <LogOut size={12} />
            <span className="hidden sm:inline">Salir</span>
          </button>
        </div>
      </header>

      {/* Main Mobile-Responsive Workspace */}
      <main className={`flex-1 w-full max-w-7xl mx-auto p-2 sm:p-4 md:p-6 flex flex-col min-h-0 ${deviceInsets?"[padding-left:max(0.5rem,env(safe-area-inset-left))] [padding-right:max(0.5rem,env(safe-area-inset-right))] [padding-bottom:max(0.5rem,env(safe-area-inset-bottom))] sm:[padding-left:max(1rem,env(safe-area-inset-left))] sm:[padding-right:max(1rem,env(safe-area-inset-right))]":""}`}>
        {children}
      </main>
    </div>
  );
}
