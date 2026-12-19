import type { ReactNode, SelectHTMLAttributes } from "react";

export const babyInput = "baby-input";
export const babyPrimary = "baby-button baby-button-primary";
export const babySecondary = "baby-button baby-button-secondary";

export function BabyField({ title, children }: { title: string; children: ReactNode }) {
  return <label className="baby-field"><span>{title}</span>{children}</label>;
}

export function BabySelector({ label, children, ...props }:
  SelectHTMLAttributes<HTMLSelectElement> & { label: string; children: ReactNode }) {
  return <label className="baby-selector">
    <span>{label}</span>
    <select {...props} className={babyInput}>{children}</select>
  </label>;
}

export function BabySegments({ label, children }: { label: string; children: ReactNode }) {
  return <div role="group" aria-label={label} className="baby-view-switch">{children}</div>;
}

export function BabyMetricPair({ children }: { children: ReactNode }) {
  return <dl className="baby-metrics">{children}</dl>;
}
