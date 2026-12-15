import { useState } from "react";
import type { Metrics } from "../util/metrics";
import { useAnimatedNumber } from "../util/hooks";
import { Bar } from "./ui";

function AnimatedPct({ value }: { value: number }) {
  const v = useAnimatedNumber(value, 500);
  return <span className="num text-[30px] text-pg-text">{(v * 100).toFixed(1)}%</span>;
}

export interface MetricsPanelProps {
  train: Metrics | null;
  test: Metrics | null;
  highlightErrors: boolean;
  onHighlightErrors: (v: boolean) => void;
}

/** Evaluation: accuracy / precision / recall / F1 + confusion matrix, or regression errors. */
export function MetricsPanel({ train, test, highlightErrors, onHighlightErrors }: MetricsPanelProps) {
  const [split, setSplit] = useState<"test" | "train">("test");
  const m = split === "test" ? test : train;

  return (
    <div className="space-y-3 text-[13.5px] text-pg-muted">
      <div className="flex items-center justify-between">
        <div className="flex gap-1">
          {(["test", "train"] as const).map((s) => (
            <button key={s} type="button" className={"chip " + (split === s ? "chip-on" : "chip-off")} onClick={() => setSplit(s)}>
              {s === "test" ? "Test data" : "Train data"}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-1 cursor-pointer">
          <input type="checkbox" checked={highlightErrors} onChange={(e) => onHighlightErrors(e.target.checked)} />
          <span>Highlight errors</span>
        </label>
      </div>

      {!m && <div className="text-pg-dim py-4 text-center">Computing…</div>}

      {m?.kind === "classification" && (
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-6">
         <div className="space-y-3">
          <div className="flex items-baseline gap-3">
            <span className="uppercase tracking-[0.06em] text-[12px]">Accuracy</span>
            <AnimatedPct value={m.accuracy} />
          </div>
          <div className="space-y-2">
            <Bar label="Precision" value={m.precision} />
            <Bar label="Recall" value={m.recall} />
            <Bar label="F1 score" value={m.f1} />
          </div>
         </div>
          <div>
            <p className="mb-1">Confusion matrix (n = {m.n})</p>
            <ConfusionMatrix cm={m.confusion} />
          </div>
        </div>
      )}

      {m?.kind === "regression" && (
        <table className="w-full font-mono">
          <tbody>
            <Row label="Mean absolute error" value={m.mae} />
            <Row label="Root mean sq. error" value={m.rmse} />
            <Row label="R²" value={m.r2} />
          </tbody>
        </table>
      )}
    </div>
  );
}

function Row({ label, value }: { label: string; value: number }) {
  return (
    <tr>
      <td className="font-sans py-0.5">{label}</td>
      <td className="text-right text-pg-text text-[15px]">{Number.isFinite(value) ? value.toFixed(4) : "—"}</td>
    </tr>
  );
}

function ConfusionMatrix({ cm }: { cm: [[number, number], [number, number]] }) {
  const max = Math.max(1, cm[0][0], cm[0][1], cm[1][0], cm[1][1]);
  const cell = (v: number, correct: boolean, label: string) => (
    <div
      className="rounded-sm border border-[rgba(242,243,245,0.12)] py-1 text-center transition-colors duration-500"
      style={{
        background: correct ? `rgba(198,244,50, ${0.05 + (v / max) * 0.35})` : `rgba(139,124,255, ${0.05 + (v / max) * 0.35})`,
      }}
    >
      <div className="font-mono text-[15px] text-pg-text">{v}</div>
      <div className="text-[11.5px] text-pg-muted">{label}</div>
    </div>
  );
  return (
    <div className="grid grid-cols-[auto_1fr_1fr] gap-1 items-center text-[11.5px] text-pg-dim">
      <span />
      <span className="text-center">pred −1</span>
      <span className="text-center">pred +1</span>
      <span className="pr-1">true −1</span>
      {cell(cm[0][0], true, "TN")}
      {cell(cm[0][1], false, "FP")}
      <span className="pr-1">true +1</span>
      {cell(cm[1][0], false, "FN")}
      {cell(cm[1][1], true, "TP")}
    </div>
  );
}
