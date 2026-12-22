"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { LoadingScreen } from "./LoadingScreen";
import { createLoadingLatch, hasActiveOpeningSignal } from "@/lib/loading-latch";

/** Single persistent loading surface; the shared header stays outside it. */
export function WorkspaceLoadingShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const initialPath = useRef(pathname);
  const shell = useRef<HTMLElement>(null);
  const content = useRef<HTMLDivElement>(null);
  // The root layout persists across routes. Track the navigation phase
  // without replacing the branded loader; shared route motion can briefly
  // hold that same component while its title animation finishes.
  useLayoutEffect(() => {
    if (initialPath.current !== pathname) shell.current?.setAttribute("data-opening-mode", "navigation");
  }, [pathname]);
  useLayoutEffect(() => {
    const root = shell.current;
    const body = content.current;
    if (!root || !body) return;
    let settled: ReturnType<typeof setTimeout> | undefined;
    function finishBoot() {
      if (settled !== undefined) clearTimeout(settled);
      if (root!.dataset.openingMode === "initial") {
        settled = setTimeout(() => root!.setAttribute("data-opening-mode", "navigation"), 150);
      }
    }
    const latch = createLoadingLatch(visible => {
      root.toggleAttribute("data-opening-held", visible);
      body.inert = visible;
      if (visible) body.setAttribute("aria-busy", "true");
      else { body.removeAttribute("aria-busy"); finishBoot(); }
    });
    const sync = () => {
      const pending = hasActiveOpeningSignal(body);
      if (pending && settled !== undefined) { clearTimeout(settled); settled = undefined; }
      latch.update(pending);
    };
    const observer = new MutationObserver(sync);
    observer.observe(body, { subtree: true, childList: true, attributes: true, attributeFilter: ["hidden", "style", "class", "data-tool-opening"] });
    sync();
    if (!root.hasAttribute("data-opening-held")) finishBoot();
    root.setAttribute("data-opening-managed", "");
    return () => {
      observer.disconnect();
      latch.dispose();
      if (settled !== undefined) clearTimeout(settled);
      root.removeAttribute("data-opening-managed");
    };
  }, []);
  return <main ref={shell} id="app-workspace" data-opening-mode="initial" className="tool-opening-shell flex flex-1 min-w-0 flex-col">
    <div className="tool-opening-feedback flex-1 flex-col" data-testid="tool-opening-feedback">
      <div className="tool-opening-brand flex-1 flex-col"><LoadingScreen /></div>
      <div className="tool-opening-quiet" role="status">
        <span className="tool-opening-quiet-track" aria-hidden="true"><span /></span>
        <span>Cargando contenido…</span>
      </div>
    </div>
    <div ref={content} className="tool-opening-content flex-1 min-w-0 flex-col">{children}</div>
  </main>;
}

