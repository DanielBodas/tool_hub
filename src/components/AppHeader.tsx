"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, LogOut } from "lucide-react";
import { HeaderNav } from "./HeaderNav";
import { BrandLogo } from "./BrandLogo";
import { useSecurity } from "./SecurityProvider";

type ToolTitle = { id: string; name: string; shortName?: string };

export function AppHeader({ tools, preview }: { tools: ToolTitle[]; preview: boolean }) {
  const pathname = usePathname();
  const { lock } = useSecurity();
  const toolId = pathname?.startsWith("/tools/") ? pathname.split("/")[2] : undefined;
  const tool = tools.find(item => item.id === toolId);

  return (
    <header data-testid="app-header" className="app-header sticky top-0 z-40 shrink-0 border-b border-border/50">
      <div className="app-header-inner">
        <div className="container mx-auto h-[calc(var(--app-bar-height)-1px)] px-2 sm:px-4 flex min-w-0 items-center justify-between gap-2">
          {toolId ? (
            <>
              <Link href="/dashboard" aria-label="Volver al panel principal" className="flex shrink-0 h-full min-w-11 items-center gap-1 px-1.5 sm:px-2 text-xs font-bold text-muted-foreground hover:text-foreground">
                <ArrowLeft size={15} aria-hidden="true" /> Panel
              </Link>
              <div className="flex min-w-0 flex-1 items-center justify-center gap-1.5">
                {preview && <span className="shrink-0 rounded px-1 py-0.5 text-[9px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">TEST</span>}<BrandLogo className="hidden h-4 w-4 shrink-0 rounded-sm sm:block" aria-hidden="true" />
                <span className="truncate text-xs font-extrabold" title={tool?.name}>
                  <span className="sm:hidden">{tool?.shortName ?? tool?.name ?? "Herramienta"}</span>
                  <span className="hidden sm:inline">{tool?.name ?? "Herramienta"}</span>
                </span>
              </div>
              <button onClick={() => lock()} aria-label="Cerrar sesión" className="flex h-full min-w-11 shrink-0 items-center justify-center gap-1 px-1.5 sm:px-2 text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer">
                <LogOut size={15} aria-hidden="true" /><span className="hidden sm:inline">Salir</span>
              </button>
            </>
          ) : (
            <>
              <Link href="/dashboard" className="flex min-w-0 items-center gap-2 font-black text-sm tracking-tight text-foreground">
                <BrandLogo className="h-6 w-6 shrink-0 rounded-md" />
                <span className="truncate">ToolHub</span>{preview && <span className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">TEST</span>}
              </Link>
              <HeaderNav />
            </>
          )}
        </div>
      </div>
    </header>
  );
}
