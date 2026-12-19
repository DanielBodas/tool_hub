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

export function BabyViewHeader({ title, description, action, controls }: {
  title: string; description: string; action: ReactNode; controls: ReactNode;
}) {
  return <header className="baby-panel baby-view-head" data-testid="baby-view-head">
    <div className="baby-heading">
      <div className="min-w-0">
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action}
    </div>
    <div className="baby-view-tools" data-testid="baby-view-tools">{controls}</div>
  </header>;
}

export function BabySectionHeading({ id, children, count }: { id?: string; children: ReactNode; count?: number }) {
  return <h2 id={id} className="baby-section-heading">
    <span>{children}</span>
    {count !== undefined && <span className="baby-section-count">{count}</span>}
  </h2>;
}
