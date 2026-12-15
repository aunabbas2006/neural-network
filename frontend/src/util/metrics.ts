import type { Point, Problem } from "../api/types";

export interface ClassificationMetrics {
  kind: "classification";
  n: number;
  accuracy: number;
  precision: number;
  recall: number;
  f1: number;
  /** [[TN, FP], [FN, TP]] with "positive" = label +1. */
  confusion: [[number, number], [number, number]];
}

export interface RegressionMetrics {
  kind: "regression";
  n: number;
  mae: number;
  rmse: number;
  r2: number;
}

export type Metrics = ClassificationMetrics | RegressionMetrics;

export function computeMetrics(data: Point[], preds: number[], problem: Problem): Metrics {
  const n = Math.min(data.length, preds.length);
  if (problem === "classification") {
    let tp = 0, tn = 0, fp = 0, fn = 0;
    for (let i = 0; i < n; i++) {
      const truth = data[i][2] >= 0;
      const pred = preds[i] >= 0;
      if (truth && pred) tp++;
      else if (!truth && !pred) tn++;
      else if (!truth && pred) fp++;
      else fn++;
    }
    const precision = tp + fp === 0 ? 0 : tp / (tp + fp);
    const recall = tp + fn === 0 ? 0 : tp / (tp + fn);
    const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
    return {
      kind: "classification",
      n,
      accuracy: n === 0 ? 0 : (tp + tn) / n,
      precision,
      recall,
      f1,
      confusion: [
        [tn, fp],
        [fn, tp],
      ],
    };
  }
  let absSum = 0, sqSum = 0, mean = 0;
  for (let i = 0; i < n; i++) mean += data[i][2];
  mean = n ? mean / n : 0;
  let totSq = 0;
  for (let i = 0; i < n; i++) {
    const err = preds[i] - data[i][2];
    absSum += Math.abs(err);
    sqSum += err * err;
    totSq += (data[i][2] - mean) ** 2;
  }
  return {
    kind: "regression",
    n,
    mae: n ? absSum / n : 0,
    rmse: n ? Math.sqrt(sqSum / n) : 0,
    r2: totSq === 0 ? 0 : 1 - sqSum / totSq,
  };
}

/** Indices of points the model gets wrong (classification) or misses by > 0.5 (regression). */
export function errorIndices(data: Point[], preds: number[], problem: Problem): Set<number> {
  const out = new Set<number>();
  const n = Math.min(data.length, preds.length);
  for (let i = 0; i < n; i++) {
    const wrong =
      problem === "classification"
        ? (data[i][2] >= 0) !== (preds[i] >= 0)
        : Math.abs(preds[i] - data[i][2]) > 0.5;
    if (wrong) out.add(i);
  }
  return out;
}

/** Bilinear sample of a boundary matrix ([x][y], y inverted) at data coords. */
export function sampleBoundary(
  data: number[][] | undefined,
  x: number,
  y: number,
  domain: [number, number],
): number | null {
  if (!data || data.length === 0) return null;
  const d = data.length;
  const fx = ((x - domain[0]) / (domain[1] - domain[0])) * (d - 1);
  const fy = ((domain[1] - y) / (domain[1] - domain[0])) * (d - 1);
  const x0 = Math.max(0, Math.min(d - 1, Math.floor(fx)));
  const y0 = Math.max(0, Math.min(d - 1, Math.floor(fy)));
  const x1 = Math.min(d - 1, x0 + 1);
  const y1 = Math.min(d - 1, y0 + 1);
  const tx = fx - x0;
  const ty = fy - y0;
  const a = data[x0][y0] * (1 - tx) + data[x1][y0] * tx;
  const b = data[x0][y1] * (1 - tx) + data[x1][y1] * tx;
  return a * (1 - ty) + b * ty;
}
