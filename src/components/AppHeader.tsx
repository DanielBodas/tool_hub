"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { beginHubRouteMotion, findVisibleHeaderTitle, isNormalHubNavigation, subscribeHubRouteTitle, getHubRouteTitle, getServerHubRouteTitle } from "@/lib/hub-route-motion";
import { ChevronLeft, ArrowLeft, LogOut } from "lucide-react";
import { HeaderNav } from "./HeaderNav";
import { BrandLogo } from "./BrandLogo";
import { useSecurity } from "./SecurityProvider";

type ToolTitle = { id: string; name: string; shortName?: string };

export function AppHeader({ tools, preview }: { tools: ToolTitle[]; preview: boolean }) {
  const pathname = usePathname();
  const { lock } = useSecurity();
  const pending = useSyncExternalStore(subscribeHubRouteTitle, getHubRouteTitle, getServerHubRouteTitle);
  const toolId = pathname?.startsWith("/tools/") ? pathname.split("/")[2] : pathname === "/dashboard" ? pending ?? undefined : undefined;
  const tool = tools.find(item => item.id === toolId);

  return (
    <header data-testid="app-header" data-hub-path={pathname ?? ""} data-environment={preview ? "preview" : "production"} className="app-header sticky top-0 z-40 shrink-0 border-b border-border/50">
      <div className="app-header-inner">
        <div className="container mx-auto h-[calc(var(--app-bar-height)-1px)] px-2 sm:px-4 flex min-w-0 items-center justify-between gap-2">
          {toolId ? (
            <>
              <Link href="/dashboard" onClick={event => {
                if (isNormalHubNavigation(event)) beginHubRouteMotion(toolId, "back", findVisibleHeaderTitle(toolId));
              }} aria-label="Volver al panel principal" className="flex shrink-0 h-full min-w-11 items-center gap-1 px-1.5 sm:px-2 text-xs font-bold text-muted-foreground hover:text-foreground">
                <ArrowLeft size={15} aria-hidden="true" /> Panel
              </Link>
              <div className="flex min-w-0 flex-1 items-center justify-center gap-1.5">
                <BrandLogo className="hidden h-4 w-4 shrink-0 rounded-sm sm:block" aria-hidden="true" />
                <span className="hub-header-stack min-w-0 text-center" title={tool?.name}>
                  <span className="hub-header-name text-base sm:text-lg leading-tight font-extrabold">
                  <span className="block truncate sm:hidden" data-hub-tool-title={toolId} data-hub-title-kind="header">{tool?.shortName ?? tool?.name ?? "Herramienta"}</span>
                  <span className="hidden truncate sm:block" data-hub-tool-title={toolId} data-hub-title-kind="header">{tool?.name ?? "Herramienta"}</span>
                  </span>
                  {preview && <span className="hub-environment-name">Validación</span>}
                </span>
              </div>
              <button onClick={() => lock()} aria-label="Cerrar sesión" className="flex h-full min-w-11 shrink-0 items-center justify-center gap-1 px-1.5 sm:px-2 text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer">
                <LogOut size={15} aria-hidden="true" /><span className="hidden sm:inline">Salir</span>
              </button>
            </>
          ) : (
            <>
              <Link href="/dashboard" aria-label={pathname === "/admin" ? "Volver a ToolHub" : undefined}
                className="flex h-full min-w-0 items-center gap-1.5 font-black text-sm tracking-tight text-foreground hover:text-primary">
                {pathname === "/admin" && <ChevronLeft size={20} aria-hidden="true" className="shrink-0 text-primary"/>}
                <BrandLogo className="h-6 w-6 shrink-0 rounded-md" />
                <span className="hub-header-stack"><span className="hub-header-name">ToolHub</span>{preview && <span className="hub-environment-name">Validación</span>}</span>
              </Link>
              <HeaderNav />
            </>
          )}
        </div>
      </div>
    </header>
  );
}
