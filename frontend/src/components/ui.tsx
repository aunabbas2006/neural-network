import { useEffect } from "react";

export function Modal({
  title,
  subtitle,
  onClose,
  children,
  width = "max-w-4xl",
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  width?: string;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-[2px] animate-fade-in" onClick={onClose} />
      <div
        className={`relative bg-pg-panel border border-pg-border rounded-sm shadow-2xl shadow-black/60 w-full ${width} max-h-[92vh] overflow-auto animate-scale-in`}
      >
        <div className="flex items-start justify-between px-4 py-2.5 bg-gradient-to-r from-accent-900/70 via-ash-900 to-ash-900 border-b border-[rgba(242,243,245,0.12)] rounded-t-sm">
          <div>
            <h2 className="display text-[17px] text-ash-50">{title}</h2>
            {subtitle && <p className="text-[13.5px] text-ash-300/90">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} className="text-ash-300/80 hover:text-ash-50 text-lg" aria-label="close">
            ×
          </button>
        </div>
        <div className="p-4">{children}</div>
      </div>
    </div>
  );
}

export function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block text-[13px] text-pg-muted space-y-2">
      <span>{label}</span>
      <input
        className="slider w-full"
        style={{ ["--fill" as string]: `${((value - min) / (max - min)) * 100}%` }}
        type="range"
        min={min}
        max={max}
        step={step ?? 1}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}

export interface Toast {
  id: string;
  kind: "info" | "success" | "error";
  text: string;
}

export function Toasts({ toasts, onDismiss }: { toasts: Toast[]; onDismiss: (id: string) => void }) {
  return (
    <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-sm">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={
            "text-[15px] px-3 py-2 rounded-sm shadow-lg shadow-black/40 flex items-start gap-2 border animate-slide-in-right " +
            (t.kind === "error"
              ? "bg-[#2A1517] border-[#B4472F] text-[#F5D5CC]"
              : "bg-pg-panel border-pg-border text-pg-text")
          }
        >
          <span className="flex-1">{t.text}</span>
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            className={t.kind === "error" ? "text-[#F5D5CC]/70 hover:text-[#F5D5CC]" : "text-pg-dim hover:text-pg-text"}
            aria-label="dismiss"
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: Array<{ key: T; label: string; badge?: number }>;
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex gap-5 border-b border-[rgba(242,243,245,0.12)]">
      {tabs.map((t) => (
        <button
          key={t.key}
          type="button"
          onClick={() => onChange(t.key)}
          className={
            "py-2 text-[13px] font-medium uppercase tracking-[0.05em] -mb-px border-b transition-colors duration-200 " +
            (t.key === value ? "border-accent-400 text-pg-text" : "border-transparent text-pg-muted hover:text-pg-text")
          }
        >
          {t.label}
          {t.badge ? <span className="ml-1 text-pg-dim">({t.badge})</span> : null}
        </button>
      ))}
    </div>
  );
}

export function Bar({ label, value }: { label: string; value: number }) {
  return (
    <div className="text-[13.5px]">
      <div className="flex justify-between text-pg-muted mb-0.5">
        <span>{label}</span>
        <span className="font-mono text-pg-text">{(value * 100).toFixed(1)}%</span>
      </div>
      <div className="h-[2px] bg-[rgba(242,243,245,0.14)] overflow-hidden">
        <div className="h-full bg-accent-500 shadow-[0_0_8px_rgba(198,244,50,0.8)] transition-[width] duration-500" style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
      </div>
    </div>
  );
}
