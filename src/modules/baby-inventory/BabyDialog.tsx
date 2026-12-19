"use client";

import { X, type LucideIcon } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";

export function BabyDialog({ title, icon: Icon, tone = "blue", subtitle, closeLabel, onClose, children, footer, fixed = false, closeDisabled = false }: {
  title: string; icon: LucideIcon; tone?: "blue" | "amber" | "danger"; subtitle?: string; closeLabel: string; onClose: () => void;
  children: ReactNode; footer?: ReactNode; fixed?: boolean; closeDisabled?: boolean;
}) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (!node.open) node.showModal();
    heading.current?.focus({ preventScroll: true });
    const viewport = window.visualViewport;
    const sync = () => {
      if (!viewport || viewport.scale > 1.05) {
        node.style.removeProperty("--baby-dialog-height");
        node.style.removeProperty("--baby-dialog-center");
        return;
      }
      node.style.setProperty("--baby-dialog-height", `${Math.max(1, viewport.height - 24)}px`);
      node.style.setProperty("--baby-dialog-center", `${viewport.offsetTop + viewport.height / 2}px`);
    };
    sync();
    viewport?.addEventListener("resize", sync);
    viewport?.addEventListener("scroll", sync);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      viewport?.removeEventListener("resize", sync);
      viewport?.removeEventListener("scroll", sync);
      document.body.style.overflow = overflow;
      if (node.open) node.close();
    };
  }, []);

  const available = "var(--baby-dialog-height, calc(100dvh - 24px))";
  return <dialog ref={dialog} aria-labelledby={id}
    onCancel={event => { event.preventDefault(); if (!closeDisabled) onClose(); }}
    onClick={event => { if (!closeDisabled && event.target === event.currentTarget) onClose(); }}
    className="baby-dialog fixed inset-x-0 bottom-auto m-0 mx-auto w-[calc(100%-24px)] max-w-md -translate-y-1/2 overflow-hidden rounded-2xl border border-border bg-card p-0 text-foreground shadow-2xl backdrop:bg-black/50"
    style={{ top: "var(--baby-dialog-center, 50%)", maxHeight: available }}>
    <div className="flex min-h-0 flex-col" style={{ maxHeight: available, height: fixed ? `min(28rem, ${available})` : undefined }}>
      <header className="flex flex-none items-center gap-2 border-b border-border px-3 py-1 sm:px-4">
        <span className="baby-dialog-icon" data-tone={tone}><Icon size={18} aria-hidden="true" /></span>
        <div className="min-w-0 flex-1">
          <h2 id={id} ref={heading} tabIndex={-1} className="wrap-anywhere text-base font-semibold leading-tight tracking-tight outline-none">{title}</h2>
          {subtitle && <p className="mt-0.5 wrap-anywhere text-xs text-muted-foreground">{subtitle}</p>}
        </div>
        <button type="button" className="baby-icon-button baby-dialog-close" onClick={onClose} disabled={closeDisabled} aria-label={closeLabel}><X size={19} aria-hidden="true" /></button>
      </header>
      <div className={`min-h-0 overflow-y-auto overscroll-contain p-3 sm:px-4 ${fixed ? "flex-1" : ""}`}>{children}</div>
      {footer && <footer className="flex-none border-t border-border bg-card px-3 py-2 sm:px-4">{footer}</footer>}
    </div>
  </dialog>;
}
