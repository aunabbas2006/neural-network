import { useEffect, useRef } from "react";

export interface LossSeries {
  label: string;
  color: string;
  values: number[];
  dashed?: boolean;
}

export interface LossChartProps {
  /** Pairs of [trainLoss, testLoss], one per training step. */
  history?: Array<[number, number]>;
  /** Alternative: arbitrary series (used by the run comparison). */
  series?: LossSeries[];
  width?: number;
  height?: number;
  /** Logarithmic y-axis. */
  log?: boolean;
}

/**
 * Lightweight canvas line chart for the train / test loss curves.
 *
 * Auto-scales the y axis to the highest loss observed so the curves stay
 * useful across the full ~0.7 to ~0 range typical of a playground run.
 */
export function LossChart({ history, series, width = 280, height = 60, log = false }: LossChartProps) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio ?? 1;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    // gridlines (4 horizontal)
    ctx.strokeStyle = "rgba(242,243,245, 0.08)";
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(0, (height * i) / 4);
      ctx.lineTo(width, (height * i) / 4);
      ctx.stroke();
    }

    const all: LossSeries[] =
      series ??
      (history
        ? [
            { label: "train", color: "#C6F432", values: history.map((h) => h[0]) },
            { label: "test", color: "#F2F3F5", values: history.map((h) => h[1]) },
          ]
        : []);
    if (all.every((s) => s.values.length === 0)) return;

    const tf = (v: number) => (log ? Math.log10(Math.max(v, 1e-4)) : v);
    let maxY = -Infinity;
    let minY = log ? Infinity : 0;
    let maxLen = 0;
    for (const s of all) {
      maxLen = Math.max(maxLen, s.values.length);
      for (const v of s.values) {
        if (!Number.isFinite(v)) continue;
        maxY = Math.max(maxY, tf(v));
        if (log) minY = Math.min(minY, tf(v));
      }
    }
    if (!Number.isFinite(maxY)) return;
    if (maxY <= minY) maxY = minY + (log ? 1 : 0.001);
    const yOf = (v: number) => height - ((tf(v) - minY) / (maxY - minY)) * height;
    const xStep = maxLen > 1 ? width / (maxLen - 1) : width;

    for (const s of all) {
      ctx.beginPath();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = s.color;
      ctx.setLineDash(s.dashed ? [4, 3] : []);
      for (let i = 0; i < s.values.length; i++) {
        const x = i * xStep;
        const y = yOf(s.values[i]);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }, [history, series, width, height, log]);

  return (
    <canvas ref={ref} className="block" style={{ width, height }} />
  );
}
