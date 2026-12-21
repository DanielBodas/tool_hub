"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { LoadingScreen } from "./LoadingScreen";
import { createLoadingLatch, hasActiveOpeningSignal } from "@/lib/loading-latch";

/** Single persistent loading surface; the shared header stays outside it. */
export function WorkspaceLoadingShell({ children }: { children: ReactNode }) {
  const shell = useRef<HTMLElement>(null);
  const content = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const root = shell.current;
    const body = content.current;
    if (!root || !body) return;
    const latch = createLoadingLatch(visible => {
      root.toggleAttribute("data-opening-held", visible);
      body.inert = visible;
      if (visible) body.setAttribute("aria-busy", "true");
      else body.removeAttribute("aria-busy");
    });
    const sync = () => latch.update(hasActiveOpeningSignal(body));
    const observer = new MutationObserver(sync);
    observer.observe(body, { subtree: true, childList: true, attributes: true, attributeFilter: ["hidden", "style", "class", "data-tool-opening"] });
    sync();
    root.setAttribute("data-opening-managed", "");
    return () => {
      observer.disconnect();
      latch.dispose();
      root.removeAttribute("data-opening-managed");
    };
  }, []);
  return <main ref={shell} id="app-workspace" className="tool-opening-shell flex flex-1 min-w-0 flex-col">
    <div className="tool-opening-feedback flex-1 flex-col" data-testid="tool-opening-feedback"><LoadingScreen /></div>
    <div ref={content} className="tool-opening-content flex-1 min-w-0 flex-col">{children}</div>
  </main>;
}
