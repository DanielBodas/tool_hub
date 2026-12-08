"use client";

import { useEffect, useState } from "react";

/** Inline critical styling and SVG: no external font, image or CSS dependency. */
export function SplashArtwork() {
  return (
    <div data-testid="startup-splash" role="status" aria-label="Iniciando ToolHub"
      style={{ position: "fixed", inset: 0, zIndex: 10000, background: "#090d16", color: "white", display: "grid", placeItems: "center" }}>
      <svg viewBox="0 0 512 512" width="96" height="96" aria-hidden="true">
        <rect width="512" height="512" rx="144" fill="#16162f" />
        <circle cx="195" cy="295" r="94" fill="none" stroke="#3b82f6" strokeWidth="32" />
        <circle cx="317" cy="295" r="94" fill="none" stroke="#f59e0b" strokeWidth="32" />
        <circle cx="256" cy="190" r="94" fill="none" stroke="#8b5cf6" strokeWidth="32" />
        <path d="M256 234 L282 260 256 286 230 260Z" fill="white" />
      </svg>
    </div>
  );
}

/** Only the first document: wait for actual route content, not a 250ms timer. */
export function StartupSplash() {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const workspace = document.getElementById("app-workspace");
    if (!workspace) return;
    let firstFrame = 0, secondFrame = 0, timer = 0;
    const began = performance.now();
    const isPending = () =>
      !workspace.firstElementChild ||
      Array.from(workspace.querySelectorAll<HTMLElement>("[data-route-pending]"))
        .some(node => node.getClientRects().length > 0);
    const cancel = () => {
      cancelAnimationFrame(firstFrame);
      cancelAnimationFrame(secondFrame);
      clearTimeout(timer);
    };
    const check = () => {
      cancel();
      if (isPending()) return;
      timer = window.setTimeout(() => {
        firstFrame = requestAnimationFrame(() => {
          secondFrame = requestAnimationFrame(() => {
            if (!isPending()) setVisible(false);
          });
        });
      }, Math.max(0, 350 - (performance.now() - began)));
    };
    const observer = new MutationObserver(check);
    observer.observe(workspace, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden", "style", "class"] });
    check();
    const failsafe = window.setTimeout(() => setVisible(false), 20000);
    return () => { observer.disconnect(); cancel(); clearTimeout(failsafe); };
  }, []);
  return visible ? <SplashArtwork /> : null;
}
