import { useEffect, useRef, useState } from "react";
import type { MutableRefObject } from "react";
import type { Point } from "../api/types";
import { valueToHex, valueToRGB } from "../util/colors";
import { sampleBoundary } from "../util/metrics";

export interface HeatmapProps {
  /** Square decision-boundary matrix indexed [x][y]. */
  data?: number[][];
  xDomain: [number, number];
  yDomain: [number, number];
  /** Pixel size of the rendered square. */
  size: number;
  trainData?: Point[];
  testData?: Point[];
  /** Indices (into trainData / testData) the model currently gets wrong. */
  trainErrors?: Set<number>;
  testErrors?: Set<number>;
  discretize?: boolean;
  showAxes?: boolean;
  showPoints?: boolean;
  /** Show a crosshair probe with the network output under the cursor. */
  probe?: boolean;
  /** Receives a function that renders the composed heatmap to a PNG data URL. */
  exportRef?: MutableRefObject<(() => string) | null>;
  rounded?: boolean;
}

export function Heatmap({
  data,
  xDomain,
  yDomain,
  size,
  trainData,
  testData,
  trainErrors,
  testErrors,
  discretize = false,
  showAxes = false,
  showPoints = true,
  probe = false,
  exportRef,
  rounded = false,
}: HeatmapProps) {
  const heatmapRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const [hover, setHover] = useState<{ px: number; py: number; x: number; y: number } | null>(null);

  const padding = showAxes ? 20 : 0;
  const innerSize = size - 2 * padding;

  useEffect(() => {
    const canvas = heatmapRef.current;
    if (!canvas || !data || data.length === 0) return;
    const dx = data.length;
    const dy = data[0].length;
    canvas.width = dx;
    canvas.height = dy;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const image = ctx.createImageData(dx, dy);
    let p = 0;
    for (let y = 0; y < dy; y++) {
      for (let x = 0; x < dx; x++) {
        const raw = data[x][y];
        const v = discretize ? (raw >= 0 ? 1 : -1) : raw;
        const [r, g, b] = valueToRGB(v);
        image.data[p++] = r;
        image.data[p++] = g;
        image.data[p++] = b;
        image.data[p++] = 160;
      }
    }
    ctx.putImageData(image, 0, 0);
  }, [data, discretize]);

  useEffect(() => {
    const canvas = overlayRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio ?? 1;
    canvas.width = innerSize * dpr;
    canvas.height = innerSize * dpr;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, innerSize, innerSize);
    if (!showPoints) return;
    const xRange = xDomain[1] - xDomain[0];
    const yRange = yDomain[1] - yDomain[0];
    const r = 3;

    function drawPoints(points: Point[] | undefined, isTest: boolean, errors?: Set<number>) {
      if (!points) return;
      for (let i = 0; i < points.length; i++) {
        const [x, y, label] = points[i];
        if (x < xDomain[0] || x > xDomain[1] || y < yDomain[0] || y > yDomain[1]) continue;
        const cx = ((x - xDomain[0]) / xRange) * innerSize;
        const cy = innerSize - ((y - yDomain[0]) / yRange) * innerSize;
        const wrong = errors?.has(i);
        ctx!.beginPath();
        ctx!.arc(cx, cy, wrong ? r + 1 : r, 0, Math.PI * 2);
        ctx!.fillStyle = valueToHex(label);
        ctx!.fill();
        if (wrong || isTest) {
          ctx!.lineWidth = wrong ? 2 : 1;
          ctx!.strokeStyle = wrong ? "#FF6B6B" : "#F2F3F5";
          ctx!.stroke();
        }
      }
    }
    drawPoints(trainData, false, trainErrors);
    drawPoints(testData, true, testErrors);
  }, [trainData, testData, trainErrors, testErrors, innerSize, xDomain, yDomain, showPoints]);

  // Export: compose both canvases on a dark background.
  useEffect(() => {
    if (!exportRef) return;
    exportRef.current = () => {
      const out = document.createElement("canvas");
      const S = 600;
      out.width = S;
      out.height = S;
      const ctx = out.getContext("2d")!;
      ctx.fillStyle = "#111214";
      ctx.fillRect(0, 0, S, S);
      ctx.imageSmoothingEnabled = true;
      if (heatmapRef.current) ctx.drawImage(heatmapRef.current, 0, 0, S, S);
      if (overlayRef.current) ctx.drawImage(overlayRef.current, 0, 0, S, S);
      return out.toDataURL("image/png");
    };
    return () => {
      exportRef.current = null;
    };
  }, [exportRef]);

  const probeValue =
    hover && probe ? sampleBoundary(data, hover.x, hover.y, xDomain) : null;

  return (
    <div
      className="relative select-none"
      style={{ width: size, height: size }}
      role="img"
      aria-label="decision boundary"
    >
      <div
        className={"absolute overflow-hidden " + (rounded ? "rounded" : "")}
        style={{ left: padding, top: padding, width: innerSize, height: innerSize }}
        onMouseMove={
          probe
            ? (e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                // Correct for any CSS zoom / transform scaling of the page.
                const k = innerSize / (rect.width || innerSize);
                const px = (e.clientX - rect.left) * k;
                const py = (e.clientY - rect.top) * k;
                const x = xDomain[0] + (px / innerSize) * (xDomain[1] - xDomain[0]);
                const y = yDomain[1] - (py / innerSize) * (yDomain[1] - yDomain[0]);
                setHover({ px, py, x, y });
              }
            : undefined
        }
        onMouseLeave={probe ? () => setHover(null) : undefined}
      >
        <canvas
          ref={heatmapRef}
          className="absolute inset-0 transition-opacity duration-500"
          style={{
            width: innerSize,
            height: innerSize,
            imageRendering: "pixelated",
            opacity: data ? 1 : 0,
          }}
        />
        <canvas
          ref={overlayRef}
          className="absolute inset-0"
          style={{ width: innerSize, height: innerSize }}
        />
        {hover && probe && (
          <>
            <div className="absolute top-0 bottom-0 w-px bg-white/30 pointer-events-none" style={{ left: hover.px }} />
            <div className="absolute left-0 right-0 h-px bg-white/30 pointer-events-none" style={{ top: hover.py }} />
            <div
              className="absolute pointer-events-none bg-ash-950/95 border border-pg-border rounded-md shadow-lg px-2 py-1 text-[12.5px] font-mono text-pg-text whitespace-nowrap animate-fade-in"
              style={{
                left: Math.min(hover.px + 10, innerSize - 120),
                top: Math.max(hover.py - 36, 4),
              }}
            >
              ({hover.x.toFixed(1)}, {hover.y.toFixed(1)}) →{" "}
              <span style={{ color: probeValue != null ? valueToHex(probeValue) : undefined }}>
                {probeValue != null ? probeValue.toFixed(3) : "–"}
              </span>
            </div>
          </>
        )}
      </div>
      {showAxes && <Axes size={innerSize} padding={padding} domain={xDomain} />}
    </div>
  );
}

function Axes({ size, padding, domain }: { size: number; padding: number; domain: [number, number] }) {
  const ticks = [-6, -3, 0, 3, 6];
  const xToPx = (v: number) => ((v - domain[0]) / (domain[1] - domain[0])) * size + padding;
  const yToPx = (v: number) => size - ((v - domain[0]) / (domain[1] - domain[0])) * size + padding;
  return (
    <svg
      className="absolute pointer-events-none text-pg-dim"
      style={{ left: 0, top: 0, width: size + 2 * padding, height: size + 2 * padding }}
    >
      <line x1={padding} y1={size + padding} x2={size + padding} y2={size + padding} stroke="currentColor" />
      {ticks.map((t) => (
        <g key={`x${t}`}>
          <line x1={xToPx(t)} y1={size + padding} x2={xToPx(t)} y2={size + padding + 4} stroke="currentColor" />
          <text x={xToPx(t)} y={size + padding + 14} fontSize={12} textAnchor="middle" fill="currentColor">
            {t}
          </text>
        </g>
      ))}
      <line x1={size + padding} y1={padding} x2={size + padding} y2={size + padding} stroke="currentColor" />
      {ticks.map((t) => (
        <g key={`y${t}`}>
          <line x1={size + padding} y1={yToPx(t)} x2={size + padding + 4} y2={yToPx(t)} stroke="currentColor" />
          <text x={size + padding + 6} y={yToPx(t) + 3} fontSize={12} textAnchor="start" fill="currentColor">
            {t}
          </text>
        </g>
      ))}
    </svg>
  );
}
