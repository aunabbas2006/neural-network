import type { FeatureKey } from "../api/types";
import { Heatmap } from "./Heatmap";

export const ALL_FEATURES: FeatureKey[] = ["x", "y", "xSquared", "ySquared"];

export const FEATURE_LABELS: Record<FeatureKey, string> = {
  x: "X₁",
  y: "X₂",
  xSquared: "X₁²",
  ySquared: "X₂²",
  xTimesY: "X₁X₂",
  sinX: "sin(X₁)",
  sinY: "sin(X₂)",
};

export interface FeatureSelectorProps {
  active: FeatureKey[];
  boundaries: Record<string, number[][]>;
  onToggle: (key: FeatureKey) => void;
  xDomain: [number, number];
  yDomain: [number, number];
}

/**
 * Lets the user pick which inputs (raw coordinates or engineered features)
 * feed the input layer. Every feature is shown as a small heatmap preview.
 */
export function FeatureSelector({ active, boundaries, onToggle, xDomain, yDomain }: FeatureSelectorProps) {
  return (
    <div className="grid grid-cols-2 gap-1.5 stagger">
      {ALL_FEATURES.map((key) => {
        const isOn = active.includes(key);
        return (
          <button
            key={key}
            type="button"
            onClick={() => onToggle(key)}
            aria-pressed={isOn}
            className={
              "w-full min-w-0 flex items-center gap-2 p-1 rounded-sm border transition-all duration-200 hover:-translate-y-0.5 " +
              (isOn
                ? "border-accent-500/80 bg-accent-500/10 shadow-[0_0_14px_-4px_rgba(198,244,50,0.6)]"
                : "border-[rgba(242,243,245,0.12)] opacity-70 hover:opacity-100 hover:border-accent-700")
            }
          >
            <Heatmap data={boundaries[key]} size={28} xDomain={xDomain} yDomain={yDomain} showPoints={false} />
            <span className={"text-[13px] truncate " + (isOn ? "text-pg-text" : "text-pg-dim")}>{FEATURE_LABELS[key]}</span>
          </button>
        );
      })}
    </div>
  );
}
